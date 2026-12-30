// A server error blocks only the values it is about (design/components/field-form.md 3.4): any edit
// in the form lets the next submission through, while the message stays until its own Field is
// edited or the next result arrives.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useActionState, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { deferred, flushMicrotasks, setupUser, silenceErrors } from "../__tests__/helpers.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Field } from "../field/index.js";
import type { FieldValidate } from "../field/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { TextField } from "../text-field/index.js";
import { Form } from "./index.js";
import type { FormErrors } from "./index.js";

interface Result {
  readonly errors?: FormErrors;
}
const bad = () => ({ errors: { service: "Only Dr. Tanaka does X-rays" } }) satisfies Result;

const service = () => screen.getByTestId<HTMLInputElement>("service");
const doctor = () => screen.getByTestId<HTMLInputElement>("doctor");
const error = () => screen.queryByTestId("service-error");
const save = () => screen.getByRole("button", { name: "Save" });

function TextControl({
  name,
  validate,
  required,
}: {
  name: string;
  validate?: FieldValidate;
  required?: boolean;
}) {
  return (
    <Field.Root name={name} validate={validate} required={required}>
      <Field.Label>{name}</Field.Label>
      <Field.Control data-testid={name} />
      <Field.Error data-testid={`${name}-error`} />
    </Field.Root>
  );
}

/** `useActionState` with `run`; the "service" Field is last, so its focus is not the default. */
function useForm(run: (formData: FormData) => Promise<Result>) {
  return useActionState((_prev: Result, formData: FormData) => run(formData), {});
}

function Fixture({
  run,
  children = <TextControl name="doctor" />,
  rule,
}: {
  run: (formData: FormData) => Promise<Result>;
  children?: ReactNode;
  rule?: FieldValidate;
}) {
  const [state, action] = useForm(run);
  return (
    <Form.Root action={action} errors={state.errors} data-testid="form">
      {children}
      <TextControl name="service" validate={rule} />
      <button>Save</button>
      <button type="reset">Reset</button>
    </Form.Root>
  );
}

const refuse = () => vi.fn(async (_formData: FormData): Promise<Result> => bad());

/** The message is there and blocks a submission of the same values. */
async function submitRefused(run: ReturnType<typeof refuse>): Promise<void> {
  const user = setupUser();
  await user.click(save());
  await flushMicrotasks();
  expectBlocks();
  const calls = run.mock.calls.length;
  await user.click(save());
  await flushMicrotasks();
  expect(run).toHaveBeenCalledTimes(calls);
}

function expectBlocks(): void {
  expect(error()).toHaveTextContent("Only Dr. Tanaka does X-rays");
  expect(service().validity.customError).toBe(true);
  expect(document.activeElement).toBe(service());
}

function expectReleased(): void {
  expect(service().validationMessage).toBe("");
  expect(error()).toHaveTextContent("Only Dr. Tanaka does X-rays");
  expect(service()).toHaveAttribute("aria-invalid", "true");
  expect(service()).toHaveAttribute("data-invalid", "");
}

describe("a server error after an edit elsewhere in the form", () => {
  it("does not block, stays visible, and blocks and focuses again when it comes back", async () => {
    const run = refuse();
    render(<Fixture run={run} />);
    const user = setupUser();
    await submitRefused(run);
    await user.type(doctor(), "Sato");
    expectReleased();
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
    expectBlocks();
    // Again for the values just sent.
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("Enter in the edited field submits", async () => {
    const run = refuse();
    render(<Fixture run={run} />);
    await submitRefused(run);
    await setupUser().type(doctor(), "Sato{Enter}");
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("the errors of every other Field stop blocking too; an edit of the own Field hides its message", async () => {
    const run = vi.fn(async () => ({
      errors: { ...bad().errors, doctor: "Unknown", room: "Full" },
    }));
    render(
      <Fixture run={run}>
        <TextControl name="doctor" />
        <TextControl name="room" />
      </Fixture>,
    );
    const user = setupUser();
    await user.click(save());
    await flushMicrotasks();
    expect(document.activeElement).toBe(doctor());
    await user.type(doctor(), "T");
    expect(screen.queryByTestId("doctor-error")).toBeNull();
    expect(screen.getByTestId("room-error")).toHaveTextContent("Full");
    expectReleased();
    await user.type(service(), "x");
    expect(error()).toBeNull();
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("the next result without the error removes the message", async () => {
    const run = refuse();
    render(<Fixture run={run} />);
    await submitRefused(run);
    const user = setupUser();
    run.mockResolvedValue({ errors: { doctor: "Off duty" } });
    await user.type(doctor(), "Sato");
    await user.click(save());
    await flushMicrotasks();
    expect(error()).toBeNull();
    expect(service()).toHaveAttribute("aria-invalid", "false");
    expect(document.activeElement).toBe(doctor());
  });

  it("native constraints and `validate` still block, and say why first", async () => {
    const run = refuse();
    const rule: FieldValidate = (_value, data) =>
      data.get("doctor") === "nobody" ? "Pick a doctor first" : null;
    render(<Fixture run={run} rule={rule} />);
    await submitRefused(run);
    const user = setupUser();
    await user.type(doctor(), "nobody");
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(1);
    expect(error()).toHaveTextContent("Pick a doctor first Only Dr. Tanaka does X-rays");
    expect(document.activeElement).toBe(service());
    await user.type(doctor(), "x");
    expectReleased();
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("a reset of the form lets the next submission through", async () => {
    const run = refuse();
    render(<Fixture run={run} />);
    await submitRefused(run);
    const user = setupUser();
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await flushMicrotasks(3);
    expectReleased();
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("an edit while the submission runs counts: its result does not block", async () => {
    const first = deferred<Result>();
    const run = vi.fn((_formData: FormData) => first.promise);
    render(<Fixture run={run} />);
    const user = setupUser();
    await user.click(save());
    await act(async () => {
      fireEvent.input(doctor(), { target: { value: "Tanaka" } });
    });
    await act(async () => first.resolve(bad()));
    await flushMicrotasks();
    expect(document.activeElement).toBe(service());
    expectReleased();
    run.mockResolvedValue({});
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("stays released when the next submission fails: the user can try again", async () => {
    const console = silenceErrors();
    const run = refuse();
    function App() {
      const [errors, setErrors] = useState<FormErrors>();
      return (
        <ActionErrorProvider onError={() => {}}>
          <Form.Root
            errors={errors}
            action={async (data) => setErrors((await run(data)).errors)}
            data-testid="form"
          >
            <TextControl name="doctor" />
            <TextControl name="service" />
            <button>Save</button>
          </Form.Root>
        </ActionErrorProvider>
      );
    }
    render(<App />);
    await submitRefused(run);
    const user = setupUser();
    await user.type(doctor(), "Sato");
    run.mockRejectedValueOnce(new Error("offline"));
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
    expectReleased();
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(3);
    expectBlocks();
    console.mockRestore();
  });

  it("a repeat of the submission that went through is ignored while it runs", async () => {
    const run = refuse();
    render(<Fixture run={run} />);
    await submitRefused(run);
    const user = setupUser();
    await user.type(doctor(), "Sato");
    const second = deferred<Result>();
    run.mockReturnValueOnce(second.promise);
    await user.click(save());
    await user.click(save());
    await act(async () => second.resolve(bad()));
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
    expectBlocks();
  });

  it("a refusal message (`keepDraft`) of another control is not touched", async () => {
    const run = refuse();
    render(
      <Fixture run={run}>
        <TextControl name="doctor" />
        <Field.Root name="note">
          <Field.Label>Note</Field.Label>
          <TextField
            defaultValue=""
            data-testid="note"
            valueCommitAction={async (_next, details) => details.keepDraft("Too long")}
          />
          <Field.Error data-testid="note-error" />
        </Field.Root>
      </Fixture>,
    );
    const user = setupUser();
    await user.type(screen.getByTestId("note"), "long{Tab}");
    await flushMicrotasks();
    expect(screen.getByTestId("note-error")).toHaveTextContent("Too long");
    await user.type(doctor(), "Sato");
    expect(screen.getByTestId("note-error")).toHaveTextContent("Too long");
    expect(screen.getByTestId("note")).toHaveAttribute("data-unsaved", "");
  });
});

describe("a value that changed with no event", () => {
  function Programmatic({ run, atMount }: { run: ReturnType<typeof refuse>; atMount?: boolean }) {
    const [state, action] = useActionState(
      (_prev: Result, data: FormData) => run(data),
      atMount ? bad() : {},
    );
    const [value, setValue] = useState("Sato");
    return (
      <Form.Root action={action} errors={state.errors}>
        <input name="doctor" value={value} onChange={() => {}} data-testid="doctor" />
        <button type="button" onClick={() => setValue("Tanaka")}>
          Any doctor
        </button>
        <button type="button" onClick={() => setValue("Sato")}>
          Undo
        </button>
        <TextControl name="service" />
        <button>Save</button>
      </Form.Root>
    );
  }

  it.each([false, true])("lets the submission through (errors at mount: %s)", async (atMount) => {
    const run = refuse();
    render(<Programmatic run={run} atMount={atMount} />);
    await flushMicrotasks();
    const user = setupUser();
    if (!atMount) await submitRefused(run);
    const calls = run.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "Any doctor" }));
    // Back to the values that the error is about: it blocks.
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await user.click(save());
    expect(run).toHaveBeenCalledTimes(calls);
    await user.click(screen.getByRole("button", { name: "Any doctor" }));
    await user.click(save());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(calls + 1);
    expect(run.mock.lastCall![0].get("doctor")).toBe("Tanaka");
    expectBlocks();
  });
});

type User = ReturnType<typeof setupUser>;
const byRole = (role: string, name?: string) => screen.getByRole(role, name ? { name } : {});
const OPTIONS = ["a", "b"];

/** `named`: posts a value. Each edit is one the user makes. */
const CONTROLS: Record<string, [ui: (name?: string) => ReactNode, edit: (user: User) => unknown]> =
  {
    Checkbox: [
      (name) => <Checkbox name={name} aria-label="c" />,
      (user) => user.click(byRole("checkbox")),
    ],
    Switch: [
      (name) => <Switch name={name} aria-label="c" />,
      (user) => user.click(byRole("switch")),
    ],
    RadioGroup: [
      (name) => (
        <RadioGroup.Root name={name} defaultValue="a" aria-label="c">
          {OPTIONS.map((v) => (
            <RadioGroup.Item key={v} value={v} aria-label={v} />
          ))}
        </RadioGroup.Root>
      ),
      (user) => user.click(byRole("radio", "b")),
    ],
    CheckboxGroup: [
      (name) => (
        <CheckboxGroup.Root name={name} aria-label="c">
          {OPTIONS.map((v) => (
            <CheckboxGroup.Item key={v} value={v} aria-label={v} />
          ))}
        </CheckboxGroup.Root>
      ),
      (user) => user.click(byRole("checkbox", "b")),
    ],
    Select: [
      (name) => (
        <Select.Root name={name} defaultValue="a">
          <Select.Trigger aria-label="c">
            {OPTIONS.map((v) => (
              <Select.Option key={v} value={v}>
                {v}
              </Select.Option>
            ))}
          </Select.Trigger>
        </Select.Root>
      ),
      (user) => user.selectOptions(byRole("combobox"), "b"),
    ],
    Listbox: [
      (name) => (
        <Listbox.Root name={name}>
          <Listbox.List aria-label="c">
            {OPTIONS.map((v) => (
              <Listbox.Option key={v} value={v}>
                {v}
              </Listbox.Option>
            ))}
          </Listbox.List>
        </Listbox.Root>
      ),
      (user) => user.click(byRole("option", "b")),
    ],
    MultiSelect: [
      (name) => (
        <MultiSelect.Root name={name} defaultOpen>
          <MultiSelect.Trigger aria-label="c">c</MultiSelect.Trigger>
          <MultiSelect.Popup>
            <MultiSelect.List>
              {OPTIONS.map((v) => (
                <MultiSelect.Option key={v} value={v}>
                  {v}
                </MultiSelect.Option>
              ))}
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>
      ),
      (user) => user.click(byRole("option", "b")),
    ],
    Combobox: [
      (name) => (
        <Combobox.Root name={name} defaultOpen>
          <Combobox.Input aria-label="c" />
          <Combobox.Popup>
            <Combobox.List>
              {OPTIONS.map((v) => (
                <Combobox.Option key={v} value={v}>
                  {v}
                </Combobox.Option>
              ))}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      ),
      (user) => user.click(byRole("option", "b")),
    ],
    Slider: [
      // Vertical, ArrowRight: the library's own step, with no `input` event (slider.md 4.2).
      (name) => (
        <Slider.Root name={name} defaultValue={5} orientation="vertical">
          <Slider.Track>
            <Slider.Thumb aria-label="c" />
          </Slider.Track>
        </Slider.Root>
      ),
      () => act(async () => void fireEvent.keyDown(byRole("slider"), { key: "ArrowRight" })),
    ],
    NumberField: [
      (name) => (
        <NumberField.Root name={name} defaultValue={5}>
          <NumberField.Input aria-label="c" />
        </NumberField.Root>
      ),
      () => act(async () => void fireEvent.keyDown(byRole("textbox", "c"), { key: "ArrowUp" })),
    ],
    OTPField: [
      (name) => (
        <OTPField.Root name={name} length={1}>
          <OTPField.Input aria-label="c" />
        </OTPField.Root>
      ),
      (user) => user.type(byRole("textbox", "c"), "1"),
    ],
    TextField: [
      (name) => <TextField name={name} defaultValue="" aria-label="c" />,
      (user) => user.type(byRole("textbox", "c"), "x"),
    ],
  };

describe.each(Object.entries(CONTROLS))("an edit of a %s", (_name, [ui, edit]) => {
  it.each(["with a name", "without a name", "in a Field"])("%s releases the error", async (how) => {
    // A missing name or label only means a warning here.
    const console = silenceErrors();
    const run = refuse();
    const control = ui(how === "with a name" ? "other" : undefined);
    render(
      <Fixture run={run}>
        {how === "in a Field" ? <Field.Root name="other">{control}</Field.Root> : control}
      </Fixture>,
    );
    await submitRefused(run);
    await edit(setupUser());
    await flushMicrotasks();
    expectReleased();
    await act(async () => save().click());
    await flushMicrotasks();
    expect(run).toHaveBeenCalledTimes(2);
    expectBlocks();
    console.mockRestore();
  });
});

describe.each([
  ["Dialog", Dialog],
  ["Drawer", Drawer],
] as const)("%s.Form around a Form.Root", (_name, Part) => {
  it("a server error blocks until an edit elsewhere", async () => {
    const run = refuse();
    function App() {
      const [state, action] = useForm(run);
      return (
        <Part.Root defaultOpen>
          <Part.Popup aria-label="Visit">
            <Part.Form render={<Form.Root errors={state.errors} />} action={action}>
              <TextControl name="doctor" />
              <TextControl name="service" />
              <button>Save</button>
            </Part.Form>
          </Part.Popup>
        </Part.Root>
      );
    }
    render(<App />);
    await submitRefused(run);
    const user = setupUser();
    await user.type(doctor(), "Tanaka");
    expectReleased();
    run.mockResolvedValue({});
    await user.click(save());
    await flushMicrotasks(3);
    expect(run).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
