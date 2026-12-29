// Submits a packaged version to the Chrome Web Store. Used by the release
// workflow, with the service account key in CWS_SERVICE_ACCOUNT_KEY.
//
//   node publish-to-store.js                   shows the store status, sends nothing
//   node publish-to-store.js  <version> <zip>   uploads and submits for review

import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const API = "https://chromewebstore.googleapis.com";
const ITEM =
  "publishers/e4d45f0a-ff7f-46d4-a334-0cd4a03dc2c3/items/cailkkalkbclakmmpmbhckjicfapgnih";

async function request(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status} from ${url}\n${text}`);
  return JSON.parse(text);
}

// Exchanges the service account key for a one-hour access token.
async function getToken() {
  const key = JSON.parse(process.env.CWS_SERVICE_ACCOUNT_KEY);
  const now = Math.floor(Date.now() / 1000);
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const claims = {
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/chromewebstore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");

  const { access_token } = await request(claims.aud, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  return access_token;
}

const headers = { Authorization: `Bearer ${await getToken()}` };
const getStatus = () => request(`${API}/v2/${ITEM}:fetchStatus`, { headers });

const status = await getStatus();
const revisions = [status.publishedItemRevisionStatus, status.submittedItemRevisionStatus]
  .filter(Boolean)
  .map(({ state, distributionChannels = [] }) => ({
    state,
    version: distributionChannels[0]?.crxVersion,
  }));
for (const { version, state } of revisions) console.log(`On the store: ${version} (${state})`);

const [version, zip] = process.argv.slice(2);
if (!version) process.exit();
if (revisions.some((revision) => revision.version === version)) {
  console.log(`${version} was already sent.`);
  process.exit();
}

let { uploadState } = await request(`${API}/upload/v2/${ITEM}:upload`, {
  method: "POST",
  headers,
  body: await readFile(zip),
});
for (let i = 0; i < 30 && uploadState.includes("IN_PROGRESS"); i++) {
  await sleep(5000);
  uploadState = (await getStatus()).lastAsyncUploadState;
}
if (uploadState !== "SUCCEEDED") throw new Error(`Upload failed: ${uploadState}`);

const { state } = await request(`${API}/v2/${ITEM}:publish`, { method: "POST", headers });
console.log(`Sent ${version}: ${state}`);
