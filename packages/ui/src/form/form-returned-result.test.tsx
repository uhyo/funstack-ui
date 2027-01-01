// The result that a `Form.Root`'s action returns, and whose submission is over when (#345,
// design/components/field-form.md 3.2). The table of 3.2 is in form-own-pending.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, startTransition, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectNotPending,
  expectPending,
  expectReported,
  flushMicrotasks,
  flushTasks,
  hydrateFromServer,
  sequencedDeferreds,
  setupUser,
  silenceErrors,
} from "../__tests__/helpers.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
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
import { Form } from "./index.js";
import type { FormActionResult, FormErrors, FormRootProps } from "./index.js";

const form = () => screen.getByTestId("form") as HTMLFormElement;
const button = (name: string) => screen.getByRole("button", { name });
const save = () => button("Save");
const title = () => screen.getByLabelText("Title") as HTMLInputElement;
const fieldError = () => screen.queryByTestId("error")?.textContent ?? null;
const formError = () => screen.queryByTestId("form-error")?.textContent ?? null;

function SaveForm({ children, ...props }: FormRootProps & { children?: ReactNode }) {
  return (
    <Form.Root data-testid="form" {...props}>
      <Field.Root name="title">
        <Field.Control aria-label="Title" />
        <Field.Error data-testid="error" />
      </Field.Root>
      <Form.Error data-testid="form-error" />
      <Form.Submit>Save</Form.Submit>
      {children}
    </Form.Root>
  );
}

/** A save elsewhere on the page that is pending until the test ends. */
async function startOtherSave(): Promise<() => Promise<void>> {
  const other = deferred();
  render(<Button action={() => other.promise}>Other</Button>);
  await setupUser().click(button("Other"));
  return async () => {
    await act(async () => other.resolve());
    await flushTasks(2);
  };
}

const CONTROLS: Record<string, ReactNode> = {
  "Field.Control": <Field.Control />,
  TextField: <TextField />,
  NumberField: (
    <NumberField.Root>
      <NumberField.Input />
    </NumberField.Root>
  ),
  OTPField: (
    <OTPField.Root length={2}>
      <OTPField.Input />
    </OTPField.Root>
  ),
  Checkbox: <Checkbox />,
  Switch: <Switch />,
  Select: (
    <Select.Root>
      <Select.Option value="a">A</Select.Option>
    </Select.Root>
  ),
  RadioGroup: (
    <RadioGroup.Root>
      <RadioGroup.Item value="a" aria-label="A" />
    </RadioGroup.Root>
  ),
  CheckboxGroup: (
    <CheckboxGroup.Root>
      <CheckboxGroup.Item value="a" aria-label="A" />
    </CheckboxGroup.Root>
  ),
  Slider: (
    <Slider.Root defaultValue={40}>
      <Slider.Track>
        <Slider.Thumb />
      </Slider.Track>
    </Slider.Root>
  ),
  Combobox: (
    <Combobox.Root>
      <Combobox.Input />
      <Combobox.Popup>
        <Combobox.List>
          <Combobox.Option value="a">A</Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  ),
  MultiSelect: (
    <MultiSelect.Root>
      <MultiSelect.Trigger />
      <MultiSelect.Popup>
        <MultiSelect.List>
          <MultiSelect.Option value="a">A</MultiSelect.Option>
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  ),
  Listbox: (
    <Listbox.Root>
      <Listbox.List>
        <Listbox.Option value="a">A</Listbox.Option>
      </Listbox.List>
    </Listbox.Root>
  ),
};

describe("a returned result on every control", () => {
  it.each(Object.entries(CONTROLS))("%s: shown, focused, gone with the success", async (_, ui) => {
    let errors: FormErrors | undefined = { x: ["Taken", "Too short"] };
    render(
      <Form.Root data-testid="form" action={async () => ({ errors })}>
        <Field.Root name="x" data-testid="field">
          {ui}
          <Field.Error data-testid="error" />
        </Field.Root>
        <input aria-label="Other" name="other" />
        <Form.Submit>Save</Form.Submit>
      </Form.Root>,
    );
    const user = setupUser();
    await user.click(save());
    await flushTasks(2);
    expect(fieldError()).toBe("Taken Too short");
    expect(screen.getByTestId("field").contains(document.activeElement)).toBe(true);
    expectNotPending(form());
    errors = undefined;
    // The error blocks the same values (design 3.4).
    await user.type(screen.getByLabelText("Other"), "x");
    await user.click(save());
    await flushTasks(2);
    expect(fieldError()).toBeNull();
  });
});

describe("what counts as a result", () => {
  it.each<[string, unknown]>([
    ["nothing", undefined],
    ["null", null],
    ["a string", "errors"],
    ["an object without the keys", { ok: true }],
    ["empty errors", { errors: { title: [] }, error: "" }],
    ["inherited keys", Object.create({ errors: { title: "Taken" } })],
  ])("%s: a success, and the form is reset", async (_, value) => {
    render(<SaveForm action={async () => value} />);
    const user = setupUser();
    await user.type(title(), "one");
    await user.click(save());
    await flushTasks(2);
    expect([fieldError(), formError(), title().value]).toEqual([null, null, ""]);
  });

  it.each(["a promise", "no promise"])("a form-level `error`, in %s", async (how) => {
    const result = { error: "The server is down" };
    render(<SaveForm action={() => (how === "a promise" ? Promise.resolve(result) : result)} />);
    const user = setupUser();
    await user.type(title(), "one");
    await user.click(save());
    await flushTasks(2);
    expect([formError(), title().value]).toEqual(["The server is down", "one"]);
    expect(save()).toHaveFocus();
    expectNotPending(form());
  });

  it("with another save pending, also when it returns no promise", async () => {
    const endOther = await startOtherSave();
    const action = vi.fn(() => ({ errors: { title: "Taken" } }));
    render(<SaveForm action={action} />);
    const user = setupUser();
    await user.click(save());
    await flushTasks(2);
    expect(fieldError()).toBe("Taken");
    expect(title()).toHaveFocus();
    expectNotPending(form());
    await user.type(title(), "x");
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    await endOther();
    expect(fieldError()).toBe("Taken");
  });
});

describe.each(["none", "pending"])(
  "a returned object of another shape; another save: %s",
  (save) => {
    const startOther = async () => (save === "pending" ? startOtherSave() : async () => {});

    // A failure: what the user typed stays. Before, the render threw.
    const failures: [string, unknown][] = [
      ["error: an object", { data: null, error: { message: "db" } }],
      ["error: an Error", { error: new Error("db") }],
      ["error: 500", { error: 500 }],
      ["error: true", { error: true }],
      ["errors: an object in an entry", { errors: { title: { message: "db" } } }],
      ["errors: nested objects", { errors: { address: { city: { _errors: ["db"] } } } }],
      ["errors: a list in an entry", { errors: { title: [{ message: "db" }] } }],
      ["errors: a list", { errors: [{ path: "title", message: "db" }] }],
      ["errors: a string", { errors: "nope" }],
      ["errors: a Map", { errors: new Map([["title", "Taken"]]) }],
    ];
    it.each(failures)("%s: nothing shown or reset, reported, one message", async (name, value) => {
      const endOther = await startOther();
      const spy = silenceErrors();
      const probe = errorProbe();
      render(
        <ErrorWatch probe={probe}>
          <SaveForm action={async () => value} />
        </ErrorWatch>,
      );
      const user = setupUser();
      for (const text of ["one", "two"]) {
        await user.type(title(), text);
        await user.click(button("Save"));
        await flushTasks(2);
        expectNotPending(form());
        expect([fieldError(), formError()]).toEqual([null, null]);
        expect(title().value).toBe(text === "one" ? "one" : "onetwo");
        // The form failed, not the field.
        expect(title()).toHaveAttribute("aria-invalid", "false");
        expect(button("Save")).toHaveFocus();
      }
      // Like an error that the action throws, with the value as the `cause`.
      const { error, errors } = value as { error?: unknown; errors?: Record<string, unknown> };
      const entry = name.includes("entry") ? errors!.title : (errors?.address ?? errors);
      expect(probe.caught).not.toHaveBeenCalled();
      expect(probe.reported).toHaveBeenCalledTimes(2);
      for (const [reported, info] of probe.reported.mock.calls) {
        expect(reported).toBeInstanceOf(Error);
        expect((reported as Error).cause).toBe(error ?? entry);
        expect(info.component).toBe("Form");
      }
      await endOther();
      expect(title()).toHaveValue("onetwo");
      expect(spy).toHaveBeenCalledOnce();
      expect(spy.mock.calls[0]![0]).toContain("Form.Root: the action returned");
    });

    it.each([
      ["Dialog", Dialog],
      ["Drawer", Drawer],
      ["AlertDialog", AlertDialog],
    ] as const)("%s.Form stays open, and a success closes it", async (_, Overlay) => {
      const endOther = await startOther();
      silenceErrors();
      const probe = errorProbe();
      let value: unknown = { data: null, error: { message: "db" } };
      const ui = (
        <Overlay.Root defaultOpen>
          <Overlay.Popup data-testid="popup" keepMounted aria-label="d">
            <Overlay.Form action={async () => value}>
              <input aria-label="Title" name="title" />
              <Form.Submit>Save</Form.Submit>
            </Overlay.Form>
          </Overlay.Popup>
        </Overlay.Root>
      );
      render(<ErrorWatch probe={probe}>{ui}</ErrorWatch>);
      const user = setupUser();
      await flushTasks(2);
      await user.type(title(), "one");
      await user.click(button("Save"));
      await flushTasks(3);
      const popup = screen.getByTestId<HTMLDialogElement>("popup");
      expect([popup.open, title().value]).toEqual([true, "one"]);
      expect(probe.reported).toHaveBeenCalledOnce();
      value = { data: 1, error: null };
      await user.click(button("Save"));
      await flushTasks(3);
      await endOther();
      await flushTasks(2);
      expect([popup.open, title().value]).toEqual([false, ""]);
    });

    it.each<[string, unknown]>([
      ["errors: null", { errors: null }],
      ["errors: false", { errors: false }],
      ["errors: an empty list", { errors: [] }],
      ["errors: an empty Map", { errors: new Map() }],
      ["error: null next to `data`", { data: {}, error: null }],
      ["error: false", { error: false }],
      ["error: 0", { error: 0 }],
      ["entries without an error", { errors: { title: null, a: false, b: [], c: [null, ""] } }],
    ])("%s: a success, and no message", async (_, value) => {
      const endOther = await startOther();
      const spy = silenceErrors();
      render(<SaveForm action={async () => value} />);
      await setupUser().type(title(), "one{Enter}");
      await flushTasks(2);
      await endOther();
      expect([fieldError(), formError(), title().value]).toEqual([null, null, ""]);
      expect(spy).not.toHaveBeenCalled();
    });

    it("the strings next to it are shown, and the next result replaces all of it", async () => {
      const endOther = await startOther();
      const spy = silenceErrors();
      const probe = errorProbe();
      let value: unknown = { errors: { title: ["Taken", { code: 1 }] } };
      render(
        <ErrorWatch probe={probe}>
          <SaveForm action={async () => value} />
        </ErrorWatch>,
      );
      const user = setupUser();
      await user.type(title(), "one{Enter}");
      await flushTasks(2);
      expect([fieldError(), formError(), title().value]).toEqual(["Taken", null, "one"]);
      // The user sees that it failed. The development message tells of the rest.
      expectReported(probe);
      expect(spy).toHaveBeenCalledOnce();
      value = { errors: { title: "Too long" }, error: { code: 2 } };
      await user.type(title(), "x{Enter}");
      await flushTasks(2);
      expect([fieldError(), formError(), title().value]).toEqual(["Too long", null, "onex"]);
      // Another part, and nothing on screen says it.
      expect(probe.reported).toHaveBeenCalledOnce();
      value = undefined;
      await user.type(title(), "x{Enter}");
      await flushTasks(2);
      await endOther();
      expect([fieldError(), formError(), title().value]).toEqual([null, null, ""]);
    });
  },
);

describe("with an `errors` or `error` prop the result is the parent's", () => {
  it.each<[string, Pick<FormRootProps, "errors" | "error">]>([
    ["errors", { errors: undefined }],
    ["error", { error: undefined }],
  ])("`%s`, also undefined: a returned result is ignored, with one warning", async (_, props) => {
    const spy = silenceErrors();
    render(<SaveForm action={async () => ({ errors: { title: "Taken" } })} {...props} />);
    const user = setupUser();
    await user.click(save());
    await flushTasks(2);
    await user.click(save());
    await flushTasks(2);
    expect(fieldError()).toBeNull();
    expect(spy.mock.calls).toEqual([
      [
        "Form.Root: the action returned a result, and the form has an `errors` or `error` prop. " +
          "Pass one of the two.",
      ],
    ]);
  });

  it("no result, or other values: no warning", async () => {
    const spy = silenceErrors();
    render(<SaveForm action={async () => ({ ok: true })} errors={undefined} />);
    await setupUser().click(save());
    await flushTasks(2);
    expect(spy).not.toHaveBeenCalled();
  });

  it("a `useActionState` dispatch without the props: pending until React has its result", async () => {
    const endOther = await startOtherSave();
    const request = deferred();
    function App() {
      const [count, dispatch] = useActionState(async (n: number) => {
        await request.promise;
        return n + 1;
      }, 0);
      return <SaveForm action={dispatch}>{count}</SaveForm>;
    }
    render(<App />);
    await setupUser().click(save());
    await act(async () => request.resolve());
    await flushTasks(2);
    expectPending(form());
    expect(form().textContent).toContain("0");
    await endOther();
    expectNotPending(form());
    expect(form().textContent).toContain("1");
  });
});

describe("the result of a later submission", () => {
  async function submitted(
    runs: readonly (() => Promise<FormActionResult | void>)[],
    probe = errorProbe(),
  ) {
    let call = 0;
    render(
      <ErrorWatch probe={probe}>
        <SaveForm action={() => runs[call++]!()} autoReset={false} />
      </ErrorWatch>,
    );
    const user = setupUser();
    await user.click(save());
    await flushTasks(2);
    return user;
  }
  const again = async (user: ReturnType<typeof setupUser>) => {
    await user.type(title(), "x");
    await user.click(save());
    await flushTasks(2);
  };
  const first = async () => ({ errors: { title: "Taken" }, error: "Not saved" });

  it("replaces it", async () => {
    const user = await submitted([first, async () => ({ errors: { title: "Too long" } })]);
    expect([fieldError(), formError()]).toEqual(["Taken", "Not saved"]);
    await again(user);
    expect([fieldError(), formError()]).toEqual(["Too long", null]);
  });

  it("a success clears it", async () => {
    const user = await submitted([first, async () => {}]);
    await again(user);
    expect([fieldError(), formError()]).toEqual([null, null]);
  });

  it.each(["rejects", "throws"])("one that %s leaves it", async (how) => {
    const probe = errorProbe();
    const failure = new Error("offline");
    const user = await submitted(
      [
        first,
        () => {
          if (how === "throws") throw failure;
          return Promise.reject(failure);
        },
      ],
      probe,
    );
    await again(user);
    expect(formError()).toBe("Not saved");
    expect(save()).toHaveFocus();
    expectNotPending(form());
    expectReported(probe, failure);
  });

  it('whilePending="run": an older one that ends last does not replace the newest', async () => {
    const runs = sequencedDeferreds<FormActionResult>(2);
    render(<SaveForm action={() => runs.next()} whilePending="run" />);
    const user = setupUser();
    await user.click(save());
    await user.click(save());
    await act(async () => runs[1]!.resolve({ error: "second" }));
    expectPending(form());
    await act(async () => runs[0]!.resolve({ error: "first" }));
    await flushTasks(2);
    expectNotPending(form());
    expect(formError()).toBe("second");
  });

  it('whilePending="run": an older success that ends last does not clear it either', async () => {
    const runs = sequencedDeferreds<FormActionResult | undefined>(2);
    render(<SaveForm action={() => runs.next()} whilePending="run" />);
    const user = setupUser();
    await user.type(title(), "one");
    await user.click(save());
    await user.click(save());
    await act(async () => runs[1]!.resolve({ error: "second" }));
    await act(async () => runs[0]!.resolve(undefined));
    await flushTasks(2);
    expectNotPending(form());
    expect([formError(), title().value]).toEqual(["second", "one"]);
  });

  it("errors by props that come after the settle: `<Activity>` shows the form, no focus again", async () => {
    const endOther = await startOtherSave();
    let setErrors!: (errors: FormErrors) => void;
    function App({ mode = "visible" }: { mode?: "visible" | "hidden" }) {
      const [errors, set] = useState<FormErrors>();
      setErrors = set;
      return (
        <Activity mode={mode}>
          <SaveForm
            autoReset={false}
            action={async () => startTransition(() => set({ title: "Taken" }))}
            {...(errors && { errors })}
          />
        </Activity>
      );
    }
    const { rerender } = render(<App />);
    await setupUser().click(save());
    await flushTasks(2);
    expectNotPending(form());
    expect(fieldError()).toBeNull();
    await endOther();
    expect(fieldError()).toBe("Taken");
    expect(title()).toHaveFocus();
    act(() => title().blur());
    act(() => setErrors({ title: "Too long" }));
    rerender(<App mode="hidden" />);
    rerender(<App />);
    await flushTasks(2);
    expect(title()).not.toHaveFocus();
  });

  it("the first of two that take turns does not show, and moves no focus", async () => {
    const runs = sequencedDeferreds<FormActionResult>(2);
    render(<SaveForm action={() => runs.next()} />);
    const user = setupUser();
    await user.click(save());
    await user.type(title(), "x");
    await user.click(save());
    await act(async () => runs[0]!.resolve({ errors: { title: "first" } }));
    await flushTasks(2);
    expectPending(form());
    expect(fieldError()).toBeNull();
    expect(save()).toHaveFocus();
    await act(async () => runs[1]!.resolve({ errors: { title: "second" } }));
    await flushTasks(2);
    expect(fieldError()).toBe("second");
    expect(title()).toHaveFocus();
  });
});

describe("with another save pending", () => {
  it("a value the user changed meanwhile: its error is not shown, and nothing is reset", async () => {
    const endOther = await startOtherSave();
    const request = deferred<FormActionResult>();
    render(<SaveForm action={() => request.promise} />);
    const user = setupUser();
    await user.type(title(), "one");
    await user.click(save());
    await user.type(title(), " two");
    await act(async () => request.resolve({ errors: { title: "Taken" } }));
    await flushTasks(2);
    expectNotPending(form());
    expect([fieldError(), title().value]).toEqual([null, "one two"]);
    await endOther();
    expect([fieldError(), title().value]).toEqual([null, "one two"]);
  });

  it("a failure ends the form too, and keeps its values", async () => {
    const endOther = await startOtherSave();
    const request = deferred();
    const probe = errorProbe();
    render(
      <ErrorWatch probe={probe}>
        <SaveForm action={() => request.promise} />
      </ErrorWatch>,
    );
    const user = setupUser();
    await user.type(title(), "one");
    await user.click(save());
    const failure = new Error("offline");
    await act(async () => request.reject(failure));
    await flushTasks(2);
    expectReported(probe, failure);
    expectNotPending(form());
    expect(title()).toHaveValue("one");
    await endOther();
    expect(title()).toHaveValue("one");
  });

  it("a success with a reset to come is pending until React commits it", async () => {
    const endOther = await startOtherSave();
    const action = vi.fn(async () => {});
    render(<SaveForm action={action} />);
    const user = setupUser();
    await user.type(title(), "one{Enter}");
    await flushTasks(2);
    expectPending(form());
    expectPending(save());
    await user.click(save());
    expect(action).toHaveBeenCalledOnce();
    expect(title()).toHaveValue("one");
    await endOther();
    expectNotPending(form());
    expect(title()).toHaveValue("");
  });

  it("the errors of the submission before stay until then", async () => {
    const endOther = await startOtherSave();
    let result: FormActionResult | undefined = { error: "Not saved" };
    render(<SaveForm action={async () => result} />);
    const user = setupUser();
    await user.type(title(), "one{Enter}");
    await flushTasks(2);
    expect(formError()).toBe("Not saved");
    result = undefined;
    await user.click(save());
    await flushTasks(2);
    expectPending(form());
    expect(formError()).toBe("Not saved");
    await endOther();
    expectNotPending(form());
    expect([formError(), title().value]).toEqual([null, ""]);
  });

  it("other data is sent at once, and its errors win over the success before it", async () => {
    const endOther = await startOtherSave();
    const results: (FormActionResult | undefined)[] = [undefined, { error: "Not saved" }];
    const action = vi.fn(async () => results.shift());
    render(<SaveForm action={action} />);
    const user = setupUser();
    await user.type(title(), "one{Enter}");
    await flushTasks(2);
    await user.type(title(), " two{Enter}");
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(2);
    expect(formError()).toBe("Not saved");
    await endOther();
    expectNotPending(form());
    expect([formError(), title().value]).toEqual(["Not saved", "one two"]);
  });

  describe.each(["ignore", "run"] as const)(
    'whilePending="%s", a success waits for React',
    (mode) => {
      const Overlays = { "Form.Root": null, Dialog, Drawer, AlertDialog };
      it.each(Object.keys(Overlays) as (keyof typeof Overlays)[])(
        "%s: the errors of the next submission show at once, and it does not reset or close",
        async (kind) => {
          const endOther = await startOtherSave();
          const results: (FormActionResult | undefined)[] = [
            undefined,
            { errors: { title: "Taken" } },
            undefined,
          ];
          const action = vi.fn(async () => results.shift());
          const Overlay = Overlays[kind];
          render(
            Overlay === null ? (
              <SaveForm action={action} whilePending={mode} />
            ) : (
              <Overlay.Root defaultOpen>
                <Overlay.Popup data-testid="popup" keepMounted aria-label="d">
                  <Overlay.Form action={action} render={<SaveForm whilePending={mode} />} />
                </Overlay.Popup>
              </Overlay.Root>
            ),
          );
          const isOpen = () =>
            screen.queryByTestId<HTMLDialogElement>("popup")?.open ?? "not in a dialog";
          const open = Overlay === null ? "not in a dialog" : true;
          const user = setupUser();
          await flushTasks(2);
          await user.type(title(), "x{Enter}");
          await flushTasks(2);
          expectPending(form());
          act(() => save().focus());
          await user.clear(title());
          await user.type(title(), "y");
          await user.click(save());
          await flushTasks(2);
          expectNotPending(form());
          expectNotPending(save());
          expect([fieldError(), title().value, isOpen()]).toEqual(["Taken", "y", open]);
          expect(title()).toHaveFocus();
          // Corrected: a success, which waits again.
          await user.type(title(), "z{Enter}");
          await flushTasks(2);
          expect(action).toHaveBeenCalledTimes(3);
          expectPending(form());
          expect([title().value, isOpen()]).toEqual(["yz", open]);
          await endOther();
          await flushTasks(2);
          expectNotPending(form());
          expect([fieldError(), title().value]).toEqual([null, ""]);
          if (Overlay !== null) expect(isOpen()).toBe(false);
        },
      );

      it.each(["returned errors", "a rejection", "a foreign error"])(
        "the commit of the success resets nothing after %s",
        async (how) => {
          const endOther = await startOtherSave();
          const probe = errorProbe();
          const action = vi
            .fn<() => Promise<unknown>>()
            .mockResolvedValueOnce(undefined)
            .mockImplementationOnce(async () => {
              if (how === "a rejection") throw new Error("offline");
              return { error: how === "a foreign error" ? { code: 1 } : "Not saved" };
            });
          render(
            <ErrorWatch probe={probe}>
              <SaveForm action={action} whilePending={mode} />
            </ErrorWatch>,
          );
          const user = setupUser();
          await user.type(title(), "x{Enter}");
          await flushTasks(2);
          await user.type(title(), "y{Enter}");
          await flushTasks(2);
          expectNotPending(form());
          const shown = how === "returned errors" ? "Not saved" : null;
          expect([formError(), title().value]).toEqual([shown, "xy"]);
          await endOther();
          expectNotPending(form());
          expect([formError(), title().value]).toEqual([shown, "xy"]);
          expect(probe.reported).toHaveBeenCalledTimes(how === "returned errors" ? 0 : 1);
        },
      );
    },
  );

  it.each(["Form.Root", "Dialog"])(
    "%s: errors after a success that waits, an edit, then the commit of the success",
    async (kind) => {
      const endOther = await startOtherSave();
      const close = vi.fn();
      const answers: (FormActionResult | undefined)[] = [
        undefined,
        { errors: { title: "Taken" } },
        undefined,
      ];
      function App() {
        const [rows, setRows] = useState<string[]>([]);
        const action = async (data: FormData) => {
          const answer = answers.shift();
          await Promise.resolve();
          if (answer === undefined) {
            startTransition(() => setRows((prev) => [...prev, String(data.get("title"))]));
          }
          return answer;
        };
        return (
          <>
            <output>{rows.join()}</output>
            {kind === "Dialog" ? (
              <Dialog.Root defaultOpen openChangeAction={close}>
                <Dialog.Popup keepMounted aria-label="d">
                  <Dialog.Form action={action} render={<SaveForm />} />
                </Dialog.Popup>
              </Dialog.Root>
            ) : (
              <SaveForm action={action} />
            )}
          </>
        );
      }
      const { container } = render(<App />);
      const rows = () => container.querySelector("output")!.textContent;
      const user = setupUser();
      await flushTasks(2);
      await user.type(title(), "x{Enter}");
      await flushTasks(2);
      await user.type(title(), "y{Enter}");
      await flushTasks(2);
      expect(fieldError()).toBe("Taken");
      await user.type(title(), "z");
      await endOther();
      // The row of the success is there, and what the user types stays.
      expect([rows(), title().value]).toEqual(["x", "xyz"]);
      expect(close).not.toHaveBeenCalled();
      await user.type(title(), "{Enter}");
      await flushTasks(3);
      expect([rows(), title().value]).toEqual(["x,xyz", ""]);
      expect(close).toHaveBeenCalledTimes(kind === "Dialog" ? 1 : 0);
    },
  );

  it('whilePending="run": an older success that ends after the errors does not hold them', async () => {
    const endOther = await startOtherSave();
    const runs = sequencedDeferreds<FormActionResult | undefined>(2);
    render(<SaveForm action={() => runs.next()} whilePending="run" />);
    const user = setupUser();
    await user.type(title(), "x{Enter}");
    await user.type(title(), "y{Enter}");
    await act(async () => runs[1]!.resolve({ errors: { title: "Taken" } }));
    await flushTasks(2);
    // The first one still works.
    expectPending(form());
    await act(async () => runs[0]!.resolve(undefined));
    await flushTasks(2);
    expectNotPending(form());
    expect([fieldError(), title().value]).toEqual(["Taken", "xy"]);
    await endOther();
    expect([fieldError(), title().value]).toEqual(["Taken", "xy"]);
  });

  it('whilePending="run": older errors do not end a newer success that waits', async () => {
    const endOther = await startOtherSave();
    const runs = sequencedDeferreds<FormActionResult | undefined>(2);
    render(<SaveForm action={() => runs.next()} whilePending="run" />);
    const user = setupUser();
    await user.type(title(), "x{Enter}");
    await user.type(title(), "y{Enter}");
    await act(async () => runs[1]!.resolve(undefined));
    await act(async () => runs[0]!.resolve({ errors: { title: "Taken" } }));
    await flushTasks(2);
    expectPending(form());
    expect(fieldError()).toBeNull();
    await endOther();
    expectNotPending(form());
    expect([fieldError(), title().value]).toEqual([null, ""]);
  });

  it("autoReset={false}: the form submits again, and is over again", async () => {
    const endOther = await startOtherSave();
    const runs = sequencedDeferreds(2);
    const action = vi.fn(() => runs.next());
    render(<SaveForm action={action} autoReset={false} />);
    const user = setupUser();
    for (const run of [0, 1]) {
      await user.type(title(), "one");
      await user.click(save());
      expectPending(form());
      expectPending(save());
      await act(async () => runs[run]!.resolve());
      await flushTasks(2);
      expectNotPending(form());
      expectNotPending(save());
      expect(title()).toHaveValue(run === 0 ? "one" : "oneone");
    }
    expect(action).toHaveBeenCalledTimes(2);
    await endOther();
  });
});

describe("React's own path", () => {
  it("a `formAction` submitter: pending with the form's status, and the returned result goes", async () => {
    const draft = deferred();
    render(
      <SaveForm action={async () => ({ error: "Not saved" })}>
        <button formAction={() => draft.promise}>Draft</button>
      </SaveForm>,
    );
    const user = setupUser();
    await user.click(save());
    await flushTasks(2);
    expect(formError()).toBe("Not saved");
    await user.click(button("Draft"));
    await flushMicrotasks();
    expectPending(save());
    expectPending(form());
    expect(formError()).toBe("Not saved");
    await act(async () => draft.resolve());
    await flushTasks(2);
    expectNotPending(save());
    expectNotPending(form());
    expect(formError()).toBeNull();
    // The Form's own path again.
    await user.click(save());
    await flushTasks(2);
    expect(formError()).toBe("Not saved");
  });

  it("a `formAction` submitter waits for another save; after it the form's own do not", async () => {
    const endOther = await startOtherSave();
    const draft = deferred();
    const own = deferred();
    render(
      <SaveForm action={() => own.promise} autoReset={false}>
        <button formAction={() => draft.promise}>Draft</button>
      </SaveForm>,
    );
    const user = setupUser();
    await user.click(button("Draft"));
    await act(async () => draft.resolve());
    await flushTasks(2);
    expectPending(save());
    await endOther();
    expectNotPending(save());

    const endSecond = await startAnother();
    await user.click(save());
    expectPending(save());
    await act(async () => own.resolve());
    await flushTasks(2);
    expectNotPending(save());
    await endSecond();
  });
  it("one of React's that is still pending when the Form's own ends", async () => {
    const draft = deferred();
    const own = deferred();
    render(
      <SaveForm action={() => own.promise}>
        <button formAction={() => draft.promise}>Draft</button>
      </SaveForm>,
    );
    const user = setupUser();
    await user.click(button("Draft"));
    await flushTasks();
    // So that the Form's own run ends at its settle.
    const endOther = await startOtherSave();
    await user.click(save());
    await act(async () => own.resolve());
    await flushTasks(2);
    expectPending(save());
    expectPending(form());
    await act(async () => draft.resolve());
    await endOther();
    expectNotPending(save());
    expectNotPending(form());
  });

  async function startAnother() {
    const other = deferred();
    render(<Button action={() => other.promise}>Another</Button>);
    await setupUser().click(button("Another"));
    return async () => {
      await act(async () => other.resolve());
      await flushTasks(2);
    };
  }

  it("a submission from before hydration is pending, and its returned result is not shown", async () => {
    const request = deferred<FormActionResult>();
    onTestFinished(() => {
      delete (document as Document & { $$reactFormReplay?: unknown[] }).$$reactFormReplay;
    });
    await hydrateFromServer(<SaveForm action={() => request.promise} />, {
      flush: () => flushTasks(3),
      mutate: (container) => {
        const element = container.querySelector("form")!;
        (document as Document & { $$reactFormReplay?: unknown[] }).$$reactFormReplay = [
          element,
          element.querySelector("button"),
          new FormData(element),
        ];
      },
    });
    expectPending(form());
    expectPending(save());
    await act(async () => request.resolve({ error: "Not saved" }));
    await flushTasks(2);
    expectNotPending(form());
    expectNotPending(save());
    expect(formError()).toBeNull();
  });

  it("a plain form, alone and portalled out of a Form.Root, has its own status", async () => {
    const plain = deferred();
    const outer = deferred();
    function Plain({ name }: { name: string }) {
      return (
        <form action={() => plain.promise}>
          <Field.Root name="p" data-testid={`field ${name}`}>
            <Field.Control aria-label={name} />
          </Field.Root>
          <Form.Submit>{name}</Form.Submit>
        </form>
      );
    }
    function App() {
      const [target, setTarget] = useState<HTMLElement | null>(null);
      return (
        <>
          <SaveForm action={() => outer.promise}>
            {target !== null && createPortal(<Plain name="inner" />, target)}
          </SaveForm>
          <div ref={setTarget} />
          <Plain name="alone" />
        </>
      );
    }
    render(<App />);
    const user = setupUser();
    await user.click(button("alone"));
    await user.click(button("inner"));
    for (const name of ["inner", "alone"]) {
      expectPending(button(name));
      expectPending(screen.getByTestId(`field ${name}`));
    }
    expectNotPending(save());
    expectNotPending(form());
    await act(async () => plain.resolve());
    await flushTasks(2);
    await user.click(save());
    expectPending(save());
    expectNotPending(button("inner"));
    expectNotPending(button("alone"));
    await act(async () => outer.resolve());
    await flushTasks(2);
    expectNotPending(save());
    expectNotPending(button("inner"));
    expectNotPending(button("alone"));
  });
});
