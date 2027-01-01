// A submit between the commit that ends a submission's pending and the effects of its settle
// (#369, design/components/field-form.md 3.2). In a browser some milliseconds, because React runs
// effects later; here the submit comes from a layout effect, which is always in the gap.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useLayoutEffect, useRef, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  expectNotPending,
  expectPending,
  flushTasks,
  sequencedDeferreds,
  setupUser,
} from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { useFormPending } from "../internal/form/form-pending.js";
import { Form } from "./index.js";
import type { FormActionResult } from "./index.js";

const form = () => screen.getByTestId<HTMLFormElement>("form");
const title = () => screen.getByLabelText<HTMLInputElement>("Title");

/** Submits once, in the commit that ends the pending. */
function SubmitInGap() {
  const ref = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);
  const wasPending = useRef(false);
  const pending = useFormPending();
  useLayoutEffect(() => {
    if (wasPending.current && !pending && !isDone.current) {
      isDone.current = true;
      ref.current!.form!.requestSubmit();
    }
    wasPending.current = pending;
  }, [pending]);
  return <input type="hidden" ref={ref} />;
}

let requests: ReturnType<typeof sequencedDeferreds<FormActionResult | void>>;
let sent: string[];
const onReset = vi.fn();
const send = (data: FormData) => {
  sent.push(String(data.get("title")));
  return requests.next();
};
beforeEach(() => {
  requests = sequencedDeferreds<FormActionResult | void>(4);
  sent = [];
  onReset.mockClear();
});

const end = async (index: number, result?: FormActionResult) => {
  await act(async () => requests[index]!.resolve(result));
  await flushTasks(2);
};

describe("a submit right after the pending has ended", () => {
  const fields = (
    <>
      <Field.Root name="title">
        <Field.Control aria-label="Title" />
        <Field.Error data-testid="error" />
      </Field.Root>
      <SubmitInGap />
    </>
  );

  it("edited since: a submission of its own, whose text and error stay", async () => {
    vi.stubGlobal("reportError", vi.fn());
    render(
      <Form.Root data-testid="form" action={send} onReset={onReset}>
        {fields}
      </Form.Root>,
    );
    const user = setupUser();
    await user.type(title(), "a{Enter}");
    await user.type(title(), "b");
    await end(0);
    expect(sent).toEqual(["a", "ab"]);
    expectPending(form());
    expect(title()).toHaveValue("ab");
    await end(1, { errors: { title: "Taken" } });
    expectNotPending(form());
    expect(title()).toHaveValue("ab");
    expect(screen.getByTestId("error")).toHaveTextContent("Taken");
    expect(onReset).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("not edited: a repeat of a success that resets the form, not sent", async () => {
    render(
      <Form.Root data-testid="form" action={send} onReset={onReset}>
        {fields}
      </Form.Root>,
    );
    await setupUser().type(title(), "a{Enter}");
    await end(0);
    expect(sent).toEqual(["a"]);
    expectNotPending(form());
    expect(title()).toHaveValue("");
    expect(onReset).toHaveBeenCalledOnce();
    // Only in the gap: the same text typed again is sent.
    fireEvent.input(title(), { target: { value: "a" } });
    await act(async () => form().requestSubmit());
    expect(sent).toEqual(["a", "a"]);
  });

  // The app's state commits with the end of the pending, and its effect runs after the Form's own.
  it.each(["a form that is reset", "a dialog's form that is not"])(
    "not edited, submitted by code around it, %s: not sent",
    async (what) => {
      function App() {
        const [saved, setSaved] = useState(0);
        useLayoutEffect(() => {
          if (saved === 1) form().requestSubmit();
        }, [saved]);
        const action = async (data: FormData) => {
          await send(data);
          startTransition(() => setSaved((n) => n + 1));
        };
        const field = <input name="title" aria-label="Title" />;
        if (what === "a form that is reset")
          return (
            <Form.Root data-testid="form" action={action}>
              {field}
            </Form.Root>
          );
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Popup data-testid="popup" keepMounted aria-label="d">
              <Dialog.Form
                data-testid="form"
                action={action}
                render={<Form.Root autoReset={false} />}
              >
                {field}
              </Dialog.Form>
            </Dialog.Popup>
          </Dialog.Root>
        );
      }
      render(<App />);
      await flushTasks(2);
      await setupUser().type(title(), "a{Enter}");
      await end(0);
      expect(sent).toEqual(["a"]);
    },
  );

  it.each([
    ["a form that is not reset", false, undefined],
    ["an error", true, { error: "Try again" }],
  ])("not edited, after %s: sent again", async (_, autoReset, result) => {
    render(
      <Form.Root data-testid="form" autoReset={autoReset} action={send}>
        {fields}
      </Form.Root>,
    );
    await setupUser().type(title(), "a{Enter}");
    await end(0, result);
    expect(sent).toEqual(["a", "a"]);
    await end(1);
    expect(title()).toHaveValue(autoReset ? "" : "a");
  });

  it.each(["within", "around"])("a dialog, Form.Root %s: the newest closes it", async (where) => {
    const content = (
      <>
        <input name="title" aria-label="Title" />
        <SubmitInGap />
      </>
    );
    for (const edits of [true, false]) {
      requests = sequencedDeferreds<FormActionResult | void>(4);
      sent = [];
      const view = render(
        <Dialog.Root defaultOpen>
          <Dialog.Popup data-testid="popup" keepMounted aria-label="d">
            {where === "within" ? (
              <Dialog.Form data-testid="form" action={send}>
                {content}
              </Dialog.Form>
            ) : (
              <Form.Root data-testid="form" action={send} render={<Dialog.Form />}>
                {content}
              </Form.Root>
            )}
          </Dialog.Popup>
        </Dialog.Root>,
      );
      const popup = screen.getByTestId<HTMLDialogElement>("popup");
      const user = setupUser();
      await flushTasks(2);
      await user.type(title(), "a{Enter}");
      if (edits) await user.type(title(), "b");
      await end(0);
      expect(sent).toEqual(edits ? ["a", "ab"] : ["a"]);
      expect([popup.open, title().value]).toEqual(edits ? [true, "ab"] : [false, ""]);
      if (edits) await end(1);
      expect([popup.open, title().value]).toEqual([false, ""]);
      view.unmount();
    }
  });
});
