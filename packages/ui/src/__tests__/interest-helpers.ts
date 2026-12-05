// jsdom helpers shared by tooltip.test.tsx and hover-card.test.tsx, the two components opened by
// hover and keyboard focus: the `:focus-visible` modality stub, fake timeouts that Testing Library
// and user-event advance, an Escape key-down and an awaited render.
import { act, render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

/** The last input kind, which decides `:focus-visible` in `stubFocusVisible`'s model. */
export interface InputModality {
  /** Marks the last input as a key press (focus moved now is visible). */
  keyboard(): void;
  /** Marks the last input as a pointer press. */
  pointer(): void;
}

/**
 * jsdom's `:focus-visible` (via @asamuzakjp/dom-selector) keeps heuristic state across tests, so
 * after a few tests a Tab-focused element stops matching. This stubs `matches(":focus-visible")`
 * with the browser rule the Tooltip and the HoverCard rely on: focus is visible when the last
 * input was a key press, not a pointer press. Registers a `beforeEach` and an `afterEach` for the
 * calling file, so call it once at the file's top level (a module's own top-level hooks would
 * apply to the first file of a worker only: the jsdom project shares the module graph).
 */
export function stubFocusVisible(): InputModality {
  let lastInputWasKeyboard = false;
  const onKeyInput = () => {
    lastInputWasKeyboard = true;
  };
  const onPointerInput = () => {
    lastInputWasKeyboard = false;
  };
  beforeEach(() => {
    lastInputWasKeyboard = false;
    document.addEventListener("keydown", onKeyInput, true);
    document.addEventListener("pointerdown", onPointerInput, true);
    document.addEventListener("mousedown", onPointerInput, true);
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      if (selector === ":focus-visible") {
        return this === this.ownerDocument.activeElement && lastInputWasKeyboard;
      }
      return matches.call(this, selector);
    });
  });
  afterEach(() => {
    document.removeEventListener("keydown", onKeyInput, true);
    document.removeEventListener("pointerdown", onPointerInput, true);
    document.removeEventListener("mousedown", onPointerInput, true);
  });
  return {
    keyboard: onKeyInput,
    pointer: onPointerInput,
  };
}

/**
 * Fakes `setTimeout` and `clearTimeout`. Testing Library's async wrapper waits on a
 * `setTimeout(0)` and only advances it when it sees Jest's fake timers, so a minimal `jest`
 * global pointing at vitest's clock is installed too. Undone by `restoreRealTimers`.
 */
export function fakeTimeouts(): void {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  (globalThis as { jest?: unknown }).jest = {
    advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
  };
}

/** Real timers again, and no `jest` global (`fakeTimeouts`); for an `afterEach`. */
export function restoreRealTimers(): void {
  vi.useRealTimers();
  delete (globalThis as { jest?: unknown }).jest;
}

/** A `user-event` instance that advances the fake clock (`fakeTimeouts`). */
export function timerUser(): UserEvent {
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
}

/** Dispatches a cancelable, bubbling Escape `keydown` at `target` inside `act`. */
export function escape(
  target: Element = document.activeElement ?? document.body,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

/** Renders inside an awaited `act` so React can attach its ping to a suspending child. */
export async function renderAsync(ui: ReactNode): Promise<void> {
  await act(async () => {
    render(ui);
  });
}
