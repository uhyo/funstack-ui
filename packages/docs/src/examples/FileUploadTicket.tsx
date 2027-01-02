"use client";
import { useState } from "react";
import { Field } from "@funstack/ui/field";
import { FileUpload } from "@funstack/ui/file-upload";
import { Form } from "@funstack/ui/form";
import { fakeUploadFile, sleep } from "./fake-api.js";

// Press Create while the files are still uploading: the form is pending, and its action is called
// with the ids when the uploads have ended. A file that the limits refuse is the field's error.
export function FileUploadTicket() {
  const [created, setCreated] = useState<string | null>(null);
  return (
    <Form.Root
      className="demo-form"
      action={async (formData) => {
        await sleep(800);
        setCreated(`${String(formData.get("title"))}: ${formData.getAll("pictures").join(", ")}`);
      }}
    >
      <Field.Root name="title" required className="demo-fieldset">
        <Field.Label className="demo-label">Title</Field.Label>
        <Field.Control autoComplete="off" className="demo-input" />
        <Field.Error className="demo-field-error" />
      </Field.Root>
      <Field.Root name="pictures" required className="demo-fieldset">
        <Field.Label className="demo-label">Pictures</Field.Label>
        <FileUpload.Root
          multiple
          accept="image/*,.heic"
          maxSize={5_000_000}
          maxFiles={3}
          uploadAction={fakeUploadFile}
        >
          <FileUpload.DropZone className="demo-drop">
            <FileUpload.Trigger className="demo-button demo-file-trigger">
              Choose pictures
            </FileUpload.Trigger>
            <Field.Description className="demo-description">
              Up to 3 pictures of 5 MB each
            </Field.Description>
          </FileUpload.DropZone>
          <FileUpload.List aria-label="Pictures" className="demo-files">
            {({ items }) =>
              items.map((item) => (
                <FileUpload.Item key={item.id} item={item} className="demo-file">
                  <span className="demo-file-thumb">
                    <FileUpload.Image className="demo-file-image" />
                  </span>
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
        </FileUpload.Root>
        <Field.Error className="demo-field-error" />
      </Field.Root>
      <Form.Submit className="demo-button demo-primary">
        {({ pending }) => (
          <>
            {pending && <span className="demo-spinner" aria-hidden />}
            Create
          </>
        )}
      </Form.Submit>
      {created !== null && <output>Created {created}</output>}
    </Form.Root>
  );
}
