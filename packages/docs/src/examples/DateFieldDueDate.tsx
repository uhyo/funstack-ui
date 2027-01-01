"use client";
import { useState } from "react";
import { DateField } from "@funstack/ui/date-field";
import { Field } from "@funstack/ui/field";
import { fakeSave } from "./fake-api.js";

// Type a date as you write it, then press Enter or Tab: 20/9/27, 20 Sep 2027 or 2027-09-20. The
// field shows what it understood, and saves it. Type 31/2/2027 to see a text that is not a date.
export function DateFieldDueDate() {
  const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-09-05");
  return (
    <Field.Root className="demo-date-field">
      <Field.Label className="demo-date-label">Due date</Field.Label>
      <DateField.Root
        className="demo-date-field"
        locale="en-GB"
        value={due}
        valueChangeAction={async (date) => {
          await fakeSave(date?.toString() ?? null);
          setDue(date);
        }}
      >
        <DateField.Format className="demo-date-hint" />
        <DateField.Input className="demo-date-input" />
        <DateField.Value className="demo-date-words" />
      </DateField.Root>
      <Field.Error className="demo-field-error" />
    </Field.Root>
  );
}
