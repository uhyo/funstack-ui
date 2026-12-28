import { ViewTransition, startTransition, useState } from "react";
import { TagGroup } from "@funstack/ui/tag-group";
import { DemoActionErrors } from "./shared/DemoActionErrors.js";
import { fakeSave } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./tag-group-demo.css";

const LABELS = [
  { id: "bug", name: "bug" },
  { id: "docs", name: "docs" },
  { id: "p1", name: "priority: high", locked: true },
  { id: "ui", name: "ui" },
  { id: "a11y", name: "accessibility" },
] as const;

type LabelId = (typeof LABELS)[number]["id"];

/** Slow saves that may fail; overlapping removals; a locked tag; Empty and focus on the List. */
function IssueLabels() {
  const [labels, setLabels] = useState<readonly (typeof LABELS)[number][]>(LABELS);
  const [fail, setFail] = useState(false);
  const [disabled, setDisabled] = useState(false);
  return (
    <section>
      <h3>
        Issue labels (slow saves, failures to the ActionErrorProvider, ViewTransition per tag)
      </h3>
      <DemoActionErrors className="tg-error-box">
        <TagGroup.Root
          disabled={disabled}
          removeAction={async (id: LabelId) => {
            await fakeSave("labels", `-${id}`, { ms: 1500, fail });
            startTransition(() => setLabels((prev) => prev.filter((l) => l.id !== id)));
          }}
        >
          {({ removing, pending }) => (
            <>
              <TagGroup.Label>Labels</TagGroup.Label>
              <TagGroup.List className="tg-list">
                {labels.map((label) => (
                  <ViewTransition key={label.id} enter="tg-in" exit="tg-out">
                    <TagGroup.Tag value={label.id} className="tg-tag">
                      <a href={`#label-${label.id}`}>{label.name}</a>
                      {!("locked" in label) && (
                        <TagGroup.Remove aria-label={`Remove ${label.name}`} className="tg-remove">
                          ×
                        </TagGroup.Remove>
                      )}
                    </TagGroup.Tag>
                  </ViewTransition>
                ))}
              </TagGroup.List>
              <TagGroup.Empty className="tg-muted">No labels.</TagGroup.Empty>
              <p className="tg-muted">
                removing: {JSON.stringify(removing)} {pending && "(saving…)"}
              </p>
            </>
          )}
        </TagGroup.Root>
      </DemoActionErrors>
      <p>
        <label>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Fail
          saves
        </label>{" "}
        <label>
          <input
            type="checkbox"
            checked={disabled}
            onChange={(e) => setDisabled(e.target.checked)}
          />{" "}
          Disabled
        </label>{" "}
        <button type="button" onClick={() => setLabels(LABELS)}>
          Restore
        </button>{" "}
        <button
          type="button"
          onClick={() => startTransition(() => setLabels((prev) => prev.slice(1)))}
        >
          Drop the first (app-side)
        </button>
      </p>
    </section>
  );
}

export function TagGroupDemo() {
  return (
    <Demo title="TagGroup" className="tg-demo">
      <IssueLabels />
    </Demo>
  );
}
