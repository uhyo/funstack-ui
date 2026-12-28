// A failed `Dialog.Form` action (#329, conventions 2.4 and 2.7, design/components/dialog.md 8.1):
// the dialog stays open with its values and the error is reported once. Every alias, library and
// JS-free mode, and every way to say what the form renders.
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectNotPending,
  expectPending,
  expectReported,
  flushTasks,
  setupUser,
} from "../__tests__/helpers.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Form } from "../form/index.js";
import { Dialog } from "./index.js";
import type { DialogFormProps } from "./index.js";

type Save = (formData: FormData) => unknown;

const popup = () => screen.getByTestId("popup") as HTMLDialogElement;
const form = () => screen.getByTestId("form") as HTMLFormElement;
const field = () => screen.getByLabelText("Name") as HTMLInputElement;
const submit = () => screen.getByRole("button", { name: "Save" });

const fields = (
  <>
    <input aria-label="Name" name="name" defaultValue="" />
    <button type="submit" value="save">
      Save
    </button>
  </>
);

async function openFillAndSave() {
  const user = setupUser();
  await user.click(screen.getByRole("button", { name: "Open" }));
  await flushTasks(2);
  await user.type(field(), "Ada");
  await user.click(submit());
  return user;
}

const forms: readonly [string, (action: Save) => ReactNode][] = [
  [
    "no render",
    (action) => (
      <Dialog.Form action={action} data-testid="form">
        {fields}
      </Dialog.Form>
    ),
  ],
  [
    "render={<form />}",
    (action) => (
      <Dialog.Form action={action} render={<form data-testid="form" />}>
        {fields}
      </Dialog.Form>
    ),
  ],
  [
    "render={<Form.Root />}",
    (action) => (
      <Dialog.Form action={action} data-testid="form" render={<Form.Root />}>
        {fields}
      </Dialog.Form>
    ),
  ],
  [
    "Form.Root render={<Dialog.Form />}",
    (action) => (
      <Form.Root action={action} data-testid="form" render={<Dialog.Form />}>
        {fields}
      </Form.Root>
    ),
  ],
  [
    "a function that renders a Form.Root",
    (action) => (
      <Dialog.Form
        action={action}
        data-testid="form"
        render={(props) => (
          <Form.Root {...props} action={props.action as DialogFormProps["action"]} />
        )}
      >
        {fields}
      </Dialog.Form>
    ),
  ],
];

describe.each([
  ["library", false],
  ["JS-free", undefined],
] as const)("Dialog.Form whose action fails (%s mode)", (_mode, defaultOpen) => {
  it.each(forms)("%s: reported once, open, values kept; the next submit closes", async (_l, ui) => {
    const errors = errorProbe();
    const error = new Error("offline");
    let run = deferred();
    const save = vi.fn<Save>(() => run.promise);
    render(
      <ErrorWatch probe={errors}>
        <Dialog.Root {...(defaultOpen === undefined ? {} : { defaultOpen })}>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Popup aria-label="Rename" data-testid="popup">
            {ui(save)}
          </Dialog.Popup>
        </Dialog.Root>
      </ErrorWatch>,
    );
    const user = await openFillAndSave();
    expectPending(form());
    const element = form();
    const reset = vi.fn();
    element.addEventListener("reset", reset);
    await act(async () => run.reject(error));
    await flushTasks(2);
    expectReported(errors, error);
    expect(errors.reported).toHaveBeenCalledWith(error, { component: "Form", scope: [] });
    expect(popup().open).toBe(true);
    expect(form()).toBe(element);
    expect(field().value).toBe("Ada");
    expect(reset).not.toHaveBeenCalled();
    expect(submit()).toHaveFocus();
    expectNotPending(form());

    run = deferred();
    await user.click(submit());
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]![0].get("name")).toBe("Ada");
    await act(async () => run.resolve());
    await flushTasks(2);
    expect(popup().open).toBe(false);
    expect(popup().returnValue).toBe("save");
    expectReported(errors, error);
  });

  it("a synchronous throw: the same", async () => {
    const errors = errorProbe();
    const error = new Error("sync");
    render(
      <ErrorWatch probe={errors}>
        <Dialog.Root {...(defaultOpen === undefined ? {} : { defaultOpen })}>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Popup aria-label="Rename" data-testid="popup">
            <Dialog.Form
              data-testid="form"
              action={() => {
                throw error;
              }}
            >
              {fields}
            </Dialog.Form>
          </Dialog.Popup>
        </Dialog.Root>
      </ErrorWatch>,
    );
    await openFillAndSave();
    await flushTasks(2);
    expectReported(errors, error);
    expect(popup().open).toBe(true);
    expect(field().value).toBe("Ada");
    expectNotPending(form());
  });
});

describe("the aliases, and the consumer's own onSubmit", () => {
  it.each<[string, (action: Save) => ReactNode]>([
    [
      "Drawer.Form",
      (action) => (
        <Drawer.Root defaultOpen={false}>
          <Drawer.Trigger>Open</Drawer.Trigger>
          <Drawer.Popup aria-label="Rename" data-testid="popup">
            <Drawer.Form action={action}>{fields}</Drawer.Form>
          </Drawer.Popup>
        </Drawer.Root>
      ),
    ],
    [
      "AlertDialog.Form",
      (action) => (
        <AlertDialog.Root defaultOpen={false}>
          <AlertDialog.Trigger>Open</AlertDialog.Trigger>
          <AlertDialog.Popup data-testid="popup">
            <AlertDialog.Title>Rename?</AlertDialog.Title>
            <AlertDialog.Description>Everyone sees the new name.</AlertDialog.Description>
            <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
            <AlertDialog.Form action={action}>{fields}</AlertDialog.Form>
          </AlertDialog.Popup>
        </AlertDialog.Root>
      ),
    ],
  ])("%s stays open with its values, reported once", async (_label, ui) => {
    const errors = errorProbe();
    const error = new Error("offline");
    render(<ErrorWatch probe={errors}>{ui(() => Promise.reject(error))}</ErrorWatch>);
    await openFillAndSave();
    await flushTasks(2);
    expectReported(errors, error);
    expect(popup().open).toBe(true);
    expect(field().value).toBe("Ada");
  });

  it("preventDefault() in onSubmit still keeps the action from running", async () => {
    const save = vi.fn<Save>();
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Rename" data-testid="popup">
          <Dialog.Form action={save} data-testid="form" onSubmit={(e) => e.preventDefault()}>
            {fields}
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await flushTasks(2);
    fireEvent.click(submit());
    await flushTasks(2);
    expect(save).not.toHaveBeenCalled();
    expect(popup().open).toBe(true);
  });
});
