"use client";
import { useState } from "react";
import { ActionErrorProvider } from "@funstack/ui/action-error";
import { Calendar } from "@funstack/ui/calendar";
import { DatePicker } from "@funstack/ui/date-picker";
import { Field } from "@funstack/ui/field";
import { fakeSave } from "./fake-api.js";

// Type a date, or pick one: both call `valueChangeAction`. A pick closes the calendar at once, and the
// save goes on. Let the save fail: the field goes back to the saved day.
export function DatePickerDueDate() {
  const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-09-05");
  const [fail, setFail] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="demo-stack">
      <ActionErrorProvider onError={(error) => setMessage(String(error))}>
        <Field.Root className="demo-date-field">
          <Field.Label className="demo-date-label">Due date</Field.Label>
          <DatePicker.Root
            className="demo-date-field"
            locale="en-GB"
            value={due}
            valueChangeAction={async (date) => {
              setMessage(null);
              await fakeSave(date?.toString() ?? null, { fail });
              setDue(date);
            }}
          >
            <DatePicker.Format className="demo-date-hint" />
            <div className="demo-date-control">
              <DatePicker.Input className="demo-date-input" />
              <DatePicker.Trigger className="demo-date-trigger">▾</DatePicker.Trigger>
            </div>
            <DatePicker.Value className="demo-date-words" />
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
