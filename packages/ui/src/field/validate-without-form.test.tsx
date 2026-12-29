// What a Field's `validate` receives outside a <form> (field-form.md 2.1, #329): the same value and the
// same entries as in a form that holds only this Field, for every control a Field supports. Files and a native multiple select are in
// late-commit.browser.test.tsx: jsdom's own FormData differs there.
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { flushTasks, setupUser } from "../__tests__/helpers.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

type Seen = readonly [value: string, entries: readonly (readonly [string, unknown])[]];

const letters = ["a", "b", "c"];
const click = (role: string, name: string) =>
  setupUser().click(screen.getByRole(role, { name, hidden: true }));

interface Row {
  readonly name: string;
  readonly ui: ReactNode;
  readonly edit?: () => Promise<unknown>;
  /** The first value `validate` gets, and the last. */
  readonly first: string;
  readonly last?: string;
  /** Entries under the Field's name at the end. */
  readonly all?: readonly string[];
}

const rows: readonly Row[] = [
  {
    name: "Field.Control",
    ui: <Field.Control defaultValue="Plan" />,
    edit: () => setupUser().type(screen.getByRole("textbox"), "s"),
    first: "Plan",
    last: "Plans",
  },
  {
    name: "Field.Control, textarea",
    ui: <Field.Control defaultValue={"a\nb"} render={<textarea />} />,
    first: "a\nb",
  },
  {
    name: "Field.Control, disabled",
    ui: <Field.Control defaultValue="Plan" disabled />,
    first: "",
    all: [],
  },
  {
    name: "TextField",
    ui: <TextField defaultValue="Plan" />,
    edit: () => setupUser().type(screen.getByRole("textbox"), "s"),
    first: "Plan",
    last: "Plans",
  },
  {
    name: "NumberField",
    ui: (
      <NumberField.Root locale="de-DE" defaultValue={1234.5}>
        <NumberField.Input />
      </NumberField.Root>
    ),
    first: "1234.5",
  },
  {
    name: "Slider with two thumbs",
    ui: (
      <Slider.Root defaultValue={[20, 80]}>
        <Slider.Track>
          <Slider.Thumb index={0} aria-label="low" />
          <Slider.Thumb index={1} aria-label="high" />
        </Slider.Track>
      </Slider.Root>
    ),
    edit: async () =>
      act(() => {
        const thumb = screen.getByRole("slider", { name: "high" });
        fireEvent.change(thumb, { target: { value: "90" } });
        fireEvent(thumb, new Event("change", { bubbles: true }));
      }),
    first: "20",
    all: ["20", "90"],
  },
  {
    name: "OTPField",
    ui: (
      <OTPField.Root length={4} defaultValue="12">
        <OTPField.Input />
      </OTPField.Root>
    ),
    first: "12",
  },
  {
    name: "Checkbox",
    ui: <Checkbox aria-label="x" value="yes" defaultChecked />,
    edit: () => click("checkbox", "x"),
    first: "yes",
    last: "",
    all: [],
  },
  { name: "Switch", ui: <Switch aria-label="x" defaultChecked />, first: "on" },
  {
    name: "CheckboxGroup",
    ui: (
      <CheckboxGroup.Root defaultValue={["a", "c"]}>
        {letters.map((v) => (
          <CheckboxGroup.Item key={v} value={v} aria-label={v} />
        ))}
      </CheckboxGroup.Root>
    ),
    edit: () => click("checkbox", "b"),
    first: "a",
    all: ["a", "b", "c"],
  },
  {
    name: "RadioGroup",
    ui: (
      <RadioGroup.Root defaultValue="a">
        {letters.map((v) => (
          <RadioGroup.Item key={v} value={v} aria-label={v} />
        ))}
      </RadioGroup.Root>
    ),
    edit: () => click("radio", "b"),
    first: "a",
    last: "b",
  },
  {
    name: "Select",
    ui: (
      <Select.Root defaultValue="b">
        {letters.map((v) => (
          <Select.Option key={v} value={v}>
            {v}
          </Select.Option>
        ))}
      </Select.Root>
    ),
    edit: () => setupUser().selectOptions(screen.getByRole("combobox"), "c"),
    first: "b",
    last: "c",
  },
  {
    name: "MultiSelect",
    ui: (
      <MultiSelect.Root required defaultValue={["a", "b"]}>
        <MultiSelect.Trigger>
          <MultiSelect.Value />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            {letters.map((v) => (
              <MultiSelect.Option key={v} value={v}>
                {v}
              </MultiSelect.Option>
            ))}
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    first: "a",
    all: ["a", "b"],
  },
  {
    name: "Combobox",
    ui: (
      <Combobox.Root defaultValue="b">
        <Combobox.Input />
        <Combobox.Popup>
          <Combobox.List>
            <Combobox.Option value="b">Bee</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    first: "b",
  },
  {
    name: "Listbox",
    ui: (
      <Listbox.Root selectionMode="multiple" defaultValue={["b", "c"]}>
        <Listbox.List>
          {letters.map((v) => (
            <Listbox.Option key={v} value={v}>
              {v}
            </Listbox.Option>
          ))}
        </Listbox.List>
      </Listbox.Root>
    ),
    edit: () => click("option", "a"),
    first: "b",
  },
];

async function record(Wrap: "form" | "div", { ui, edit }: Row): Promise<Seen[]> {
  const seen: Seen[] = [];
  const view = render(
    <Wrap>
      <Field.Root
        name="n"
        validate={(value, formData) => {
          seen.push([value, [...formData]]);
          return null;
        }}
      >
        <Field.Label>N</Field.Label>
        {ui}
      </Field.Root>
    </Wrap>,
  );
  await flushTasks(2);
  await edit?.();
  await flushTasks(3);
  view.unmount();
  return seen;
}

describe("`validate` outside a form", () => {
  it.each(rows)("$name: as in a form", async (row) => {
    const outside = await record("div", row);
    const inside = await record("form", row);
    expect(outside).toEqual(inside);
    expect(outside[0]![0]).toBe(row.first);
    const last = outside.at(-1)!;
    if (row.last !== undefined) expect(last[0]).toBe(row.last);
    if (row.all !== undefined) expect(last[1]).toEqual(row.all.map((v) => ["n", v]));
  });

  it("a rule on the text lets a valid text be saved", async () => {
    const save = vi.fn();
    render(
      <Field.Root name="title" validate={(v) => (v.length < 3 ? "At least 3." : null)}>
        <Field.Label>Title</Field.Label>
        <TextField defaultValue="Plan" valueCommitAction={(next) => save(next)} />
        <Field.Error data-testid="error" />
      </Field.Root>,
    );
    const user = setupUser();
    await user.clear(screen.getByRole("textbox"));
    await user.keyboard("Hi{Enter}");
    await flushTasks(2);
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByTestId("error")).toHaveTextContent("At least 3.");
    await user.keyboard("llo{Enter}");
    await flushTasks(2);
    expect(save.mock.calls).toEqual([["Hillo"]]);
    expect(screen.queryByTestId("error")).toBeNull();
  });

  it("a function `render` that drops the ref: the control's own entries", async () => {
    const validate = vi.fn((_value: string) => null);
    render(
      <Field.Root name="n" validate={validate} render={({ children }) => <p>{children}</p>}>
        <Field.Label>N</Field.Label>
        <TextField defaultValue="Plan" />
      </Field.Root>,
    );
    await flushTasks(2);
    expect(validate.mock.calls.at(-1)![0]).toBe("Plan");
  });
});
