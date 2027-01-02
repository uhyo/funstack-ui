// What jsdom cannot show (design/components/file-upload.md): the files in the native input, the form
// data, `required` and a reset, real drags, `DataTransfer` and `ClipboardEvent`, previews.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { cdp, server, userEvent } from "vitest/browser";
import { centre, toPagePoint } from "../__tests__/browser-commands.js";
import { flushFor, quietPeriod, settle } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { fileInput, pick, setFiles, textFile } from "../__tests__/file-upload-helpers.js";
import { deferred, hydrateFromServer, silenceErrors } from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { FileUpload } from "./index.js";
import type { FileUploadRootProps } from "./index.js";

const isChromium = server.browser === "chromium";

function Files({
  children,
  ...props
}: Omit<FileUploadRootProps, "children"> & { children?: ReactNode }) {
  return (
    <FileUpload.Root {...props}>
      <FileUpload.DropZone data-testid="zone" style={{ padding: 20, width: 200 }}>
        <FileUpload.Trigger data-testid="trigger">Choose</FileUpload.Trigger>
        <input aria-label="Note" />
      </FileUpload.DropZone>
      <FileUpload.List data-testid="list">
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item
              key={item.id}
              item={item}
              data-testid="item"
              data-path={item.path}
              data-name={item.file.name}
            >
              <FileUpload.Image data-testid="image" />
              <FileUpload.Remove>{`Remove ${item.file.name}`}</FileUpload.Remove>
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
      {children}
    </FileUpload.Root>
  );
}

const names = () => screen.queryAllByTestId("item").map((item) => item.dataset["name"]);
const paths = () => screen.queryAllByTestId("item").map((item) => item.dataset["path"]);
const form = () => document.querySelector("form")!;
const entries = () =>
  [...new FormData(form())].map(([name, value]) => [
    name,
    typeof value === "string" ? value : value.name,
  ]);
const removeFile = (name: string) =>
  user.click(screen.getByRole("button", { name: `Remove ${name}` }));

describe("the native input holds the files of the list (file-upload.md 3, 7)", () => {
  it("has the files of every pick, without the removed ones, and the form gets them", async () => {
    render(
      <form>
        <Files name="docs" multiple required />
      </form>,
    );
    expect(fileInput().validity.valueMissing).toBe(true);
    await pick([textFile("a"), textFile("b")]);
    await pick([textFile("c")]);
    expect([...fileInput().files!].map((file) => file.name)).toEqual(["a", "b", "c"]);
    expect(fileInput().validity.valid).toBe(true);
    await removeFile("b");
    expect(entries()).toEqual([
      ["docs", "a"],
      ["docs", "c"],
    ]);
    const sent = new FormData(form()).get("docs") as File;
    expect([sent.type, sent.lastModified, await sent.text()]).toEqual(["text/plain", 1, "xxx"]);

    await removeFile("a");
    await removeFile("c");
    expect(fileInput().validity.valueMissing).toBe(true);
    expect(fileInput()).toHaveFocus();
  });

  it("the runner's upload, as the browser makes it", async () => {
    render(
      <form>
        <Files name="docs" multiple />
      </form>,
    );
    for (const name of ["a.txt", "b.txt"]) {
      await act(() => userEvent.upload(fileInput(), textFile(name)));
    }
    expect(names()).toEqual(["a.txt", "b.txt"]);
    expect(entries()).toEqual([
      ["docs", "a.txt"],
      ["docs", "b.txt"],
    ]);
  });

  it("a refused pick leaves the files that were there", async () => {
    render(
      <form>
        <Files name="docs" multiple maxSize={5} />
      </form>,
    );
    await pick([textFile("a")]);
    await pick([textFile("big", 9)]);
    expect(names()).toEqual(["a"]);
    expect(entries()).toEqual([["docs", "a"]]);
  });

  it("a reset empties the list and cancels the uploads; a cancelled reset does not", async () => {
    const signals: AbortSignal[] = [];
    const removeAction = vi.fn();
    render(
      <form>
        <Files
          name="docs"
          multiple
          removeAction={removeAction}
          uploadAction={(_file, { signal }) => {
            signals.push(signal);
            return new Promise(() => {});
          }}
        />
        <button type="reset">Reset</button>
      </form>,
    );
    await pick([textFile("a"), textFile("b")]);
    const veto = (event: Event) => event.preventDefault();
    form().addEventListener("reset", veto);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(names()).toEqual(["a", "b"]);
    form().removeEventListener("reset", veto);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await settle(() => expect(names()).toEqual([]));
    expect(signals.map((signal) => signal.aborted)).toEqual([true, true]);
    expect(fileInput().files).toHaveLength(0);
    expect(removeAction).not.toHaveBeenCalled();
  });

  it("adopts the files chosen before hydration, which a post until then carries", async () => {
    const errors = silenceErrors();
    const gate = deferred<string>();
    let posted: unknown;
    await hydrateFromServer(
      <form>
        <Files name="docs" multiple uploadAction={() => gate.promise} />
      </form>,
      {
        mutate: () => {
          setFiles(fileInput(), [textFile("a")]);
          posted = entries();
        },
      },
    );
    expect(posted).toEqual([["docs", "a"]]);
    await settle(() => expect(names()).toEqual(["a"]));
    expect(entries()).toEqual([]);
    expect(fileInput().files).toHaveLength(1);
    await act(async () => gate.resolve("id-a"));
    expect(entries()).toEqual([["docs", "id-a"]]);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("blocking a submission (file-upload.md 7)", () => {
  it("outside a Field, in a plain form: an upload that runs or failed is the input's message", async () => {
    const gate = deferred<string>();
    render(
      <form>
        <Files
          name="docs"
          uploadAction={async (_file, details) => {
            await gate.promise;
            details.keepDraft();
          }}
        />
      </form>,
    );
    expect(fileInput().validationMessage).toBe("");
    await pick([textFile("a")]);
    expect(fileInput().validationMessage).toBe("Wait until the files are uploaded.");
    await act(async () => gate.resolve(""));
    expect(fileInput().validationMessage).toMatch(/^Remove the files/);
    await removeFile("a");
    expect(fileInput().validationMessage).toBe("");
  });

  it("a waiting submission whose required file the user removed is refused", async () => {
    const action = vi.fn();
    render(
      <Form.Root action={action}>
        <Field.Root name="docs" required>
          <Files uploadAction={() => new Promise(() => {})} />
          <Field.Error data-testid="error" />
        </Field.Root>
        <Form.Submit>Create</Form.Submit>
      </Form.Root>,
    );
    await pick([textFile("a")]);
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(form()).toHaveAttribute("data-pending");
    await removeFile("a");
    await settle(() => expect(screen.getByTestId("error")).not.toBeEmptyDOMElement());
    expect(screen.getByTestId("error")).toHaveTextContent(fileInput().validationMessage);
    expect(fileInput().validity.valueMissing).toBe(true);
    expect(form()).not.toHaveAttribute("data-pending");
    expect(fileInput()).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
  });
});

describe("drop and paste with the browser's own objects (file-upload.md 3)", () => {
  const transferOf = (...files: File[]): DataTransfer => {
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    return transfer;
  };
  const drag = async (target: Element, type: string, dataTransfer: DataTransfer) => {
    const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer });
    await act(async () => void target.dispatchEvent(event));
    return event;
  };

  it("a drop adds files", async () => {
    render(<Files multiple />);
    const zone = screen.getByTestId("zone");
    const transfer = transferOf(textFile("a"), textFile("b"));
    expect((await drag(zone, "dragover", transfer)).defaultPrevented).toBe(true);
    expect(zone).toHaveAttribute("data-droptarget");
    await drag(zone, "drop", transfer);
    expect(zone).not.toHaveAttribute("data-dragging");
    expect(names()).toEqual(["a", "b"]);
  });

  it("a paste in a text field of the zone adds a picture, and leaves text alone", async () => {
    render(<Files multiple />);
    const note = screen.getByRole("textbox", { name: "Note" });
    const paste = async (clipboardData: DataTransfer) => {
      const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
      // Firefox takes no `clipboardData` from a script.
      Object.defineProperty(event, "clipboardData", { value: clipboardData });
      await act(async () => void note.dispatchEvent(event));
      return event.defaultPrevented;
    };
    const cells = transferOf(textFile("image.png", 3, "image/png"));
    cells.setData("text/plain", "1\t2");
    expect(await paste(cells)).toBe(false);
    expect(await paste(transferOf(textFile("image.png", 3, "image/png")))).toBe(true);
    expect(names()).toEqual(["image.png"]);
  });
});

describe.runIf(isChromium)("real files (CDP)", () => {
  /** A real drag of files of this package over `target`, and its drop. */
  const drop = async (target: Element, ...files: string[]) => {
    const { x, y } = centre(target);
    const data = {
      items: [],
      files: files.map((file) => `${server.config.root}/${file}`),
      dragOperationsMask: 1,
    };
    for (const type of ["dragEnter", "dragOver", "drop"] as const) {
      await act(() =>
        cdp().send("Input.dispatchDragEvent", { type, ...toPagePoint(x, y), data, modifiers: 0 }),
      );
    }
  };

  it("a drop of a file and a folder, which is read with its paths", async () => {
    render(<Files multiple />);
    await drop(screen.getByTestId("zone"), "package.json", "src/checkbox");
    await settle(() => expect(paths()).toContain("checkbox/index.ts"));
    expect(paths()[0]).toBe("");
    expect(names()[0]).toBe("package.json");
  });

  it("a drop that misses opens nothing", async () => {
    const leaves = vi.fn();
    window.addEventListener("pagehide", leaves);
    render(
      <>
        <Files multiple />
        <p data-testid="outside" style={{ height: 80 }}>
          Text
        </p>
      </>,
    );
    await drop(screen.getByTestId("outside"), "package.json");
    await quietPeriod(200, "the browser opens the file in place of the page");
    window.removeEventListener("pagehide", leaves);
    expect(leaves).not.toHaveBeenCalled();
    expect(names()).toEqual([]);
  });

  it("the same file picked again is added again", async () => {
    render(<Files multiple />);
    const events: string[] = [];
    for (const type of ["change", "cancel"]) {
      fileInput().addEventListener(type, () => events.push(type));
    }
    // Not the runner's `upload`, which fires the events itself.
    const choose = () =>
      act(async () => {
        const { result } = (await cdp().send("Runtime.evaluate", {
          expression: `(function find(view) {
            const own = view.document.querySelector("input[type=file]");
            return own ?? Array.from(view.frames, find).find(Boolean);
          })(window)`,
        })) as { result: { objectId?: string } };
        await cdp().send("DOM.setFileInputFiles", {
          files: [`${server.config.root}/package.json`],
          objectId: result.objectId!,
        });
      });
    await choose();
    await settle(() => expect(names()).toHaveLength(1));
    await choose();
    await settle(() => expect(names()).toHaveLength(2));
    expect(events).toEqual(["change", "change"]);
  });
});

describe("the Trigger (file-upload.md 4)", () => {
  /** Notes the clicks on the input, and keeps the picker closed. */
  const clicks = (): string[] => {
    const seen: string[] = [];
    fileInput().addEventListener("click", (event) => {
      seen.push(event.defaultPrevented ? "cancelled" : "opens");
      event.preventDefault();
    });
    return seen;
  };

  it("opens the picker by a click, Enter and Space, and Enter does not submit", async () => {
    const onSubmit = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <Files />
        <button>Send</button>
      </form>,
    );
    const seen = clicks();
    await user.click(screen.getByTestId("trigger"));
    act(() => fileInput().focus());
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(seen).toEqual(["opens", "opens", "opens"]);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("readOnly: the click is cancelled before anything opens", async () => {
    render(<Files readOnly />);
    const opened = vi.fn();
    document.addEventListener("click", (event) => opened(event.defaultPrevented), { once: true });
    await user.click(screen.getByTestId("trigger"));
    act(() => fileInput().focus());
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    fileInput().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("the picker's `cancel` does not close the dialog around it", async () => {
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Ticket">
          <Files />
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await flushFor();
    await act(async () => {
      fileInput().dispatchEvent(new Event("cancel", { bubbles: true }));
    });
    await flushFor();
    expect(screen.getByRole("dialog")).toBeVisible();
  });
});

describe("previews (file-upload.md 9)", () => {
  const picture = async (): Promise<File> => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 2, height: 1 });
    canvas.getContext("2d")!.fillRect(0, 0, 2, 1);
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!)));
    return new File([blob], "a.png", { type: "image/png" });
  };

  it("draws the picture, and nothing for what is none", async () => {
    render(<Files multiple />);
    await pick([await picture(), textFile("broken.png", 3, "image/png"), textFile("c.txt")]);
    await settle(() => {
      const images = screen.getAllByTestId<HTMLImageElement>("image");
      expect(images.map((image) => image.naturalWidth)).toEqual([2]);
    });
    const url = screen.getByTestId<HTMLImageElement>("image").src;
    await removeFile("a.png");
    await expect(fetch(url)).rejects.toThrow();
  });
});
