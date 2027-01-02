# DateField

Status: **accepted** (#356; decided by the user on 2027-01-01); implemented. The second date component; `design/dates.md` (conventions 18)
holds the rules it shares with `Calendar` and `DatePicker`.

Inputs: `docs/vision.md`, `design/conventions.md` (2.4.2, 3.3.1, 11), `design/dates.md`,
`design/components/number-field.md` (the two inputs, the draft, the validity mirror) and
`text-field.md`, `docs/research/date-temporal.md` (sections 5, 7, 8), the GOV.UK date input
guidance, and the parser prototype in `memo/architect/356-dates.md`.

What it is: one text input in which the user types a date the way they write it. The library
reads the text when the user is done, shows what it understood, and posts an ISO date.

A "section N" below is a section of this document; "18.x" is `design/dates.md`, "research N" is
`docs/research/date-temporal.md`.

## Decisions at a glance

1. **The text is read at the commit** (blur or Enter), never per keystroke, as NumberField's.
2. **The reading never guesses between two dates.** The order of day and month is the
   locale's. A text with one reading that is a date is accepted; a text whose reading is not a
   date is refused, not repaired (section 4).
3. **A text that is not a date stays in the field**, marked, with a message. It is not
   reverted: it is usually a real attempt (this differs from NumberField, section 5).
4. **The user sees what was understood**: the field re-formats the text, `DateField.Value`
   shows the date in words, and a screen reader hears it (section 6).
5. **The expected format is a part**, `DateField.Format`, built from the locale: the names of
   the fields, or an example date (section 6).
6. **Two inputs**, as NumberField: the visible text input and a hidden `<input type="date">`
   that posts the ISO date and gives `required`, `min` and `max` their native validity.
7. **One action, `valueChangeAction`**, the same name a Calendar's pick has (18.8).

## 1. Anatomy

```tsx
import { DateField } from "@funstack/ui/date-field";

<DateField.Root name="due" defaultValue="2026-09-05" valueChangeAction={(date) => saveDue(date?.toString() ?? null)}>
  <DateField.Label>Due date</DateField.Label>
  <DateField.Input />
  <DateField.Format />   {/* en-GB: day/month/year */}
  <DateField.Value />    {/* Saturday 5 September 2026 */}
</DateField.Root>
```

| Part | Element | Notes |
| --- | --- | --- |
| `Root` | `div` | State and context. `data-pending`, `data-unsaved`, `data-invalid`, `data-disabled`, `data-readonly`. |
| `Label` | `label` | `for` → the visible input. Inside a Field, `Field.Label` does it. |
| `Input` | `input type="text"`, followed by a hidden `input type="date"` | The visible input shows the draft while one is open, else the formatted value. The hidden one carries `name`, `form`, `min`, `max`, `required`, `disabled` and the ISO date; `aria-hidden`, `tabindex="-1"`, its `invalid` cancelled, its message mirrored onto the visible input (number-field.md 6). |
| `Format` | `span` | The expected format as text (section 6). The Input lists it in `aria-describedby` while it is mounted. |
| `Value` | `span` | The day of the text on screen in another format (`format`, default `{ dateStyle: "full" }`; section 6); function `children` receive `{ date, text }`; empty when there is none. Not a live region: the announcement of section 6 speaks. |

```ts
// DateField.Root
value?: DateLike | null;
defaultValue?: DateLike | null;
valueChangeAction?: (next: Temporal.PlainDate | null, details: DateFieldValueChangeDetails & Rejectable & DraftKeepable) => unknown;
min?: DateLike;
max?: DateLike;
today?: DateLike;                       // 18.6; used for a two-digit year only
locale?: string | readonly string[];    // 18.5
format?: Intl.DateTimeFormatOptions;    // default { year: "numeric", month: "2-digit", day: "2-digit" }
announce?: (date: Temporal.PlainDate, state: DateFieldState) => string | null;
name?: string; form?: string; required?: boolean; disabled?: boolean; readOnly?: boolean;
```

- **The default format is numeric with a four-digit year** (`05/09/2026`, `05.09.2026`,
  `2026/09/05`): it is what people type, and it is the safest for hydration (18.5).
- **A `format` must show the whole year.** One that shows two digits (`dateStyle: "short"` in
  many locales) is a development error: the field could not read its own text back (1926 and
  2026 would both show `26`).
- **The field reads every text it can show**: the parser accepts the output of every `format`
  (73 locales in 8 formats, in Node 26 and the three engines; the repository keeps 27 locales in 6).

## 2. State and lanes

| State | Lane |
| --- | --- |
| `value` (`useControllableAction`, action `valueChangeAction`) | A request: transition, optimistic, awaited |
| The draft: the text being typed, `null` when the input shows the formatted value | Urgent, internal (conventions 3.2) |

Every `input` event writes the draft and keeps the hidden input in step with it (field-form.md 7.6), so
that the form posts what the field shows, or is refused; nothing is requested. The library does it in a
listener on the input itself, before any listener of the form. A controlled `value` that changes
while a draft is open shows after the next commit.

## 3. The commit

Blur and Enter commit the draft (Enter not during an IME composition; it is not prevented, so
a form's implicit submission follows with the new value). Escape with an edited draft reverts
it and consumes the key. **Two more commits** (field-form.md 7.6): the form's `submit` event, for a draft that no
commit has seen, and an `input` event while the field does not have the focus (autofill, a script),
which is not announced. A submission while the focus is in the field leaves the text as typed: the
blur re-formats it and requests nothing more, and Escape has nothing to revert. If its action
fails, the text stays as an unsaved draft; after `details.reject()` it is the saved text again. When a controlled parent did not adopt the day, or set
another one meanwhile, the blur shows the parent's value, as after an Enter; until then the text, `DateField.Value` and the
form keep the day as it was typed.

| The draft | Result |
| --- | --- |
| Empty | `null` is requested (nothing, if the value was `null`). With `required` it is invalid, row 5 |
| A date equal to the value | Nothing is requested; the text is re-formatted |
| A valid date | `valueChangeAction(next, details)`; the text shows the formatted date at once, `data-pending` until the action settles |
| Not a date (section 4) | Nothing is requested. The text stays, as an unsaved draft with the message of section 5 |
| A date that is invalid (`min`, `max`, `required`, a Field's `validate`) | Nothing is requested. The text stays as typed, as an unsaved draft; the browser's message for the hidden input shows (conventions 3.3.1) |

- **The save** is as every commit control: the action may throw (reported, the text stays as an
  unsaved draft, Enter tries again), call `details.reject()` (the text returns to the saved
  date) or `details.keepDraft(message)` (conventions 2.4.2).
- **`disabled` or `readOnly`**: a commit only clears the draft.
- `details` is `{ reason, event, previous, valid }`; `reason` is `"activate"`, or `"platform"` for a
  form reset and for text found at mount (typed before hydration). `valid` is `false` only for a
  form reset to a value the field would refuse (an empty `required` field): the field is then
  empty with nothing unsaved, and a controlled parent hears `null` (conventions 3.3.1 rule 10).
- **A kept draft the user has left is replaced by another controlled value** (a Clear button, a
  pick in another calendar), with its error; the same day or range again changes nothing. While
  the focus is in the field the text stays (conventions 3.3.1 rule 11). In a range, the focus in
  either input counts.
- No key steps the date in the first version: the arrow keys are the caret's.

## 4. Reading the text

One internal function, `(text, { locale, format, today, min, max }) → a day | null | "not a date"`,
with no DOM in it (`internal/date/read-date.ts`). It takes the order of day, month and year from
the field's `format` when that is numeric, else from the default format in the locale (`en-CA`
writes the year first, but last with an era), and the month and weekday names and the words of the long formats from `Intl`.

1. **Clean.** Trim; NFKC (full-width digits and `／` become ASCII); remove direction marks and the
   accents of Latin, Greek and Cyrillic (`aout`; other scripts write their vowels as marks);
   lower-case; every Unicode decimal digit becomes its ASCII digit (Arabic-Indic, Persian,
   Devanagari).
2. **Empty** is `null`.
3. **Year, month and day markers** (`年月日`, `년월일`): the numbers before them, in every
   locale. A weekday after them must be the
   day's. **Before `年` the year has four digits**: two can be an era year without its name (`30年9月5日`, in
   2018).
4. **Digits only.** Eight digits are year first when that is a date (`20260905`, `20050312`), else in the
   locale's order (`05092026`). With a 0 at the start they are always in the locale's order: the 0 is a
   day's or a month's (`05091203` in `en-GB` is 5 September 1203). For the years 1900 to 2099 never both are dates. Six digits are in the
   locale's order with a two-digit year, but **not a date when they are a month and a year of 1900 to 2099
   too**: `092026` in `en-US` is 20 September 2026 or September 2026. That is the 19th and the 20th of a month in a
   month-first locale, and the days up to the 12th of 2019 and 2020 in a year-first one; nothing in a day-first one.
5. **Otherwise the text is split** at everything that is not a letter or a digit. Any
   separator does: `5/9/2026`, `5.9.2026`, `5-9-2026`, `5 9 2026`.
   - **Names** are the months and weekdays of the locale and of its language (`Januar` in `de-AT`), long
     or short, with or without a final dot, or the first three or more letters of exactly one of
     them (`Sept`, `Tues`). In German also `Maerz`. The words of the locale's long formats (`de`,
     `г`, `日`) and its era are read past. Letters right after the day's number, up to three, are the
     ending of an ordinal (`5th`, `1er`). **Any other word: not a date.**
   - **One name is the month** (none, with three numbers), **and every other name must be the
     weekday of the day.** A word can be both (`mar` is Tuesday and March in Spanish), and two can be
     equal without accents (`st` and `št` in Slovak): each reading is tried, and the text is a
     date when exactly one date comes out (`mar 28 abr 2026`, `28 mar 2026`). `Fri 5 Sep 2026`, a
     Saturday, is not a date.
   - **The year** is the number with more than two digits, at the start or at the end, and has exactly four. **One below 1000 is a slip** (`0247` for `2047`) and not a date, unless `min` is in such a year. With none, it is the number in the locale's year position, and
     must have two digits (rule 6).
   - **Year first: month, then day**, in every locale (`2026-09-05`, `2026/9/5`).
   - **Year last: day and month in the locale's order.** In a locale that writes the year first
     (`ja`, `ko`, `hu`), a text with the year last is not a date: nothing says which of the two
     orders was meant.
   - With a month name: the other two numbers are the day and the year.
   - Two numbers and no month name (no year): not a date.
6. **A two-digit year** is the year within 80 years before and 19 years after today (ICU's
   default window, one year shorter ahead). When that year is after `max`, it is the one a century
   before: with `max={today}`, a date of birth, `30` is 1930. `min` never moves it: `15/12/26` typed
   in January 2027 with `min={today}` is December 2026, and the error of `min` says so. Today is 18.6's
   (the prop, else the browser's; a commit happens in the browser). **An uncommitted draft has no
   two-digit year** (field-form.md 7.6): for the form it is not a date yet.
7. **The three numbers must be a date** (`Temporal.PlainDate.from` with `overflow: "reject"`).
   31 February is not a date and is not moved to the 28th. A month of 13 is not a date and the
   two numbers are not swapped.

So the years 1000 to 9999 can be typed, and with such a `min` those from 1 on, with their zeros. The input
writes these zeros too (`05/09/0206`; `Intl` writes `05/09/206`), so that its own text can be edited;
`DateField.Value` and the announcement keep the words of `Intl`. A value from a prop shows whatever its year is;
its text is refused once it is edited when its year cannot be typed.

**The test of these rules** (`read-date-slips.test.ts`) turns the question round: for random texts in
11 locales, with and without slips (a digit too many, too few, doubled or swapped, another separator), the day that comes back is one the text is a way to write, with the month and the weekday that were written as words, or the text is refused.

What it returns (Node 26, today 2027-01-01; `read-date.test.ts`):

| Typed | `en-US` | `en-GB` | `ja-JP` |
| --- | --- | --- | --- |
| `05/09/2026` (ambiguous) | 9 May 2026, shown `05/09/2026` | 5 Sep 2026, shown `05/09/2026` | not a date |
| `13/05/2026` | not a date | 13 May 2026 | not a date |
| `5/9/26` | 9 May 2026 | 5 Sep 2026 | not a date (`26/9/5` is 5 Sep 2026) |
| `5/9/65` | 9 May 1965 | 5 Sep 1965 | not a date |
| `2026-09-05`, `2026/9/5`, `20260905` | 5 Sep 2026 | 5 Sep 2026 | 5 Sep 2026, shown `2026/09/05` |
| `２０２６／９／５` (full-width) | 5 Sep 2026 | 5 Sep 2026 | 5 Sep 2026 |
| `2026年9月5日` | 5 Sep 2026 | 5 Sep 2026 | 5 Sep 2026 |
| `令和8年9月5日`, `30年9月5日` | not a date | not a date | not a date (section 9) |
| `092026` | not a date | not a date | not a date |
| `31/02/2026`, `29/02/2027` | not a date | not a date | not a date |
| `5 Sep 2026`, `September 5, 2026`, `Saturday, September 5, 2026` | 5 Sep 2026 | 5 Sep 2026 | not a date |
| `5 septembre 2026` | not a date | not a date | not a date |
| `٥/٩/٢٠٢٦` | 9 May 2026 | 5 Sep 2026 | not a date |
| `9/5`, `tomorrow` | not a date | not a date | not a date |
| `5/9/20266`, `5/9/206`, `Fri 5 Sep 2026` | not a date | not a date | not a date |
| `5/9/0206` | not a date | not a date | not a date |
| `5/9/0206`, with `min="0001-01-01"` | 9 May 206 | 5 Sep 206 | not a date |
| `20050312` | 12 Mar 2005 | 12 Mar 2005 | 12 Mar 2005 |

**The ambiguous date** is the first row: the same text is two different days in two locales,
and no reading can know better than the locale. What the library does about it is section 6:
the format is shown before the user types, and the day that was understood is shown after.

## 5. A text that is not a date

- **The text stays**, as the user typed it, as an unsaved draft (`data-unsaved`,
  `state.unsaved`; conventions 3.3.1 rules 5 and 9 say what ends it). Nothing is requested and
  the value is unchanged.
- **The message** is the browser's own for a text that does not match a format (`"Please match
  the requested format."` in Chromium and Firefox, `"Match the requested format"` in WebKit,
  localised by the browser), followed by the text of the mounted `DateField.Format` (without one,
  the format's field names): `message + ": " + format` without the message's final full stop, as
  Firefox writes a `title` ("Please match the requested format: day/month/year"). The library ships no string for it (conventions 11). It is read
  from a `pattern` input that is never in the document.
- **Another locale or limit** does not read the text again: the next blur or Enter does. (A day
  kept because of `min` or `max` is committed when it becomes valid, and it is the day that was
  read, not the text in the new locale.)
- **A form does not submit**: the message is custom validity on the hidden input, mirrored onto
  the visible one, and the hidden input is empty meanwhile.
- **Inside a Field** the Field owns that slot, so the field hands it the message as its own
  constraint (`ownMessage`, field-form.md 7.1): the error is shown at the commit, spoken as a
  commit attempt is (conventions 3.3.1 rule 4), and blocks as `min` does. `validate` does not run
  for it, since there is no day to judge. `Field.Error`'s function form replaces the text, and tells the case by
  `validity.badInput`, as for a native date input with a text it cannot read. It is the only flag
  then: not `customError`, and not `valueMissing`, since the field is not empty.
- **Outside a Field**: `:user-invalid` after the blur, `data-unsaved`, and the browser's bubble
  at a submission attempt. In development the first such refusal that nobody can see is logged
  once (conventions 3.3.1 rule 4).
- **Why it stays here and reverts in NumberField** (number-field.md 4.1): a text that is not
  a number is a slip (`abc`), and the old number is the best thing to show; a text that is not
  a date is usually an attempt at one (`31/02/2026`, `5 Sept`), and reverting would throw it
  away and show the old date as if nothing had happened. The date field also has a message for
  it without a string of the library's (the format text); the number field has none.

## 6. Showing the format and what was understood

```tsx
<DateField.Format />                      // day/month/year   Tag.Monat.Jahr   年/月/日
<DateField.Format example="2026-12-31" /> // 31/12/2026       31.12.2026       2026/12/31
```

- **`DateField.Format`** renders the field's `format` with each field replaced by its name in
  the locale (`Intl.DisplayNames`, type `dateTimeField`), so the text is the platform's and
  the separators are the locale's. A name that the text itself has after the number is written
  once (`2026年9月5日` is `年月日`). With `example` it renders that day in the field's format;
  a day above 12 shows the order without a word. Function `children` receive `{ text }`.
- It is the description of the input (`aria-describedby`), not a `placeholder`: a placeholder
  is gone once the user types. The library sets no placeholder.
- **After a commit the text is re-formatted**: `5/9/26` becomes `05/09/2026`. A two-digit year
  and a month name that were understood are visible at once.
- **`DateField.Value`** shows in words (`Saturday 5 September 2026`) the day that the text on screen
  says, which is the day that the form would post: while the user types, as soon as the text is a date; next to the
  error of a day outside the limits; and nothing for an empty field, a text that is not a date, or an
  unfinished one. `state.value` is the saved day (optimistic). For the ambiguous
  row of section 4 it is the only thing that tells 5 September from 9 May.
- **Announcement.** After a typed commit that is requested, the library announces the day with
  `ariaNotify()` on the input: the text of `{ dateStyle: "full" }` in the locale. `announce`
  replaces the text, `null` silences it (conventions 11: a string of `Intl`'s, not the
  library's).

## 7. Forms, Field, attributes

- **The hidden `<input type="date">`** posts `2026-09-05`, resets natively, and gives
  `valueMissing`, `rangeUnderflow` and `rangeOverflow` with the browser's messages. Those
  messages name the limit in the browser's own date format, not the field's locale; a Field's
  function `children` can replace them.
- **Inside a Field**: as NumberField 7 (`validityElement` is the hidden input; the visible one
  is the control and the focus target).
- **Visible input defaults**, each replaced by the consumer's prop: `autocomplete="off"`,
  `autocorrect="off"`, `spellcheck="false"`, and `aria-required` from `required`, which is on the hidden
  input and so not exposed. No `inputmode`: a numeric keypad may have no
  separator key (research 8). An application that sets `inputMode="numeric"` still gets dates
  from digits alone (section 4 rule 4).
- **Attributes**: `data-pending` and `data-unsaved` on Root and Input, `data-invalid` from a
  Field, `data-disabled`, `data-readonly`.
- **No `<ViewTransition>`**; types `fsui-date-field` for a consumer's own boundary.

## 8. Server rendering and before hydration

**The visible input has `data-locale`**, the resolved locale that its text was written in
(`suppressHydrationWarning`, so the server's stays for the mount, which then writes the client's).
Text that was typed before hydration is read in that locale, and a draft that is still being typed
then is, until its commit (field-form.md 7.6). Without the attribute, or with a locale that
`Intl` does not know, the text stays as an unsaved draft with the message of section 5, and no
commit reads it until the user edits it.

The server HTML has the formatted text (18.5), the Format and Value texts and the hidden input
with the ISO date. Before hydration typing works and a submission posts the default date; at
mount the library reads text that differs from the formatted value as a draft and commits it
(`reason: "platform"`), as NumberField 4.5. Text that is not a date stays as an unsaved draft.
Text that the user has not touched is never read, also when the server formatted it in another
locale than the browser does: react-dom writes the client's text into an untouched input.

## 9. Not in the first version

- Era years (`令和8年9月5日`, `R8.9.5`): Gregorian only (18.4).
- A date without a year (`9/5`), words (`tomorrow`), month names of another language than the
  locale's.
- Stepping with the arrow keys; segments.
- Editing a saved date of a year before 1000 without a `min` in such a year: the edited text is refused (section 4). An
  application that holds such dates sets `min`.

## 10. Not verified

Needs a device or a person:

- Locales beyond the 73 that were read back (section 1).
- Phones: the keyboard with and without `inputMode="numeric"`, autofill of `bday`.
- A screen reader: the description, the announcement after a commit, the error.
- Safari itself: the browser tests run Playwright's WebKit, which has its own locale data, where
  Safari takes the operating system's (18.5 rule 7).
- An IME composition in Firefox and WebKit: real only in Chromium, the others get the composing
  `keydown`.
