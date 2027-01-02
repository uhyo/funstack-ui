"use client";
import { useState } from "react";
import { Field } from "@funstack/ui/field";
import { FileUpload } from "@funstack/ui/file-upload";
import type { FileUploadUploadControls } from "@funstack/ui/file-upload";
import { Form } from "@funstack/ui/form";
import { TagGroup } from "@funstack/ui/tag-group";
import { fakeUploadFile, sleep } from "./fake-api.js";

interface SavedFile {
  readonly id: string;
  readonly name: string;
}

const MAX = 4;

// What the server knows: the name of each uploaded file.
const names = new Map<FormDataEntryValue, string>([
  ["file-1", "contract.pdf"],
  ["file-2", "floor-plan.png"],
]);
const upload = async (file: File, controls: FileUploadUploadControls) => {
  const id = await fakeUploadFile(file, controls);
  names.set(id, file.name);
  return id;
};

// The files that the record has are the app's own list, a TagGroup with hidden inputs of the same
// `name`. New ones are in the FileUpload. The action gets the kept ids, then the new ones.
function Attachments({ saved }: { readonly saved: readonly SavedFile[] }) {
  const [kept, setKept] = useState(saved);
  return (
    <Field.Root name="attachments" required={kept.length === 0} className="demo-fieldset">
      <Field.Label className="demo-label">Attachments</Field.Label>
      <TagGroup.Root
        removeAction={(id: string) => setKept((files) => files.filter((file) => file.id !== id))}
      >
        <TagGroup.List aria-label="Attached files" className="demo-files">
          {kept.map((file) => (
            <TagGroup.Tag key={file.id} value={file.id} label={file.name} className="demo-file">
              <span className="demo-file-name">{file.name}</span>
              <input type="hidden" name="attachments" value={file.id} />
              <TagGroup.Remove aria-label={`Remove ${file.name}`} className="demo-file-button">
                ×
              </TagGroup.Remove>
            </TagGroup.Tag>
          ))}
        </TagGroup.List>
      </TagGroup.Root>
      <FileUpload.Root multiple maxFiles={MAX - kept.length} uploadAction={upload}>
        <FileUpload.List aria-label="New files" className="demo-files">
          {({ items }) =>
            items.map((item) => (
              <FileUpload.Item key={item.id} item={item} className="demo-file">
                <span className="demo-file-name">{item.file.name}</span>
                <span className="demo-file-note">
                  {item.pending && "Uploading…"}
                  {item.status === "failed" && "Not uploaded"}
                </span>
                <FileUpload.Retry className="demo-file-button">Try again</FileUpload.Retry>
                <FileUpload.Remove
                  aria-label={`Remove ${item.file.name}`}
                  className="demo-file-button"
                >
                  ×
                </FileUpload.Remove>
              </FileUpload.Item>
            ))
          }
        </FileUpload.List>
        <FileUpload.Trigger className="demo-button demo-file-trigger">Add files</FileUpload.Trigger>
      </FileUpload.Root>
      <Field.Error className="demo-field-error" />
    </Field.Root>
  );
}

export function FileUploadEdit() {
  const [record, setRecord] = useState({
    version: 1,
    files: [
      { id: "file-1", name: "contract.pdf" },
      { id: "file-2", name: "floor-plan.png" },
    ] as readonly SavedFile[],
  });
  return (
    <Form.Root
      className="demo-form"
      action={async (formData) => {
        await sleep(800);
        const files = formData.getAll("attachments").map((id) => {
          return { id: String(id), name: names.get(id) ?? "" };
        });
        setRecord((old) => ({ version: old.version + 1, files }));
      }}
    >
      {/* The new `key` after a save: the list starts from the record again. */}
      <Attachments key={record.version} saved={record.files} />
      <Form.Submit className="demo-button demo-primary">Save</Form.Submit>
    </Form.Root>
  );
}
