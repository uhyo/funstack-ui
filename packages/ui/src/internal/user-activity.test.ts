// The user is in the middle of something (conventions 3.3.1 rule 6): what begins it, and that every
// way it can end is noticed. Real input is in field/late-commit.browser.test.tsx.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import { flushTasks } from "../__tests__/helpers.js";
import { watchUserActivity } from "./user-activity.js";

const settled = vi.fn();
let input: HTMLInputElement;
let own: HTMLInputElement;
let activity: ReturnType<typeof watchUserActivity>;
const busy = () => activity.isBusy((node) => node === own);

beforeEach(() => {
  settled.mockReset();
  input = document.body.appendChild(document.createElement("input"));
  own = document.body.appendChild(document.createElement("input"));
  activity = watchUserActivity(document, settled);
  onCleanup(() => activity.release());
});

function fire(target: EventTarget, type: string, init: Record<string, unknown> = {}): void {
  const event = new Event(type, { bubbles: true });
  for (const [key, value] of Object.entries(init)) Object.defineProperty(event, key, { value });
  target.dispatchEvent(event);
}
const press = (init = {}) => fire(input, "pointerdown", { button: 0, pointerId: 1, ...init });
const type = (target = input) => {
  target.focus();
  fire(target, "input");
};
async function expectEnd(end: () => void): Promise<void> {
  expect(busy()).toBe(true);
  await flushTasks(1);
  settled.mockClear();
  end();
  await flushTasks(1);
  expect(settled).toHaveBeenCalled();
  expect(busy()).toBe(false);
}

it.each<[string, () => void]>([
  ["change", () => fire(input, "change")],
  ["blur", () => input.blur()],
  ["the window's blur", () => fire(window, "blur")],
  ["removal", () => input.remove()],
])("typing ends with %s", async (_, end) => {
  type();
  await expectEnd(end);
});

it("typing in the watcher's own element does not count; a checkbox is not typing", () => {
  type(own);
  expect(busy()).toBe(false);
  type();
  expect(busy()).toBe(true);
  own.focus();
  fire(input, "input");
  // Not the focused element: a script, or a control that takes no focus.
  expect(busy()).toBe(false);
});

it.each<[string, () => void]>([
  ["pointerup", () => fire(document.body, "pointerup", { pointerId: 1 })],
  ["pointercancel", () => fire(input, "pointercancel", { pointerId: 1 })],
  ["a move with no button", () => fire(input, "pointermove", { pointerId: 1, buttons: 0 })],
  [
    "a capture lost at the release",
    () => fire(input, "lostpointercapture", { pointerId: 1, buttons: 0 }),
  ],
  ["the window's blur", () => fire(window, "blur")],
])("a press ends with %s", async (_, end) => {
  press();
  await expectEnd(end);
});

it("a press goes on: moved, captured by another element, one of two fingers lifted, target removed", () => {
  press();
  fire(input, "pointermove", { pointerId: 1, buttons: 1 });
  fire(input, "lostpointercapture", { pointerId: 1, buttons: 1 });
  press({ pointerId: 2 });
  fire(input, "pointerup", { pointerId: 2 });
  input.remove();
  expect(busy()).toBe(true);
});

it("the other mouse buttons do not count", () => {
  press({ button: 2 });
  expect(busy()).toBe(false);
});

it.each<[string, () => void]>([
  [
    "its release, on another element",
    () => fire(document.body, "keyup", { code: "ArrowUp", key: "ArrowUp" }),
  ],
  ["the release of Cmd", () => fire(input, "keyup", { code: "MetaLeft", key: "Meta" })],
  ["the window's blur", () => fire(window, "blur")],
])("a held key ends with %s", async (_, end) => {
  fire(input, "keydown", { code: "ArrowUp", key: "ArrowUp" });
  fire(input, "keyup", { code: "KeyA", key: "a" });
  await expectEnd(end);
});

describe("a key whose `keyup` is lost or has another `code` (an IME)", () => {
  const hold = (key: string) => {
    input.focus();
    fire(input, "keydown", { code: "KeyA", key });
    fire(input, "keyup", { code: "", key: "Process" });
  };

  it.each<[string, () => void]>([
    ["the blur of its target", () => input.blur()],
    ["the focus moving to another field", () => own.focus()],
  ])("ends with %s", async (_, end) => {
    hold("Process");
    await expectEnd(end);
  });

  it("ends with a press, and is checked at the release", async () => {
    hold("ArrowDown");
    await flushTasks(1);
    settled.mockClear();
    press();
    expect(busy()).toBe(true);
    fire(input, "pointerup", { pointerId: 1 });
    await flushTasks(1);
    expect(settled).toHaveBeenCalled();
    expect(busy()).toBe(false);
  });

  it("another element's focusout does not end it", () => {
    hold("a");
    fire(document.body, "focusout");
    expect(busy()).toBe(true);
  });

  it("an arrow key that moves the focus between items is still held, until focus is lost", () => {
    const next = document.body.appendChild(document.createElement("input"));
    hold("ArrowDown");
    next.focus();
    expect(busy()).toBe(true);
    next.blur();
    expect(busy()).toBe(false);
  });
});

it("a modifier, and a key in the watcher's own element, do not count", () => {
  fire(input, "keydown", { code: "ShiftLeft", key: "Shift" });
  fire(own, "keydown", { code: "Enter", key: "Enter" });
  expect(busy()).toBe(false);
});

it("handlers that stop the events change nothing", async () => {
  const stop = (event: Event) => event.stopImmediatePropagation();
  for (const name of ["pointerdown", "pointerup"]) {
    document.addEventListener(name, stop, true);
    onCleanup(() => document.removeEventListener(name, stop, true));
  }
  press();
  await expectEnd(() => fire(input, "pointerup", { pointerId: 1 }));
});

it("shares the listeners, and removes them with the last watcher", async () => {
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const other = vi.fn();
  const second = watchUserActivity(document, other);
  expect(add).not.toHaveBeenCalled();
  press();
  activity.release();
  activity.release();
  expect(remove).not.toHaveBeenCalled();
  fire(input, "pointerup", { pointerId: 1 });
  await flushTasks(1);
  expect(other).toHaveBeenCalled();
  expect(settled).not.toHaveBeenCalled();
  second.release();
  expect(remove).toHaveBeenCalled();
  // A new watcher starts clean.
  activity = watchUserActivity(document, settled);
  expect(busy()).toBe(false);
  const added = add.mock.calls.length;
  activity.release();
  expect(remove.mock.calls.length).toBe(2 * added);
});
