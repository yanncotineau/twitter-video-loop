// Regenerates docs/introduction.png, for the README and the Chrome Web Store
// (1280x800). The players and icons come from the real
// popup, the version and date from CHANGELOG.md.
// Usage: cd scripts && npm install && npm run images
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const root = fileURLToPath(new URL("..", import.meta.url));

const browser = await puppeteer.launch({
  enableExtensions: [root],
  args: process.platform === "linux" ? ["--no-sandbox"] : [],
});

try {
  const page = await browser.newPage();
  const content = await readPopup(page);

  await page.goto(new URL("introduction.html", import.meta.url).href);
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluate(fillPage, content);

  await page.screenshot({ path: `${root}docs/introduction.png` });
  console.log("docs/introduction.png updated");
} finally {
  await browser.close();
}

async function readPopup(page) {
  const [id] = (await browser.extensions()).keys();
  await page.setViewport({ width: 360, height: 600, deviceScaleFactor: 4 });
  await page.goto(`chrome-extension://${id}/popup/popup.html`);
  await page.waitForSelector("#releases section");

  // Show the player as it is on X: no drag handle, no rounded corners. The
  // height gives it the shape of the video cards.
  await page.addStyleTag({
    content: ".player { height: 199px; border-radius: 0 } .loop::before { display: none }",
  });
  const player = await page.$(".player");
  const capture = async () =>
    `data:image/png;base64,${await player.screenshot({ encoding: "base64" })}`;

  const off = await capture();
  await page.click("#alwaysLoop");
  const on = await capture();

  const details = await page.evaluate(() => {
    const names = ["volume", "loop", "settings", "pip", "fullscreen"];
    const icons = names.map((name) => [
      name,
      document.querySelector(`#${name} svg, [data-position="${name}"] svg`).outerHTML,
    ]);
    icons.push(["github", document.querySelector('a[href*="github.com"] svg').outerHTML]);
    return {
      version: document.querySelector("#releases h2").firstChild.textContent,
      date: document.querySelector("#releases time").textContent,
      icons: Object.fromEntries(icons),
    };
  });
  return { off, on, ...details };
}

// Runs inside introduction.html.
async function fillPage({ off, on, version, date, icons }) {
  const byId = (id) => document.getElementById(id);
  byId("off").src = off;
  byId("on").src = on;
  byId("version").textContent = version;
  byId("date").textContent = date;
  for (const el of document.querySelectorAll("[data-icon]")) {
    el.outerHTML = icons[el.dataset.icon];
  }

  await Promise.all([...document.images].map((image) => image.decode()));
  await document.fonts.ready;
}
