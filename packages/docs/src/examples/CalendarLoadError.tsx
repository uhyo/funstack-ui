"use client";
import { Component, use } from "react";
import type { ReactNode } from "react";
import { Calendar } from "@funstack/ui/calendar";
import { sleep } from "./fake-api.js";

const months = new Map<string, Promise<ReadonlySet<string>>>();
function takenDays(month: string): Promise<ReadonlySet<string>> {
  let promise = months.get(month);
  if (promise === undefined) {
    promise = load(month);
    months.set(month, promise);
  }
  return promise;
}

// The pretend server fails for the first load of every month but January.
const tried = new Set(["2027-01"]);
async function load(month: string): Promise<ReadonlySet<string>> {
  await sleep(700);
  if (!tried.has(month)) {
    tried.add(month);
    throw new Error("The server did not answer.");
  }
  return new Set([`${month}-12`, `${month}-13`]);
}

// It is inside the <tbody> of `Calendar.Month`, so what it shows is a table row.
class MonthErrorBoundary extends Component<
  { month: string; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  retry = () => {
    // The promise in the cache is rejected. Without this, the same error comes again.
    months.delete(this.props.month);
    this.setState({ failed: false });
  };
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <tr>
        <td colSpan={7}>
          <p role="alert">The days could not be loaded.</p>
          <button type="button" className="demo-button" onClick={this.retry}>
            Retry
          </button>
        </td>
      </tr>
    );
  }
}

function FreeDays({ month }: { month: string }) {
  const taken = use(takenDays(month));
  return (
    <Calendar.Days>
      {(date) => <Calendar.Day date={date} disabled={taken.has(date.toString())} />}
    </Calendar.Days>
  );
}

export function CalendarLoadError() {
  return (
    <Calendar.Root
      className="demo-calendar"
      locale="en-US"
      today="2027-01-12"
      valueChangeAction={() => sleep(500)}
    >
      <div className="demo-calendar-header">
        <Calendar.Previous className="demo-calendar-step">‹</Calendar.Previous>
        <Calendar.Heading className="demo-calendar-heading" />
        <Calendar.Next className="demo-calendar-step">›</Calendar.Next>
      </div>
      <Calendar.Grid className="demo-calendar-grid">
        <Calendar.Weekdays format="narrow" />
        <Calendar.Month>
          {({ month }) => (
            <MonthErrorBoundary key={month.toString()} month={month.toString()}>
              <FreeDays month={month.toString()} />
            </MonthErrorBoundary>
          )}
        </Calendar.Month>
      </Calendar.Grid>
    </Calendar.Root>
  );
}
