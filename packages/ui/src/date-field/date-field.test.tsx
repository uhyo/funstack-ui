// DateField tests (jsdom), after design/components/date-field.md. The rows of the value-action suite
// (sync and async commits, pending, rejection, overlap, suspending content, a controlled veto,
// details, dev warnings) and of the native platform suite (text typed before hydration, form reset)
// come from the shared suites with the driver __tests__/drivers/date-field.tsx; the reading of a text
// is internal/date/read-date.test.ts. Covered by date-field.browser.test.tsx instead: the browser's
// messages, a real submission, IME, the announcement in an engine, hydration in several locales.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, StrictMode, useState } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { dateFieldDriver, field, hidden } from "../__tests__/drivers/date-field.js";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  flushMicrotasks,
  hydrateFromServer,
  renderBoth,
  silenceErrors,
  silenceWarnings,
} from "../__tests__/helpers.js";
import type { ControlMode } from "../__tests__/helpers.js";
import { describeNativeGroupPlatform } from "../__tests__/native-group-platform-suite.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";
import { Field } from "../field/index.js";
import type { FieldValidity } from "../field/index.js";
import { Form } from "../form/index.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { Tabs } from "../tabs/index.js";
import { DateField } from "./index.js";
import type {
  DateFieldRootSingleProps,
  DateFieldState,
  DateFieldValueChangeDetails,
} from "./index.js";

type Details = DateFieldValueChangeDetails & Rejectable & DraftKeepable;
type Fn = (next: string | null, details: Details) => unknown;

const DAY = "2027-01-10";
const SHOWN = "01/10/2027";

const root = () => screen.getByTestId("root");
const posted = () => new FormData(screen.getByTestId<HTMLFormElement>("form")).getAll("due");

/** In the focused field: a text that arrives without the focus is committed at once. */
function typeText(text: string): void {
  act(() => {
    field().focus();
    fireEvent.input(field(), { target: { value: text } });
  });
}
function blur(): void {
  act(() => void fireEvent.blur(field()));
}
function enter(text: string): void {
  typeText(text);
  blur();
}
function key(k: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: k,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  act(() => void field().dispatchEvent(event));
  return event;
}

function expectUnsaved(text: string, postedDay: string): void {
  expect(field().value).toBe(text);
  expect(field()).toHaveAttribute("data-unsaved", "");
  expect(root()).toHaveAttribute("data-unsaved", "");
  expect(hidden().value).toBe(postedDay);
}
function expectSaved(text: string, postedDay: string): void {
  expect(field().value).toBe(text);
  expect(field()).not.toHaveAttribute("data-unsaved");
  expect(root()).not.toHaveAttribute("data-unsaved");
  expect(hidden().value).toBe(postedDay);
}

type HarnessProps = Omit<
  DateFieldRootSingleProps,
  "value" | "defaultValue" | "valueChangeAction"
> & {
  mode?: ControlMode;
  initial?: string | null;
  action?: Fn;
};

/**
 * Uncontrolled, or a parent that adopts the day when the action has succeeded (`false`: it has not);
 * inside a form.
 */
function Harness({
  mode = "uncontrolled",
  initial = DAY,
  action,
  children,
  ...props
}: HarnessProps) {
  const [value, setValue] = useState<Temporal.PlainDate | string | null>(initial);
  return (
    <form data-testid="form">
      <DateField.Root
        data-testid="root"
        name="due"
        locale="en-US"
        today="2027-01-05"
        {...(mode === "controlled" ? { value } : { defaultValue: initial })}
        valueChangeAction={async (next, details) => {
          if ((await action?.(next?.toString() ?? null, details)) === false) return;
          startTransition(() => setValue(next));
        }}
        {...props}
      >
        {children ?? (
          <>
            <DateField.Label>Due</DateField.Label>
            <DateField.Input />
            <DateField.Format data-testid="format" />
            <DateField.Value data-testid="words" />
          </>
        )}
      </DateField.Root>
    </form>
  );
}

describe.runIf(hasTemporal)("DateField", () => {
  describeValueAction(dateFieldDriver);
  describeNativeGroupPlatform(dateFieldDriver);

  describe("markup and ARIA", () => {
    it("a named text input, described by the Format, and a hidden date input", () => {
      render(<Harness required min="2026-01-01" max="2027-12-31" />);
      const input = screen.getByRole("textbox", { name: "Due" }) as HTMLInputElement;
      expect(input.type).toBe("text");
      // The `required` of the hidden input is not in the accessibility tree.
      expect(input).toBeRequired();
      expect(input).toHaveAttribute("aria-required", "true");
      expect(input.value).toBe(SHOWN);
      expect(input).not.toHaveAttribute("name");
      expect(input).not.toHaveAttribute("placeholder");
      expect(input).not.toHaveAttribute("inputmode");
      expect(input).toHaveAttribute("autocomplete", "off");
      expect(input).toHaveAttribute("autocorrect", "off");
      expect(input).toHaveAttribute("spellcheck", "false");
      expect(input).toHaveAccessibleDescription("month/day/year");
      const native = input.nextElementSibling as HTMLInputElement;
      expect(native).toBe(hidden());
      expect(native).toHaveAttribute("aria-hidden", "true");
      expect(native.tabIndex).toBe(-1);
      expect([native.name, native.value, native.min, native.max, native.required]).toEqual([
        "due",
        DAY,
        "2026-01-01",
        "2027-12-31",
        true,
      ]);
      expect(screen.getByTestId("words")).toHaveTextContent("Sunday, January 10, 2027");
    });

    it("the description's id is there only while the Format is, with the consumer's own", () => {
      const ui = (format: boolean) => (
        <DateField.Root locale="de-DE">
          <p id="own">Own</p>
          <DateField.Input aria-label="Due" aria-describedby="own" />
          {format && <DateField.Format />}
        </DateField.Root>
      );
      const { rerender } = render(ui(true));
      expect(field()).toHaveAccessibleDescription("Own Tag.Monat.Jahr");
      rerender(ui(false));
      expect(field()).toHaveAttribute("aria-describedby", "own");
    });

    it("Format with an example, and with children", () => {
      render(
        <DateField.Root locale="de-DE">
          <DateField.Input aria-label="Due" />
          <DateField.Format example="2026-12-31">{({ text }) => `z. B. ${text}`}</DateField.Format>
        </DateField.Root>,
      );
      expect(field()).toHaveAccessibleDescription("z. B. 31.12.2026");
    });

    it("Value: its own format, children with the day, nothing without one", async () => {
      const children = vi.fn(
        ({ date, text }: { date: Temporal.PlainDate; text: string }) => `${date.day}: ${text}`,
      );
      render(
        <Harness>
          <DateField.Input aria-label="Due" />
          <DateField.Value data-testid="words" format={{ month: "long" }}>
            {children}
          </DateField.Value>
        </Harness>,
      );
      expect(screen.getByTestId("words")).toHaveTextContent("10: January");
      typeText("");
      children.mockClear();
      blur();
      await flushMicrotasks();
      expect(screen.getByTestId("words")).toBeEmptyDOMElement();
      expect(children).not.toHaveBeenCalled();
    });

    it("the state of the function props", async () => {
      const states: DateFieldState[] = [];
      const save = deferred();
      render(
        <Harness
          action={() => save.promise}
          className={(state) => {
            states.push(state);
            return undefined;
          }}
        />,
      );
      const last = () => states.at(-1)!;
      expect({ ...last(), value: last().value?.toString() }).toEqual({
        value: DAY,
        text: SHOWN,
        unsaved: false,
        pending: false,
        disabled: false,
        readOnly: false,
        required: false,
        invalid: false,
      });
      typeText("1/15");
      expect(last()).toMatchObject({ text: "1/15", unsaved: false });
      expect(last().value?.toString()).toBe(DAY);
      enter("1/15/2027");
      expect(last()).toMatchObject({ text: "01/15/2027", pending: true });
      expect(last().value?.toString()).toBe("2027-01-15");
      await act(async () => save.resolve());
      expect(last().pending).toBe(false);
    });

    it("a part outside a Root throws", () => {
      silenceErrors();
      expect(() => render(<DateField.Input />)).toThrow(/inside a DateField\.Root/);
    });
  });

  describe("values in and out", () => {
    it("takes a PlainDate or a string, gives PlainDates; an equal new object is the same value", async () => {
      const action = vi.fn();
      const ui = (
        <DateField.Root
          locale="en-US"
          value={Temporal.PlainDate.from(DAY)}
          valueChangeAction={action}
        >
          <DateField.Input aria-label="Due" />
        </DateField.Root>
      );
      const { rerender } = render(ui);
      rerender(ui);
      expect(field().value).toBe(SHOWN);
      enter("1/15/2027");
      await flushMicrotasks();
      const [next, details] = action.mock.calls[0]!;
      expect(next).toBeInstanceOf(Temporal.PlainDate);
      expect(next.toString()).toBe("2027-01-15");
      expect(details.previous.toString()).toBe(DAY);
    });

    it.each(["value", "defaultValue", "min", "max", "today"])(
      "%s that is not a date throws and names the prop",
      (prop) => {
        silenceErrors();
        expect(() => render(<DateField.Root {...{ [prop]: "5/9/2026" }} />)).toThrow(
          `DateField.Root ${prop}: "5/9/2026" is not a date`,
        );
      },
    );
  });

  renderBoth("commit", (mode) => {
    it("nothing is read or requested while typing; the blur requests and re-formats", async () => {
      const action = vi.fn<Fn>();
      render(<Harness mode={mode} action={action} />);
      for (const text of ["1", "1/1", "1/15", "1/15/27"]) typeText(text);
      expect(action).not.toHaveBeenCalled();
      expectSaved("1/15/27", "");
      blur();
      await flushMicrotasks();
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe("2027-01-15");
      expect(action.mock.calls[0]![1]).toMatchObject({ reason: "activate" });
      expect(action.mock.calls[0]![1].event?.type).toBe("focusout");
      expectSaved("01/15/2027", "2027-01-15");
      expect(screen.getByTestId("words")).toHaveTextContent("Friday, January 15, 2027");
    });

    it("Enter requests with the keydown, which is not prevented; the blur after it does nothing", async () => {
      const action = vi.fn<Fn>();
      render(<Harness mode={mode} action={action} />);
      typeText("Jan 15 2027");
      const event = key("Enter");
      expect(event.defaultPrevented).toBe(false);
      // Written in the event: the implicit submission that follows posts it.
      expect(posted()).toEqual(["2027-01-15"]);
      blur();
      await flushMicrotasks();
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![1].event).toBe(event);
    });

    it.each([{ isComposing: true }, { keyCode: 229 }])(
      "an Enter of the IME (%o) does nothing",
      (init) => {
        const action = vi.fn<Fn>();
        render(<Harness mode={mode} action={action} />);
        typeText("１/15/2027");
        key("Enter", init);
        expect(action).not.toHaveBeenCalled();
        expect(field().value).toBe("１/15/2027");
      },
    );

    it("an equal date requests nothing and is re-formatted", async () => {
      const action = vi.fn<Fn>();
      render(<Harness mode={mode} action={action} />);
      enter("10 January 2027");
      await flushMicrotasks();
      expect(action).not.toHaveBeenCalled();
      expectSaved(SHOWN, DAY);
    });

    it("an emptied field requests null", async () => {
      const action = vi.fn<Fn>();
      render(<Harness mode={mode} action={action} />);
      enter(" ");
      await flushMicrotasks();
      expect(action.mock.calls.map(([next]) => next)).toEqual([null]);
      expectSaved("", "");
      expect(posted()).toEqual([""]);
    });

    it("a text that is not a date: nothing requested, the text stays, no day is posted", async () => {
      const action = vi.fn<Fn>();
      silenceWarnings();
      render(<Harness mode={mode} action={action} />);
      enter("31/02/2027");
      await flushMicrotasks();
      expect(action).not.toHaveBeenCalled();
      expectUnsaved("31/02/2027", "");
      expect(posted()).toEqual([""]);
      expect(hidden().validity.customError).toBe(true);
      expect(field().validity.customError).toBe(true);
      // jsdom's message for a pattern, then the format.
      expect(field().validationMessage).toBe("Constraints not satisfied: month/day/year");
      expect(screen.getByTestId<HTMLFormElement>("form").checkValidity()).toBe(false);
      // Another attempt, still not a date.
      key("Enter");
      expectUnsaved("31/02/2027", "");
      // Corrected.
      enter("2/3/2027");
      await flushMicrotasks();
      expect(action.mock.calls.map(([next]) => next)).toEqual(["2027-02-03"]);
      expectSaved("02/03/2027", "2027-02-03");
      expect(screen.getByTestId<HTMLFormElement>("form").checkValidity()).toBe(true);
    });

    it("Escape brings the saved date back from a text that is not a date, and is consumed", () => {
      silenceWarnings();
      render(<Harness mode={mode} />);
      enter("tomorrow");
      expect(key("Escape").defaultPrevented).toBe(true);
      expectSaved(SHOWN, DAY);
      expect(field().validity.valid).toBe(true);
      expect(key("Escape").defaultPrevented).toBe(false);
    });

    it("`min` does not move a two-digit year into the next century", async () => {
      silenceWarnings();
      const action = vi.fn<Fn>();
      render(<Harness mode={mode} action={action} min="2027-01-01" />);
      enter("12/15/26");
      await flushMicrotasks();
      expect(action).not.toHaveBeenCalled();
      expectUnsaved("12/15/26", "2026-12-15");
      expect(hidden().validity.rangeUnderflow).toBe(true);
    });

    it("a two-digit year after `max` in the year of `max`: the error, and no date in 1927 (#384)", async () => {
      silenceWarnings();
      const action = vi.fn<Fn>();
      render(<Harness mode={mode} action={action} max="2027-01-02" />);
      for (const [text, date] of [
        ["1/3/27", "2027-01-03"],
        ["12/31/27", "2027-12-31"],
      ] as const) {
        enter(text);
        await flushMicrotasks();
        expectUnsaved(text, date);
        expect(hidden().validity.rangeOverflow).toBe(true);
      }
      expect(action).not.toHaveBeenCalled();
      enter("1/3/1927");
      await flushMicrotasks();
      expect(action.mock.calls.map(([next]) => next)).toEqual(["1927-01-03"]);
      expectSaved("01/03/1927", "1927-01-03");
    });

    it("a date outside min and max: nothing requested, its text stays, the native constraint", async () => {
      const action = vi.fn<Fn>();
      silenceWarnings();
      const { rerender } = render(<Harness mode={mode} action={action} max="2027-01-31" />);
      enter("2/3/2027");
      await flushMicrotasks();
      expect(action).not.toHaveBeenCalled();
      expectUnsaved("2/3/2027", "2027-02-03");
      expect(hidden().validity.rangeOverflow).toBe(true);
      expect(hidden().validity.customError).toBe(false);
      expect(field().validity.valid).toBe(false);
      // The limit moves: the day is committed without another edit (conventions 3.3.1 rule 6).
      rerender(<Harness mode={mode} action={action} max="2027-02-28" />);
      await flushMicrotasks(3);
      expect(action.mock.calls.map(([next]) => next)).toEqual(["2027-02-03"]);
      expectSaved("02/03/2027", "2027-02-03");
    });

    it("an invalid day is never read again in another locale", async () => {
      const action = vi.fn<Fn>();
      silenceWarnings();
      const ui = (locale: string, max: string) => (
        <Harness mode={mode} action={action} locale={locale} max={max} />
      );
      const { rerender } = render(ui("en-US", "2027-01-31"));
      enter("2/3/2027");
      rerender(ui("en-GB", "2027-12-31"));
      await flushMicrotasks(3);
      expect(action.mock.calls.map(([next]) => next)).toEqual(["2027-02-03"]);
    });

    it("required: an emptied field stays empty and unsaved", async () => {
      const action = vi.fn<Fn>();
      silenceWarnings();
      render(<Harness mode={mode} action={action} required />);
      enter("");
      await flushMicrotasks();
      expect(action).not.toHaveBeenCalled();
      expectUnsaved("", "");
      expect(hidden().validity.valueMissing).toBe(true);
    });

    it("reject(): the saved date comes back", async () => {
      render(<Harness mode={mode} action={(_next, details) => (details.reject(), false)} />);
      enter("1/15/2027");
      await flushMicrotasks(3);
      expectSaved(SHOWN, DAY);
    });

    it.each(["keepDraft", "throw"])(
      "%s: the day stays, unsaved; Enter tries again",
      async (how) => {
        const probe = errorProbe();
        const offline = new Error("offline");
        const action = vi.fn<Fn>(async (_next, details) => {
          if (how === "throw") throw offline;
          details.keepDraft();
          return false;
        });
        render(
          <ErrorWatch probe={probe}>
            <Harness mode={mode} action={action} />
          </ErrorWatch>,
        );
        enter("1/15/27");
        await flushMicrotasks(3);
        expectUnsaved("01/15/2027", "2027-01-15");
        if (how === "throw") expectReported(probe, offline);
        // A blur leaves it.
        blur();
        await flushMicrotasks(3);
        expect(action).toHaveBeenCalledTimes(1);
        key("Enter");
        await flushMicrotasks(3);
        expect(action.mock.calls.map(([next]) => next)).toEqual(["2027-01-15", "2027-01-15"]);
        expectUnsaved("01/15/2027", "2027-01-15");
        // An edit makes it an ordinary draft, which the form holds.
        typeText("01/16/2027");
        expectUnsaved("01/16/2027", "2027-01-16");
        key("Escape");
        expectSaved(SHOWN, DAY);
      },
    );

    it("a failed save does not replace what the user types meanwhile", async () => {
      const save = deferred();
      render(
        <Harness
          mode={mode}
          action={async (_next, details) => {
            await save.promise;
            details.keepDraft();
            return false;
          }}
        />,
      );
      enter("1/15/2027");
      typeText("1/16/2027");
      await act(async () => save.resolve());
      await flushMicrotasks(3);
      expectSaved("1/16/2027", "2027-01-16");
    });

    it("a form reset drops a text that is not a date", async () => {
      silenceWarnings();
      render(<Harness mode={mode} />);
      enter("tomorrow");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
      await flushMicrotasks();
      expectSaved(SHOWN, DAY);
      expect(field().validity.valid).toBe(true);
    });

    it.each(["disabled", "readOnly"] as const)("%s turning on drops the draft", async (prop) => {
      silenceWarnings();
      const { rerender } = render(<Harness mode={mode} />);
      enter("tomorrow");
      rerender(<Harness mode={mode} {...{ [prop]: true }} />);
      await flushMicrotasks();
      expectSaved(SHOWN, DAY);
      expect(hidden().validity.customError).toBe(false);
    });
  });

  it("a day the hidden input cannot hold is not a date", () => {
    silenceWarnings();
    const action = vi.fn<Fn>();
    render(<Harness action={action} />);
    enter("1/15/0000");
    expect(action).not.toHaveBeenCalled();
    expectUnsaved("1/15/0000", "");
  });

  it("a year beyond 9999 can be a value, and is posted as the input writes it; not typed", async () => {
    silenceWarnings();
    render(<Harness initial="+012027-01-15" />);
    expect(posted()).toEqual(["12027-01-15"]);
    enter(`${field().value} `);
    expectUnsaved("01/15/12027 ", "");
  });

  // field-form.md 7.6.
  describe("the form posts what the field shows, or is refused", () => {
    const form = () => screen.getByTestId<HTMLFormElement>("form");
    /** What a submission posts now, or `refused`. */
    async function submitted(): Promise<string> {
      let sent = "refused";
      const onSubmit = (event: SubmitEvent) => {
        event.preventDefault();
        sent = String(new FormData(form()).get("due"));
      };
      form().addEventListener("submit", onSubmit);
      await act(async () => form().requestSubmit());
      form().removeEventListener("submit", onSubmit);
      await flushMicrotasks(3);
      return sent;
    }

    renderBoth("requestSubmit() with the focus in the field", (mode) => {
      it.each([
        ["5/9/2026", "2026-05-09"],
        ["5/9/20", "refused"],
        ["050926", "refused"],
        ["31/02/2026", "refused"],
        ["garbage", "refused"],
        ["5/9/202", "refused"],
        ["20260509", "2026-05-09"],
        ["", ""],
      ])("%s: %s", async (text, result) => {
        silenceWarnings();
        const action = vi.fn<Fn>();
        render(<Harness mode={mode} action={action} />);
        typeText(text);
        expect(await submitted()).toBe(result);
        // A submission is a commit; one that is refused requests nothing.
        expect(action.mock.calls.map(([next]) => next ?? "")).toEqual(
          result === "refused" ? [] : [result],
        );
        if (result === "refused") expect(field().value).toBe(text);
        else expect(field()).not.toHaveAttribute("data-unsaved");
      });
    });

    it("required, min and max speak for the text on screen", async () => {
      render(<Harness required min="2027-01-01" max="2027-12-31" />);
      typeText("");
      expect(await submitted()).toBe("refused");
      typeText("1/1/2026");
      expect(hidden().validity.rangeUnderflow).toBe(true);
      expect(await submitted()).toBe("refused");
      typeText("1/1/2027");
      expect(await submitted()).toBe("2027-01-01");
    });

    it("a refused text blocks also after another key", async () => {
      silenceWarnings();
      render(<Harness />);
      enter("garbage");
      typeText("garbage!");
      expect(await submitted()).toBe("refused");
    });

    it("the browser's own Escape, a blur and a reset leave nothing behind", async () => {
      render(<Harness />);
      typeText("5/9/20");
      key("Escape");
      expect(await submitted()).toBe(DAY);
      typeText("5/9/20");
      await act(async () => form().reset());
      await flushMicrotasks();
      expect(await submitted()).toBe(DAY);
    });

    it("a listener of the form that submits at every input finds the day of that input", () => {
      const sent: string[] = [];
      render(<Harness />);
      form().addEventListener("input", () => {
        sent.push(form().checkValidity() ? String(new FormData(form()).get("due")) : "refused");
      });
      for (const text of ["5/9/2", "5/9/20", "5/9/2026", "5/9/20266", "5/9/2026"]) typeText(text);
      expect(sent).toEqual(["refused", "refused", "2026-05-09", "refused", "2026-05-09"]);
    });

    it("noValidate: the submission completes a two-digit year, as Enter does", async () => {
      render(<Harness />);
      form().noValidate = true;
      typeText("5/9/26");
      expect(await submitted()).toBe("2026-05-09");
    });

    it("a text that arrives without the focus is committed at once, and not announced", async () => {
      const action = vi.fn<Fn>();
      const announce = vi.fn(() => "said");
      render(<Harness action={action} announce={announce} />);
      act(() => void fireEvent.input(field(), { target: { value: "5/9/26" } }));
      await flushMicrotasks();
      expect(action.mock.calls.map(([next]) => next)).toEqual(["2026-05-09"]);
      expectSaved("05/09/2026", "2026-05-09");
      expect(announce).not.toHaveBeenCalled();
    });

    renderBoth("a submission leaves the text under the caret as it was typed", (mode) => {
      it("the next keys go on from it; the blur re-formats it and requests nothing more", async () => {
        const action = vi.fn<Fn>();
        render(<Harness mode={mode} action={action} locale="ja-JP" />);
        const sent: string[] = [];
        for (const text of ["2026/9/", "2026/9/1", "2026/9/15"]) {
          typeText(text);
          sent.push(await submitted(), await submitted());
          expect(field().value).toBe(text);
        }
        expect(sent.slice(2)).toEqual(["2026-09-01", "2026-09-01", "2026-09-15", "2026-09-15"]);
        expect(field()).not.toHaveAttribute("data-unsaved");
        blur();
        await flushMicrotasks();
        expectSaved("2026/09/15", "2026-09-15");
        expect(action.mock.calls.map(([next]) => next)).toEqual(["2026-09-01", "2026-09-15"]);
      });

      it("the user's own Enter re-formats it", async () => {
        const action = vi.fn<Fn>();
        render(<Harness mode={mode} action={action} />);
        typeText("5/9/2026");
        await submitted();
        key("Enter");
        await flushMicrotasks();
        expectSaved("05/09/2026", "2026-05-09");
        expect(action).toHaveBeenCalledTimes(1);
      });
    });

    it("a parent that does not adopt the day of a submission is not asked again by the blur", async () => {
      const action = vi.fn<Fn>(() => false);
      render(<Harness mode="controlled" action={action} />);
      typeText("5/9/2026");
      await submitted();
      expect(field().value).toBe("5/9/2026");
      blur();
      await flushMicrotasks();
      expectSaved("01/10/2027", DAY);
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("a parent that corrects the day of a submission: the blur shows it, and asks no more", async () => {
      const action = vi.fn<Fn>();
      function Corrected() {
        const [value, setValue] = useState(DAY);
        return (
          <Harness
            {...({ value } as object)}
            mode="controlled"
            action={(next, details) => {
              action(next, details);
              startTransition(() => setValue("2026-05-07"));
            }}
          />
        );
      }
      render(<Corrected />);
      typeText("5/9/2026");
      expect(await submitted()).toBe("2026-05-09");
      expect(field().value).toBe("5/9/2026");
      expect(screen.getByTestId("words")).toHaveTextContent("Saturday, May 9, 2026");
      blur();
      await flushMicrotasks();
      expectSaved("05/07/2026", "2026-05-07");
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("after a submission Escape has nothing to revert, and is not consumed", async () => {
      render(<Harness />);
      typeText("5/9/2026");
      await submitted();
      expect(key("Escape").defaultPrevented).toBe(false);
      expect(field().value).toBe("5/9/2026");
      typeText("5/9/2027");
      expect(key("Escape").defaultPrevented).toBe(true);
      expectSaved("05/09/2026", "2026-05-09");
    });

    it("the day of a submission fails: the text stays, unsaved; a blur does not try again", async () => {
      const action = vi.fn<Fn>((_next, details) => (details.keepDraft(), false));
      render(<Harness action={action} />);
      typeText("5/9/2026");
      await submitted();
      expectUnsaved("5/9/2026", "2026-05-09");
      blur();
      await flushMicrotasks();
      expectUnsaved("5/9/2026", "2026-05-09");
      expect(action).toHaveBeenCalledTimes(1);
      key("Enter");
      await flushMicrotasks();
      expect(action).toHaveBeenCalledTimes(2);
    });

    it("a blur between the refusal and the commit of its rollback leaves the draft", async () => {
      let settle!: () => void;
      const action = vi.fn<Fn>(async (_next, details) => {
        await new Promise<void>((resolve) => (settle = resolve));
        details.keepDraft();
        return false;
      });
      render(<Harness action={action} />);
      typeText("5/9/2026");
      key("Enter");
      await act(async () => {
        settle();
        await flushMicrotasks(5);
        fireEvent.blur(field());
      });
      await flushMicrotasks();
      expectUnsaved("05/09/2026", "2026-05-09");
    });

    renderBoth("details.reject() of a submission's day", (mode) => {
      it.each([false, true])(
        "goes back to the saved text, which is posted next (slow: %s)",
        async (slow) => {
          const action = vi.fn<Fn>((_next, details) => {
            if (!slow) return (details.reject(), false);
            return Promise.resolve().then(() => (details.reject(), false));
          });
          render(<Harness mode={mode} action={action} />);
          typeText("5/9/2026");
          expect(await submitted()).toBe("2026-05-09");
          await flushMicrotasks(3);
          expectSaved("01/10/2027", DAY);
          expect(await submitted()).toBe(DAY);
          expect(action).toHaveBeenCalledTimes(1);
        },
      );
    });

    it("a submission's day that fails after another key leaves the new text alone", async () => {
      let settle!: () => void;
      const action = vi.fn<Fn>(async (_next, details) => {
        await new Promise<void>((resolve) => (settle = resolve));
        details.reject();
        return false;
      });
      render(<Harness action={action} />);
      typeText("5/9/2026");
      await submitted();
      typeText("5/9/2026 ");
      await act(async () => settle());
      await flushMicrotasks(3);
      expect(field().value).toBe("5/9/2026 ");
    });

    it("a draft that an action refused is not requested again by a submission", async () => {
      const action = vi.fn<Fn>((_next, details) => (details.keepDraft(), false));
      render(<Harness action={action} />);
      enter("5/9/2026");
      await flushMicrotasks(3);
      expect(await submitted()).toBe("2026-05-09");
      expect(action).toHaveBeenCalledTimes(1);
    });
  });

  it("the Value is the day of the text on screen, what the form would post", async () => {
    silenceWarnings();
    const action = vi.fn<Fn>((_next, details) => (details.keepDraft(), false));
    render(<Harness action={action} max="2027-12-31" />);
    const words = () => screen.getByTestId("words").textContent;
    const seen: string[] = [];
    for (const text of ["5/9/", "5/9/20", "5/9/2026", "5/9/20266", "1/1/2030", ""]) {
      typeText(text);
      seen.push(words());
    }
    expect(seen).toEqual(["", "", "Saturday, May 9, 2026", "", "Tuesday, January 1, 2030", ""]);
    // Outside the limits, next to its error.
    enter("1/1/2030");
    expect(words()).toBe("Tuesday, January 1, 2030");
    enter("garbage");
    expect(words()).toBe("");
    enter("5/9/2026");
    await flushMicrotasks(3);
    expectUnsaved("05/09/2026", "2026-05-09");
    expect(words()).toBe("Saturday, May 9, 2026");
    typeText("x");
    key("Escape");
    expect(words()).toBe("Sunday, January 10, 2027");
  });

  it("the format of the field, and its own text read back", async () => {
    const action = vi.fn<Fn>();
    render(<Harness format={{ dateStyle: "long" }} action={action} />);
    expect(field().value).toBe("January 10, 2027");
    enter("1/15/2027");
    await flushMicrotasks();
    expect(field().value).toBe("January 15, 2027");
    enter("January 16, 2027");
    await flushMicrotasks();
    expect(action.mock.calls.map(([next]) => next)).toEqual(["2027-01-15", "2027-01-16"]);
  });

  it("disabled and readOnly: no day is requested; only readOnly posts", () => {
    const { rerender } = render(<Harness readOnly />);
    expect(field().readOnly).toBe(true);
    expect(field()).toHaveAttribute("data-readonly", "");
    expect(posted()).toEqual([DAY]);
    rerender(<Harness disabled />);
    expect(field().disabled).toBe(true);
    expect(root()).toHaveAttribute("data-disabled", "");
    expect(posted()).toEqual([]);
  });

  describe("inside a Field", () => {
    const error = () => screen.queryByTestId("error");
    function InField({
      validate,
      action,
      errors,
      onSubmit,
      ...props
    }: Omit<DateFieldRootSingleProps, "valueChangeAction"> & {
      validate?: (value: string) => string | null;
      action?: DateFieldRootSingleProps["valueChangeAction"];
      errors?: Record<string, string>;
      onSubmit?: (data: FormData) => void;
    }) {
      return (
        <Form.Root data-testid="form" errors={errors} action={(data) => onSubmit?.(data)}>
          <Field.Root name="due" required={props.required} validate={validate}>
            <Field.Label>Due</Field.Label>
            <DateField.Root
              data-testid="root"
              locale="en-GB"
              today="2027-01-05"
              defaultValue={DAY}
              valueChangeAction={action}
              {...props}
            >
              <DateField.Input />
              <DateField.Format />
            </DateField.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
          <Field.Root name="other">
            <Field.Label>Other</Field.Label>
            <Field.Control type="number" data-testid="other" />
          </Field.Root>
          <button>Send</button>
        </Form.Root>
      );
    }
    const submit = async () => {
      await act(async () => screen.getByText("Send").click());
      await flushMicrotasks(3);
    };

    it("name, label, description and the hidden input come from the Field", () => {
      render(<InField required />);
      expect(screen.getByRole("textbox", { name: "Due" })).toHaveAccessibleDescription(
        "day/month/year",
      );
      expect(hidden().name).toBe("due");
      expect(hidden().required).toBe(true);
    });

    it("a text that is not a date is the field's error and blocks the form, whatever is edited", async () => {
      const onSubmit = vi.fn();
      const validate = vi.fn((_value: string) => null);
      render(<InField onSubmit={onSubmit} validate={validate} />);
      enter("31/02/2027");
      expect(error()).toHaveTextContent("day/month/year");
      expect(field()).toHaveAttribute("aria-invalid", "true");
      expect(field()).toHaveAccessibleDescription(
        "day/month/year Constraints not satisfied: day/month/year",
      );
      expect(root()).toHaveAttribute("data-invalid", "");
      expect(root()).toHaveAttribute("data-unsaved", "");
      // `validate` judges a day; there is none.
      expect(validate).not.toHaveBeenCalledWith("", expect.anything());
      // The Field rewrites the slot at every edit in the form, and at a blur.
      act(() => void fireEvent.input(screen.getByTestId("other"), { target: { value: "1" } }));
      blur();
      await flushMicrotasks();
      expect(hidden().validity.customError).toBe(true);
      await submit();
      expect(onSubmit).not.toHaveBeenCalled();
      expect(field()).toHaveFocus();
      expect(field().value).toBe("31/02/2027");
      // Corrected: the error goes and the form posts the day.
      enter("28/02/2027");
      await flushMicrotasks();
      expect(error()).toBeNull();
      await submit();
      expect(onSubmit.mock.calls[0]![0].get("due")).toBe("2027-02-28");
    });

    it("a two-digit year blocks without an error, until a submission is refused for it", async () => {
      const onSubmit = vi.fn();
      render(<InField onSubmit={onSubmit} />);
      enter("31/02/2027");
      expect(error()).not.toBeNull();
      // Not a date, as for any field: the error stays while it is typed.
      typeText("1/2");
      await flushMicrotasks();
      expect(error()).not.toBeNull();
      // The commit will read it. An error that goes at the blur would move the button that is pressed.
      typeText("1/2/27");
      await flushMicrotasks();
      expect(error()).toBeNull();
      expect(field()).toHaveAttribute("aria-invalid", "false");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
      await flushMicrotasks(3);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(error()).toHaveTextContent("day/month/year");
      typeText("1/2/28");
      await flushMicrotasks();
      expect(error()).toBeNull();
      blur();
      await submit();
      expect(onSubmit.mock.calls[0]![0].get("due")).toBe("2028-02-01");
    });

    it.each(["abc", "01/01/2030", "13/01/2027"])(
      "the error of a refused %s goes with the text at Escape",
      async (text) => {
        render(
          <InField
            max="2028-01-01"
            validate={(value) => (value === "2027-01-13" ? "Not the 13th" : null)}
          />,
        );
        await flushMicrotasks();
        typeText(text);
        await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
        await flushMicrotasks(3);
        expect(error()).not.toBeNull();
        key("Escape");
        await flushMicrotasks();
        expect(field().value).toBe("10/01/2027");
        expect(error()).toBeNull();
        expect(field()).toHaveAttribute("aria-invalid", "false");
      },
    );

    it("is `badInput` for Field.Error's function, not `customError` or `valueMissing`", async () => {
      const flags = vi.fn((_validity: FieldValidity) => null);
      render(
        <Field.Root
          name="due"
          required
          validate={(value) => (value === "2027-01-15" ? "Full" : null)}
        >
          <Field.Label>Due</Field.Label>
          <DateField.Root locale="en-GB">
            <DateField.Input />
          </DateField.Root>
          <Field.Error>{({ validity }) => flags(validity)}</Field.Error>
        </Field.Root>,
      );
      const set = () =>
        Object.entries(flags.mock.lastCall![0]).flatMap(([name, on]) => (on ? [name] : []));
      enter("31/02/2027");
      await flushMicrotasks();
      expect(set()).toEqual(["badInput"]);
      enter("15/1/2027");
      await flushMicrotasks();
      expect(set()).toEqual(["customError"]);
      enter("");
      await flushMicrotasks();
      expect(set()).toEqual(["valueMissing"]);
    });

    it("the message follows the locale", async () => {
      const { rerender } = render(<InField />);
      enter("31/02/2027");
      rerender(<InField locale="de-DE" />);
      await flushMicrotasks();
      expect(error()).toHaveTextContent("Tag.Monat.Jahr");
    });

    it("validate sees the ISO date of the typed day; an invalid one is not requested", async () => {
      const action = vi.fn();
      const validate = vi.fn((value: string) => (value === "2027-01-15" ? "Full" : null));
      render(<InField validate={validate} action={action} />);
      enter("15/1/2027");
      await flushMicrotasks();
      expect(validate).toHaveBeenLastCalledWith("2027-01-15", expect.any(FormData));
      expect(action).not.toHaveBeenCalled();
      expect(error()).toHaveTextContent("Full");
      expectUnsaved("15/1/2027", "2027-01-15");
      enter("16/1/2027");
      await flushMicrotasks();
      expect(action).toHaveBeenCalledTimes(1);
      expect(error()).toBeNull();
    });

    it("from not a date to a day that validate refuses: its message takes over", async () => {
      render(<InField validate={(value) => (value === "2027-01-15" ? "Full" : null)} />);
      enter("x");
      enter("15/1/2027");
      await flushMicrotasks();
      expect(error()!.textContent).toBe("Full");
    });

    it("keepDraft(message) is the field's error until the edit", async () => {
      render(<InField action={(_next, details) => details.keepDraft("Taken")} />);
      enter("15/1/2027");
      await flushMicrotasks(3);
      expect(error()).toHaveTextContent("Taken");
      typeText("16/1/2027");
      expect(error()).toBeNull();
    });

    it("a server error shows, and an edit dismisses it", async () => {
      render(<InField errors={{ due: "Too late" }} />);
      await flushMicrotasks();
      expect(error()).toHaveTextContent("Too late");
      typeText("16/1/2027");
      await flushMicrotasks();
      expect(error()).toBeNull();
    });

    it("a text that is not a date wins over a server error", async () => {
      const { rerender } = render(<InField />);
      enter("x");
      rerender(<InField errors={{ due: "Too late" }} />);
      await flushMicrotasks();
      expect(hidden().validationMessage).toMatch(/day\/month\/year$/);
      expect(field().value).toBe("x");
    });
  });

  it("in a Tabs panel of a form that the user has left: still posted, still blocking", async () => {
    silenceWarnings();
    function App() {
      const [tab, setTab] = useState("date");
      return (
        <form data-testid="form">
          <Tabs.Root value={tab} valueChangeAction={(next) => setTab(next)}>
            <Tabs.List aria-label="Parts">
              <Tabs.Tab value="date">Date</Tabs.Tab>
              <Tabs.Tab value="notes">Notes</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="date" keepMounted>
              <DateField.Root data-testid="root" name="due" locale="en-US" defaultValue={DAY}>
                <DateField.Input aria-label="Due" data-testid="input" />
              </DateField.Root>
            </Tabs.Panel>
            <Tabs.Panel value="notes">Notes</Tabs.Panel>
          </Tabs.Root>
        </form>
      );
    }
    render(<App />);
    const open = async (name: string) => {
      await act(async () => screen.getByRole("tab", { name, hidden: true }).click());
      await flushMicrotasks(3);
    };
    enter("1/15/2027");
    await flushMicrotasks();
    await open("Notes");
    expect(posted()).toEqual(["2027-01-15"]);
    await open("Date");
    enter("tomorrow");
    await open("Notes");
    expect(posted()).toEqual([""]);
    expect(screen.getByTestId<HTMLFormElement>("form").checkValidity()).toBe(false);
    await open("Date");
    expect(screen.getByTestId<HTMLInputElement>("input").value).toBe("tomorrow");
    expect(root()).toHaveAttribute("data-unsaved", "");
  });

  describe("the announcement", () => {
    function withNotify() {
      const spoken: string[] = [];
      (field() as unknown as { ariaNotify: (text: string) => void }).ariaNotify = (text) => {
        spoken.push(text);
      };
      return spoken;
    }

    it("says the typed day in words once; not for null, an equal day, a text that is no date or a reset", async () => {
      silenceWarnings();
      render(<Harness />);
      const spoken = withNotify();
      enter("1/15/2027");
      await flushMicrotasks();
      expect(spoken).toEqual(["Friday, January 15, 2027"]);
      enter("1/15/27");
      enter("x");
      enter("");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
      await flushMicrotasks();
      expect(spoken).toHaveLength(1);
    });

    it("`announce` replaces the text; null silences it", async () => {
      const announce = vi.fn((date: Temporal.PlainDate, state: DateFieldState) =>
        date.day === 16 ? null : `${date.day} ${state.text}`,
      );
      render(<Harness announce={announce} />);
      const spoken = withNotify();
      enter("1/15/2027");
      enter("1/16/2027");
      expect(spoken).toEqual(["15 01/15/2027"]);
      expect(announce).toHaveBeenCalledTimes(2);
      await flushMicrotasks();
    });
  });

  describe("server rendering", () => {
    it("the HTML has the texts and the ISO date", () => {
      const html = document.createElement("div");
      html.innerHTML = renderToString(<Harness />);
      expect(html.querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe(SHOWN);
      expect(html.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe(DAY);
      expect(html.querySelector('[data-testid="format"]')!.textContent).toBe("month/day/year");
      expect(html.querySelector('[data-testid="words"]')!.textContent).toBe(
        "Sunday, January 10, 2027",
      );
    });

    it("a text typed before hydration that is not a date stays, and no day is posted", async () => {
      const action = vi.fn<Fn>();
      await hydrateFromServer(<Harness action={action} />, {
        mutate: (container) => void (container.querySelector("input")!.value = "1/15/"),
      });
      expectUnsaved("1/15/", "");
      expect(action).not.toHaveBeenCalled();
    });

    it("focused at hydration: the draft, committed by the blur", async () => {
      const action = vi.fn<Fn>();
      await hydrateFromServer(<Harness action={action} />, {
        mutate: (container) => {
          const input = container.querySelector("input")!;
          input.focus();
          input.value = "1/15/2027";
        },
      });
      expect(action).not.toHaveBeenCalled();
      expectSaved("1/15/2027", "2027-01-15");
      blur();
      await flushMicrotasks();
      expect(action.mock.calls.map(([next]) => next)).toEqual(["2027-01-15"]);
    });

    describe("typed in the locale of the server, which is not the browser's", () => {
      const ui = (locale: string, action: Fn) => (
        <Harness locale={locale} initial="2026-09-05" action={action}>
          <DateField.Input aria-label="Due" />
        </Harness>
      );
      async function hydrate(typed: string, before: (input: HTMLInputElement) => void = () => {}) {
        const action = vi.fn<Fn>();
        const error = silenceErrors();
        await hydrateFromServer(ui("en-US", action), {
          client: ui("en-GB", action),
          mutate: (container) => {
            const input = container.querySelector("input")!;
            expect(input.value).toBe("09/05/2026");
            before(input);
            input.value = typed;
          },
        });
        expect(error).not.toHaveBeenCalled();
        return action;
      }
      const asked = (action: ReturnType<typeof vi.fn<Fn>>) =>
        action.mock.calls.map(([next]) => next);

      it("is read with the server's: September, not June", async () => {
        const action = await hydrate("09/06/2026");
        expect(asked(action)).toEqual(["2026-09-06"]);
        expectSaved("06/09/2026", "2026-09-06");
        expect(field()).toHaveAttribute("data-locale", "en-GB");
        // From here on the browser's.
        enter("7/9/2026");
        await flushMicrotasks();
        expect(asked(action)).toEqual(["2026-09-06", "2026-09-07"]);
      });

      it("the text of the server, restored by the browser, is no edit", async () => {
        const action = await hydrate("09/05/2026");
        expect(action).not.toHaveBeenCalled();
        expectSaved("05/09/2026", "2026-09-05");
      });

      it("still being typed: the rest of it too, until the commit", async () => {
        const action = await hydrate("09/06/20", (input) => input.focus());
        expectSaved("09/06/20", "");
        typeText("09/06/2026");
        expectSaved("09/06/2026", "2026-09-06");
        blur();
        await flushMicrotasks();
        expect(asked(action)).toEqual(["2026-09-06"]);
        expectSaved("06/09/2026", "2026-09-06");
      });

      it.each([null, "xx-YY", "no locale"])(
        "a locale that is not known (%s): the text stays unsaved; blur and Enter do not read it",
        async (locale) => {
          silenceWarnings();
          const action = await hydrate("09/06/2026", (input) => {
            if (locale === null) input.removeAttribute("data-locale");
            else input.setAttribute("data-locale", locale);
          });
          expectUnsaved("09/06/2026", "");
          expect(field().validity.customError).toBe(true);
          blur();
          key("Enter");
          expectUnsaved("09/06/2026", "");
          expect(action).not.toHaveBeenCalled();
          typeText("6/9/2026");
          blur();
          await flushMicrotasks();
          expect(asked(action)).toEqual(["2026-09-06"]);
        },
      );
    });

    it("untouched text of another locale is not read as another day", async () => {
      const action = vi.fn<Fn>();
      const ui = (locale: string) => (
        <Harness locale={locale} initial="2027-05-09" action={action}>
          <DateField.Input aria-label="Due" />
        </Harness>
      );
      await hydrateFromServer(ui("en-US"), { client: ui("en-GB") });
      expect(action).not.toHaveBeenCalled();
      expectSaved("09/05/2027", "2027-05-09");
    });
  });

  describe("development messages", () => {
    it("a `format` the field cannot read, and min after max", () => {
      const error = silenceErrors();
      render(
        <StrictMode>
          <DateField.Root
            locale="en-US"
            format={{ dateStyle: "short" }}
            min="2027-02-01"
            max="2027-01-01"
          >
            <DateField.Input aria-label="Due" />
          </DateField.Root>
        </StrictMode>,
      );
      const messages = error.mock.calls.map(([message]) => String(message));
      expect(messages.filter((m) => m.includes('"9/5/26"'))).toHaveLength(1);
      expect(messages.filter((m) => m.includes("is after `max`"))).toHaveLength(1);
      expect(messages).toHaveLength(2);
    });

    it("a refusal that nobody can see is logged once, outside a Field", () => {
      const warn = silenceWarnings();
      render(
        <DateField.Root locale="en-US" data-testid="root">
          <DateField.Input aria-label="Due" />
        </DateField.Root>,
      );
      enter("x");
      enter("y");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toMatch(/^DateField\.Root: a value was not saved/);
    });
  });
});
