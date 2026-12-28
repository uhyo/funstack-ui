// A popover part's show the platform blocks (conventions 3.9.2.3): the Popup commits again a
// timer task later and shows then; what the blocked call consumed (`quietNextShow`) is put back;
// the third blocked retry in a row is thrown. The platform's block (another popover's show or
// hide running) is stood in for by a test-local wrapper of `showPopover` that throws
// `InvalidStateError` for the popup in a given number of tasks. The real sequences are the browser
// rows of fact-order.browser.test.tsx.
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { flushTasks, setupUser, errorProbe } from "../../__tests__/helpers.js";
import { Harness, isOpen, popup, trigger } from "../../__tests__/popover-harness.js";
import type { ActionFn } from "../../__tests__/popover-harness.js";

/**
 * Makes the popup's `showPopover()` throw `InvalidStateError` (the element stays hidden) in the
 * next `tasks` tasks that call it, as HTML does while a popover's show or hide runs: every call
 * of such a task is blocked (a hide blocks all the commits made inside it). A task ends at a
 * timer armed by its first blocked call, which runs before any timer the library arms after it.
 */
function blockShows(tasks: number) {
  const original = HTMLElement.prototype.showPopover;
  const counts = { calls: 0, tasks: 0, shown: 0 };
  let inTask = false;
  vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
    this: HTMLElement,
    options?: Parameters<HTMLElement["showPopover"]>[0],
  ) {
    if (this.dataset.testid === "popup" && (inTask || counts.tasks < tasks)) {
      if (!inTask) {
        inTask = true;
        counts.tasks++;
        setTimeout(() => {
          inTask = false;
        }, 0);
      }
      counts.calls++;
      throw new DOMException("A popover is being shown or hidden.", "InvalidStateError");
    }
    original.call(this, options);
    if (this.dataset.testid === "popup") counts.shown++;
  });
  return counts;
}

/**
 * Flushes one task at a time until `done()` (at most `rounds`): a retry's commit is a default-lane
 * render, which can take more than one timer round under load (CI's shared jsdom window).
 */
async function flushUntil(done: () => boolean, rounds = 100): Promise<void> {
  for (let i = 0; i < rounds && !done(); i++) await flushTasks(1);
}

describe("a blocked show of a popover part (conventions 3.9.2.3)", () => {
  for (const blocks of [1, 2]) {
    it(`blocked in ${blocks} task${blocks > 1 ? "s" : ""}: shown a task later, by one show`, async () => {
      const user = setupUser();
      render(<Harness mode="uncontrolled" />);
      const counts = blockShows(blocks);
      await user.click(trigger());
      await flushUntil(() => isOpen());
      expect(counts.tasks).toBe(blocks);
      expect(counts.shown).toBe(1);
      expect(isOpen()).toBe(true);
    });
  }

  it("blocked in every task: the third blocked retry is thrown (no loop)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = setupUser();
    const errors = errorProbe();
    render(<Harness mode="uncontrolled" errors={errors} />);
    const counts = blockShows(Infinity);
    await user.click(trigger());
    await flushUntil(() => errors.caught.mock.calls.length > 0);
    // The click's task, then two retry tasks; the third is thrown.
    expect(counts.tasks).toBe(3);
    const calls = counts.calls;
    expect(errors.caught).toHaveBeenCalledTimes(1);
    expect((errors.caught.mock.calls[0]![0] as DOMException).name).toBe("InvalidStateError");
    // Not a failed action.
    expect(errors.reported).not.toHaveBeenCalled();
    await flushTasks(3);
    expect(counts.calls).toBe(calls);
    expect(counts.tasks).toBe(3);
    expect(counts.shown).toBe(0);
  });

  it("the refused re-open blocked once: the show that succeeds is still quiet (quietNextShow put back)", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="controlled" refuseClose fact={fact} />);
    await user.click(trigger());
    await flushUntil(() => isOpen());
    expect(isOpen()).toBe(true);
    const outside = document.createElement("button");
    document.body.append(outside);
    try {
      const counts = blockShows(1);
      act(() => {
        popup().hidePopover();
        // Where the dismissal put focus.
        outside.focus();
      });
      expect(fact).toHaveBeenCalledTimes(1);
      await flushUntil(() => isOpen());
      expect(counts.tasks).toBe(1);
      expect(counts.shown).toBe(1);
      expect(isOpen()).toBe(true);
      // Quiet: the popup was `inert` for the call and the focusing steps moved nothing.
      expect(outside).toHaveFocus();
      expect(fact).toHaveBeenCalledTimes(1);
    } finally {
      outside.remove();
    }
  });
});
