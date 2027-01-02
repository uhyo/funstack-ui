// A success does not reset a form that the user has edited since the submission (#363,
// design/components/field-form.md 3.2). Typing in real engines: form-success-commit.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, startTransition, use, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  setupUser,
} from "../__tests__/helpers.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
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
import { Tabs } from "../tabs/index.js";
import { TextField } from "../text-field/index.js";
import { Form } from "./index.js";
import type { FormErrors, FormRootProps } from "./index.js";

const form = () => screen.getByTestId<HTMLFormElement>("form");
const button = (name: string) => screen.getByRole("button", { name, hidden: true });
const title = () => screen.getByLabelText<HTMLInputElement>("Title");
const fieldError = () => screen.queryByTestId("error")?.textContent ?? null;

const onReset = vi.fn();
beforeEach(() => void onReset.mockClear());

function TitleForm({ children, ...props }: FormRootProps & { children?: ReactNode }) {
  return (
    <Form.Root data-testid="form" onReset={onReset} {...props}>
      <Field.Root name="title">
        <Field.Control aria-label="Title" />
        <Field.Error data-testid="error" />
      </Field.Root>
      {children}
      <Form.Submit>Save</Form.Submit>
    </Form.Root>
  );
}

/** `after`: what ends the submission. With another save pending, React's commit comes with its end. */
describe.each(["none", "pending"])("another save: %s", (save) => {
  const other = { end: async () => {} };
  const startOther = async () => {
    other.end = async () => {};
    if (save === "none") return;
    const request = deferred();
    render(<Button action={() => request.promise}>Other</Button>);
    await setupUser().click(button("Other"));
    other.end = async () => {
      await act(async () => request.resolve());
      await flushTasks(2);
    };
  };
  const settle = async (request: { resolve: () => void }) => {
    await act(async () => request.resolve());
    await flushTasks(2);
    await other.end();
    expectNotPending(form());
  };

  describe.each(["the Form's", "in props", "useActionState"])("the result is %s", (owner) => {
    function App({
      send,
      children,
    }: {
      send: (data: FormData) => Promise<void>;
      children?: ReactNode;
    }) {
      const [errors, setErrors] = useState<FormErrors>();
      const [state, dispatch] = useActionState(async (_: FormErrors, data: FormData) => {
        await send(data);
        return {};
      }, {});
      const action = async (data: FormData) => {
        await send(data);
        startTransition(() => setErrors({}));
      };
      const props: FormRootProps =
        owner === "the Form's"
          ? { action: send }
          : owner === "in props"
            ? { action, errors }
            : { action: dispatch, errors: state };
      return <TitleForm {...props}>{children}</TitleForm>;
    }

    async function submitted(children?: ReactNode) {
      await startOther();
      const requests = [deferred(), deferred()];
      const sent: string[] = [];
      const send = (data: FormData) => {
        sent.push(String(data.get("title")));
        return requests[sent.length - 1]!.promise;
      };
      render(<App send={send}>{children}</App>);
      const user = setupUser();
      await user.type(title(), "hello{Enter}");
      expectPending(form());
      return { user, requests, sent };
    }

    it("text typed meanwhile stays, and the next submit sends it", async () => {
      const { user, requests, sent } = await submitted();
      await user.type(title(), " world");
      await settle(requests[0]!);
      expect(title()).toHaveValue("hello world");
      expect(onReset).not.toHaveBeenCalled();
      await user.click(button("Save"));
      await act(async () => requests[1]!.resolve());
      await flushTasks(2);
      expect(sent).toEqual(["hello", "hello world"]);
      expect(title()).toHaveValue("");
    });

    it("not edited, or typed and taken back: reset", async () => {
      const { user, requests } = await submitted();
      await user.type(title(), "x{Backspace}");
      await settle(requests[0]!);
      expect(title()).toHaveValue("");
      expect(onReset).toHaveBeenCalledOnce();
    });

    it("an edit in a control without a name", async () => {
      const { user, requests } = await submitted(<input aria-label="Plain" />);
      await user.type(screen.getByLabelText("Plain"), "x{Backspace}");
      await settle(requests[0]!);
      expect(onReset).not.toHaveBeenCalled();
    });

    it("what the app changes is no edit", async () => {
      let save!: () => void;
      function Changes() {
        const [version, setVersion] = useState(1);
        save = () => setVersion(2);
        return (
          <>
            <input type="hidden" name="version" value={version} />
            <input name="off" defaultValue="x" disabled={version === 2} />
            {version === 2 && <input name="more" defaultValue="x" />}
          </>
        );
      }
      const { requests } = await submitted(<Changes />);
      act(() => save());
      await settle(requests[0]!);
      expect(onReset).toHaveBeenCalledOnce();
      expect(title()).toHaveValue("");
    });
  });

  it("an edit before the submit is none after it, and one of the first submission none of the second", async () => {
    await startOther();
    const requests = [deferred(), deferred()];
    let calls = 0;
    render(<TitleForm action={() => requests[calls++]!.promise} />);
    const user = setupUser();
    await user.type(title(), "a{Enter}");
    await user.type(title(), "b{Enter}");
    await act(async () => requests[0]!.resolve());
    await settle(requests[1]!);
    expect(calls).toBe(2);
    expect(title()).toHaveValue("");
  });

  it("a file chosen meanwhile stays", async () => {
    await startOther();
    const request = deferred();
    render(
      <TitleForm action={() => request.promise}>
        <input type="file" name="file" aria-label="File" />
      </TitleForm>,
    );
    const user = setupUser();
    await user.click(button("Save"));
    const input = screen.getByLabelText<HTMLInputElement>("File");
    await user.upload(input, new File(["x"], "a.txt"));
    await settle(request);
    expect(input.files).toHaveLength(1);
  });

  it("a control outside the form that belongs to it", async () => {
    await startOther();
    const request = deferred();
    render(
      <>
        <TitleForm id="f" action={() => request.promise} />
        <input aria-label="Note" name="note" form="f" />
        <input aria-label="Elsewhere" name="title" />
      </>,
    );
    const user = setupUser();
    await user.click(button("Save"));
    await user.type(screen.getByLabelText("Elsewhere"), "x");
    await user.type(screen.getByLabelText("Note"), "x");
    await settle(request);
    expect(screen.getByLabelText("Note")).toHaveValue("x");
  });

  it("an edit in a control of no form is none", async () => {
    await startOther();
    const request = deferred();
    render(
      <>
        <TitleForm action={() => request.promise} />
        <input aria-label="Elsewhere" />
      </>,
    );
    const user = setupUser();
    await user.type(title(), "a{Enter}");
    await user.type(screen.getByLabelText("Elsewhere"), "x");
    await settle(request);
    expect(title()).toHaveValue("");
  });

  it.each([
    ["closed", true],
    ["closed", false],
    ["closed and opened again", true],
    ["closed and opened again, not edited", true],
  ])("a dialog that the user %s meanwhile; closeOnSettle: %s", async (what, closeOnSettle) => {
    const edits = !what.endsWith("not edited");
    await startOther();
    const request = deferred();
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Trigger>Open</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" keepMounted aria-label="d">
          <Dialog.Form
            data-testid="form"
            action={() => request.promise}
            closeOnSettle={closeOnSettle}
          >
            <input aria-label="Title" name="title" />
            <Dialog.Close>Close</Dialog.Close>
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    const popup = screen.getByTestId<HTMLDialogElement>("popup");
    const user = setupUser();
    await flushTasks(2);
    await user.type(title(), "a{Enter}");
    if (edits) await user.type(title(), "b");
    // As Escape does: a close that waits for no transition.
    act(() => popup.close());
    await flushTasks(3);
    const reopened = what !== "closed";
    if (reopened) await user.click(button("Open"));
    await flushTasks(3);
    await act(async () => request.resolve());
    await flushTasks(2);
    await other.end();
    // The content of a closed dialog is hidden: the reset is seen at the next open. One that is
    // open again before the success follows the page's rule.
    if (!reopened) await user.click(button("Open"));
    await flushTasks(3);
    expect([popup.open, title().value]).toEqual([true, reopened && edits ? "ab" : ""]);
  });

  it.each([
    ["the user", false, false],
    ["the user, and edits it again", false, true],
    ["the user, but a handler cancels it", true, false],
  ])("a reset in between by %s", async (_, cancels, editsAgain) => {
    await startOther();
    const request = deferred();
    onReset.mockImplementationOnce((event) => void (cancels && event.preventDefault()));
    render(
      <TitleForm action={() => request.promise}>
        <input aria-label="Plain" />
        <button type="reset">Reset</button>
      </TitleForm>,
    );
    const user = setupUser();
    await user.type(title(), "a{Enter}");
    await user.type(screen.getByLabelText("Plain"), "x");
    await user.click(button("Reset"));
    // Not `user.type`: user-event does not see that the reset emptied the input.
    if (editsAgain) fireEvent.input(title(), { target: { value: "b" } });
    await settle(request);
    const kept = cancels || editsAgain;
    expect(onReset).toHaveBeenCalledTimes(kept ? 1 : 2);
    expect(title()).toHaveValue(editsAgain ? "b" : cancels ? "a" : "");
  });

  it("an open dialog whose form the app hides meanwhile: the page's rule", async () => {
    await startOther();
    const request = deferred();
    const ui = (mode: "visible" | "hidden") => (
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="d">
          <Activity mode={mode}>
            <Dialog.Form data-testid="form" action={() => request.promise} closeOnSettle={false}>
              <input aria-label="Title" name="title" />
            </Dialog.Form>
          </Activity>
        </Dialog.Popup>
      </Dialog.Root>
    );
    const view = render(ui("visible"));
    const user = setupUser();
    await flushTasks(2);
    await user.type(title(), "a{Enter}");
    await user.type(title(), "b");
    await act(async () => view.rerender(ui("hidden")));
    await act(async () => request.resolve());
    await other.end();
    await act(async () => view.rerender(ui("visible")));
    await flushTasks(2);
    expect(title()).toHaveValue("ab");
  });

  it("an open dialog whose form is in a Tabs panel that the user leaves meanwhile: the same", async () => {
    await startOther();
    const request = deferred();
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup data-testid="popup" aria-label="d">
          <Tabs.Root defaultValue="edit">
            <Tabs.List aria-label="t">
              <Tabs.Tab value="edit">Edit</Tabs.Tab>
              <Tabs.Tab value="info">Info</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="edit" keepMounted>
              <Dialog.Form data-testid="form" action={() => request.promise} closeOnSettle={false}>
                <input aria-label="Title" name="title" />
              </Dialog.Form>
            </Tabs.Panel>
            <Tabs.Panel value="info">Info text</Tabs.Panel>
          </Tabs.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    const user = setupUser();
    const tab = (name: string) => screen.getByRole("tab", { name, hidden: true });
    await flushTasks(2);
    await user.type(title(), "a{Enter}");
    await user.type(title(), "b");
    await user.click(tab("Info"));
    await flushTasks(2);
    expect(title()).not.toBeVisible();
    await act(async () => request.resolve());
    await other.end();
    await user.click(tab("Edit"));
    await flushTasks(2);
    expect(title()).toBeVisible();
    expect(title()).toHaveValue("ab");
  });

  it.each([
    ["a control of another form", false],
    ["a contenteditable", true],
  ])("an edit inside the form, in %s: kept is %s", async (what, kept) => {
    await startOther();
    const request = deferred();
    render(
      <>
        <form id="other" />
        <TitleForm action={() => request.promise}>
          {kept ? (
            <div data-testid="inside" contentEditable suppressContentEditableWarning />
          ) : (
            <input data-testid="inside" form="other" />
          )}
        </TitleForm>
      </>,
    );
    await setupUser().type(title(), "a{Enter}");
    fireEvent.input(screen.getByTestId("inside"));
    await settle(request);
    expect(title()).toHaveValue(kept ? "a" : "");
  });

  it("an inline create form: a late correction stays beside the created record", async () => {
    await startOther();
    const request = deferred();
    function Create() {
      const [records, setRecords] = useState<string[]>([]);
      return (
        <>
          <output>{records.join()}</output>
          <TitleForm
            action={async (data) => {
              await request.promise;
              startTransition(() => setRecords((all) => [...all, String(data.get("title"))]));
            }}
          />
        </>
      );
    }
    render(<Create />);
    const user = setupUser();
    await user.type(title(), "helo{Enter}");
    await user.type(title(), "{Backspace}lo");
    await settle(request);
    expect(screen.getByRole("status")).toHaveTextContent("helo");
    expect(title()).toHaveValue("hello");
  });

  it("a composer that clears its text at the submit needs no `autoReset={false}`", async () => {
    await startOther();
    const requests = [deferred(), deferred()];
    const sent: string[] = [];
    function Composer() {
      const [draft, setDraft] = useState({ id: 1, text: "" });
      return (
        <Form.Root
          data-testid="form"
          render={<form onSubmit={() => setDraft({ id: draft.id + 1, text: "" })} />}
          action={(data) => requests[sent.push(String(data.get("text"))) - 1]!.promise}
        >
          <input type="hidden" name="id" value={draft.id} />
          <input
            name="text"
            aria-label="Title"
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          />
        </Form.Root>
      );
    }
    render(<Composer />);
    const user = setupUser();
    await user.type(title(), "one{Enter}");
    expect(title()).toHaveValue("");
    await user.type(title(), "two{Enter}");
    await user.type(title(), "thr");
    await act(async () => requests[0]!.resolve());
    await flushTasks(2);
    expect(sent).toEqual(["one", "two"]);
    await settle(requests[1]!);
    expect(title()).toHaveValue("thr");
    await user.type(title(), "ee");
    expect(title()).toHaveValue("three");
  });

  describe.each([
    ["Dialog", Dialog],
    ["Drawer", Drawer],
    ["AlertDialog", AlertDialog],
  ] as const)("%s.Form", (_, Overlay) => {
    it.each([true, false])("edited meanwhile; closeOnSettle: %s", async (closeOnSettle) => {
      await startOther();
      const request = deferred();
      render(
        <Overlay.Root defaultOpen>
          <Overlay.Popup data-testid="popup" keepMounted aria-label="d">
            <Overlay.Form
              data-testid="form"
              action={() => request.promise}
              closeOnSettle={closeOnSettle}
            >
              <input aria-label="Title" name="title" />
              <Form.Submit>Save</Form.Submit>
            </Overlay.Form>
          </Overlay.Popup>
        </Overlay.Root>,
      );
      const user = setupUser();
      await flushTasks(2);
      await user.type(title(), "helo{Enter}");
      await user.type(title(), "{Backspace}lo");
      await settle(request);
      await flushTasks(2);
      const open = screen.getByTestId<HTMLDialogElement>("popup").open;
      expect([open, title().value]).toEqual(closeOnSettle ? [false, ""] : [true, "hello"]);
    });
  });

  it.each([
    "closes for the success",
    "was closed by the user",
    "was closed and opened again by the user",
  ])("JS-free Dialog, a Form.Root rendered as the Dialog.Form: it %s", async (how) => {
    await startOther();
    const request = deferred();
    render(
      <Dialog.Root>
        <Dialog.Popup data-testid="popup" aria-label="d">
          <Form.Root data-testid="form" action={() => request.promise} render={<Dialog.Form />}>
            <input aria-label="Title" name="title" />
            <Form.Submit>Save</Form.Submit>
          </Form.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    const popup = screen.getByTestId<HTMLDialogElement>("popup");
    act(() => popup.showModal());
    const user = setupUser();
    await user.type(title(), "a{Enter}");
    await user.type(title(), "b");
    if (how !== "closes for the success") act(() => popup.close());
    await flushTasks(2);
    const reopened = how === "was closed and opened again by the user";
    if (reopened) act(() => popup.showModal());
    await settle(request);
    await flushTasks(2);
    expect([popup.open, title().value]).toEqual(reopened ? [true, "ab"] : [false, ""]);
  });
});

// With another save pending, and with `transition`: form-success-commit.browser.test.tsx. React's `act` never returns from
// that close.
describe("a dialog closed by the app", () => {
  it.each([true, false])(
    "a keepMounted dialog closed by a controlled `open`; closeOnSettle: %s: reset",
    async (closeOnSettle) => {
      const request = deferred();
      const ui = (open: boolean) => (
        <Dialog.Root open={open} openChangeAction={() => {}}>
          <Dialog.Popup data-testid="popup" keepMounted aria-label="d">
            <Dialog.Form
              data-testid="form"
              action={() => request.promise}
              closeOnSettle={closeOnSettle}
            >
              <input aria-label="Title" name="title" />
            </Dialog.Form>
          </Dialog.Popup>
        </Dialog.Root>
      );
      const view = render(ui(true));
      const user = setupUser();
      await flushTasks(2);
      await user.type(title(), "a{Enter}");
      await user.type(title(), "b");
      await act(async () => view.rerender(ui(false)));
      await flushTasks(3);
      await act(async () => request.resolve());
      await act(async () => view.rerender(ui(true)));
      await flushTasks(3);
      expect(screen.getByTestId<HTMLDialogElement>("popup").open).toBe(true);
      expect(title()).toHaveValue("");
    },
  );
});

describe("an edit in a control of the library", () => {
  type User = ReturnType<typeof setupUser>;
  const option = (name: string) => screen.getByRole("option", { name, hidden: true });
  type Control = [(name?: string) => ReactNode, (user: User) => Promise<unknown>];
  const CONTROLS: Record<string, Control> = {
    TextField: [
      (name) => <TextField aria-label="c" {...(name && { name })} />,
      (user) => user.type(screen.getByLabelText("c"), "x"),
    ],
    "NumberField, a step": [
      (name) => (
        <NumberField.Root defaultValue={1} {...(name && { name })}>
          <NumberField.Input aria-label="c" />
          <NumberField.Increment>+</NumberField.Increment>
        </NumberField.Root>
      ),
      async (user) => {
        screen.getByLabelText("c").focus();
        await user.keyboard("{ArrowUp}");
      },
    ],
    "Slider, a key": [
      (name) => (
        <Slider.Root orientation="vertical" defaultValue={40} {...(name && { name })}>
          <Slider.Track>
            <Slider.Thumb aria-label="c" />
          </Slider.Track>
        </Slider.Root>
      ),
      async () => void fireEvent.keyDown(screen.getByLabelText("c"), { key: "ArrowRight" }),
    ],
    ...(hasTemporal && {
      DateField: [
        (name?: string) => (
          <DateField.Root locale="en-US" {...(name && { name })}>
            <DateField.Input aria-label="c" />
          </DateField.Root>
        ),
        (user: User) => user.type(screen.getByLabelText("c"), "1/2/2027"),
      ] as Control,
    }),
    OTPField: [
      (name) => (
        <OTPField.Root length={1} {...(name && { name })}>
          <OTPField.Input aria-label="c" />
        </OTPField.Root>
      ),
      (user) => user.type(screen.getByLabelText("c"), "1"),
    ],
    "NumberField, a button": [
      (name) => (
        <NumberField.Root defaultValue={1} {...(name && { name })}>
          <NumberField.Input aria-label="c" />
          <NumberField.Increment>+</NumberField.Increment>
        </NumberField.Root>
      ),
      (user) => user.click(screen.getByText("+")),
    ],
    Select: [
      (name) => (
        <Select.Root aria-label="c" {...(name && { name })}>
          <Select.Option value="a">A</Select.Option>
          <Select.Option value="b">B</Select.Option>
        </Select.Root>
      ),
      async (user) => {
        const select = screen.getByLabelText<HTMLSelectElement>("c");
        await user.selectOptions(select, select.value === "a" ? "b" : "a");
      },
    ],
    Checkbox: [
      (name) => <Checkbox aria-label="c" {...(name && { name })} />,
      (user) => user.click(screen.getByLabelText("c")),
    ],
    Switch: [
      (name) => <Switch aria-label="c" {...(name && { name })} />,
      (user) => user.click(screen.getByLabelText("c")),
    ],
    "CheckboxGroup, its Parent": [
      (name) => (
        <CheckboxGroup.Root {...(name && { name })}>
          <CheckboxGroup.Parent values={["a"]} aria-label="all" />
          <CheckboxGroup.Item value="a" aria-label="c" />
        </CheckboxGroup.Root>
      ),
      (user) => user.click(screen.getByLabelText("all")),
    ],
    RadioGroup: [
      (name) => (
        <RadioGroup.Root {...(name && { name })}>
          <RadioGroup.Item value="a" aria-label="c" />
        </RadioGroup.Root>
      ),
      (user) => user.click(screen.getByLabelText("c")),
    ],
    "Combobox, a pick": [
      (name) => (
        <Combobox.Root {...(name && { name })}>
          <Combobox.Input aria-label="c" />
          <Combobox.Popup>
            <Combobox.List>
              <Combobox.Option value="a">A</Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      ),
      async (user) => {
        screen.getByLabelText("c").focus();
        await user.keyboard("{ArrowDown}");
        await user.click(option("A"));
      },
    ],
    "MultiSelect, a pick": [
      (name) => (
        <MultiSelect.Root defaultOpen {...(name && { name })}>
          <MultiSelect.Trigger aria-label="c" />
          <MultiSelect.Popup>
            <MultiSelect.List>
              <MultiSelect.Option value="a">A</MultiSelect.Option>
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>
      ),
      (user) => user.click(option("A")),
    ],
    Listbox: [
      (name) => (
        <Listbox.Root {...(name && { name })}>
          <Listbox.List aria-label="c">
            <Listbox.Option value="a">A</Listbox.Option>
          </Listbox.List>
        </Listbox.Root>
      ),
      (user) => user.click(option("A")),
    ],
  };
  const rows = Object.keys(CONTROLS).flatMap((control) =>
    ["in a Field", "without a Field"].flatMap((where) =>
      ["with a name", "without a name"].map((named) => [control, where, named] as const),
    ),
  );
  it.each(rows)("%s, %s, %s", async (control, where, named) => {
    const [ui, edit] = CONTROLS[control]!;
    const name = named === "with a name" ? "x" : undefined;
    let request = deferred();
    render(
      <Form.Root data-testid="form" onReset={onReset} action={() => request.promise}>
        {where === "in a Field" ? (
          <Field.Root {...(name && { name })}>{ui()}</Field.Root>
        ) : (
          ui(name)
        )}
        <Form.Submit>Save</Form.Submit>
      </Form.Root>,
    );
    await flushTasks(2);
    const user = setupUser();
    // Edited before the submission only: reset.
    await edit(user);
    await act(async () => form().requestSubmit());
    await act(async () => request.resolve());
    await flushTasks(2);
    expect(onReset).toHaveBeenCalledTimes(1);

    request = deferred();
    await act(async () => form().requestSubmit());
    expectPending(form());
    await edit(user);
    await act(async () => request.resolve());
    await flushTasks(2);
    expectNotPending(form());
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  // The visible input has no `name`; the entry of the hidden one follows its text (#366).
  const DRAFTS: Record<
    string,
    {
      ui: (name?: string) => ReactNode;
      value: string;
      part: string;
      unread: string;
      /** A text that the blur writes in another way. */
      loose?: [typed: string, formatted: string];
    }
  > = {
    NumberField: {
      ui: (name) => (
        <NumberField.Root locale="en-US" {...(name && { name })}>
          <NumberField.Input aria-label="c" />
        </NumberField.Root>
      ),
      value: "12",
      part: "3",
      unread: "x",
      loose: ["1234", "1,234"],
    },
    ...(hasTemporal && {
      DateField: {
        ui: (name?: string) => (
          <DateField.Root locale="en-US" {...(name && { name })}>
            <DateField.Input aria-label="c" />
          </DateField.Root>
        ),
        value: "1/2/2027",
        part: "{Backspace}8",
        unread: "1/",
        loose: ["1/2/2027", "01/02/2027"] as [string, string],
      },
      DatePicker: {
        ui: (name?: string) => (
          <DatePicker.Root locale="en-US" {...(name && { name })}>
            <DatePicker.Input aria-label="c" />
          </DatePicker.Root>
        ),
        value: "1/2/2027",
        part: "{Backspace}8",
        unread: "1/",
        loose: ["1/2/2027", "01/02/2027"] as [string, string],
      },
    }),
    "Combobox, a search": {
      ui: (name) => (
        <Combobox.Root {...(name && { name })}>
          <Combobox.Input aria-label="c" />
        </Combobox.Root>
      ),
      value: "",
      part: "z",
      unread: "z",
    },
  };
  describe.each(
    Object.keys(DRAFTS).flatMap((control) =>
      ["in a Field", "without a Field"].flatMap((where) =>
        ["with a name", "without a name"].map((named) => [control, where, named] as const),
      ),
    ),
  )("text typed meanwhile in a %s, %s, %s", (control, where, named) => {
    const { ui, value, part, unread, loose } = DRAFTS[control]!;
    const name = named === "with a name" ? "x" : undefined;
    const box = () => screen.getByLabelText<HTMLInputElement>("c");
    async function submitted(text: string) {
      const request = deferred();
      const action = vi.fn(() => request.promise);
      render(
        <Form.Root data-testid="form" onReset={onReset} action={action}>
          {where === "in a Field" ? (
            <Field.Root {...(name && { name })}>{ui()}</Field.Root>
          ) : (
            ui(name)
          )}
          <input name="other" aria-label="other" />
          <Form.Submit>Save</Form.Submit>
        </Form.Root>,
      );
      await flushTasks(2);
      const user = setupUser();
      await user.click(box());
      if (text !== "") await user.keyboard(text);
      await act(async () => form().requestSubmit());
      expectPending(form());
      const settle = async () => {
        await act(async () => request.resolve());
        await flushTasks(2);
        expectNotPending(form());
      };
      return { user, settle, action };
    }
    // A Combobox keeps the form: its entry does not tell a search (design/components/combobox.md).
    const counts = name !== undefined && !control.startsWith("Combobox");

    const takeBack = async (user: User) => {
      await user.keyboard(part);
      expect(box().value).not.toBe(value);
      await user.clear(box());
      if (value !== "") await user.keyboard(value);
    };

    it("and taken back", async () => {
      const { user, settle } = await submitted(value);
      await takeBack(user);
      await settle();
      expect(onReset).toHaveBeenCalledTimes(counts ? 1 : 0);
      if (!counts) expect(box().value).toBe(value);
    });

    it.runIf(control === "NumberField")(
      "the same number with more digits to come: it stays",
      async () => {
        const { user, settle } = await submitted("1.5");
        await user.keyboard("0");
        await settle();
        expect(onReset).not.toHaveBeenCalled();
        expect(box().value).toBe("1.50");
      },
    );

    describe.runIf(loose !== undefined)("nothing typed, and the blur formats the text", () => {
      const [typed, formatted] = loose ?? ["", ""];

      it("reset", async () => {
        const { user, settle } = await submitted(typed);
        await user.tab();
        expect(box().value).toBe(formatted);
        await settle();
        expect(onReset).toHaveBeenCalledTimes(1);
        expect(box().value).toBe("");
      });

      it("nor the field left: reset", async () => {
        const { settle } = await submitted(typed);
        await settle();
        expect(onReset).toHaveBeenCalledTimes(1);
      });

      it("text typed in another field and taken back: reset", async () => {
        const { user, settle } = await submitted(typed);
        await user.tab();
        expect(box().value).toBe(formatted);
        await user.keyboard("a{Backspace}");
        await settle();
        expect(onReset).toHaveBeenCalledTimes(1);
      });

      it("text typed in another field: it stays", async () => {
        const { user, settle } = await submitted(typed);
        await user.tab();
        await user.keyboard("a");
        await settle();
        expect(onReset).not.toHaveBeenCalled();
      });
    });

    it("taken back and submitted again: sent, as the Form cannot tell (3.6)", async () => {
      const { user, settle, action } = await submitted(value);
      await takeBack(user);
      await act(async () => form().requestSubmit());
      await settle();
      expect(action).toHaveBeenCalledTimes(2);
    });

    it("that is no value, where nothing was sent: it stays", async () => {
      const { user, settle } = await submitted("");
      await user.keyboard(unread);
      await settle();
      expect(onReset).not.toHaveBeenCalled();
      expect(box().value).toBe(unread);
    });
  });

  // The commit at the submission is no edit of its own (#375): the typing has dismissed the error.
  describe.each(Object.keys(DRAFTS).filter((control) => DRAFTS[control]!.loose !== undefined))(
    "server errors and a %s that is submitted from the field",
    (control) => {
      const { ui, value, part } = DRAFTS[control]!;
      const errorOf = (id: string) => screen.queryByTestId(id)?.textContent ?? null;
      async function setup() {
        const requests: ReturnType<typeof deferred<FormErrors | undefined>>[] = [];
        render(
          <Form.Root
            data-testid="form"
            onReset={onReset}
            action={async () => {
              const request = deferred<FormErrors | undefined>();
              requests.push(request);
              return { errors: await request.promise };
            }}
          >
            <Field.Root name="x">
              {ui()}
              <Field.Error data-testid="own" />
            </Field.Root>
            <Field.Root name="other">
              <Field.Control aria-label="other" />
              <Field.Error data-testid="others" />
            </Field.Root>
          </Form.Root>,
        );
        await flushTasks(2);
        const user = setupUser();
        const save = async () => {
          await act(async () => form().requestSubmit());
          expectPending(form());
        };
        const settle = async (errors?: FormErrors) => {
          await act(async () => requests.at(-1)!.resolve(errors));
          await flushTasks(2);
          expectNotPending(form());
        };
        await user.click(screen.getByLabelText("c"));
        await user.keyboard(value);
        return { user, requests, save, settle };
      }

      it("the error of each submission shows, and the next edit dismisses it", async () => {
        const { user, requests, save, settle } = await setup();
        await save();
        expect(errorOf("own")).toBeNull();
        await settle({ x: "Taken" });
        expect(errorOf("own")).toBe("Taken");
        await user.keyboard(part);
        expect(errorOf("own")).toBeNull();
        await save();
        expect(requests).toHaveLength(2);
        expect(errorOf("own")).toBeNull();
        await settle({ x: "Taken too" });
        expect(errorOf("own")).toBe("Taken too");
        expect(onReset).not.toHaveBeenCalled();
      });

      it("an error for a text that was replaced meanwhile does not show", async () => {
        const { user, save, settle } = await setup();
        await save();
        await user.keyboard(part);
        await settle({ x: "Taken" });
        expect(errorOf("own")).toBeNull();
      });

      it("the error of another field stays until the settle, and does not block", async () => {
        const { user, requests, save, settle } = await setup();
        await save();
        await settle({ other: "Taken" });
        expect(errorOf("others")).toBe("Taken");
        await user.click(screen.getByLabelText("c"));
        await user.keyboard(part);
        await save();
        expect(requests).toHaveLength(2);
        expect(errorOf("others")).toBe("Taken");
        await settle();
        expect(errorOf("others")).toBeNull();
        expect(onReset).toHaveBeenCalledTimes(1);
      });
    },
  );

  // No `input` event comes with a step, so its own report dismisses the error.
  it("a NumberField's step whose action submits the form dismisses its server error", async () => {
    const requests: ReturnType<typeof deferred<FormErrors>>[] = [];
    render(
      <Form.Root
        data-testid="form"
        noValidate
        action={async () => {
          const request = deferred<FormErrors>();
          requests.push(request);
          return { errors: await request.promise };
        }}
      >
        <Field.Root name="x">
          <NumberField.Root defaultValue={1} valueCommitAction={() => form().requestSubmit()}>
            <NumberField.Input aria-label="c" />
          </NumberField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </Form.Root>,
    );
    await flushTasks(2);
    await act(async () => form().requestSubmit());
    await act(async () => requests[0]!.resolve({ x: "Taken" }));
    await flushTasks(2);
    expect(fieldError()).toBe("Taken");
    const user = setupUser();
    await user.click(screen.getByLabelText("c"));
    await user.keyboard("{ArrowUp}");
    await flushTasks(2);
    expect(requests).toHaveLength(2);
    expectPending(form());
    expect(fieldError()).toBeNull();
    await act(async () => requests[1]!.resolve({ x: "Taken too" }));
    await flushTasks(2);
    expect(fieldError()).toBe("Taken too");
  });

  it("an OTPField without a name that submits its form: reset", async () => {
    const action = vi.fn(async () => {});
    render(
      <Form.Root data-testid="form" onReset={onReset} action={action}>
        <OTPField.Root length={2} submitOnComplete>
          <OTPField.Input aria-label="c" />
        </OTPField.Root>
      </Form.Root>,
    );
    await setupUser().type(screen.getByLabelText("c"), "12");
    await flushTasks(3);
    expect(action).toHaveBeenCalledOnce();
    expect(onReset).toHaveBeenCalledOnce();
  });
});

// The first success loads data, and nothing else is pending.
describe.each(["ignore", "run"] as const)(
  'whilePending="%s", a success waits for its data',
  (mode) => {
    it.each([
      ["errors", false],
      ["errors", true],
      ["a throw", false],
    ] as const)(
      "%s of the next submission end the form at once; edited after: %s",
      async (how, edits) => {
        vi.stubGlobal("reportError", vi.fn());
        const data = [Promise.resolve("0"), deferred<string>()] as const;
        let calls = 0;
        function Row({ rev }: { rev: number }) {
          return <output>{use(rev === 0 ? data[0] : data[1].promise)}</output>;
        }
        function App() {
          const [rev, setRev] = useState(0);
          return (
            <>
              <Row rev={rev} />
              <TitleForm
                whilePending={mode}
                action={async () => {
                  if (calls++ === 0) {
                    await Promise.resolve();
                    startTransition(() => setRev(1));
                    return undefined;
                  }
                  await Promise.resolve();
                  if (how === "a throw") throw new Error("offline");
                  return { errors: { title: "Taken" } };
                }}
              />
            </>
          );
        }
        await act(async () => render(<App />));
        const user = setupUser();
        await user.type(title(), "x{Enter}");
        await flushTasks(2);
        expectPending(form());
        await user.type(title(), "y{Enter}");
        await flushTasks(2);
        expectNotPending(form());
        expect(fieldError()).toBe(how === "errors" ? "Taken" : null);
        if (how === "errors") expect(title()).toHaveFocus();
        if (edits) await user.type(title(), "z");
        await act(async () => data[1].resolve("1"));
        await flushTasks(2);
        expect(screen.getByRole("status")).toHaveTextContent("1");
        expect(title()).toHaveValue(edits ? "xyz" : "xy");
        expect(fieldError()).toBe(how === "errors" && !edits ? "Taken" : null);
        expect(onReset).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
      },
    );
  },
);
