"use client";
import { useState } from "react";
import { Calendar } from "@funstack/ui/calendar";
import { fakeSave } from "./fake-api.js";

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(Date.UTC(2027, i)),
);

// The `name` posts the day as an ISO string. The month is controlled, so that the native controls
// and the Calendar move it together. They are outside the form, whose reset would change them, and so
// is the <output>.
export function CalendarForm() {
  const [month, setMonth] = useState("2027-03");
  const [posted, setPosted] = useState<string | null>(null);
  const [year, number] = month.split("-") as [string, string];
  return (
    <div className="demo-stack">
      <div className="demo-row">
        <select
          className="demo-button"
          aria-label="Month"
          value={number}
          onChange={(e) => setMonth(`${year}-${e.target.value}`)}
        >
          {MONTHS.map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, "0")}>
              {name}
            </option>
          ))}
        </select>
        <input
          className="demo-button"
          aria-label="Year"
          type="number"
          min={2000}
          max={2100}
          value={Number(year)}
          onChange={(e) => {
            if (e.target.validity.valid && e.target.value !== "") {
              setMonth(`${e.target.value}-${number}`);
            }
          }}
        />
      </div>
      <form
        className="demo-stack"
        action={async (formData) => {
          await fakeSave("the start date");
          setPosted(JSON.stringify(formData.get("start")));
        }}
      >
        <Calendar.Root
          className="demo-calendar"
          locale="en-GB"
          name="start"
          defaultValue="2027-03-01"
          month={month}
          onMonthChange={(next) => setMonth(next.toString())}
        >
          <Calendar.Heading className="demo-calendar-heading" />
          <Calendar.Grid className="demo-calendar-grid" />
        </Calendar.Root>
        <div className="demo-row">
          <button type="submit" className="demo-button demo-primary">
            Save
          </button>
          <button type="reset" className="demo-button">
            Reset
          </button>
        </div>
      </form>
      <output className="demo-readout">
        posted: <code>{posted ?? "(nothing yet)"}</code>
      </output>
    </div>
  );
}
