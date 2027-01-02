import { useState } from "react";
import { Calendar } from "@funstack/ui/calendar";
import { DatePicker } from "@funstack/ui/date-picker";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import { DemoActionErrors } from "./shared/DemoActionErrors.js";
import { fakeSave } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./calendar-demo.css";
import "./date-field-demo.css";
import "./date-picker-demo.css";

function Days() {
  return (
    <DatePicker.Calendar>
      <div className="cal-header">
        <Calendar.Previous>‹</Calendar.Previous>
        <Calendar.Heading />
        <Calendar.Next>›</Calendar.Next>
      </div>
      <Calendar.Grid className="cal-grid" />
    </DatePicker.Calendar>
  );
}

/** A typed or picked day: slow saves, saves that fail, a popup that stays, limits, and a form. */
export function DatePickerDemo() {
  const [value, setValue] = useState<Temporal.PlainDate | null>(null);
  const [limited, setLimited] = useState(false);
  const [fail, setFail] = useState(false);
  const [stay, setStay] = useState(false);
  const [posted, setPosted] = useState<string | null>(null);
  return (
    <Demo title="DatePicker" className="date-demo cal-demo picker-demo" eventLog>
      <p>
        <label>
          <input type="checkbox" checked={limited} onChange={(e) => setLimited(e.target.checked)} />{" "}
          Only 2027
        </label>{" "}
        <label>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
          saves fail
        </label>{" "}
        <label>
          <input type="checkbox" checked={stay} onChange={(e) => setStay(e.target.checked)} /> Stay
          open after a pick
        </label>
      </p>
      <DemoActionErrors>
        <Field.Root className="date-root">
          <Field.Label>Due date</Field.Label>
          <DatePicker.Root
            className="date-root"
            locale="en-GB"
            closeOnPick={!stay}
            {...(limited && { min: "2027-01-01", max: "2027-12-31" })}
            value={value}
            valueChangeAction={async (next) => {
              await fakeSave("date-picker", next, { fail });
              setValue(next);
            }}
          >
            <DatePicker.Format />
            <div>
              <DatePicker.Input /> <DatePicker.Trigger>Calendar</DatePicker.Trigger>
            </div>
            <DatePicker.Value />
            <DatePicker.Popup className="picker-popup">
              <Days />
            </DatePicker.Popup>
          </DatePicker.Root>
          <Field.Error />
        </Field.Root>
      </DemoActionErrors>
      <p>
        Saved: <code>{value === null ? "null" : value.toString()}</code>
      </p>
      <Form.Root
        autoReset={false}
        action={async (formData) => {
          await fakeSave("date-picker form", null);
          setPosted(JSON.stringify(formData.get("start")));
        }}
      >
        <Field.Root name="start" required className="date-root">
          <Field.Label>Start</Field.Label>
          <DatePicker.Root className="date-root" locale="en-GB" min="2027-01-01">
            <DatePicker.Format />
            <div>
              <DatePicker.Input /> <DatePicker.Trigger>Calendar</DatePicker.Trigger>
            </div>
            <DatePicker.Popup className="picker-popup">
              <Days />
            </DatePicker.Popup>
          </DatePicker.Root>
          <Field.Error />
        </Field.Root>
        <Form.Submit>Send</Form.Submit> <button type="reset">Reset</button>
      </Form.Root>
      <p>
        Posted: <code>{posted ?? "nothing yet"}</code>
      </p>
    </Demo>
  );
}
