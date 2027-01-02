import { Callout } from "../components/Callout.js";
import { CodeBlock } from "../components/CodeBlock.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { Example } from "../components/Example.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { DateFieldDueDate } from "../examples/DateFieldDueDate.js";
import { DateFieldForm } from "../examples/DateFieldForm.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function DateFieldPage() {
  return (
    <DocPage
      title="DateField"
      description="A text field for a date: typed the way the user's locale writes it, read on blur or Enter without guessing, shown again in words, posted as an ISO date through a hidden native date input, with required, min and max."
    >
      <p className="page-intro">
        A DateField is a text field for a date. The user types the date the way they write it, such
        as <code>5/9/27</code> or <code>5 Sep 2027</code>. A form submits an ISO date, such as{" "}
        <code>2027-09-05</code>.
      </p>
      <p>
        <code>DateField.Input</code> renders <strong>two inputs</strong>. The visible one is a text
        input, which shows the formatted date. After it comes a hidden{" "}
        <code>{'<input type="date">'}</code>, which has the <code>name</code>, <code>min</code>,{" "}
        <code>max</code> and <code>required</code>, and which the form submits.
      </p>
      <p>
        Dates are native <code>Temporal</code> values or ISO strings. On the server this needs Node
        26 or a polyfill. See <a href="/concepts/dates">Dates and Temporal</a>.
      </p>

      <Example file="DateFieldDueDate.tsx" css="date-field.css">
        <DateFieldDueDate />
      </Example>

      <Callout title="DateField, Calendar or a native date input">
        <p>
          Use a DateField for a date that the user knows, such as a date of birth. Use a{" "}
          <a href="/components/calendar">Calendar</a> if the user has to see the days, for example
          which ones are free.
        </p>
        <p>
          A native <code>{'<input type="date">'}</code> works without JavaScript, and opens the date
          picker of the browser. It does not save by itself, and it uses the format of the browser,
          not the one of your page.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { DateField } from "@funstack/ui/date-field";

<DateField.Root defaultValue="2027-09-05" valueChangeAction={(date) => saveDue(date?.toString() ?? null)}>
  <DateField.Label>Due date</DateField.Label>   {/* label */}
  <DateField.Format />                          {/* span: day/month/year */}
  <DateField.Input />                           {/* input, and a hidden input type=date */}
  <DateField.Value />                           {/* span: Sunday, 5 September 2027 */}
</DateField.Root>`}</CodeBlock>
      <p>
        Inside a Field, use <code>Field.Label</code> instead of <code>DateField.Label</code>. Only
        the Input is required.
      </p>

      <h3 id="how-it-works">How it works</h3>
      <ul>
        <li>
          <strong>The text is read when the user leaves the field or presses Enter</strong>, not
          with every key. Until then it is a <strong>draft</strong>, and nothing is called.
        </li>
        <li>
          <strong>A new date</strong> calls <code>valueChangeAction</code> once. The field shows the
          date in its own format at once, with <code>data-pending</code> until the action has
          settled. An empty field gives <code>null</code>.
        </li>
        <li>
          <strong>The same date</strong>, typed in another way, is only formatted again.
        </li>
        <li>
          <strong>A text that is not a date</strong> stays in the field, with an error. See{" "}
          <a href="#not-a-date">A text that is not a date</a>.
        </li>
      </ul>

      <h4 id="what-is-read">What is read as a date</h4>
      <p>
        The order of day and month is the one of the <code>locale</code>. The same text can
        therefore be two different days. This table shows what each locale reads. The two-digit
        years are read on 1 January 2027.
      </p>
      <Table
        head={["The user types", "en-US", "en-GB", "ja-JP"]}
        rows={[
          [
            "`05/09/2026`, `5.9.2026`, `5-9-2026`, `5 9 2026`",
            "9 May",
            "5 September",
            "Not a date",
          ],
          ["`05092026`", "9 May", "5 September", "Not a date"],
          ["`13/05/2026`", "Not a date", "13 May", "Not a date"],
          ["`5/9/26`", "9 May 2026", "5 September 2026", "Not a date"],
          ["`5/9/65`", "9 May 1965", "5 September 1965", "Not a date"],
          ["`26/9/5`", "Not a date", "Not a date", "5 September 2026"],
          ["`2026-09-05`, `2026/9/5`, `20260905`", "5 September", "5 September", "5 September"],
          ["`2026年9月5日`, `２０２６／９／５`", "5 September", "5 September", "5 September"],
          [
            "`5 Sep 2026`, `September 5th, 2026`, `Sat 5 Sep 2026`",
            "5 September",
            "5 September",
            "Not a date",
          ],
        ]}
      />
      <p>These are not dates in any of the three locales:</p>
      <Table
        head={["The user types", "Why it is refused"]}
        rows={[
          ["`31/02/2026`", "The day does not exist. It is never moved to another day."],
          ["`5/9/206`, `5/9/20266`", "A year has four digits, or two."],
          ["`5/9/0206`", "A year before 1000 is a slip, unless `min` allows it."],
          ["`2005031`, `050920266`", "Without separators, a date has eight digits, or six."],
          ["`Fri 5 Sep 2026`", "That day is a Saturday."],
          ["`5 septembre 2026`", "The name of the month is not in the language of the `locale`."],
          ["`9/5`, `5 Sep`", "There is no year."],
          ["`tomorrow`", "Only the names of months and weekdays are read."],
          [
            "`令和8年9月5日`, `30年9月5日`",
            "Era years are not read. Before 年, a year has four digits.",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>The year first</strong> always means year, month, day, also without separators:{" "}
          <code>20050312</code> is 12 March 2005 in every locale.
        </li>
        <li>
          <strong>A name of a month</strong> is read in the language of the <code>locale</code>. It
          can be short, with at least three letters that fit only one month, and the accents can be
          left out.
        </li>
        <li>
          <strong>A weekday</strong> can be there, but it must be the right one.
        </li>
        <li>
          <strong>Digits of other scripts</strong>, such as Arabic ones, are read in every locale.
        </li>
        <li>
          <strong>A two-digit year</strong> is at most 80 years ago or 19 years from now. If that is
          after <code>max</code>, it is a century earlier. For a date of birth, pass{" "}
          <code>{"max={today}"}</code>: then <code>30</code> is 1930.
        </li>
        <li>
          <strong>Six digits</strong> have a two-digit year: <code>050926</code>. They are refused
          when they can also be a month and a year. In <code>en-US</code>, <code>092026</code> is 20
          September 2026 or September 2026.
        </li>
        <li>
          <strong>A year before 1000</strong> is refused, unless you pass a <code>min</code> in such
          a year. The user then types <code>0206</code> for the year 206.
        </li>
      </ul>

      <h4 id="show-the-format">Show the format, and what was understood</h4>
      <p>
        The library cannot know whether <code>05/09</code> is the day that the user meant. So show
        the format before the user types, and the date in words after it:
      </p>
      <ul>
        <li>
          <strong>
            <code>DateField.Format</code>
          </strong>{" "}
          shows the expected format in the words of the locale: <code>day/month/year</code>,{" "}
          <code>Tag.Monat.Jahr</code> or <code>年/月/日</code>. With <code>example</code>, it shows
          a day instead. Use a day after the 12th, such as <code>31/12/2026</code>, which shows the
          order without a word. A screen reader reads it as the description of the input. Do not use
          a placeholder for this: it is gone when the user starts to type.
        </li>
        <li>
          <strong>
            <code>DateField.Value</code>
          </strong>{" "}
          shows the date in words, also while the user types. It is the only text on screen that
          tells 5 September from 9 May. It is empty while the text is not a date, or not yet.
        </li>
        <li>
          <strong>A screen reader</strong> hears the date in words after the user has typed it. To
          change or silence this, use <code>announce</code>.
        </li>
      </ul>

      <h4 id="not-a-date">A text that is not a date</h4>
      <p>
        The text stays as the user typed it, with <code>data-unsaved</code>. The user can correct
        it, and Escape brings the saved date back. <code>valueChangeAction</code> is not called.
      </p>
      <ul>
        <li>
          <strong>The error</strong> is the browser's own message for a wrong format, in the
          language of the browser, followed by the text of the Format. For example: "Please match
          the requested format: day/month/year". For your own words, use the function{" "}
          <code>children</code> of <a href="/components/field#props">Field.Error</a>:{" "}
          <code>validity.badInput</code> is <code>true</code> for such a text.
        </li>
        <li>
          <strong>A form is not submitted</strong> while the field holds such a text. See{" "}
          <a href="#forms">Forms</a>.
        </li>
        <li>
          <strong>Put the DateField in a Field</strong> with a <code>Field.Error</code>, so that the
          user sees the error. Outside a Field, the browser shows it only when a form is submitted.
        </li>
      </ul>
      <p>
        A date that is not valid stays in the same way, with its own error: one outside{" "}
        <code>min</code> and <code>max</code>, an empty field that is <code>required</code>, or one
        that the <code>validate</code> of a Field rejects. If it becomes valid later, for example
        because <code>max</code> changes, it is saved then.
      </p>
      <p>
        If you change a controlled <code>value</code> after the user has left the field, for example
        with a Clear button, the new value replaces such a text, and also one date of a range that
        was entered alone. While the user is in the field, their text stays. See{" "}
        <a href="/components/text-field#a-value-that-changes">A value that changes</a>.
      </p>

      <h4 id="a-save-that-fails">A save that fails</h4>
      <p>
        If <code>valueChangeAction</code> throws or calls <code>details.keepDraft()</code>, the date
        that the user typed stays on screen, with <code>data-unsaved</code>. Enter tries again, and
        Escape gives up. Inside a Field, <code>details.keepDraft(message)</code> makes the message
        the error of the field. <code>details.reject()</code> shows the saved date again. Only a
        throw goes to the <a href="/concepts/action-errors">ActionErrorProvider</a>.
      </p>

      <h3 id="ranges">Ranges</h3>
      <p>
        With <code>selectionMode="range"</code>, the field has two inputs, and its value is two
        days. Your action runs once for both.
      </p>
      <CodeBlock>{`<DateField.Root
  selectionMode="range"
  startName="from"
  endName="to"
  valueChangeAction={(range) =>
    saveStay(range && { from: range.start.toString(), to: range.end.toString() })
  }
>
  <DateField.Label>Your stay</DateField.Label>
  <DateField.Input range="start" aria-label="First night" />
  <DateField.Input range="end" aria-label="Last night" />
</DateField.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Every input reads its own text</strong>, as described above. The action runs when
          both hold a date and the range has changed, or with <code>null</code> when both are empty.
        </li>
        <li>
          <strong>One date alone is not saved.</strong> It stays in the field with{" "}
          <code>data-unsaved</code>. The empty input has the browser's error for a required field,
          and a form is not submitted. A form with <code>noValidate</code> is: it then sends the one
          date, and an empty text for the other.
        </li>
        <li>
          <strong>A last day before the first one</strong> is the browser's error for{" "}
          <code>min</code>. The two are not exchanged.
        </li>
        <li>
          <strong>No error shows while the user goes from one input to the other.</strong> It shows
          when the focus leaves the field, or when a form is submitted.
        </li>
      </ul>
      <p>
        To pick the two days in a calendar, use a{" "}
        <a href="/components/date-picker#ranges">DatePicker with a range</a>.
      </p>
      <h4 id="range-in-a-field">A range in a Field</h4>
      <p>
        One <a href="/components/field">Field</a> goes around both inputs. These rules are the same
        for a DatePicker:
      </p>
      <ul>
        <li>
          <strong>
            Do not give the Field a <code>name</code>.
          </strong>{" "}
          The names are the <code>startName</code> and the <code>endName</code> of the Root.
        </li>
        <li>
          <strong>Return a server error under one of these two names</strong>, as in{" "}
          <code>{'{ errors: { from: "These nights are taken." } }'}</code>. The Field shows it, and
          the focus moves to that input.
        </li>
        <li>
          <strong>
            <code>validate</code> gets both days in one string
          </strong>
          , such as <code>2027-01-10/2027-01-14</code>. It does not run for one date alone.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>DateField.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "selectionMode",
            type: '"single" | "range"',
            default: '"single"',
            description:
              "One day, or a [range](#ranges). In a range, `value`, `defaultValue`, the first argument of `valueChangeAction` and of `announce`, and `details.previous` are `{ start, end }` or `null`. In the props, each of the two can be a string. Fixed at mount.",
          },
          {
            name: "value",
            type: "DateLike | null",
            description:
              'Controlled date: a `Temporal.PlainDate` or a string such as `"2027-09-05"`. `null` is an empty field. A string that is not a date throws an error.',
          },
          {
            name: "defaultValue",
            type: "DateLike | null",
            default: "null",
            description:
              "Initial date in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<Temporal.PlainDate | null, DateFieldValueChangeDetails>",
            description:
              "Called when the user has typed another date, and for a form reset. Runs in the Root's transition, and the field shows the new date with `data-pending` until the action has settled. Never called for a text that is not a date, or for a date of the user's that is not valid. See [A save that fails](#a-save-that-fails). " +
              ACTION_WAITS +
              " A Server Function gets a string: [wrap it](/concepts/dates#server-functions). The event log has an entry for each call, [without the date](/concepts/event-log#privacy).",
          },
          {
            name: "min, max",
            type: "DateLike",
            description:
              "The first and the last valid day. The browser writes the error, with the day in its own format. Set `min` in a field for recent dates: a slip such as 1926 for 2026 is a date too.",
          },
          {
            name: "today",
            type: "DateLike",
            default: "the browser's day",
            description: "Only decides the century of a two-digit year.",
          },
          {
            name: "locale",
            type: "string | readonly string[]",
            default: "runtime locale",
            description:
              "The language of every text, and the order of day and month that is read. Pass it if the page is server-rendered. Every locale shows the Gregorian calendar. See [Locales](/concepts/direction-and-locales#locale).",
          },
          {
            name: "format",
            type: "Intl.DateTimeFormatOptions",
            default: '{ year: "numeric", month: "2-digit", day: "2-digit" }',
            description:
              "How the input shows the date. The field can read every format that shows the day, the month and the whole year. Another one logs an error in development.",
          },
          {
            name: "announce",
            type: "(date: Temporal.PlainDate, state: DateFieldState) => string | null",
            default: "the date in words",
            description:
              "Returns the text that a screen reader hears after the user has typed a date. `null` announces nothing.",
          },
          {
            name: "name, form",
            type: "string",
            description:
              'Native, on the hidden input. The form submits the ISO date, or `""` for an empty field. Inside a Field, the default `name` is the Field\'s.',
          },
          {
            name: "startName, endName",
            type: "string",
            description:
              "For a range, instead of `name`: the names of the first and the last day in the form.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "The field must not be empty. The `required` of the enclosing Field has the same effect.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`, or the enclosing `Field.Root`'s; never dispatches. A disabled DateField is not submitted.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "Native `readonly`, or the enclosing `Field.Root`'s. The user can focus the field but not edit it, and the date is submitted. It is not validated.",
          },
          ...functionProps("DateFieldState", "The parts. The function form receives the state."),
          renderProp("div", "DateFieldState"),
        ]}
      />
      <PartFacts
        state={
          "In a range, the Root has a `DateFieldRootRangeState`, without `text`. `DateFieldState` is `{ value, text, pending, unsaved, disabled, readOnly, required, invalid }`. `value` is the current date (optimistic), a `Temporal.PlainDate` or `null`. `text` is the text on screen. `unsaved` is `true` while the field shows a text that was not saved. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field. The type is also exported for each part, as `DateFieldRootState` and so on."
        }
        owned={
          "`data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`, and `data-invalid` inside a Field."
        }
        note={
          'The details of `valueChangeAction` are `{ reason, event, previous, valid }` (`DateFieldValueChangeDetails`). `reason` is `"activate"` for a typed date. It is `"platform"` for a form reset and for a date typed before hydration. `previous` is the saved date before this change, or `null`. `valid` is `false` only for a form reset to a date that is not valid, such as an empty `required` field.'
        }
      />

      <h4>
        <code>DateField.Label</code>
      </h4>
      <PropsTable
        rows={[...functionProps("DateFieldState"), renderProp("label", "DateFieldState")]}
      />
      <PartFacts
        state={"`DateFieldState`."}
        owned={
          "`htmlFor` (in a range `id`), `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`."
        }
        note={"Must stay a `<label>`."}
      />

      <h4>
        <code>DateField.Input</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "range",
            type: '"start" | "end"',
            description: "For a [range](#ranges), and required there: the day that this input has.",
          },
          {
            name: "hiddenInputRef",
            type: "Ref<HTMLInputElement>",
            description: 'A ref to the hidden `<input type="date">`. `ref` is the visible input.',
          },
          {
            name: "autoComplete, autoCorrect, spellCheck, aria-required",
            type: "string, string, boolean, boolean",
            default: '"off", "off", false, required',
            description:
              'Defaults that you can replace, for example with `autoComplete="bday"` for a date of birth.',
          },
          ...stylingProps("DateFieldState"),
          renderProp("input", "DateFieldState"),
        ]}
      />
      <PartFacts
        state={"`DateFieldState`."}
        owned={
          "On the visible input: `id`, `type`, `value`, `disabled`, `readOnly`, `onChange`, `onKeyDown`, `onBlur`, `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`, `data-locale`, and `aria-describedby` while a Format is mounted (your own ids are kept). Inside a Field also `aria-invalid`, `aria-describedby` and `data-invalid`. `name`, `min`, `max` and `required` are props of the Root."
        }
        note={
          'Other input props pass through. No `inputMode` is set, because the number keyboard of a phone may have no key for the separator. If you set `inputMode="numeric"`, the user can still type a date with digits only, such as `05092027`. A `render` element may have the type `text`, `search` or `tel`. A field without an accessible name logs a warning in development.'
        }
      />

      <h4>
        <code>DateField.Format</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "example",
            type: "DateLike",
            description:
              "Shows this day in the format of the field, instead of the names of its parts.",
          },
          ...stylingProps("DateFieldState"),
          {
            name: "children",
            type: "ReactNode | (({ text }: { text: string }) => ReactNode)",
            default: "the format as text",
            description: "Content, or a function of the text, for your own words around it.",
          },
          renderProp("span", "DateFieldState"),
        ]}
      />
      <PartFacts state={"`DateFieldState`."} owned={"`id`."} />

      <h4>
        <code>DateField.Value</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "range",
            type: '"start" | "end"',
            default: '"start"',
            description: "For a [range](#ranges): the day to show.",
          },
          {
            name: "format",
            type: "Intl.DateTimeFormatOptions",
            default: '{ dateStyle: "full" }',
            description: "How the date is written.",
          },
          ...stylingProps("DateFieldState"),
          {
            name: "children",
            type: "ReactNode | (({ date, text }: { date: Temporal.PlainDate; text: string }) => ReactNode)",
            default: "the date as text",
            description:
              "Content, or a function of the date. Nothing is rendered while the text on screen is not a date.",
          },
          renderProp("span", "DateFieldState"),
        ]}
      />
      <PartFacts
        state={"`DateFieldState`."}
        owned={"`data-pending`."}
        note={
          "It shows the current date, not the draft. It is not a live region, because the field announces the date itself."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-pending`", "Root, Label, Input, Value", "A `valueChangeAction` is running."],
          [
            "`data-unsaved`",
            "Root, Input",
            "The field shows a text that was not saved: it is not a date, the date was not valid, or the save failed. It stays while the user types on. Only for styling: tell the user in words as well.",
          ],
          ["`data-disabled`", "Root, Label, Input", "Disabled."],
          ["`data-locale`", "Input", "The locale of the text. Used at hydration, not for styling."],
          ["`data-readonly`", "Root, Label, Input", "The `readOnly` of the Root, or the Field's."],
          ["`data-invalid`", "Root, Label, Input", "Inside a Field that shows an error."],
          [
            "`:user-invalid`, `:read-only`, `:disabled`",
            "the visible input",
            "The platform's own states.",
          ],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "Enter",
            "Reads the text. In a form, the browser then submits the form with the new date.",
          ],
          [
            "Escape",
            "Shows the saved date again, if the text is another one. A dialog around the field then stays open.",
          ],
          ["ArrowUp / ArrowDown", "Not handled. They do not change the date."],
          ["Enter / Escape in an input method", "Not handled: the key belongs to the composition."],
        ]}
      />
      <ul>
        <li>
          The visible input is a plain text field. Its description is the Format, and inside a Field
          also the description and the error of the Field.
        </li>
        <li>The hidden input cannot be focused, and a screen reader does not see it.</li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-date-field`. The parts have no `<ViewTransition>` of their own; the type is for one around your own content."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The new date shows at once, in the Input and the Value. `data-pending` stays until the action has settled. If the action fails, both keep the new date, with `data-unsaved` on the Root and the Input. After `details.reject()`, both go back. `state.value` is the saved date in both cases."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "The parts must not suspend. Content that depends on the date can, if it reads your state."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'None. The library owns the date and the draft. The exception is a form reset, which is dispatched with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The server HTML has the formatted date, the Format, the Value and the hidden input. The user can type, but a form submits the initial date. At hydration, a typed text is read in the locale of the server, which the user saw, and `valueChangeAction` is called with `reason: "platform"`. If the user is still typing, it is read on blur or Enter as usual.'
        }
      />

      <h3 id="forms">Forms</h3>
      <p>
        <strong>The form submits the date that the field shows, or it is not submitted.</strong>{" "}
        This is also true while the user is typing, for example when Ctrl+S or an autosave calls{" "}
        <code>requestSubmit()</code>:
      </p>
      <ul>
        <li>
          A text that is a date is submitted, and <code>valueChangeAction</code> is called for it.
          The text stays as it was typed until the user leaves the field. This can be a date on the
          way to another one: the user types <code>2026/9/15</code> and passes <code>2026/9/1</code>
          . So do not save at every key. Save when the user leaves the field, or after a pause.
        </li>
        <li>
          A text that is not a date, or not yet, blocks the form. A two-digit year blocks it,
          without an error at first, until the user leaves the field or presses Enter, because{" "}
          <code>5/9/20</code> can be the start of <code>5/9/2026</code>.
        </li>
        <li>
          A date that the browser fills in while the user is not in the field is saved at once.
        </li>
      </ul>
      <Example file="DateFieldForm.tsx" css="date-field.css">
        <DateFieldForm />
      </Example>
      <ul>
        <li>
          <strong>
            <code>name</code>
          </strong>{" "}
          submits the ISO date. An empty field submits <code>{'""'}</code>, as a native date input
          does.
        </li>
        <li>
          <strong>
            <code>required</code>, <code>min</code> and <code>max</code>
          </strong>{" "}
          block the form as in a native input, with the messages of the browser.
        </li>
        <li>
          <strong>
            The <code>validate</code> of a Field
          </strong>{" "}
          gets the ISO date as a string. You can compare it with another one. It is not called for a
          text that is not a date.
        </li>
        <li>
          <strong>A form reset</strong> shows the latest <code>defaultValue</code> again, and drops
          a draft. For a controlled field, the action gets the <code>value</code> that the field had
          when it mounted. A <code>required</code> field can become empty in this way.{" "}
          <code>valueChangeAction</code> is then called with <code>null</code> and{" "}
          <code>details.valid</code> <code>false</code>, and an action that saves can{" "}
          <a href="/concepts/action-details#commit-valid">refuse it</a>.
        </li>
      </ul>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <strong>Server rendering</strong> needs the same text on both sides. The language data of
          a browser can differ from the server's for some languages, and Safari uses that of the
          operating system. The default format is the safest. If a mismatch shows up for{" "}
          <code>DateField.Value</code>, give it a shorter <code>format</code>.
        </li>
        <li>
          <strong>
            The errors for <code>min</code> and <code>max</code>
          </strong>{" "}
          name the limit in the format of the browser, which can be another one than the{" "}
          <code>locale</code>. To write it yourself, use the function <code>children</code> of{" "}
          <code>Field.Error</code>.
        </li>
      </ul>

      <h3 id="not-included">Not included</h3>
      <ul>
        <li>
          <strong>A calendar popup.</strong> Use a <a href="/components/date-picker">DatePicker</a>,
          which is this field with a calendar.
        </li>
        <li>
          <strong>Dates without a year, and words</strong> such as "tomorrow".
        </li>
        <li>
          <strong>Era years</strong>, such as <code>令和8年</code>, and calendars other than the
          Gregorian one.
        </li>
        <li>
          <strong>A time.</strong>
        </li>
      </ul>
    </DocPage>
  );
}
