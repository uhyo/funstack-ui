"use client";
import { startTransition, useState } from "react";
import type { CSSProperties } from "react";
import { TagGroup } from "@funstack/ui/tag-group";
import { fakeSave } from "./fake-api.js";

interface Label {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  /** Required labels have no Remove. */
  readonly locked?: boolean;
}

const LABELS: readonly Label[] = [
  { id: "bug", name: "bug", color: "#dc2626" },
  { id: "docs", name: "docs", color: "#2563eb" },
  { id: "p1", name: "priority: high", color: "#d97706", locked: true },
  { id: "ui", name: "ui", color: "#7c3aed" },
  { id: "good-first", name: "good first issue", color: "#059669" },
];

// The app holds the labels. A press on × hides the label at once, announces "bug removed" and
// moves focus to the next ×; the save runs in the Root's transition. On success the app drops
// the label inside the action, so it never shows again; on failure the action calls
// `details.reject()` and the label comes back in its place.
export function TagGroupLabels() {
  const [labels, setLabels] = useState(LABELS);
  const [fail, setFail] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <div className="demo-stack">
      <TagGroup.Root
        removeAction={async (id, details) => {
          const label = labels.find((l) => l.id === id)!;
          try {
            await fakeSave(`removing "${label.name}"`, { fail });
          } catch (error) {
            details.reject();
            setMessage((error as Error).message);
            return;
          }
          setMessage("");
          startTransition(() => setLabels((prev) => prev.filter((l) => l.id !== id)));
        }}
      >
        <TagGroup.Label className="demo-field">Labels</TagGroup.Label>
        <TagGroup.List className="demo-tags">
          {labels.map((label) => (
            <TagGroup.Tag
              key={label.id}
              value={label.id}
              className="demo-tag"
              style={{ "--tag-color": label.color } as CSSProperties}
            >
              <span className="demo-tag-dot" aria-hidden="true" />
              {label.name}
              {!label.locked && (
                <TagGroup.Remove aria-label={`Remove ${label.name}`} className="demo-tag-remove">
                  ×
                </TagGroup.Remove>
              )}
            </TagGroup.Tag>
          ))}
        </TagGroup.List>
        <TagGroup.Empty className="demo-description">No labels.</TagGroup.Empty>
      </TagGroup.Root>
      <label>
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
        the save fail
      </label>
      <div className="demo-row">
        <button type="button" className="demo-button" onClick={() => setLabels(LABELS)}>
          Restore the labels
        </button>
      </div>
      {/* Mounted from the start, so a screen reader announces each new message. */}
      <p role="status" className="demo-readout">
        {message}
      </p>
    </div>
  );
}
