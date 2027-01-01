// Calendar (design/components/calendar.md, design/dates.md): the value-action conformance (driver
// in __tests__/drivers/calendar.tsx), then the grid of a month, the keys, picks, the shown month,
// months that load, forms, server HTML and hydration, and the dev warnings. Real time, real focus
// and streaming in the engines: calendar.browser.test.tsx. Types: calendar.types.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Component, Suspense, use, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { calendarDriver } from "../__tests__/drivers/calendar.js";
import {
  ErrorWatch,
  Gate,
  deferred,
  errorProbe,
  expectNotPending,
  expectPending,
  expectReported,
  flushTasks,
  fulfilledPromise,
  hydrateFromServer,
  hydrationGate,
  setupUser,
  silenceErrors,
  silenceWarnings,
} from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";
import { Tabs } from "../tabs/index.js";
import { Calendar } from "./index.js";
import type { CalendarRootSingleProps } from "./index.js";

const day = (date: string) => screen.getByTestId(date);
/** Not by its role: a query by role computes the styles of all the days each time. */
const grid = () => document.querySelector<HTMLElement>('table[role="grid"]')!;
const heading = () => screen.getByTestId("heading");
const root = () => screen.getByTestId("root");
const focused = () => (document.activeElement as HTMLElement | null)?.dataset.testid ?? null;
const selected = () =>
  [...document.querySelectorAll<HTMLElement>('td[aria-selected="true"]')].map(
    (el) => el.dataset.testid,
  );
const posted = (name = "due") =>
  [...document.querySelectorAll<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)].map(
    (el) => el.value,
  );
/** The day numbers by week, `""` for an empty cell, of the month on screen. */
const weeks = () =>
  [...grid().querySelectorAll<HTMLElement>("tbody:not([hidden]) tr")].map((row) =>
    [...row.children].map((cell) => cell.textContent),
  );
const weekdays = () => [...grid().querySelectorAll("th")].map((th) => th.textContent);

function Cal({
  children,
  ...props
}: Omit<CalendarRootSingleProps, "children"> & { children?: ReactNode }): ReactNode {
  return (
    <Calendar.Root data-testid="root" locale="en-US" today="2027-01-05" {...props}>
      <Calendar.Previous data-testid="previous" />
      <Calendar.Heading data-testid="heading" />
      <Calendar.Next data-testid="next" />
      <Calendar.Grid>
        <Calendar.Weekdays />
        {children ?? (
          <Calendar.Month>
            <Calendar.Days>
              {(date) => <Calendar.Day date={date} data-testid={date.toString()} />}
            </Calendar.Days>
          </Calendar.Month>
        )}
      </Calendar.Grid>
    </Calendar.Root>
  );
}

const monthName = (date: string) => date.slice(0, -3);
const focusDay = (date: string) => act(() => day(date).focus());

/** Keys one after another, as `{ key }` or `Shift+key`. */
async function press(...keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    const shiftKey = key.startsWith("Shift+");
    await act(async () => {
      fireEvent.keyDown(document.activeElement!, { key: key.replace("Shift+", ""), shiftKey });
    });
  }
}

/** The data of the months, each loaded by hand. */
function monthData() {
  const loads = new Map<string, Deferred<readonly string[]>>();
  const asked: string[] = [];
  return {
    asked,
    get(month: string): Promise<readonly string[]> {
      let load = loads.get(month);
      if (load === undefined) {
        asked.push(month);
        load = deferred<readonly string[]>();
        loads.set(month, load);
      }
      return load.promise;
    },
    async load(month: string, ...taken: readonly string[]) {
      await act(async () => loads.get(month)!.resolve(taken));
      await flushTasks(2);
    },
    forget: (month: string) => void loads.delete(month),
    async fail(month: string, error: Error) {
      await act(async () => loads.get(month)!.reject(error));
      await flushTasks(2);
    },
  };
}
type MonthData = ReturnType<typeof monthData>;

function FreeDays({ month, data }: { month: Temporal.PlainYearMonth; data: MonthData }): ReactNode {
  const taken = use(data.get(month.toString()));
  return (
    <Calendar.Days>
      {(date) => (
        <Calendar.Day
          date={date}
          data-testid={date.toString()}
          disabled={taken.includes(date.toString())}
        />
      )}
    </Calendar.Days>
  );
}
function LoadingMonth({ data }: { data: MonthData }): ReactNode {
  return (
    <Calendar.Month
      fallback={
        <Calendar.Days busy>
          {(date) => <Calendar.Day date={date} data-testid={`busy ${date.toString()}`} />}
        </Calendar.Days>
      }
    >
      {({ month }) => <FreeDays month={month} data={data} />}
    </Calendar.Month>
  );
}
/** The application's: a row that says so, with a button that tries again. */
class Boundary extends Component<{ children: ReactNode; retry?: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    const retry = () => {
      this.props.retry?.();
      this.setState({ failed: false });
    };
    return (
      <tr>
        <td data-testid="failed" colSpan={7}>
          Not loaded{" "}
          <button type="button" data-testid="retry" onClick={retry}>
            Retry
          </button>
        </td>
      </tr>
    );
  }
}
/** A tree that suspends at its first render: in a sync `act` React never tries it again. */
const renderAsync = (ui: ReactNode) => act(async () => void render(ui));
/** Past the 50 ms hold of the busy days. */
const hold = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 70)));

describe.runIf(hasTemporal)("Calendar (jsdom)", () => {
  describeValueAction(calendarDriver);

  describe("the grid of a month (calendar.md 1)", () => {
    it("parts, roles, names and labels", () => {
      render(<Cal defaultValue="2027-01-15" />);
      expect(heading()).toHaveTextContent("January 2027");
      expect(heading()).toHaveAttribute("aria-live", "polite");
      expect(root()).toHaveAttribute("role", "group");
      expect(root()).toHaveAttribute("aria-labelledby", heading().id);
      expect(grid()).toHaveAccessibleName("January 2027");
      expect(grid().localName).toBe("table");
      expect(grid()).toHaveAttribute("tabindex", "0");
      expect(screen.getByRole("button", { name: "Previous month" })).toBe(
        screen.getByTestId("previous"),
      );
      expect(screen.getByRole("button", { name: "Next month" })).toBeInTheDocument();
      expect(screen.getByRole("columnheader", { name: /Sun/ })).toHaveAttribute("abbr", "Sunday");
      // A <td> of a `grid` is a gridcell; the testing library names it by its element.
      const chosen = screen.getByRole("cell", { name: "Friday, January 15, 2027" });
      expect(chosen).toHaveAttribute("aria-selected", "true");
      expect(chosen).toHaveAttribute("tabindex", "-1");
      expect(selected()).toEqual(["2027-01-15"]);
      expect(day("2027-01-05")).toHaveAttribute("aria-current", "date");
      expect(document.querySelectorAll("[aria-current]")).toHaveLength(1);
      expect(day("2027-01-05")).not.toHaveAttribute("aria-selected");
      expect(day("2027-01-02")).toHaveAttribute("data-weekend");
      expect(day("2027-01-04")).not.toHaveAttribute("data-weekend");
    });

    it("January 2027 in weeks of seven cells, the neighbouring days left empty", () => {
      render(<Cal />);
      expect(weeks()).toEqual([
        ["", "", "", "", "", "1", "2"],
        ["3", "4", "5", "6", "7", "8", "9"],
        ["10", "11", "12", "13", "14", "15", "16"],
        ["17", "18", "19", "20", "21", "22", "23"],
        ["24", "25", "26", "27", "28", "29", "30"],
        ["31", "", "", "", "", "", ""],
      ]);
    });

    it.each([
      ["en-US", "Sun"],
      ["en-GB", "Mon"],
      ["ja-JP", "日"],
    ])("the first weekday of %s", (locale, first) => {
      render(<Cal locale={locale} />);
      expect(weekdays()[0]).toBe(first);
    });

    it("the first weekday of ar-EG is Saturday", () => {
      render(<Cal locale="ar-EG" />);
      expect(grid().querySelector("th")).toHaveAttribute("abbr", "السبت");
      expect(day("2027-01-02").parentElement!.firstElementChild).toBe(day("2027-01-02"));
    });

    it("`weekStartsOn` wins over the locale; a month of exactly four weeks", () => {
      render(<Cal weekStartsOn={1} defaultMonth="2027-02" />);
      expect(weekdays()).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
      expect(weeks()).toHaveLength(4);
      expect(weeks()[0]).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
      expect(weeks()[3]!.at(-1)).toBe("28");
    });

    it("February of a leap year has 29 days", () => {
      render(<Cal defaultMonth="2028-02" />);
      expect(day("2028-02-29")).toHaveTextContent("29");
      expect(weeks().flat().filter(Boolean)).toHaveLength(29);
    });

    it("the default children: weekday names and plain days", () => {
      render(
        <Calendar.Root defaultMonth="2027-01" locale="en-US">
          <Calendar.Heading />
          <Calendar.Grid />
        </Calendar.Root>,
      );
      expect(weekdays()).toHaveLength(7);
      expect(weeks().flat().filter(Boolean)).toHaveLength(31);
    });

    it("the formats of the Heading and the Weekdays; the Heading's function", () => {
      render(
        <Calendar.Root defaultMonth="2027-01" locale="en-US">
          <Calendar.Heading data-testid="heading" format={{ month: "short", year: "2-digit" }} />
          <Calendar.Heading data-testid="own">
            {({ month }) => `Month ${month?.month}`}
          </Calendar.Heading>
          <Calendar.Grid>
            <Calendar.Weekdays format="long" />
            <Calendar.Month />
          </Calendar.Grid>
        </Calendar.Root>,
      );
      expect(heading()).toHaveTextContent("Jan 27");
      expect(screen.getByTestId("own")).toHaveTextContent("Month 1");
      expect(weekdays()[0]).toBe("Sunday");
    });
  });

  describe("the keys (calendar.md 5)", () => {
    it.each([
      ["ArrowLeft", "2027-01-13", "2027-01-12"],
      ["ArrowRight", "2027-01-13", "2027-01-14"],
      ["ArrowUp", "2027-01-13", "2027-01-06"],
      ["ArrowDown", "2027-01-13", "2027-01-20"],
      ["Home", "2027-01-13", "2027-01-10"],
      ["End", "2027-01-13", "2027-01-16"],
      ["PageUp", "2027-01-13", "2026-12-13"],
      ["PageDown", "2027-01-13", "2027-02-13"],
      ["Shift+PageUp", "2027-01-13", "2026-01-13"],
      ["Shift+PageDown", "2027-01-13", "2028-01-13"],
      // Across the month and year, and the weeks at their ends.
      ["ArrowLeft", "2027-01-01", "2026-12-31"],
      ["ArrowRight", "2027-01-31", "2027-02-01"],
      ["ArrowUp", "2027-01-03", "2026-12-27"],
      ["ArrowDown", "2027-01-31", "2027-02-07"],
      ["Home", "2027-01-01", "2026-12-27"],
      ["End", "2027-01-31", "2027-02-06"],
      // Shorter months and leap years.
      ["PageDown", "2027-01-31", "2027-02-28"],
      ["PageDown", "2028-01-31", "2028-02-29"],
      ["Shift+PageDown", "2028-02-29", "2029-02-28"],
      ["ArrowRight", "2028-02-28", "2028-02-29"],
      ["ArrowRight", "2027-02-28", "2027-03-01"],
    ])("%s from %s goes to %s", async (key, from, to) => {
      render(<Cal defaultMonth={from.slice(0, 7)} />);
      focusDay(from);
      await press(key);
      expect(focused()).toBe(to);
      expect(selected()).toEqual([]);
      expect(heading()).toHaveTextContent(String(Number(to.slice(0, 4))));
    });

    it("the arrows are mirrored under rtl, Home and End are not", async () => {
      render(
        <div dir="rtl" style={{ direction: "rtl" }}>
          <Cal />
        </div>,
      );
      focusDay("2027-01-13");
      await press("ArrowLeft");
      expect(focused()).toBe("2027-01-14");
      await press("ArrowRight", "ArrowRight");
      expect(focused()).toBe("2027-01-12");
      await press("Home");
      expect(focused()).toBe("2027-01-10");
    });

    it("month moves keep the day they began from, until another move", async () => {
      render(<Cal />);
      focusDay("2027-01-31");
      await press("PageDown");
      expect(focused()).toBe("2027-02-28");
      await press("PageDown");
      expect(focused()).toBe("2027-03-31");
      await press("PageUp", "ArrowLeft", "PageUp");
      expect(focused()).toBe("2027-01-27");
    });

    it("min and max: a move beyond the limit goes to the limit's day", async () => {
      render(<Cal min="2027-01-10" max="2027-02-20" />);
      focusDay("2027-01-13");
      await press("ArrowUp");
      expect(focused()).toBe("2027-01-10");
      await press("PageUp");
      expect(focused()).toBe("2027-01-10");
      await press("Shift+PageDown");
      expect(focused()).toBe("2027-02-20");
      await press("ArrowDown");
      expect(focused()).toBe("2027-02-20");
    });

    it.each([
      // Before `min`: back stays, on goes to the first day that can be picked.
      ["2027-01-05", "ArrowLeft", "2027-01-05"],
      ["2027-01-05", "ArrowUp", "2027-01-05"],
      ["2027-01-05", "Home", "2027-01-05"],
      ["2027-01-03", "Home", "2027-01-03"],
      ["2027-01-05", "PageUp", "2027-01-05"],
      ["2027-01-05", "ArrowRight", "2027-01-10"],
      ["2027-01-05", "PageDown", "2027-01-20"],
      // After `max`.
      ["2027-01-25", "ArrowRight", "2027-01-25"],
      ["2027-01-25", "ArrowDown", "2027-01-25"],
      ["2027-01-25", "End", "2027-01-25"],
      ["2027-01-30", "End", "2027-01-30"],
      ["2027-01-25", "Shift+PageDown", "2027-01-25"],
      ["2027-01-25", "ArrowLeft", "2027-01-20"],
      ["2027-01-25", "PageUp", "2027-01-10"],
    ])("from %s, outside the limits, %s goes to %s: never the other way", async (from, key, to) => {
      render(<Cal min="2027-01-10" max="2027-01-20" />);
      focusDay(from);
      await press(key);
      expect(focused()).toBe(to);
    });

    it.each([
      ["+275760-08-31", ["PageDown", "Shift+PageDown", "ArrowRight", "ArrowDown", "End"], "next"],
      ["-271821-05-01", ["PageUp", "Shift+PageUp", "ArrowLeft", "ArrowUp", "Home"], "previous"],
    ] as const)(
      "%s: Temporal has no whole month beyond, and no key goes there",
      async (date, keys, button) => {
        render(<Cal defaultMonth={monthName(date)} />);
        focusDay(date);
        await press(...keys);
        expect(focused()).toBe(date);
        expect(screen.getByTestId(button)).toHaveAttribute("aria-disabled", "true");
      },
    );

    it("a disabled day is reached, and not picked by any way", async () => {
      const action = vi.fn();
      render(<Cal max="2027-01-14" valueChangeAction={action} />);
      expect(day("2027-01-15")).toHaveAttribute("aria-disabled", "true");
      expect(day("2027-01-15")).toHaveAttribute("data-disabled");
      focusDay("2027-01-15");
      expect(focused()).toBe("2027-01-15");
      await press("Enter", " ");
      await setupUser().click(day("2027-01-15"));
      expect(action).not.toHaveBeenCalled();
    });

    it("keys with Alt, Ctrl or Meta, Escape and letters are left alone", () => {
      render(<Cal />);
      focusDay("2027-01-13");
      const keyDown = (init: KeyboardEventInit) => fireEvent.keyDown(day("2027-01-13"), init);
      expect(keyDown({ key: "ArrowLeft", altKey: true })).toBe(true);
      expect(keyDown({ key: "Home", ctrlKey: true })).toBe(true);
      expect(keyDown({ key: "PageDown", metaKey: true })).toBe(true);
      expect(keyDown({ key: "Escape" })).toBe(true);
      expect(keyDown({ key: "a" })).toBe(true);
      expect(focused()).toBe("2027-01-13");
      expect(keyDown({ key: "ArrowLeft" })).toBe(false);
    });

    it("Enter and Space on a button in a day are the button's", async () => {
      const action = vi.fn();
      render(
        <Cal valueChangeAction={action}>
          <Calendar.Month>
            <Calendar.Days>
              {(date) => (
                <Calendar.Day date={date}>
                  <button type="button" data-testid={`b${date.day}`} />
                </Calendar.Day>
              )}
            </Calendar.Days>
          </Calendar.Month>
        </Cal>,
      );
      act(() => screen.getByTestId("b13").focus());
      expect(fireEvent.keyDown(screen.getByTestId("b13"), { key: "Enter" })).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });
  });

  it.each(["button", "link", "input", "label"])(
    "a click on a %s in a day is its own, a click beside it picks (calendar.md 4)",
    async (what) => {
      const action = vi.fn();
      const content: Record<string, ReactNode> = {
        button: <button type="button">It</button>,
        link: <a href="#it">It</a>,
        input: <input aria-label="It" />,
        label: <label>It</label>,
      };
      render(
        <Cal valueChangeAction={action}>
          <Calendar.Month>
            <Calendar.Days>
              {(date) => (
                <Calendar.Day date={date} data-testid={date.toString()}>
                  <span>{date.day}</span> {date.day === 12 && content[what]}
                </Calendar.Day>
              )}
            </Calendar.Days>
          </Calendar.Month>
        </Cal>,
      );
      const user = setupUser();
      await user.click(what === "input" ? screen.getByLabelText("It") : screen.getByText("It"));
      expect(action).not.toHaveBeenCalled();
      await user.click(screen.getByText("12"));
      expect(action).toHaveBeenCalledTimes(1);
    },
  );

  describe("focus", () => {
    const tabIn = () => act(() => grid().focus());

    it("enters on the chosen day, else today, else the first day that can be picked", () => {
      const { unmount } = render(<Cal defaultValue="2027-01-15" />);
      tabIn();
      expect(focused()).toBe("2027-01-15");
      expect(grid()).toHaveAttribute("tabindex", "-1");
      act(() => day("2027-01-15").blur());
      expect(grid()).toHaveAttribute("tabindex", "0");
      unmount();
      const second = render(<Cal />);
      tabIn();
      expect(focused()).toBe("2027-01-05");
      second.unmount();
      render(<Cal defaultMonth="2027-03" min="2027-03-09" />);
      tabIn();
      expect(focused()).toBe("2027-03-09");
    });

    it("enters on the day that last had it", async () => {
      render(<Cal defaultValue="2027-01-15" />);
      tabIn();
      await press("ArrowRight");
      act(() => screen.getByTestId("next").focus());
      tabIn();
      expect(focused()).toBe("2027-01-16");
    });

    it("no day shows: the first day, when all are out of reach", () => {
      render(<Cal defaultMonth="2027-03" max="2027-01-31" />);
      tabIn();
      expect(focused()).toBe("2027-03-01");
    });

    it("the month buttons keep focus, also at the limit", async () => {
      const user = setupUser();
      render(<Cal min="2026-12-15" max="2027-02-10" />);
      const next = screen.getByTestId("next");
      await user.click(next);
      expect(heading()).toHaveTextContent("February 2027");
      expect(next).toHaveFocus();
      expect(next).toHaveAttribute("aria-disabled", "true");
      expect(next).not.toHaveAttribute("disabled");
      await user.click(next);
      expect(heading()).toHaveTextContent("February 2027");
      await user.click(screen.getByTestId("previous"));
      await user.click(screen.getByTestId("previous"));
      expect(heading()).toHaveTextContent("December 2026");
      expect(screen.getByTestId("previous")).toHaveAttribute("aria-disabled", "true");
    });

    it("never goes to the body while the months change", async () => {
      render(<Cal />);
      focusDay("2027-01-31");
      const lost = vi.fn();
      const onFocusOut = (event: FocusEvent) => {
        if (event.relatedTarget === null) lost();
      };
      document.addEventListener("focusout", onFocusOut);
      await press("PageDown", "PageDown", "Shift+PageUp", "ArrowRight", "PageUp", "Home");
      document.removeEventListener("focusout", onFocusOut);
      expect(lost).not.toHaveBeenCalled();
      expect(grid()).toContainElement(document.activeElement as HTMLElement);
    });
  });

  describe("picks (calendar.md 4)", () => {
    it("the action gets a Temporal.PlainDate and the details", async () => {
      const action = vi.fn();
      render(<Cal defaultValue="2027-01-10" valueChangeAction={action} />);
      focusDay("2027-01-15");
      await press("Enter");
      const [next, details] = action.mock.calls[0]!;
      expect(next).toBeInstanceOf(Temporal.PlainDate);
      expect(next.toString()).toBe("2027-01-15");
      expect(details.reason).toBe("activate");
      expect(details.previous.toString()).toBe("2027-01-10");
      expect(details.event.type).toBe("keydown");
      focusDay("2027-01-16");
      await press(" ");
      expect(action.mock.calls[1]![0].toString()).toBe("2027-01-16");
      expect(selected()).toEqual(["2027-01-16"]);
    });

    it.each(["Enter", " "])("a held %j that began elsewhere does not pick", (key) => {
      const action = vi.fn();
      render(<Cal valueChangeAction={action} />);
      focusDay("2027-01-15");
      const repeat = { key, repeat: true };
      expect(fireEvent.keyDown(day("2027-01-15"), repeat)).toBe(false);
      expect(action).not.toHaveBeenCalled();
    });

    it("the chosen day again does nothing", async () => {
      const action = vi.fn();
      render(<Cal defaultValue="2027-01-10" valueChangeAction={action} />);
      await setupUser().click(day("2027-01-10"));
      expect(action).not.toHaveBeenCalled();
      expect(selected()).toEqual(["2027-01-10"]);
    });

    it("a Temporal value and an equal string are the same value", () => {
      const { rerender } = render(<Cal value={Temporal.PlainDate.from("2027-01-15")} />);
      expect(selected()).toEqual(["2027-01-15"]);
      rerender(<Cal value="2027-01-15" />);
      expect(selected()).toEqual(["2027-01-15"]);
    });

    it("a failed save: the choice goes back, the error is reported, focus stays", async () => {
      const save = deferred();
      const probe = errorProbe();
      const error = new Error("offline");
      render(
        <ErrorWatch probe={probe}>
          <Cal defaultValue="2027-01-10" valueChangeAction={() => save.promise} />
        </ErrorWatch>,
      );
      focusDay("2027-01-14");
      await press("Enter");
      expect(selected()).toEqual(["2027-01-14"]);
      for (const el of [root(), grid(), day("2027-01-10"), day("2027-01-14")]) expectPending(el);
      expectNotPending(day("2027-01-13"));
      await act(async () => save.reject(error));
      await flushTasks();
      expect(selected()).toEqual(["2027-01-10"]);
      expectNotPending(root());
      expectReported(probe, error);
      expect(focused()).toBe("2027-01-14");
    });

    it("`disabled`: nothing is picked, the keys and the buttons work", async () => {
      const action = vi.fn();
      const user = setupUser();
      render(<Cal disabled name="due" defaultValue="2027-01-10" valueChangeAction={action} />);
      expect(grid()).toHaveAttribute("aria-disabled", "true");
      expect(root()).toHaveAttribute("data-disabled");
      expect(document.querySelector('input[type="hidden"]')).toBeDisabled();
      await user.click(day("2027-01-12"));
      focusDay("2027-01-12");
      await press("ArrowRight", "Enter");
      expect(focused()).toBe("2027-01-13");
      await user.click(screen.getByTestId("next"));
      expect(heading()).toHaveTextContent("February 2027");
      expect(action).not.toHaveBeenCalled();
    });

    it("`readOnly`: nothing is picked, the value is posted", async () => {
      const action = vi.fn();
      render(<Cal readOnly name="due" defaultValue="2027-01-10" valueChangeAction={action} />);
      expect(grid()).toHaveAttribute("aria-readonly", "true");
      expect(day("2027-01-12")).not.toHaveAttribute("aria-disabled");
      await setupUser().click(day("2027-01-12"));
      expect(action).not.toHaveBeenCalled();
      expect(posted()).toEqual(["2027-01-10"]);
      expect(document.querySelector('input[type="hidden"]')).toBeEnabled();
    });

    it("a consumer's state function gets Temporal dates", () => {
      render(
        <Calendar.Root defaultValue="2027-01-15" locale="en-US">
          {({ value }) => <p data-testid="v">{value?.toString()}</p>}
        </Calendar.Root>,
      );
      expect(screen.getByTestId("v")).toHaveTextContent("2027-01-15");
    });
  });

  describe("the shown month (calendar.md 2)", () => {
    it("`onMonthChange` reports keys and buttons, in the event", async () => {
      const onMonthChange = vi.fn();
      render(<Cal onMonthChange={onMonthChange} />);
      focusDay("2027-01-31");
      await press("ArrowRight");
      await setupUser().click(screen.getByTestId("previous"));
      expect(
        onMonthChange.mock.calls.map(([m, d]) => [m.toString(), d.reason, d.event.type]),
      ).toEqual([
        ["2027-02", "activate", "keydown"],
        ["2027-01", "activate", "click"],
      ]);
      expect(onMonthChange.mock.calls[0]![0]).toBeInstanceOf(Temporal.PlainYearMonth);
    });

    it("controlled: the parent moves it", async () => {
      function App(): ReactNode {
        const [month, setMonth] = useState<Temporal.PlainYearMonth | string>("2027-01");
        return <Cal month={month} onMonthChange={setMonth} />;
      }
      render(<App />);
      focusDay("2027-01-20");
      await press("PageDown", "PageDown");
      expect(heading()).toHaveTextContent("March 2027");
      expect(focused()).toBe("2027-03-20");
    });

    it("controlled: a parent that refuses keeps the month and the focus, and the keys go on", async () => {
      render(<Cal month="2027-01" onMonthChange={() => {}} />);
      focusDay("2027-01-20");
      await press("PageDown");
      expect(heading()).toHaveTextContent("January 2027");
      expect(focused()).toBe("2027-01-20");
      await press("ArrowRight");
      expect(focused()).toBe("2027-01-21");
      await press("Enter");
      expect(selected()).toEqual(["2027-01-21"]);
    });

    it("follows a value that changed from outside", async () => {
      const onMonthChange = vi.fn();
      const { rerender } = render(<Cal value="2027-01-10" onMonthChange={onMonthChange} />);
      rerender(<Cal value="2027-04-02" onMonthChange={onMonthChange} />);
      await flushTasks();
      expect(heading()).toHaveTextContent("April 2027");
      expect(selected()).toEqual(["2027-04-02"]);
      expect(onMonthChange).toHaveBeenCalledTimes(1);
      expect(onMonthChange.mock.calls[0]![1].reason).toBe("platform");
    });

    it("does not follow the user's own pick, saved after the month changed", async () => {
      const save = deferred();
      function App(): ReactNode {
        const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-01-10");
        return (
          <Cal
            value={due}
            valueChangeAction={async (next) => {
              await save.promise;
              setDue(next);
            }}
          />
        );
      }
      render(<App />);
      focusDay("2027-01-14");
      await press("Enter", "PageDown");
      expect(heading()).toHaveTextContent("February 2027");
      expectPending(root());
      await act(async () => save.resolve());
      await flushTasks();
      expectNotPending(root());
      expect(heading()).toHaveTextContent("February 2027");
      expect(focused()).toBe("2027-02-14");
      await press("PageUp");
      expect(selected()).toEqual(["2027-01-14"]);
    });

    describe("a controlled value: the saves of several picks end while the user goes on", () => {
      /** Saves that end by hand, in the order they began. */
      function saving() {
        const saves: Deferred<string | undefined>[] = [];
        const onMonthChange = vi.fn();
        let set: (date: string) => void;
        function App(): ReactNode {
          const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-01-10");
          set = setDue;
          return (
            <Cal
              value={due}
              onMonthChange={onMonthChange}
              valueChangeAction={async (next) => {
                const save = deferred<string | undefined>();
                saves.push(save);
                setDue((await save.promise) ?? next);
              }}
            />
          );
        }
        silenceErrors();
        render(
          <ErrorWatch probe={errorProbe()}>
            <App />
          </ErrorWatch>,
        );
        return {
          saves,
          set: (date: string) => act(async () => set(date)),
          /** `result`: an error, or the day the server saved instead. */
          async end(index: number, result?: Error | string) {
            await act(async () =>
              result instanceof Error
                ? saves[index]!.reject(result)
                : saves[index]!.resolve(result),
            );
            await flushTasks(2);
          },
          /** The user's place, and no month change that is not the user's. */
          expectAt(month: string, focus: string) {
            expect(heading()).toHaveTextContent(month);
            expect(focused()).toBe(focus);
            expect(onMonthChange.mock.calls.filter(([, d]) => d.reason !== "activate")).toEqual([]);
          },
        };
      }

      it("two picks by keys", async () => {
        const { saves, end, expectAt } = saving();
        focusDay("2027-01-14");
        await press("Enter", "PageDown", "ArrowRight", "Enter");
        expectAt("February 2027", "2027-02-15");
        await end(0);
        expectAt("February 2027", "2027-02-15");
        expect(saves).toHaveLength(2);
        await end(1);
        expectAt("February 2027", "2027-02-15");
        expect(selected()).toEqual(["2027-02-15"]);
        expectNotPending(root());
      });

      it("two picks with the Next button and the pointer", async () => {
        const user = setupUser();
        const { end, expectAt } = saving();
        await user.click(day("2027-01-14"));
        await user.click(screen.getByTestId("next"));
        await user.click(day("2027-02-15"));
        await user.click(screen.getByTestId("next"));
        await end(0);
        expectAt("March 2027", "next");
        await end(1);
        expectAt("March 2027", "next");
        await user.click(screen.getByTestId("previous"));
        expect(selected()).toEqual(["2027-02-15"]);
      });

      it("three picks in three months, each made while the one before is being saved", async () => {
        const { saves, end, expectAt } = saving();
        focusDay("2027-01-14");
        await press("Enter", "PageDown", "Enter");
        await end(0);
        await press("PageDown", "Enter");
        expectAt("March 2027", "2027-03-14");
        await end(1);
        expectAt("March 2027", "2027-03-14");
        await end(2);
        expectAt("March 2027", "2027-03-14");
        expect(saves).toHaveLength(3);
        expect(selected()).toEqual(["2027-03-14"]);
      });

      it.each([
        ["the older save fails", 0, ["2027-02-14"]],
        ["the newer save fails", 1, []],
      ] as const)("%s", async (_, failing, chosen) => {
        const { end, expectAt } = saving();
        focusDay("2027-01-14");
        await press("Enter", "PageDown", "Enter");
        for (const index of [0, 1]) {
          await end(index, index === failing ? new Error("offline") : undefined);
          expectAt("February 2027", "2027-02-14");
        }
        expect(selected()).toEqual(chosen);
        expectNotPending(root());
      });

      it("the server corrects the day of an older save, while a newer pick is pending", async () => {
        const { end, expectAt } = saving();
        focusDay("2027-01-16");
        await press("Enter", "PageDown", "ArrowDown", "Enter");
        expectAt("February 2027", "2027-02-23");
        await end(0, "2027-01-18");
        expectAt("February 2027", "2027-02-23");
        await end(1);
        expectAt("February 2027", "2027-02-23");
        expect(selected()).toEqual(["2027-02-23"]);
      });

      it("the server corrects the day into the next month: it shows, unless the user has gone on", async () => {
        const { end } = saving();
        focusDay("2027-01-30");
        await press("Enter");
        await end(0, "2027-02-01");
        expect(heading()).toHaveTextContent("February 2027");
        expect(selected()).toEqual(["2027-02-01"]);
        focusDay("2027-02-27");
        await press("Enter", "PageDown", "PageDown");
        const before = focused()!;
        await end(1, "2027-03-01");
        expect(heading()).toHaveTextContent("April 2027");
        expect(focused()).toBe(before);
      });

      it("a change from outside during a save: the saved day wins, and is on screen", async () => {
        const { set, end, expectAt } = saving();
        focusDay("2027-01-14");
        await press("Enter");
        await set("2027-05-20");
        expectAt("January 2027", "2027-01-14");
        await end(0);
        expectAt("January 2027", "2027-01-14");
        expect(selected()).toEqual(["2027-01-14"]);
      });

      it("a change from outside during a save that fails: its month shows after it", async () => {
        const { set, end } = saving();
        focusDay("2027-01-14");
        await press("Enter");
        await set("2027-05-20");
        await end(0, new Error("offline"));
        expect(heading()).toHaveTextContent("May 2027");
        expect(selected()).toEqual(["2027-05-20"]);
      });

      it("a change from outside while nothing is pending, also to the day of an earlier pick", async () => {
        const { set, end } = saving();
        focusDay("2027-01-14");
        await press("Enter", "PageDown");
        await end(0);
        await set("2027-07-01");
        expect(heading()).toHaveTextContent("July 2027");
        await set("2027-01-14");
        expect(heading()).toHaveTextContent("January 2027");
      });

      it("a save that never ends: the user can go on and pick", async () => {
        const { set, expectAt } = saving();
        focusDay("2027-01-14");
        await press("Enter", "PageDown", "Enter");
        await set("2027-05-20");
        await press("PageDown", "ArrowRight", "Enter");
        expectAt("March 2027", "2027-03-15");
        expect(selected()).toEqual(["2027-03-15"]);
        expectPending(root());
      });

      it("an application that sets the value first and takes it back after a failure", async () => {
        const save = deferred();
        function App(): ReactNode {
          const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-01-10");
          return (
            <Cal
              value={due}
              valueChangeAction={async (next) => {
                const before = due;
                await null;
                setDue(next);
                await save.promise.catch(() => setDue(before));
              }}
            />
          );
        }
        render(<App />);
        focusDay("2027-01-14");
        await press("Enter", "PageDown");
        await act(async () => save.reject(new Error("offline")));
        await flushTasks(2);
        expect(heading()).toHaveTextContent("February 2027");
        expect(focused()).toBe("2027-02-14");
        await press("PageUp");
        expect(selected()).toEqual(["2027-01-10"]);
      });

      it("a form reset to the day the picks began from shows its month", async () => {
        const saves: Deferred<void>[] = [];
        function App(): ReactNode {
          const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-01-10");
          return (
            <form data-testid="form">
              <Cal
                value={due}
                valueChangeAction={async (next) => {
                  const save = deferred<void>();
                  saves.push(save);
                  await save.promise;
                  setDue(next);
                }}
              />
            </form>
          );
        }
        const end = async () => {
          await act(async () => saves.at(-1)!.resolve());
          await flushTasks(2);
        };
        render(<App />);
        focusDay("2027-01-14");
        await press("Enter", "PageDown", "Enter");
        await end();
        await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
        await end();
        await end();
        expectNotPending(root());
        expect(heading()).toHaveTextContent("January 2027");
        expect(selected()).toEqual(["2027-01-10"]);
      });
    });

    it("another action that is pending does not hold the month", async () => {
      const other = deferred();
      render(
        <>
          <Button action={() => other.promise}>Other</Button>
          <Cal />
        </>,
      );
      await setupUser().click(screen.getByText("Other"));
      focusDay("2027-01-10");
      await press("PageDown", "PageDown");
      expect(heading()).toHaveTextContent("March 2027");
      expect(focused()).toBe("2027-03-10");
      await act(async () => other.resolve());
    });
  });

  describe("months that load (calendar.md 3)", () => {
    it("PageDown: the busy days of the new month, then the loaded ones", async () => {
      const data = monthData();
      const action = vi.fn();
      await renderAsync(
        <Cal valueChangeAction={action}>
          <LoadingMonth data={data} />
        </Cal>,
      );
      expect(grid()).toHaveAttribute("aria-busy", "true");
      await data.load("2027-01");
      expect(grid()).not.toHaveAttribute("aria-busy");
      focusDay("2027-01-10");
      await press("PageDown");
      await hold();
      expect(heading()).toHaveTextContent("February 2027");
      expect(focused()).toBe("busy 2027-02-10");
      expect(grid()).toHaveAttribute("aria-busy", "true");
      expect(day("busy 2027-02-10")).toHaveAttribute("aria-disabled", "true");
      expect(day("busy 2027-02-10")).toHaveAttribute("data-busy");
      expect(weeks().flat().filter(Boolean)).toHaveLength(28);
      await press("Enter", " ");
      await setupUser().click(day("busy 2027-02-12"));
      expect(action).not.toHaveBeenCalled();
      focusDay("busy 2027-02-10");
      await data.load("2027-02", "2027-02-11");
      expect(focused()).toBe("2027-02-10");
      expect(grid()).not.toHaveAttribute("aria-busy");
      expect(day("2027-02-11")).toHaveAttribute("aria-disabled", "true");
      expect(document.querySelector("[data-busy], [hidden]")).toBeNull();
      await press("Enter");
      expect(action.mock.calls[0]![0].toString()).toBe("2027-02-10");
    });

    it("the busy days are held back for 50 ms", async () => {
      const data = monthData();
      await renderAsync(
        <Cal>
          <LoadingMonth data={data} />
        </Cal>,
      );
      await data.load("2027-01");
      focusDay("2027-01-10");
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        await press("PageDown");
        await act(async () => void vi.advanceTimersByTime(49));
        expect(focused()).toBe("2027-01-10");
        expect(heading()).toHaveTextContent("January 2027");
        await act(async () => void vi.advanceTimersByTime(1));
        expect(focused()).toBe("busy 2027-02-10");
      } finally {
        vi.useRealTimers();
      }
    });

    it("repeated PageDown while the months load: each on screen at once, each requested", async () => {
      const data = monthData();
      await renderAsync(
        <Cal>
          <LoadingMonth data={data} />
        </Cal>,
      );
      await data.load("2027-01");
      focusDay("2027-01-31");
      await press("PageDown", "PageDown", "PageDown");
      await hold();
      expect(heading()).toHaveTextContent("April 2027");
      expect(focused()).toBe("busy 2027-04-30");
      await press("PageDown");
      expect(heading()).toHaveTextContent("May 2027");
      expect(focused()).toBe("busy 2027-05-31");
      expect(data.asked).toEqual(["2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]);
      // A month on the way arrives: nothing changes.
      await data.load("2027-03");
      expect(focused()).toBe("busy 2027-05-31");
      await data.load("2027-05");
      expect(focused()).toBe("2027-05-31");
      await press("PageUp", "PageUp");
      expect(focused()).toBe("2027-03-31");
      expect(document.querySelector("[data-busy]")).toBeNull();
    });

    it("focus that leaves meanwhile is not taken back", async () => {
      const data = monthData();
      await renderAsync(
        <Cal>
          <LoadingMonth data={data} />
        </Cal>,
      );
      await data.load("2027-01");
      focusDay("2027-01-10");
      await press("PageDown");
      act(() => screen.getByTestId("next").focus());
      await hold();
      await data.load("2027-02");
      expect(screen.getByTestId("next")).toHaveFocus();
    });

    it("a pending save, then PageDown to a month that loads", async () => {
      const data = monthData();
      const save = deferred();
      await renderAsync(
        <Cal defaultValue="2027-01-10" valueChangeAction={() => save.promise}>
          <LoadingMonth data={data} />
        </Cal>,
      );
      await data.load("2027-01");
      focusDay("2027-01-14");
      await press("Enter", "PageDown");
      await hold();
      expect(focused()).toBe("busy 2027-02-14");
      await data.load("2027-02");
      expect(focused()).toBe("2027-02-14");
      expectPending(root());
      await act(async () => save.resolve());
      await flushTasks();
      expectNotPending(root());
      expect(heading()).toHaveTextContent("February 2027");
    });

    it("a load that fails: the error boundary in the Month shows, the Grid keeps focus, and back works", async () => {
      silenceErrors();
      const data = monthData();
      await renderAsync(
        <Cal>
          <Calendar.Month>
            {({ month }) => (
              <Boundary key={month.toString()}>
                <FreeDays month={month} data={data} />
              </Boundary>
            )}
          </Calendar.Month>
        </Cal>,
      );
      await data.load("2027-01");
      focusDay("2027-01-10");
      await press("PageDown");
      await hold();
      await data.fail("2027-02", new Error("offline"));
      expect(screen.getByTestId("failed")).toBeVisible();
      expect(grid()).toHaveFocus();
      expect(grid()).not.toHaveAttribute("aria-busy");
      await press("PageUp");
      expect(heading()).toHaveTextContent("January 2027");
      expect(grid()).toContainElement(document.activeElement as HTMLElement);
      expect(focused()).toBe("2027-01-10");
    });

    describe("a Retry button in the Month (calendar.md 5)", () => {
      /** February failed to load, and focus is on its Retry. */
      async function failed(fallback?: ReactNode, slow = true) {
        silenceErrors();
        const data = monthData();
        await renderAsync(
          <Cal>
            <Calendar.Month fallback={fallback}>
              {({ month }) => (
                <Boundary key={month.toString()} retry={() => data.forget(month.toString())}>
                  <FreeDays month={month} data={data} />
                </Boundary>
              )}
            </Calendar.Month>
          </Cal>,
        );
        await data.load("2027-01");
        focusDay("2027-01-10");
        await press("PageDown");
        if (slow) await hold();
        await data.fail("2027-02", new Error("offline"));
        act(() => screen.getByTestId("retry").focus());
        return data;
      }
      const FEB_10 = "Wednesday, February 10, 2027";

      it.each(["click", "Enter", " "])("%s: focus goes to the days", async (way) => {
        const data = await failed();
        const user = setupUser();
        if (way === "click") await user.click(screen.getByTestId("retry"));
        else await user.keyboard(way === " " ? " " : "{Enter}");
        // React keeps it, hidden, until the days have loaded.
        expect(screen.getByTestId("retry")).not.toBeVisible();
        expect(document.activeElement).toHaveAccessibleName(FEB_10);
        expect(document.activeElement).toHaveAttribute("data-busy");
        await data.load("2027-02");
        expect(focused()).toBe("2027-02-10");
        await press("ArrowRight");
        expect(focused()).toBe("2027-02-11");
      });

      it("a `fallback` without days: focus waits on the Grid", async () => {
        const data = await failed(<></>);
        await setupUser().keyboard("{Enter}");
        expect(grid()).toHaveFocus();
        await data.load("2027-02");
        expect(focused()).toBe("2027-02-10");
      });

      it.each(["Enter", " "])("%s after a load that failed before the busy days", async (key) => {
        await failed(undefined, false);
        await setupUser().keyboard(key === " " ? " " : "{Enter}");
        expect(document.activeElement).toHaveAccessibleName(FEB_10);
      });

      it("the load fails again: focus is on the Grid, whose keys work", async () => {
        const data = await failed();
        await setupUser().keyboard("{Enter}");
        await data.fail("2027-02", new Error("offline"));
        expect(grid()).toHaveFocus();
        await press("PageUp");
        expect(focused()).toBe("2027-01-10");
      });

      it("PageUp on the button goes to the month before, on its day", async () => {
        await failed();
        await press("PageUp");
        expect(heading()).toHaveTextContent("January 2027");
        expect(focused()).toBe("2027-01-10");
      });

      it("focus that the user has moved elsewhere stays there", async () => {
        const data = await failed();
        const retry = screen.getByTestId("retry");
        act(() => screen.getByTestId("next").focus());
        await act(async () => retry.click());
        expect(screen.getByTestId("next")).toHaveFocus();
        await data.load("2027-02");
        expect(screen.getByTestId("next")).toHaveFocus();
      });

      it("nor is it taken when the user has left for no other element", async () => {
        const data = await failed();
        const retry = screen.getByTestId("retry");
        await act(async () => retry.blur());
        await act(async () => retry.click());
        await data.load("2027-02");
        expect(document.body).toHaveFocus();
        expect(grid()).toHaveAttribute("tabindex", "0");
      });
    });
  });

  describe("forms (dates.md 18.3)", () => {
    it("posts the ISO string, or nothing without a day; `form`", () => {
      const { rerender } = render(
        <form data-testid="form">
          <Cal key="a" name="due" defaultValue="2027-01-15" />
        </form>,
      );
      const data = () => [...new FormData(screen.getByTestId<HTMLFormElement>("form"))].map(String);
      expect(data()).toEqual(["due,2027-01-15"]);
      rerender(
        <form data-testid="form">
          <Cal key="b" name="due" />
        </form>,
      );
      expect(data()).toEqual([]);
      rerender(
        <>
          <form data-testid="form" id="f" />
          <Cal key="c" name="due" form="f" value="2027-01-16" />
        </>,
      );
      expect(data()).toEqual(["due,2027-01-16"]);
    });

    it.each([{ name: "due" }, {}])(
      "a form reset dispatches the default, and its month shows (%j)",
      async (props) => {
        const action = vi.fn();
        render(
          <form data-testid="form">
            <Cal {...props} defaultValue="2027-01-15" valueChangeAction={action} />
          </form>,
        );
        focusDay("2027-01-15");
        await press("PageDown", "Enter");
        expect(selected()).toEqual(["2027-02-15"]);
        await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
        await flushTasks();
        expect(action.mock.calls[1]![0].toString()).toBe("2027-01-15");
        expect(action.mock.calls[1]![1].reason).toBe("platform");
        expect(heading()).toHaveTextContent("January 2027");
        expect(selected()).toEqual(["2027-01-15"]);
      },
    );

    it("a reset to no day gives `null` and keeps the month", async () => {
      const action = vi.fn();
      render(
        <form data-testid="form">
          <Cal name="due" valueChangeAction={action} />
        </form>,
      );
      await setupUser().click(day("2027-01-20"));
      await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
      await flushTasks();
      expect(action.mock.calls[1]![0]).toBeNull();
      expect(selected()).toEqual([]);
      expect(heading()).toHaveTextContent("January 2027");
    });

    it("Enter on a day does not submit the form", async () => {
      const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
      render(
        <form onSubmit={submit}>
          <Cal name="due" />
          <button type="submit">Save</button>
        </form>,
      );
      focusDay("2027-01-20");
      await press("Enter");
      expect(submit).not.toHaveBeenCalled();
      expect(posted()).toEqual(["2027-01-20"]);
    });
  });

  describe("inside other components", () => {
    it("in a Dialog: the keys are the Calendar's, Escape the Dialog's", async () => {
      render(
        <Dialog.Root defaultOpen>
          <Dialog.Popup aria-label="Due">
            <Cal />
          </Dialog.Popup>
        </Dialog.Root>,
      );
      focusDay("2027-01-31");
      await press("PageDown", "Enter");
      expect(selected()).toEqual(["2027-02-28"]);
      expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
      expect(fireEvent.keyDown(document.activeElement!, { key: "Escape" })).toBe(true);
    });

    it("in Tabs in a form: the arrows do not change the tab, the value is posted", async () => {
      render(
        <form data-testid="form">
          <Tabs.Root defaultValue="due">
            <Tabs.List aria-label="Task">
              <Tabs.Tab value="due">Due</Tabs.Tab>
              <Tabs.Tab value="notes">Notes</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="due">
              <Cal name="due" />
            </Tabs.Panel>
            <Tabs.Panel value="notes">Notes</Tabs.Panel>
          </Tabs.Root>
        </form>,
      );
      focusDay("2027-01-20");
      await press("ArrowRight", "End", "Enter");
      expect(screen.getByRole("tab", { name: "Due" })).toHaveAttribute("aria-selected", "true");
      expect(new FormData(screen.getByTestId<HTMLFormElement>("form")).get("due")).toBe(
        "2027-01-23",
      );
    });
  });

  describe("server HTML and hydration (calendar.md 10, dates.md 18.6)", () => {
    it.each(["en-US", "ja-JP", "ar-EG"])("%s hydrates without an error", async (locale) => {
      const error = vi.spyOn(console, "error");
      const ui = <Cal locale={locale} defaultValue="2027-01-15" name="due" />;
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      expect(host.querySelectorAll("td[tabindex]")).toHaveLength(31);
      expect(host.querySelectorAll("th")).toHaveLength(7);
      expect(host.querySelector('[aria-selected="true"]')).toHaveAttribute(
        "data-testid",
        "2027-01-15",
      );
      expect(host.querySelector("[aria-current]")).toHaveAttribute("data-testid", "2027-01-05");
      expect(host.querySelector("table")).toHaveAttribute("tabindex", "0");
      expect(host.querySelector('input[type="hidden"]')).toHaveValue("2027-01-15");
      const before = host.querySelector("table")!.textContent;
      await hydrateFromServer(ui);
      expect(grid().textContent).toBe(before);
      expect(error).not.toHaveBeenCalled();
      focusDay("2027-01-15");
      await press("PageDown");
      expect(focused()).toBe("2027-02-15");
    });

    it("no month known to the server: no days and busy, then the browser's month", async () => {
      const warn = silenceWarnings();
      const error = vi.spyOn(console, "error");
      const ui = (
        <Calendar.Root locale="en-US">
          <Calendar.Heading data-testid="heading" />
          <Calendar.Grid />
        </Calendar.Root>
      );
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      expect(host.querySelectorAll("td")).toHaveLength(0);
      expect(host.querySelector("table")).toHaveAttribute("aria-busy", "true");
      expect(warn.mock.calls.flat().join()).toContain("Pass `today`");
      await hydrateFromServer(ui);
      await flushTasks();
      expect(error).not.toHaveBeenCalled();
      const today = Temporal.Now.plainDateISO();
      expect(grid().querySelectorAll("td[tabindex]")).toHaveLength(today.daysInMonth);
      expect(grid().querySelector("[aria-current]")).toHaveTextContent(String(today.day));
      expect(grid()).not.toHaveAttribute("aria-busy");
    });

    it("a Month that hydrates late keeps its server HTML through another month and a pick elsewhere", async () => {
      const gate = hydrationGate();
      const error = vi.spyOn(console, "error");
      const ui = (promise: Promise<void>) => (
        <Cal>
          <Calendar.Month>
            <Gate promise={promise}>
              <Calendar.Days>
                {(date) => <Calendar.Day date={date} data-testid={date.toString()} />}
              </Calendar.Days>
            </Gate>
          </Calendar.Month>
        </Cal>
      );
      await hydrateFromServer(ui(fulfilledPromise()), {
        client: ui(gate.promise),
        inAct: true,
      });
      const server = day("2027-01-10");
      expect(grid()).not.toHaveAttribute("aria-busy");
      await act(async () => gate.open());
      await flushTasks(2);
      expect(day("2027-01-10")).toBe(server);
      focusDay("2027-01-10");
      await press("PageDown");
      expect(focused()).toBe("2027-02-10");
      expect(error).not.toHaveBeenCalled();
    });

    it("a boundary of the application around it does not fall back when the month changes", async () => {
      const data = monthData();
      await renderAsync(
        <Suspense fallback={<p>Outer</p>}>
          <Cal>
            <LoadingMonth data={data} />
          </Cal>
        </Suspense>,
      );
      await data.load("2027-01");
      focusDay("2027-01-10");
      await press("PageDown");
      await hold();
      expect(screen.queryByText("Outer")).toBeNull();
    });
  });

  describe("errors and dev warnings", () => {
    it("a wrong date names the prop", () => {
      silenceErrors();
      expect(() => render(<Cal value="15/01/2027" />)).toThrow(/Calendar\.Root value/);
      expect(() => render(<Cal month="2027" />)).toThrow(/Calendar\.Root month/);
    });

    it("a part outside its parent", () => {
      silenceErrors();
      expect(() => render(<Calendar.Heading />)).toThrow(/inside a Calendar\.Root/);
      expect(() =>
        render(
          <Calendar.Root locale="en-US">
            <Calendar.Days />
          </Calendar.Root>,
        ),
      ).toThrow(/inside a Calendar\.Month/);
    });

    it("min after max, and a Grid without a name", async () => {
      const error = silenceErrors();
      render(
        <Calendar.Root locale="en-US" min="2027-02-01" max="2027-01-01" today="2027-01-05">
          <Calendar.Grid />
        </Calendar.Root>,
      );
      await flushTasks();
      const messages = error.mock.calls.map(([m]) => String(m)).join("\n");
      expect(messages).toContain("`min` (2027-02-01) is after `max` (2027-01-01)");
      expect(messages).toContain("Calendar.Grid: the days have no accessible name");
    });
  });
});
