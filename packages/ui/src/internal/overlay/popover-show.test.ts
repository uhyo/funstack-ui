// `tryShowPopover` (conventions 3.9.2.3): which throw of `showPopover()` is a show the platform
// blocked (`false`, made a task later by the caller) and which is thrown as before; the third
// blocked show in a row of one streak is thrown. The callers' retries are in
// blocked-show.test.tsx and the browser rows of fact-order.browser.test.tsx.
import { describe, expect, it } from "vitest";
import { onCleanup } from "../../__tests__/cleanups.js";
import { createBlockedShowRetry, isBlockedShow, tryShowPopover } from "./popover-show.js";

const invalidState = () => new DOMException("blocked", "InvalidStateError");

/** An element whose `showPopover()` throws `error` (an own property over the shim's method). */
function throwing<E extends HTMLElement>(element: E, error: () => unknown): E {
  element.showPopover = () => {
    throw error();
  };
  return element;
}

function connected<E extends HTMLElement>(element: E): E {
  document.body.append(element);
  onCleanup(() => element.remove());
  return element;
}

function popover(tag: "div" | "dialog" = "div"): HTMLElement {
  const element = document.createElement(tag);
  element.setAttribute("popover", "");
  return element;
}

describe("tryShowPopover: the blocked show (conventions 3.9.2.3)", () => {
  it("returns true for a show that returned", () => {
    const element = connected(popover());
    expect(tryShowPopover(element)).toBe(true);
    expect(element.matches(":popover-open")).toBe(true);
  });

  it("returns false for an InvalidStateError on a connected, hidden element with popover", () => {
    const element = throwing(connected(popover()), invalidState);
    expect(tryShowPopover(element)).toBe(false);
    expect(isBlockedShow(element, invalidState())).toBe(true);
  });

  it("returns false for a hidden <dialog popover> that is not open", () => {
    const element = throwing(connected(popover("dialog")), invalidState);
    expect(tryShowPopover(element)).toBe(false);
  });

  it("rethrows for a disconnected element", () => {
    const element = throwing(popover(), invalidState);
    expect(() => tryShowPopover(element)).toThrow(DOMException);
  });

  it("rethrows for an element without popover", () => {
    const element = throwing(connected(document.createElement("div")), invalidState);
    expect(() => tryShowPopover(element)).toThrow(DOMException);
  });

  it("rethrows for an open <dialog popover>", () => {
    const element = connected(popover("dialog")) as HTMLDialogElement;
    element.show();
    onCleanup(() => element.close());
    throwing(element, invalidState);
    expect(() => tryShowPopover(element)).toThrow(DOMException);
  });

  it("rethrows for an element already shown", () => {
    const element = connected(popover());
    element.showPopover();
    throwing(element, invalidState);
    expect(() => tryShowPopover(element)).toThrow(DOMException);
    element.hidePopover();
  });

  it("rethrows a TypeError and an error of another name", () => {
    expect(() => tryShowPopover(throwing(connected(popover()), () => new TypeError("no")))).toThrow(
      TypeError,
    );
    expect(() =>
      tryShowPopover(
        throwing(connected(popover()), () => new DOMException("x", "NotSupportedError")),
      ),
    ).toThrow(DOMException);
  });

  it("with a retry: armed once per task, the third blocked retry in a row is thrown, a show that returns starts the row again", () => {
    const element = throwing(connected(popover()), invalidState);
    const scheduled: (() => void)[] = [];
    const retries = { count: 0 };
    const retry = createBlockedShowRetry(
      () => retries.count++,
      (callback) => scheduled.push(callback),
    );
    // Two blocked calls in one task (two commits inside one hide): one retry armed.
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    expect(scheduled).toHaveLength(1);
    scheduled.shift()!();
    expect(retries.count).toBe(1);
    // The retry blocked again: armed a second time.
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    expect(scheduled).toHaveLength(1);
    scheduled.shift()!();
    // The third: thrown, nothing armed.
    let thrown: unknown;
    try {
      tryShowPopover(element, undefined, retry);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as DOMException).name).toBe("InvalidStateError");
    expect(scheduled).toHaveLength(0);
    // The thrown one still reads as a blocked show: a caller's own `catch` lets it through.
    expect(isBlockedShow(element, thrown)).toBe(true);

    // A show that returns starts the row again.
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    scheduled.shift()!();
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    scheduled.shift()!();
    delete (element as Partial<HTMLElement>).showPopover;
    expect(tryShowPopover(element, undefined, retry)).toBe(true);
    element.hidePopover();
    throwing(element, invalidState);
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    scheduled.shift()!();
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    expect(scheduled).toHaveLength(1);
    // `reset`: the row starts again and a cancelled retry is no longer counted as armed.
    retry.reset();
    expect(tryShowPopover(element, undefined, retry)).toBe(false);
    expect(scheduled).toHaveLength(2);
  });
});
