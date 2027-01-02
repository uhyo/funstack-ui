// Browser-project teardown, after the file's own hooks and before vitest.setup.ts's: release
// every mouse button and key a row left down. A row failing between `mouse.down` and `mouse.up` would
// otherwise leave it held for the next rows (in Firefox the files share one mouse, #62).
// Before a file's rows, park the pointer in the corner of the empty frame.
import { afterEach, beforeAll } from "vitest";
import { forgetSecondPress } from "../internal/overlay/second-press.js";
import { mouse, releaseKey } from "./browser-commands.js";

// Firefox runs the files one after another in one page with one mouse (#62): the pointer stays
// where the last file left it, and Firefox hovers an element that mounts under it with no
// movement (a `HoverCard.Trigger` rendered there opened its card at mount, before the row
// looked, #270). Every file starts with the pointer in the bottom-right corner, away from what
// rows render at the top-left.
beforeAll(async () => {
  await mouse.move(window.innerWidth - 2, window.innerHeight - 2);
});

afterEach(async () => {
  await mouse.releaseHeld();
  await releaseKey();
  // A row that picked an option: the next one may press at the same place (conventions 3.9.21).
  forgetSecondPress(window);
});
