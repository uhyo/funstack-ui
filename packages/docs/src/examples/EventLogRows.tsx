"use client";
import { useRef, useState, useTransition } from "react";
import { EventLogProvider } from "@funstack/ui/event-log";
import type { EventLogEntry } from "@funstack/ui/event-log";
import { Menu } from "@funstack/ui/menu";
import { fakeSave } from "./fake-api.js";

const FILES = [
  { id: 1, name: "Report.pdf" },
  { id: 2, name: "Budget.xlsx" },
  { id: 3, name: "Notes.txt" },
];

// One provider listens; one `id`-only provider per row labels that row's entries. The menus
// have no action prop and no handler: they stay uncontrolled and open urgently, also while the
// slow save below is pending (try it: start the save, then open a menu). The log sees every
// open and every close, with `scope` naming the row.
export function EventLogRows() {
  const [entries, setEntries] = useState<{ n: number; entry: EventLogEntry }[]>([]);
  const counter = useRef(0);
  const [saving, startSave] = useTransition();
  return (
    <div className="demo-stack">
      <EventLogProvider
        onEvent={(entry) => {
          const n = ++counter.current;
          setEntries((prev) => [{ n, entry }, ...prev].slice(0, 6));
        }}
      >
        <ul className="demo-event-log-rows">
          {FILES.map((file) => (
            <EventLogProvider key={file.id} id={`row:${file.id}`}>
              <li>
                <span>{file.name}</span>
                <RowMenu name={file.name} />
              </li>
            </EventLogProvider>
          ))}
        </ul>
      </EventLogProvider>
      <button
        type="button"
        className="demo-button"
        disabled={saving}
        onClick={() =>
          startSave(async () => {
            await fakeSave("everything", { ms: 3000 });
          })
        }
      >
        {saving ? "Saving for 3 s…" : "Start a slow save"}
      </button>
      <ol className="demo-event-log" aria-label="Event log" aria-live="polite">
        {entries.length === 0 && <li>Open a menu.</li>}
        {entries.map(({ n, entry }) => (
          <li key={n}>
            <code>{JSON.stringify(entry)}</code>
          </li>
        ))}
      </ol>
    </div>
  );
}

function RowMenu({ name }: { name: string }) {
  return (
    <Menu.Root>
      <Menu.Trigger className="demo-button" aria-label={`Actions for ${name}`}>
        ⋯
      </Menu.Trigger>
      <Menu.Popup className="demo-menu">
        <Menu.Item>Rename</Menu.Item>
        <Menu.Item>Share</Menu.Item>
        <Menu.Item className="demo-menu-danger">Delete</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
}
