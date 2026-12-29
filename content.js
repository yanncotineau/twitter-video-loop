const BUTTON_CLASS = "xt-loop";
const TOOLTIP_CLASS = "xt-loop-tooltip";

// Only what can't be inherited from X's own buttons. The tooltip reuses X's
// colour variables so it follows their theme.
const STYLES = `
  .${BUTTON_CLASS}[aria-pressed="true"] { color: #1d9bf0; }
  .${TOOLTIP_CLASS} {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 4px 10px;
    border: 0;
    border-radius: 14px;
    background: var(--x-tooltip-bg, #b2b2b2);
    color: var(--x-tooltip-fg, #000);
    font-size: 11px;
    line-height: 12px;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s, display 0.15s allow-discrete, overlay 0.15s allow-discrete;
  }
  .${TOOLTIP_CLASS}:popover-open {
    opacity: 1;
    @starting-style { opacity: 0; }
  }
`;

// Same timing as X's tooltips: a second to open, or none at all when moving
// over from a button whose tooltip is showing.
const TOOLTIP_DELAY = 1000;
const NATIVE_TOOLTIP = '[class*="x-tooltip-bg"]';

let settings = { ...DEFAULT_SETTINGS };

// Per <video> state. X moves the same element into the picture-in-picture
// window and back, so everything keyed by it follows along.
const buttons = new WeakMap();
const overrides = new WeakMap(); // the user's choice for that video
const nativeLoop = new WeakMap(); // what X had set before we touched it

/* ---------- Looping ---------- */

function applyLoop(video) {
  if (!nativeLoop.has(video)) nativeLoop.set(video, video.loop);
  const loop =
    overrides.get(video) ?? (settings.alwaysLoop || nativeLoop.get(video));
  if (video.loop !== loop) video.loop = loop;
}

function toggleLoop(video) {
  overrides.set(video, !video.loop);
  applyLoop(video);
  if (video.loop && video.ended) video.play();
}

/* ---------- Finding X's controls ---------- */

// X only renders the full controls while the player is hovered, and adds or
// removes them as it goes. Buttons are recognised by role and order, never by
// label or icon, so this works in every language.
function findControls(video) {
  let player = video.parentElement;
  for (let i = 0; player && i < 5; i++, player = player.parentElement) {
    // Gone too far: these controls would belong to a neighbouring video.
    if (player.querySelectorAll("video").length > 1) return null;

    const menuButton =
      player.querySelector('[role="slider"]') &&
      player.querySelector('button[aria-haspopup="menu"]');
    if (menuButton) return describeControls(player, menuButton);
  }
  return null;
}

function describeControls(player, menuButton) {
  const isOurs = (el) => el.classList.contains(BUTTON_CLASS);

  // The row holding volume, settings, etc. Some buttons sit in a wrapper.
  let gear = menuButton;
  const nativeButtons = `button:not(.${BUTTON_CLASS})`;
  while (gear.parentElement.querySelectorAll(nativeButtons).length < 2) {
    gear = gear.parentElement;
  }
  const group = gear.parentElement;
  const items = [...group.children].filter((el) => !isOurs(el));
  const afterSettings = items.slice(items.indexOf(gear) + 1);

  // The picture-in-picture window has no fullscreen button.
  const fullscreen =
    player.ownerDocument === document ? afterSettings.pop() : undefined;

  const allButtons = [...player.querySelectorAll(nativeButtons)];
  const firstInGroup = allButtons.findIndex((el) => group.contains(el));

  return {
    group,
    settings: gear,
    nativeButton: menuButton,
    volume: items.find(
      (el) =>
        el.matches('[aria-haspopup="dialog"]') ||
        el.querySelector('[aria-haspopup="dialog"]')
    ),
    pip: afterSettings.pop(),
    fullscreen,
    play: allButtons[firstInGroup - 1],
    time: [...group.parentElement.children].find((el) => !isOurs(el)),
  };
}

// Moves the button to the chosen spot. When an element is missing from this
// player, falls back to the next one on the right.
function placeButton(button, controls) {
  const { group, play, time, volume, settings: gear, pip, fullscreen } = controls;
  const { position } = settings;

  let parent = group;
  let next;
  if (position === "play" && play) {
    parent = play.parentElement;
    next = play;
  } else if (position === "start" && play) {
    parent = play.parentElement;
    next = play.nextElementSibling;
    if (next === button) return;
  } else if (position === "time" && time) {
    parent = time.parentElement;
    next = time;
  } else {
    const order = ["volume", "settings", "pip", "fullscreen"];
    const targets = [volume, gear, pip, fullscreen];
    const from = order.indexOf(position);
    next = from === -1 ? null : targets.slice(from).find(Boolean) ?? null;
  }

  if (button.parentElement === parent && button.nextElementSibling === next) return;
  parent.insertBefore(button, next);
}

/* ---------- The button ---------- */

// Clones one of X's buttons, so size, hover and focus styles are theirs.
function createButton(video, nativeButton) {
  const button = nativeButton.cloneNode(true);
  for (const el of [button, ...button.querySelectorAll("*")]) {
    for (const { name } of [...el.attributes]) {
      if (/^(id|tabindex|aria-(?!hidden).*|data-.*)$/.test(name)) {
        el.removeAttribute(name);
      }
    }
  }
  button.classList.add(BUTTON_CLASS);

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", LOOP_ICON);
  const icon = button.querySelector("svg");
  icon.setAttribute("viewBox", "1.5 1.5 21 21"); // as tall as X's icons
  icon.replaceChildren(path);

  // A popover is drawn above everything, so the player can't clip it.
  const tooltip = document.createElement("span");
  tooltip.className = TOOLTIP_CLASS;
  tooltip.popover = "manual";
  button.append(tooltip);

  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleLoop(video);
    updateButton(button, video);
    if (tooltip.matches(":popover-open")) positionTooltip(button, tooltip);
  });

  let timer;
  const show = () => {
    if (!button.isConnected) return;
    tooltip.showPopover();
    positionTooltip(button, tooltip);
  };
  const hide = () => {
    clearTimeout(timer);
    if (button.isConnected) tooltip.hidePopover();
  };
  button.addEventListener("pointerenter", () => {
    const instant = button.ownerDocument.querySelector(NATIVE_TOOLTIP);
    clearTimeout(timer);
    timer = setTimeout(show, instant ? 0 : TOOLTIP_DELAY);
  });
  button.addEventListener("pointerleave", hide);
  button.addEventListener("focus", () => button.matches(":focus-visible") && show());
  button.addEventListener("blur", hide);

  return button;
}

function positionTooltip(button, tooltip) {
  const anchor = button.getBoundingClientRect();
  const { width, height } = tooltip.getBoundingClientRect();
  const maxLeft = button.ownerDocument.documentElement.clientWidth - width - 4;
  const left = anchor.left + (anchor.width - width) / 2;
  tooltip.style.left = `${Math.max(4, Math.min(left, maxLeft))}px`;
  tooltip.style.top = `${anchor.top - height - 8}px`;
}

function updateButton(button, video) {
  const label = video.loop ? "Loop is on" : "Loop is off";
  const tooltip = button.querySelector(`.${TOOLTIP_CLASS}`);
  if (tooltip.textContent !== label) tooltip.textContent = label;
  button.setAttribute("aria-label", "Loop video");
  button.setAttribute("aria-pressed", String(video.loop));
}

/* ---------- Keeping every player up to date ---------- */

function updatePlayer(video) {
  applyLoop(video);

  const controls = settings.showButton && findControls(video);
  let button = buttons.get(video);
  if (!controls) {
    // X keeps play/pause around when the other controls hide. Staying next to
    // it avoids play jumping sideways on every hover.
    const nextToPlay = ["play", "start"].includes(settings.position);
    if (!settings.showButton || !nextToPlay) button?.remove();
    return;
  }

  if (!button) {
    button = createButton(video, controls.nativeButton);
    buttons.set(video, button);
  }
  updateButton(button, video);
  placeButton(button, controls);
}

function getDocuments() {
  const pip = window.documentPictureInPicture?.window?.document;
  return pip ? [document, pip] : [document];
}

function updateAllPlayers() {
  for (const doc of getDocuments()) {
    doc.querySelectorAll("video").forEach(updatePlayer);
  }
}

function watch(doc) {
  const style = doc.createElement("style");
  style.textContent = STYLES;
  doc.head.append(style);

  new MutationObserver(updateAllPlayers).observe(doc.body, {
    childList: true,
    subtree: true,
  });
  updateAllPlayers();
}

chrome.storage.sync.get(DEFAULT_SETTINGS).then((stored) => {
  settings = stored;
  getDocuments().forEach(watch);

  window.documentPictureInPicture?.addEventListener("enter", (event) =>
    watch(event.window.document)
  );

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      settings[key] = newValue ?? DEFAULT_SETTINGS[key];
    }
    updateAllPlayers();
  });
});
