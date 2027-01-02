"use client";
import { useState } from "react";
import { FileUpload } from "@funstack/ui/file-upload";
import { Progress } from "@funstack/ui/progress";
import { fakeUploadFile } from "./fake-api.js";

const size = new Intl.NumberFormat("en", {
  style: "unit",
  unit: "kilobyte",
  maximumFractionDigits: 0,
});

// Each file is uploaded as soon as it is chosen, three at once. Removing one cancels its upload
// through `signal`. Drop files or a folder on the area, or paste a screenshot while the focus is in it.
export function FileUploadGallery() {
  const [fail, setFail] = useState(false);
  return (
    <div className="demo-stack">
      <FileUpload.Root
        multiple
        uploadAction={(file, { signal, reportProgress }) =>
          fakeUploadFile(file, { signal, reportProgress, fail })
        }
      >
        <FileUpload.DropZone className="demo-drop">
          <FileUpload.Trigger className="demo-button demo-file-trigger">
            Choose files
          </FileUpload.Trigger>
          <span>or drop them here</span>
        </FileUpload.DropZone>
        <FileUpload.List aria-label="Files" className="demo-files">
          {({ items }) =>
            items.map((item) => (
              <FileUpload.Item key={item.id} item={item} className="demo-file">
                <span className="demo-file-thumb">
                  <FileUpload.Image className="demo-file-image" />
                </span>
                <span className="demo-file-name">{item.path || item.file.name}</span>
                <span className="demo-file-note">
                  {item.status === "waiting" && "Waiting"}
                  {item.status === "uploaded" && size.format(item.file.size / 1000)}
                  {item.status === "failed" && (item.message ?? "Not uploaded")}
                </span>
                {item.status === "uploading" && (
                  <Progress.Root
                    className="demo-file-progress"
                    value={item.progress}
                    max={1}
                    aria-label={`Uploading ${item.file.name}`}
                  >
                    <Progress.Track className="demo-progress-track">
                      <Progress.Indicator className="demo-progress-fill" />
                    </Progress.Track>
                  </Progress.Root>
                )}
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
      <label>
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
        new uploads fail
      </label>
    </div>
  );
}
