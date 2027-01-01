"use client";
import { useState } from "react";
import { DateField } from "@funstack/ui/date-field";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import { fakeSave } from "./fake-api.js";

const TODAY = "2027-01-15"; // from your server, in the time zone of the user

// Nothing is saved before Send, so there is no `valueChangeAction`. With `max={TODAY}`, "30" is the
// year 1930. Without it, it would be 2030.
export function DateFieldForm() {
  const [posted, setPosted] = useState<string | null>(null);
  return (
    <div className="demo-stack">
      <Form.Root
        className="demo-form"
        autoReset={false}
        action={async (formData) => {
          await fakeSave("the date of birth");
          setPosted(JSON.stringify(formData.get("born")));
        }}
      >
        <Field.Root
          name="born"
          required
          className="demo-date-field"
          validate={(value) => (value > "2009-01-15" ? "You must be at least 18 years old." : null)}
        >
          <Field.Label className="demo-date-label">Date of birth</Field.Label>
          <DateField.Root className="demo-date-field" locale="en-GB" today={TODAY} max={TODAY}>
            <DateField.Format className="demo-date-hint" example="1985-12-31">
              {({ text }) => `For example, ${text}`}
            </DateField.Format>
            <DateField.Input className="demo-date-input" autoComplete="bday" />
            <DateField.Value className="demo-date-words" />
          </DateField.Root>
          <Field.Error className="demo-field-error" />
        </Field.Root>
        <div className="demo-row">
          <Form.Submit className="demo-button demo-primary">Send</Form.Submit>
          <button type="reset" className="demo-button">
            Reset
          </button>
        </div>
      </Form.Root>
      <output className="demo-readout">
        posted: <code>{posted ?? "(nothing yet)"}</code>
      </output>
    </div>
  );
}
