// Ranges of a Calendar (design/components/calendar.md 6): two picks and one request, the preview, the
// disabled days a range cannot hold, Escape, Shift, the two posted fields, the month that stays.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { hasTemporal } from "../__tests__/temporal.js";
import type { DateRange } from "../internal/date/date-like.js";
import { Calendar } from "./index.js";
import type { CalendarRangeValueChangeDetails, CalendarRootRangeProps } from "./index.js";

const day = (date: string) => screen.getByTestId(date);
const grid = () => document.querySelector<HTMLElement>('table[role="grid"]')!;
const root = () => screen.getByTestId("root");
const heading = () => screen.getByTestId("heading").textContent;
const withAttribute = (name: string) =>
  [...grid().querySelectorAll<HTMLElement>(`td[${name}]`)].map((td) => td.dataset.testid!.slice(5));
const selected = () => withAttribute("aria-selected");
const preview = () => withAttribute("data-range-preview");
const ends = () => [withAttribute("data-range-start"), withAttribute("data-range-end")].flat();
const text = (range: DateRange | null) => range && `${range.start}/${range.end}`;
const posted = () =>
  [...new FormData(document.querySelector("form")!)].map(([k, v]) => `${k}=${v}`);
const key = (name: string, init: KeyboardEventInit = {}) =>
  act(async () => void fireEvent.keyDown(document.activeElement!, { key: name, ...init }));
const click = (date: string, init: MouseEventInit = {}) =>
  act(async () => {
    day(date).focus();
    fireEvent.click(day(date), init);
  });
const move = (element: Element, type = "pointermove", pointerType = "mouse") =>
  act(
    async () =>
      void fireEvent(
        element,
        new PointerEvent(type, { bubbles: type === "pointermove", pointerType }),
      ),
  );
const SAVED = { start: "2027-01-10", end: "2027-01-12" };

interface CalProps extends Omit<CalendarRootRangeProps, "children" | "selectionMode"> {
  readonly off?: readonly string[];
  readonly busyMonths?: readonly string[];
  /** Props of single days. */
  readonly special?: Record<string, object>;
  readonly children?: ReactNode;
}
function Cal({ off = [], busyMonths = [], special = {}, children, ...props }: CalProps): ReactNode {
  return (
    <Calendar.Root
      selectionMode="range"
      data-testid="root"
      locale="en-US"
      today="2027-01-05"
      {...props}
    >
      <Calendar.Previous data-testid="previous" />
      <Calendar.Heading data-testid="heading" />
      <Calendar.Next data-testid="next" />
      <Calendar.Grid>
        <Calendar.Month>
          <Calendar.Days>
            {(date) => (
              <Calendar.Day
                date={date}
                data-testid={date.toString()}
                disabled={off.includes(date.toString())}
                busy={busyMonths.includes(date.toPlainYearMonth().toString())}
                {...special[date.toString()]}
              />
            )}
          </Calendar.Days>
        </Calendar.Month>
      </Calendar.Grid>
      {children}
    </Calendar.Root>
  );
}
const action = () =>
  vi.fn((_next: DateRange | null, _details: CalendarRangeValueChangeDetails): unknown => undefined);
const calls = (fn: ReturnType<typeof action>) => fn.mock.calls.map(([next]) => text(next));

describe.runIf(hasTemporal)("Calendar, ranges", () => {
  describe("two picks", () => {
    it.each([
      ["forwards", "2027-01-20", "2027-01-22"],
      ["backwards", "2027-01-22", "2027-01-20"],
    ])("%s: one request, in order", async (_name, first, second) => {
      const save = action();
      render(<Cal defaultValue={SAVED} valueChangeAction={save} />);
      expect(grid()).toHaveAttribute("aria-multiselectable", "true");
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
      expect(ends()).toEqual(["01-10", "01-12"]);
      await click(first);
      expect(save).not.toHaveBeenCalled();
      // The saved range is not on screen.
      expect(selected()).toEqual([first.slice(5)]);
      expect(preview()).toEqual([first.slice(5)]);
      await click(second);
      expect(calls(save)).toEqual(["2027-01-20/2027-01-22"]);
      expect(text(save.mock.calls[0]![1].previous)).toBe("2027-01-10/2027-01-12");
      expect(save.mock.calls[0]![1].reason).toBe("activate");
      expect(selected()).toEqual(["01-20", "01-21", "01-22"]);
      expect(preview()).toEqual([]);
      expect(ends()).toEqual(["01-20", "01-22"]);
    });

    it("the same day twice is a range of one day; the saved range again is no request", async () => {
      const save = action();
      render(<Cal defaultValue={SAVED} valueChangeAction={save} />);
      await click("2027-01-12");
      await click("2027-01-10");
      expect(save).not.toHaveBeenCalled();
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
      await click("2027-01-20");
      await click("2027-01-20");
      expect(calls(save)).toEqual(["2027-01-20/2027-01-20"]);
      expect(ends()).toEqual(["01-20", "01-20"]);
    });

    it("by keys, over a month: the anchor stays, the month does not go back", async () => {
      const save = action();
      const onMonth = vi.fn();
      render(<Cal valueChangeAction={save} onMonthChange={onMonth} />);
      act(() => day("2027-01-28").focus());
      await key("Enter");
      await key("PageDown");
      expect(heading()).toBe("February 2027");
      expect(preview()).toHaveLength(28);
      await key("ArrowUp");
      expect(preview()).toHaveLength(21);
      await key(" ");
      expect(calls(save)).toEqual(["2027-01-28/2027-02-21"]);
      expect(heading()).toBe("February 2027");
      expect(onMonth).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(day("2027-02-21"));
    });

    it("the Root's state has the anchor; a new range replaces the one being saved", async () => {
      const releases: (() => void)[] = [];
      const save = vi.fn(() => new Promise<void>((resolve) => releases.push(resolve)));
      const states: string[] = [];
      render(
        <Calendar.Root
          selectionMode="range"
          today="2027-01-05"
          defaultValue={SAVED}
          valueChangeAction={save}
        >
          {(state) => {
            states.push(`${text(state.value)} ${state.anchor} ${state.pending}`);
            return (
              <Calendar.Grid aria-label="Days">
                <Calendar.Month>
                  <Calendar.Days>
                    {(date) => <Calendar.Day date={date} data-testid={date.toString()} />}
                  </Calendar.Days>
                </Calendar.Month>
              </Calendar.Grid>
            );
          }}
        </Calendar.Root>,
      );
      await click("2027-01-14");
      expect(states.at(-1)).toBe("2027-01-10/2027-01-12 2027-01-14 false");
      await click("2027-01-11");
      expect(states.at(-1)).toBe("2027-01-11/2027-01-14 null true");
      // Pending where the selection differs: the 10th goes, the 13th and 14th come.
      expect(withAttribute("data-pending")).toEqual(["01-10", "01-13", "01-14"]);
      await click("2027-01-20");
      expect(withAttribute("data-pending")).toEqual([]);
      await act(async () => releases[0]!());
      // The save that ends does not take the first pick away.
      expect(selected()).toEqual(["01-20"]);
      await click("2027-01-21");
      await act(async () => releases[1]!());
      expect(selected()).toEqual(["01-20", "01-21"]);
      // Never the old range between the second pick and the new one.
      const done = states.lastIndexOf("2027-01-10/2027-01-12 2027-01-14 false");
      expect(states.slice(done + 1).filter((s) => s.startsWith("2027-01-10"))).toEqual([]);
    });

    it("a rejected range goes back to the saved one", async () => {
      let fail: () => void = () => {};
      render(
        <Cal
          defaultValue={SAVED}
          valueChangeAction={async (_next, details) => {
            await new Promise<void>((resolve) => (fail = resolve));
            details.reject();
          }}
        />,
      );
      await click("2027-01-20");
      await click("2027-01-21");
      expect(selected()).toEqual(["01-20", "01-21"]);
      expect(root()).toHaveAttribute("data-pending");
      await act(async () => fail());
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
      expect(root()).not.toHaveAttribute("data-pending");
    });

    it("controlled, set in a transition, in StrictMode", async () => {
      function App() {
        const [value, setValue] = useState<DateRange | null>(null);
        return (
          <Cal value={value} valueChangeAction={(next) => startTransition(() => setValue(next))} />
        );
      }
      render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
      await click("2027-01-20");
      await click("2027-01-21");
      expect(selected()).toEqual(["01-20", "01-21"]);
    });
  });

  describe("the preview", () => {
    it("follows the focus and the pointer, whichever moved last", async () => {
      render(<Cal />);
      await move(day("2027-01-09"));
      expect(preview()).toEqual([]);
      await click("2027-01-10");
      await key("ArrowRight");
      expect(preview()).toEqual(["01-10", "01-11"]);
      await move(day("2027-01-08"));
      expect(preview()).toEqual(["01-08", "01-09", "01-10"]);
      expect(ends()).toEqual(["01-08", "01-10"]);
      await key("ArrowRight");
      expect(preview()).toEqual(["01-10", "01-11", "01-12"]);
      await move(day("2027-01-14"));
      await move(grid(), "pointerleave");
      expect(preview()).toEqual(["01-10", "01-11", "01-12"]);
      // A finger does not hover.
      await move(day("2027-01-20"), "pointermove", "touch");
      expect(preview()).toEqual(["01-10", "01-11", "01-12"]);
    });
  });

  describe("Escape", () => {
    it("drops the first pick, and the saved range shows again", async () => {
      const outer = vi.fn();
      const save = action();
      render(
        <div onKeyDown={(event) => outer(event.nativeEvent.defaultPrevented)}>
          <Cal defaultValue={SAVED} valueChangeAction={save} />
        </div>,
      );
      await click("2027-01-20");
      await key("Escape");
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
      expect(preview()).toEqual([]);
      expect(outer).toHaveBeenLastCalledWith(true);
      // Nothing is being chosen: the key is for what is around the calendar.
      await key("Escape");
      expect(outer).toHaveBeenLastCalledWith(false);
      await click("2027-01-21");
      expect(save).not.toHaveBeenCalled();
    });

    it("also from a month button; the first pick outlives the press there", async () => {
      render(<Cal />);
      await click("2027-01-20");
      act(() => screen.getByTestId("next").focus());
      await act(async () => void fireEvent.click(screen.getByTestId("next")));
      expect(preview()).toEqual([]);
      await key("Escape");
      await act(async () => void fireEvent.click(screen.getByTestId("previous")));
      expect(selected()).toEqual([]);
    });
  });

  describe("Shift", () => {
    it.each([
      ["click", () => click("2027-01-15", { shiftKey: true })],
      [
        "Enter",
        async () => {
          act(() => day("2027-01-15").focus());
          await key("Enter", { shiftKey: true });
        },
      ],
      [
        "Space",
        async () => {
          act(() => day("2027-01-15").focus());
          await key(" ", { shiftKey: true });
        },
      ],
    ])("%s: the end, from the saved start", async (_name, pick) => {
      const save = action();
      render(<Cal defaultValue={SAVED} valueChangeAction={save} />);
      await pick();
      expect(calls(save)).toEqual(["2027-01-10/2027-01-15"]);
    });

    it("from the first pick; without one and without a range, it is the first pick", async () => {
      const save = action();
      render(<Cal valueChangeAction={save} />);
      await click("2027-01-20", { shiftKey: true });
      expect(save).not.toHaveBeenCalled();
      await click("2027-01-18", { shiftKey: true });
      expect(calls(save)).toEqual(["2027-01-18/2027-01-20"]);
    });

    it("selects no text: the press is prevented and moves the focus itself", () => {
      render(<Cal defaultValue={SAVED} />);
      expect(fireEvent.mouseDown(day("2027-01-15"), { shiftKey: true })).toBe(false);
      expect(document.activeElement).toBe(day("2027-01-15"));
      expect(fireEvent.mouseDown(day("2027-01-16"))).toBe(true);
    });
  });

  describe("a range holds no disabled day", () => {
    it("the days beyond one cannot be picked while there is a first pick", async () => {
      const save = action();
      render(<Cal off={["2027-01-08", "2027-01-15"]} valueChangeAction={save} />);
      expect(day("2027-01-16")).not.toHaveAttribute("aria-disabled");
      await click("2027-01-12");
      for (const date of ["2027-01-07", "2027-01-16"]) {
        expect(day(date)).toHaveAttribute("aria-disabled", "true");
        expect(day(date)).toHaveAttribute("data-disabled");
        await click(date);
      }
      expect(save).not.toHaveBeenCalled();
      // The preview goes as far as a range can.
      expect(preview()).toEqual(["01-12", "01-13", "01-14"]);
      await click("2027-01-14");
      expect(calls(save)).toEqual(["2027-01-12/2027-01-14"]);
      expect(day("2027-01-16")).not.toHaveAttribute("aria-disabled");
    });

    it("a disabled day of a month that was shown before counts", async () => {
      const save = action();
      render(<Cal off={["2027-02-10"]} valueChangeAction={save} />);
      await click("2027-01-28");
      await key("PageDown");
      await key("PageDown");
      expect(day("2027-03-01")).toHaveAttribute("aria-disabled", "true");
      await click("2027-03-01");
      expect(save).not.toHaveBeenCalled();
    });

    it("busy days are not picked and say nothing about the days beyond them", async () => {
      const save = action();
      render(<Cal off={["2027-02-10"]} busyMonths={["2027-02"]} valueChangeAction={save} />);
      await click("2027-01-28");
      await key("PageDown");
      await click("2027-02-03");
      expect(save).not.toHaveBeenCalled();
      await key("PageDown");
      await click("2027-03-02");
      expect(calls(save)).toEqual(["2027-01-28/2027-03-02"]);
    });

    it("Shift over a disabled day asks nothing", async () => {
      const save = action();
      render(<Cal defaultValue={SAVED} off={["2027-01-14"]} valueChangeAction={save} />);
      await click("2027-01-16", { shiftKey: true });
      expect(save).not.toHaveBeenCalled();
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
    });

    it("a day that becomes disabled moves the limit; the first pick itself is dropped", async () => {
      const view = render(<Cal />);
      await click("2027-01-12");
      view.rerender(<Cal off={["2027-01-15"]} />);
      expect(day("2027-01-20")).toHaveAttribute("aria-disabled", "true");
      view.rerender(<Cal />);
      expect(day("2027-01-20")).not.toHaveAttribute("aria-disabled");
      view.rerender(<Cal off={["2027-01-12"]} />);
      expect(preview()).toEqual([]);
      expect(selected()).toEqual([]);
    });

    it("`min` and `max`, also when they change meanwhile", async () => {
      const view = render(<Cal min="2027-01-10" max="2027-01-20" />);
      await click("2027-01-12");
      await move(day("2027-01-25"));
      expect(preview().at(-1)).toBe("01-20");
      view.rerender(<Cal min="2027-01-10" max="2027-01-18" />);
      expect(preview().at(-1)).toBe("01-18");
    });

    it.each([
      ["min", { min: "2027-01-15" }, "2027-01-20", "2027-01-22"],
      ["max", { max: "2027-01-10" }, "2027-01-05", "2027-01-07"],
    ])(
      "`%s` moves past the first pick: it is dropped, and the next one starts anew",
      async (_name, limit, first, second) => {
        const save = action();
        const view = render(<Cal valueChangeAction={save} />);
        await click("2027-01-12");
        view.rerender(<Cal valueChangeAction={save} {...limit} />);
        expect(selected()).toEqual([]);
        await click(first);
        expect(selected()).toEqual([first.slice(5)]);
        await click(second);
        expect(calls(save)).toEqual([`${first}/${second}`]);
      },
    );

    it.each([
      ["a `render` element that is disabled", { render: <button disabled /> }],
      ["`aria-disabled` alone", { "aria-disabled": true }],
    ])("disabled by %s: as by `disabled`", async (_name, props) => {
      const save = action();
      const silent = vi.spyOn(console, "error").mockImplementation(() => {});
      render(<Cal special={{ "2027-01-15": props }} valueChangeAction={save} />);
      expect(day("2027-01-15")).toHaveAttribute("data-disabled");
      await click("2027-01-12");
      expect(day("2027-01-16")).toHaveAttribute("aria-disabled", "true");
      await click("2027-01-15");
      await click("2027-01-16");
      expect(save).not.toHaveBeenCalled();
      await click("2027-01-14");
      expect(calls(save)).toEqual(["2027-01-12/2027-01-14"]);
      silent.mockRestore();
    });

    it("a month that loads again between the picks: its new disabled day ends the range", async () => {
      const save = action();
      const view = render(<Cal valueChangeAction={save} />);
      await click("2027-01-12");
      view.rerender(<Cal busyMonths={["2027-01"]} valueChangeAction={save} />);
      await click("2027-01-20");
      expect(save).not.toHaveBeenCalled();
      view.rerender(<Cal off={["2027-01-15"]} valueChangeAction={save} />);
      await move(day("2027-01-20"));
      expect(preview()).toEqual(["01-12", "01-13", "01-14"]);
      expect(day("2027-01-20")).toHaveAttribute("aria-disabled", "true");
    });

    it("the Root becomes disabled or readOnly: the first pick is dropped", async () => {
      const view = render(<Cal defaultValue={SAVED} />);
      await click("2027-01-20");
      view.rerender(<Cal defaultValue={SAVED} readOnly />);
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
      view.rerender(<Cal defaultValue={SAVED} />);
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
    });
  });

  describe("what a screen reader is told", () => {
    const START = "Start: Tuesday, January 12, 2027. Choose the end date.";
    /** jsdom has no `ariaNotify`. */
    function listen() {
      const said: string[] = [];
      Object.assign(grid(), { ariaNotify: (text: string) => said.push(text) });
      return () => said.splice(0);
    }

    it("after each pick, in words; nothing at a move, nor at Escape", async () => {
      render(<Cal defaultValue={SAVED} />);
      const said = listen();
      await click("2027-01-12");
      expect(said()).toEqual([START]);
      await key("ArrowRight");
      await move(day("2027-01-20"));
      await key("PageDown");
      await key("PageUp");
      expect(said()).toEqual([]);
      await click("2027-01-14");
      const [range, ...more] = said();
      expect(range!.replace(/\s+/g, " ")).toBe("Tuesday, January 12 – Thursday, January 14, 2027");
      expect(more).toEqual([]);
      await click("2027-01-12");
      said();
      await key("Escape");
      expect(said()).toEqual([]);
    });

    it("the saved range picked again, and a range of one day", async () => {
      render(<Cal defaultValue={SAVED} />);
      const said = listen();
      await click("2027-01-10");
      await click("2027-01-12");
      expect(said()).toHaveLength(2);
      await click("2027-01-12");
      await click("2027-01-12");
      expect(said()).toEqual([START, "Tuesday, January 12, 2027"]);
    });

    it("the start again when the focus comes back by key, not by a press", async () => {
      render(<Cal />);
      const said = listen();
      await act(async () => grid().focus());
      expect(said()).toEqual([]);
      await click("2027-01-12");
      said();
      await act(async () => screen.getByTestId("next").focus());
      await act(async () => grid().focus());
      expect(said()).toEqual([START]);
      await act(async () => screen.getByTestId("next").focus());
      await act(async () => {
        fireEvent.mouseDown(day("2027-01-14"));
        day("2027-01-14").focus();
      });
      expect(said()).toEqual([]);
    });

    it("`announce`: other words, or none", async () => {
      const announce = vi.fn<NonNullable<CalendarRootRangeProps["announce"]>>(
        ({ start, end }, state) => (end === null ? `${start} ${state.anchor}` : null),
      );
      render(<Cal announce={announce} />);
      const said = listen();
      await click("2027-01-14");
      await click("2027-01-12");
      expect(said()).toEqual(["2027-01-14 2027-01-14"]);
      const [range, state] = announce.mock.calls[1]!;
      expect(`${range.start}/${range.end}`).toBe("2027-01-12/2027-01-14");
      expect([text(state.value), state.anchor]).toEqual(["2027-01-12/2027-01-14", null]);
      expect(root()).not.toHaveAttribute("announce");
    });
  });

  describe("forms", () => {
    it("posts two fields; nothing without a range, nor when disabled", async () => {
      const form = (props: CalProps) => (
        <form>
          <Cal startName="from" endName="to" {...props} />
        </form>
      );
      const view = render(form({}));
      expect(posted()).toEqual([]);
      await click("2027-01-20");
      await click("2027-01-18");
      expect(posted()).toEqual(["from=2027-01-18", "to=2027-01-20"]);
      view.rerender(form({ disabled: true }));
      expect(posted()).toEqual([]);
    });

    it.each([["startName"], ["endName"], [null]])(
      "a reset goes back, and drops a first pick (%s)",
      async (name) => {
        const save = action();
        render(
          <form>
            <Cal defaultValue={SAVED} valueChangeAction={save} {...(name && { [name]: "x" })} />
          </form>,
        );
        await click("2027-01-20");
        await click("2027-01-21");
        await click("2027-01-25");
        await act(async () => document.querySelector("form")!.reset());
        expect(calls(save)).toEqual(["2027-01-20/2027-01-21", "2027-01-10/2027-01-12"]);
        expect(save.mock.calls[1]![1].reason).toBe("platform");
        expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
      },
    );
  });

  describe("the month, the focus, the props", () => {
    it("a range from outside shows its first month, unless a part of it is on screen", () => {
      const view = render(<Cal value={SAVED} />);
      view.rerender(<Cal value={{ start: "2026-12-30", end: "2027-02-02" }} />);
      expect(heading()).toBe("January 2027");
      view.rerender(<Cal value={{ start: "2027-03-30", end: "2027-05-02" }} />);
      expect(heading()).toBe("March 2027");
    });

    it("between the two picks, a value from outside moves no month, then nor after Escape", async () => {
      const view = render(<Cal value={null} />);
      await click("2027-01-12");
      view.rerender(<Cal value={{ start: "2027-06-01", end: "2027-06-03" }} />);
      expect(heading()).toBe("January 2027");
      await key("Escape");
      expect(heading()).toBe("January 2027");
      view.rerender(<Cal value={{ start: "2027-07-01", end: "2027-07-03" }} />);
      expect(heading()).toBe("July 2027");
    });

    it("focus enters at the start of the range", () => {
      render(<Cal defaultValue={SAVED} />);
      act(() => grid().focus());
      expect(document.activeElement).toBe(day("2027-01-10"));
    });

    it("the server HTML has the range and its two fields", () => {
      const html = renderToString(<Cal defaultValue={SAVED} startName="from" endName="to" />);
      expect(html.match(/aria-selected="true"/g)).toHaveLength(3);
      expect(html).toContain('name="to" value="2027-01-12"');
    });

    it("two days in the wrong order are swapped, with a message; a text that is no date throws", () => {
      const warn = vi.spyOn(console, "error").mockImplementation(() => {});
      const warn2 = vi.spyOn(console, "warn").mockImplementation(() => {});
      render(<Cal defaultValue={{ start: "2027-01-12", end: "2027-01-10" }} />);
      expect(selected()).toEqual(["01-10", "01-11", "01-12"]);
      expect([...warn.mock.calls, ...warn2.mock.calls].flat().join()).toContain(
        "the two are swapped",
      );
      expect(() => render(<Cal value={{ start: "2027-01-12", end: "soon" }} />)).toThrow(
        'Calendar.Root value.end: "soon" is not a date',
      );
      warn.mockRestore();
      warn2.mockRestore();
    });
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("random picks agree with a model (seed %i)", async (seed) => {
    let state = seed * 2654435761;
    const random = (n: number) => {
      state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
      return state % n;
    };
    const off = [`2027-01-${10 + random(5)}`, `2027-01-${20 + random(5)}`];
    const save = action();
    render(<Cal off={off} valueChangeAction={save} />);
    let value: readonly [string, string] | null = null;
    let anchor: string | null = null;
    const expected: string[] = [];
    const trace: string[] = [off.join()];
    const free = (a: string, b: string) => !off.some((date) => a <= date && date <= b);
    for (let i = 0; i < 25; i++) {
      if (random(6) === 0) {
        trace.push("Escape");
        act(() => day("2027-01-01").focus());
        await key("Escape");
        anchor = null;
      } else {
        const date = `2027-01-${String(1 + random(31)).padStart(2, "0")}`;
        const shiftKey = random(4) === 0;
        trace.push(`${shiftKey ? "Shift+" : ""}${date}`);
        await click(date, { shiftKey });
        const from: string | null = anchor ?? (shiftKey ? (value?.[0] ?? null) : null);
        if (off.includes(date)) continue;
        if (from === null) anchor = date;
        else {
          const [a, b] = [from, date].sort() as [string, string];
          if (!free(a, b)) continue;
          anchor = null;
          if (value?.join() !== [a, b].join()) expected.push(`${a}/${b}`);
          value = [a, b];
        }
      }
      const shown = [...grid().querySelectorAll<HTMLElement>("td[data-testid]")]
        .map((td) => td.dataset.testid!)
        .filter((date) =>
          anchor !== null
            ? date === anchor
            : value !== null && value[0] <= date && date <= value[1],
        );
      expect(selected(), trace.join()).toEqual(shown.map((date) => date.slice(5)));
      expect(calls(save), trace.join()).toEqual(expected);
    }
  });
});
