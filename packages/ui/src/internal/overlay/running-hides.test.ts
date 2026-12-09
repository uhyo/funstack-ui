// The running hides of library popover parts (conventions 3.9.2.3, #308): a library Dialog waits
// while one is inside its hide.
import { describe, expect, it } from "vitest";
import { onCleanup } from "../../__tests__/cleanups.js";
import { noteClosing, noteOpening, popoverHideRunning } from "./running-hides.js";

function shownPopover(): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("popover", "");
  document.body.append(element);
  onCleanup(() => element.remove());
  element.showPopover();
  return element;
}

describe("running hides", () => {
  it("a closing part still shown is a running hide; found hidden, it is forgotten", () => {
    const element = shownPopover();
    expect(popoverHideRunning()).toBe(false);
    noteClosing(element);
    expect(popoverHideRunning()).toBe(true);
    element.hidePopover();
    expect(popoverHideRunning()).toBe(false);
    // Forgotten: shown again later (a refused fact), it is not a running hide.
    element.showPopover();
    expect(popoverHideRunning()).toBe(false);
    element.hidePopover();
  });

  it("noteOpening forgets it", () => {
    const element = shownPopover();
    noteClosing(element);
    noteOpening(element);
    expect(popoverHideRunning()).toBe(false);
    element.hidePopover();
  });

  it("a disconnected part is not a running hide", () => {
    const element = shownPopover();
    noteClosing(element);
    element.remove();
    expect(popoverHideRunning()).toBe(false);
  });
});
