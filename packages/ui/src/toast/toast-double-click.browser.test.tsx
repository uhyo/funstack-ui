// A double click on Toast.Close or Toast.Action is for one toast (conventions 3.9.21, #373), with real input.
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, inject, it, vi } from "vitest";
import type { TestContext } from "vitest";
import { server, userEvent } from "vitest/browser";
import { deferred } from "../__tests__/helpers.js";
import { mouse, touch } from "../__tests__/browser-commands.js";
import {
  addStyle,
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  sleep,
} from "../__tests__/browser-helpers.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { createToastManager, Toast } from "./index.js";
import type { ToastActionProps, ToastManager } from "./index.js";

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
  /** The action of each toast that has one. */
  readonly undo?: (title: string) => unknown;
  /** The toasts with an action. */
  readonly undoable?: string;
  readonly actionProps?: ToastActionProps;
}

/** Shows a toast for each letter, and returns the place of the first one's first button. */
async function show(
  titles: string,
  {
    edge = "top",
    exit = 0,
    limit = 9,
    undo,
    undoable = undo ? titles : "",
    actionProps,
  }: Options = {},
) {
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
  const reported = vi.fn();
  render(
    <ActionErrorProvider onError={reported}>
      <Toast.Viewport manager={manager} className="toasts" limit={limit}>
        {({ toasts, queued }) => (
          <>
            {toasts.map((toast) => (
              <Toast.Root key={toast.id} toast={toast} className="toast">
                <Toast.Title />
                <Toast.Action {...actionProps} />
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
      </Toast.Viewport>
    </ActionErrorProvider>,
  );
  for (const title of titles) {
    const action = { label: "Undo", action: async () => void (await undo?.(title)) };
    manager({
      title,
      duration: null,
      onClose: () => closed(title),
      ...(undoable.includes(title) && { action }),
    });
  }
  const shown = Math.min(titles.length, limit);
  await vi.waitFor(() => expect(screen.getAllByTestId("close")).toHaveLength(shown));
  await sleep(50);
  const { left: x, top: y } = document.querySelector(".toast button")!.getBoundingClientRect();
  return { x: Math.round(x) + 10, y: Math.round(y) + 10, closed, reported };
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

describe("Toast.Action", () => {
  describe.each([0, 100])("an exit of %d ms", (exit) => {
    it("two Undo toasts: a double click runs one, a click after 500 ms the next", async (context) => {
      const undo = vi.fn();
      const at = await show("ABC", { undo, exit });
      await mouse.click(at.x, at.y);
      await vi.waitFor(() => expect(screen.getAllByText("Undo")).toHaveLength(2));
      await mouse.click(at.x, at.y);
      await quietPeriod(50, "a second action");
      expectWithin(context, downs[1]! - downs[0]!);
      expect(undo.mock.calls.flat()).toEqual(["A"]);
      expect(left()).toBe("BC");
      await sleep(550);
      await mouse.click(at.x, at.y);
      await vi.waitFor(() => expect(left()).toBe("C"));
      expect(undo.mock.calls.flat()).toEqual(["A", "B"]);
    });
  });

  it("the Close of the next toast at this place is not pressed either", async (context) => {
    const undo = vi.fn();
    const at = await show("ABC", { undo, undoable: "A" });
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(screen.getAllByTestId("close")).toHaveLength(2));
    await mouse.click(at.x, at.y);
    await quietPeriod(50, "a dismissal");
    expectWithin(context, downs[1]! - downs[0]!);
    expect(left()).toBe("BC");
  });

  it("an action that ends between the clicks, with another label meanwhile", async (context) => {
    const work = deferred();
    const undo = vi.fn((_title: string) => work.promise);
    const at = await show("ABC", {
      undo,
      actionProps: {
        children: ({ pending }) => (pending ? <i key="busy">...</i> : <b key="idle">Undo</b>),
      },
    });
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(screen.getAllByText("Undo")).toHaveLength(2));
    work.resolve();
    await vi.waitFor(() => expect(screen.getAllByTestId("close")).toHaveLength(2));
    await mouse.click(at.x, at.y);
    await quietPeriod(50, "a second action");
    expectWithin(context, downs[1]! - downs[0]!);
    expect(undo.mock.calls.flat()).toEqual(["A"]);
    expect(left()).toBe("BC");
  });

  it("a slow action: the second click meets the same toast, and the time counts from the click", async () => {
    const work = deferred();
    const undo = vi.fn((_title: string) => work.promise);
    const at = await show("ABC", { undo });
    await mouse.click(at.x, at.y);
    await mouse.click(at.x, at.y);
    await sleep(600);
    expect(undo.mock.calls.flat()).toEqual(["A"]);
    expect(left()).toBe("ABC");
    work.resolve();
    await vi.waitFor(() => expect(screen.getAllByTestId("close")).toHaveLength(2));
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(left()).toBe("C"));
    expect(undo.mock.calls.flat()).toEqual(["A", "B"]);
  });

  it("a late close does not end the wait of a newer click", async (context) => {
    const work = deferred();
    const undo = vi.fn((_title: string) => work.promise);
    const at = await show("ABCD", { undo, undoable: "A" });
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(undo).toHaveBeenCalled());
    // The Close of C.
    const close = screen.getAllByTestId("close")[2]!.getBoundingClientRect();
    const [x, y] = [Math.round(close.x) + 10, Math.round(close.y) + 10];
    await mouse.click(x, y);
    await vi.waitFor(() => expect(left()).toBe("ABD"));
    work.resolve();
    await vi.waitFor(() => expect(left()).toBe("BD"));
    const pressed = vi.fn();
    window.addEventListener("click", pressed);
    onCleanup(() => window.removeEventListener("click", pressed));
    await mouse.click(x, y);
    await quietPeriod(50, "the second press of the double click");
    expectWithin(context, downs[2]! - downs[1]!);
    expect(pressed).not.toHaveBeenCalled();
  });

  it("an action that fails leaves the toast, and the next click runs it again", async () => {
    const undo = vi.fn((_title: string) => Promise.reject(new Error("offline")));
    const at = await show("AB", { undo });
    for (const times of [1, 2]) {
      await mouse.click(at.x, at.y);
      await vi.waitFor(() => expect(at.reported).toHaveBeenCalledTimes(times));
    }
    expect(undo.mock.calls.flat()).toEqual(["A", "A"]);
    expect(left()).toBe("AB");
  });

  it("`closeOnActivate={false}`: the toast stays, and gets the second click", async () => {
    const undo = vi.fn();
    const at = await show("AB", { undo, actionProps: { closeOnActivate: false } });
    for (const times of [1, 2]) {
      await mouse.click(at.x, at.y);
      await vi.waitFor(() => expect(undo).toHaveBeenCalledTimes(times));
      // Until the action has ended.
      await vi.waitFor(() => expect(document.querySelector("[data-pending]")).toBeNull());
    }
    expect(undo.mock.calls.flat()).toEqual(["A", "A"]);
    expect(left()).toBe("AB");
  });

  it('`whilePending="run"`: both clicks run it, and it closes once', async () => {
    const work = deferred();
    const undo = vi.fn((_title: string) => work.promise);
    const at = await show("ABC", { undo, actionProps: { whilePending: "run" } });
    await mouse.click(at.x, at.y);
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(undo.mock.calls.flat()).toEqual(["A", "A"]));
    work.resolve();
    await vi.waitFor(() => expect(left()).toBe("BC"));
    await quietPeriod(50, "a second close");
    expect(at.closed.mock.calls.flat()).toEqual(["A"]);
  });
});
