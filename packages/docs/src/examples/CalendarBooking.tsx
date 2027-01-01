"use client";
import { use, useState } from "react";
import { Calendar } from "@funstack/ui/calendar";
import { fakeSave, sleep } from "./fake-api.js";

// One cached promise for each month. The same month must give the same promise.
const months = new Map<string, Promise<ReadonlySet<string>>>();
function takenDays(month: string): Promise<ReadonlySet<string>> {
  let promise = months.get(month);
  if (promise === undefined) {
    promise = sleep(900).then(() => {
      const offset = Number(month.slice(-2)) % 7;
      const days = Array.from({ length: 28 }, (_, i) => i + 1);
      return new Set(
        days
          .filter((day) => (day * 5 + offset) % 7 < 3)
          .map((day) => `${month}-${String(day).padStart(2, "0")}`),
      );
    });
    months.set(month, promise);
  }
  return promise;
}

// Suspends until the month has loaded. `Calendar.Month` shows the days busy meanwhile, so there
// is no <Suspense> and no loading state here.
function FreeDays({ month }: { month: Temporal.PlainYearMonth }) {
  const taken = use(takenDays(month.toString()));
  return (
    <Calendar.Days>
      {(date) => <Calendar.Day date={date} disabled={taken.has(date.toString())} />}
    </Calendar.Days>
  );
}

export function CalendarBooking() {
  const [booked, setBooked] = useState<Temporal.PlainDate | null>(null);
  return (
    <div className="demo-stack">
      <Calendar.Root
        className="demo-calendar"
        locale="en-US"
        today="2027-01-12"
        min="2027-01-12"
        max="2027-06-30"
        value={booked}
        valueChangeAction={async (next) => {
          await fakeSave(next?.toString() ?? null);
          setBooked(next);
        }}
      >
        <div className="demo-calendar-header">
          <Calendar.Previous className="demo-calendar-step">‹</Calendar.Previous>
          <Calendar.Heading className="demo-calendar-heading" />
          <Calendar.Next className="demo-calendar-step">›</Calendar.Next>
        </div>
        <Calendar.Grid className="demo-calendar-grid">
          <Calendar.Weekdays format="narrow" />
          <Calendar.Month>{({ month }) => <FreeDays month={month} />}</Calendar.Month>
        </Calendar.Grid>
      </Calendar.Root>
      <output className="demo-readout">
        booked: <code>{booked === null ? "(nothing yet)" : booked.toString()}</code>
      </output>
    </div>
  );
}
