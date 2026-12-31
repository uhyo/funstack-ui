// At a submission `validate` has judged the values that are posted, whoever changed them
// (field-form.md 2.1, #349): the app's state, a reset, a ref, another field.
import { act, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { flushSync } from "react-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import { flushTasks, setupUser } from "../__tests__/helpers.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Form } from "../form/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

const posted = vi.fn<(entries: string) => void>();
beforeEach(() => posted.mockReset());

const text = (data: FormData) =>
  [...data].map(([key, value]) => `${key}=${String(value)}`).join("&");

/** The two kinds of form; each calls `posted` with the entries of a submission. */
const FORMS = {
  form: ({ children }: { readonly children: ReactNode }) => (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        posted(text(new FormData(event.currentTarget)));
      }}
    >
      {children}
    </form>
  ),
  "Form.Root": ({ children }: { readonly children: ReactNode }) => (
    <Form.Root autoReset={false} action={(data: FormData) => posted(text(data))}>
      {children}
    </Form.Root>
  ),
};
const KINDS = Object.keys(FORMS) as (keyof typeof FORMS)[];

const press = async (name: string) => {
  await setupUser().click(screen.getByText(name));
  await flushTasks(2);
};
const error = () => screen.queryByTestId("error")?.textContent ?? null;

const options = ["good", "bad"];
/** Each control with the value of the app; `bad` is the refused one. */
const CONTROLS: Record<string, (bad: boolean) => ReactNode> = {
  "Field.Control": (bad) => <Field.Control value={bad ? "bad" : "good"} onChange={() => {}} />,
  "a <textarea>": (bad) => (
    <Field.Control value={bad ? "bad" : "good"} onChange={() => {}} render={<textarea />} />
  ),
  "a <select>": (bad) => (
    <Field.Control
      value={bad ? "bad" : "good"}
      onChange={() => {}}
      render={
        <select>
          <option>good</option>
          <option>bad</option>
        </select>
      }
    />
  ),
  "a native checkbox": (bad) => (
    <Field.Control
      checked={bad}
      onChange={() => {}}
      render={<input type="checkbox" value="bad" />}
    />
  ),
  TextField: (bad) => <TextField value={bad ? "bad" : "good"} />,
  NumberField: (bad) => (
    <NumberField.Root value={bad ? 13 : 1}>
      <NumberField.Input />
    </NumberField.Root>
  ),
  Slider: (bad) => (
    <Slider.Root value={bad ? 13 : 1}>
      <Slider.Track>
        <Slider.Thumb />
      </Slider.Track>
    </Slider.Root>
  ),
  Checkbox: (bad) => <Checkbox value="bad" checked={bad} />,
  Switch: (bad) => <Switch value="bad" checked={bad} />,
  CheckboxGroup: (bad) => (
    <CheckboxGroup.Root value={bad ? ["bad"] : ["good"]}>
      {options.map((v) => (
        <CheckboxGroup.Item key={v} value={v} aria-label={v} />
      ))}
    </CheckboxGroup.Root>
  ),
  RadioGroup: (bad) => (
    <RadioGroup.Root value={bad ? "bad" : "good"}>
      {options.map((v) => (
        <RadioGroup.Item key={v} value={v} aria-label={v} />
      ))}
    </RadioGroup.Root>
  ),
  Select: (bad) => (
    <Select.Root value={bad ? "bad" : "good"}>
      {options.map((v) => (
        <Select.Option key={v} value={v}>
          {v}
        </Select.Option>
      ))}
    </Select.Root>
  ),
  MultiSelect: (bad) => (
    <MultiSelect.Root value={bad ? ["bad"] : ["good"]}>
      <MultiSelect.Trigger>
        <MultiSelect.Value />
      </MultiSelect.Trigger>
      <MultiSelect.Popup>
        <MultiSelect.List>
          {options.map((v) => (
            <MultiSelect.Option key={v} value={v}>
              {v}
            </MultiSelect.Option>
          ))}
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  ),
  Combobox: (bad) => (
    <Combobox.Root value={bad ? "bad" : "good"}>
      <Combobox.Input />
      <Combobox.Popup>
        <Combobox.List>
          {options.map((v) => (
            <Combobox.Option key={v} value={v}>
              {v}
            </Combobox.Option>
          ))}
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  ),
  Listbox: (bad) => (
    <Listbox.Root value={bad ? "bad" : "good"}>
      <Listbox.List>
        {options.map((v) => (
          <Listbox.Option key={v} value={v}>
            {v}
          </Listbox.Option>
        ))}
      </Listbox.List>
    </Listbox.Root>
  ),
};

const rule = (value: string) => (value === "bad" || value === "13" ? "Refused" : null);

describe.each(KINDS)("in a %s", (kind) => {
  const Wrap = FORMS[kind];

  it.each(Object.keys(CONTROLS))(
    "%s: the app sets a refused value, then a good one",
    async (name) => {
      function App() {
        const [bad, setBad] = useState(false);
        return (
          <Wrap>
            <Field.Root name="a" validate={rule}>
              <Field.Label>A</Field.Label>
              {CONTROLS[name]!(bad)}
              <Field.Error data-testid="error" />
            </Field.Root>
            <button type="button" onClick={() => setBad(!bad)}>
              Load
            </button>
            <button type="submit">Save</button>
          </Wrap>
        );
      }
      render(<App />);
      await flushTasks(2);
      await press("Load");
      expect(error()).toBeNull();
      await press("Save");
      expect(posted).not.toHaveBeenCalled();
      expect(error()).toBe("Refused");
      await press("Load");
      await press("Save");
      expect(posted).toHaveBeenCalledTimes(1);
      expect(posted.mock.calls[0]![0]).not.toMatch(/bad|13/);
      expect(error()).toBeNull();
    },
  );

  /** An uncontrolled input that starts with `start`, and what the app does with it. */
  function setup(
    start: string,
    extra: (input: RefObject<HTMLInputElement | null>) => ReactNode,
    props: { readonly noError?: boolean; readonly readOnly?: boolean } = {},
  ) {
    function App() {
      const input = useRef<HTMLInputElement>(null);
      return (
        <Wrap>
          <Field.Root name="a" validate={rule} readOnly={props.readOnly}>
            <Field.Control aria-label="A" ref={input} defaultValue={start} />
            {!props.noError && <Field.Error data-testid="error" />}
          </Field.Root>
          {extra(input)}
          <button type="submit">Save</button>
        </Wrap>
      );
    }
    render(<App />);
  }
  const write = (value: string) => (input: RefObject<HTMLInputElement | null>) => (
    <button type="button" onClick={() => (input.current!.value = value)}>
      Write
    </button>
  );

  it("a value written through a ref, submitted with Enter: focus stays in the field", async () => {
    setup("good", write("bad"));
    await press("Write");
    act(() => screen.getByLabelText("A").focus());
    await setupUser().keyboard("{Enter}");
    await flushTasks(2);
    expect(posted).not.toHaveBeenCalled();
    expect(error()).toBe("Refused");
    expect(screen.getByLabelText("A")).toHaveFocus();
  });

  it("the refused value is replaced through a ref: the next submission posts it", async () => {
    setup("bad", write("good"));
    await press("Save");
    expect(error()).toBe("Refused");
    await press("Write");
    await press("Save");
    expect(posted.mock.calls).toEqual([["a=good"]]);
    expect(error()).toBeNull();
  });

  it("a reset to a refused value, submitted in the same event", async () => {
    setup("bad", (input) => (
      <button
        type="button"
        onClick={() => {
          input.current!.form!.reset();
          input.current!.form!.requestSubmit();
        }}
      >
        Reset
      </button>
    ));
    const user = setupUser();
    await user.clear(screen.getByLabelText("A"));
    await user.type(screen.getByLabelText("A"), "good");
    await press("Reset");
    expect(posted).not.toHaveBeenCalled();
    expect(error()).toBe("Refused");
  });

  it("the click handler of the submit button writes the value", async () => {
    setup("good", (input) => (
      <button type="submit" onClick={() => (input.current!.value = "bad")}>
        Fill and save
      </button>
    ));
    await press("Fill and save");
    expect(posted).not.toHaveBeenCalled();
    expect(error()).toBe("Refused");
  });

  it.each(["ref", "state"] as const)(
    "the click handler of the submit button corrects a refused value: %s",
    async (how) => {
      function App() {
        const [value, setValue] = useState("bad");
        const input = useRef<HTMLInputElement>(null);
        return (
          <Wrap>
            <Field.Root name="a" validate={rule}>
              {how === "ref" ? (
                <Field.Control ref={input} defaultValue="bad" />
              ) : (
                <Field.Control value={value} onChange={() => {}} />
              )}
              <Field.Error data-testid="error" />
            </Field.Root>
            <button
              type="submit"
              onClick={() =>
                how === "ref" ? (input.current!.value = "good") : flushSync(() => setValue("good"))
              }
            >
              Trim and save
            </button>
          </Wrap>
        );
      }
      render(<App />);
      await press("Trim and save");
      expect(posted.mock.calls).toEqual([["a=good"]]);
      expect(error()).toBeNull();
    },
  );

  /** Three Fields; the `validate` of the second throws while `broken` is set. */
  async function withThrowing(second: string) {
    const failure = new Error("a bug in the rule");
    const state = { broken: false };
    const report = vi.fn();
    vi.stubGlobal("reportError", report);
    onCleanup(() => vi.unstubAllGlobals());
    const throwing = (value: string) => {
      if (state.broken) throw failure;
      return rule(value);
    };
    render(
      <Wrap>
        {(["a", "b", "c"] as const).map((name) => (
          <Field.Root key={name} name={name} validate={name === "b" ? throwing : rule}>
            <Field.Control aria-label={name} defaultValue={name === "b" ? second : "good"} />
            <Field.Error data-testid={`error-${name}`} />
          </Field.Root>
        ))}
        <button type="submit">Save</button>
      </Wrap>,
    );
    await flushTasks(2);
    state.broken = true;
    // Not at the settle of a Form.Root, where the Field reads the slot again in an effect.
    posted.mockImplementation(() => void (state.broken = false));
    return { failure, report };
  }

  it("a `validate` that throws: the Fields after it are checked", async () => {
    const { failure, report } = await withThrowing("good");
    screen.getByLabelText<HTMLInputElement>("c").value = "bad";
    await press("Save");
    expect(posted).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-c")).toHaveTextContent("Refused");
    expect(report.mock.calls).toEqual([[failure]]);
  });

  it.each(["good", "bad"])("a `validate` that throws does not block, was %s", async (second) => {
    const { failure, report } = await withThrowing(second);
    await press("Save");
    expect(posted.mock.calls).toEqual([[`a=good&b=${second}&c=good`]]);
    expect(report.mock.calls).toEqual([[failure]]);
  });

  it("without a Field.Error it is refused too", async () => {
    setup("good", write("bad"), { noError: true });
    await press("Write");
    await press("Save");
    expect(posted).not.toHaveBeenCalled();
  });

  it("a read-only field is not checked", async () => {
    setup("good", write("bad"), { readOnly: true });
    await press("Write");
    await press("Save");
    expect(posted.mock.calls).toEqual([["a=bad"]]);
  });

  it("a button with `formNoValidate` posts what is there", async () => {
    setup("good", (input) => (
      <>
        {write("bad")(input)}
        <button type="submit" formNoValidate>
          Draft
        </button>
      </>
    ));
    await press("Write");
    await press("Draft");
    expect(posted.mock.calls).toEqual([["a=bad"]]);
  });

  it("a rule that reads another field, which the app changes", async () => {
    const same = (value: string, data: FormData) =>
      value === data.get("password") ? null : "Not the same";
    function App() {
      const [password, setPassword] = useState("x");
      return (
        <Wrap>
          <input name="password" value={password} onChange={() => {}} />
          <Field.Root name="confirm" validate={same}>
            <Field.Control defaultValue="x" />
            <Field.Error data-testid="error" />
          </Field.Root>
          <button type="button" onClick={() => setPassword("y")}>
            Load
          </button>
          <button type="submit">Save</button>
        </Wrap>
      );
    }
    render(<App />);
    await press("Load");
    expect(error()).toBeNull();
    await press("Save");
    expect(posted).not.toHaveBeenCalled();
    expect(error()).toBe("Not the same");
  });
});

it("the first refused Field gets the focus, and only the submitted form is checked", async () => {
  const validate = vi.fn(rule);
  const Wrap = FORMS.form;
  function App() {
    const [value, setValue] = useState("good");
    const field = (name: string) => (
      <Field.Root name={name} validate={validate}>
        <Field.Control aria-label={name} value={value} onChange={() => {}} />
        <Field.Error />
      </Field.Root>
    );
    return (
      <>
        <Wrap>
          {field("a")}
          {field("b")}
          <button type="submit">Save</button>
        </Wrap>
        <Wrap>{field("c")}</Wrap>
        <button type="button" onClick={() => setValue("bad")}>
          Load
        </button>
      </>
    );
  }
  render(<App />);
  await press("Load");
  validate.mockClear();
  await press("Save");
  expect(posted).not.toHaveBeenCalled();
  expect(screen.getByLabelText("a")).toHaveFocus();
  expect(screen.getByLabelText<HTMLInputElement>("b").validationMessage).toBe("Refused");
  expect(screen.getByLabelText<HTMLInputElement>("c").validationMessage).toBe("");
});

it("a submission calls each `validate` once more, and reads the form's data once", async () => {
  const validate = vi.fn(rule);
  const Wrap = FORMS.form;
  render(
    <Wrap>
      {Array.from({ length: 50 }, (_, at) => (
        <Field.Root key={at} name={`f${at}`} validate={validate}>
          <Field.Control defaultValue="good" />
        </Field.Root>
      ))}
      <button type="submit">Save</button>
    </Wrap>,
  );
  await flushTasks(2);
  validate.mockClear();
  let reads = 0;
  class CountedFormData extends FormData {
    constructor(form?: HTMLFormElement, submitter?: HTMLElement | null) {
      super(form, submitter);
      reads += 1;
    }
  }
  vi.stubGlobal("FormData", CountedFormData);
  onCleanup(() => vi.unstubAllGlobals());
  await press("Save");
  expect(posted).toHaveBeenCalledTimes(1);
  expect(validate).toHaveBeenCalledTimes(50);
  // One of them is the app's own, in its `onSubmit`.
  expect(reads).toBe(2);
});
