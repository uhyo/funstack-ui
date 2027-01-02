// DatePicker selectionMode="range" (design/components/date-picker.md 5): the two inputs and the two picks are one
// draft and one request. The inputs by themselves are in date-field-range.test.tsx, the calendar by itself in
// calendar-range.test.tsx; focus and the browser's popover are in date-picker-range.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { day } from "../__tests__/drivers/date-picker.js";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  flushMicrotasks,
  flushTasks,
} from "../__tests__/helpers.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { Calendar } from "../calendar/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { DateRange } from "../internal/date/date-like.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { DatePicker } from "./index.js";
import type {
  DatePickerCalendarProps,
  DatePickerRangeValueChangeDetails,
  DatePickerRootRangeProps,
} from "./index.js";

type Details = DatePickerRangeValueChangeDetails & Rejectable & DraftKeepable;
type Fn = (next: string | null, details: Details) => unknown;
const SAVED = { start: "2027-01-10", end: "2027-01-14" };
const text = (range: DateRange | null) => range && `${range.start}/${range.end}`;
const asked = (fn: ReturnType<typeof vi.fn<Fn>>) => fn.mock.calls.map(([next]) => next);

const start = () => screen.getByTestId<HTMLInputElement>("start");
const end = () => screen.getByTestId<HTMLInputElement>("end");
const root = () => screen.getByTestId("root");
const shown = () => [start().value, end().value];
const isOpen = () => screen.getByTestId("popup").matches(":popover-open");
const heading = () => screen.getByTestId("heading").textContent;
const selected = () =>
  [...document.querySelectorAll('td[aria-selected="true"]')].map((td) => Number(td.textContent));
const preview = () =>
  [...document.querySelectorAll("td[data-range-preview]")].map((td) => Number(td.textContent));

interface PickerProps extends Omit<
  DatePickerRootRangeProps,
  "selectionMode" | "valueChangeAction" | "children"
> {
  readonly action?: Fn | undefined;
  readonly calendar?: DatePickerCalendarProps;
  readonly off?: string;
  readonly keepMounted?: boolean;
  readonly children?: ReactNode;
}
function Picker({ action, calendar, off, keepMounted = false, children, ...props }: PickerProps) {
  return (
    <DatePicker.Root
      selectionMode="range"
      data-testid="root"
      locale="en-US"
      today="2027-01-05"
      valueChangeAction={(next, details) => action?.(text(next), details) as Promise<void> | void}
      {...props}
    >
      <DatePicker.Label data-testid="label">Stay</DatePicker.Label>
      <DatePicker.Input range="start" aria-label="First night" data-testid="start" />
      <DatePicker.Input range="end" aria-label="Last night" data-testid="end" />
      <DatePicker.Trigger data-testid="trigger" />
      {children}
      <DatePicker.Popup data-testid="popup" keepMounted={keepMounted}>
        <DatePicker.Calendar data-testid="calendar" {...calendar}>
          <Calendar.Heading data-testid="heading" />
          <Calendar.Next data-testid="next">n</Calendar.Next>
          <Calendar.Grid data-testid="grid">
            <Calendar.Month>
              <Calendar.Days>
                {(date) => <Calendar.Day date={date} disabled={date.toString() === off} />}
              </Calendar.Days>
            </Calendar.Month>
          </Calendar.Grid>
        </DatePicker.Calendar>
      </DatePicker.Popup>
    </DatePicker.Root>
  );
}

async function open(): Promise<void> {
  await act(async () => screen.getByTestId("trigger").click());
  await flushTasks(3);
  expect(isOpen()).toBe(true);
}
async function pick(date: string): Promise<void> {
  await act(async () => void fireEvent.click(day(date)));
}
async function write(input: HTMLInputElement, value: string): Promise<void> {
  await act(async () => input.focus());
  await act(async () => void fireEvent.input(input, { target: { value } }));
}
async function escape(element: Element): Promise<boolean> {
  let goesOn = true;
  await act(async () => {
    goesOn = fireEvent.keyDown(element, { key: "Escape" });
  });
  return goesOn;
}

describe.runIf(hasTemporal)("DatePicker, a range", () => {
  it("the Label names the group and the popup", async () => {
    render(<Picker defaultValue={SAVED} />);
    expect(root()).toHaveAttribute("role", "group");
    expect(root()).toHaveAccessibleName("Stay");
    await open();
    expect(screen.getByTestId("popup")).toHaveAccessibleName("Stay");
    expect(selected()).toEqual([10, 11, 12, 13, 14]);
  });

  it("the first pick is the start in the input, the second requests the pair and closes", async () => {
    const save = deferred();
    const action = vi.fn<Fn>(() => save.promise);
    render(<Picker defaultValue={SAVED} action={action} />);
    await open();
    await pick("2027-01-20");
    expect(shown()).toEqual(["01/20/2027", ""]);
    for (const element of [root(), start(), end()]) {
      expect(element).toHaveAttribute("data-unsaved");
    }
    expect(selected()).toEqual([20]);
    expect(isOpen()).toBe(true);
    expect(action).not.toHaveBeenCalled();
    await pick("2027-01-18");
    expect(asked(action)).toEqual(["2027-01-18/2027-01-20"]);
    expect(action.mock.calls[0]![1].event?.type).toBe("click");
    expect(isOpen()).toBe(false);
    expect(shown()).toEqual(["01/18/2027", "01/20/2027"]);
    expect(root()).toHaveAttribute("data-pending");
    expect(root()).not.toHaveAttribute("data-unsaved");
    await act(async () => save.resolve());
    expect(shown()).toEqual(["01/18/2027", "01/20/2027"]);
  });

  it("the saved range picked again closes, and requests nothing", async () => {
    const action = vi.fn<Fn>();
    render(<Picker defaultValue={SAVED} action={action} />);
    await open();
    await pick("2027-01-14");
    await pick("2027-01-10");
    expect(isOpen()).toBe(false);
    expect(action).not.toHaveBeenCalled();
    expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
    expect(root()).not.toHaveAttribute("data-unsaved");
  });

  it("closeOnPick={false}: the popup stays, and a third pick starts anew", async () => {
    const action = vi.fn<Fn>();
    render(<Picker closeOnPick={false} action={action} />);
    await open();
    await pick("2027-01-12");
    await pick("2027-01-15");
    expect(isOpen()).toBe(true);
    expect(selected()).toEqual([12, 13, 14, 15]);
    await pick("2027-01-20");
    expect(shown()).toEqual(["01/20/2027", ""]);
    expect(asked(action)).toEqual(["2027-01-12/2027-01-15"]);
  });

  it("Escape takes two steps: the first pick, then the popup", async () => {
    render(<Picker defaultValue={SAVED} />);
    await open();
    await pick("2027-01-20");
    expect(await escape(day("2027-01-20"))).toBe(false);
    expect(isOpen()).toBe(true);
    expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
    expect(selected()).toEqual([10, 11, 12, 13, 14]);
    // The next one is the browser's, which closes the popup.
    expect(await escape(day("2027-01-20"))).toBe(true);
  });

  it("a close without the second pick keeps the start, which the calendar opens with again", async () => {
    const action = vi.fn<Fn>();
    render(<Picker defaultValue={SAVED} action={action} />);
    await open();
    await pick("2027-01-20");
    await act(async () => screen.getByTestId("popup").hidePopover());
    expect(shown()).toEqual(["01/20/2027", ""]);
    await open();
    expect(selected()).toEqual([20]);
    await pick("2027-01-22");
    expect(asked(action)).toEqual(["2027-01-20/2027-01-22"]);
  });

  it("Escape in an input takes that start back", async () => {
    render(<Picker defaultValue={SAVED} />);
    await open();
    await pick("2027-01-20");
    await act(async () => screen.getByTestId("popup").hidePopover());
    await act(async () => end().focus());
    expect(await escape(end())).toBe(false);
    expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
    await open();
    expect(selected()).toEqual([10, 11, 12, 13, 14]);
  });

  describe("a start typed alone", () => {
    it("is the first pick of the calendar, in its month", async () => {
      const action = vi.fn<Fn>();
      render(<Picker action={action} />);
      await write(start(), "3/20/2027");
      await open();
      expect(heading()).toBe("March 2027");
      expect(selected()).toEqual([20]);
      await pick("2027-03-22");
      expect(asked(action)).toEqual(["2027-03-20/2027-03-22"]);
    });

    it("also when the calendar stayed mounted, on another month", async () => {
      render(<Picker defaultValue={SAVED} keepMounted />);
      await open();
      await act(async () => screen.getByTestId("popup").hidePopover());
      await write(end(), "");
      await write(start(), "3/20/2027");
      await open();
      expect(heading()).toBe("March 2027");
      expect(selected()).toEqual([20]);
    });

    it("that cannot be picked is none: the next pick is the first one", async () => {
      const action = vi.fn<Fn>();
      render(<Picker min="2027-01-08" action={action} />);
      await write(start(), "1/6/2027");
      await open();
      expect(selected()).toEqual([]);
      await pick("2027-01-12");
      expect(shown()).toEqual(["01/12/2027", ""]);
      await pick("2027-01-13");
      expect(asked(action)).toEqual(["2027-01-12/2027-01-13"]);
    });

    it.each([false, true])(
      "on a disabled day is the first pick once the day is free (closed meanwhile: %s)",
      async (isClosed) => {
        const action = vi.fn<Fn>();
        const view = render(<Picker keepMounted off="2027-01-20" action={action} />);
        await write(start(), "1/20/2027");
        await open();
        expect(selected()).toEqual([]);
        if (isClosed) await act(async () => screen.getByTestId("popup").hidePopover());
        view.rerender(<Picker keepMounted action={action} />);
        if (isClosed) await open();
        expect(selected()).toEqual([20]);
        await pick("2027-01-22");
        expect(asked(action)).toEqual(["2027-01-20/2027-01-22"]);
      },
    );

    it("the end typed after a first pick requests the pair", async () => {
      const action = vi.fn<Fn>();
      render(<Picker defaultValue={SAVED} action={action} />);
      await open();
      await pick("2027-01-20");
      await write(end(), "1/25/2027");
      await act(async () => void fireEvent.keyDown(end(), { key: "Enter" }));
      expect(asked(action)).toEqual(["2027-01-20/2027-01-25"]);
    });
  });

  it("a disabled day ends the range, also from a typed start", async () => {
    const action = vi.fn<Fn>();
    render(<Picker off="2027-01-15" action={action} />);
    await write(start(), "1/12/2027");
    await open();
    await act(async () => day("2027-01-20").focus());
    expect(preview()).toEqual([12, 13, 14]);
    await pick("2027-01-20");
    expect(action).not.toHaveBeenCalled();
    await pick("2027-01-14");
    expect(asked(action)).toEqual(["2027-01-12/2027-01-14"]);
  });

  it("a failed save of a picked range shows the saved one and is reported; `keepDraft` keeps it", async () => {
    const probe = errorProbe();
    let keeps = false;
    const action = vi.fn<Fn>(async (_next, details) => {
      if (!keeps) throw new Error("no");
      details.keepDraft("Fully booked");
    });
    render(
      <ErrorWatch probe={probe}>
        <Picker defaultValue={SAVED} action={action} />
      </ErrorWatch>,
    );
    await open();
    await pick("2027-01-20");
    await pick("2027-01-22");
    await flushMicrotasks();
    expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
    expect(probe.reported).toHaveBeenCalledTimes(1);
    keeps = true;
    await open();
    await pick("2027-01-20");
    await pick("2027-01-22");
    await flushMicrotasks();
    expect(shown()).toEqual(["01/20/2027", "01/22/2027"]);
    expect(root()).toHaveAttribute("data-unsaved");
  });

  it.each(["throws", "reject()"])(
    "a picked range whose save fails (%s) while the start is typed: the end stays, and both are requested",
    async (how) => {
      const probe = errorProbe();
      const save = deferred();
      const action = vi.fn<Fn>(async (_next, details) => {
        if (action.mock.calls.length > 1) return;
        await save.promise;
        if (how === "reject()") details.reject();
        else throw new Error("no");
      });
      render(
        <ErrorWatch probe={probe}>
          <Picker defaultValue={SAVED} action={action} />
        </ErrorWatch>,
      );
      await open();
      await pick("2027-01-11");
      await pick("2027-01-20");
      await write(start(), "1/12/2027");
      await act(async () => save.resolve());
      await flushMicrotasks();
      expect(shown()).toEqual(["1/12/2027", "01/20/2027"]);
      if (how === "throws") expectReported(probe, new Error("no"));
      await act(async () => void fireEvent.keyDown(start(), { key: "Enter" }));
      expect(asked(action)).toEqual(["2027-01-11/2027-01-20", "2027-01-12/2027-01-20"]);
    },
  );

  it("the first pick dismisses the server errors of both dates", async () => {
    render(
      <Form.Root errors={{ from: "Closed", to: "Full" }}>
        <Field.Root>
          <Picker defaultValue={SAVED} startName="from" endName="to" />
          <Field.Error data-testid="error" />
        </Field.Root>
      </Form.Root>,
    );
    await flushTasks(2);
    expect(screen.getByTestId("error")).toHaveTextContent("Closed Full");
    await open();
    await pick("2027-01-20");
    expect(screen.queryByTestId("error")).toBeNull();
    await pick("2027-01-22");
    expect(shown()).toEqual(["01/20/2027", "01/22/2027"]);
  });

  it("the calendar announces the first pick, the picker the range", async () => {
    const said: string[] = [];
    const listen = (element: Element, who: string) =>
      Object.assign(element, {
        ariaNotify: (words: string) => said.push(`${who}: ${words.replace(/\s+/g, " ")}`),
      });
    const announce = vi.fn(({ start: from }: { start: Temporal.PlainDate }) => `from ${from}`);
    render(<Picker calendar={{ announce }} />);
    listen(start(), "input");
    await open();
    listen(screen.getByTestId("grid"), "grid");
    await pick("2027-01-20");
    await pick("2027-01-22");
    expect(said).toEqual([
      "grid: from 2027-01-20",
      "input: Wednesday, January 20 – Friday, January 22, 2027",
    ]);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it("a controlled value from outside between the picks: the first pick stays", async () => {
    const view = render(<Picker value={SAVED} />);
    await open();
    await pick("2027-01-20");
    view.rerender(<Picker value={{ start: "2027-06-01", end: "2027-06-03" }} />);
    expect(heading()).toBe("January 2027");
    expect(shown()).toEqual(["01/20/2027", ""]);
    await escape(day("2027-01-20"));
    expect(shown()).toEqual(["06/01/2027", "06/03/2027"]);
  });
});
