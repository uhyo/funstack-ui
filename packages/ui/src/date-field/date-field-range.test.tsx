// A range in a DateField (design/components/date-picker.md 5): two inputs, one draft, one request. What each
// input does by itself is in date-field.test.tsx; the calendar is in date-picker-range.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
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
import { Field } from "../field/index.js";
import type { FieldValidate } from "../field/index.js";
import { Form } from "../form/index.js";
import type { DateRange, DateRangeLike } from "../internal/date/date-like.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { DateField } from "./index.js";
import type { DateFieldRangeValueChangeDetails, DateFieldRootRangeProps } from "./index.js";

type Details = DateFieldRangeValueChangeDetails & Rejectable & DraftKeepable;
type Fn = (next: string | null, details: Details) => unknown;
const SAVED = { start: "2027-01-10", end: "2027-01-14" };
const SAVED_TEXT = "2027-01-10/2027-01-14";
const text = (range: DateRange | null) => range && `${range.start}/${range.end}`;
const asked = (fn: ReturnType<typeof vi.fn<Fn>>) => fn.mock.calls.map(([next]) => next);

const start = () => screen.getByTestId<HTMLInputElement>("start");
const end = () => screen.getByTestId<HTMLInputElement>("end");
const root = () => screen.getByTestId("root");
const hidden = (input: HTMLInputElement) => input.nextElementSibling as HTMLInputElement;
const shown = () => [start().value, end().value];
const posted = () => [hidden(start()).value, hidden(end()).value];
const unsaved = () =>
  [root(), start(), end()].map((element) => element.hasAttribute("data-unsaved"));
const ALL = [true, true, true];
const NONE = [false, false, false];

interface RangeProps extends Omit<
  DateFieldRootRangeProps,
  "selectionMode" | "valueChangeAction" | "children"
> {
  readonly action?: Fn | undefined;
  readonly children?: ReactNode;
}
function Range({ action, children, ...props }: RangeProps) {
  return (
    <DateField.Root
      selectionMode="range"
      data-testid="root"
      locale="en-US"
      today="2027-01-05"
      startName="from"
      endName="to"
      valueChangeAction={(next, details) => action?.(text(next), details) as Promise<void> | void}
      {...props}
    >
      {children ?? <DateField.Label data-testid="label">Stay</DateField.Label>}
      <DateField.Input range="start" aria-label="First night" data-testid="start" />
      <DateField.Input range="end" aria-label="Last night" data-testid="end" />
      <button type="button" data-testid="inside">
        Inside
      </button>
    </DateField.Root>
  );
}
const outside = <button data-testid="outside">Outside</button>;

async function go(element: HTMLElement): Promise<void> {
  await act(async () => element.focus());
}
async function write(input: HTMLInputElement, value: string): Promise<void> {
  await go(input);
  await act(async () => void fireEvent.input(input, { target: { value } }));
}
async function key(element: HTMLElement, name: string): Promise<boolean> {
  let goesOn = true;
  await act(async () => {
    goesOn = fireEvent.keyDown(element, { key: name });
  });
  return goesOn;
}

describe.runIf(hasTemporal)("DateField, a range", () => {
  it("two inputs with their hidden ones, in a group that the Label names", () => {
    const html = renderToString(<Range defaultValue={SAVED} />);
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
    expect(posted()).toEqual(["2027-01-10", "2027-01-14"]);
    expect([hidden(start()).name, hidden(end()).name]).toEqual(["from", "to"]);
    expect(root()).toHaveAttribute("role", "group");
    expect(root()).toHaveAccessibleName("Stay");
    expect(screen.getByTestId("label")).not.toHaveAttribute("for");
    expect(start()).toHaveAccessibleName("First night");
    expect(start().id).not.toBe(end().id);
    expect(hidden(end()).min).toBe("2027-01-10");
    expect(hidden(start()).min).toBe("");
    for (const prop of ["selectionmode", "startname", "endname"]) {
      expect(root()).not.toHaveAttribute(prop);
    }
    host.remove();
  });

  describe("the request", () => {
    it("is for both days: at a commit of either input", async () => {
      const action = vi.fn<Fn>();
      render(<Range defaultValue={SAVED} action={action} />);
      await write(start(), "1/12/2027");
      expect(action).not.toHaveBeenCalled();
      await go(end());
      expect(asked(action)).toEqual(["2027-01-12/2027-01-14"]);
      await write(end(), "1/20/2027");
      await key(end(), "Enter");
      expect(asked(action)).toEqual(["2027-01-12/2027-01-14", "2027-01-12/2027-01-20"]);
      expect(text(action.mock.calls[1]![1].previous)).toBe("2027-01-12/2027-01-14");
      expect(action.mock.calls[1]![1].reason).toBe("activate");
      expect(shown()).toEqual(["01/12/2027", "01/20/2027"]);
      expect(unsaved()).toEqual(NONE);
    });

    it("both empty: `null`; the saved range typed again: none", async () => {
      const action = vi.fn<Fn>();
      render(<Range defaultValue={SAVED} action={action} />);
      await write(start(), "1/10/27");
      await go(end());
      expect(shown()[0]).toBe("01/10/2027");
      expect(action).not.toHaveBeenCalled();
      await write(start(), "");
      await write(end(), "");
      await go(document.body.appendChild(document.createElement("button")));
      expect(asked(action)).toEqual([null]);
      expect(posted()).toEqual(["", ""]);
    });

    it("is pending and optimistic, for both inputs", async () => {
      const save = deferred();
      render(<Range defaultValue={SAVED} action={() => save.promise} />);
      await write(end(), "1/20/2027");
      await key(end(), "Enter");
      for (const element of [root(), start(), end()]) {
        expect(element).toHaveAttribute("data-pending");
      }
      expect(shown()).toEqual(["01/10/2027", "01/20/2027"]);
      await act(async () => save.resolve());
      expect(root()).not.toHaveAttribute("data-pending");
    });

    it("controlled: a parent that does not adopt the range gets the old one back", async () => {
      const seen = vi.fn<Fn>();
      function Parent({ adopts }: { readonly adopts: boolean }) {
        const [value, setValue] = useState<DateRangeLike | null>(SAVED);
        return (
          <DateField.Root
            selectionMode="range"
            locale="en-US"
            value={value}
            valueChangeAction={(next, details) => {
              seen(text(next), details);
              if (adopts) setValue(next);
            }}
          >
            <DateField.Input range="start" aria-label="From" data-testid="start" />
            <DateField.Input range="end" aria-label="To" data-testid="end" />
          </DateField.Root>
        );
      }
      const view = render(<Parent adopts={false} />);
      await write(start(), "1/12/2027");
      await key(start(), "Enter");
      expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
      view.rerender(<Parent adopts />);
      await write(start(), "1/12/2027");
      await key(start(), "Enter");
      expect(shown()).toEqual(["01/12/2027", "01/14/2027"]);
      expect(asked(seen)).toHaveLength(2);
    });
  });

  describe("a failure", () => {
    it("keeps both texts, and Enter in either input tries again", async () => {
      silenceErrors();
      let fails = true;
      const action = vi.fn<Fn>(async () => {
        if (fails) throw new Error("no");
      });
      const probe = errorProbe();
      render(
        <ErrorWatch probe={probe}>
          <Range defaultValue={SAVED} action={action} />
        </ErrorWatch>,
      );
      await write(start(), "1/12/2027");
      await write(end(), "1/20/2027");
      await key(end(), "Enter");
      await flushMicrotasks();
      expect(shown()).toEqual(["01/12/2027", "01/20/2027"]);
      expect(unsaved()).toEqual(ALL);
      const calls = action.mock.calls.length;
      await go(start());
      await go(end());
      expect(action).toHaveBeenCalledTimes(calls);
      fails = false;
      await key(end(), "Enter");
      expect(action.mock.lastCall![0]).toBe("2027-01-12/2027-01-20");
      expect(unsaved()).toEqual(NONE);
    });

    it("`details.reject()` shows the saved range", async () => {
      render(<Range defaultValue={SAVED} action={(_next, details) => details.reject()} />);
      await write(start(), "1/12/2027");
      await key(start(), "Enter");
      expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
      expect(unsaved()).toEqual(NONE);
    });
  });

  describe("one date alone", () => {
    it("is an unsaved draft: nothing is requested, and the other input is required", async () => {
      const action = vi.fn<Fn>();
      render(
        <form data-testid="form">
          <Range action={action} />
        </form>,
      );
      await write(start(), "1/20/2027");
      expect(hidden(end()).required).toBe(true);
      expect(hidden(start()).required).toBe(false);
      await go(end());
      expect(action).not.toHaveBeenCalled();
      expect(shown()).toEqual(["01/20/2027", ""]);
      expect(unsaved()).toEqual(ALL);
      expect(end().validity.valid).toBe(false);
      expect(start().validity.valid).toBe(true);
      expect(screen.getByTestId<HTMLFormElement>("form").checkValidity()).toBe(false);
      await write(end(), "1/22/2027");
      await key(end(), "Enter");
      expect(asked(action)).toEqual(["2027-01-20/2027-01-22"]);
      expect([start(), end()].map((input) => input.validity.valid)).toEqual([true, true]);
    });

    it("the end alone requires the start", async () => {
      render(<Range />);
      await write(end(), "1/20/2027");
      await go(document.body);
      expect([start(), end()].map((input) => input.validity.valid)).toEqual([false, true]);
    });

    it("Escape in either input shows the saved range again", async () => {
      const action = vi.fn<Fn>();
      render(<Range defaultValue={SAVED} action={action} />);
      await write(end(), "");
      await write(start(), "1/20/2027");
      expect(await key(start(), "Escape")).toBe(false);
      expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
      expect(unsaved()).toEqual(NONE);
      expect(posted()).toEqual(["2027-01-10", "2027-01-14"]);
      expect([start(), end()].map((input) => input.validity.valid)).toEqual([true, true]);
      expect(hidden(end()).min).toBe("2027-01-10");
      // Nothing to take back: the key is free for a dialog around it.
      expect(await key(start(), "Escape")).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });
  });

  it("an end before the start is the platform's `rangeUnderflow` on the end, and is not swapped", async () => {
    const action = vi.fn<Fn>();
    render(<Range defaultValue={SAVED} action={action} />);
    await write(start(), "1/20/2027");
    await go(end());
    expect(action).not.toHaveBeenCalled();
    expect(hidden(end()).validity.rangeUnderflow).toBe(true);
    expect(shown()).toEqual(["1/20/2027", "01/14/2027"]);
    expect(unsaved()).toEqual(ALL);
    await write(end(), "1/22/2027");
    await key(end(), "Enter");
    expect(asked(action)).toEqual(["2027-01-20/2027-01-22"]);
  });

  it("`min` of the Root when it is later than the start, and `max`", async () => {
    const action = vi.fn<Fn>();
    render(<Range min="2027-01-05" max="2027-01-31" action={action} />);
    expect([hidden(start()).min, hidden(end()).min]).toEqual(["2027-01-05", "2027-01-05"]);
    await write(start(), "1/20/2027");
    expect(hidden(end()).min).toBe("2027-01-20");
    await write(end(), "2/2/2027");
    await key(end(), "Enter");
    expect(hidden(end()).validity.rangeOverflow).toBe(true);
    expect(action).not.toHaveBeenCalled();
  });

  it("a text that is not a date stays, and blocks", async () => {
    const action = vi.fn<Fn>();
    render(<Range defaultValue={SAVED} action={action} />);
    await write(end(), "soon");
    await go(start());
    expect(shown()).toEqual(["01/10/2027", "soon"]);
    expect(end().validationMessage).not.toBe("");
    expect(start().validationMessage).toBe("");
    expect(action).not.toHaveBeenCalled();
  });

  it("a kept range that becomes valid without an edit is requested", async () => {
    const action = vi.fn<Fn>();
    const view = render(<Range max="2027-01-31" action={action} />);
    await write(start(), "1/20/2027");
    await write(end(), "2/2/2027");
    await key(end(), "Enter");
    await act(async () => end().blur());
    expect(action).not.toHaveBeenCalled();
    view.rerender(<Range max="2027-02-28" action={action} />);
    await flushMicrotasks();
    expect(asked(action)).toEqual(["2027-01-20/2027-02-02"]);
    expect(unsaved()).toEqual(NONE);
  });

  describe("typed before hydration", () => {
    async function hydrate(from: string, to: string, action: Fn) {
      const host = document.createElement("div");
      document.body.append(host);
      host.innerHTML = renderToString(<Range defaultValue={SAVED} action={action} />);
      start().value = from;
      end().value = to;
      render(<Range defaultValue={SAVED} action={action} />, { container: host, hydrate: true });
      await flushMicrotasks();
    }

    it("a whole range is requested once", async () => {
      const action = vi.fn<Fn>();
      await hydrate("1/12/2027", "1/20/2027", action);
      expect(asked(action)).toEqual(["2027-01-12/2027-01-20"]);
      expect(action.mock.calls[0]![1].reason).toBe("platform");
      expect(shown()).toEqual(["01/12/2027", "01/20/2027"]);
    });

    it("one date alone is a draft", async () => {
      const action = vi.fn<Fn>();
      await hydrate("1/12/2027", "", action);
      expect(action).not.toHaveBeenCalled();
      expect(shown()).toEqual(["01/12/2027", ""]);
      expect(unsaved()).toEqual(ALL);
    });
  });

  describe("forms", () => {
    it("a submission commits the pair, and posts what it shows", async () => {
      const action = vi.fn<Fn>();
      const sent: string[][] = [];
      render(
        <form
          data-testid="form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            sent.push([...data.values()].map(String));
          }}
        >
          <Range action={action} />
        </form>,
      );
      await write(start(), "1/20/2027");
      await write(end(), "1/22/2027");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
      expect(sent).toEqual([["2027-01-20", "2027-01-22"]]);
      expect(asked(action)).toEqual(["2027-01-20/2027-01-22"]);
      // The text under the caret is as typed until the user leaves.
      expect(shown()).toEqual(["01/20/2027", "1/22/2027"]);
      await go(document.body.appendChild(document.createElement("button")));
      expect(shown()).toEqual(["01/20/2027", "01/22/2027"]);
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("a reset goes back to the default, also from one date alone", async () => {
      const action = vi.fn<Fn>();
      render(
        <form data-testid="form">
          <Range defaultValue={SAVED} action={action} />
        </form>,
      );
      await write(start(), "1/12/2027");
      await key(start(), "Enter");
      await write(end(), "");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
      expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
      expect(posted()).toEqual(["2027-01-10", "2027-01-14"]);
      expect(unsaved()).toEqual(NONE);
      expect(asked(action)).toEqual(["2027-01-12/2027-01-14", "2027-01-10/2027-01-14"]);
    });

    it("`disabled`, `readOnly` and `required` are both inputs'", () => {
      const view = render(<Range required disabled />);
      expect([start(), end()].map((input) => input.disabled)).toEqual([true, true]);
      expect([start(), end()].map((input) => hidden(input).required)).toEqual([true, true]);
      view.rerender(<Range readOnly />);
      expect([start(), end()].map((input) => input.readOnly)).toEqual([true, true]);
    });
  });

  // date-picker.md 5: the pair is one field, so a failure under an edit changes no text in it.
  describe("a save that fails while the other input is edited", () => {
    type How = "throws" | "rejects" | "reject()" | "keepDraft()";
    async function scene(how: How, edited: "start" | "end") {
      const save = deferred();
      const probe = errorProbe();
      const action = vi.fn<Fn>(async (_next, details) => {
        if (action.mock.calls.length > 1) return;
        await save.promise;
        if (how === "reject()") details.reject();
        else if (how === "keepDraft()") details.keepDraft("Full");
        else if (how === "rejects") await Promise.reject(new Error("no"));
        else throw new Error("no");
      });
      render(
        <ErrorWatch probe={probe}>
          <Field.Root>
            <Range defaultValue={{ start: "2027-01-10", end: "2027-01-24" }} action={action}>
              {""}
            </Range>
            <Field.Error data-testid="error" />
          </Field.Root>
          {outside}
        </ErrorWatch>,
      );
      const [first, second] = edited === "start" ? [end(), start()] : [start(), end()];
      await write(first, edited === "start" ? "1/20/2027" : "1/12/2027");
      await go(second);
      await write(second, edited === "start" ? "1/12/2027" : "1/20/2027");
      await act(async () => save.resolve());
      await flushTasks(2);
      return { action, first, second, probe };
    }
    it.each(
      (["throws", "rejects", "reject()", "keepDraft()"] as const).flatMap((how) =>
        (["start", "end"] as const).map((edited) => [how, edited] as const),
      ),
    )("%s, the %s edited: both texts stay, and both are requested", async (how, edited) => {
      const { action, probe } = await scene(how, edited);
      expect(shown()).toEqual(
        edited === "start" ? ["1/12/2027", "01/20/2027"] : ["01/12/2027", "1/20/2027"],
      );
      expect(screen.queryByTestId("error")?.textContent ?? null).toBe(
        how === "keepDraft()" ? "Full" : null,
      );
      if (how === "throws" || how === "rejects") expectReported(probe, new Error("no"));
      await go(screen.getByTestId("outside"));
      expect(asked(action)).toEqual([
        edited === "start" ? "2027-01-10/2027-01-20" : "2027-01-12/2027-01-24",
        "2027-01-12/2027-01-20",
      ]);
      expect(unsaved()).toEqual(NONE);
    });

    it("Escape takes the edit back, the next one the half of the failed save", async () => {
      const { action } = await scene("throws", "start");
      expect(await key(start(), "Escape")).toBe(false);
      expect(shown()).toEqual(["01/10/2027", "01/20/2027"]);
      expect(unsaved()).toEqual(ALL);
      await go(screen.getByTestId("outside"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(await key(start(), "Escape")).toBe(false);
      expect(shown()).toEqual(["01/10/2027", "01/24/2027"]);
      expect(unsaved()).toEqual(NONE);
    });

    it("the edit taken back, Enter requests the failed range again", async () => {
      const { action } = await scene("throws", "start");
      await key(start(), "Escape");
      await key(start(), "Enter");
      expect(asked(action)).toEqual(["2027-01-10/2027-01-20", "2027-01-10/2027-01-20"]);
      expect(unsaved()).toEqual(NONE);
    });

    it("the refused date itself replaced: its message does not show, and nothing else is a draft", async () => {
      const save = deferred();
      const action = vi.fn<Fn>(async (_next, details) => {
        await save.promise;
        details.keepDraft("Full");
      });
      render(
        <Field.Root>
          <Range defaultValue={SAVED} action={action}>
            {""}
          </Range>
          <Field.Error data-testid="error" />
        </Field.Root>,
      );
      await write(end(), "1/20/2027");
      await key(end(), "Enter");
      await write(end(), "1/22/2027");
      await act(async () => save.resolve());
      await flushTasks(2);
      expect(shown()).toEqual(["01/10/2027", "1/22/2027"]);
      expect(unsaved()).toEqual(NONE);
      expect(screen.queryByTestId("error")).toBeNull();
    });

    it("only the focus is there: the saved range for `reject()`", async () => {
      const save = deferred();
      const action = vi.fn<Fn>(async (_next, details) => {
        await save.promise;
        details.reject();
      });
      render(<Range defaultValue={SAVED} action={action} />);
      await write(end(), "1/20/2027");
      await go(start());
      await act(async () => save.resolve());
      await flushTasks(2);
      expect(shown()).toEqual(["01/10/2027", "01/14/2027"]);
      await go(screen.getByTestId("inside"));
      expect(action).toHaveBeenCalledTimes(1);
    });

    // No range is requested that was not on screen at its commit, and no result changes a date beside an edit.
    it.each(Array.from({ length: 40 }, (_, seed) => seed))("any order, seed %i", async (seed) => {
      let state = seed * 7919 + 1;
      const random = (n: number) => {
        state = (state * 48271) % 2147483647;
        return state % n;
      };
      const probe = errorProbe();
      const open: { settle: () => void }[] = [];
      const wrong: string[] = [];
      const iso = (value: string) => {
        const [m, d, y] = value.split("/").map(Number);
        return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      };
      const look = () => `${iso(start().value)}/${iso(end().value)}`;
      // By the event: a request can wait for the one before it.
      const seen = new WeakMap<Event, string>();
      const note = (event: Event) => void seen.set(event, look());
      for (const type of ["focusout", "blur", "keydown"]) {
        document.addEventListener(type, note, true);
        onTestFinished(() => document.removeEventListener(type, note, true));
      }
      let isEditing = false;
      const action: Fn = (next, details) => {
        const screenThen = seen.get(details.event!);
        if (next !== screenThen) wrong.push(`${next} for ${screenThen}`);
        const request = deferred();
        const how = random(5);
        open.push({
          settle: () => {
            if (how === 1) details.reject();
            if (how === 2) details.keepDraft("Full");
            if (how === 3) request.reject(new Error("no"));
            else request.resolve();
          },
        });
        return request.promise;
      };
      const view = render(
        <ErrorWatch probe={probe}>
          <Range defaultValue={{ start: "2027-01-10", end: "2027-01-24" }} action={action} />
          {outside}
        </ErrorWatch>,
      );
      for (let step = 0; step < 14; step++) {
        const input = random(2) === 0 ? start() : end();
        const kind = random(6);
        if (kind <= 1) {
          await go(input);
          const date = input === start() ? 1 + random(12) : 15 + random(12);
          await act(
            async () => void fireEvent.input(input, { target: { value: `1/${date}/2027` } }),
          );
          isEditing = true;
        } else if (kind === 2) {
          await key(input, "Enter");
          isEditing = false;
        } else if (kind === 3) {
          await go(screen.getByTestId("outside"));
          isEditing = false;
        } else {
          const before = look();
          const [request] = open.splice(random(Math.max(open.length, 1)), 1);
          await act(async () => request?.settle());
          await flushTasks(1);
          if (isEditing && look() !== before) wrong.push(`${before} became ${look()}`);
        }
      }
      for (const { settle } of open) await act(async () => settle());
      await flushTasks(2);
      view.unmount();
      expect(wrong).toEqual([]);
    });
  });

  describe("in a Field", () => {
    interface StayProps extends RangeProps {
      readonly errors?: Record<string, string>;
      readonly name?: string;
      readonly validate?: FieldValidate;
      readonly onSend?: (data: FormData) => unknown;
    }
    const Stay = ({ errors, name, validate, onSend, ...props }: StayProps) => (
      <>
        <Form.Root
          data-testid="form"
          {...(errors && { errors })}
          {...(onSend && { action: (data: FormData) => void onSend(data) })}
        >
          <Field.Root data-testid="field" {...(name && { name })} {...(validate && { validate })}>
            <Field.Label>Stay</Field.Label>
            <Range {...props}>{""}</Range>
            <Field.Description data-testid="description">Two nights at least</Field.Description>
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form.Root>
        {outside}
      </>
    );
    const invalid = () => [start(), end()].map((input) => input.getAttribute("aria-invalid"));

    it("the Label names the group, and no error shows while the focus is in the Root", async () => {
      render(<Stay />);
      expect(root()).toHaveAccessibleName("Stay");
      await write(start(), "1/20/2027");
      await go(end());
      expect(screen.queryByTestId("error")).toBeNull();
      await go(screen.getByTestId("inside"));
      expect(screen.queryByTestId("error")).toBeNull();
      await go(screen.getByTestId("outside"));
      const error = screen.getByTestId("error");
      expect(error).not.toBeEmptyDOMElement();
      expect(invalid()).toEqual(["false", "true"]);
      expect(end()).toHaveAccessibleDescription(error.textContent!);
      expect(root()).toHaveAttribute("data-invalid");
      expect(root()).toHaveAccessibleDescription("Two nights at least");
      expect(start()).not.toHaveAccessibleDescription();
      await write(end(), "1/22/2027");
      await go(screen.getByTestId("outside"));
      expect(screen.queryByTestId("error")).toBeNull();
      expect(invalid()).toEqual(["false", "false"]);
    });

    it("the end alone: the error is the start's", async () => {
      render(<Stay />);
      await write(end(), "1/20/2027");
      await go(screen.getByTestId("outside"));
      expect(screen.getByTestId("error")).not.toBeEmptyDOMElement();
      expect(invalid()).toEqual(["true", "false"]);
      await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
      expect(document.activeElement).toBe(start());
    });

    it("a refused submission focuses the input at fault", async () => {
      render(<Stay />);
      await write(start(), "1/20/2027");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
      expect(document.activeElement).toBe(end());
      expect(screen.getByTestId("error")).not.toBeEmptyDOMElement();
    });

    it("`details.keepDraft(message)` is the Field's error, until an edit of either input", async () => {
      const action = vi.fn<Fn>((_next, details) => details.keepDraft("Fully booked"));
      render(<Stay defaultValue={SAVED} action={action} />);
      await write(end(), "1/20/2027");
      await key(end(), "Enter");
      await flushMicrotasks();
      expect(screen.getByTestId("error")).toHaveTextContent("Fully booked");
      expect(unsaved()).toEqual(ALL);
      await write(start(), "1/11/2027");
      expect(screen.queryByTestId("error")).toBeNull();
    });

    describe("a Field's `validate`", () => {
      it("gets the range as one string, and the two entries", async () => {
        const validate = vi.fn<FieldValidate>((value, data) =>
          value === "2027-01-10/2027-01-20" ? `Not ${data.get("from")} to ${data.get("to")}` : null,
        );
        const action = vi.fn<Fn>();
        render(<Stay defaultValue={SAVED} action={action} validate={validate} />);
        await write(end(), "1/20/2027");
        await go(screen.getByTestId("outside"));
        expect(action).not.toHaveBeenCalled();
        expect(screen.getByTestId("error")).toHaveTextContent("Not 2027-01-10 to 2027-01-20");
        expect(invalid()).toEqual(["false", "true"]);
        await write(end(), "1/21/2027");
        await go(screen.getByTestId("outside"));
        expect(asked(action)).toEqual(["2027-01-10/2027-01-21"]);
        expect(screen.queryByTestId("error")).toBeNull();
        expect(new Set(validate.mock.calls.map(([value]) => value))).toEqual(
          new Set([SAVED_TEXT, "2027-01-10/2027-01-20", "2027-01-10/2027-01-21"]),
        );
      });

      it("does not judge half a range, an end before its start, nor a text that is no date", async () => {
        const values = new Set<string>();
        const validate = (value: string) => {
          values.add(value);
          return value === "" ? "Pick a stay" : null;
        };
        render(<Stay validate={validate} />);
        const leave = async () => {
          await go(screen.getByTestId("outside"));
          const error = screen.getByTestId("error");
          expect(error).not.toBeEmptyDOMElement();
          return error.textContent;
        };
        await write(start(), "1/20/2027");
        expect(await leave()).not.toContain("Pick a stay");
        await write(end(), "1/10/2027");
        expect(await leave()).not.toContain("Pick a stay");
        await write(end(), "soon");
        expect(await leave()).not.toContain("Pick a stay");
        await write(start(), "");
        expect(await leave()).not.toContain("Pick a stay");
        await write(end(), "");
        await go(screen.getByTestId("outside"));
        await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
        expect(screen.getByTestId("error")).toHaveTextContent("Pick a stay");
        expect([...values]).toEqual([""]);
      });

      it("its message does not stay on an input that is no longer at fault", async () => {
        const onSend = vi.fn();
        render(
          <Stay
            defaultValue={SAVED}
            onSend={onSend}
            validate={(value) => (value === "2027-01-10/2027-01-20" ? "Not then" : null)}
          />,
        );
        await write(end(), "1/20/2027");
        await go(screen.getByTestId("outside"));
        expect(end().validationMessage).toBe("Not then");
        await write(start(), "");
        await go(screen.getByTestId("outside"));
        expect(invalid()).toEqual(["true", "false"]);
        expect(end().validationMessage).toBe("");
        await write(start(), "1/11/2027");
        await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
        expect(onSend).toHaveBeenCalledTimes(1);
      });
    });

    describe("server errors", () => {
      const message = () => screen.queryByTestId("error")?.textContent ?? null;
      it.each([
        [{ from: "Closed" }, "Closed", ["true", "false"]],
        [{ to: "Full" }, "Full", ["false", "true"]],
        [{ to: "Full", from: "Closed" }, "Closed Full", ["true", "true"]],
        [{ stay: "No" }, null, ["false", "false"]],
      ] as const)(
        "%j: under either name, on the input of that name",
        async (errors, said, marks) => {
          render(<Stay defaultValue={SAVED} errors={errors as Record<string, string>} />);
          await flushMicrotasks();
          expect(message()).toBe(said);
          expect(invalid()).toEqual(marks);
        },
      );

      it.each([
        ["from", start, end],
        ["to", end, start],
      ] as const)(
        "an answer under %s focuses its input; an edit of the other one dismisses it",
        async (name, own, other) => {
          render(
            <Form.Root data-testid="form" action={async () => ({ errors: { [name]: "Taken" } })}>
              <Field.Root>
                <Range defaultValue={SAVED}>{""}</Range>
                <Field.Error data-testid="error" />
              </Field.Root>
            </Form.Root>,
          );
          await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
          await flushTasks(3);
          expect(message()).toBe("Taken");
          expect(document.activeElement).toBe(own());
          expect(own()).toHaveAccessibleDescription("Taken");
          await write(other(), "1/12/2027");
          expect(message()).toBeNull();
          expect([own().validationMessage, other().validationMessage]).toEqual(["", ""]);
        },
      );
    });
  });

  it("warns for a `name` on the Field, and not for `validate` without one", async () => {
    const errors = silenceErrors();
    const ui = (name?: string) => (
      <Field.Root {...(name && { name })} validate={() => null}>
        <Field.Label>Stay</Field.Label>
        <Range />
      </Field.Root>
    );
    const view = render(ui());
    await flushMicrotasks();
    expect(errors.mock.calls).toEqual([]);
    view.rerender(ui("from"));
    expect(errors.mock.calls.map(([text]) => String(text))).toEqual([
      expect.stringContaining("`name` has no effect around a range"),
    ]);
  });

  it("the announcement is the range in words, or `announce`'s", async () => {
    const said: string[] = [];
    const listen = () =>
      Object.assign(start(), { ariaNotify: (words: string) => said.push(words) });
    const view = render(<Range defaultValue={SAVED} />);
    listen();
    await write(end(), "1/20/2027");
    await key(end(), "Enter");
    expect(said.map((words) => words.replace(/\s+/g, " "))).toEqual([
      "Sunday, January 10 – Wednesday, January 20, 2027",
    ]);
    view.rerender(<Range defaultValue={SAVED} announce={(range) => text(range)} />);
    await write(end(), "1/21/2027");
    await key(end(), "Enter");
    expect(said[1]).toBe("2027-01-10/2027-01-21");
  });

  it("`DateField.Value` shows one end", () => {
    render(
      <Range defaultValue={SAVED}>
        <DateField.Value data-testid="from" />
        <DateField.Value range="end" data-testid="to" />
      </Range>,
    );
    expect(screen.getByTestId("from")).toHaveTextContent("Sunday, January 10, 2027");
    expect(screen.getByTestId("to")).toHaveTextContent("Thursday, January 14, 2027");
  });
});
