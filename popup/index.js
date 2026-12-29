const placement = document.getElementById("placement");
const controls = document.getElementById("controls");
const loop = document.getElementById("loop");
const marker = document.getElementById("marker");
const switches = ["alwaysLoop", "showButton"].map((id) => document.getElementById(id));

// Everything the loop button can sit in front of.
const neighbours = [...controls.children].filter((el) => el.dataset.position);

let settings = { ...DEFAULT_SETTINGS };

function save(change) {
  Object.assign(settings, change);
  chrome.storage.sync.set(change);
  render();
}

function render() {
  for (const input of switches) input.checked = settings[input.id];
  placement.hidden = !settings.showButton;
  placement.classList.toggle("on", settings.alwaysLoop);
}

/* ---------- Moving the loop button ---------- */

const elementAt = (position) =>
  neighbours.find((el) => el.dataset.position === position) ?? null;
const currentPosition = () => loop.nextElementSibling?.dataset.position ?? "end";

// Puts the loop button before `next` (null: last), then slides every control
// from where it was on screen to its new place.
function moveLoop(next) {
  const moving = [...neighbours, loop];
  const before = moving.map((el) => el.getBoundingClientRect().left);
  loop.style.translate = "";
  if (loop.nextElementSibling !== next) controls.insertBefore(loop, next);

  moving.forEach((el, i) => {
    el.getAnimations().forEach((animation) => animation.cancel());
    const shift = before[i] - el.getBoundingClientRect().left;
    if (shift) {
      el.animate([{ translate: `${shift}px` }, { translate: "0" }], {
        duration: 200,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      });
    }
  });
  save({ position: currentPosition() });
}

// The places the button can be dropped at, with the x of their marker.
function getSpots() {
  const own = loop.nextElementSibling;
  const spots = neighbours.map((el) => ({ next: el, x: el.offsetLeft }));
  spots.push({ next: null, x: controls.clientWidth });
  // Dropping it back where it was: the middle of the hole it left.
  spots.find((spot) => spot.next === own).x = loop.offsetLeft + loop.offsetWidth / 2;
  return spots;
}

loop.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  // Captured by the bar, which stays put when the button moves in the page.
  controls.setPointerCapture(event.pointerId);
  controls.classList.add("dragging");

  const spots = getSpots();
  const home = loop.offsetLeft;
  const barLeft = controls.getBoundingClientRect().left;
  const max = controls.clientWidth - loop.offsetWidth;
  let target;

  const onMove = ({ clientX }) => {
    const shift = Math.max(-home, Math.min(clientX - event.clientX, max - home));
    loop.style.translate = `${shift}px`;

    const distance = (spot) => Math.abs(spot.x - (clientX - barLeft));
    target = spots.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    marker.style.translate = `${target.x}px`;
    marker.hidden = false;
  };

  const onEnd = () => {
    controls.removeEventListener("pointermove", onMove);
    controls.classList.remove("dragging");
    marker.hidden = true;
    if (target) moveLoop(target.next);
  };

  controls.addEventListener("pointermove", onMove);
  controls.addEventListener("lostpointercapture", onEnd, { once: true });
});

loop.addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const spots = [...neighbours, null];
  const index = spots.indexOf(loop.nextElementSibling) + step;
  if (index < 0 || index >= spots.length) return;
  moveLoop(spots[index]);
  loop.focus(); // moving an element in the page drops its focus
});

/* ---------- Version history ---------- */

const openHistory = document.getElementById("openHistory");
const closeHistory = document.getElementById("closeHistory");

function showHistory(visible) {
  document.getElementById("main").hidden = visible;
  document.getElementById("history").hidden = !visible;
  (visible ? closeHistory : openHistory).focus({ focusVisible: false });
}

openHistory.addEventListener("click", () => showHistory(true));
closeHistory.addEventListener("click", () => showHistory(false));

// Reads the "## version - date" headings and "- " items of CHANGELOG.md.
async function renderChangelog() {
  const text = await (await fetch("../CHANGELOG.md")).text();
  const releases = text.split(/^## /m).slice(1).map((block) => {
    const [heading, ...lines] = block.split("\n");
    const [version, date] = heading.split(" - ");

    const time = document.createElement("time");
    time.dateTime = date;
    time.textContent = new Date(date).toLocaleDateString("en", {
      dateStyle: "medium",
      timeZone: "UTC",
    });
    const title = document.createElement("h2");
    title.append(version, time);

    const list = document.createElement("ul");
    for (const line of lines.filter((line) => line.startsWith("- "))) {
      const item = document.createElement("li");
      item.textContent = line.slice(2);
      list.append(item);
    }

    const section = document.createElement("section");
    section.append(title, list);
    return section;
  });
  document.getElementById("releases").append(...releases);
}

/* ---------- Start ---------- */

for (const path of document.querySelectorAll(".loop-icon")) {
  path.setAttribute("d", LOOP_ICON);
}
for (const input of switches) {
  input.addEventListener("change", () => save({ [input.id]: input.checked }));
}
renderChangelog();

chrome.storage.sync.get(DEFAULT_SETTINGS).then((stored) => {
  settings = stored;
  controls.insertBefore(loop, elementAt(settings.position));
  render();
  // Only animate the switches once they show the stored values.
  requestAnimationFrame(() => document.body.classList.add("ready"));
});
