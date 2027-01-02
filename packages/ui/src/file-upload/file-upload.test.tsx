import { Activity, StrictMode, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  fakeTransfer,
  fileInput,
  pick,
  setFiles,
  stubObjectUrls,
  textFile,
  transferEvent,
} from "../__tests__/file-upload-helpers.js";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  flushMicrotasks,
  flushTasks,
  hydrateFromServer,
  setupUser,
  silenceErrors,
  silenceWarnings,
} from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { onCleanup } from "../__tests__/cleanups.js";
import { Field } from "../field/index.js";
import { FileUpload } from "./index.js";
import type {
  FileUploadAnnouncement,
  FileUploadItem,
  FileUploadRootProps,
  FileUploadRootState,
  FileUploadUploadControls,
} from "./index.js";

// N/A (testing.md 10.1): controlled and uncontrolled (the list is the library's, file-upload.md 13),
// arrow keys. What only a browser shows (the form data, `required`, a reset, the picker, real drops)
// is in file-upload.browser.test.tsx: jsdom has no `DataTransfer` to write the input with.

function Files({
  children,
  zone = false,
  ...props
}: Omit<FileUploadRootProps, "children"> & { zone?: boolean; children?: ReactNode }) {
  const trigger = <FileUpload.Trigger data-testid="trigger">Choose</FileUpload.Trigger>;
  return (
    <FileUpload.Root {...props}>
      {zone ? (
        <FileUpload.DropZone data-testid="zone">
          {trigger}
          <input aria-label="Note" />
        </FileUpload.DropZone>
      ) : (
        trigger
      )}
      <FileUpload.List aria-label="Files" data-testid="list">
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item key={item.id} item={item} data-testid={item.file.name}>
              <FileUpload.Image />
              {item.file.name} {item.message}
              <FileUpload.Retry>{`Retry ${item.file.name}`}</FileUpload.Retry>
              <FileUpload.Remove aria-label={`Remove ${item.file.name}`}>x</FileUpload.Remove>
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
      {children}
    </FileUpload.Root>
  );
}

const names = (): string[] =>
  within(screen.getByTestId("list"))
    .queryAllByRole("listitem")
    .map((item) => item.dataset["testid"]!);
const button = (name: string): HTMLElement => screen.getByRole("button", { name });
const status = (name: string): string | undefined => screen.getByTestId(name).dataset["status"];
const hiddenValues = (): string[] =>
  [...document.querySelectorAll<HTMLInputElement>("input[type=hidden]")]
    .map(({ value }) => value)
    .filter(Boolean);

/** Records what is spoken (`ariaNotify`, which jsdom has not). */
function recordSpeech(): string[] {
  const spoken: string[] = [];
  Object.defineProperty(Element.prototype, "ariaNotify", {
    configurable: true,
    value: (text: string) => spoken.push(text),
  });
  onCleanup(() => Reflect.deleteProperty(Element.prototype, "ariaNotify"));
  return spoken;
}

type UploadDetails = Parameters<NonNullable<FileUploadRootProps["uploadAction"]>>[1];

/** An `uploadAction` whose calls the test settles, by file name. */
function controlledUploads() {
  const calls: { name: string; details: UploadDetails; result: Deferred<unknown> }[] = [];
  const uploadAction = vi.fn((file: File, details: UploadDetails) => {
    const result = deferred<unknown>();
    calls.push({ name: file.name, details, result });
    return result.promise;
  });
  const call = (name: string) => calls.findLast((one) => one.name === name)!;
  const settle = (name: string, value?: unknown) =>
    act(async () => call(name).result.resolve(value));
  const fail = (name: string, error: unknown) => act(async () => call(name).result.reject(error));
  return { uploadAction, calls, call, settle, fail, started: () => calls.map(({ name }) => name) };
}

describe("parts and roles (file-upload.md 1, 11)", () => {
  it("renders a label with the native input, a list and named buttons", async () => {
    render(<Files name="docs" multiple accept=".txt" capture="user" required form="f" zone />);
    const trigger = screen.getByTestId("trigger");
    const input = fileInput();
    expect(trigger.tagName).toBe("LABEL");
    expect(trigger).toContainElement(input);
    expect(input).toHaveAccessibleName("Choose");
    for (const [name, value] of Object.entries({
      name: "docs",
      accept: ".txt",
      capture: "user",
      form: "f",
      multiple: "",
      required: "",
    })) {
      expect(input).toHaveAttribute(name, value);
    }
    expect(screen.getByTestId("zone")).not.toHaveAttribute("role");
    expect(screen.getByTestId("zone")).not.toHaveAttribute("tabindex");
    const list = screen.getByRole("list", { name: "Files" });
    expect(list).toHaveAttribute("data-empty");

    await pick([textFile("a.txt")]);
    expect(list).not.toHaveAttribute("data-empty");
    expect(screen.getByTestId("a.txt").tagName).toBe("LI");
    expect(status("a.txt")).toBe("selected");
    expect(button("Remove a.txt")).toHaveAttribute("type", "button");
    expect(screen.queryByRole("button", { name: "Retry a.txt" })).toBeNull();
  });

  it("forwards the name, the description, autoFocus and inputRef to the input", () => {
    const ref = vi.fn();
    render(
      <FileUpload.Root>
        <FileUpload.Trigger
          aria-label="Photo"
          aria-describedby="hint"
          autoFocus
          inputRef={(element) => ref(element)}
        />
        <p id="hint">Up to 5 MB</p>
      </FileUpload.Root>,
    );
    expect(fileInput()).toHaveAccessibleName("Photo");
    expect(fileInput()).toHaveAccessibleDescription("Up to 5 MB");
    expect(fileInput()).toHaveFocus();
    expect(ref).toHaveBeenCalledWith(fileInput());
  });

  it("throws for a part outside its parent", () => {
    silenceErrors();
    expect(() => render(<FileUpload.List />)).toThrow(/inside a FileUpload.Root/);
    expect(() =>
      render(
        <FileUpload.Root>
          <FileUpload.Trigger>Choose</FileUpload.Trigger>
          <FileUpload.Remove>x</FileUpload.Remove>
        </FileUpload.Root>,
      ),
    ).toThrow(/FileUpload.Remove must be rendered inside a FileUpload.Item/);
  });

  it("names an `uploadAction` that is a dispatch function, which React needs in a transition", () => {
    const errors = silenceErrors();
    function App() {
      const [, upload] = useActionState((_state: null, _file: File) => null, null);
      return <Files uploadAction={upload} />;
    }
    render(<App />);
    expect(String(errors.mock.calls[0]?.[0])).toMatch(/`uploadAction` was given the dispatch/);
  });

  it("warns in development when the Trigger goes, not when it is hidden or replaced", async () => {
    const errors = silenceErrors();
    const ui = (trigger: ReactNode, mode: "visible" | "hidden" = "visible") => (
      <Activity mode={mode}>
        <FileUpload.Root>{trigger}</FileUpload.Root>
      </Activity>
    );
    const first = <FileUpload.Trigger key="1">Choose</FileUpload.Trigger>;
    const { rerender, unmount } = render(ui(first));
    await act(async () => rerender(ui(first, "hidden")));
    await act(async () => rerender(ui(first)));
    await act(async () => rerender(ui(<FileUpload.Trigger key="2">Choose</FileUpload.Trigger>)));
    expect(errors).not.toHaveBeenCalled();
    await act(async () => rerender(ui(null)));
    expect(errors.mock.calls.map(([text]) => String(text))).toEqual([
      expect.stringMatching(/its FileUpload.Trigger was removed/),
    ]);
    await act(async () => rerender(ui(first)));
    unmount();
    await flushTasks();
    expect(errors).toHaveBeenCalledTimes(1);
  });

  it("warns in development about what cannot work", async () => {
    const errors = silenceErrors();
    const warnings = silenceWarnings();
    const message = (pattern: RegExp) =>
      errors.mock.calls.some(([text]) => pattern.test(String(text)));
    render(<FileUpload.Root>{null}</FileUpload.Root>);
    expect(message(/no FileUpload.Trigger inside/)).toBe(true);

    const trigger = <FileUpload.Trigger>Choose</FileUpload.Trigger>;
    const { rerender } = render(
      <FileUpload.Root maxFiles={2}>
        {trigger}
        {trigger}
      </FileUpload.Root>,
    );
    expect(message(/two FileUpload.Trigger parts/)).toBe(true);
    expect(warnings).toHaveBeenCalledWith(expect.stringMatching(/`maxFiles` has no effect/));
    rerender(
      <FileUpload.Root maxFiles={2} uploadAction={() => {}}>
        {trigger}
      </FileUpload.Root>,
    );
    expect(message(/`uploadAction` was added or removed/)).toBe(true);

    render(
      <FileUpload.Root>
        <FileUpload.Trigger render={<button />} />
        <FileUpload.List render={<div />} />
      </FileUpload.Root>,
    );
    await flushMicrotasks();
    expect(message(/Trigger: rendered a <button>/)).toBe(true);
    expect(message(/Trigger: the file input has no accessible name/)).toBe(true);
    expect(message(/List: rendered a <div>/)).toBe(true);
  });
});

describe("choosing files (file-upload.md 3)", () => {
  it("with multiple every pick adds, and the same file twice is two items", async () => {
    render(<Files multiple />);
    await pick([textFile("a.txt"), textFile("b.txt")]);
    await pick([textFile("a.txt")]);
    expect(names()).toEqual(["a.txt", "b.txt", "a.txt"]);
  });

  it("without multiple a new file replaces the one there", async () => {
    render(<Files />);
    await pick([textFile("a.txt")]);
    await pick([textFile("b.txt")]);
    expect(names()).toEqual(["b.txt"]);
  });

  it("works through user-event's upload on the label", async () => {
    const user = setupUser();
    render(<Files multiple />);
    await user.upload(screen.getByTestId("trigger"), [textFile("a.txt")]);
    expect(names()).toEqual(["a.txt"]);
  });

  it("a drop adds files and the files of folders, with their paths", async () => {
    const states: FileUploadItem[] = [];
    render(
      <FileUpload.Root multiple>
        {({ items }) => {
          states.splice(0, states.length, ...items);
          return (
            <FileUpload.DropZone data-testid="zone">
              <FileUpload.Trigger>Choose</FileUpload.Trigger>
            </FileUpload.DropZone>
          );
        }}
      </FileUpload.Root>,
    );
    const folder = {
      name: "photos",
      entries: [
        textFile(".DS_Store"),
        { name: "2026", entries: [textFile("b.png"), textFile("Thumbs.db")] },
        textFile("c.png"),
      ],
    };
    const event = await transferEvent(
      screen.getByTestId("zone"),
      "drop",
      fakeTransfer([textFile("a.png"), folder]),
    );
    await flushTasks();
    expect(event.defaultPrevented).toBe(true);
    expect(states.map(({ file, path }) => [file.name, path])).toEqual([
      ["a.png", ""],
      ["b.png", "photos/2026/b.png"],
      ["c.png", "photos/c.png"],
    ]);
  });

  it("without multiple a folder is refused and not read", async () => {
    const announce = vi.fn(() => null);
    render(<Files zone announce={announce} />);
    const folder = { name: "photos", entries: [textFile("a.png")] };
    await transferEvent(screen.getByTestId("zone"), "drop", fakeTransfer([folder]));
    expect(names()).toEqual([]);
    expect(announce).toHaveBeenCalledWith(
      { type: "refused", refused: [{ name: "photos", size: 0, type: "", reason: "folder" }] },
      expect.anything(),
    );
  });

  it("marks the zones during a drag with files, and the one under the pointer", async () => {
    render(
      <>
        <Files zone />
        <p data-testid="outside">Text</p>
      </>,
    );
    const zone = screen.getByTestId("zone");
    const outside = screen.getByTestId("outside");
    const files = fakeTransfer([textFile("a.txt")]);

    let event = await transferEvent(outside, "dragenter", files);
    expect(zone).toHaveAttribute("data-dragging");
    expect(zone).not.toHaveAttribute("data-droptarget");
    // A drop there would do nothing, and the browser is told so.
    expect(event.defaultPrevented).toBe(true);
    expect(files.dropEffect).toBe("none");

    event = await transferEvent(fileInput(), "dragenter", files);
    expect(zone).toHaveAttribute("data-droptarget");
    await transferEvent(outside, "dragleave", files);
    expect(zone).toHaveAttribute("data-droptarget");

    event = await transferEvent(zone, "dragover", files);
    expect(files.dropEffect).toBe("copy");
    await transferEvent(fileInput(), "dragleave", files);
    expect(zone).not.toHaveAttribute("data-dragging");
    expect(zone).not.toHaveAttribute("data-droptarget");
  });

  it("does not touch a drag of text, nor one that began on the page", async () => {
    render(<Files zone multiple />);
    const zone = screen.getByTestId("zone");
    const text = fakeTransfer([], ["text/plain"]);
    expect((await transferEvent(zone, "dragover", text)).defaultPrevented).toBe(false);
    expect((await transferEvent(zone, "drop", text)).defaultPrevented).toBe(false);

    const picture = fakeTransfer([textFile("a.png")], ["text/uri-list", "Files"]);
    await transferEvent(zone, "dragstart", picture);
    await transferEvent(zone, "dragover", picture);
    expect(zone).not.toHaveAttribute("data-dragging");
    await transferEvent(zone, "drop", picture);
    await transferEvent(zone, "dragend", picture);
    expect(names()).toEqual([]);
    await transferEvent(zone, "drop", picture);
    expect(names()).toEqual(["a.png"]);
  });

  it("takes a desktop drop after a drag of the page that was cancelled or lost its source", async () => {
    const source = (cancels: boolean) => (
      <span data-testid="source" onDragStart={(event) => cancels && event.preventDefault()} />
    );
    const ui = (children: ReactNode) => (
      <>
        {children}
        <Files zone multiple />
      </>
    );
    const { rerender } = render(ui(source(true)));
    const files = fakeTransfer([textFile("a.txt")]);
    await transferEvent(screen.getByTestId("source"), "dragstart", files);
    expect((await transferEvent(screen.getByTestId("zone"), "drop", files)).defaultPrevented).toBe(
      true,
    );
    expect(names()).toEqual(["a.txt"]);

    rerender(ui(source(false)));
    await transferEvent(screen.getByTestId("source"), "dragstart", files);
    document.body.dispatchEvent(new Event("pointermove", { bubbles: true }));
    await transferEvent(screen.getByTestId("zone"), "drop", files);
    expect(names()).toEqual(["a.txt"]);
    rerender(ui(null));
    document.body.dispatchEvent(new Event("pointermove", { bubbles: true }));
    await transferEvent(screen.getByTestId("zone"), "drop", files);
    expect(names()).toEqual(["a.txt", "a.txt"]);
  });

  it("a paste with the focus in the zone counts where its event is elsewhere (Firefox)", async () => {
    render(
      <>
        <Files zone multiple />
        <button>Outside</button>
      </>,
    );
    const picture = fakeTransfer([textFile("a.png", 3, "image/png")]);
    act(() => button("Outside").focus());
    await transferEvent(document.body, "paste", picture);
    expect(names()).toEqual([]);
    act(() => fileInput().focus());
    expect((await transferEvent(document.body, "paste", picture)).defaultPrevented).toBe(true);
    expect(names()).toEqual(["a.png"]);
  });

  it("cancels a drop that misses, while a zone is mounted", async () => {
    const files = fakeTransfer([textFile("a.txt")]);
    const { rerender } = render(<Files zone multiple />);
    expect((await transferEvent(document.body, "drop", files)).defaultPrevented).toBe(true);
    expect(names()).toEqual([]);
    rerender(<Files multiple />);
    expect((await transferEvent(document.body, "drop", files)).defaultPrevented).toBe(false);
  });

  it("leaves a drop that something else takes: a handler, a native file input", async () => {
    render(
      <>
        <div data-testid="own" onDrop={(event) => event.preventDefault()} />
        <input type="file" data-testid="native" />
        <FileUpload.Root multiple>
          <FileUpload.DropZone data-testid="zone" onDrop={(event) => event.preventDefault()}>
            <FileUpload.Trigger>Choose</FileUpload.Trigger>
          </FileUpload.DropZone>
          <FileUpload.List data-testid="list">
            {({ items }) => items.map((item) => <FileUpload.Item key={item.id} item={item} />)}
          </FileUpload.List>
        </FileUpload.Root>
      </>,
    );
    const files = fakeTransfer([textFile("a.txt")]);
    const native = screen.getByTestId("native");
    expect((await transferEvent(native, "dragover", files)).defaultPrevented).toBe(false);
    expect((await transferEvent(native, "drop", files)).defaultPrevented).toBe(false);
    await transferEvent(screen.getByTestId("own"), "drop", files);
    await transferEvent(screen.getByTestId("zone"), "drop", files);
    expect(names()).toEqual([]);
  });

  it("a paste inside the zone adds files; text with a picture of it stays text", async () => {
    render(<Files zone multiple />);
    const note = screen.getByRole("textbox", { name: "Note" });
    const picture = textFile("image.png");
    const sheet = fakeTransfer([picture], ["text/plain", "Files"], "1\t2");
    expect((await transferEvent(note, "paste", sheet)).defaultPrevented).toBe(false);
    expect(
      (await transferEvent(document.body, "paste", fakeTransfer([picture]))).defaultPrevented,
    ).toBe(false);
    expect(names()).toEqual([]);
    const screenshot = fakeTransfer([picture], ["Files", "image/png"]);
    expect((await transferEvent(note, "paste", screenshot)).defaultPrevented).toBe(true);
    expect(names()).toEqual(["image.png"]);
    // A file manager's copy: the text is the names.
    const copied = [textFile("a.txt"), textFile("b.txt")];
    await transferEvent(
      note,
      "paste",
      fakeTransfer(copied, ["text/plain", "Files"], "a.txt\rb.txt"),
    );
    expect(names()).toEqual(["image.png", "a.txt", "b.txt"]);
  });
});

describe("disabled and readOnly (file-upload.md 3, 7)", () => {
  it.each(["disabled", "readOnly"] as const)("%s: nothing is added or removed", async (prop) => {
    const { rerender } = render(<Files zone multiple required />);
    await pick([textFile("a.txt")]);
    rerender(<Files zone multiple required {...{ [prop]: true }} />);
    const zone = screen.getByTestId("zone");
    const files = fakeTransfer([textFile("b.txt")]);
    expect((await transferEvent(zone, "dragover", files)).defaultPrevented).toBe(true);
    expect(files.dropEffect).toBe("none");
    expect(zone).not.toHaveAttribute("data-dragging");
    expect((await transferEvent(zone, "drop", files)).defaultPrevented).toBe(true);
    expect((await transferEvent(zone, "paste", files)).defaultPrevented).toBe(false);
    await pick([textFile("c.txt")]);
    expect(names()).toEqual(["a.txt"]);
    expect(button("Remove a.txt")).toBeDisabled();
    const attribute = prop === "disabled" ? "data-disabled" : "data-readonly";
    expect(zone).toHaveAttribute(attribute);
    expect(screen.getByTestId("trigger")).toHaveAttribute(attribute);
  });

  it("readOnly keeps the input focusable, named and out of validation, and opens no picker", () => {
    render(<Files name="docs" readOnly required />);
    const input = fileInput();
    expect(input).toBeEnabled();
    expect(input).toHaveAttribute("name", "docs");
    expect(input).not.toBeRequired();
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => void input.dispatchEvent(click));
    expect(click.defaultPrevented).toBe(true);
  });

  it("disabled: the input is disabled, and so are the uploaded values; an upload goes on", async () => {
    const { uploadAction, settle, call } = controlledUploads();
    const { rerender } = render(<Files name="docs" uploadAction={uploadAction} />);
    await pick([textFile("a.txt")]);
    rerender(<Files name="docs" uploadAction={uploadAction} disabled />);
    expect(fileInput()).toBeDisabled();
    expect(call("a.txt").details.signal.aborted).toBe(false);
    await settle("a.txt", "id-a");
    expect(hiddenValues()).toEqual(["id-a"]);
    expect(document.querySelector("input[type=hidden]")).toBeDisabled();
  });

  it("a folder that is read while the Root is disabled adds nothing", async () => {
    const { rerender } = render(<Files zone multiple />);
    const gate = deferred<File>();
    const transfer = {
      ...fakeTransfer([]),
      items: [
        {
          kind: "file",
          getAsFile: () => null,
          webkitGetAsEntry: () => ({
            isDirectory: true,
            name: "f",
            createReader: () => ({
              readEntries: (resolve: (e: object[]) => void) =>
                void gate.promise.then(() => resolve([])),
            }),
          }),
        },
        ...fakeTransfer([textFile("a.txt")]).items,
      ],
    };
    await transferEvent(screen.getByTestId("zone"), "drop", transfer);
    rerender(<Files zone multiple disabled />);
    await act(async () => gate.resolve(textFile("x")));
    await flushTasks();
    expect(names()).toEqual([]);
  });
});

describe("refused files (file-upload.md 5)", () => {
  function State({ show }: { show: (state: FileUploadRootState) => void }) {
    return (
      <FileUpload.Root multiple accept=".txt" maxFiles={2}>
        {(state) => {
          show(state);
          return (
            <>
              <FileUpload.Trigger>Choose</FileUpload.Trigger>
              <FileUpload.List>
                {({ items }) =>
                  items.map((item) => (
                    <FileUpload.Item key={item.id} item={item}>
                      <FileUpload.Remove>{`Remove ${item.file.name}`}</FileUpload.Remove>
                    </FileUpload.Item>
                  ))
                }
              </FileUpload.List>
            </>
          );
        }}
      </FileUpload.Root>
    );
  }

  it("are in state.refused until the next add or removal", async () => {
    const show = vi.fn();
    render(<State show={show} />);
    const refused = () =>
      (show.mock.lastCall![0] as FileUploadRootState).refused.map(({ name, reason }) => [
        name,
        reason,
      ]);
    await pick([textFile("a.txt"), textFile("b.pdf")]);
    expect(refused()).toEqual([["b.pdf", "accept"]]);
    await pick([textFile("c.txt"), textFile("d.txt")]);
    expect(refused()).toEqual([["d.txt", "maxFiles"]]);
    await setupUser().click(button("Remove a.txt"));
    expect(refused()).toEqual([]);
  });

  it("are the field's error, which blocks nothing and leaves with the next change", async () => {
    const spoken = recordSpeech();
    render(
      <Field.Root name="docs" data-testid="field">
        <Field.Label>Documents</Field.Label>
        <Files multiple maxSize={5} />
        <Field.Error data-testid="error" />
      </Field.Root>,
    );
    expect(fileInput()).toHaveAccessibleName("Documents Choose");
    await pick([textFile("a.txt"), textFile("big.txt", 9)]);
    const text = "big.txt was not added: larger than 5 bytes";
    expect(screen.getByTestId("error")).toHaveTextContent(text);
    expect(fileInput()).toHaveAccessibleDescription(text);
    expect(fileInput()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("trigger")).toHaveAttribute("data-invalid");
    expect(fileInput().validity.valid).toBe(true);
    expect(spoken).toEqual(["a.txt added", text]);

    await pick([textFile("b.txt")]);
    expect(screen.queryByTestId("error")).toBeNull();
    expect(names()).toEqual(["a.txt", "b.txt"]);
  });
});

describe("removing and focus (file-upload.md 6, 11)", () => {
  it("moves the focus to the next Remove, the previous one, then the input", async () => {
    const user = setupUser();
    render(<Files multiple />);
    await pick([textFile("a"), textFile("b"), textFile("c")]);
    act(() => button("Remove b").focus());
    await user.keyboard("{Enter}");
    expect(names()).toEqual(["a", "c"]);
    expect(button("Remove c")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(button("Remove a")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(names()).toEqual([]);
    expect(fileInput()).toHaveFocus();
  });

  it("leaves the focus alone when it is elsewhere", async () => {
    render(
      <>
        <button type="button">Other</button>
        <Files multiple />
      </>,
    );
    await pick([textFile("a"), textFile("b")]);
    act(() => button("Other").focus());
    await act(async () => button("Remove a").click());
    expect(button("Other")).toHaveFocus();
  });

  it("removeAction: hides the file at once, and a rejection shows it again in its place", async () => {
    const probe = errorProbe();
    const removal = deferred();
    const removeAction = vi.fn(() => removal.promise);
    const states = vi.fn(() => null);
    const user = setupUser();
    render(
      <ErrorWatch probe={probe}>
        <Files
          multiple
          name="docs"
          uploadAction={async (file) => `id-${file.name}`}
          removeAction={removeAction}
          announce={states}
        />
      </ErrorWatch>,
    );
    await pick([textFile("a"), textFile("b")]);
    await user.click(button("Remove a"));
    expect(names()).toEqual(["b"]);
    expect(hiddenValues()).toEqual(["id-b"]);
    expect(screen.getByTestId("list")).toHaveAttribute("data-pending");
    expect(removeAction).toHaveBeenCalledWith(
      expect.objectContaining({ value: "id-a", status: "uploaded" }),
      expect.anything(),
    );
    const error = new Error("offline");
    await act(async () => removal.reject(error));
    expect(names()).toEqual(["a", "b"]);
    expect(hiddenValues()).toEqual(["id-a", "id-b"]);
    expect(screen.getByTestId("list")).not.toHaveAttribute("data-pending");
    expectReported(probe, error);
  });

  it("removeAction: reject() shows it again unreported; a success drops it; one at a time", async () => {
    const probe = errorProbe();
    const calls: [string, Deferred<boolean>][] = [];
    render(
      <ErrorWatch probe={probe}>
        <Files
          multiple
          uploadAction={async () => {}}
          removeAction={async (item, details) => {
            const answer = deferred<boolean>();
            calls.push([item.file.name, answer]);
            if (!(await answer.promise)) details.reject();
          }}
        />
      </ErrorWatch>,
    );
    await pick([textFile("a"), textFile("b"), textFile("c")]);
    await act(async () => button("Remove a").click());
    await act(async () => button("Remove b").click());
    expect(names()).toEqual(["c"]);
    expect(calls.map(([name]) => name)).toEqual(["a"]);
    await act(async () => calls[0]![1].resolve(false));
    expect(calls.map(([name]) => name)).toEqual(["a", "b"]);
    await act(async () => calls[1]![1].resolve(true));
    await flushTasks();
    expect(names()).toEqual(["a", "c"]);
    expectReported(probe);
  });

  it("does not call removeAction for a file that is not uploaded, nor for a replaced one", async () => {
    const removeAction = vi.fn();
    const { uploadAction, settle } = controlledUploads();
    render(<Files uploadAction={uploadAction} removeAction={removeAction} />);
    await pick([textFile("a")]);
    await act(async () => button("Remove a").click());
    await pick([textFile("b")]);
    await settle("b");
    await pick([textFile("c")]);
    expect(names()).toEqual(["c"]);
    expect(removeAction).not.toHaveBeenCalled();
  });
});

describe("uploads (file-upload.md 6)", () => {
  it("runs three at once in the order of the list, and the others wait", async () => {
    const uploads = controlledUploads();
    render(<Files multiple name="docs" uploadAction={uploads.uploadAction} />);
    await pick(["a", "b", "c", "d", "e"].map((name) => textFile(name)));
    expect(uploads.started()).toEqual(["a", "b", "c"]);
    expect(["a", "b", "c", "d", "e"].map(status)).toEqual([
      "uploading",
      "uploading",
      "uploading",
      "waiting",
      "waiting",
    ]);
    expect(screen.getByTestId("d")).toHaveAttribute("data-pending");
    expect(screen.getByTestId("trigger")).toHaveAttribute("data-pending");

    await uploads.settle("c", "id-c");
    expect(uploads.started()).toEqual(["a", "b", "c", "d"]);
    expect(status("c")).toBe("uploaded");
    await uploads.settle("a", "id-a");
    // In the order of the list, not of the ends.
    expect(hiddenValues()).toEqual(["id-a", "id-c"]);
    for (const name of ["b", "d", "e"]) await uploads.settle(name, `id-${name}`);
    expect(hiddenValues()).toEqual(["id-a", "id-b", "id-c", "id-d", "id-e"]);
    expect(screen.getByTestId("trigger")).not.toHaveAttribute("data-pending");
    expect(fileInput()).not.toHaveAttribute("name");
  });

  it("is no transition: it is called in the event and holds none of the app's", async () => {
    const { uploadAction, settle } = controlledUploads();
    function App() {
      const [tab, setTab] = useState("one");
      return (
        <>
          <Files uploadAction={uploadAction} />
          <button type="button" onClick={() => setTab("two")}>
            {tab}
          </button>
        </>
      );
    }
    render(<App />);
    await pick([textFile("a")]);
    const { startTransition } = await import("react");
    const { isActionPending } = await import("../internal/action/pending-actions.js");
    expect(isActionPending()).toBe(false);
    await act(async () => startTransition(() => button("one").click()));
    expect(button("two")).toBeVisible();
    expect(status("a")).toBe("uploading");
    await settle("a");
  });

  it("a synchronous action is done at once; a value that is no string is not submitted", async () => {
    render(<Files name="docs" multiple uploadAction={(file) => (file.name === "a" ? "id" : 7)} />);
    await pick([textFile("a"), textFile("b"), textFile("c"), textFile("d")]);
    expect(["a", "b", "c", "d"].map(status)).toEqual(Array(4).fill("uploaded"));
    expect(hiddenValues()).toEqual(["id"]);
  });

  it("shows the progress once per frame, from 0 to 1, and null before and after", async () => {
    const { uploadAction, call, settle } = controlledUploads();
    const seen: (number | null)[] = [];
    render(
      <FileUpload.Root uploadAction={uploadAction}>
        {({ items }) => {
          if (items[0] !== undefined) seen.push(items[0].progress);
          return <FileUpload.Trigger>Choose</FileUpload.Trigger>;
        }}
      </FileUpload.Root>,
    );
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => frames.push(run));
    const frame = () => act(async () => frames.splice(0).forEach((run) => run(0)));
    await pick([textFile("a", 10)]);
    expect(seen.at(-1)).toBeNull();
    const { reportProgress } = call("a").details;
    const renders = seen.length;
    for (const loaded of [1, 2, 5]) reportProgress(loaded);
    await frame();
    expect(seen.slice(renders)).toEqual([0.5]);
    reportProgress(30, 20);
    await frame();
    expect(seen.at(-1)).toBe(1);
    await settle("a");
    expect(seen.at(-1)).toBeNull();
    const after = seen.length;
    reportProgress(1);
    await frame();
    expect(seen).toHaveLength(after);
  });

  it("a rejection keeps the file, is reported, and Retry sends it again with today's action", async () => {
    const probe = errorProbe();
    const first = controlledUploads();
    const second = controlledUploads();
    const user = setupUser();
    const ui = (uploadAction: typeof first.uploadAction) => (
      <ErrorWatch probe={probe}>
        <Files name="docs" uploadAction={uploadAction} />
      </ErrorWatch>
    );
    const { rerender } = render(ui(first.uploadAction));
    const file = textFile("a");
    await pick([file]);
    const error = new Error("offline");
    await first.fail("a", error);
    expect(status("a")).toBe("failed");
    expect(hiddenValues()).toEqual([]);
    expectReported(probe, error);

    rerender(ui(second.uploadAction));
    act(() => button("Retry a").focus());
    await user.keyboard("{Enter}");
    expect(second.uploadAction).toHaveBeenCalledWith(file, expect.anything());
    expect(status("a")).toBe("uploading");
    expect(screen.queryByRole("button", { name: "Retry a" })).toBeNull();
    expect(button("Remove a")).toHaveFocus();
    await second.settle("a", "id");
    expect(hiddenValues()).toEqual(["id"]);
  });

  it("keepDraft(message) fails with the message, unreported; reject() removes the file", async () => {
    const probe = errorProbe();
    render(
      <ErrorWatch probe={probe}>
        <Files
          multiple
          uploadAction={async (file, details) => {
            if (file.name === "a") details.keepDraft("Contains a virus");
            else details.reject();
          }}
        />
      </ErrorWatch>,
    );
    await pick([textFile("a"), textFile("b")]);
    expect(names()).toEqual(["a"]);
    expect(screen.getByTestId("a")).toHaveTextContent("Contains a virus");
    expectReported(probe);
  });

  it("an action that throws in the call fails like one that rejects", async () => {
    const probe = errorProbe();
    const error = new Error("sync");
    render(
      <ErrorWatch probe={probe}>
        <Files
          uploadAction={() => {
            throw error;
          }}
        />
      </ErrorWatch>,
    );
    await pick([textFile("a")]);
    expect(status("a")).toBe("failed");
    expectReported(probe, error);
  });

  it("removing cancels: the signal aborts, the next file starts, and the late result is dropped", async () => {
    const probe = errorProbe();
    const uploads = controlledUploads();
    render(
      <ErrorWatch probe={probe}>
        <Files multiple name="docs" uploadAction={uploads.uploadAction} />
      </ErrorWatch>,
    );
    await pick(["a", "b", "c", "d"].map((name) => textFile(name)));
    await act(async () => button("Remove a").click());
    await act(async () => button("Remove b").click());
    expect(names()).toEqual(["c", "d"]);
    expect(uploads.call("a").details.signal.aborted).toBe(true);
    expect(uploads.call("c").details.signal.aborted).toBe(false);
    expect(uploads.started()).toEqual(["a", "b", "c", "d"]);
    await uploads.fail("a", new DOMException("Aborted", "AbortError"));
    await uploads.fail("b", new Error("the client's own way to say cancelled"));
    expect(names()).toEqual(["c", "d"]);
    expectReported(probe);
  });

  it("the details: reason, event, and virtual controls", async () => {
    const { uploadAction, call } = controlledUploads();
    render(<Files uploadAction={uploadAction} />);
    await pick([textFile("a")]);
    const { details } = call("a");
    expect({ ...details }).toEqual({ reason: "activate" });
    expect(details.event?.type).toBe("change");
    for (const key of ["signal", "reportProgress", "reject", "keepDraft"]) {
      expect(key in details).toBe(true);
    }
  });
});

describe("unmount and Activity (file-upload.md 8)", () => {
  it("an unmount aborts; StrictMode's extra cleanup does not", async () => {
    const { uploadAction, call } = controlledUploads();
    const { unmount } = render(
      <StrictMode>
        <Files uploadAction={uploadAction} />
      </StrictMode>,
    );
    await pick([textFile("a")]);
    expect(call("a").details.signal.aborted).toBe(false);
    unmount();
    await flushMicrotasks();
    expect(call("a").details.signal.aborted).toBe(true);
  });

  it("a hidden Root goes on, says nothing, and has the results when it is shown", async () => {
    const spoken = recordSpeech();
    const { uploadAction, call, settle, started } = controlledUploads();
    const ui = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Files multiple name="docs" uploadAction={uploadAction} />
      </Activity>
    );
    const { rerender } = render(ui("visible"));
    await pick(["a", "b", "c", "d"].map((name) => textFile(name)));
    spoken.length = 0;
    await act(async () => rerender(ui("hidden")));
    expect(call("a").details.signal.aborted).toBe(false);
    for (const name of ["a", "b", "c"]) await settle(name, `id-${name}`);
    expect(started()).toEqual(["a", "b", "c", "d"]);
    await settle("d", "id-d");
    await act(async () => rerender(ui("visible")));
    expect(hiddenValues()).toEqual(["id-a", "id-b", "id-c", "id-d"]);
    expect(names()).toEqual(["a", "b", "c", "d"]);
  });
});

describe("the unmount of a hidden Root (file-upload.md 8)", () => {
  it("cancels the uploads, starts no other, and takes the URLs back", async () => {
    const urls = stubObjectUrls();
    const errors = silenceErrors();
    const { uploadAction, call, started } = controlledUploads();
    function Hidden({ mode }: { mode: "visible" | "hidden" }) {
      const [aborted, setAborted] = useState(0);
      return (
        <>
          <output>{aborted}</output>
          <Activity mode={mode}>
            {mode === "visible" || !gone ? (
              <Files
                multiple
                uploadAction={(file, details) => {
                  details.signal.addEventListener("abort", () => setAborted((n) => n + 1));
                  return uploadAction(file, details);
                }}
              />
            ) : null}
          </Activity>
        </>
      );
    }
    let gone = false;
    const { rerender } = render(<Hidden mode="visible" />);
    await pick(["a", "b", "c", "d"].map((name) => textFile(name, 3, "image/png")));
    await act(async () => rerender(<Hidden mode="hidden" />));
    expect(urls.revoked).toEqual([]);
    gone = true;
    await act(async () => rerender(<Hidden mode="hidden" />));
    await flushTasks();
    expect(["a", "b", "c"].map((name) => call(name).details.signal.aborted)).toEqual([
      true,
      true,
      true,
    ]);
    expect(started()).toEqual(["a", "b", "c"]);
    expect(urls.revoked).toHaveLength(4);
    expect(screen.getByRole("status")).toHaveTextContent("3");
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("announcements (file-upload.md 11)", () => {
  it("speaks one string for each event, on the input", async () => {
    const spoken = recordSpeech();
    const { uploadAction, settle, fail } = controlledUploads();
    render(
      <ErrorWatch probe={errorProbe()}>
        <Files multiple uploadAction={uploadAction} />
      </ErrorWatch>,
    );
    await pick([textFile("a"), textFile("b"), textFile("c")]);
    await settle("a");
    await fail("b", new Error("no"));
    expect(spoken).toEqual(["3 files added"]);
    await settle("c");
    await act(async () => button("Remove c").click());
    expect(spoken).toEqual(["3 files added", "2 files uploaded, 1 not uploaded", "c removed"]);
  });

  it("announce gets the event and the state after it; null says nothing", async () => {
    const spoken = recordSpeech();
    const announce = vi.fn((event: FileUploadAnnouncement, state: FileUploadRootState) =>
      event.type === "added" ? `${state.items.length} in the list` : null,
    );
    render(<Files multiple announce={announce} uploadAction={() => "id"} />);
    await pick([textFile("a")]);
    await pick([textFile("b")]);
    expect(spoken).toEqual(["1 in the list", "2 in the list"]);
    expect(announce.mock.calls.map(([event]) => event.type)).toEqual([
      "added",
      "uploaded",
      "added",
      "uploaded",
    ]);
  });
});

describe("previews (file-upload.md 9)", () => {
  it("shows images only, and takes the URL back when the file leaves", async () => {
    const urls = stubObjectUrls();
    const { unmount } = render(<Files multiple />);
    await pick([
      textFile("a.png", 1, "image/png"),
      textFile("b.txt"),
      textFile("c.png", 1, "image/png"),
    ]);
    const pictures = () => [...document.images].map((image) => image.getAttribute("src"));
    expect(pictures()).toEqual(["blob:1", "blob:2"]);
    expect(document.images[0]).toHaveAttribute("alt", "");
    await act(async () => button("Remove a.png").click());
    expect(urls.revoked).toEqual(["blob:1"]);
    // One that the browser cannot draw.
    act(() => void document.images[0]!.dispatchEvent(new Event("error")));
    expect(pictures()).toEqual([]);
    unmount();
    await flushMicrotasks();
    expect(urls.revoked).toEqual(["blob:1", "blob:2"]);
  });
});

describe("server rendering (file-upload.md 10)", () => {
  it("renders the input with the name, and an empty list", () => {
    const html = renderToString(<Files name="docs" multiple zone uploadAction={() => "id"} />);
    const root = document.createElement("div");
    root.innerHTML = html;
    expect(root.querySelector("input[type=file]")).toHaveAttribute("name", "docs");
    expect(root.querySelector("ul")).toBeEmptyDOMElement();
    expect(root.querySelector("ul")).toHaveAttribute("data-empty");
  });

  it("adopts the files chosen before hydration, uploads them, and takes the name off the input", async () => {
    const uploads = controlledUploads();
    const errors = silenceErrors();
    await hydrateFromServer(
      <StrictMode>
        <Files name="docs" multiple maxSize={5} uploadAction={uploads.uploadAction} />
      </StrictMode>,
      { mutate: () => setFiles(fileInput(), [textFile("a"), textFile("big", 9)]) },
    );
    expect(errors).not.toHaveBeenCalled();
    expect(names()).toEqual(["a"]);
    expect(uploads.started()).toEqual(["a"]);
    expect({ ...uploads.call("a").details }).toEqual({ reason: "platform" });
    expect(uploads.call("a").details.event).toBeUndefined();
    expect(fileInput()).not.toHaveAttribute("name");
    await uploads.settle("a", "id-a");
    expect(hiddenValues()).toEqual(["id-a"]);
  });
});

it("types: the controls are on uploadAction's details only", () => {
  const upload: NonNullable<FileUploadRootProps["uploadAction"]> = (_file, details) => {
    const { signal, reportProgress }: FileUploadUploadControls = details;
    reportProgress(1, signal.aborted ? 1 : 2);
    details.keepDraft("No");
  };
  const remove: NonNullable<FileUploadRootProps["removeAction"]> = (item, details) => {
    // @ts-expect-error -- a removal has no text to keep
    void details.keepDraft;
    return item.value;
  };
  expect([upload, remove]).toHaveLength(2);
});
