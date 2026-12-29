// Repeat submissions with real input (design/components/field-form.md 3.6, #329): a duplicate of
// the pending submission is ignored, and no change the user made is lost. The rules one by one are
// in form-double-submit.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Suspense, use, useActionState, useRef, useState, useTransition } from "react";
import { describe, expect, it, vi } from "vitest";
import { user } from "../__tests__/browser-user.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  sequencedDeferreds,
} from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { OTPField } from "../otp-field/index.js";
import { Switch } from "../switch/index.js";
import { Form } from "./index.js";
import type { FormErrors } from "./index.js";

type Send = (formData: FormData) => unknown;

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const form = () => screen.getByTestId("form");

function MessageForm({ action }: { action: Send }) {
  return (
    <Form.Root action={action} data-testid="form">
      <input aria-label="Message" name="message" />
      <Form.Submit>Send</Form.Submit>
    </Form.Root>
  );
}

describe("Form.Root: repeat submissions", () => {
  it("a switch that submits on change: on, off, on are three saves", async () => {
    const runs = sequencedDeferreds(3);
    const sent: unknown[] = [];
    function App() {
      const ref = useRef<HTMLFormElement>(null);
      return (
        <Form.Root
          ref={ref}
          data-testid="form"
          autoReset={false}
          action={(formData) => {
            sent.push(formData.get("notify"));
            return runs.next();
          }}
        >
          <Switch
            aria-label="Notify"
            name="notify"
            checkedChangeAction={() => ref.current?.requestSubmit()}
          />
        </Form.Root>
      );
    }
    render(<App />);
    const control = screen.getByRole<HTMLInputElement>("switch");
    for (let i = 0; i < 3; i++) await user.click(control);
    expect(sent).toEqual(["on"]);
    for (const run of runs) await act(async () => run.resolve());
    expect(sent).toEqual(["on", null, "on"]);
    await expect.poll(() => form().hasAttribute("data-pending")).toBe(false);
    expect(control.checked).toBe(true);
  });

  it("two chat messages, the second sent twice: both arrive once, and the text stays until then", async () => {
    const runs = sequencedDeferreds(2);
    const sent: unknown[] = [];
    render(
      <MessageForm
        action={(formData) => {
          sent.push(formData.get("message"));
          return runs.next();
        }}
      />,
    );
    await user.type(field("Message"), "one{Enter}");
    await user.clear(field("Message"));
    await user.type(field("Message"), "two{Enter}");
    await user.click(button("Send"));
    expect(sent).toEqual(["one"]);
    await act(async () => runs[0]!.resolve());
    await flushTasks(3);
    expect(sent).toEqual(["one", "two"]);
    expect(field("Message").value).toBe("two");
    await act(async () => runs[1]!.resolve());
    await expect.poll(() => field("Message").value).toBe("");
    expect(sent).toEqual(["one", "two"]);
  });

  it("a double click, and Enter plus a click, submit once; the button keeps focus", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn<Send>(() => runs.next());
    render(<MessageForm action={action} />);
    await user.click(button("Send"), { clickCount: 2 });
    expect(action).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button("Send"));
    expectPending(button("Send"));
    expect(button("Send")).not.toHaveAttribute("aria-disabled");
    await act(async () => runs[0]!.resolve());
    await expect.poll(() => form().hasAttribute("data-pending")).toBe(false);
    await user.type(field("Message"), "x{Enter}");
    await user.click(button("Send"));
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
  });

  it("an OTP corrected while the first code is checked: both are checked", async () => {
    const runs = sequencedDeferreds(2);
    const sent: unknown[] = [];
    const check = async (_: { errors?: FormErrors }, formData: FormData) => {
      sent.push(formData.get("code"));
      await runs.next();
      return formData.get("code") === "1235" ? {} : { errors: { code: "Wrong code" } };
    };
    function App() {
      const [state, dispatch] = useActionState(check, {});
      return (
        <Form.Root action={dispatch} errors={state.errors} autoReset={false} data-testid="form">
          <Field.Root name="code">
            <Field.Label>Code</Field.Label>
            <OTPField.Root length={4} submitOnComplete>
              <OTPField.Input />
            </OTPField.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form.Root>
      );
    }
    render(<App />);
    await user.type(field("Code"), "1234");
    expect(sent).toEqual(["1234"]);
    await user.keyboard("{Backspace}5");
    await act(async () => runs[0]!.resolve());
    await expect.poll(() => sent).toEqual(["1234", "1235"]);
    await act(async () => runs[1]!.resolve());
    await expect.poll(() => form().hasAttribute("data-pending")).toBe(false);
    expect(field("Code").value).toBe("1235");
    expect(screen.queryByTestId("error")).toBeNull();
  });

  it("a dispatch that finished, its commit held by another action: a change is sent", async () => {
    const other = deferred();
    const sent: unknown[] = [];
    const work = async (_: null, formData: FormData) => {
      sent.push(formData.get("message"));
      return null;
    };
    function App() {
      const [, start] = useTransition();
      const [, dispatch] = useActionState(work, null);
      return (
        <>
          <button type="button" onClick={() => start(() => other.promise)}>
            Other
          </button>
          <MessageForm action={dispatch} />
        </>
      );
    }
    render(<App />);
    await user.click(button("Other"));
    await user.type(field("Message"), "one{Enter}");
    await flushTasks(3);
    expectPending(form());
    await user.clear(field("Message"));
    await user.type(field("Message"), "two{Enter}");
    await expect.poll(() => sent).toEqual(["one", "two"]);
    await act(async () => other.resolve());
    await expect.poll(() => form().hasAttribute("data-pending")).toBe(false);
  });

  it("a search whose results are loading: the newer query is searched", async () => {
    const results = new Map([
      ["ca", deferred<string>()],
      ["cat", deferred<string>()],
    ]);
    function Results({ query }: { query: string }) {
      return <output>{query === "" ? "None" : use(results.get(query)!.promise)}</output>;
    }
    function App() {
      const [query, setQuery] = useState("");
      return (
        <Form.Root
          autoReset={false}
          data-testid="form"
          action={(formData) => setQuery(formData.get("q") as string)}
        >
          <input aria-label="Search" name="q" />
          <Suspense fallback="Loading">
            <Results query={query} />
          </Suspense>
        </Form.Root>
      );
    }
    render(<App />);
    await user.type(field("Search"), "ca{Enter}");
    expectPending(form());
    await user.type(field("Search"), "t{Enter}");
    await act(async () => results.get("cat")!.resolve("Cats"));
    await expect.poll(() => screen.getByRole("status").textContent).toBe("Cats");
    expectNotPending(form());
  });

  it("files are compared by name, size, type and date", async () => {
    const runs = sequencedDeferreds(6);
    const action = vi.fn<Send>(() => runs.next());
    render(
      <Form.Root action={action} autoReset={false}>
        <input type="file" name="file" data-testid="file" />
        <Form.Submit>Upload</Form.Submit>
      </Form.Root>,
    );
    const send = (body?: string, name = "", type = "", lastModified = 0) =>
      act(async () => {
        const list = new DataTransfer();
        if (body !== undefined) list.items.add(new File([body], name, { type, lastModified }));
        screen.getByTestId<HTMLInputElement>("file").files = list.files;
        button("Upload").click();
        // The empty input's data is dated when it is read.
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    await send();
    await send();
    expect(action).toHaveBeenCalledTimes(1);
    await send("one", "a.txt", "text/plain", 1);
    await send("one", "a.txt", "text/plain", 1);
    await send("one", "b.txt", "text/plain", 1);
    await send("three", "b.txt", "text/plain", 1);
    await send("three", "b.txt", "text/css", 1);
    await send("three", "b.txt", "text/css", 2);
    for (const run of runs) await act(async () => run.resolve());
    const files = action.mock.calls.map(([data]) => data.get("file") as File);
    expect(files.map((file) => [file.name, file.size, file.type])).toEqual([
      ["", 0, "application/octet-stream"],
      ["a.txt", 3, "text/plain"],
      ["b.txt", 3, "text/plain"],
      ["b.txt", 5, "text/plain"],
      ["b.txt", 5, "text/css"],
      ["b.txt", 5, "text/css"],
    ]);
  });

  it("Dialog.Form: an edit saved during a save closes the dialog after the newest", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn<Send>(() => runs.next());
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Rename" data-testid="popup">
          <Dialog.Form action={action}>
            <input aria-label="Name" name="name" />
            <Form.Submit value="saved">Save</Form.Submit>
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    const popup = screen.getByTestId<HTMLDialogElement>("popup");
    await expect.poll(() => popup.open).toBe(true);
    await user.type(field("Name"), "a");
    await user.click(button("Save"));
    await user.click(button("Save"));
    await user.type(field("Name"), "b");
    await user.click(button("Save"));
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => runs[0]!.resolve());
    await flushTasks(3);
    expect(action).toHaveBeenCalledTimes(2);
    expect(popup.open).toBe(true);
    expect(field("Name").value).toBe("ab");
    await act(async () => runs[1]!.resolve());
    await expect.poll(() => popup.open).toBe(false);
    expect(popup.returnValue).toBe("saved");
  });
});
