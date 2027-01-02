import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { CalendarBooking } from "../examples/CalendarBooking.js";
import { CalendarDueDate } from "../examples/CalendarDueDate.js";
import { CalendarForm } from "../examples/CalendarForm.js";
import { CalendarLoadError } from "../examples/CalendarLoadError.js";
import { CalendarRange } from "../examples/CalendarRange.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function CalendarPage() {
  return (
    <DocPage
      title="Calendar"
      description="A month of days in the page, from which the user picks one, or a range: days that load per month without a Suspense boundary of yours, an optimistic pick, the date grid keys, min and max, Temporal dates or ISO strings, server rendering and forms."
    >
      <p className="page-intro">
        A Calendar shows one month of days, from which the user picks one, or a range. What your app
        knows about the days, such as which ones are booked, can load for each month.
      </p>
      <p>
        Dates are native <code>Temporal</code> values or ISO strings such as{" "}
        <code>"2027-01-15"</code>. On the server this needs Node 26 or a polyfill. See{" "}
        <a href="/concepts/dates">Dates and Temporal</a>.
      </p>

      <Example file="CalendarDueDate.tsx" css="calendar.css">
        <CalendarDueDate />
      </Example>

      <Callout title="Calendar, DateField or a native date input">
        <p>
          A Calendar is always visible in the page. For a date that the user knows, such as a date
          of birth, typing is faster: use a <a href="/components/date-field">DateField</a>. A native{" "}
          <code>{'<input type="date">'}</code> also works without JavaScript.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Calendar } from "@funstack/ui/calendar";

<Calendar.Root defaultValue="2027-01-15" valueChangeAction={(date) => date && saveDue(date.toString())}>
  <Calendar.Previous>‹</Calendar.Previous>        {/* button, "Previous month" */}
  <Calendar.Heading />                            {/* div: January 2027 */}
  <Calendar.Next>›</Calendar.Next>                {/* button, "Next month" */}
  <Calendar.Grid />                               {/* table role=grid tabindex=0 */}
</Calendar.Root>

// A Grid without children renders these. Write them out to change one.
<Calendar.Grid>
  <Calendar.Weekdays />                           {/* thead */}
  <Calendar.Month>                                {/* tbody, a Suspense boundary */}
    {({ month }) => (
      <Calendar.Days>                             {/* one tr for each week */}
        {(date) => <Calendar.Day date={date} />}  {/* td tabindex=-1 */}
      </Calendar.Days>
    )}
  </Calendar.Month>
</Calendar.Grid>`}</CodeBlock>
      <ul>
        <li>
          <strong>Root holds the picked day and the shown month.</strong> It is a group, named by
          the Heading.
        </li>
        <li>
          <strong>Grid is the one Tab stop of the days.</strong> The arrow keys move between them.
        </li>
        <li>
          <strong>Month shows one month.</strong> Its function gets the month, and may load data.
        </li>
        <li>
          <strong>Days draws the weeks</strong>, and calls its function for each day of the month.
          The cells before the first day and after the last one are empty.
        </li>
        <li>
          <strong>Day takes the focus and is what the user picks.</strong> Style the focused day
          with <code>:focus-visible</code>. Its name for assistive technology is the full date.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>The picked day</h4>
      <p>
        A click, Enter or Space picks a day. The value is one day or <code>null</code>. The user
        cannot clear it, so <code>null</code> comes only from your code or from a form reset.
      </p>
      <h4>The shown month</h4>
      <p>
        The month changes at once, and does not wait for a save that is pending. It is therefore not
        an action: <code>onMonthChange</code> is a{" "}
        <a href="/concepts/action-details#handlers">handler</a>, which you need only if you control
        the <code>month</code>.
      </p>
      <p>
        If you change <code>value</code> to a day of another month, the Calendar shows that month.
        While a save is pending, it waits for the end of the save. If the user has gone to another
        month in the meantime, the Calendar stays there.
      </p>
      <h4 id="today">Today</h4>
      <p>
        Today is marked, and its month shows first if there is neither a value nor a{" "}
        <code>defaultMonth</code>. In an app that renders only in the browser, there is nothing to
        do. A server does not know the day of the user, so pass <code>today</code> there. See{" "}
        <a href="/concepts/dates#today">Today on the server</a>.
      </p>

      <h3 id="loading-months">Months that load</h3>
      <p>
        Read the data of a month in a component inside <code>Calendar.Month</code>. It suspends
        until the data is there. You need no <code>{"<Suspense>"}</code>, because{" "}
        <code>Calendar.Month</code> is one.
      </p>
      <Example file="CalendarBooking.tsx" css="calendar.css">
        <CalendarBooking />
      </Example>
      <ul>
        <li>
          <strong>While a month loads, its days show as busy.</strong> The user can already move
          through them, and on to the next month. A busy day cannot be picked. Style{" "}
          <code>[data-busy]</code>.
        </li>
        <li>
          <strong>A month that is already loaded shows at once</strong>, without busy days. For
          this, keep one promise for each month, as in the example. To load a month before the user
          goes there, create its promise early.
        </li>
        <li>
          <strong>Other content for a busy day</strong> goes in <code>fallback</code>:{" "}
          <code>{"fallback={<Calendar.Days busy>{(date) => …}</Calendar.Days>}"}</code>.
        </li>
        <li>
          <strong>If a load fails</strong>, the error goes to the nearest Error Boundary. See the
          next section.
        </li>
      </ul>
      <h4 id="load-errors">If a load fails</h4>
      <p>
        Put an Error Boundary around your component inside the Month. In this example, the first
        load of every month but January fails.
      </p>
      <Example file="CalendarLoadError.tsx" css="calendar.css">
        <CalendarLoadError />
      </Example>
      <ul>
        <li>
          <strong>The boundary shows a table row</strong>, because it is inside a{" "}
          <code>{"<tbody>"}</code>.
        </li>
        <li>
          <strong>Retry removes the promise of the month</strong> from your cache. Otherwise{" "}
          <code>use()</code> throws the same error again. The focus moves from the button to the
          days that load.
        </li>
        <li>
          <strong>Each month has its own boundary</strong>, through the <code>key</code>. The user
          can go on to another month.
        </li>
      </ul>
      <Callout title="Your days are not checked against the data">
        <p>
          A day can be taken by someone else after the month has loaded. Check it on the server in
          your <code>valueChangeAction</code>, and throw, or call <code>details.reject()</code>.
        </p>
      </Callout>

      <h3 id="ranges">Ranges</h3>
      <p>
        With <code>selectionMode="range"</code>, the user picks the first and the last day, in any
        order. Your action runs once, after the second pick.
      </p>
      <Example file="CalendarRange.tsx" css="calendar.css">
        <CalendarRange />
      </Example>
      <ul>
        <li>
          <strong>The value is two days</strong>, <code>{"{ start, end }"}</code>, and both belong
          to the range. For one day, they are equal.
        </li>
        <li>
          <strong>Between the two picks</strong>, the Calendar shows the first day and a preview,
          not the saved range. Style <code>[data-range-preview]</code>. The user can change the
          month meanwhile. Escape drops the first pick. The <code>anchor</code> of the Root's state
          is the first pick, for a hint as in the example.
        </li>
        <li>
          <strong>Shift with a click, Enter or Space</strong> moves the end of the saved range in
          one step.
        </li>
        <li>
          <strong>A screen reader announces both picks.</strong> The text after the first one is
          English: for another language, pass <code>announce</code>.
        </li>
        <li>
          <strong>A range never goes over a disabled day that the user has seen.</strong> After the
          first pick, the days behind it are disabled too. The Calendar does not know a month that
          the user skipped, or that had not loaded, so check the whole range in your action.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>Calendar.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "selectionMode",
            type: '"single" | "range"',
            default: '"single"',
            description:
              "One day, or a [range](#ranges). In a range, `value`, `defaultValue`, the first argument of `valueChangeAction` and `details.previous` are `{ start, end }` or `null`. In the props, each of the two can be a string. Fixed at mount.",
          },
          {
            name: "value",
            type: "Temporal.PlainDate | string | null",
            description:
              "Controlled picked day. `null` means no day, and `undefined` means uncontrolled. A string must be an ISO date, such as `2027-01-15`. Another string throws.",
          },
          {
            name: "defaultValue",
            type: "Temporal.PlainDate | string | null",
            default: "null",
            description:
              "Initial day in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<Temporal.PlainDate | null, CalendarValueChangeDetails>",
            description:
              'Runs in the Root\'s transition when the user picks a day. If it rejects, the choice goes back, and the error goes to the [ActionErrorProvider](/concepts/action-errors). `details` is `{ reason, previous, event }`. `reason` is `"activate"` for the user and `"platform"` for a form reset. `previous` is the saved day. To call a Server Function, [send a string](/concepts/dates#server-functions). ' +
              ACTION_WAITS,
          },
          {
            name: "month",
            type: "Temporal.PlainYearMonth | string",
            description:
              "Controlled shown month, such as `2027-01`. Use it with `onMonthChange`, for example to add [a month and a year menu](#forms).",
          },
          {
            name: "defaultMonth",
            type: "Temporal.PlainYearMonth | string",
            default: "the month of the value, or else of today",
            description: "The month that shows first in uncontrolled mode.",
          },
          {
            name: "onMonthChange",
            type: "UrgentChangeHandler<Temporal.PlainYearMonth, CalendarMonthChangeDetails>",
            description:
              'Called when the shown month changes. Pass your setter. `details` is `{ reason, event }`. `reason` is `"activate"` for a key or a month button, and `"platform"` if the month follows a value that you changed.',
          },
          {
            name: "min",
            type: "Temporal.PlainDate | string",
            description:
              "The first day that can be picked. The days before it are disabled, and the keys stop at it.",
          },
          {
            name: "max",
            type: "Temporal.PlainDate | string",
            description:
              "The last day that can be picked. The days after it are disabled, and the keys stop at it.",
          },
          {
            name: "today",
            type: "Temporal.PlainDate | string",
            default: "the browser's today",
            description:
              "The day that is marked as today. Pass it if the page is server-rendered, or if the days belong to another time zone. See [Today on the server](/concepts/dates#today).",
          },
          {
            name: "locale",
            type: "string | readonly string[]",
            default: "the runtime's locale",
            description:
              "The language of the month, the weekdays and the names of the days. Pass it if the page is server-rendered. Every locale shows the Gregorian calendar. See [Locales](/concepts/direction-and-locales#locale).",
          },
          {
            name: "weekStartsOn",
            type: "1 | 2 | 3 | 4 | 5 | 6 | 7",
            default: "the locale's",
            description:
              "The first day of the week: `1` is Monday, `7` is Sunday. A server and a browser can disagree about a few locales, so pass it if the page is server-rendered and must be exact.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "No day can be picked, and nothing is submitted. The user can still read the days and change the month.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "No day can be picked, but the value is still submitted. The user can read the days and change the month.",
          },
          {
            name: "name",
            type: "string",
            description:
              "Submits the day as an ISO string, in a hidden input (see [Forms](#forms)). Without it, nothing is submitted. Not for a range.",
          },
          {
            name: "announce",
            type: "(range: { start, end }, state: CalendarRootRangeState) => string | null",
            default: '"Start: …. Choose the end date.", then the range',
            description:
              "For a range: what a screen reader announces after each of the two picks. `end` is `null` after the first one, and `start` and `end` are `Temporal.PlainDate` values. That text comes again when the keyboard focus returns to the days. Return `null` for silence.",
          },
          {
            name: "startName, endName",
            type: "string",
            description:
              "For a range, in place of `name`: each submits one of the two days as an ISO string.",
          },
          {
            name: "form",
            type: "string",
            description:
              "The `id` of the form that the hidden inputs belong to. Without a name, it has no effect.",
          },
          ...functionProps(
            "CalendarRootState",
            "The parts. The function form receives the optimistic value; must not suspend.",
          ),
          renderProp("div", "CalendarRootState"),
        ]}
      />
      <PartFacts
        state={
          "`CalendarRootState` is `{ value, pending, disabled, readOnly }`. `value` is the optimistic day, a `Temporal.PlainDate` or `null`. For a range it is `CalendarRootRangeState`: `value` is `{ start, end }` or `null`, and `anchor` is the first pick while the second is to come."
        }
        owned={
          "`role`, `aria-labelledby` (the Heading's id, merged with yours), `data-pending`, `data-disabled`, `data-readonly`."
        }
        note={
          "The value is not read from an enclosing `Field.Root`, and there is no `required`. Check a missing day in your form's action, or use a [DateField](/components/date-field#forms), which has both."
        }
      />

      <h4>
        <code>Calendar.Heading</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "format",
            type: "Intl.DateTimeFormatOptions",
            default: '{ month: "long", year: "numeric" }',
            description: "How the month is written.",
          },
          ...functionProps(
            "CalendarHeadingState",
            "Replaces the text. The function form receives the month.",
          ),
          renderProp("div", "CalendarHeadingState"),
        ]}
      />
      <PartFacts
        state={
          "`CalendarHeadingState` is `{ month }`, a `Temporal.PlainYearMonth`. It is `null` while the month is not known, and the function of `children` is not called then."
        }
        owned={"`id`."}
        note={
          "`aria-live` is `polite` and `aria-atomic` is `true` unless you set them. Without a Heading, give the Grid an `aria-label`. In development, a Grid without a name logs a warning."
        }
      />

      <h4>
        <code>Calendar.Previous</code>, <code>Calendar.Next</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false, and true at min or max",
            description:
              "The button does nothing. It is disabled by itself when no day of the next month is between `min` and `max`. It stays focusable, with `aria-disabled`.",
          },
          ...functionProps("CalendarPreviousState"),
          renderProp("button", "CalendarPreviousState"),
        ]}
      />
      <PartFacts
        state={"`CalendarPreviousState` and `CalendarNextState` are `{ disabled }`."}
        owned={"`type`, `disabled`, `aria-disabled`, `onClick`, `data-disabled`."}
        note={
          '`aria-label` is `"Previous month"` or `"Next month"` unless you set it. Translate it for other languages.'
        }
      />

      <h4>
        <code>Calendar.Grid</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "CalendarGridState",
            "The `Weekdays` and the `Month`. Without children, both render with their defaults.",
          ),
          renderProp("table", "CalendarGridState"),
        ]}
      />
      <PartFacts
        state={
          "`CalendarGridState` is `{ busy, pending, disabled, readOnly }`. `busy` is `true` while the days of the month load."
        }
        owned={
          "`role`, `tabIndex`, `aria-labelledby` (merged with yours), `aria-multiselectable`, `aria-busy`, `aria-disabled`, `aria-readonly`, `onKeyDown`, `data-pending`, `data-disabled`, `data-readonly`."
        }
      />

      <h4>
        <code>Calendar.Weekdays</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "format",
            type: '"narrow" | "short" | "long"',
            default: '"short"',
            description:
              "The length of the names. The `abbr` attribute has the whole name in every case.",
          },
          ...stylingProps("{}"),
          renderProp("thead", "{}"),
        ]}
      />

      <h4>
        <code>Calendar.Month</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "children",
            type: "ReactNode | ((state: CalendarMonthState) => ReactNode)",
            default: "<Calendar.Days />",
            description:
              "The `Calendar.Days`, or a function of the month that renders them. It may suspend ([Months that load](#loading-months)).",
          },
          {
            name: "fallback",
            type: "ReactNode",
            default: "<Calendar.Days busy />",
            description: "What shows while the month loads.",
          },
          {
            name: "transition",
            type: '"auto" | "none" | string | Record<string, string>',
            description:
              "Animates the change of the month with a view transition. Fixed at mount. See [Transition types](#transition-types).",
          },
          ...stylingProps("CalendarMonthState"),
          renderProp("tbody", "CalendarMonthState"),
        ]}
      />
      <PartFacts
        state={"`CalendarMonthState` is `{ month }`, a `Temporal.PlainYearMonth`."}
        owned={"`hidden`."}
        note={
          "While a month loads, its busy days are in a second `<tbody>`, and the first one is hidden. `className`, `style` and `render` apply to both, `ref` and `id` to the first."
        }
      />

      <h4>
        <code>Calendar.Days</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "children",
            type: "(date: Temporal.PlainDate) => ReactElement",
            default: "(date) => <Calendar.Day date={date} />",
            description: "Called for each day of the month. Returns its `Calendar.Day`.",
          },
          {
            name: "busy",
            type: "boolean",
            default: "false",
            description: "Every day is busy. For the `fallback` of a Month.",
          },
        ]}
      />
      <PartFacts
        state={"none."}
        owned={"none: it renders the rows of the weeks, and takes no other props."}
      />

      <h4>
        <code>Calendar.Day</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "date",
            type: "Temporal.PlainDate | string",
            description: "Required. The day that `Calendar.Days` gives to its function.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The day is never picked. It can still take the focus, so that a screen reader user hears that it is unavailable.",
          },
          {
            name: "busy",
            type: "boolean",
            default: "that of Calendar.Days",
            description: "As `disabled`, because the data of the day is loading.",
          },
          ...functionProps("CalendarDayState", "Content, by default the number of the day."),
          renderProp("td", "CalendarDayState"),
        ]}
      />
      <PartFacts
        state={
          "`CalendarDayState` is `{ date, selected, pending, disabled, busy, today, rangeStart, rangeEnd, rangePreview }`. `selected` is optimistic, and `true` for every day of a range. `pending` is `true` while an action runs that changes this day. `disabled` includes the Root's `disabled`, `min` and `max`, and, between the two picks of a range, the days behind a disabled one."
        }
        owned={
          "`tabIndex`, `aria-selected`, `aria-current`, `aria-disabled`, `onClick`, and the data attributes below."
        }
        note={
          "`aria-label` is the full date. If a day shows more than its number, such as a price, pass an `aria-label` with both."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-selected`",
            "Day",
            "The picked day, or each day of the picked range, optimistic. Between the two picks of a range, only the first pick.",
          ],
          [
            "`data-range-start`, `data-range-end`",
            "Day",
            "The first and the last day of a range, or of the preview.",
          ],
          [
            "`data-range-preview`",
            "Day",
            "Between the two picks: the day is in the range that the second pick would give.",
          ],
          ["`data-today`", "Day", "Today."],
          ["`data-weekend`", "Day", "A day of the weekend in the `locale`."],
          ["`data-busy`", "Day", "The data of the day is loading."],
          [
            "`data-disabled`",
            "Root, Grid, Day, Previous, Next",
            "On the Root and the Grid, the Root's `disabled`. On a Day, also its own `disabled`, a day outside `min` and `max`, or, between the two picks of a range, a day behind a disabled one. On a button, its own `disabled` or no month to go to.",
          ],
          [
            "`data-pending`",
            "Root, Grid, Day",
            "On the Root and the Grid, a `valueChangeAction` is running. On a Day, it is being picked or replaced.",
          ],
          ["`data-readonly`", "Root, Grid", "The Root's `readOnly`."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "Tab into the Grid",
            "Focuses the day that had the focus last, or else the picked day, or else today, or else the first day that can be picked.",
          ],
          ["Tab / Shift+Tab from a day", "Focus leaves the Grid."],
          [
            "ArrowLeft / ArrowRight",
            "Previous / next day, also into another month (swapped under `direction: rtl`).",
          ],
          ["ArrowUp / ArrowDown", "The same day of the previous / next week."],
          ["Home / End", "First / last day of the week."],
          [
            "PageUp / PageDown",
            "The same day of the previous / next month. In a shorter month, its last day.",
          ],
          ["Shift+PageUp / Shift+PageDown", "The same day of the previous / next year."],
          [
            "Any of these beyond `min` or `max`",
            "Focuses the first or last day that can be picked. From a day outside them, a key that leads further away does nothing.",
          ],
          ["Enter / Space", "Picks the focused day. Enter does not submit the form."],
          [
            "Shift+Enter / Shift+Space",
            "In a range, picks the end: from the first pick if there is one, or else from the saved start. Without either, it is the first pick.",
          ],
          [
            "Escape",
            "Between the two picks of a range, drops the first pick. A popup around the Calendar stays open then. Otherwise not handled.",
          ],
          [
            "Any of these with Alt, Ctrl or Meta, or already default-prevented",
            "Not handled: the key is the browser's.",
          ],
        ]}
      />
      <ul>
        <li>
          The focus stays in the Grid while months load. It is on the busy day first, and moves to
          the loaded day of the same date.
        </li>
        <li>Previous and Next keep the focus, also when they become disabled.</li>
        <li>
          A new month is announced by the Heading, which is an <code>aria-live</code> region.
        </li>
        <li>A rollback is silent, so show a message if a save fails.</li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-calendar`. A change of the month also has `fsui-calendar-next` or `fsui-calendar-prev`.\n\nWith `transition` on the Month, the days animate when the month changes. React waits for a running animation, so keep it short: a user who holds PageDown sees each month only after the animation of the one before."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The picked day shows at once, in `aria-selected` and `data-selected`. The new day and the one it replaces have `data-pending` until the action has settled. If the action rejects, the saved day is picked again, and the focus does not move. The month can change while a save is pending."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "`Calendar.Month` is a `<Suspense>` boundary: see [Months that load](#loading-months). The busy days are not a normal Suspense fallback, which React shows for at least 300 ms, so the loaded days show as soon as they are there. The exception is the first month of a page.\n\nThe Root, the Heading and the Grid must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'None. The library owns the picked day and the month. The exception is a form reset, which is dispatched with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has the month, the days with their names, the picked day and the hidden input, so a form submits the initial value. Days that load are busy first, and the loaded ones stream in. The user cannot pick a day or change the month yet.\n\nIf the server knows no month, its HTML has no days, and they appear after hydration. To avoid this, pass `today`, `defaultMonth` or a value."
        }
      />

      <h3 id="forms">Forms</h3>
      <Example file="CalendarForm.tsx" css="calendar.css">
        <CalendarForm />
      </Example>
      <ul>
        <li>
          <strong>
            <code>name</code>
          </strong>{" "}
          submits the day as an ISO string. If no day is picked, nothing is submitted.
        </li>
        <li>
          <strong>
            <code>startName</code> and <code>endName</code>
          </strong>{" "}
          submit the two days of a range. Between the two picks, they submit the saved range.
        </li>
        <li>
          <strong>A form reset</strong> is one dispatch with <code>{'reason: "platform"'}</code>. An
          uncontrolled Calendar returns to the latest <code>defaultValue</code> and shows its month.
        </li>
        <li>
          <strong>After a successful save</strong>, React resets the form, so the example goes back
          to 1 March. To keep the saved day, pass it as the new <code>defaultValue</code>, or use a
          controlled <code>value</code>.
        </li>
        <li>
          <strong>Put your month controls outside the form</strong>, as in the example. A form reset
          also changes a native <code>{"<select>"}</code> to its first option, and does not tell
          your state.
        </li>
        <li>
          <strong>A month and a year menu</strong> are your own controls. Control the{" "}
          <code>month</code>, and set it from them.
        </li>
        <li>
          A <code>disabled</code> Calendar is not submitted; a <code>readOnly</code> one is.
        </li>
      </ul>

      <h3 id="not-included">Not included</h3>
      <ul>
        <li>
          <strong>Several separate days</strong>, and a range that skips disabled days.
        </li>
        <li>
          <strong>A popup.</strong> Use a <a href="/components/date-picker">DatePicker</a>.
        </li>
        <li>
          <strong>Several months side by side</strong>, and the days of the neighbouring months.
        </li>
        <li>
          <strong>Calendars other than the Gregorian one.</strong> A Thai or Persian{" "}
          <code>locale</code> shows Gregorian years.
        </li>
      </ul>
    </DocPage>
  );
}
