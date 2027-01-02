// A form reset to a target that the control refuses (#382, conventions 3.3.1 rule 10): the same for every
// form control. The target is the value, the action hears it with `details.valid` false, and the form
// looks new.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { Field } from "../field/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { TextField } from "../text-field/index.js";
import { Harness } from "./combobox-harness.js";
import { deferred, errorProbe, ErrorWatch, expectReported, flushTasks } from "./helpers.js";
import { hasTemporal } from "./temporal.js";

interface Details {
  readonly reason?: string;
  readonly valid?: boolean;
  readonly event?: Event;
  readonly reject: () => void;
  readonly keepDraft: (message?: string) => void;
}
type Action = (next: unknown, details: Details) => unknown;

interface Case {
  readonly name: string;
  /** The reset target: refused by `required`, or by the Field's `validate` (`refuses`). */
  readonly empty: unknown;
  readonly filled: unknown;
  readonly refuses?: string;
  /** Called by an event handler (no action): no `valid`. */
  readonly handler?: boolean;
  /** A commit control: an invalid value of the user's is not passed to its action. */
  readonly commits?: boolean;
  readonly ui: (value: any, action: any) => ReactNode;
}

const D = (iso: string) => Temporal.PlainDate.from(iso);
/** Only date rows read it, which do not run without `Temporal`. */
const RANGE = hasTemporal
  ? { start: D("2027-01-10"), end: D("2027-01-12") }
  : { start: null!, end: null! };

const allCases: readonly Case[] = [
  {
    name: "TextField",
    empty: "",
    filled: "abc",
    commits: true,
    ui: (value, action) => <TextField value={value} valueCommitAction={action} />,
  },
  {
    name: "NumberField valueCommitAction",
    empty: null,
    filled: 5,
    commits: true,
    ui: (value, action) => (
      <NumberField.Root locale="en-US" value={value} valueCommitAction={action}>
        <NumberField.Input />
      </NumberField.Root>
    ),
  },
  {
    name: "NumberField valueChangeAction",
    empty: null,
    filled: 5,
    ui: (value, action) => (
      <NumberField.Root locale="en-US" value={value} valueChangeAction={action}>
        <NumberField.Input />
      </NumberField.Root>
    ),
  },
  {
    name: "Slider valueCommitAction",
    empty: 0,
    filled: 5,
    refuses: "0",
    commits: true,
    ui: (value, action) => (
      <Slider.Root value={value} valueCommitAction={action}>
        <Slider.Track>
          <Slider.Thumb />
        </Slider.Track>
      </Slider.Root>
    ),
  },
  {
    name: "Slider valueChangeAction",
    empty: 0,
    filled: 5,
    refuses: "0",
    ui: (value, action) => (
      <Slider.Root value={value} valueChangeAction={action}>
        <Slider.Track>
          <Slider.Thumb />
        </Slider.Track>
      </Slider.Root>
    ),
  },
  {
    name: "DateField",
    empty: null,
    filled: RANGE.start,
    commits: true,
    ui: (value, action) => (
      <DateField.Root locale="en-US" value={value} valueChangeAction={action}>
        <DateField.Input />
      </DateField.Root>
    ),
  },
  {
    name: "DateField, a range",
    empty: null,
    filled: RANGE,
    commits: true,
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
        <DateField.Input range="end" aria-label="To" />
      </DateField.Root>
    ),
  },
  {
    name: "DatePicker",
    empty: null,
    filled: RANGE.start,
    commits: true,
    ui: (value, action) => (
      <DatePicker.Root locale="en-US" value={value} valueChangeAction={action}>
        <DatePicker.Input />
      </DatePicker.Root>
    ),
  },
  {
    name: "DatePicker, a range",
    empty: null,
    filled: RANGE,
    commits: true,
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
        <DatePicker.Input range="end" aria-label="To" />
      </DatePicker.Root>
    ),
  },
  {
    name: "Checkbox",
    empty: false,
    filled: true,
    ui: (value, action) => <Checkbox checked={value} checkedChangeAction={action} />,
  },
  {
    name: "Switch",
    empty: false,
    filled: true,
    ui: (value, action) => <Switch checked={value} checkedChangeAction={action} />,
  },
  {
    name: "RadioGroup",
    empty: null,
    filled: "a",
    ui: (value, action) => (
      <RadioGroup.Root value={value} valueChangeAction={action}>
        <RadioGroup.Item value="a" aria-label="a" />
        <RadioGroup.Item value="b" aria-label="b" />
      </RadioGroup.Root>
    ),
  },
  {
    name: "CheckboxGroup",
    empty: [],
    filled: ["a"],
    ui: (value, action) => (
      <CheckboxGroup.Root value={value} valueChangeAction={action}>
        <CheckboxGroup.Item value="a" aria-label="a" />
        <CheckboxGroup.Item value="b" aria-label="b" />
      </CheckboxGroup.Root>
    ),
  },
  {
    name: "Select",
    empty: "",
    filled: "a",
    ui: (value, action) => (
      <Select.Root value={value} valueChangeAction={action}>
        <Select.Option value="">Choose</Select.Option>
        <Select.Option value="a">A</Select.Option>
      </Select.Root>
    ),
  },
  {
    name: "MultiSelect",
    empty: [],
    filled: ["ham"],
    ui: (value, action) => (
      <MultiSelect.Root value={value} valueChangeAction={action}>
        <MultiSelect.Trigger>
          <MultiSelect.Value>{(state) => state.value.join(",")}</MultiSelect.Value>
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    name: "Listbox",
    empty: [],
    filled: ["ham"],
    ui: (value, action) => (
      <Listbox.Root selectionMode="multiple" value={value} valueChangeAction={action}>
        <Listbox.List>
          <Listbox.Option value="ham">Ham</Listbox.Option>
        </Listbox.List>
      </Listbox.Root>
    ),
  },
  {
    name: "Combobox",
    empty: null,
    filled: "jp",
    ui: (value, action) => <Harness root={{ value, valueChangeAction: action }} />,
  },
  {
    name: "OTPField onValueChange",
    empty: "",
    filled: "123",
    handler: true,
    ui: (value, action) => (
      <OTPField.Root length={3} value={value} onValueChange={action}>
        <OTPField.Input />
      </OTPField.Root>
    ),
  },
];
const cases = allCases.filter(({ name }) => hasTemporal || !name.startsWith("Date"));

const form = () => screen.getByTestId<HTMLFormElement>("form");
const error = () => screen.queryByTestId("error");
const reset = async () => {
  await act(async () => form().reset());
  await flushTasks(3);
};
const looksNew = () => {
  expect(form().querySelectorAll("[data-unsaved]")).toHaveLength(0);
  expect(form().querySelectorAll("[data-invalid], [aria-invalid=true]")).toHaveLength(0);
  expect(error()).toBeNull();
};
const posted = () => JSON.stringify([...new FormData(form())]);
const say = (value: unknown) => JSON.stringify(value);

let fill: (value: unknown) => void;
function App({ of, action }: { of: Case; action?: Action }) {
  const [value, setValue] = useState(of.empty);
  fill = setValue;
  const ranged = of.name.includes("range");
  return (
    <form data-testid="form">
      <Field.Root
        {...(!ranged && { name: "f" })}
        required={of.refuses === undefined}
        {...(of.refuses !== undefined && {
          validate: (next) => (next === of.refuses ? "Not this one." : null),
        })}
      >
        <Field.Label>F</Field.Label>
        {of.ui(value, (next: unknown, details: Details) =>
          (action ?? (() => setValue(next)))(next, details),
        )}
        <Field.Error data-testid="error" />
      </Field.Root>
      <output data-testid="parent">{say(value)}</output>
    </form>
  );
}
const parent = () => screen.getByTestId("parent").textContent;
async function mount(of: Case, action?: Action) {
  render(<App of={of} {...(action !== undefined && { action })} />);
  const empty = posted();
  await act(async () => fill(of.filled));
  await flushTasks(2);
  expect(posted()).not.toBe(empty);
  return empty;
}

describe.each(cases)("$name: a reset to a value it refuses", (of) => {
  it("the parent hears it and adopts it; nothing is unsaved and no error shows", async () => {
    const heard = vi.fn();
    const empty = await mount(of, (next, details) => {
      heard(details.valid, details.reason, details.event?.type);
      fill(next);
    });
    await reset();
    expect(heard.mock.calls).toEqual([[of.handler ? undefined : false, "platform", "reset"]]);
    expect(parent()).toBe(say(of.empty));
    expect(posted()).toBe(empty);
    looksNew();
  });

  it.runIf(of.handler !== true)("details.reject() shows the saved value again", async () => {
    await mount(of, (_next, details) => details.reject());
    const filled = posted();
    await reset();
    expect(parent()).toBe(say(of.filled));
    expect(posted()).toBe(filled);
    expect(form().querySelectorAll("[data-unsaved]")).toHaveLength(0);
  });

  it.runIf(of.handler !== true)("a reset while a save runs: the target is the value", async () => {
    const gate = deferred<void>();
    const calls: unknown[] = [];
    const empty = await mount(of, async (next, details) => {
      calls.push(details.valid);
      if (calls.length === 1) await gate.promise;
      act(() => fill(next));
    });
    await reset();
    await reset();
    await act(async () => gate.resolve());
    await flushTasks(3);
    expect(calls).toEqual([false]);
    expect(posted()).toBe(empty);
    expect(parent()).toBe(say(of.empty));
    looksNew();
  });
});

describe("commit controls: what an action can do with an invalid target", () => {
  const commits = cases.filter(({ commits: does, name }) => does && !name.startsWith("Slider"));
  it.each(commits)("$name: keepDraft() leaves the target on screen, unsaved", async (of) => {
    const empty = await mount(of, (_next, details) => details.keepDraft("Needed."));
    await reset();
    expect(parent()).toBe(say(of.filled));
    expect(posted()).toBe(empty);
    expect(form().querySelector("[data-unsaved]")).not.toBeNull();
    expect(error()).toHaveTextContent("Needed.");
  });

  it.each(commits)("$name: a save that fails is reported and stays unsaved", async (of) => {
    const errors = errorProbe();
    render(
      <ErrorWatch probe={errors}>
        <App of={of} action={() => Promise.reject(new Error("required"))} />
      </ErrorWatch>,
    );
    const empty = posted();
    await act(async () => fill(of.filled));
    await flushTasks(2);
    await reset();
    expectReported(errors, expect.objectContaining({ message: "required" }));
    expect(posted()).toBe(empty);
    expect(form().querySelector("[data-unsaved]")).not.toBeNull();
  });

  it.each(commits)("$name: a cancelled reset does nothing", async (of) => {
    const action = vi.fn();
    await mount(of, action);
    form().addEventListener("reset", (event) => event.preventDefault(), { once: true });
    await reset();
    expect(action).not.toHaveBeenCalled();
    expect(parent()).toBe(say(of.filled));
  });

  it.each(commits)("$name: an error of the user's is gone after a reset", async (of) => {
    // The target is the value: nothing to tell.
    const action = vi.fn();
    render(<App of={of} action={action} />);
    const input = form().querySelector("input")!;
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "x" } });
    fireEvent.change(input, { target: { value: "" } });
    act(() => input.blur());
    act(() => void form().reportValidity());
    await flushTasks(2);
    await reset();
    expect(action.mock.calls.filter(([, d]) => d.reason === "platform")).toEqual([]);
    looksNew();
  });
});

it("uncontrolled, without an action: the target is the value", async () => {
  render(
    <form data-testid="form">
      <Field.Root name="t" required>
        <Field.Label>T</Field.Label>
        <TextField data-testid="el" />
        <Field.Error data-testid="error" />
      </Field.Root>
    </form>,
  );
  const el = screen.getByTestId("el");
  act(() => el.focus());
  fireEvent.change(el, { target: { value: "Plan" } });
  act(() => el.blur());
  await flushTasks(2);
  await reset();
  expect(el).toHaveValue("");
  looksNew();
});
