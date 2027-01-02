// #382 probe: what a form reset does to a `required` control whose reset target is empty.
// Controlled mirror (`value={v} action={setV}`), mounted empty, given a value by the parent, then `form.reset()`.
// Copy to packages/ui/src/probe382/ and run:
//   pnpm --filter @funstack/ui exec vitest run --project jsdom --silent=false src/probe382
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { expect, test } from "vitest";
import { Harness } from "../__tests__/combobox-harness.js";
import { flushTasks } from "../__tests__/helpers.js";
import { Calendar } from "../calendar/index.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { TextField } from "../text-field/index.js";

type Log = string[];
const show = (v: unknown): string => (v === null ? "null" : Array.isArray(v) ? `[${v.join(",")}]` : String(v));

interface Case {
  name: string;
  empty: unknown;
  filled: unknown;
  /** `required` false: the comparison. */
  ui: (value: never, action: (next: unknown, details: { reason: string; valid?: boolean }) => void, required: boolean) => ReactNode;
}

const D = (iso: string) => Temporal.PlainDate.from(iso);

const cases: Case[] = [
  {
    name: "TextField (valueCommitAction)",
    empty: "",
    filled: "abc",
    ui: (v, a, r) => <TextField name="f" required={r} value={v} valueCommitAction={a} data-testid="el" />,
  },
  {
    name: "NumberField (valueCommitAction)",
    empty: null,
    filled: 5,
    ui: (v, a, r) => (
      <NumberField.Root name="f" required={r} value={v} valueCommitAction={a} data-testid="el" locale="en-US">
        <NumberField.Input aria-label="n" />
      </NumberField.Root>
    ),
  },
  {
    name: "NumberField (valueChangeAction, the step channel)",
    empty: null,
    filled: 5,
    ui: (v, a, r) => (
      <NumberField.Root name="f" required={r} value={v} valueChangeAction={a} data-testid="el" locale="en-US">
        <NumberField.Input aria-label="n" />
      </NumberField.Root>
    ),
  },
  {
    name: "DateField",
    empty: null,
    filled: D("2027-01-10"),
    ui: (v, a, r) => (
      <DateField.Root name="f" required={r} value={v} valueChangeAction={a} data-testid="el" locale="en-US">
        <DateField.Input aria-label="d" />
      </DateField.Root>
    ),
  },
  {
    name: "DatePicker",
    empty: null,
    filled: D("2027-01-10"),
    ui: (v, a, r) => (
      <DatePicker.Root name="f" required={r} value={v} valueChangeAction={a} data-testid="el" locale="en-US">
        <DatePicker.Input aria-label="d" />
        <DatePicker.Trigger>Open</DatePicker.Trigger>
        <DatePicker.Popup aria-label="d">
          <DatePicker.Calendar>
            <Calendar.Heading />
            <Calendar.Grid />
          </DatePicker.Calendar>
        </DatePicker.Popup>
      </DatePicker.Root>
    ),
  },
  {
    name: "OTPField (onValueChange)",
    empty: "",
    filled: "123",
    ui: (v, a, r) => (
      <OTPField.Root
        length={3}
        name="f"
        required={r}
        value={v}
        onValueChange={a as never}
        completeAction={(code: string, d: { reason: string }) => a(`complete:${code}`, d)}
        data-testid="el"
      >
        <OTPField.Input aria-label="c" />
      </OTPField.Root>
    ),
  },
  {
    name: "Select",
    empty: "",
    filled: "a",
    ui: (v, a, r) => (
      <Select.Root name="f" required={r} value={v} valueChangeAction={a} aria-label="s" data-testid="el">
        <Select.Option value="">Choose</Select.Option>
        <Select.Option value="a">A</Select.Option>
      </Select.Root>
    ),
  },
  {
    name: "RadioGroup",
    empty: null,
    filled: "a",
    ui: (v, a, r) => (
      <RadioGroup.Root name="f" required={r} value={v} valueChangeAction={a} aria-label="r" data-testid="el">
        <RadioGroup.Item value="a" aria-label="a" />
        <RadioGroup.Item value="b" aria-label="b" />
      </RadioGroup.Root>
    ),
  },
  {
    name: "CheckboxGroup",
    empty: [],
    filled: ["a"],
    ui: (v, a, r) => (
      <CheckboxGroup.Root name="f" required={r} value={v} valueChangeAction={a} data-testid="el">
        <CheckboxGroup.Item value="a" aria-label="a" />
        <CheckboxGroup.Item value="b" aria-label="b" />
      </CheckboxGroup.Root>
    ),
  },
  {
    name: "Checkbox",
    empty: false,
    filled: true,
    ui: (v, a, r) => <Checkbox name="f" required={r} checked={v} checkedChangeAction={a} aria-label="c" data-testid="el" />,
  },
  {
    name: "Combobox",
    empty: null,
    filled: "jp",
    ui: (v, a, r) => <Harness root={{ name: "f", required: r, value: v, valueChangeAction: a as never }} />,
  },
  {
    name: "MultiSelect",
    empty: [],
    filled: ["ham"],
    ui: (v, a, r) => (
      <MultiSelect.Root name="f" required={r} value={v} valueChangeAction={a}>
        <MultiSelect.Trigger data-testid="el" aria-label="m">
          <MultiSelect.Value>{({ value }) => value.join(",")}</MultiSelect.Value>
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
];

function Mirror({ c, required, log }: { c: Case; required: boolean; log: Log }) {
  const [value, setValue] = useState<unknown>(c.empty);
  return (
    <form data-testid="form">
      {c.ui(
        value as never,
        (next, details) => {
          log.push(`${show(next)} ${details.reason}${"valid" in details ? ` valid=${details.valid}` : ""}`);
          if (typeof next === "string" && next.startsWith("complete:")) return;
          setValue(next);
        },
        required,
      )}
      <output data-testid="parent">{show(value)}</output>
      <button type="button" data-testid="fill" onClick={() => setValue(c.filled)} />
    </form>
  );
}

const rows: string[] = [];
for (const c of cases) {
  for (const required of [true, false]) {
    test(`${c.name} required=${required}`, async () => {
      const log: Log = [];
      render(<Mirror c={c} required={required} log={log} />);
      await act(async () => screen.getByTestId("fill").click());
      await flushTasks(2);
      const before = log.splice(0);
      await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
      await flushTasks(3);
      const form = screen.getByTestId<HTMLFormElement>("form");
      const unsaved = form.querySelectorAll("[data-unsaved]").length;
      const visible = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")]
        .filter((el) => el.type !== "hidden")
        .map((el) => (el.type === "checkbox" || el.type === "radio" ? `${(el as HTMLInputElement).checked}` : `"${el.value}"`))
        .join(" ");
      const posted = [...new FormData(form).getAll("f")].join(",");
      rows.push(
        `${c.name} | required=${required} | calls at reset: ${log.join("; ") || "none"} | parent: ${screen.getByTestId("parent").textContent} | DOM: ${visible} | posts: "${posted}" | data-unsaved: ${unsaved}${before.length ? ` | (calls before reset: ${before.join("; ")})` : ""}`,
      );
      expect(true).toBe(true);
    });
  }
}
test("print", () => {
  console.log(rows.join("\n"));
});
