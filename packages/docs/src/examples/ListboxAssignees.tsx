"use client";
import { Suspense, startTransition, use, useState } from "react";
import { Listbox } from "@funstack/ui/listbox";
import { DemoErrorBoundary } from "./DemoErrorBoundary.js";
import { fakeSave, sleep } from "./fake-api.js";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly away?: boolean;
}

// A pretend team API. One cached promise, read with `use()`.
let team: Promise<readonly Person[]> | null = null;
function loadTeam(): Promise<readonly Person[]> {
  team ??= sleep(1200).then(() => [
    { id: "ann", name: "Ann" },
    { id: "bo", name: "Bo" },
    { id: "cy", name: "Cy" },
    { id: "dee", name: "Dee", away: true },
    { id: "eli", name: "Eli" },
    { id: "fay", name: "Fay" },
    { id: "gus", name: "Gus" },
    { id: "hal", name: "Hal" },
  ]);
  return team;
}

function People() {
  return use(loadTeam()).map((p) => (
    <Listbox.Option key={p.id} value={p.id} disabled={p.away} className="demo-listbox-option">
      {({ pending }) => (
        <>
          {p.name}
          {p.away && <span className="demo-description"> (away)</span>}
          {pending && <span className="demo-spinner" aria-hidden />}
        </>
      )}
    </Listbox.Option>
  ));
}

// The options load inside Suspense: the List shows the Status fallback and is `aria-busy`; Tab
// into it and focus waits on the List, then moves to the first selected option when the people
// arrive. Each click, Space or Enter toggles one person and is its own save, with the option
// `data-pending`; Shift+click, Shift+arrows and Ctrl+A select ranges. A failed save rolls back
// that change only.
export function ListboxAssignees() {
  const [saved, setSaved] = useState<string[]>(["bo"]);
  const [fail, setFail] = useState(false);
  return (
    <div className="demo-stack">
      <DemoErrorBoundary>
        <Listbox.Root
          selectionMode="multiple"
          name="assignees"
          defaultValue={["bo"]}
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
          <Listbox.Label className="demo-field">Assignees</Listbox.Label>
          <Listbox.List className="demo-listbox">
            <Suspense
              fallback={
                <Listbox.Status className="demo-listbox-status">Loading the team…</Listbox.Status>
              }
            >
              <People />
            </Suspense>
          </Listbox.List>
        </Listbox.Root>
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
