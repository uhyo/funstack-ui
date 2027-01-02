// A submission of a `Form.Root` that waits for uploads (design/components/field-form.md 3.6.2). What
// needs the form data of files and `required` is in file-upload.browser.test.tsx.
import { Activity, useState } from "react";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  fakeTransfer,
  fileInput,
  pick,
  textFile,
  transferEvent,
} from "../__tests__/file-upload-helpers.js";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  flushTasks,
} from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { FormRootProps } from "../form/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { FileUpload } from "./index.js";
import type { FileUploadRootProps } from "./index.js";

type UploadDetails = Parameters<NonNullable<FileUploadRootProps["uploadAction"]>>[1];

/** An `uploadAction` whose calls the test settles, by file name. */
function controlledUploads() {
  const calls = new Map<string, { details: UploadDetails; result: Deferred<unknown> }>();
  const uploadAction = vi.fn((file: File, details: UploadDetails) => {
    const result = deferred<unknown>();
    calls.set(file.name, { details, result });
    return result.promise;
  });
  const end = (name: string, value: unknown = `id-${name}`) =>
    act(async () => calls.get(name)!.result.resolve(value));
  const fail = (name: string, error: unknown) =>
    act(async () => calls.get(name)!.result.reject(error));
  const signal = (name: string) => calls.get(name)!.details.signal;
  return { uploadAction, calls, end, fail, signal };
}

function Upload({
  name = "files",
  children,
  ...props
}: Omit<FileUploadRootProps, "children"> & { children?: ReactNode }) {
  return (
    <FileUpload.Root name={name} multiple {...props}>
      <FileUpload.DropZone data-testid={`zone-${name}`}>
        <FileUpload.Trigger>{`Choose ${name}`}</FileUpload.Trigger>
      </FileUpload.DropZone>
      <FileUpload.List data-testid="list">
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item key={item.id} item={item} data-testid={item.file.name}>
              <FileUpload.Remove>{`Remove ${item.file.name}`}</FileUpload.Remove>
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
      {children}
    </FileUpload.Root>
  );
}

/** A Form that records what it sends, and whose submissions the test ends. */
function recordingAction() {
  const sent: string[][] = [];
  const ends: Deferred<unknown>[] = [];
  const action = vi.fn((formData: FormData) => {
    sent.push([...formData].map(([name, value]) => `${name}=${String(value)}`));
    const end = deferred<unknown>();
    ends.push(end);
    return end.promise;
  });
  return { action, sent, ends };
}

function Ticket({ form, children }: { form: FormRootProps; children: ReactNode }) {
  return (
    <Form.Root data-testid="form" {...form}>
      <input name="title" aria-label="Title" defaultValue="T" />
      {children}
      <Form.Submit name="do" value="create">
        Create
      </Form.Submit>
    </Form.Root>
  );
}

const form = () => screen.getByTestId<HTMLFormElement>("form");
const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const submit = () => click("Create");
const type = (value: string) =>
  act(async () => void fireEvent.input(screen.getByLabelText("Title"), { target: { value } }));
/** A drop: unlike a pick, no event of an input tells the Form. */
const drop = async (...names: string[]) => {
  const files = names.map((name) => textFile(name));
  await transferEvent(screen.getByTestId("zone-files"), "drop", fakeTransfer(files));
};
const isPending = () => form().hasAttribute("data-pending");

describe("a submission that waits for uploads (field-form.md 3.6.2)", () => {
  it("is pending from the submit and is sent with the values, in the order of the list", async () => {
    const uploads = controlledUploads();
    const { action, sent, ends } = recordingAction();
    function Status() {
      return <output>{String(useFormStatus().pending)}</output>;
    }
    const resets = vi.fn();
    render(
      <Ticket form={{ action, onReset: resets }}>
        <input type="hidden" name="files" value="kept" />
        <Upload uploadAction={uploads.uploadAction} />
        <input type="hidden" name="files" value="last" />
        <Status />
      </Ticket>,
    );
    await pick([textFile("a"), textFile("b"), textFile("c")]);
    await uploads.end("b");
    await submit();
    await type("changed");
    expect(isPending()).toBe(true);
    expect(screen.getByRole("button", { name: "Create" })).toHaveAttribute("data-pending");
    // It holds nothing in React, and is no action yet.
    expect(isActionPending()).toBe(false);
    expect(screen.getByRole("status")).toHaveTextContent("false");
    await uploads.end("c");
    expect(action).not.toHaveBeenCalled();
    await uploads.end("a");
    expect(sent).toEqual([
      [
        "title=T",
        "files=kept",
        "files=id-a",
        "files=id-b",
        "files=id-c",
        "files=last",
        "do=create",
      ],
    ]);
    expect(isPending()).toBe(true);
    await act(async () => ends[0]!.resolve(undefined));
    await flushTasks();
    expect(isPending()).toBe(false);
    // The user has typed since.
    expect(resets).not.toHaveBeenCalled();
  });

  it("the pending has no gap when the action is called, and a success resets the form", async () => {
    const uploads = controlledUploads();
    const { action, ends } = recordingAction();
    const states: boolean[] = [];
    render(
      <Ticket
        form={{
          action,
          children: undefined,
          className: ({ pending }) => {
            if (states.at(-1) !== pending) states.push(pending);
            return undefined;
          },
        }}
      >
        <Upload uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    await pick([textFile("a")]);
    await submit();
    await uploads.end("a");
    await act(async () => ends[0]!.resolve(undefined));
    await flushTasks();
    expect(states).toEqual([false, true, false]);
    expect(screen.queryByTestId("a")).toBeNull();
  });

  it("does not wait without an upload that runs, nor while the FileUpload is disabled", async () => {
    const uploads = controlledUploads();
    const { action, sent } = recordingAction();
    const ui = (disabled: boolean) => (
      <Ticket form={{ action, whilePending: "run" }}>
        <Upload uploadAction={uploads.uploadAction} disabled={disabled} />
      </Ticket>
    );
    const { rerender } = render(ui(false));
    await pick([textFile("a")]);
    await uploads.end("a");
    await submit();
    expect(sent).toEqual([["title=T", "files=id-a", "do=create"]]);
    await pick([textFile("b")]);
    rerender(ui(true));
    await submit();
    expect(sent[1]).toEqual(["title=T", "do=create"]);
  });

  it("waits for every FileUpload of the form, and sends nothing for a value that is no string", async () => {
    const uploads = controlledUploads();
    const { action, sent } = recordingAction();
    render(
      <Ticket form={{ action }}>
        <Upload name="one" uploadAction={uploads.uploadAction} />
        <Upload name="two" uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    const [one, two] = document.querySelectorAll<HTMLInputElement>("input[type=file]");
    await pick([textFile("a")], one);
    await pick([textFile("b"), textFile("c")], two);
    await submit();
    await uploads.end("b");
    await uploads.end("c", 7);
    expect(action).not.toHaveBeenCalled();
    await uploads.end("a");
    expect(sent).toEqual([["title=T", "one=id-a", "two=id-b", "do=create"]]);
  });

  it("a repeat is ignored; other data is sent after it, with its own uploads", async () => {
    const uploads = controlledUploads();
    const { action, sent, ends } = recordingAction();
    render(
      <Ticket form={{ action }}>
        <Upload uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    await drop("a");
    await submit();
    await submit();
    await type("U");
    await submit();
    await submit();
    await uploads.end("a");
    expect(sent).toEqual([["title=T", "files=id-a", "do=create"]]);
    await act(async () => ends[0]!.resolve(undefined));
    await flushTasks();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(["title=U", "files=id-a", "do=create"]);
    // A repeat of the one that runs now.
    await submit();
    await act(async () => ends[1]!.resolve(undefined));
    await flushTasks();
    expect(sent).toHaveLength(2);
    expect(isPending()).toBe(false);
  });

  it("a file added since is not part of it; a submit with it is another submission", async () => {
    const uploads = controlledUploads();
    const { action, sent, ends } = recordingAction();
    render(
      <Ticket form={{ action }}>
        <Upload uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    await drop("a");
    await submit();
    await drop("b");
    await submit();
    await uploads.end("a");
    expect(sent).toEqual([["title=T", "files=id-a", "do=create"]]);
    // The newest submission is pending and has the file: a repeat.
    await submit();
    await act(async () => ends[0]!.resolve(undefined));
    await flushTasks();
    expect(screen.getByTestId("a")).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    await uploads.end("b");
    await flushTasks();
    expect(sent.slice(1)).toEqual([["title=T", "files=id-a", "files=id-b", "do=create"]]);
  });

  it("a file added while the action runs is no repeat", async () => {
    const uploads = controlledUploads();
    const { action, sent, ends } = recordingAction();
    render(
      <Ticket form={{ action }}>
        <Upload uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    await drop("a");
    await submit();
    await uploads.end("a");
    await drop("b");
    await submit();
    await uploads.end("b");
    await act(async () => ends[0]!.resolve(undefined));
    await flushTasks();
    expect(sent[1]).toEqual(["title=T", "files=id-a", "files=id-b", "do=create"]);
  });

  it('whilePending="run": each is called when its own uploads have ended', async () => {
    const uploads = controlledUploads();
    const { action, sent } = recordingAction();
    render(
      <Ticket form={{ action, whilePending: "run" }}>
        <Upload uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    await drop("a");
    await submit();
    await click("Remove a");
    expect(sent).toEqual([["title=T", "do=create"]]);
    await drop("b");
    await submit();
    await submit();
    await uploads.end("b");
    expect(sent.slice(1)).toEqual(Array(2).fill(["title=T", "files=id-b", "do=create"]));
  });

  it("a removed file is not sent; without it the action is called at once", async () => {
    const uploads = controlledUploads();
    const { action, sent } = recordingAction();
    render(
      <Ticket form={{ action }}>
        <Upload uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    await drop("a", "b", "c");
    await submit();
    await uploads.end("a");
    await uploads.end("b");
    await click("Remove a");
    expect(sent).toEqual([]);
    await click("Remove c");
    expect(sent).toEqual([["title=T", "files=id-b", "do=create"]]);
  });

  it("details.reject() removes the file, and the submission goes on", async () => {
    const { action, sent } = recordingAction();
    const gate = deferred();
    render(
      <Ticket form={{ action }}>
        <Upload
          uploadAction={async (_file, details) => {
            await gate.promise;
            details.reject();
          }}
        />
      </Ticket>,
    );
    await drop("a");
    await submit();
    await act(async () => gate.resolve());
    expect(sent).toEqual([["title=T", "do=create"]]);
  });

  it("an upload that fails ends it: the error shows, the input has the focus, nothing is sent", async () => {
    const probe = errorProbe();
    const uploads = controlledUploads();
    const { action } = recordingAction();
    const resets = vi.fn();
    render(
      <ErrorWatch probe={probe}>
        <Ticket form={{ action, onReset: resets }}>
          <Field.Root name="files">
            <Field.Label>Files</Field.Label>
            <Upload name={undefined} uploadAction={uploads.uploadAction} />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Ticket>
      </ErrorWatch>,
    );
    await drop("a", "b");
    await submit();
    await type("U");
    await submit();
    expect(screen.queryByTestId("error")).toBeNull();
    const error = new Error("offline");
    await uploads.fail("a", error);
    await flushTasks();
    expect(isPending()).toBe(false);
    expect(screen.getByTestId("error")).toHaveTextContent(
      "Remove the files that were not uploaded, or try again.",
    );
    expect(fileInput()).toHaveFocus();
    expectReported(probe, error);
    await uploads.end("b");
    await flushTasks();
    expect(action).not.toHaveBeenCalled();
    expect(resets).not.toHaveBeenCalled();
    // The failed file blocks as a constraint, and no submission was made for a repeat to be one of.
    await submit();
    expect(isPending()).toBe(false);
    await click("Remove a");
    expect(screen.queryByTestId("error")).toBeNull();
    await submit();
    expect(action).toHaveBeenCalledOnce();
  });

  it("a reset withdraws it", async () => {
    const uploads = controlledUploads();
    const { action } = recordingAction();
    render(
      <Ticket form={{ action }}>
        <Upload uploadAction={uploads.uploadAction} />
      </Ticket>,
    );
    await drop("a");
    await submit();
    await act(async () => form().reset());
    await flushTasks();
    expect(uploads.signal("a").aborted).toBe(true);
    expect(isPending()).toBe(false);
    await uploads.end("a");
    expect(action).not.toHaveBeenCalled();
  });

  it("a submitter with its own action is refused with the message", async () => {
    const uploads = controlledUploads();
    const { action, sent, ends } = recordingAction();
    const draft = vi.fn();
    render(
      <Ticket form={{ action }}>
        <Field.Root name="files">
          <Upload name={undefined} uploadAction={uploads.uploadAction} />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button formAction={draft}>Draft</button>
      </Ticket>,
    );
    await drop("a");
    await click("Draft");
    expect(draft).not.toHaveBeenCalled();
    expect(screen.getByTestId("error")).toHaveTextContent("Wait until the files are uploaded.");
    expect(fileInput()).toHaveFocus();
    await uploads.end("a");
    expect(screen.queryByTestId("error")).toBeNull();
    await click("Draft");
    expect(draft).toHaveBeenCalledOnce();
    await submit();
    expect(sent).toHaveLength(1);
    // The refusal does not outlive those uploads: the normal button waits for a later one.
    await act(async () => ends[0]!.resolve(undefined));
    await drop("b");
    await submit();
    expect(screen.queryByTestId("error")).toBeNull();
    expect(sent).toHaveLength(1);
    await uploads.end("b");
    expect(sent[1]).toContain("files=id-b");
  });

  it("without a Field too, the refusal ends with the uploads", async () => {
    const uploads = controlledUploads();
    const { action, sent } = recordingAction();
    render(
      <Ticket form={{ action }}>
        <Upload uploadAction={uploads.uploadAction} />
        <button formAction={() => {}}>Draft</button>
      </Ticket>,
    );
    await drop("a");
    await click("Draft");
    expect(fileInput().validationMessage).toBe("Wait until the files are uploaded.");
    await uploads.end("a");
    expect(fileInput().validationMessage).toBe("");
    await submit();
    expect(sent).toEqual([["title=T", "files=id-a", "do=create"]]);
  });

  describe("a submit before React has rendered what happened", () => {
    /** `change`, and the submit as soon as the microtasks after it have run, in one task. */
    const submitRightAfter = (change: () => void) =>
      act(async () => {
        change();
        for (let i = 0; i < 20; i++) await Promise.resolve();
        form().requestSubmit();
      });

    it("has a file that was dropped", async () => {
      const uploads = controlledUploads();
      const { action, sent } = recordingAction();
      render(
        <Ticket form={{ action }}>
          <Upload uploadAction={uploads.uploadAction} />
        </Ticket>,
      );
      const event = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: fakeTransfer([textFile("a")]) });
      await act(async () => {
        screen.getByTestId("zone-files").dispatchEvent(event);
        form().requestSubmit();
      });
      expect(isPending()).toBe(true);
      expect(sent).toEqual([]);
      await uploads.end("a");
      expect(sent).toEqual([["title=T", "files=id-a"]]);
    });

    it("has the value of an upload that has just ended, also in a plain form", async () => {
      const uploads = controlledUploads();
      const { action, sent } = recordingAction();
      const { unmount } = render(
        <Ticket form={{ action }}>
          <Upload uploadAction={uploads.uploadAction} />
        </Ticket>,
      );
      await drop("a");
      await submitRightAfter(() => uploads.calls.get("a")!.result.resolve("id-a"));
      expect(sent).toEqual([["title=T", "files=id-a"]]);
      unmount();

      const posted: unknown[] = [];
      render(
        <form
          data-testid="form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            posted.push(...new FormData(event.currentTarget).getAll("files"));
          }}
        >
          <Upload uploadAction={uploads.uploadAction} />
        </form>,
      );
      await drop("b");
      await submitRightAfter(() => uploads.calls.get("b")!.result.resolve("id-b"));
      expect(posted).toEqual(["id-b"]);
    });

    it("is refused for an upload that has just failed", async () => {
      const uploads = controlledUploads();
      const { action, sent } = recordingAction();
      const probe = errorProbe();
      render(
        <ErrorWatch probe={probe}>
          <Ticket form={{ action }}>
            <Upload uploadAction={uploads.uploadAction} />
          </Ticket>
        </ErrorWatch>,
      );
      await drop("a");
      await submitRightAfter(() => uploads.calls.get("a")!.result.reject(new Error("no")));
      expect(sent).toEqual([]);
      expect(fileInput().validationMessage).toMatch(/^Remove the files/);
      await click("Remove a");
      await submit();
      expect(sent).toHaveLength(1);
    });
  });

  it("a plain form is refused, and a later submit goes through", async () => {
    const uploads = controlledUploads();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Field.Root name="files">
          <Upload name={undefined} uploadAction={uploads.uploadAction} />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button>Create</button>
      </form>,
    );
    await drop("a");
    expect(screen.queryByTestId("error")).toBeNull();
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error")).toHaveTextContent("Wait until the files are uploaded.");
    await uploads.end("a");
    expect(screen.queryByTestId("error")).toBeNull();
    await submit();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("goes on while an Activity hides the form", async () => {
    const uploads = controlledUploads();
    const { action, sent, ends } = recordingAction();
    const ui = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Ticket form={{ action }}>
          <Upload uploadAction={uploads.uploadAction} />
        </Ticket>
      </Activity>
    );
    const { rerender } = render(ui("visible"));
    await drop("a");
    await submit();
    await act(async () => rerender(ui("hidden")));
    await uploads.end("a");
    expect(sent).toEqual([["title=T", "files=id-a", "do=create"]]);
    await act(async () => rerender(ui("visible")));
    expect(isPending()).toBe(true);
    await act(async () => ends[0]!.resolve(undefined));
    await flushTasks();
    expect(isPending()).toBe(false);
  });
});

describe("the unmount of a form that waits (field-form.md 3.6.2 rule 10)", () => {
  it.each(["the form", "the FileUpload"])(
    "%s: sent with the uploads of the submit",
    async (what) => {
      const uploads = controlledUploads();
      const { action, sent, ends } = recordingAction();
      const probe = errorProbe();
      function App({ shown }: { shown: boolean }) {
        const upload = <Upload uploadAction={uploads.uploadAction} />;
        if (what === "the form" && !shown) return null;
        return <Ticket form={{ action }}>{shown && upload}</Ticket>;
      }
      const ui = (shown: boolean) => (
        <ErrorWatch probe={probe}>
          <App shown={shown} />
        </ErrorWatch>
      );
      const { rerender } = render(ui(true));
      await drop("a", "b", "c", "d");
      await submit();
      await drop("e");
      await act(async () => rerender(ui(false)));
      expect(uploads.signal("a").aborted).toBe(false);
      for (const name of ["a", "b", "c", "d"]) await uploads.end(name);
      // The fourth started after the unmount; the one that was added since never did.
      expect(uploads.calls.has("e")).toBe(false);
      expect(sent).toEqual([
        ["title=T", "files=id-a", "files=id-b", "files=id-c", "files=id-d", "do=create"],
      ]);
      await act(async () => ends[0]!.resolve(undefined));
      await flushTasks();
      expectReported(probe);
      if (what === "the FileUpload") expect(isPending()).toBe(false);
    },
  );

  it.each([
    ["a throw as itself", new Error("offline"), "offline"],
    ["a cancelled request", new DOMException("x", "AbortError"), /were not uploaded/],
    ["keepDraft(message)", "A virus", "A virus"],
    ["keepDraft()", "", /were not uploaded/],
  ])("a failure is reported, once: %s", async (_name, failure, message) => {
    const gate = deferred();
    const { action } = recordingAction();
    const probe = errorProbe();
    const ui = (shown: boolean) => (
      <ErrorWatch probe={probe}>
        {shown && (
          <Ticket form={{ action }}>
            <Upload
              uploadAction={async (file, details) => {
                if (file.name === "b") return new Promise(() => {});
                await gate.promise;
                if (typeof failure !== "string") throw failure;
                details.keepDraft(failure);
              }}
            />
          </Ticket>
        )}
      </ErrorWatch>
    );
    const { rerender } = render(ui(true));
    await drop("a", "b");
    await submit();
    await act(async () => rerender(ui(false)));
    await act(async () => gate.resolve());
    await flushTasks();
    expect(action).not.toHaveBeenCalled();
    const reported = probe.reported.mock.calls.map(([error]) => error);
    expect(reported).toHaveLength(1);
    expect(reported[0]).toMatchObject({ message: expect.stringMatching(message) as string });
  });

  it("a dialog that the user closes meanwhile: the record is saved", async () => {
    const uploads = controlledUploads();
    const { action, sent, ends } = recordingAction();
    function App() {
      const [open, setOpen] = useState(true);
      return (
        <Dialog.Root open={open} openChangeAction={setOpen}>
          <Dialog.Popup aria-label="Ticket">
            <Dialog.Form action={action}>
              <Upload uploadAction={uploads.uploadAction} />
              <button>Create</button>
              <Dialog.Close>Cancel</Dialog.Close>
            </Dialog.Form>
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    render(<App />);
    await flushTasks();
    await drop("a");
    await submit();
    await click("Cancel");
    await flushTasks();
    await uploads.end("a");
    expect(sent).toEqual([["files=id-a"]]);
    await act(async () => ends[0]!.resolve(undefined));
    await flushTasks();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
