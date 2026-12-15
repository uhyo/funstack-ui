"use client";
import { startTransition, useState } from "react";
import { Combobox } from "@funstack/ui/combobox";
import { DemoErrorBoundary } from "./DemoErrorBoundary.js";
import { fakeSave } from "./fake-api.js";

// The values are ids, as they usually are in an app. The chip text comes from this list, not from
// the chip's `label` state: "ts" is preselected, so no option has shown its name yet.
const LANGUAGES = [
  { id: "c", name: "C" },
  { id: "cpp", name: "C++" },
  { id: "ex", name: "Elixir" },
  { id: "go", name: "Go" },
  { id: "hs", name: "Haskell" },
  { id: "java", name: "Java" },
  { id: "js", name: "JavaScript" },
  { id: "kt", name: "Kotlin" },
  { id: "ml", name: "OCaml" },
  { id: "py", name: "Python" },
  { id: "rb", name: "Ruby" },
  { id: "rs", name: "Rust" },
  { id: "swift", name: "Swift" },
  { id: "ts", name: "TypeScript" },
];
const NAMES = new Map(LANGUAGES.map((l) => [l.id, l.name]));
// A free-text tag's value is the text itself, so it has no entry and shows as it is.
const nameOf = (value: string) => NAMES.get(value) ?? value;

export function ComboboxTags() {
  const [saved, setSaved] = useState<string[]>(["ts"]);
  const [fail, setFail] = useState(false);
  return (
    <div className="demo-stack">
      <DemoErrorBoundary>
        <Combobox.Root
          selectionMode="multiple"
          name="languages"
          defaultValue={["ts"]}
          allowCustomValue
          // With free text, Enter on no active option adds the typed text as a tag: make the first
          // match active, so "ja" then Enter picks Java rather than adding "ja".
          autoHighlight
          valueChangeAction={async (_next, { added, removed }) => {
            // Persist the diff, not `next`: an earlier change may still fail.
            await fakeSave(`+${added.join(",")} -${removed.join(",")}`, { fail });
            startTransition(() =>
              setSaved((prev) => [
                ...prev.filter((v) => !removed.includes(v)),
                ...added.filter((v) => !prev.includes(v)),
              ]),
            );
          }}
        >
          <Combobox.Label>Languages</Combobox.Label>
          <div className="demo-combobox-field demo-combobox-tags">
            <Combobox.Chips className="demo-combobox-chips">
              {({ value }) =>
                value.map((id) => (
                  <Combobox.Chip key={id} value={id} className="demo-combobox-chip">
                    {nameOf(id)}
                    <Combobox.ChipRemove
                      className="demo-combobox-chip-remove"
                      aria-label={`Remove ${nameOf(id)}`}
                    >
                      <span aria-hidden>×</span>
                    </Combobox.ChipRemove>
                  </Combobox.Chip>
                ))
              }
            </Combobox.Chips>
            <Combobox.Input className="demo-combobox-input" placeholder="Add a language" />
            {/* As wide as the field box: combobox.css makes the box the Popup's anchor (the Root
                anchors to the Input). */}
            <Combobox.Popup className="demo-combobox-popup">
              <Combobox.List>
                {({ query }) =>
                  LANGUAGES.filter((l) => l.name.toLowerCase().includes(query.toLowerCase())).map(
                    (l) => (
                      <Combobox.Option key={l.id} value={l.id}>
                        {({ pending }) => (
                          <>
                            {l.name}
                            {pending && <span className="demo-spinner" aria-hidden />}
                          </>
                        )}
                      </Combobox.Option>
                    ),
                  )
                }
              </Combobox.List>
              <Combobox.Empty className="demo-combobox-status">
                Press Enter to add it.
              </Combobox.Empty>
            </Combobox.Popup>
          </div>
        </Combobox.Root>
      </DemoErrorBoundary>
      <label>
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
        the save fail
      </label>
      <output className="demo-readout">
        saved: <code>{JSON.stringify(saved)}</code>
      </output>
    </div>
  );
}
