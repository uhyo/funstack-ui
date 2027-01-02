import { useState } from "react";
import { Dialog } from "@funstack/ui/dialog";
import { Field } from "@funstack/ui/field";
import { FileUpload } from "@funstack/ui/file-upload";
import type { FileUploadUploadControls } from "@funstack/ui/file-upload";
import { Form } from "@funstack/ui/form";
import { Demo } from "./shared/Demo.js";
import { DemoActionErrors } from "./shared/DemoActionErrors.js";
import { fakeSave, sleep } from "./shared/fake-backend.js";
import "./file-upload-demo.css";

async function upload(
  file: File,
  { signal, reportProgress }: FileUploadUploadControls,
  { seconds, fail }: { readonly seconds: number; readonly fail: boolean },
): Promise<string> {
  console.log(`[upload] ${file.name} starts`);
  signal.addEventListener("abort", () => console.log(`[upload] ${file.name} cancelled`));
  for (let step = 1; step <= 20; step++) {
    await sleep(seconds * 50);
    signal.throwIfAborted();
    reportProgress(step, 20);
  }
  if (fail) throw new Error(`[upload] the server rejected ${file.name}`);
  return `id-of-${file.name}`;
}

function Files() {
  return (
    <>
      <FileUpload.DropZone className="fu-zone">
        <FileUpload.Trigger className="fu-trigger">Choose files</FileUpload.Trigger> or drop files
        or a folder here, or focus the button and paste
      </FileUpload.DropZone>
      <FileUpload.List aria-label="Files" className="fu-list">
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item key={item.id} item={item} className="fu-item">
              <FileUpload.Image className="fu-image" />
              <span>{item.path || item.file.name}</span>
              <small>
                {item.status} {item.progress !== null && `${Math.round(item.progress * 100)}%`}
              </small>
              <FileUpload.Retry>Try again</FileUpload.Retry>
              <FileUpload.Remove aria-label={`Remove ${item.file.name}`}>×</FileUpload.Remove>
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
    </>
  );
}

const printed = (formData: FormData) =>
  formData
    .getAll("files")
    .map((entry) => (typeof entry === "string" ? entry : `File ${entry.name}`));

/** Slow or failing uploads in a dialog's form, which waits for them, also when the dialog closes. */
function UploadedAtOnce() {
  const [seconds, setSeconds] = useState(4);
  const [fail, setFail] = useState(false);
  return (
    <section>
      <h3>Uploaded at once, in a dialog that waits (see the console)</h3>
      <DemoActionErrors>
        <Dialog.Root>
          <Dialog.Trigger>New ticket</Dialog.Trigger>
          <Dialog.Popup>
            <Dialog.Title>New ticket</Dialog.Title>
            <Dialog.Form action={(formData) => fakeSave("ticket", printed(formData))}>
              <Field.Root name="files" required>
                <Field.Label>Files</Field.Label>
                <FileUpload.Root
                  multiple
                  maxSize={5_000_000}
                  uploadAction={(file, details) => upload(file, details, { seconds, fail })}
                  removeAction={(item) => fakeSave("delete", item.value)}
                >
                  <Files />
                </FileUpload.Root>
                <Field.Error />
              </Field.Root>
              <p>
                <label>
                  <input
                    type="checkbox"
                    checked={fail}
                    onChange={(e) => setFail(e.target.checked)}
                  />{" "}
                  Fail uploads
                </label>{" "}
                <label>
                  Seconds per file{" "}
                  <input
                    type="number"
                    min={0}
                    value={seconds}
                    onChange={(e) => setSeconds(e.target.valueAsNumber || 0)}
                  />
                </label>
              </p>
              <Form.Submit>{({ pending }) => (pending ? "Creating…" : "Create")}</Form.Submit>
            </Dialog.Form>
          </Dialog.Popup>
        </Dialog.Root>
      </DemoActionErrors>
    </section>
  );
}

/** No `uploadAction`: the form sends the files. */
function SentWithTheForm() {
  return (
    <section>
      <h3>Sent with the form (pictures only, at most 3)</h3>
      <Form.Root action={(formData) => fakeSave("gallery", printed(formData))}>
        <Field.Root name="files" required>
          <Field.Label>Pictures</Field.Label>
          <FileUpload.Root multiple accept="image/*" maxFiles={3}>
            <Files />
          </FileUpload.Root>
          <Field.Error />
        </Field.Root>
        <Form.Submit>Send</Form.Submit> <button type="reset">Reset</button>
      </Form.Root>
    </section>
  );
}

export function FileUploadDemo() {
  return (
    <Demo title="FileUpload">
      <UploadedAtOnce />
      <SentWithTheForm />
    </Demo>
  );
}
