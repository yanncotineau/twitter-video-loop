// Shared by the content script and the popup.
const DEFAULT_SETTINGS = {
  alwaysLoop: false,
  showButton: true,
  // Where the loop button sits. Each value names the spot right before a player
  // element, except "start" (right after play/pause) and "end" (last).
  // play | start | time | volume | settings | pip | fullscreen | end
  position: "settings",
};

const LOOP_ICON =
  "M12 4V2l-4 3 4 3V6c3.31 0 6 2.69 6 6 0 1.02-.26 1.98-.73 2.82l1.49 1.49A7.95 7.95 0 0 0 20 12c0-4.42-3.58-8-8-8zm-6 8c0-1.02.26-1.98.73-2.82L5.24 7.69A7.95 7.95 0 0 0 4 12c0 4.42 3.58 8 8 8v2l4-3-4-3v2c-3.31 0-6-2.69-6-6z";
