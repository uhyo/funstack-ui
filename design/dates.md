# @funstack/ui conventions: dates

Part of the API conventions: section 18 of `design/conventions.md`, which keeps the heading as a
stub. Same status and rank as that document, and the same rule for history
(`design/CHANGELOG.md`).

Status: **accepted** (#356; decided by the user on 2027-01-01); implemented for
`Calendar` and `DateField`. The decisions of the user that it starts from are in the changelog entry.

Inputs: `docs/research/date-temporal.md` (the research; "research N" below is a section of it),
`docs/vision.md`, `design/components/calendar.md`.

A section number that is not a heading of this document is a section of `design/conventions.md`.

## 18. Dates

The rules the date components share: `Calendar`, and after it `DateField` and `DatePicker`.

### 18.1 Temporal, native, read when used

1. **Every date the library takes or gives is a Temporal value**: a day is a
   `Temporal.PlainDate`, a month is a `Temporal.PlainYearMonth`. There is no `Date`, no
   `ZonedDateTime` and no type of the library's own. A date and time field, when there is one,
   takes `PlainDateTime`. An application that needs an instant combines the day with its zone.
2. **No polyfill and no experimental flag.** The date components are in the supported browsers
   as everything else is (`docs/vision.md`: the latest stable version of each engine).
3. **No module touches `Temporal` at module scope.** The global is read inside the functions
   that run when a date component renders or handles an event, as `globalThis.Temporal`, at
   each use. So `import { Button } from "@funstack/ui"` works on a runtime without Temporal, and
   a polyfill that the application installed as the global before rendering is the one used.
4. **A runtime without Temporal**: rendering a date component throws one error that names the
   cause and the two ways out (Node 26 or later, or a global polyfill). It is thrown in
   production too; there is nothing to render.
5. **Servers.** A date component that is server-rendered needs Temporal on the server: Node 26
   or later, or a global polyfill installed before the render. The docs say so on each date
   component's page. This repository's CI, publish and docs workflows run Node 26.

### 18.2 Values in: a Temporal value or its ISO string

```ts
// @funstack/ui/types
export type DateLike = Temporal.PlainDate | string; // "2027-01-15"
export type MonthLike = Temporal.PlainYearMonth | string; // "2027-01"
```

Every prop that takes a day is a `DateLike`, every prop that takes a month a `MonthLike`.

```tsx
<Calendar.Root defaultValue="2027-01-15" min={today} />              // strings: what a Server Component can pass
<Calendar.Root value={due} valueChangeAction={(next) => setDue(next)} /> // Temporal in, Temporal out
```

1. **Why strings.** React does not serialise Temporal: a `PlainDate` passed from a Server
   Component arrives as its ISO string, with an error logged in development only (research 4).
   A Root that took Temporal alone would break there without a word in production. A Server
   Component passes `date.toString()`.
2. **Normalising.** A string goes through `Temporal.PlainDate.from` (`PlainYearMonth.from` for
   a month). An object goes through its string first (`from(String(value))`): that is right for
   an object of another Temporal implementation too, where reading it as an object gives a
   wrong day without an error (research 1.1). The result is moved to the ISO calendar (18.4).
3. **A value that does not parse throws** the `RangeError` of `from`, with the prop's name in
   the message, in production as well. Showing another day than the one given would be worse.
4. **Inside, a day is its ISO string** (`"2027-01-15"`) and a month is `"2027-01"`. The state
   hooks compare with `Object.is` (`use-controllable-action.ts`, the collection store,
   `use-field-control.ts`), and a primitive makes that right:
   `value={Temporal.PlainDate.from(row.due)}`, a new object at every render, is the same value
   at every render. Nothing is dispatched and nothing renders again for it.
5. **Comparison.** Same day: the ISO strings are equal. Before or after:
   `Temporal.PlainDate.compare`. Never `===`, `<` or `equals()` on the objects (research 3.2),
   and never an order of strings (a year beyond 9999 has a sign).
6. **Keys, ids and maps use the ISO string.** Availability that an application loads is best a
   `Set` or `Map` of ISO strings: React can send it from the server.

### 18.3 Values out: Temporal objects

1. **An action, a handler and a `state` object receive Temporal objects**, in the ISO calendar:
   `valueChangeAction(next: Temporal.PlainDate, details)`, `details.previous`, `state.value`,
   the `date` a `Calendar.Days` function is called with, the `month` of `Calendar.Month`.
2. **The same day is the same object while it stays the value.** A Root keeps one object per
   ISO string it has given out, so a memoised child that receives `state.value` or a `date` does
   not render again for an equal day.
3. **A Server Function as an action receives a string**, whatever its type says (research 4).
   The docs show the wrapper on every date page:

   ```tsx
   <Calendar.Root valueChangeAction={(date) => date && saveDueDate(date.toString())} />
   ```

   `next` is `null` only for a form reset to no day. An application that saves that too sends
   `date?.toString() ?? null`.

   A Server Function declared with a `string` parameter is then a type error when passed
   directly, which is the mistake the wrapper prevents. One declared with `Temporal.PlainDate`
   type-checks and receives a string; the library cannot see that, and the docs say it.
4. **The DOM gets strings.** A form posts the ISO string through a hidden input (18.8). The
   library never renders a Temporal object as a child or an attribute (React throws for both).
   An event-log entry carries the ISO string (16.7).

### 18.4 The calendar system: Gregorian, and nothing that assumes it

1. **All arithmetic is in the `iso8601` calendar**, and every formatter is given
   `calendar: "gregory"`. So a locale whose default calendar is another one (`th-TH`, `fa-IR`)
   shows Gregorian years and months. The docs state this limit. A year before 1 is shown
   without its era.
2. **A value in another calendar is accepted and read as its ISO day** (`withCalendar`), and
   what comes out is in the ISO calendar.
3. **Built so that other calendars can follow.** All date arithmetic is in one internal module
   (`internal/date/`) whose functions take the calendar as an argument, today always
   `"iso8601"`. No code writes `12`, `7` or `1..31`: it reads `monthsInYear`, `daysInWeek`,
   `daysInMonth` and `monthCode`. The prop name `calendar` is kept free for it on the three
   Roots.

### 18.5 Formatting: one function, through a UTC instant

One internal function, next to the date arithmetic of 18.4, is the only place that turns a date
into text.

1. It formats with `new Intl.DateTimeFormat(locale, { ...options, calendar: "gregory",
   timeZone: "UTC" })`, and gives it `date.toZonedDateTime("UTC").epochMilliseconds`.
   Formatters are cached by locale and options.
2. **Never a Temporal object into `Intl`**, and never `toLocaleString()` on one. Node 26 prints
   `2026/9/5` for Japanese and Chinese long dates where every browser prints `2026年9月5日`,
   which fails hydration; and a `PlainYearMonth` in the ISO calendar throws in a normal locale
   (research 3.3). A month heading formats the first day of the month.
3. **Not `Date.UTC(year, …)`**: it reads the years 0 to 99 as 19xx.
4. **No `formatRange`**: Node and the browsers differ in the spaces around the dash. The text
   of a range is two formatted days and a separator of the library's own. Except in an announcement, which
   no server renders (`components/calendar.md` 6).
5. **Locale** is a prop of the Root (14.2): `Calendar.Root`, `DateField.Root`,
   `DatePicker.Root`. The default is the runtime's locale, and a server-rendered page passes
   it.
6. **The first day of the week** is `weekStartsOn` on the Root: `1` (Monday) to `7` (Sunday),
   the numbers of `PlainDate.prototype.dayOfWeek`. The default is the locale's
   (`new Intl.Locale(locale).getWeekInfo().firstDay`). The answer depends on the ICU version, so
   a server and a browser can differ for some locales (research 7): a server-rendered page that
   must be sure passes it. Week numbers, where shown, are ISO weeks (`weekOfYear`).
7. **What the library cannot fix**, stated in the docs: a browser whose locale data lacks the
   language (Chromium has fewer than Node) or differs from the server's (Safari takes the
   operating system's) renders other text than the server did, and the hydration fails for
   that text. Numeric formats are the safest.

### 18.6 Today

"Today" is the only date the library would have to find out itself. It decides three things:
the mark on the day (`aria-current="date"`, `data-today`), the month that is shown when nothing
else says which, and the day that takes focus first in that case.

1. **`today?: DateLike` on the Root.** When it is given, it is today, on the server and in the
   browser.
2. **The library never calls `Temporal.Now` during render.** A server's zone is usually UTC, so
   its today is another day than the user's for some hours of every day, and React Compiler may
   cache the call.
3. **Without the prop, today is the browser's**, in the browser's time zone. It is read outside
   render (a store whose server snapshot is "not known"), when the Root mounts and again when
   the page becomes visible. So:
   - a Root that mounts in the browser knows today in its first render;
   - the server render and the hydrating render do not know it. There is no mark in the server
     HTML. The mark appears in a render right after hydration, with no hydration error.
4. **The month, when today is not known.** The month comes from `month` or `defaultMonth`, else
   from the value, else from today. A server render with none of them has no month: the
   Calendar renders its frame (the heading empty, the weekday names, a busy body with no
   days), and the days appear right after hydration. In development the server render warns once,
   naming the two props that avoid it.
5. **What the application decides.**

   | The page | Decide | Write |
   | --- | --- | --- |
   | Rendered in the browser only | Nothing | Nothing |
   | Server-rendered, with a value or a month | Nothing. The mark on today appears after hydration | Nothing, or `today` to have the mark in the HTML |
   | Server-rendered, no value and no month | Whose today the server uses: the user's zone from a cookie or a profile, or the business's zone | `today={todayOf(zone)}`. Without it the days appear after hydration |
   | Today is not the browser's day (a venue's bookings are in the venue's zone) | The zone | `today={Temporal.Now.plainDateISO("Asia/Tokyo").toString()}`, also in a page without a server render |
   | Past days cannot be chosen | The same today | `min={today}` with the same value. There is no `min="today"`: the server would not know it |

   ```tsx
   // A Server Component. One value for the mark, the first month and the lower limit.
   const today = Temporal.Now.plainDateISO(await userTimeZone()).toString();
   <BookingCalendar today={today} />;
   ```

6. **Midnight.** With the prop, today changes when the application passes another day. Without
   it, a page left open over midnight has the new day the next time it becomes visible.

### 18.7 Types: the `lib` reference

Temporal's types are in TypeScript's `esnext.temporal` lib (6.0 and later), and in no
`es20xx` lib. A consumer whose `lib` lacks it would read our props as an error, or, with
`skipLibCheck`, as `any` with no error at all (research 2).

1. **Every emitted declaration file that names `Temporal` starts with
   `/// <reference lib="esnext.temporal" />`.** It brings the types whatever the consumer's
   `lib` is.
2. **The build adds the line; the source cannot.** Measured: tsdown 0.23.7 drops the directive
   from the declarations it emits, also with `preserve="true"`. A build step writes it into the
   declarations of the date entries, and `pack:check` fails when a declaration file in the
   tarball names `Temporal` without it.
3. The docs name TypeScript 6.0 as the minimum for the date components.

### 18.8 What the three components share

| | `Calendar` | `DateField` | `DatePicker` |
| --- | --- | --- | --- |
| What it is | A month of days, in the page | One text input that parses a typed date | A DateField, a button and a Calendar in a popover |
| Value | `value` / `defaultValue` / `valueChangeAction`: a day, or a range (`calendar.md` 6) | The same triple, a day | The same triple; its field and its calendar show it |
| `min`, `max` | Days outside are disabled | A typed day outside is invalid | Both |
| `locale`, `today`, `weekStartsOn` | 18.5, 18.6 | `locale` | Passed on to both |
| In a form | `name`: a hidden input with the ISO string | A hidden `<input type="date">` with the ISO string, which gives `required`, `min` and `max` validity (the NumberField pattern) | The field's |

- **One action for one value.** A day chosen in the calendar and a day typed in the field are
  the same request, `valueChangeAction(next, details)`, so a DatePicker has one place to save.
- **DateField is one text input**, not segments. Its parsing, its draft and the moment it
  commits are its own design, on the rules of 3.3.1 (an invalid draft is not committed).
- **A range** in a DatePicker is two fields and one calendar; the design of ranges starts in
  `calendar.md` 6 and the fields follow it.
- **No native picker on touch** in the first version. An application that wants it renders
  `<input type="date">`.
