"use client";
import { useState } from "react";
import type { DateRange } from "@funstack/ui";
import { ActionErrorProvider } from "@funstack/ui/action-error";
import { Calendar } from "@funstack/ui/calendar";
import { DatePicker } from "@funstack/ui/date-picker";
import { Field } from "@funstack/ui/field";
import { fakeSave } from "./fake-api.js";

// Two inputs, one value. Pick both nights in the calendar, or type them. One date alone is not saved: the
// other input asks for its date when the user leaves the field.
export function DatePickerRange() {
  const [stay, setStay] = useState<DateRange | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="demo-stack">
      <ActionErrorProvider onError={(error) => setMessage(String(error))}>
        <Field.Root className="demo-date-field">
          <Field.Label className="demo-date-label">Your stay</Field.Label>
          <DatePicker.Root
            selectionMode="range"
            className="demo-date-field"
            locale="en-GB"
            today="2027-09-01"
            min="2027-09-01"
            value={stay}
            valueChangeAction={async (range) => {
              setMessage(null);
              await fakeSave(range && `${range.start} to ${range.end}`);
              setStay(range);
            }}
          >
            <DatePicker.Format className="demo-date-hint" />
            <div className="demo-date-control">
              <DatePicker.Input
                range="start"
                aria-label="First night"
                className="demo-date-input"
              />
              <DatePicker.Input range="end" aria-label="Last night" className="demo-date-input" />
              <DatePicker.Trigger aria-label="Choose dates" className="demo-date-trigger">
                ▾
              </DatePicker.Trigger>
            </div>
            <DatePicker.Popup className="demo-date-popup">
              <DatePicker.Calendar>
                <div className="demo-calendar-header">
                  <Calendar.Previous className="demo-calendar-step">‹</Calendar.Previous>
                  <Calendar.Heading className="demo-calendar-heading" />
                  <Calendar.Next className="demo-calendar-step">›</Calendar.Next>
                </div>
                <Calendar.Grid className="demo-calendar-grid" />
              </DatePicker.Calendar>
            </DatePicker.Popup>
          </DatePicker.Root>
          <Field.Error className="demo-field-error" />
        </Field.Root>
      </ActionErrorProvider>
      <output className="demo-readout">
        saved: <code>{stay === null ? "(nothing yet)" : `${stay.start} to ${stay.end}`}</code>{" "}
        {message}
      </output>
    </div>
  );
}
