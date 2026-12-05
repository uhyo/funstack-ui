// Shared jsdom rows for the Escape the library handles in JS (conventions 15,
// internal/escape-key.ts), one driver per handler: the non-modal Dialog, a Toast, the Tooltip and
// the HoverCard (layers that record the Escape and decide last), and the TextField, NumberField
// and Combobox inputs and the Menubar's held Trigger (parts that act on the key themselves). The
// same five rules for each (#270, memo/reviewer/refactor-audit-2.md 1.5):
//
// 1. An Escape request acts, and is consumed exactly when it closes or reverts something (rule 3;
//    the Menubar's end of menu mode is not consumed).
// 2. A `preventDefault()` by the page before the handler decides keeps it from acting (rule 2).
// 3. A `stopPropagation()` above it is no signal (rule 4): the part acts in its own handler, a
//    layer decides after the dispatch.
// 4. An Escape of an IME composition (`isComposing`, `keyCode` 229) does nothing (rule 1).
// 5. No `keydown` listener the Escape added stays on the window once it was decided.
//
// The per-component files keep their own Escape rows (stand-down snapshots, order between
// layers, focus, details); these pin the common rule for all eight at once.
import { act } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { flushTasks } from "./helpers.js";

/** What a driver's `setup` gives the rows. */
export interface EscapeLayerSetup {
  /** Where the Escape is dispatched (the focused element of a real Escape). */
  readonly target: () => Element;
  /**
   * Whether the handler acted (closed the layer, reverted the text, ended menu mode). Read once,
   * at the end of a row: it may probe with input of its own (the Menubar's next arrow key).
   */
  readonly acted: () => boolean | Promise<boolean>;
}

export interface EscapeLayerDriver {
  /** The describe block's name (`"non-modal Dialog"`). */
  readonly name: string;
  /** What acting means, for the titles (`"closes"`, `"reverts the draft"`). */
  readonly does: string;
  /**
   * Renders the component inside `wrap` (an ancestor element the rows may give a React
   * `onKeyDown`), brings it to where an Escape is its to take (shown, a draft typed, menu mode
   * held), and returns the target and the probe.
   */
  readonly setup: (wrap: (children: ReactNode) => ReactNode) => Promise<EscapeLayerSetup>;
  /** Acting consumes the Escape (`preventDefault()`): false for the Menubar (rule 3). */
  readonly consumes: boolean;
}

/** A real-looking Escape `keydown` (bubbles, cancelable, composed) dispatched at `target`. */
function escape(target: Element, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

/**
 * The `keydown` listeners added to the window while the spy runs and not removed since (a
 * removal of a listener added before the spy is not counted).
 */
function watchWindowKeydown() {
  const win = document.defaultView!;
  const add = vi.spyOn(win, "addEventListener");
  const remove = vi.spyOn(win, "removeEventListener");
  return {
    live: () => {
      const steps = [
        ...add.mock.calls.map((args, i) => ({
          args,
          add: true,
          at: add.mock.invocationCallOrder[i]!,
        })),
        ...remove.mock.calls.map((args, i) => ({
          args,
          add: false,
          at: remove.mock.invocationCallOrder[i]!,
        })),
      ].sort((a, b) => a.at - b.at);
      const live = new Set<unknown>();
      for (const { args, add: isAdd } of steps) {
        if (args[0] !== "keydown") continue;
        if (isAdd) live.add(args[1]);
        else live.delete(args[1]);
      }
      return live.size;
    },
  };
}

const plain = (children: ReactNode) => children;

export function describeEscapeLayer(driver: EscapeLayerDriver): void {
  describe(`${driver.name}: the Escape handled in JS (conventions 15, shared escape-layer suite)`, () => {
    it(`an Escape ${driver.does}${driver.consumes ? " and is consumed" : "; not consumed"}`, async () => {
      const { target, acted } = await driver.setup(plain);
      const event = escape(target());
      await flushTasks(2);
      expect(await acted()).toBe(true);
      expect(event.defaultPrevented).toBe(driver.consumes);
    });

    it("a preventDefault() at the target before it: nothing happens", async () => {
      const { target, acted } = await driver.setup(plain);
      const element = target();
      const prevent = (event: Event) => event.preventDefault();
      element.addEventListener("keydown", prevent);
      try {
        escape(element);
        await flushTasks(2);
      } finally {
        element.removeEventListener("keydown", prevent);
      }
      expect(await acted()).toBe(false);
    });

    it(`a React onKeyDown above it that stops propagation: it still ${driver.does}`, async () => {
      const { target, acted } = await driver.setup((children) => (
        <div onKeyDown={(event) => event.stopPropagation()}>{children}</div>
      ));
      escape(target());
      await flushTasks(2);
      expect(await acted()).toBe(true);
    });

    it.each([{ isComposing: true }, { keyCode: 229 }])(
      "an Escape of an IME composition (%o) does nothing",
      async (init) => {
        const { target, acted } = await driver.setup(plain);
        const event = escape(target(), init);
        await flushTasks(2);
        expect(await acted()).toBe(false);
        expect(event.defaultPrevented).toBe(false);
      },
    );

    it("no keydown listener the Escape added stays on the window", async () => {
      const { target, acted } = await driver.setup(plain);
      const spy = watchWindowKeydown();
      escape(target());
      await flushTasks(2);
      expect(await acted()).toBe(true);
      expect(spy.live()).toBe(0);
    });
  });
}
