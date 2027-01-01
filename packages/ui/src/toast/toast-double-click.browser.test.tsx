// A double click on Toast.Close dismisses one toast (conventions 3.9.21, #373), with real input.
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, inject, it, vi } from "vitest";
import type { TestContext } from "vitest";
import { server, userEvent } from "vitest/browser";
import { mouse, touch } from "../__tests__/browser-commands.js";
import {
  addStyle,
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  sleep,
} from "../__tests__/browser-helpers.js";
import { createToastManager, Toast } from "./index.js";
import type { ToastManager } from "./index.js";

/** The titles of the toasts that are not leaving. */
const left = () =>
  [...document.querySelectorAll(".toast:not([data-ending])")]
    .map((toast) => toast.firstElementChild!.textContent)
    .join("");

/** When each press went down. */
let downs: number[] = [];
beforeEach(() => {
  leaveActEnvironment();
  downs = [];
  const onDown = (event: Event) => void downs.push(event.timeStamp);
  window.addEventListener("pointerdown", onDown, true);
  return () => window.removeEventListener("pointerdown", onDown, true);
});
afterEach(async () => {
  if (server.browser === "chromium") await touch.releaseHeld();
});

/** On a slow machine a press comes too late to say anything: a failure in CI, skipped elsewhere. */
function expectWithin(context: TestContext, gap: number): void {
  if (gap <= 500) return;
  const late = `the press came ${Math.round(gap)} ms after the one before`;
  if (inject("strictInputTiming")) throw new Error(late);
  context.skip(late);
}

interface Options {
  readonly edge?: "top" | "bottom";
  readonly exit?: number;
  readonly limit?: number;
}

/** Shows a toast for each letter, and returns the place of the first one's Close. */
async function show(titles: string, { edge = "top", exit = 0, limit = 9 }: Options = {}) {
  addStyle(`
    .toasts { position: fixed; inset: auto; ${edge}: 16px; right: 16px; margin: 0; padding: 0;
      border: 0; width: 240px; }
    .toasts:popover-open { display: flex; gap: 8px;
      flex-direction: ${edge === "top" ? "column" : "column-reverse"}; }
    .toast { height: 50px; ${exit > 0 ? `transition: opacity ${exit}ms;` : ""} }
    .toast[data-ending] { opacity: 0; }
    .toast button { width: 40px; height: 30px; }`);
  const manager: ToastManager = createToastManager();
  const closed = vi.fn();
  render(
    <Toast.Viewport manager={manager} className="toasts" limit={limit}>
      {({ toasts, queued }) => (
        <>
          {toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast} className="toast">
              <Toast.Title />
              <Toast.Close data-testid="close">x</Toast.Close>
            </Toast.Root>
          ))}
          {toasts.length + queued > 1 && (
            <button type="button" data-testid="clear" onClick={() => manager.dismiss()}>
              Clear all
            </button>
          )}
        </>
      )}
    </Toast.Viewport>,
  );
  for (const title of titles) manager({ title, duration: null, onClose: () => closed(title) });
  const shown = Math.min(titles.length, limit);
  await vi.waitFor(() => expect(screen.getAllByTestId("close")).toHaveLength(shown));
  await sleep(50);
  const { left: x, top: y } = screen.getAllByTestId("close")[0]!.getBoundingClientRect();
  return { x: Math.round(x) + 10, y: Math.round(y) + 10, closed };
}

describe.each(["top", "bottom"] as const)("the region at the %s", (edge) => {
  describe.each([0, 100])("an exit of %d ms", (exit) => {
    it("a double click dismisses one toast, a click after 500 ms the next", async (context) => {
      const at = await show("ABC", { edge, exit });
      await mouse.click(at.x, at.y);
      // Until the next toast is at this place.
      await vi.waitFor(() => expect(screen.getAllByTestId("close")).toHaveLength(2));
      await mouse.click(at.x, at.y);
      await quietPeriod(50, "a second dismissal");
      expectWithin(context, downs[1]! - downs[0]!);
      expect(left()).toBe("BC");
      await sleep(550);
      await mouse.click(at.x, at.y);
      await vi.waitFor(() => expect(left()).toBe("C"));
      expect(at.closed.mock.calls.flat()).toEqual(["A", "B"]);
    });
  });
});

it("a single click after 500 ms dismisses the next", async () => {
  const at = await show("ABC");
  await mouse.click(at.x, at.y);
  await sleep(550);
  await mouse.click(at.x, at.y);
  await vi.waitFor(() => expect(left()).toBe("C"));
});

it("of a fast series, every second click: a swallowed one starts no new wait", async (context) => {
  const at = await show("ABCDE");
  for (let i = 0; i < 4; i++) {
    await mouse.click(at.x, at.y);
    await sleep(60);
  }
  expectWithin(context, Math.max(downs[1]! - downs[0]!, downs[3]! - downs[2]!));
  await vi.waitFor(() => expect(left()).toBe("CDE"));
  await quietPeriod(50, "a third dismissal");
  expect(left()).toBe("CDE");
});

it("the keyboard is never swallowed, also right after a click", async () => {
  const at = await show("ABCD");
  await mouse.click(at.x, at.y);
  await vi.waitFor(() => expect(left()).toBe("BCD"));
  for (const rest of ["CD", "D"]) {
    screen.getAllByTestId("close")[0]!.focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(left()).toBe(rest));
  }
});

it("after the last toast, the page under it does not get the press", async (context) => {
  const pressed = vi.fn();
  const at = await show("A");
  const button = document.createElement("button");
  button.style.cssText = "position: fixed; inset: 0; width: 100%; height: 100%;";
  for (const type of ["pointerdown", "mousedown", "click"]) {
    button.addEventListener(type, () => pressed(type));
  }
  document.body.append(button);
  onCleanup(() => button.remove());
  await mouse.click(at.x, at.y);
  await vi.waitFor(() => expect(document.elementFromPoint(at.x, at.y)).toBe(button));
  await mouse.click(at.x, at.y);
  await quietPeriod(50, "a press on the page");
  expectWithin(context, downs[1]! - downs[0]!);
  expect(pressed).not.toHaveBeenCalled();
  await mouse.click(at.x, at.y);
  await vi.waitFor(() => expect(pressed).toHaveBeenCalledWith("click"));
});

// Real touch input exists in Chromium only.
it.runIf(server.browser === "chromium")("a double tap dismisses one toast", async (context) => {
  const at = await show("ABC");
  for (let i = 0; i < 2; i++) {
    await touch.start(at.x, at.y);
    await touch.end();
    await vi.waitFor(() => expect(left()).toBe("BC"));
  }
  await quietPeriod(100, "the late `click` of the tap");
  expectWithin(context, downs[1]! - downs[0]!);
  expect(left()).toBe("BC");
});

it("the docs' Clear all button: every toast goes, queued ones too", async () => {
  const at = await show("ABCDE", { limit: 2 });
  await userEvent.click(screen.getByTestId("clear"));
  await vi.waitFor(() => expect(at.closed.mock.calls.flat().join("")).toBe("ABCDE"));
  await quietPeriod(100, "a queued toast shows");
  expect(document.querySelectorAll(".toast")).toHaveLength(0);
});
