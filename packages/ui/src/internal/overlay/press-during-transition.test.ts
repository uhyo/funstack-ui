// The document listener of the press during a view transition (conventions 3.9.19). jsdom has no
// view transitions and no hit test; the behaviour is in press-during-transition.browser.test.tsx.
import { expect, it, vi } from "vitest";
import { onCleanup } from "../../__tests__/cleanups.js";
import { endTransitionOnPress, uncoveredTarget } from "./press-during-transition.js";

function dialog(): HTMLDialogElement {
  const element = document.createElement("dialog");
  document.body.append(element);
  return element;
}

function toggle(element: HTMLDialogElement, open: boolean): void {
  element.toggleAttribute("open", open);
  element.dispatchEvent(new Event("toggle"));
}

it("listens once per document, and only while a popup is shown", () => {
  const add = vi.spyOn(document, "addEventListener");
  const remove = vi.spyOn(document, "removeEventListener");
  const count = (spy: typeof add | typeof remove) =>
    (spy.mock.calls as unknown[][]).filter(([type]) => type === "pointerdown").length;
  const [first, second] = [dialog(), dialog()];
  const stops = [endTransitionOnPress(first), endTransitionOnPress(second)];
  expect(count(add)).toBe(0);
  toggle(first, true);
  toggle(second, true);
  toggle(second, true);
  expect(count(add)).toBe(1);
  toggle(first, false);
  expect(count(remove)).toBe(0);
  // Unmounted while shown: no `toggle` comes.
  stops[1]!();
  expect(count(remove)).toBe(1);
  toggle(first, true);
  expect(count(add)).toBe(2);
  stops[0]!();
  expect(count(remove)).toBe(2);
});

it("does nothing without `document.activeViewTransition`", () => {
  const element = dialog();
  onCleanup(endTransitionOnPress(element));
  toggle(element, true);
  const press = new MouseEvent("pointerdown", { bubbles: true });
  document.documentElement.dispatchEvent(press);
  expect(uncoveredTarget(press)).toBeUndefined();
});
