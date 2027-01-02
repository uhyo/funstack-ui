// A kept draft belongs to the saved value it was left on (#383, conventions 3.3.1 rule 11): the same rows
// for TextField, NumberField, DateField and DatePicker, then Slider. Real focus, the IME and a click on a
// button are in left-draft.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { Field } from "../field/index.js";
import { NumberField } from "../number-field/index.js";
import { Slider } from "../slider/index.js";
import { TextField } from "../text-field/index.js";
import { deferred, flushTasks } from "./helpers.js";
import { hasTemporal } from "./temporal.js";

interface Details {
  readonly keepDraft: (message?: string) => void;
  readonly reject: () => void;
}
type Action = (next: any, details: Details) => unknown;

interface Case {
  readonly name: string;
  /** Saved values as the app has them: a new object at every call. */
  readonly saved: () => unknown;
  readonly other: () => unknown;
  /** What the first input shows for them. */
  readonly savedText: string;
  readonly otherText: string;
  /** Texts for the first input: refused, another refused one, and a good one. */
  readonly bad: string;
  readonly worse: string;
  readonly good: string;
  readonly ui: (value: any, action: Action) => ReactNode;
}

const D = (iso: string) => Temporal.PlainDate.from(iso);
const dates = {
  saved: () => D("2027-01-10"),
  other: () => D("2027-02-20"),
  savedText: "01/10/2027",
  otherText: "02/20/2027",
  bad: "soon",
  worse: "later",
  good: "03/03/2027",
};
const ranges = {
  ...dates,
  saved: () => ({ start: D("2027-01-10"), end: D("2027-06-12") }),
  other: () => ({ start: D("2027-02-20"), end: D("2027-06-12") }),
};

const allCases: readonly Case[] = [
  {
    name: "TextField",
    saved: () => "saved",
    other: () => "other",
    savedText: "saved",
    otherText: "other",
    bad: "AB",
    worse: "ABC",
    good: "good",
    ui: (value, action) => (
      <TextField pattern="[a-z]+" value={value} valueCommitAction={action} aria-label="T" />
    ),
  },
  {
    name: "NumberField",
    saved: () => 10,
    other: () => 20,
    savedText: "10",
    otherText: "20",
    bad: "1",
    worse: "2",
    good: "30",
    ui: (value, action) => (
      <NumberField.Root locale="en-US" min={5} value={value} valueCommitAction={action}>
        <NumberField.Input aria-label="N" />
        <NumberField.Increment data-testid="inside">+</NumberField.Increment>
      </NumberField.Root>
    ),
  },
  {
    name: "DateField",
    ...dates,
    ui: (value, action) => (
      <DateField.Root locale="en-US" value={value} valueChangeAction={action}>
        <DateField.Input aria-label="D" />
      </DateField.Root>
    ),
  },
  {
    name: "DateField, a range",
    ...ranges,
    ui: (value, action) => (
      <DateField.Root
        locale="en-US"
        selectionMode="range"
        value={value}
        valueChangeAction={action}
        startName="from"
        endName="to"
      >
        <DateField.Input range="start" aria-label="From" />
        <DateField.Input range="end" aria-label="To" data-testid="inside" />
      </DateField.Root>
    ),
  },
  {
    name: "DatePicker",
    ...dates,
    ui: (value, action) => (
      <DatePicker.Root locale="en-US" value={value} valueChangeAction={action}>
        <DatePicker.Input aria-label="D" />
        <button type="button" data-testid="inside" />
      </DatePicker.Root>
    ),
  },
  {
    name: "DatePicker, a range",
    ...ranges,
    ui: (value, action) => (
      <DatePicker.Root
        locale="en-US"
        selectionMode="range"
        value={value}
        valueChangeAction={action}
        startName="from"
        endName="to"
      >
        <DatePicker.Input range="start" aria-label="From" />
        <DatePicker.Input range="end" aria-label="To" data-testid="inside" />
      </DatePicker.Root>
    ),
  },
];
const cases = allCases.filter(({ name }) => hasTemporal || !name.startsWith("Date"));

const field = () => screen.getAllByRole<HTMLInputElement>("textbox")[0]!;
const form = () => screen.getByTestId<HTMLFormElement>("form");
const error = () => screen.queryByTestId("error");
const isUnsaved = () => form().querySelector("[data-unsaved]") !== null;
const type = (text: string) => void fireEvent.change(field(), { target: { value: text } });
const enter = () => act(() => field().focus());
const leave = async () => {
  await act(async () => screen.getByTestId("elsewhere").focus());
  await flushTasks(2);
};

let setOutside: (value: unknown) => void;
const outside = async (value: unknown) => {
  await act(async () => setOutside(value));
  await flushTasks(2);
};
function App({ of, action }: { of: Case; action?: Action }) {
  const [value, setValue] = useState<unknown>(of.saved);
  setOutside = setValue;
  const ranged = of.name.includes("range");
  return (
    <form data-testid="form">
      <Field.Root {...(!ranged && { name: "f" })}>
        <Field.Label>F</Field.Label>
        {of.ui(value, action ?? ((next) => setValue(next)))}
        <Field.Error data-testid="error" />
      </Field.Root>
      <button type="button" data-testid="elsewhere" />
    </form>
  );
}
/** Leaves `bad` in the field as a kept draft. */
async function keepBad(of: Case) {
  enter();
  type(of.bad);
  await leave();
  expect(field()).toHaveValue(of.bad);
  expect(isUnsaved()).toBe(true);
  expect(error()).not.toBeNull();
}
const shows = (text: string) => {
  expect(field()).toHaveValue(text);
  expect(isUnsaved()).toBe(false);
  expect(error()).toBeNull();
};

describe.each(cases)("$name: a kept draft and a controlled value that changes", (of) => {
  it("another value replaces a text that the user has left, with its error, and calls nothing", async () => {
    const action = vi.fn();
    render(<App of={of} action={action} />);
    await keepBad(of);
    await outside(of.other());
    shows(of.otherText);
    expect(action).not.toHaveBeenCalled();
    // The form posts it too.
    const entry = new FormData(form()).values().next().value;
    expect(form().checkValidity()).toBe(true);
    expect(entry).not.toBe("");
  });

  it("an equal value is no change, also as a new object at every render", async () => {
    render(<App of={of} />);
    await keepBad(of);
    for (let i = 0; i < 3; i++) await outside(of.saved());
    expect(field()).toHaveValue(of.bad);
    expect(isUnsaved()).toBe(true);
  });

  it("while the user types, the text stays; Escape shows the value", async () => {
    render(<App of={of} />);
    enter();
    type(of.worse);
    await outside(of.other());
    expect(field()).toHaveValue(of.worse);
    act(() => void fireEvent.keyDown(field(), { key: "Escape" }));
    await flushTasks(2);
    shows(of.otherText);
  });

  it("back in the field without an edit: the change shows when the user leaves", async () => {
    render(<App of={of} />);
    await keepBad(of);
    enter();
    await outside(of.other());
    expect(field()).toHaveValue(of.bad);
    await leave();
    shows(of.otherText);
  });

  it("back in the field with an edit: the text is left on the new value", async () => {
    render(<App of={of} />);
    await keepBad(of);
    enter();
    await outside(of.other());
    type(of.worse);
    await leave();
    expect(field()).toHaveValue(of.worse);
    expect(isUnsaved()).toBe(true);
    await outside(of.other());
    expect(field()).toHaveValue(of.worse);
    await outside(of.saved());
    shows(of.savedText);
  });

  it("a window switch is no leave", async () => {
    render(<App of={of} />);
    await keepBad(of);
    enter();
    await outside(of.other());
    // The element stays the active one.
    await act(async () => void fireEvent.focusOut(field()));
    await flushTasks(2);
    expect(field()).toHaveValue(of.bad);
    await leave();
    shows(of.otherText);
  });

  it("a text that the action kept is replaced, with its message", async () => {
    render(<App of={of} action={async (_next, details) => details.keepDraft("Taken.")} />);
    enter();
    type(of.good);
    await leave();
    expect(field()).toHaveValue(of.good);
    expect(error()).toHaveTextContent("Taken.");
    await outside(of.saved());
    expect(field()).toHaveValue(of.good);
    await outside(of.other());
    shows(of.otherText);
  });

  it("the value that the own action brings is not another one: two saves, the second fails", async () => {
    const gates = [deferred<void>(), deferred<void>()];
    let calls = 0;
    const action: Action = async (next, details) => {
      const mine = calls++;
      await gates[mine]!.promise;
      if (mine === 1) return details.keepDraft("No.");
      act(() => setOutside(next));
    };
    render(<App of={of} action={action} />);
    enter();
    type(of.good);
    await leave();
    enter();
    type(of.otherText);
    await leave();
    await act(async () => gates[0]!.resolve());
    await flushTasks(3);
    await act(async () => gates[1]!.resolve());
    await flushTasks(3);
    expect(calls).toBe(2);
    expect(field()).toHaveValue(of.otherText);
    expect(isUnsaved()).toBe(true);
    // Left on what the first save brought.
    await outside(of.saved());
    shows(of.savedText);
  });

  it("a refused text while an earlier save runs is left on what that save brings", async () => {
    const gate = deferred<void>();
    const action: Action = async (next) => {
      await gate.promise;
      act(() => setOutside(next));
    };
    render(<App of={of} action={action} />);
    enter();
    type(of.good);
    await leave();
    enter();
    type(of.bad);
    await leave();
    await act(async () => gate.resolve());
    await flushTasks(3);
    expect(field()).toHaveValue(of.bad);
    expect(isUnsaved()).toBe(true);
    await outside(of.other());
    shows(of.otherText);
  });

  it("a parent that adopts at once and undoes on failure keeps the text", async () => {
    const gate = deferred<void>();
    const action: Action = async (next, details) => {
      setOutside(next);
      await gate.promise;
      act(() => setOutside(of.saved()));
      details.keepDraft("Not saved.");
    };
    render(<App of={of} action={action} />);
    enter();
    type(of.good);
    await leave();
    await act(async () => gate.resolve());
    await flushTasks(3);
    expect(field()).toHaveValue(of.good);
    expect(isUnsaved()).toBe(true);
  });
});

describe.each(cases.filter(({ name }) => !["TextField", "DateField"].includes(name)))(
  "$name: the whole Root is the field",
  (of) => {
    it("the focus on another part keeps the text", async () => {
      render(<App of={of} />);
      await keepBad(of);
      act(() => screen.getByTestId("inside").focus());
      await outside(of.other());
      expect(field()).toHaveValue(of.bad);
      await leave();
      shows(of.otherText);
    });
  },
);

it.runIf(hasTemporal)(
  "one date of a range alone: a value from elsewhere replaces it, null too",
  async () => {
    const of = cases.find(({ name }) => name === "DatePicker, a range")!;
    render(<App of={of} />);
    enter();
    type("");
    await leave();
    expect(isUnsaved()).toBe(true);
    await outside(null);
    const inputs = screen.getAllByRole<HTMLInputElement>("textbox");
    expect(inputs.map(({ value }) => value)).toEqual(["", ""]);
    expect(isUnsaved()).toBe(false);
    expect(error()).toBeNull();
  },
);

it("NumberField: the change channel hears no dismiss for the end", async () => {
  const change = vi.fn();
  const ui = (value: number) => (
    <Field.Root name="n" validate={(v) => (Number(v) > 10 ? "Ten at most." : null)}>
      <NumberField.Root locale="en-US" value={value} valueChangeAction={change}>
        <NumberField.Input aria-label="N" />
      </NumberField.Root>
      <button type="button" data-testid="elsewhere" />
    </Field.Root>
  );
  const { rerender } = render(ui(10));
  enter();
  act(() => void fireEvent.keyDown(field(), { key: "ArrowUp" }));
  await leave();
  expect(field()).toHaveValue("11");
  await act(async () => rerender(ui(3)));
  await flushTasks(2);
  expect(field()).toHaveValue("3");
  expect(change.mock.calls.map(([next, { reason }]) => [next, reason] as unknown)).toEqual([
    [11, "activate"],
  ]);
});

describe("Slider: a value that validate refused", () => {
  const thumb = () => screen.getByRole<HTMLInputElement>("slider");
  const root = () => screen.getByTestId("root");
  const change = vi.fn();
  const commit = vi.fn();
  const ui = (value: readonly number[], key = 0) => (
    <Field.Root name="v" validate={(v) => (Number(v) > 50 ? "Too loud." : null)}>
      <Slider.Root
        data-testid="root"
        data-key={key}
        value={value}
        valueChangeAction={change}
        valueCommitAction={commit}
      >
        <Slider.Track>
          <Slider.Thumb aria-label="V" />
        </Slider.Track>
      </Slider.Root>
    </Field.Root>
  );
  const move = async (to: number) => {
    act(() => thumb().focus());
    fireEvent.input(thumb(), { target: { value: String(to) } });
    act(() => void thumb().dispatchEvent(new Event("change", { bubbles: true })));
    await flushTasks(2);
  };

  it("stays for an equal value, and gives way to another one, without a dismiss", async () => {
    change.mockClear();
    commit.mockClear();
    const { rerender } = render(ui([20]));
    await move(80);
    expect(root()).toHaveAttribute("data-unsaved");
    await act(async () => rerender(ui([20], 1)));
    await flushTasks(2);
    expect(thumb()).toHaveValue("80");
    await act(async () => rerender(ui([30])));
    await flushTasks(2);
    expect(thumb()).toHaveValue("30");
    expect(root()).not.toHaveAttribute("data-unsaved");
    expect(commit).not.toHaveBeenCalled();
    expect(change.mock.calls.map(([, { reason }]) => reason as unknown)).toEqual(["activate"]);
  });

  it("not during a gesture, whose end leaves the value on the new one", async () => {
    const { rerender } = render(ui([20]));
    await move(80);
    act(() => thumb().focus());
    fireEvent.input(thumb(), { target: { value: "90" } });
    await act(async () => rerender(ui([30])));
    await flushTasks(2);
    expect(thumb()).toHaveValue("90");
    act(() => void thumb().dispatchEvent(new Event("change", { bubbles: true })));
    await flushTasks(2);
    expect(thumb()).toHaveValue("90");
    expect(root()).toHaveAttribute("data-unsaved");
    await act(async () => rerender(ui([40])));
    await flushTasks(2);
    expect(thumb()).toHaveValue("40");
  });
});
