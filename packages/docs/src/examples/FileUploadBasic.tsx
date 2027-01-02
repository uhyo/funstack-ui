"use client";
import { useState } from "react";
import { FileUpload } from "@funstack/ui/file-upload";
import { Form } from "@funstack/ui/form";
import { sleep } from "./fake-api.js";

// No `uploadAction`: the files go with the form, as those of a native file input. Each pick adds to
// the list, so the user can take files from two folders.
export function FileUploadBasic() {
  const [received, setReceived] = useState<string | null>(null);
  return (
    <Form.Root
      className="demo-form"
      action={async (formData) => {
        await sleep(800);
        const files = formData.getAll("attachments") as File[];
        setReceived(files.map((file) => file.name).join(", "));
      }}
    >
      <FileUpload.Root name="attachments" multiple required>
        <FileUpload.Trigger className="demo-button demo-file-trigger">
          Attach files
        </FileUpload.Trigger>
        <FileUpload.List aria-label="Attached files" className="demo-files">
          {({ items }) =>
            items.map((item) => (
              <FileUpload.Item key={item.id} item={item} className="demo-file">
                <span className="demo-file-name">{item.file.name}</span>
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
      </FileUpload.Root>
      <Form.Submit className="demo-button demo-primary">Send</Form.Submit>
      {received !== null && <output>The action received: {received}</output>}
    </Form.Root>
  );
}
