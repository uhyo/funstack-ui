import { use, useState } from "react";
import { Calendar } from "@funstack/ui/calendar";
import { DemoActionErrors } from "./shared/DemoActionErrors.js";
import { fakeSave, sleep } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./calendar-demo.css";

const LOCALES = ["en-US", "en-GB", "ja-JP", "ar-EG"];

// One cached promise per delay and month.
const months = new Map<string, Promise<ReadonlySet<string>>>();
function takenDays(month: string, ms: number): Promise<ReadonlySet<string>> {
  const key = `${ms}:${month}`;
  let promise = months.get(key);
  if (promise === undefined) {
    console.log(`[calendar] loading ${month}`);
    promise = sleep(ms).then(
      () => new Set(["05", "06", "12", "19", "20"].map((day) => `${month}-${day}`)),
    );
    months.set(key, promise);
  }
  return promise;
}

function FreeDays({ month, ms }: { month: Temporal.PlainYearMonth; ms: number }) {
  const taken = use(takenDays(month.toString(), ms));
  return (
    <Calendar.Days>
      {(date) => <Calendar.Day date={date} disabled={taken.has(date.toString())} />}
    </Calendar.Days>
  );
}

/** Loads of a chosen length, saves that may fail, the locales and the view transition. */
export function CalendarDemo() {
  const [value, setValue] = useState<Temporal.PlainDate | null>(null);
  const [ms, setMs] = useState(600);
  const [locale, setLocale] = useState(LOCALES[0]!);
  const [fail, setFail] = useState(false);
  const [animate, setAnimate] = useState(false);
  return (
    <Demo title="Calendar" className="cal-demo" eventLog>
      <p>
        <label>
          A month loads in{" "}
          <select value={ms} onChange={(e) => setMs(Number(e.target.value))}>
            <option value={0}>0 ms</option>
            <option value={50}>50 ms</option>
            <option value={600}>600 ms</option>
            <option value={2000}>2 s</option>
          </select>
        </label>{" "}
        <label>
          Locale{" "}
          <select value={locale} onChange={(e) => setLocale(e.target.value)}>
            {LOCALES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>{" "}
        <label>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
          saves fail
        </label>{" "}
        <label>
          <input type="checkbox" checked={animate} onChange={(e) => setAnimate(e.target.checked)} />{" "}
          Animate the month
        </label>
      </p>
      <DemoActionErrors>
        <Calendar.Root
          // `transition` is fixed at mount.
          key={String(animate)}
          className="cal-root"
          dir={locale.startsWith("ar") ? "rtl" : "ltr"}
          locale={locale}
          value={value}
          valueChangeAction={async (next) => {
            await fakeSave("calendar", next, { fail });
            setValue(next);
          }}
        >
          <div className="cal-header">
            <Calendar.Previous>‹</Calendar.Previous>
            <Calendar.Heading />
            <Calendar.Next>›</Calendar.Next>
          </div>
          <Calendar.Grid className="cal-grid">
            <Calendar.Weekdays />
            <Calendar.Month {...(animate && { transition: "auto" })}>
              {({ month }) => <FreeDays month={month} ms={ms} />}
            </Calendar.Month>
          </Calendar.Grid>
        </Calendar.Root>
      </DemoActionErrors>
      <p>
        Saved: <code>{value === null ? "null" : value.toString()}</code>
      </p>
    </Demo>
  );
}

/** A range: the first pick is the calendar's, the second one saves. */
export function CalendarRangeDemo() {
  const [fail, setFail] = useState(false);
  return (
    <Demo title="Calendar: a range" className="cal-demo" eventLog>
      <label>
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> The
        save fails
      </label>
      <DemoActionErrors>
        <Calendar.Root
          selectionMode="range"
          className="cal-root"
          locale="en-US"
          defaultValue={{ start: "2027-01-10", end: "2027-01-14" }}
          valueChangeAction={async (next) => {
            await sleep(800);
            if (fail) throw new Error("The range was not saved.");
            console.log("[calendar] range", next && `${next.start}/${next.end}`);
          }}
        >
          <div className="cal-header">
            <Calendar.Previous>‹</Calendar.Previous>
            <Calendar.Heading />
            <Calendar.Next>›</Calendar.Next>
          </div>
          <Calendar.Grid className="cal-grid" />
        </Calendar.Root>
      </DemoActionErrors>
    </Demo>
  );
}
