"use client";
import { useState } from "react";
import { Calendar } from "@funstack/ui/calendar";
import type { DateRange } from "@funstack/ui";
import { fakeSave } from "./fake-api.js";

const TAKEN = new Set(["2027-01-08", "2027-01-20", "2027-01-21"]);

// The first pick is the calendar's own: nothing is saved yet. The second one runs the action, once,
// with both days in order. No range goes over a day that is disabled.
export function CalendarRange() {
  const [stay, setStay] = useState<DateRange | null>(null);
  return (
    <div className="demo-stack">
      <Calendar.Root
        selectionMode="range"
        className="demo-calendar"
        locale="en-US"
        today="2027-01-05"
        value={stay}
        valueChangeAction={async (next) => {
          await fakeSave(next && `${next.start} to ${next.end}`);
          setStay(next);
        }}
      >
        {({ anchor }) => (
          <>
            <div className="demo-calendar-header">
              <Calendar.Previous className="demo-calendar-step">‹</Calendar.Previous>
              <Calendar.Heading className="demo-calendar-heading" />
              <Calendar.Next className="demo-calendar-step">›</Calendar.Next>
            </div>
            <Calendar.Grid className="demo-calendar-grid">
              <Calendar.Weekdays />
              <Calendar.Month>
                <Calendar.Days>
                  {(date) => <Calendar.Day date={date} disabled={TAKEN.has(date.toString())} />}
                </Calendar.Days>
              </Calendar.Month>
            </Calendar.Grid>
            <p>{anchor === null ? "Pick the first night." : "Pick the last night."}</p>
          </>
        )}
      </Calendar.Root>
      <output className="demo-readout">
        saved: <code>{stay === null ? "(nothing yet)" : `${stay.start} to ${stay.end}`}</code>
      </output>
    </div>
  );
}
