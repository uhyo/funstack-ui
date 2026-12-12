// The running hides of library popover parts (conventions 3.9.2.3, #308): a library Dialog waits
// while one is inside its hide.
import { describe, expect, it, vi } from "vitest";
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

  it("a record is dropped a timer task later: a part shown again with no opening beforetoggle heard is not a running hide", () => {
    vi.useFakeTimers();
    onCleanup(() => vi.useRealTimers());
    const element = shownPopover();
    noteClosing(element);
    expect(popoverHideRunning()).toBe(true);
    vi.advanceTimersToNextTimer();
    // Still shown (no hide followed, and no `noteOpening`): the record is gone all the same.
    expect(popoverHideRunning()).toBe(false);
    element.hidePopover();
  });

  it("an earlier hide's timer does not drop the record of a later hide of the same part", () => {
    vi.useFakeTimers();
    onCleanup(() => vi.useRealTimers());
    const element = shownPopover();
    // Two hides in one task: the first one's timer runs before the second one's, and leaves the
    // second record (read by a timer queued between the two).
    let between: boolean | undefined;
    noteClosing(element);
    setTimeout(() => {
      between = popoverHideRunning();
    }, 0);
    noteOpening(element);
    noteClosing(element);
    vi.runOnlyPendingTimers();
    expect(between).toBe(true);
    expect(popoverHideRunning()).toBe(false);
    element.hidePopover();
  });

  it("an unmounted part is not kept: removed while recorded, it is gone a timer task later", () => {
    vi.useFakeTimers();
    onCleanup(() => vi.useRealTimers());
    const element = shownPopover();
    noteClosing(element);
    element.remove();
    vi.advanceTimersToNextTimer();
    // Connected again and shown, it would count if it were still recorded.
    document.body.append(element);
    element.showPopover();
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
