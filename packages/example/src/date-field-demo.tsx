import { useState } from "react";
import { DateField } from "@funstack/ui/date-field";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import { DemoActionErrors } from "./shared/DemoActionErrors.js";
import { fakeSave } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./date-field-demo.css";

const LOCALES = ["en-GB", "en-US", "de-DE", "ja-JP", "ar-EG", "fa-IR"];
const FORMATS: Record<string, Intl.DateTimeFormatOptions | undefined> = {
  default: undefined,
  "month in words": { year: "numeric", month: "long", day: "numeric" },
  "with weekday": { dateStyle: "full" },
};

/** Typed dates in several locales and formats, limits, saves that fail, and a form. */
export function DateFieldDemo() {
  const [value, setValue] = useState<Temporal.PlainDate | null>(null);
  const [locale, setLocale] = useState(LOCALES[0]!);
  const [format, setFormat] = useState("default");
  const [limited, setLimited] = useState(false);
  const [fail, setFail] = useState(false);
  const [posted, setPosted] = useState<string | null>(null);
  const dir = locale === "ar-EG" || locale === "fa-IR" ? "rtl" : "ltr";
  return (
    <Demo title="DateField" className="date-demo" eventLog>
      <p>
        <label>
          Locale{" "}
          <select value={locale} onChange={(e) => setLocale(e.target.value)}>
            {LOCALES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>{" "}
        <label>
          Format{" "}
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            {Object.keys(FORMATS).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>{" "}
        <label>
          <input type="checkbox" checked={limited} onChange={(e) => setLimited(e.target.checked)} />{" "}
          Only 2027
        </label>{" "}
        <label>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
          saves fail
        </label>
      </p>
      <DemoActionErrors>
        <Field.Root className="date-root" dir={dir}>
          <Field.Label>Due date</Field.Label>
          <DateField.Root
            className="date-root"
            locale={locale}
            {...(FORMATS[format] && { format: FORMATS[format] })}
            {...(limited && { min: "2027-01-01", max: "2027-12-31" })}
            value={value}
            valueChangeAction={async (next) => {
              await fakeSave("date-field", next, { fail });
              setValue(next);
            }}
          >
            <DateField.Format />
            <DateField.Input />
            <DateField.Value />
          </DateField.Root>
          <Field.Error />
        </Field.Root>
      </DemoActionErrors>
      <p>
        Saved: <code>{value === null ? "null" : value.toString()}</code>
      </p>
      <Form.Root
        autoReset={false}
        action={async (formData) => {
          await fakeSave("date-field form", null);
          setPosted(JSON.stringify(formData.get("born")));
        }}
      >
        <Field.Root name="born" required className="date-root">
          <Field.Label>Date of birth</Field.Label>
          <DateField.Root className="date-root" locale="en-GB" max="2027-01-15">
            <DateField.Format example="1985-12-31" />
            <DateField.Input autoComplete="bday" />
          </DateField.Root>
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
