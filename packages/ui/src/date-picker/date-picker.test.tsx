// DatePicker (design/components/date-picker.md): the field and the calendar as one value, the popup, the
// draft at the opening and at a pick. The shared suites are in date-picker-suites.test.tsx; where focus
// goes, the anchor and the browser's popover are in date-picker.browser.test.tsx. What DateField and
// Calendar do by themselves is tested there.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { field, hidden } from "../__tests__/drivers/date-field.js";
import { day } from "../__tests__/drivers/date-picker.js";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  flushMicrotasks,
  flushTasks,
  silenceErrors,
} from "../__tests__/helpers.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { Calendar } from "../calendar/index.js";
import { EventLogProvider } from "../event-log/index.js";
import type { EventLogEntry } from "../event-log/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { DatePicker } from "./index.js";
import type {
  DatePickerOpenChangeDetails,
  DatePickerRootSingleProps,
  DatePickerValueChangeDetails,
} from "./index.js";

type Details = DatePickerValueChangeDetails & Rejectable & DraftKeepable;
type Fn = (next: string | null, details: Details) => unknown;
type OpenFn = (next: boolean, details: DatePickerOpenChangeDetails) => unknown;

const DAY = "2027-01-10";
const trigger = () => screen.getByTestId("trigger");
const popup = () => screen.getByTestId("popup");
const root = () => screen.getByTestId("root");
const isOpen = () => popup().matches(":popover-open");
const chosen = () =>
  document.querySelector('[aria-selected="true"]')?.getAttribute("aria-label") ?? null;
const asked = (fn: ReturnType<typeof vi.fn<Fn>>) => fn.mock.calls.map(([next]) => next);

function Picker({
  action,
  children,
  calendar,
  keepMounted,
  ...props
}: Omit<DatePickerRootSingleProps, "valueChangeAction" | "children"> & {
  action?: Fn;
  children?: ReactNode;
  calendar?: Parameters<typeof DatePicker.Calendar>[0];
  keepMounted?: boolean;
}) {
  return (
    <DatePicker.Root
      data-testid="root"
      locale="en-US"
      today="2027-01-05"
      {...(props.value === undefined && { defaultValue: DAY })}
      valueChangeAction={(next, details) =>
        action?.(next?.toString() ?? null, details) as Promise<void> | void
      }
      {...props}
    >
      {children ?? <DatePicker.Label data-testid="label">Due</DatePicker.Label>}
      <DatePicker.Input />
      <DatePicker.Trigger data-testid="trigger">Open</DatePicker.Trigger>
      <DatePicker.Popup data-testid="popup" {...(keepMounted && { keepMounted })}>
        <DatePicker.Calendar {...calendar}>
          <Calendar.Previous>p</Calendar.Previous>
          <Calendar.Heading data-testid="heading" />
          <Calendar.Next data-testid="next">n</Calendar.Next>
          <Calendar.Grid />
        </DatePicker.Calendar>
      </DatePicker.Popup>
    </DatePicker.Root>
  );
}

async function open(): Promise<void> {
  await act(async () => trigger().click());
  await flushTasks(3);
}
async function pick(date: string): Promise<void> {
  await act(async () => day(date).click());
  await flushTasks(3);
}
function typeText(text: string): void {
  act(() => {
    field().focus();
    fireEvent.input(field(), { target: { value: text } });
  });
}
async function altDown(init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", {
    key: "ArrowDown",
    altKey: true,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  await act(async () => void field().dispatchEvent(event));
  await flushTasks(3);
  return event;
}

describe.runIf(hasTemporal)("DatePicker", () => {
  describe("markup and ARIA", () => {
    it("the field's parts, a button and a dialog named by the Label", async () => {
      render(<Picker />);
      expect(screen.getByRole("textbox", { name: "Due" })).toBe(field());
      const button = screen.getByRole("button", { name: "Choose date Due" });
      expect(button).toBe(trigger());
      expect(button).toHaveAttribute("aria-haspopup", "dialog");
      expect(button).toHaveAttribute("popovertarget", popup().id);
      expect(button).not.toHaveAttribute("aria-expanded");
      expect(popup().tagName).toBe("DIV");
      expect(popup()).toHaveAttribute("popover", "auto");
      await open();
      expect(screen.getByRole("dialog", { name: "Due" })).toBe(popup());
      expect(popup()).not.toHaveAttribute("aria-modal");
      expect(button).toHaveAttribute("data-open", "");
      expect(chosen()).toBe("Sunday, January 10, 2027");
    });

    it("a Field's label names the popup; an `aria-label` of the consumer does it alone", async () => {
      const { unmount } = render(
        <Field.Root name="due">
          <Field.Label>From the Field</Field.Label>
          <Picker>
            <i />
          </Picker>
        </Field.Root>,
      );
      await open();
      expect(popup()).toHaveAccessibleName("From the Field");
      expect(hidden().name).toBe("due");
      unmount();
      render(
        <DatePicker.Root locale="en-US">
          <DatePicker.Label>Due</DatePicker.Label>
          <DatePicker.Popup data-testid="popup" aria-label="Own" />
        </DatePicker.Root>,
      );
      expect(popup()).not.toHaveAttribute("aria-labelledby");
    });

    it("the parts name themselves outside a Root", () => {
      silenceErrors();
      for (const name of [
        "Label",
        "Input",
        "Format",
        "Value",
        "Trigger",
        "Popup",
        "Calendar",
      ] as const) {
        const Part = DatePicker[name] as unknown as () => ReactNode;
        expect(() => render(<Part />)).toThrow(
          `DatePicker.${name} must be rendered inside a DatePicker.Root.`,
        );
      }
      expect(() => render(<DatePicker.Root defaultValue="2027-13-01" />)).toThrow(
        /DatePicker\.Root defaultValue/,
      );
    });

    it("server HTML: the field, the button and an empty closed popup", () => {
      const html = renderToString(<Picker />);
      expect(html).toContain('value="01/10/2027"');
      expect(html).toContain('popover="auto"');
      expect(html).not.toContain('role="grid"');
    });

    it.each(["disabled", "readOnly"] as const)("%s: nothing opens", async (prop) => {
      render(<Picker {...{ [prop]: true }} />);
      expect(trigger()).toBeDisabled();
      const event = await altDown();
      expect(event.defaultPrevented).toBe(false);
      expect(isOpen()).toBe(false);
    });
  });

  describe("opening", () => {
    it("the Trigger toggles: requests with their events", async () => {
      const onOpen = vi.fn<OpenFn>();
      render(<Picker openChangeAction={onOpen} />);
      await open();
      expect(isOpen()).toBe(true);
      await open();
      expect(isOpen()).toBe(false);
      expect(onOpen.mock.calls.map(([next, d]) => [next, d.kind, d.reason, d.event?.type])).toEqual(
        [
          [true, "request", "activate", "click"],
          [false, "request", "activate", "click"],
        ],
      );
    });

    it("Alt+ArrowDown in the input opens; a plain arrow, a held key and a composing one do not", async () => {
      const onOpen = vi.fn<OpenFn>();
      render(<Picker openChangeAction={onOpen} />);
      for (const init of [
        { altKey: false },
        { shiftKey: true },
        { ctrlKey: true },
        { repeat: true },
        { isComposing: true },
      ]) {
        await altDown(init);
        expect(isOpen(), JSON.stringify(init)).toBe(false);
      }
      const event = await altDown();
      expect(event.defaultPrevented).toBe(true);
      expect(isOpen()).toBe(true);
      await altDown();
      expect(onOpen.mock.calls.map(([next, d]) => [next, d.reason, d.event])).toEqual([
        [true, "activate", event],
      ]);
    });

    it("the calendar takes the limits, the locale, today and the first day of the week", async () => {
      render(<Picker min="2027-01-08" max="2027-01-20" weekStartsOn={3} locale="de-DE" />);
      await open();
      const cell = (n: number) => screen.getByRole("cell", { name: new RegExp(` ${n}\\. Jan`) });
      expect(cell(7)).toHaveAttribute("aria-disabled", "true");
      expect(cell(8)).not.toHaveAttribute("aria-disabled");
      expect(cell(21)).toHaveAttribute("aria-disabled", "true");
      expect(cell(5)).toHaveAttribute("aria-current", "date");
      expect(screen.getAllByRole("columnheader", { hidden: true })[0]).toHaveTextContent("Mi");
    });

    it("shows the month of the value, also after the user looked at another one", async () => {
      const onMonthChange = vi.fn();
      render(<Picker calendar={{ onMonthChange: (month) => onMonthChange(month.toString()) }} />);
      await open();
      await act(async () => screen.getByTestId("next").click());
      await flushTasks(3);
      expect(screen.getByTestId("heading")).toHaveTextContent("February 2027");
      expect(onMonthChange.mock.calls).toEqual([["2027-02"]]);
      await act(async () => popup().hidePopover());
      await flushTasks(3);
      await open();
      expect(screen.getByTestId("heading")).toHaveTextContent("January 2027");
    });
  });

  it("keepMounted: opens again at the month that the user last looked at", async () => {
    render(
      <DatePicker.Root locale="en-US" defaultValue={DAY}>
        <DatePicker.Input aria-label="Due" />
        <DatePicker.Trigger data-testid="trigger">Open</DatePicker.Trigger>
        <DatePicker.Popup keepMounted aria-label="Due" data-testid="popup">
          <DatePicker.Calendar>
            <Calendar.Heading data-testid="heading" />
            <Calendar.Next data-testid="next">n</Calendar.Next>
            <Calendar.Grid />
          </DatePicker.Calendar>
        </DatePicker.Popup>
      </DatePicker.Root>,
    );
    await open();
    await act(async () => screen.getByTestId("next").click());
    await flushTasks(3);
    await open();
    expect(isOpen()).toBe(false);
    await open();
    expect(screen.getByTestId("heading")).toHaveTextContent("February 2027");
  });

  it("the Trigger's name: a Field's label, the consumer's own", () => {
    render(
      <>
        <Field.Root name="due">
          <Field.Label>From</Field.Label>
          <DatePicker.Root locale="en-US">
            <DatePicker.Input />
            <DatePicker.Trigger aria-label="Datum wählen" id="own" />
          </DatePicker.Root>
        </Field.Root>
        <b id="other">Other</b>
        <DatePicker.Root locale="en-US">
          <DatePicker.Label>Due</DatePicker.Label>
          <DatePicker.Trigger data-testid="trigger" aria-labelledby="other" />
        </DatePicker.Root>
      </>,
    );
    expect(document.getElementById("own")).toHaveAccessibleName("Datum wählen From");
    expect(trigger()).toHaveAccessibleName("Other");
    expect(trigger()).not.toHaveAttribute("aria-label");
  });

  describe("keepMounted, opened while a typed day is being saved", () => {
    it.each([
      ["not opened before", false, "2/15/2027", "February 2027", "Monday, February 15, 2027"],
      ["opened before", true, "2/15/2027", "February 2027", "Monday, February 15, 2027"],
      [
        "opened before, the same month",
        true,
        "1/20/2027",
        "January 2027",
        "Wednesday, January 20, 2027",
      ],
    ])("%s: on the typed day", async (_how, before, text, heading, label) => {
      const save = deferred();
      const action = vi.fn<Fn>(() => save.promise);
      const onMonthChange = vi.fn();
      render(
        <Picker
          keepMounted
          action={action}
          calendar={{ onMonthChange: (m, d) => onMonthChange(m.toString(), d.reason) }}
        />,
      );
      if (before) {
        await open();
        expect(document.activeElement).toHaveAccessibleName("Sunday, January 10, 2027");
        await open();
      }
      typeText(text);
      await altDown();
      expect(screen.getByTestId("heading")).toHaveTextContent(heading);
      expect(chosen()).toBe(label);
      expect(document.activeElement).toHaveAccessibleName(label);
      const moves = heading.startsWith("Feb") ? [["2027-02", "platform"]] : [];
      expect(onMonthChange.mock.calls).toEqual(moves);
      // The user goes on; the end of the save moves nothing.
      await act(async () => screen.getByTestId("next").click());
      await flushTasks(3);
      const gone = screen.getByTestId("heading").textContent;
      await act(async () => save.resolve());
      await flushTasks(5);
      expect(screen.getByTestId("heading").textContent).toBe(gone);
      expect(asked(action)).toHaveLength(1);
    });

    it.each([true, false])("a controlled month is told (keepMounted: %s)", async (keepMounted) => {
      const save = deferred();
      function App() {
        const [month, setMonth] = useState("2027-01");
        return (
          <Picker
            keepMounted={keepMounted}
            action={() => save.promise}
            calendar={{ month, onMonthChange: (next) => setMonth(next.toString()) }}
          />
        );
      }
      render(<App />);
      typeText("2/15/2027");
      await altDown();
      expect(screen.getByTestId("heading")).toHaveTextContent("February 2027");
      expect(document.activeElement).toHaveAccessibleName("Monday, February 15, 2027");
      await act(async () => save.resolve());
    });
  });

  // One test for each sequence: a long one that timed out would go on under the tests after it.
  it.each(Array.from({ length: 12 }, (_, i) => i + 1))(
    "typed and picked days with saves that end in any way: each opening is on the day of the input (%i)",
    async (seed) => {
      silenceErrors();
      const full = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });
      let state = seed * 7919;
      const random = (n: number) => (state = (state * 48271) % 2147483647) % n;
      const saves: (() => void)[] = [];
      const trace: string[] = [];
      let seen = DAY;
      const action: Fn = (_next, details) => {
        const end = random(4);
        if (random(3) === 0) return end === 1 ? details.reject() : undefined;
        return new Promise<void>((resolve, reject) => {
          saves.push(() => {
            if (end === 1) details.reject();
            if (end === 2) details.keepDraft();
            if (end === 3) reject(new Error("offline"));
            else resolve();
          });
        });
      };
      const view = render(
        <ErrorWatch probe={errorProbe()}>
          <Picker keepMounted={seed % 2 === 0} action={action} />
        </ErrorWatch>,
      );
      for (let step = 0; step < 12; step++) {
        const kind = random(3);
        const date = `2027-0${1 + random(3)}-${10 + random(15)}`;
        if (kind === 0 && saves.length > 0) {
          trace.push("settle");
          await act(async () => saves.splice(random(saves.length), 1)[0]!());
          await flushTasks(3);
          continue;
        }
        if (kind === 1) {
          const [y, m, d] = date.split("-");
          trace.push(`type ${date}`);
          typeText(`${m}/${d}/${y}`);
        }
        trace.push("open");
        act(() => field().focus());
        await altDown();
        const shown = hidden().value;
        const where = `seed ${seed}: ${trace.join(", ")}`;
        expect(isOpen(), where).toBe(true);
        // A text that the action refused is not the value.
        if (!field().hasAttribute("data-unsaved")) {
          const name = full.format(Date.parse(shown));
          // Kept mounted, it may be on a month that the user went to; not for a day that is new.
          if (seed % 2 === 1 || shown !== seen) {
            expect(chosen(), where).toBe(name);
            expect(document.activeElement?.getAttribute("aria-label"), where).toBe(name);
          }
        }
        seen = shown;
        const close = random(3);
        if (close === 0) {
          const target = [...popup().querySelectorAll<HTMLElement>("td[aria-label]")][random(28)]!;
          trace.push(`pick ${target.getAttribute("aria-label")}`);
          await act(async () => target.click());
        } else {
          if (close === 1) await act(async () => screen.getByTestId("next").click());
          trace.push(close === 1 ? "next, close" : "close");
          await act(async () => popup().hidePopover());
        }
        await flushTasks(3);
      }
      // Each end can start the save that waited for it.
      while (saves.length > 0) {
        await act(async () => saves.shift()!());
        await flushTasks(3);
      }
      view.unmount();
    },
  );

  describe("what is announced", () => {
    const notify = vi.fn<(message: string) => void>();
    beforeEach(() => {
      notify.mockClear();
      (Element.prototype as unknown as { ariaNotify?: unknown }).ariaNotify = function (
        this: Element,
        message: string,
      ) {
        notify(`${message} | ${isOpen() ? "open" : "closed"}`);
      };
    });
    afterEach(() => {
      delete (Element.prototype as unknown as { ariaNotify?: unknown }).ariaNotify;
    });
    const said = () => notify.mock.calls.map(([message]) => message);

    it.each([
      ["the Trigger", open],
      ["the input", altDown],
    ])("a pick, once, after the close, with the focus back at %s", async (_where, opens) => {
      render(<Picker />);
      act(() => field().focus());
      await opens();
      await pick("2027-01-15");
      expect(said()).toEqual(["Friday, January 15, 2027 | closed"]);
      await opens();
      await pick("2027-01-15");
      expect(said()).toHaveLength(1);
    });

    it("`announce` composes it, and `null` is silence", async () => {
      const announce = vi.fn((date: Temporal.PlainDate) => (date.day === 15 ? "Got it" : null));
      render(<Picker announce={announce} closeOnPick={false} />);
      await open();
      await pick("2027-01-15");
      await pick("2027-01-16");
      expect(said()).toEqual(["Got it | open"]);
      expect(announce).toHaveBeenCalledTimes(2);
    });

    it("a day that `validate` refuses: the popup closes, and the error is said", async () => {
      render(
        <Field.Root name="due" validate={(value) => (value === "2027-01-15" ? "Not then" : null)}>
          <Picker />
          <Field.Error />
        </Field.Root>,
      );
      await open();
      await pick("2027-01-15");
      expect(said()).toEqual(["Not then | closed"]);
    });
  });

  describe("a pick", () => {
    it("is the Root's request; the popup closes at once, as a fact, and the save goes on", async () => {
      const save = deferred();
      const action = vi.fn<Fn>(() => save.promise);
      const onOpen = vi.fn<OpenFn>();
      render(<Picker name="due" action={action} openChangeAction={onOpen} />);
      await open();
      onOpen.mockClear();
      await pick("2027-01-15");
      expect(isOpen()).toBe(false);
      expect(field().value).toBe("01/15/2027");
      expect(hidden().value).toBe("2027-01-15");
      for (const element of [root(), field(), trigger()]) {
        expect(element).toHaveAttribute("data-pending", "");
      }
      const details = action.mock.calls[0]![1];
      expect([asked(action), details.reason, details.event!.type, `${details.previous}`]).toEqual([
        ["2027-01-15"],
        "activate",
        "click",
        DAY,
      ]);
      expect(onOpen.mock.calls.map(([n, d]) => [n, d.kind, d.reason, d.event?.type])).toEqual([
        [false, "fact", "activate", "click"],
      ]);
      await act(async () => save.resolve());
      await flushTasks(3);
      expect(trigger()).not.toHaveAttribute("data-pending");
      expect(field().value).toBe("01/15/2027");
    });

    it("the value is in the form in the event of the pick", async () => {
      render(<Picker name="due" />);
      await open();
      act(() => {
        fireEvent.click(day("2027-01-15"));
        expect(hidden().value).toBe("2027-01-15");
      });
      await flushTasks(3);
    });

    // No `input` event tells the Field of a pick.
    it.each([["due"], [undefined]])(
      "dismisses the Field's server error, and the value again does not (own name: %s)",
      async (name) => {
        const errors = { due: "Taken" };
        const ui = (shown: Record<string, string>) => (
          <Form.Root errors={shown}>
            <Field.Root name="due">
              <Picker {...(name && { name })} />
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form.Root>
        );
        render(ui(errors));
        await flushTasks(2);
        expect(screen.getByTestId("error")).toHaveTextContent("Taken");
        await open();
        await pick(DAY);
        expect(screen.getByTestId("error")).toHaveTextContent("Taken");
        await open();
        await pick("2027-01-15");
        expect(field().value).toBe("01/15/2027");
        expect(screen.queryByTestId("error")).toBeNull();
      },
    );

    it("keepMounted, opened again during its save: at once, with the new day; the old one if it fails (#372)", async () => {
      const errors = errorProbe();
      const save = deferred();
      render(
        <ErrorWatch probe={errors}>
          <Picker keepMounted action={() => save.promise} />
        </ErrorWatch>,
      );
      await open();
      await pick("2027-01-15");
      expect(isOpen()).toBe(false);
      await open();
      expect(isOpen()).toBe(true);
      expect(day("2027-01-15")).toBeVisible();
      expect(chosen()).toBe("Friday, January 15, 2027");
      await act(async () => save.reject(new Error("offline")));
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(chosen()).toBe("Sunday, January 10, 2027");
      expect(field().value).toBe("01/10/2027");
      expectReported(errors, new Error("offline"));
    });

    it("the day that is the value: the popup closes and nothing is requested", async () => {
      const action = vi.fn<Fn>();
      render(<Picker action={action} />);
      await open();
      await pick(DAY);
      expect(isOpen()).toBe(false);
      expect(action).not.toHaveBeenCalled();
    });

    it.each(["throws", "rejects", "reject()"])(
      "the save fails (%s): the saved day again, the popup stays closed",
      async (how) => {
        const errors = errorProbe();
        const action = vi.fn<Fn>(async (_next, details) => {
          if (how === "reject()") details.reject();
          else if (how === "rejects") await Promise.reject(new Error("offline"));
          else throw new Error("offline");
        });
        render(
          <ErrorWatch probe={errors}>
            <Picker action={action} />
          </ErrorWatch>,
        );
        await open();
        await pick("2027-01-15");
        expect(field().value).toBe("01/10/2027");
        expect(hidden().value).toBe(DAY);
        expect(field()).not.toHaveAttribute("data-unsaved");
        expect(isOpen()).toBe(false);
        if (how !== "reject()") expectReported(errors, new Error("offline"));
      },
    );

    it("details.keepDraft() keeps the picked day as an unsaved text, with its message", async () => {
      const action = vi.fn<Fn>((_next, details) => details.keepDraft("Taken"));
      render(
        <Field.Root name="due">
          <Picker action={action} />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );
      await open();
      await pick("2027-01-15");
      expect(field().value).toBe("01/15/2027");
      expect(field()).toHaveAttribute("data-unsaved", "");
      expect(screen.getByTestId("error")).toHaveTextContent("Taken");
    });

    it("a day that a Field's validate refuses is not requested, and shows its error", async () => {
      const action = vi.fn<Fn>();
      render(
        <Field.Root name="due" validate={(value) => (value === "2027-01-15" ? "Not then" : null)}>
          <Picker action={action} />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );
      await open();
      await pick("2027-01-15");
      expect(action).not.toHaveBeenCalled();
      expect(field().value).toBe("01/15/2027");
      expect(field()).toHaveAttribute("data-unsaved", "");
      expect(screen.getByTestId("error")).toHaveTextContent("Not then");
      await open();
      await pick("2027-01-16");
      expect(asked(action)).toEqual(["2027-01-16"]);
      expect(screen.queryByTestId("error")).toBeNull();
    });

    it("closeOnPick={false}: the popup stays and the calendar shows the day, pending", async () => {
      const save = deferred();
      render(<Picker closeOnPick={false} action={() => save.promise} />);
      await open();
      await pick("2027-01-15");
      expect(isOpen()).toBe(true);
      expect(day("2027-01-15")).toHaveAttribute("aria-selected", "true");
      expect(day("2027-01-15")).toHaveAttribute("data-pending", "");
      await act(async () => save.resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(day("2027-01-15")).not.toHaveAttribute("data-pending");
    });

    it("controlled: the parent owns the day and the open state; `open` that stays true shows the popup again", async () => {
      const onOpen = vi.fn<OpenFn>();
      function App() {
        const [value, setValue] = useState<string | null>(DAY);
        return (
          <Picker
            value={value}
            open
            openChangeAction={onOpen}
            action={async (next) => {
              await flushMicrotasks();
              startTransition(() => setValue(next));
            }}
          />
        );
      }
      render(<App />);
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      await pick("2027-01-15");
      await flushTasks(5);
      expect(onOpen.mock.calls.map(([n, d]) => [n, d.kind])).toEqual([[false, "fact"]]);
      expect(isOpen()).toBe(true);
      expect(field().value).toBe("01/15/2027");
      expect(chosen()).toBe("Friday, January 15, 2027");
    });

    it("the event log: one entry for the value, one for each change of `open`", async () => {
      const log: EventLogEntry[] = [];
      render(
        <EventLogProvider onEvent={(entry) => void log.push(entry)}>
          <Picker />
        </EventLogProvider>,
      );
      await open();
      await pick("2027-01-15");
      expect(log.map((e) => [e.component, e.state, e.kind, e.reason])).toEqual([
        ["DatePicker", "open", "request", "activate"],
        ["DatePicker", "value", "request", "activate"],
        ["DatePicker", "open", "fact", "activate"],
      ]);
    });
  });

  describe("a draft (design 2.2)", () => {
    it.each(["Alt+ArrowDown", "a Trigger that takes no focus"])(
      "%s commits it first, and the calendar opens on it while the save runs",
      async (how) => {
        const save = deferred();
        const action = vi.fn<Fn>(() => save.promise);
        render(<Picker action={action} />);
        typeText("2/15/27");
        // `click()` moves no focus.
        if (how === "Alt+ArrowDown") await altDown();
        else await open();
        expect(isOpen()).toBe(true);
        expect(asked(action)).toEqual(["2027-02-15"]);
        expect(action.mock.calls[0]![1].event!.type).toBe(
          how === "Alt+ArrowDown" ? "keydown" : "click",
        );
        expect(field().value).toBe("02/15/2027");
        expect(chosen()).toBe("Monday, February 15, 2027");
        act(() => field().blur());
        await act(async () => save.resolve());
        await flushTasks(3);
        expect(action).toHaveBeenCalledTimes(1);
      },
    );

    it("a press that blurred the input first requests once", async () => {
      const action = vi.fn<Fn>();
      render(<Picker action={action} />);
      typeText("1/15/2027");
      act(() => trigger().focus());
      await open();
      expect(asked(action)).toEqual(["2027-01-15"]);
      expect(isOpen()).toBe(true);
    });

    it("closing by the Trigger commits nothing by itself", async () => {
      const action = vi.fn<Fn>();
      render(<Picker action={action} />);
      await open();
      typeText("1/15/2027");
      await open();
      expect(isOpen()).toBe(false);
      expect(action).not.toHaveBeenCalled();
    });

    it.each([
      ["Alt+ArrowDown", altDown],
      ["the Trigger", open],
    ] as const)(
      "a draft that an action refused is not requested again by %s",
      async (_how, opens) => {
        const action = vi.fn<Fn>((_next, details) => details.keepDraft());
        render(<Picker action={action} />);
        typeText("1/15/2027");
        await opens();
        expect(isOpen()).toBe(true);
        await act(async () => popup().hidePopover());
        await flushTasks(3);
        await opens();
        expect(isOpen()).toBe(true);
        expect(action).toHaveBeenCalledTimes(1);
        expect(field().value).toBe("01/15/2027");
      },
    );

    function InField({ action }: { action: Fn }) {
      return (
        <Form.Root data-testid="form" autoReset={false}>
          <Field.Root name="due">
            <Picker action={action} max="2027-12-31" />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form.Root>
      );
    }
    it.each([
      ["31/2/2026", "2027-01-15", ["2027-01-15"]],
      ["31/2/2026", DAY, []],
      ["1/1/2030", "2027-01-15", ["2027-01-15"]],
      ["1/1/2030", DAY, []],
    ])(
      "%s, refused: the calendar opens on the saved day, and a pick of %s ends the text and its error",
      async (text, date, requests) => {
        const action = vi.fn<Fn>();
        render(<InField action={action} />);
        typeText(text);
        await altDown();
        expect(isOpen()).toBe(true);
        expect(chosen()).toBe("Sunday, January 10, 2027");
        expect(field().value).toContain(text.slice(-4));
        expect(screen.getByTestId("error")).toBeInTheDocument();
        await pick(date);
        expect(field().value).toBe(`01/${date.slice(8)}/2027`);
        expect(hidden().value).toBe(date);
        expect(hidden().validity.valid).toBe(true);
        expect(screen.queryByTestId("error")).toBeNull();
        expect(root()).not.toHaveAttribute("data-unsaved");
        expect(asked(action)).toEqual(requests);
      },
    );

    it("the pick over such a text fails: the saved day, not the text", async () => {
      const action = vi.fn<Fn>((_next, details) => details.reject());
      render(<InField action={action} />);
      typeText("31/2/2026");
      await altDown();
      await pick("2027-01-15");
      expect(field().value).toBe("01/10/2027");
      expect(screen.queryByTestId("error")).toBeNull();
    });
  });

  it("a page in another language, and no `locale`: one warning, for the picker", () => {
    const error = silenceErrors();
    document.documentElement.lang = "ja";
    onTestFinished(() => document.documentElement.removeAttribute("lang"));
    render(
      <DatePicker.Root defaultOpen today="2027-01-05">
        <DatePicker.Input aria-label="Due" />
        <DatePicker.Popup aria-label="Due">
          <DatePicker.Calendar>
            <Calendar.Grid aria-label="Days" />
          </DatePicker.Calendar>
        </DatePicker.Popup>
      </DatePicker.Root>,
    );
    expect(error.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining("DatePicker.Root: the page is"),
    ]);
  });

  it("a form reset while a save runs: the calendar goes to the month of the day, from the one the user looked at", async () => {
    const save = deferred();
    let calls = 0;
    render(
      <form data-testid="form">
        <Picker closeOnPick={false} action={() => (calls++ === 0 ? save.promise : undefined)} />
      </form>,
    );
    typeText("3/15/2027");
    await open();
    expect(screen.getByTestId("heading")).toHaveTextContent("March 2027");
    await act(async () => screen.getByTestId("next").click());
    await flushTasks(3);
    expect(screen.getByTestId("heading")).toHaveTextContent("April 2027");
    await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
    await act(async () => save.resolve());
    await flushTasks(5);
    expect(field().value).toBe("01/10/2027");
    expect(screen.getByTestId("heading")).toHaveTextContent("January 2027");
  });

  it("a form reset puts the day back, in the field and in the open calendar: one request", async () => {
    const log: EventLogEntry[] = [];
    render(
      <EventLogProvider onEvent={(entry) => void log.push(entry)}>
        <form data-testid="form">
          <Picker name="due" closeOnPick={false} />
        </form>
      </EventLogProvider>,
    );
    await open();
    await pick("2027-01-15");
    log.length = 0;
    await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
    await flushTasks(3);
    expect(log.map((e) => [e.component, e.state, e.reason])).toEqual([
      ["DatePicker", "value", "platform"],
    ]);
    expect(field().value).toBe("01/10/2027");
    expect(chosen()).toBe("Sunday, January 10, 2027");
    expect(new FormData(screen.getByTestId("form")).getAll("due")).toEqual([DAY]);
  });
});
