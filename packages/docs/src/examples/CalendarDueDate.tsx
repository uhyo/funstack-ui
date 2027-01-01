"use client";
import { useState } from "react";
import { ActionErrorProvider } from "@funstack/ui/action-error";
import { Calendar } from "@funstack/ui/calendar";
import { fakeSave } from "./fake-api.js";

// The days need no data. A pick shows at once; `data-pending` marks the two days until the save
// ends, and a failed save goes back to the saved day.
export function CalendarDueDate() {
  const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-01-15");
  const [fail, setFail] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="demo-stack">
      <ActionErrorProvider onError={(error) => setMessage(String(error))}>
        <Calendar.Root
          className="demo-calendar"
          locale="en-US"
          value={due}
          valueChangeAction={async (next) => {
            setMessage(null);
            // `next` is a Temporal.PlainDate. Send its string. (`null`: a form was reset to no day.)
            await fakeSave(next?.toString() ?? null, { fail });
            setDue(next);
          }}
        >
          <div className="demo-calendar-header">
            <Calendar.Previous className="demo-calendar-step">‹</Calendar.Previous>
            <Calendar.Heading className="demo-calendar-heading" />
            <Calendar.Next className="demo-calendar-step">›</Calendar.Next>
          </div>
          <Calendar.Grid className="demo-calendar-grid" />
        </Calendar.Root>
      </ActionErrorProvider>
      <label className="demo-row">
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
        The save fails
      </label>
      <output className="demo-readout">
        saved: <code>{String(due)}</code> {message}
      </output>
    </div>
  );
}
