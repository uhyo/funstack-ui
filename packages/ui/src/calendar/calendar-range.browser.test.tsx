// Ranges of a Calendar with a real pointer and real keys (design/components/calendar.md 6).
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mouse, touch } from "../__tests__/browser-commands.js";
import { leaveActEnvironment, onCleanup, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName, supportsAriaNotify } from "../__tests__/engine.js";
import { Dialog } from "../dialog/index.js";
import type { DateRange } from "../internal/date/date-like.js";
import { Popover } from "../popover/index.js";
import { Calendar } from "./index.js";

const day = (n: number) =>
  screen.getByTestId("grid").querySelector(`td[aria-label$="January ${n}, 2027"]`)!;
const marked = (attribute: string) =>
  [...screen.getByTestId("grid").querySelectorAll(`td[${attribute}]`)].map((td) =>
    Number(td.textContent),
  );
const save = vi.fn((_next: DateRange | null) => {});
const calls = () => save.mock.calls.map(([next]) => next && `${next.start}/${next.end}`);
const at = (element: Element) => {
  const box = element.getBoundingClientRect();
  return [box.left + box.width / 2, box.top + box.height / 2] as const;
};

const calendar = (
  <Calendar.Root
    selectionMode="range"
    locale="en-US"
    defaultValue={{ start: "2027-01-10", end: "2027-01-12" }}
    valueChangeAction={save}
  >
    <Calendar.Heading />
    <Calendar.Next data-testid="next">n</Calendar.Next>
    <Calendar.Grid data-testid="grid" />
  </Calendar.Root>
);
const setup = () => {
  onCleanup(leaveActEnvironment());
  save.mockClear();
};

describe("Calendar, ranges in an engine", () => {
  it("click, hover, click", async () => {
    setup();
    render(calendar);
    await user.click(day(20));
    await mouse.move(...at(day(22)));
    await expect.poll(() => marked("data-range-preview")).toEqual([20, 21, 22]);
    await user.click(day(22));
    await expect.poll(() => marked("aria-selected")).toEqual([20, 21, 22]);
    expect(calls()).toEqual(["2027-01-20/2027-01-22"]);
  });

  it("a double click is two picks: a range of one day", async () => {
    setup();
    render(calendar);
    const [x, y] = at(day(20));
    for (const _press of [1, 2]) {
      await mouse.move(x, y);
      await mouse.down(x, y);
      await mouse.up(x, y);
    }
    await expect.poll(calls).toEqual(["2027-01-20/2027-01-20"]);
    expect(marked("aria-selected")).toEqual([20]);
  });

  it("Shift+click picks the end, and selects no text", async () => {
    setup();
    render(calendar);
    const [x, y] = at(day(15));
    await user.keyboard("{Shift>}");
    await mouse.move(x, y);
    await mouse.down(x, y);
    await mouse.up(x, y);
    await user.keyboard("{/Shift}");
    await expect.poll(calls).toEqual(["2027-01-10/2027-01-15"]);
    expect(String(getSelection())).toBe("");
    expect(document.activeElement).toBe(day(15));
  });

  it.runIf(supportsAriaNotify)(
    "a screen reader hears the two picks, and the start again at Tab",
    async () => {
      setup();
      render(calendar);
      const said = vi.spyOn(
        screen.getByTestId("grid") as unknown as { ariaNotify: (text: string) => void },
        "ariaNotify",
      );
      const START = ["Start: Wednesday, January 20, 2027. Choose the end date."];
      const heard = () =>
        said.mock.calls.splice(0).map(([message]) => message.replace(/\s+/g, " "));
      await user.click(day(20));
      await expect.poll(() => marked("aria-selected")).toEqual([20]);
      expect(heard()).toEqual(START);
      screen.getByTestId("next").focus();
      await user.keyboard("{Tab}");
      expect(document.activeElement).toBe(day(20));
      expect(heard()).toEqual(START);
      screen.getByTestId("next").focus();
      await user.click(day(22));
      await expect.poll(() => marked("aria-selected")).toEqual([20, 21, 22]);
      expect(heard()).toEqual(["Wednesday, January 20 – Friday, January 22, 2027"]);
    },
  );

  it("days that change under a resting pointer do not move the preview", async () => {
    setup();
    render(calendar);
    await user.click(day(20));
    await user.keyboard("{PageDown}");
    await expect.poll(() => screen.queryByText("February 2027")).not.toBeNull();
    await sleep(150);
    // Up to 20 February, where the focus is, whatever day has come under the pointer.
    expect(marked("data-range-preview").at(-1)).toBe(20);
  });

  it.runIf(browserName === "chromium")("two taps", async () => {
    setup();
    render(calendar);
    for (const n of [20, 23]) {
      await touch.start(...at(day(n)));
      await touch.end();
    }
    await expect.poll(calls).toEqual(["2027-01-20/2027-01-23"]);
  });

  it.each([
    [
      "Popover",
      <Popover.Root key="p" defaultOpen={false}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Stay">
          {calendar}
        </Popover.Popup>
      </Popover.Root>,
    ],
    [
      "Dialog",
      <Dialog.Root key="d">
        <Dialog.Trigger>Open</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" aria-label="Stay">
          {calendar}
        </Dialog.Popup>
      </Dialog.Root>,
    ],
  ])("in a %s, the first Escape drops the first pick and the second closes", async (_name, ui) => {
    setup();
    render(ui);
    const isOpen = () => document.querySelector(":popover-open, dialog[open]") !== null;
    await user.click(screen.getByText("Open"));
    await expect.poll(isOpen).toBe(true);
    await user.click(day(20));
    await expect.poll(() => marked("aria-selected")).toEqual([20]);
    await user.keyboard("{Escape}");
    await expect.poll(() => marked("aria-selected")).toEqual([10, 11, 12]);
    await sleep(100);
    expect(isOpen()).toBe(true);
    await user.keyboard("{Escape}");
    await expect.poll(isOpen).toBe(false);
  });
});
