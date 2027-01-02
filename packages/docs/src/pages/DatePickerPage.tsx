import { Callout } from "../components/Callout.js";
import { CodeBlock } from "../components/CodeBlock.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { Example } from "../components/Example.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { DatePickerDueDate } from "../examples/DatePickerDueDate.js";
import { DatePickerRange } from "../examples/DatePickerRange.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function DatePickerPage() {
  return (
    <DocPage
      title="DatePicker"
      description="A date field with a calendar in a popover: a typed and a picked day are one value and one action, a pick closes the calendar at once while the save goes on, and a failed save shows the saved day again."
    >
      <p className="page-intro">
        A DatePicker is a <a href="/components/date-field">DateField</a> with a button that opens a{" "}
        <a href="/components/calendar">Calendar</a>. The user types the date or picks it. Both are
        the same value, and call the same action.
      </p>
      <p>
        Dates are native <code>Temporal</code> values or ISO strings. On the server this needs Node
        26 or a polyfill. See <a href="/concepts/dates">Dates and Temporal</a>.
      </p>

      <Example file="DatePickerDueDate.tsx" css="date-picker.css">
        <DatePickerDueDate />
      </Example>

      <Callout title="DatePicker, DateField or Calendar">
        <p>
          Use a DatePicker for a date near today, where the weekday helps, such as a due date. For a
          date that the user knows, such as a date of birth, a{" "}
          <a href="/components/date-field">DateField</a> is enough. If the days are the main content
          of the page, use a <a href="/components/calendar">Calendar</a>, which is always visible.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Calendar } from "@funstack/ui/calendar";
import { DatePicker } from "@funstack/ui/date-picker";

<DatePicker.Root defaultValue="2027-09-05" valueChangeAction={(date) => saveDue(date?.toString() ?? null)}>
  <DatePicker.Label>Due date</DatePicker.Label>        {/* label */}
  <DatePicker.Format />                                {/* span: day/month/year */}
  <DatePicker.Input />                                 {/* input, and a hidden input type=date */}
  <DatePicker.Trigger><CalendarIcon /></DatePicker.Trigger>  {/* button */}
  <DatePicker.Value />                                 {/* span: Sunday, 5 September 2027 */}
  <DatePicker.Popup>                                   {/* div popover role=dialog */}
    <DatePicker.Calendar>                              {/* the Root of a Calendar */}
      <Calendar.Previous>‹</Calendar.Previous>
      <Calendar.Heading />
      <Calendar.Next>›</Calendar.Next>
      <Calendar.Grid />
    </DatePicker.Calendar>
  </DatePicker.Popup>
</DatePicker.Root>`}</CodeBlock>
      <p>
        Inside <code>DatePicker.Calendar</code>, use the parts of the{" "}
        <a href="/components/calendar">Calendar</a>. Inside a Field, use <code>Field.Label</code>{" "}
        instead of <code>DatePicker.Label</code>. The label also names the popup. The icon is yours.
      </p>

      <h3 id="how-it-works">How it works</h3>
      <ul>
        <li>
          <strong>The input is a DateField.</strong> Which texts are read as a date, what happens to
          a text that is not one, and what a form submits is on{" "}
          <a href="/components/date-field#how-it-works">the page of the DateField</a>.
        </li>
        <li>
          <strong>A pick</strong> calls <code>valueChangeAction</code> and closes the popup at once.
          The input shows the day, with <code>data-pending</code> until the action has settled. To
          keep the popup open, pass <code>{"closeOnPick={false}"}</code>.
        </li>
        <li>
          <strong>A pick of the day that is already the value</strong> closes the popup, and calls
          no action.
        </li>
        <li>
          <strong>Escape, a click outside, and focus that moves out</strong> close the popup, and
          the date stays as it was.
        </li>
        <li>
          <strong>The calendar opens at the month of the date</strong>, or at today's if the field
          is empty.
        </li>
      </ul>

      <h4 id="typed-text">A typed text and the calendar</h4>
      <ul>
        <li>
          <strong>The user types a date and opens the calendar.</strong> The date is saved first, as
          when the user leaves the field. The calendar opens on it, and does not wait for the save.
        </li>
        <li>
          <strong>The text is not a date, or not a valid one.</strong> The calendar opens on the
          saved day. The text and its error stay in the field.
        </li>
        <li>
          <strong>The user then picks a day.</strong> It replaces the text, and the error is gone.
        </li>
      </ul>

      <h4 id="a-save-that-fails">A save that fails</h4>
      <p>What the field shows depends on how the user gave the date:</p>
      <ul>
        <li>
          <strong>A picked day</strong>: the saved day shows again, and the popup stays closed. The
          user can pick again with two clicks.
        </li>
        <li>
          <strong>A typed date</strong> stays in the field, with <code>data-unsaved</code>, as in a{" "}
          <a href="/components/date-field#a-save-that-fails">DateField</a>.
        </li>
      </ul>
      <p>
        The error goes to the <a href="/concepts/action-errors">ActionErrorProvider</a> in both
        cases. If you know what is wrong, call <code>details.keepDraft(message)</code> instead of
        throwing. The date then stays in the field, typed or picked, and the message is the error of
        the Field.
      </p>

      <h4 id="days-that-cannot-be-picked">Days that cannot be picked</h4>
      <p>
        <code>min</code> and <code>max</code> hold for the input and the calendar. Other days, such
        as the ones that are booked, can load for each month:{" "}
        <a href="/components/calendar#loading-months">write them in the Calendar</a>. The input does
        not know them, because the user can type a day of a month that was never loaded. So also
        check the day where you save it, or in the <code>validate</code> of a Field.
      </p>

      <h3 id="ranges">Ranges</h3>
      <p>
        With <code>selectionMode="range"</code>, the field has two inputs, for the first and the
        last day. Both days are one value, and your action runs once for both.
      </p>
      <Example file="DatePickerRange.tsx" css="date-picker.css">
        <DatePickerRange />
      </Example>
      <ul>
        <li>
          <strong>Render two inputs</strong>, one with <code>range="start"</code> and one with{" "}
          <code>range="end"</code>, and name each with <code>aria-label</code>. The Label names both
          together. In a form, give the Root a <code>startName</code> and an <code>endName</code>.
          For errors and <code>validate</code>, see{" "}
          <a href="/components/date-field#range-in-a-field">A range in a Field</a>.
        </li>
        <li>
          <strong>The first pick</strong> shows in the first input. The second one calls{" "}
          <code>valueChangeAction</code> and closes the popup. The user can pick the two days in any
          order.
        </li>
        <li>
          <strong>One date alone is not saved</strong>, typed or picked. It stays in the field, with{" "}
          <code>data-unsaved</code>, also when the popup closes. When the user leaves the field, the
          empty input has the browser's error for a required field. A form is not submitted. A new
          controlled <code>value</code> replaces it when the user is not in the field and the popup
          is closed, so your Clear button works for it too.
        </li>
        <li>
          <strong>A typed first day is the first pick.</strong> If the user then opens the calendar,
          one pick is enough.
        </li>
        <li>
          <strong>Escape brings the saved dates back</strong>, in the calendar and in the inputs. In
          the calendar, the next Escape closes the popup.
        </li>
        <li>
          <strong>If a save fails while the user types in the other input</strong>, the two dates on
          screen stay, and both are saved together next. Otherwise it is as{" "}
          <a href="#a-save-that-fails">for one day</a>.
        </li>
        <li>
          <strong>A typed last day before the first one</strong> is an error, from the browser. The
          two are not exchanged.
        </li>
        <li>
          <strong>Disabled days and the preview</strong> are as in a{" "}
          <a href="/components/calendar#ranges">Calendar</a>. Typed dates can go over a disabled
          day, so check the whole range in your action.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>DatePicker.Root</code>
      </h4>
      <p>
        The Root also takes every prop of <a href="/components/date-field#props">DateField.Root</a>:{" "}
        <code>value</code>, <code>defaultValue</code>, <code>min</code>, <code>max</code>,{" "}
        <code>today</code>, <code>locale</code>, <code>format</code>, <code>announce</code>,{" "}
        <code>name</code>, <code>form</code>, <code>required</code>, <code>disabled</code> and{" "}
        <code>readOnly</code>. The calendar uses them too.
      </p>
      <PropsTable
        rows={[
          {
            name: "selectionMode",
            type: '"single" | "range"',
            default: '"single"',
            description:
              "One day, or a [range](#ranges). In a range, the props of the value are those of a [DateField with a range](/components/date-field#ranges). Fixed at mount.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<Temporal.PlainDate | null, DatePickerValueChangeDetails>",
            description:
              "Called when the user has typed or picked another day, and for a form reset. Runs in the Root's transition, and the field shows the new day with `data-pending` until the action has settled. `null` is an emptied field. See [A save that fails](#a-save-that-fails). " +
              ACTION_WAITS +
              " A Server Function gets a string: [wrap it](/concepts/dates#server-functions).",
          },
          {
            name: "closeOnPick",
            type: "boolean",
            default: "true",
            description:
              "With `false`, the popup stays open after a pick (in a range, after the second one), and the picked day has `data-pending` in the calendar.",
          },
          {
            name: "weekStartsOn",
            type: "1 | 2 | 3 | 4 | 5 | 6 | 7",
            default: "the locale's",
            description: "The first day of the week in the calendar. `1` is Monday.",
          },
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state of the popup. Pass `openChangeAction={setOpen}` with it.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "false",
            description:
              "Initial open state in uncontrolled mode. The popup opens after hydration.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, DatePickerOpenChangeDetails>",
            description:
              'Asked before the Trigger or Alt+ArrowDown opens the popup, and before the Trigger closes it: `details.kind` is `"request"`, and the popup waits for it. Also told when the popup has closed by a pick or a dismissal: `details.kind` is then `"fact"`, and nothing waits ([one callback](/concepts/browser-owned-state#controlled-open)). `details.reason` is `"activate"` for the Trigger, the key and a pick, and `"dismiss"` for Escape, a click outside and focus that moves out.',
          },
          ...functionProps("DatePickerState", "The parts. The function form receives the state."),
          renderProp("div", "DatePickerState"),
        ]}
      />
      <PartFacts
        state={
          "`DatePickerState` is the `DateFieldState` of a [DateField](/components/date-field#props). It does not have the open state."
        }
        owned={
          "`data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`, and `data-invalid` inside a Field."
        }
        note={
          "The details of `valueChangeAction` are those of a DateField. For a pick, `event` is the `click` or the `keydown`, and for a text that was typed before the calendar was opened, the event that opened it. The popup is placed at the Root, so do not stretch the Root over the page."
        }
      />

      <h4>
        <code>DatePicker.Label</code>, <code>Input</code>, <code>Format</code>, <code>Value</code>
      </h4>
      <p>
        These are the parts of the <a href="/components/date-field#props">DateField</a>, with the
        same props. Two things are different: the <code>id</code> of the Label is the library's,
        because it names the popup, and Alt+ArrowDown in the Input opens the calendar.
      </p>

      <h4>
        <code>DatePicker.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "aria-label",
            type: "string",
            default: '"Choose date"',
            description:
              'The name of the button, for a button that shows only an icon. Pass your own in another language. The label of the field follows it, as in "Choose date Due date".',
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`. The Trigger is also disabled while the DatePicker is disabled or read-only.",
          },
          ...functionProps("DatePickerTriggerState"),
          renderProp("button", "DatePickerTriggerState"),
        ]}
      />
      <PartFacts
        state={
          "`DatePickerTriggerState` is `{ open, pending, disabled }`. `pending` is `true` while the popup is about to open and while a date is being saved."
        }
        owned={
          "`type`, `disabled`, `aria-disabled`, `popoverTarget`, `aria-expanded`, `onClick`, `data-open`, `data-pending`, `data-disabled`, as for a [Popover.Trigger](/components/popover#props)."
        }
      />

      <h4>
        <code>DatePicker.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "side",
            type: '"top" | "bottom" | "left" | "right" | "inline-start" | "inline-end" | null',
            default: '"bottom"',
            description:
              "The side of the Root. The browser flips it when the popup does not fit. With `null`, your CSS places the popup.",
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"start"',
            description: "The alignment along the side.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              "With `true`, the calendar stays mounted while the popup is closed, in a hidden `<Activity>`. It then opens again at the month that the user last looked at, or at the month of a date that was typed since.",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the popup. It animates what the Trigger opens and closes. A pick, Escape and a click outside close the popup without it: [animate these with CSS](/components/popover#styling).",
          },
          ...functionProps("DatePickerPopupState"),
          renderProp(
            "div",
            "DatePickerPopupState",
            "The element must not take the focus by itself, so no `<dialog>`.",
          ),
        ]}
      />
      <PartFacts
        state={"`DatePickerPopupState` is `{ open, side, align }`."}
        owned={
          "`id`, `popover`, `aria-labelledby` while there is a label (your own ids are kept), and `data-side` and `data-align`, unless `side` is `null`."
        }
        note={
          "`role` is `dialog`, and can be replaced. An `aria-label` of yours names the popup instead of the label."
        }
      />

      <h4>
        <code>DatePicker.Calendar</code>
      </h4>
      <p>
        The Root of a <a href="/components/calendar#props">Calendar</a>. Its date, limits, language
        and first day of the week come from <code>DatePicker.Root</code>.
      </p>
      <PropsTable
        rows={[
          {
            name: "month, defaultMonth, onMonthChange",
            type: "MonthLike, MonthLike, (month, details) => void",
            description: "The shown month, as in a Calendar.",
          },
          {
            name: "announce",
            type: "(range: { start: Temporal.PlainDate; end: Temporal.PlainDate | null }, state) => string | null",
            default: '"Start: Sunday, January 10, 2027. Choose the end date."',
            description:
              "For a range: the text that a screen reader hears after the first pick. `end` is always `null`. Only the date follows the `locale`, so pass your own text in another language. `null` announces nothing. The whole range is announced by the `announce` of the Root.",
          },
          ...stylingProps("DatePickerCalendarState"),
          renderProp("div", "DatePickerCalendarState"),
        ]}
      />
      <PartFacts
        state={"`DatePickerCalendarState` is the `CalendarRootState` of a Calendar."}
        owned={"those of `Calendar.Root`."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <p>
        The Root, Label, Input and Value have those of a{" "}
        <a href="/components/date-field#data-attributes">DateField</a>, and the parts of the
        calendar have those of a <a href="/components/calendar#data-attributes">Calendar</a>. These
        are added:
      </p>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-open`", "Trigger", "The popup is open, or about to open."],
          ["`data-pending`", "Trigger", "The popup is about to open, or a date is being saved."],
          ["`data-disabled`", "Trigger", "Disabled."],
          ["`data-side`, `data-align`", "Popup", "Where the browser has placed the popup."],
          ["`:popover-open`", "Popup", "The popup is open."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          ["Alt+ArrowDown", "Input", "Opens the calendar."],
          ["Enter / Escape", "Input", "Saves the text, or drops it, as in a DateField."],
          ["Enter / Space", "Trigger", "Opens and closes the calendar."],
          [
            "Any arrow key / Home / End / PageUp / PageDown",
            "a day",
            "Moves between the days, as in a [Calendar](/components/calendar#keyboard-and-aria).",
          ],
          ["Enter / Space", "a day", "Picks the day."],
          [
            "Tab",
            "Popup",
            "Moves through the calendar, and then out of the popup, which closes it.",
          ],
          ["Escape", "Popup", "Closes the popup."],
        ]}
      />
      <ul>
        <li>
          <strong>When the calendar opens</strong>, the focus moves to the chosen day, or to today
          if there is none.
        </li>
        <li>
          <strong>When it closes</strong>, the focus goes back to the input if the user opened the
          calendar from there, and to the Trigger in every other case. After a click on another
          control, the focus stays there.
        </li>
        <li>
          <strong>After a pick</strong>, a screen reader hears the date in words, as after a typed
          date. To change or silence this, use <code>announce</code>.
        </li>
        <li>
          The Popup is a <code>dialog</code> that is not modal: the page behind it can be used. The
          Trigger has <code>aria-haspopup="dialog"</code>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-date-picker`, with `fsui-date-picker-open` or `fsui-date-picker-close` when the Trigger opens or closes the popup. A change of the month has the types of a [Calendar](/components/calendar#transition-types)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The new day shows at once, in the input and in the calendar. `data-pending` stays until the action has settled. The popup does not wait for the save, neither when it opens nor when a pick closes it."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "The days of a month can suspend inside `Calendar.Month`, as in a [Calendar](/components/calendar#suspense): the popup opens at once, and the days are busy until they have loaded. If other content of the Popup suspends, the popup opens when it is ready."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'Escape and a click outside close the popup in the browser. `openChangeAction` is told, with `details.kind: "fact"`. A pick is told in the same way.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The input works as that of a [DateField](/components/date-field#before-hydration). The Trigger opens an empty popup, which gets its calendar at hydration. A popup that was opened in this way stays open."
        }
      />

      <h3 id="forms">Forms</h3>
      <p>
        The form submits the ISO date of the input, as for a{" "}
        <a href="/components/date-field#forms">DateField</a>: pass a <code>name</code>, or put the
        DatePicker in a Field with one. A picked day is in the form at once, also while it is being
        saved. A form reset works as for a DateField too: it drops a text that was not saved, and
        calls <code>valueChangeAction</code>, also for a <code>required</code> field that becomes
        empty.
      </p>

      <h3 id="not-included">Not included</h3>
      <ul>
        <li>
          <strong>Buttons for fixed dates</strong>, such as "next week". You can put your own next
          to the field, with a controlled <code>value</code>.
        </li>
        <li>
          <strong>Typing while the calendar is open.</strong> A click on the input closes the
          calendar.
        </li>
        <li>
          <strong>The date picker of the phone.</strong> For that, use a native{" "}
          <code>{'<input type="date">'}</code>.
        </li>
        <li>
          <strong>A time.</strong>
        </li>
      </ul>
    </DocPage>
  );
}
