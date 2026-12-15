import { Suspense, startTransition, use, useState } from "react";
import { Listbox } from "@funstack/ui/listbox";
import { DemoErrorBoundary } from "./shared/DemoErrorBoundary.js";
import { fakeSave, sleep } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./listbox-demo.css";

const PEOPLE = [
  { id: "ann", name: "Ann" },
  { id: "bo", name: "Bo" },
  { id: "cy", name: "Cy" },
  { id: "dee", name: "Dee", away: true },
  { id: "eli", name: "Eli" },
  { id: "fay", name: "Fay" },
  { id: "gus", name: "Gus" },
  { id: "hal", name: "Hal" },
  { id: "ivy", name: "Ivy" },
  { id: "jo", name: "Jo" },
] as const;

/** A pretend team API: one cached promise, read with `use()`. */
let team: Promise<typeof PEOPLE> | null = null;
function loadTeam(): Promise<typeof PEOPLE> {
  team ??= sleep(1500).then(() => PEOPLE);
  return team;
}

function People({ filter }: { filter: string }) {
  return use(loadTeam())
    .filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()))
    .map((p) => (
      <Listbox.Option
        key={p.id}
        value={p.id}
        disabled={"away" in p && p.away}
        className="lb-option"
      >
        {({ pending }) => `${p.name}${pending ? " (saving…)" : ""}`}
      </Listbox.Option>
    ));
}

function Assignees() {
  const [saved, setSaved] = useState<string[]>(["bo"]);
  const [fail, setFail] = useState(false);
  const [filter, setFilter] = useState("");
  return (
    <section>
      <h3>Assignees (multiple, options load, slow saves, filter removes the focused option)</h3>
      <DemoErrorBoundary className="lb-error-box">
        <Listbox.Root
          selectionMode="multiple"
          name="assignees"
          defaultValue={["bo"]}
          valueChangeAction={async (_next, { added, removed }) => {
            await fakeSave("assignees", { added, removed }, { fail, ms: 900 });
            startTransition(() =>
              setSaved((prev) => [
                ...prev.filter((v) => !removed.includes(v)),
                ...added.filter((v) => !prev.includes(v)),
              ]),
            );
          }}
        >
          <Listbox.Label className="lb-label">Assignees</Listbox.Label>
          <Listbox.List className="lb-list">
            <Suspense fallback={<Listbox.Status className="lb-muted">Loading…</Listbox.Status>}>
              <People filter={filter} />
            </Suspense>
          </Listbox.List>
          <Listbox.Empty className="lb-muted">Nobody matches.</Listbox.Empty>
        </Listbox.Root>
      </DemoErrorBoundary>
      <p>
        <label>
          Filter{" "}
          <input
            value={filter}
            onChange={(e) => {
              const next = e.target.value;
              startTransition(() => setFilter(next));
            }}
          />
        </label>{" "}
        <label>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Fail
          saves
        </label>
      </p>
      <p className="lb-muted">saved: {JSON.stringify(saved)}</p>
    </section>
  );
}

function Plan() {
  const [plan, setPlan] = useState<"free" | "pro" | "team" | null>("free");
  return (
    <section>
      <h3>Plan (single, controlled, horizontal, loop)</h3>
      <Listbox.Root
        value={plan}
        orientation="horizontal"
        loop
        valueChangeAction={async (next) => {
          await fakeSave("plan", next);
          startTransition(() => setPlan(next));
        }}
      >
        <Listbox.List aria-label="Plan" className="lb-list">
          <Listbox.Option value="free" className="lb-option">
            Free
          </Listbox.Option>
          <Listbox.Option value="pro" className="lb-option">
            Pro
          </Listbox.Option>
          <Listbox.Option value="team" className="lb-option">
            Team
          </Listbox.Option>
        </Listbox.List>
      </Listbox.Root>
      <p className="lb-muted">plan: {JSON.stringify(plan)}</p>
    </section>
  );
}

export function ListboxDemo() {
  return (
    <Demo title="Listbox" className="lb-demo">
      <Assignees />
      <Plan />
    </Demo>
  );
}
