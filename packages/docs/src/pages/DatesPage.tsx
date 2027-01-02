import { CodeBlock } from "../components/CodeBlock.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";

export function DatesPage() {
  return (
    <DocPage
      title="Dates and Temporal"
      description="How FUNSTACK UI takes and gives dates: native Temporal without a polyfill, a Temporal value or an ISO string in props, a Temporal value in actions, strings for Server Functions, today on the server, and the runtimes and TypeScript version this needs."
    >
      <p className="page-intro">
        The <a href="/components/calendar">Calendar</a>, the{" "}
        <a href="/components/date-field">DateField</a> and the{" "}
        <a href="/components/date-picker">DatePicker</a> use <code>Temporal</code>, the date API
        built into JavaScript. A day is a <code>Temporal.PlainDate</code>, which has no time and no
        time zone. So a day never shifts to the one before it, as a <code>Date</code> can.
      </p>

      <h3 id="requirements">What you need</h3>
      <ul>
        <li>
          <strong>Browsers</strong>: the latest stable versions, as for the whole library.
        </li>
        <li>
          <strong>A server that renders a date component</strong>: Node 26 or later. On an older
          version, install a <code>Temporal</code> polyfill as the global before you render. Without{" "}
          <code>Temporal</code>, the component throws an error that says so.
        </li>
        <li>
          <strong>TypeScript 6.0 or later.</strong> The types of <code>Temporal</code> come with the
          component. Your <code>lib</code> needs no change.
        </li>
      </ul>
      <p>The other components do not use Temporal, and work without it.</p>

      <h3 id="in-and-out">Dates in, dates out</h3>
      <Table
        head={["Where", "Type", "Example"]}
        rows={[
          [
            "A prop that takes a day",
            "`DateLike`: `Temporal.PlainDate` or a string",
            '`"2027-01-15"`',
          ],
          [
            "A prop that takes a month",
            "`MonthLike`: `Temporal.PlainYearMonth` or a string",
            '`"2027-01"`',
          ],
          [
            "Actions, handlers and state",
            "always `Temporal.PlainDate` or `Temporal.PlainYearMonth`",
            "`next.add({ days: 1 })`",
          ],
          ["A form, and the event log", "always an ISO string", '`"2027-01-15"`'],
        ]}
      />
      <p>
        <code>DateLike</code> and <code>MonthLike</code> are in <code>@funstack/ui/types</code>. A{" "}
        <code>Date</code> is not accepted, because it is a moment and not a day.
      </p>
      <CodeBlock>{`const [due, setDue] = useState<Temporal.PlainDate | null>(Temporal.PlainDate.from(task.due));

<Calendar.Root value={due} valueChangeAction={setDue}>…</Calendar.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Compare days with their methods.</strong> <code>{"a.equals(b)"}</code> tells
          whether two days are the same, and <code>{"Temporal.PlainDate.compare(a, b)"}</code> sorts
          them. <code>===</code> compares objects, and <code>{"<"}</code> throws.
        </li>
        <li>
          <strong>Use strings as keys.</strong> For a list of booked days, a <code>Set</code> of ISO
          strings is best. Look a day up with <code>{"taken.has(date.toString())"}</code>.
        </li>
        <li>
          <strong>Write the string when you render.</strong> React cannot render a Temporal value as
          text: <code>{"{due.toString()}"}</code>.
        </li>
      </ul>

      <h3 id="server-functions">Server Functions and Server Components</h3>
      <p>
        React cannot send a Temporal value between the server and the browser. It arrives as a
        string, with an error in the console in development only. So send a string yourself, in both
        directions.
      </p>
      <CodeBlock>{`// From the browser to a Server Function: wrap the action.
"use client";
import { saveDueDate } from "./actions"; // "use server"; takes a string

<Calendar.Root defaultValue={due} valueChangeAction={(date) => date && saveDueDate(date.toString())}>`}</CodeBlock>
      <p>
        In a Calendar, <code>date</code> is <code>null</code> only when a form is reset to no day.
        In a DateField or a DatePicker, the user can also empty the field. To save that too, send{" "}
        <code>{"date?.toString() ?? null"}</code>.
      </p>
      <CodeBlock>{`// From a Server Component to a Client Component: pass the string.
<DueDate due={task.due.toString()} />`}</CodeBlock>
      <p>
        Declare the parameter of the Server Function as <code>string</code>. TypeScript then reports
        an error if you pass the function without the wrapper. With <code>Temporal.PlainDate</code>,
        there is no error, and your function gets a string that has none of the methods.
      </p>

      <h3 id="today">Today on the server</h3>
      <p>
        "Today" depends on the time zone, and a server does not know that of the user. Without the{" "}
        <code>today</code> prop, a component uses the browser's day. A DateField uses it only for a
        two-digit year, in the browser, so the rest of this section is about the Calendar. In server
        HTML, nothing is then marked as today until the page has hydrated.
      </p>
      <p>
        To have today in the server HTML, find out the time zone, for example from a cookie or the
        user's profile, and pass the day:
      </p>
      <CodeBlock>{`// A Server Component.
const today = Temporal.Now.plainDateISO(await userTimeZone()).toString();

<BookingCalendar today={today} />; // passes it to Calendar.Root as today, and as min`}</CodeBlock>
      <Table
        head={["Your page", "What to pass"]}
        rows={[
          ["Renders only in the browser", "Nothing."],
          [
            "Is server-rendered, and has a value or a month",
            "Nothing. Today is marked after hydration. Pass `today` to mark it earlier.",
          ],
          [
            "Is server-rendered, with no value and no month",
            "`today`. Without it, the days appear after hydration.",
          ],
          [
            "Shows days of a place, such as the bookings of a hotel",
            "`today` in the time zone of that place, also in a page without a server.",
          ],
          ["Must not accept past days", "`min` with the same value as `today`."],
        ]}
      />

      <h3 id="calendar-system">Languages and calendars</h3>
      <p>
        Text follows the <code>locale</code> prop, and so does the first day of the week. See{" "}
        <a href="/concepts/direction-and-locales#locale">Locales</a>. Years and months are always
        Gregorian, also in a locale that usually shows another calendar.
      </p>
    </DocPage>
  );
}
