"use client";
import { useRef, useState } from "react";
import { Checkbox } from "@funstack/ui/checkbox";
import { EventLogProvider } from "@funstack/ui/event-log";
import type { EventLogEntry } from "@funstack/ui/event-log";
import { TextField } from "@funstack/ui/text-field";

// The Checkbox logs its value. The email field logs that it was edited, without the text. The
// search field is inside a provider with `typedValues`, so its entries have the text.
export function EventLogForm() {
  const [entries, setEntries] = useState<{ n: number; entry: EventLogEntry }[]>([]);
  const counter = useRef(0);
  return (
    <div className="demo-stack">
      <EventLogProvider
        onEvent={(entry) => {
          const n = ++counter.current;
          setEntries((prev) => [{ n, entry }, ...prev].slice(0, 6));
        }}
      >
        <label>
          <Checkbox name="news" /> Send me news
        </label>
        <label className="demo-event-log-field">
          Email <TextField name="email" className="demo-input" />
        </label>
        <EventLogProvider id="search" typedValues>
          <label className="demo-event-log-field">
            Search <TextField name="q" className="demo-input" />
          </label>
        </EventLogProvider>
      </EventLogProvider>
      <ol className="demo-event-log" aria-label="Event log" aria-live="polite">
        {entries.length === 0 && <li>Tick the box, or type in a field and leave it.</li>}
        {entries.map(({ n, entry }) => (
          <li key={n}>
            <code>{JSON.stringify(entry)}</code>
          </li>
        ))}
      </ol>
    </div>
  );
}
