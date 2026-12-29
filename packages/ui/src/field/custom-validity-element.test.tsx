// A Field's own messages (`validate`, a server error) on the controls whose element cannot hold
// validity, MultiSelect and Listbox, when they are not `required` (#334; multi-select.md B.10,
// listbox.md 7): they show and block a submission as on a CheckboxGroup, the comparison row.
import { act, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { flushTasks, hydrateFromServer, setupUser } from "../__tests__/helpers.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Form } from "../form/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Field } from "./index.js";

const letters = ["a", "b", "c"];
interface ControlProps {
  readonly readOnly?: boolean;
  readonly required?: boolean;
  readonly disabled?: boolean;
}
interface Kind {
  readonly name: string;
  /** Holds `a` at first. */
  readonly ui: (props: ControlProps) => ReactNode;
  readonly open?: true;
  readonly item: string;
  readonly focused: () => HTMLElement;
  /** Renders the hidden element. */
  readonly hidden: boolean;
}

const listbox = (props: object) => (
  <Listbox.Root defaultValue={["a"]} selectionMode="multiple" {...props}>
    <Listbox.List data-testid="control">
      {letters.map((v) => (
        <Listbox.Option key={v} value={v}>
          {v}
        </Listbox.Option>
      ))}
    </Listbox.List>
  </Listbox.Root>
);
const kinds: readonly Kind[] = [
  {
    name: "CheckboxGroup",
    ui: (props) => (
      <CheckboxGroup.Root defaultValue={["a"]} {...props}>
        {letters.map((v) => (
          <CheckboxGroup.Item key={v} value={v} aria-label={v} />
        ))}
      </CheckboxGroup.Root>
    ),
    item: "checkbox",
    focused: () => screen.getByRole("checkbox", { name: "a" }),
    hidden: false,
  },
  {
    name: "MultiSelect",
    ui: (props) => (
      <MultiSelect.Root defaultValue={["a"]} {...props}>
        <MultiSelect.Trigger data-testid="control">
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
    open: true,
    item: "option",
    focused: () => screen.getByTestId("control"),
    hidden: true,
  },
  {
    name: "Listbox",
    ui: listbox,
    item: "option",
    focused: () => document.activeElement as HTMLElement,
    hidden: true,
  },
];

const error = () => screen.queryByTestId("error");
const twoAtMost = (_: string, data: FormData) =>
  data.getAll("n").length > 1 ? "One at most." : null;

describe.each(kinds)("$name", ({ ui, item, open, focused, hidden }) => {
  const pick = async (value: string) => {
    const user = setupUser();
    if (open && screen.queryByRole("option", { name: value }) === null) {
      await user.click(screen.getByTestId("control"));
      await flushTasks(2);
    }
    await user.click(screen.getByRole(item, { name: value }));
    await flushTasks(2);
  };
  const submitForm = async () => {
    await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
    await flushTasks(2);
  };
  const tree = (
    validate: ((value: string, data: FormData) => string | null) | undefined,
    props: ControlProps = {},
    onSubmit = vi.fn(),
  ) => (
    <form
      data-testid="form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit([...new FormData(event.currentTarget)]);
      }}
    >
      <Field.Root name="n" validate={validate}>
        <Field.Label>N</Field.Label>
        {ui(props)}
        <Field.Error data-testid="error" />
      </Field.Root>
    </form>
  );

  // jsdom matches `:user-invalid` after a submission attempt only: the CheckboxGroup's row for both
  // is in custom-validity-element.browser.test.tsx.
  it.runIf(hidden)("a refused pick shows the error; a corrected one takes it away", async () => {
    render(tree(twoAtMost));
    await flushTasks(1);
    expect(error()).toBeNull();
    await pick("b");
    expect(error()).toHaveTextContent("One at most.");
    await pick("b");
    expect(error()).toBeNull();
  });

  it.runIf(hidden)("outside a form", async () => {
    render(
      <Field.Root name="n" validate={twoAtMost}>
        <Field.Label>N</Field.Label>
        {ui({})}
        <Field.Error data-testid="error" />
      </Field.Root>,
    );
    await pick("b");
    expect(error()).toHaveTextContent("One at most.");
  });

  it("blocks a submission, focuses the control and shows the error; the form data has no other entry", async () => {
    const submit = vi.fn();
    const { rerender } = render(tree(() => "Never.", {}, submit));
    await flushTasks(1);
    expect(error()).toBeNull();
    await submitForm();
    expect(submit).not.toHaveBeenCalled();
    expect(error()).toHaveTextContent("Never.");
    expect(document.activeElement).not.toBe(document.body);
    expect(focused()).toHaveFocus();
    // The rule goes away, and with it the error and the element.
    rerender(tree(undefined, {}, submit));
    await flushTasks(1);
    expect(error()).toBeNull();
    expect(document.querySelector("select")).toBeNull();
    await submitForm();
    expect(submit.mock.calls).toEqual([[[["n", "a"]]]]);
  });

  it.each([{ readOnly: true }, { disabled: true }])("%j: never blocks", async (props) => {
    const submit = vi.fn();
    render(tree(() => "Never.", props, submit));
    await flushTasks(1);
    await submitForm();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(error()).toBeNull();
  });

  it("a server error blocks until an edit, as on other controls", async () => {
    const action = vi.fn();
    const page = (errors: Record<string, string>) => (
      <Form.Root action={action} errors={errors} data-testid="form">
        <Field.Root name="n">
          <Field.Label>N</Field.Label>
          {ui({})}
          <Field.Error data-testid="error" />
        </Field.Root>
      </Form.Root>
    );
    const { rerender } = render(page({}));
    expect(document.querySelector("select")).toBeNull();
    rerender(page({ n: "Taken." }));
    await flushTasks(2);
    expect(error()).toHaveTextContent("Taken.");
    await submitForm();
    expect(action).not.toHaveBeenCalled();
    await pick("b");
    expect(error()).toBeNull();
    await submitForm();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("the server HTML is the same with and without `validate`; hydration keeps the nodes and logs nothing", async () => {
    const page = tree(() => "Never.");
    expect(renderToString(page)).toBe(renderToString(tree(undefined)));
    const logged = vi.spyOn(console, "error");
    let before: Element | null = null;
    await hydrateFromServer(<StrictMode>{page}</StrictMode>, {
      mutate: (container) => void (before = container.querySelector('[data-testid="control"]')),
    });
    await flushTasks(2);
    if (hidden) expect(screen.getByTestId("control")).toBe(before);
    expect(document.querySelectorAll("select")).toHaveLength(hidden ? 1 : 0);
    await submitForm();
    expect(error()).toHaveTextContent("Never.");
    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it("without a message of the Field there is no hidden element, in a Field or outside", () => {
    render(
      <>
        {ui({})}
        {tree(undefined)}
      </>,
    );
    expect(document.querySelector("select")).toBeNull();
  });

  it("the element is not `required` unless the control is", async () => {
    function App() {
      const [required, setRequired] = useState(false);
      return (
        <>
          {tree(() => null, { required })}
          <button type="button" onClick={() => setRequired(true)}>
            require
          </button>
        </>
      );
    }
    render(<App />);
    await flushTasks(1);
    await pick("a");
    expect(error()).toBeNull();
    const select = document.querySelector("select");
    if (hidden) expect(select).not.toBeRequired();
    await setupUser().click(screen.getByText("require"));
    await flushTasks(1);
    expect(document.querySelector("select")).toBe(select);
    if (hidden) expect(select).toBeRequired();
  });
});
