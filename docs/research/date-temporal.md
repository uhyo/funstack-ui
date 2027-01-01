# Date components on Temporal: Calendar, DateField, DatePicker (#356)

Research date: **2027-01-01**; every support claim was checked that day. That the components are
based on Temporal is the user's requirement and is not weighed here. No API is designed here.

## Summary

**Verdict: adopt native Temporal**, with no flag and no polyfill in the library. Safari 27.3
(2026-12-14) was the last engine without it, so it is now in the latest stable of every engine.
The difficulties are in formatting, server rendering and React's serialisation.

### Findings

1. **Browsers are ready, servers only partly.** Node 26 (LTS) has Temporal; Node 24 (supported
   until 2028-04) and 22 do not. Cloudflare Workers has it from compatibility date 2026-12-01.
   **This repo's CI, publish and docs workflows use Node 24**, so tests and the docs prerender of
   a date component would fail today.
2. **Node 26 formats Temporal objects wrongly in Japanese and Chinese**: `2026/9/5` instead of
   `2026年9月5日`. All three engines are right, so server-rendered text fails to hydrate
   (reproduced). Formatting the same day through an epoch value in UTC is right everywhere.
3. **React does not serialise Temporal.** The value arrives **as an ISO string**, with an error
   logged in development and silently in production. So a Server Component's `value` prop, and the
   argument of a Server Function used as an action, are strings at run time whatever the types say.
4. **Temporal objects have no identity**: two equal dates are never `===`, and `<` throws. Our
   action and collection code compares with `Object.is`.
5. **Types can vanish silently.** Temporal's types are only in TypeScript's `esnext` lib (from
   6.0). With an older `lib` and `skipLibCheck`, our props would become `any` with no error.
6. **Native `<input type="date">` cannot be the DateField**: it ignores `lang`, cannot be pasted
   into, cannot disable single days and its picker cannot be styled. It is still a good hidden
   form control, and its phone picker is the one thing we cannot rebuild.
7. **The Calendar is not our Grid with other cells.** Its keys conflict with `collection.md`
   (PageUp, Shift+PageUp, Enter), and its arrow keys reach days that are not mounted.
8. **Segments or one text input** is a real choice with evidence on both sides. React Aria and
   MUI use segments; their open issues are about paste, IME, Tab stops and VoiceOver. Ark and the
   APG use one text input; its problem is parsing.

### What this means for the design

- Values are `Temporal.PlainDate`; a visible month is a `Temporal.PlainYearMonth`. Compare with
  `PlainDate.compare(a, b) === 0`, never `===`. Key items by ISO string.
- Put all formatting in one internal function that goes through UTC epoch values (section 3.3).
- Do not touch `Temporal` at module scope: `import { Button } from "@funstack/ui"` must keep
  working on Node 24.
- "Today" cannot be decided in the server render unless the app gives the date or the time zone.
- Ship `/// <reference lib="esnext.temporal" preserve="true" />` in the declarations.
- Submit an ISO string through a hidden input, as NumberField does with its value.

### Open decisions (for the user)

| # | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| D1 | Do value props accept ISO strings too? | Temporal only / `PlainDate \| string` in, Temporal out | Accept strings in: it is what arrives from a Server Component anyway |
| D2 | What does an action receive when it is a Server Function? | Temporal (arrives as a string, logs a dev error) / ISO string always / Temporal, docs show a client wrapper | Temporal plus a documented wrapper; revisit if React ships support |
| D3 | DateField: segments or one text input? | Section 8 | One text input, unless prototyping shows parsing is too weak |
| D4 | Locale: a prop per Root or a provider? | `direction-locale.md` 5 | Keep the prop. All three Roots can be client components, so a provider is possible, but nothing found here requires it |
| D5 | Non-Gregorian calendars in v1? | Gregorian only / display through `locale` (`-u-ca-`) / full navigation | Gregorian only in v1, and never assume 12 months in the code |
| D6 | Native picker on touch? | Never / opt-in / default | Not in v1; the app can render `<input type="date">` itself |
| D7 | Node version | CI to 26; what the docs promise for Node 24 servers | CI to 26; document "Node 26 or a global polyfill" |
| D8 | Range selection in the first Calendar? | Issue #356 says "a day or a range" | Design both, ship the single day first |

### Verified and assumed

- **Verified**: support data, Node, workerd, React, TypeScript and polyfill behaviour, the Intl
  comparison and native input typing, all by running them (section 9).
- **Not checked**: any screen reader, any phone, desktop Safari or iOS itself. WebKit ran as a
  Linux build of 27.2 with an old ICU, so its *locale data* says nothing about Safari.

## 1. Where Temporal exists

| Runtime | Since | Current | Source |
| --- | --- | --- | --- |
| Chrome, Edge, Android | 144 | 159 | BCD 8.1.14 (2026-12-17); ran in 160 |
| Firefox | 139 | 162 | BCD; ran in 162. BCD notes missing `islamic`, `islamic-rgsa`, `islamic-umalqura` calendars, though `islamic-umalqura` worked in our run |
| Safari, iOS | **27.3** (2026-12-14) | 27.3 | BCD; [release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes) |
| Node | 26.0.0 (2026-05) | 26.15.1 LTS | Ran 24.24.0 (absent without `--harmony-temporal`) and 26.15.1 |
| Deno / Bun | 2.7 / 1.4.0 | 2.9 / 1.4.5 | BCD only |
| Cloudflare Workers | flag `temporal`, default from date 2026-12-01 | | [Docs](https://developers.cloudflare.com/workers/configuration/compatibility-flags/); ran workerd 1.20261229.1: absent with 2026-10-16, present with 2026-12-01 or the flag |

**What our policy implies.** "Latest stable of each engine, no fallbacks" is met since
2026-12-14, so nothing needs the experimental flag. The practical gap is age: an iPhone on 27.2
has no Temporal, and every browser on iOS uses the system engine. The policy covers browsers and
says nothing about servers, which is D7.

### 1.1 If a runtime lacks it

| Way | Cost | Problem |
| --- | --- | --- |
| The app installs a **global** polyfill before our code runs | 20 KB gzip, 24 KB with all calendars (`temporal-polyfill` 1.0.9); 47 KB (`@js-temporal/polyfill` 0.5.1) | None for us: one implementation in the realm. `temporal-polyfill` keeps the native one when it exists |
| The app passes objects from a **non-global** polyfill | as above | Two implementations, see below |
| The library takes types only and never calls Temporal | 0 | Not possible: a calendar needs date arithmetic |

Sizes: bundled and minified with esbuild, `gzip -9`.

**Two implementations next to each other** (`@js-temporal/polyfill` objects given to native):

- `instanceof` is false. `Object.prototype.toString` gives the same `[object Temporal.PlainDate]`.
- `Temporal.PlainDate.from(foreign)` works for ISO dates, but **silently gives a wrong date for
  other calendars**: a Hebrew `2026-09-05` became ISO year 5786, because a foreign object is read
  as a property bag without a calendar.
- `Intl.DateTimeFormat.format(foreign)` throws a `TypeError`.
- `Temporal.PlainDate.from(String(foreign))` is right in both cases.

Reading the global at call time and normalising through the ISO string handles both situations.

## 2. TypeScript

- The types are in `lib.esnext.temporal.d.ts`, from TypeScript **6.0** (6.0.2, 2026-03-23); 5.9.3
  has none. In 7.1.2 (latest) they are still `esnext` only, not in `es2026`.
- Consumers need `"lib": ["ESNext", ...]` or `"esnext.temporal"`. `target` does not matter for
  types. `packages/example` and `packages/docs` use `ES2022` and have neither.
- **The trap**, run with 7.0.2: a declaration file that mentions `Temporal.PlainDate`, read with
  `lib: es2022`, gives an error without `skipLibCheck` and **accepts any argument with it**.
- **The fix**: `/// <reference lib="esnext.temporal" />` in our declarations brings the types
  whatever the consumer's `lib`. `tsc` drops the line on emit unless it has `preserve="true"`.
  Whether tsdown's declaration bundling keeps it was not checked.
- Older TypeScript can use the `temporal-spec` package's global types.

## 3. Types, comparison, formatting

### 3.1 Which type

| Type | For |
| --- | --- |
| `PlainDate` | The value of all three components. No time and no zone, so nothing shifts |
| `PlainYearMonth` | The visible month; the key for availability that loads per month |
| `PlainDateTime` | A later date-and-time field, matching `datetime-local` |
| `ZonedDateTime` | Not a picker value. React Aria accepts it and has had bugs from it (DST change shifts the hour, `10776`; lost zone, `6005`). The app combines a `PlainDate` with its zone |

### 3.2 Comparison

- `a === b` is false for equal dates; `a < b` throws.
- `a.equals(b)` also compares the calendar: ISO and Japanese `2026-09-05` are **not** equal.
  `PlainDate.compare(a, b)` is `0` for them, which is right for "is this day selected".
- In our code, `Object.is` decides "changed" in `use-controllable-action.ts` (`sameValue`,
  `pending`), `use-collection-store.ts` and `use-field-control.ts`. An app that writes
  `value={Temporal.PlainDate.from(row.due)}` passes a new object on every render. Measured: a new
  equal object in `useDeferredValue` costs one extra render per parent render, with no loop.
- The simplest cure is to hold the ISO string inside and create Temporal objects at the edges.

### 3.3 Formatting

Three traps, all reproduced:

1. **Node 26 and CJK.** `PlainDate` with `dateStyle: "long"` or `month: "long"`:

   | | ja-JP | zh-CN |
   | --- | --- | --- |
   | Node 26.14 and 26.15.1, Chromium 148 to 153 | `2026/9/5` | `2026/9/5` |
   | Chromium 156 and later, Firefox 162, WebKit 27.2 | `2026年9月5日` | `2026年9月5日` |
   | `Date` instead of Temporal, everywhere | `2026年9月5日` | `2026年9月5日` |

   It is V8 14.6, which Node 26 keeps. Known upstream as Chromium issue `553245554`. Of 16
   locales, ja-JP, zh-CN and zh-TW were affected.
2. **Calendar mismatch throws.** `Temporal.PlainYearMonth.from("2026-09")` has the `iso8601`
   calendar, and formatting it in any normal locale is a `RangeError`. A month heading needs a
   day of that month instead. A `PlainDate` in the Japanese calendar throws in an `en-US`
   formatter.
3. **`formatRange` differs between server and browser**: Node puts thin spaces (U+2009) around the
   dash, browsers do not. This fails hydration with `Date` too, and in Node 24.

What works everywhere: a formatter with `timeZone: "UTC"`, given
`date.toZonedDateTime("UTC").epochMilliseconds`. It avoids traps 1 and 2, and the formatter's
calendar alone decides what is shown. `Date.UTC(year, ...)` is not a substitute: it reads years 0
to 99 as 19xx. For trap 3, normalise the spaces or join two formatted dates.

### 3.4 Today and the time zone

- `Temporal.Now.plainDateISO()` uses the runtime's zone, and a server's is usually UTC. At
  2027-01-01 03:45 UTC it is still 2026-12-31 in Los Angeles. Rendering "today" on the server
  gives a wrong mark or a hydration mismatch.
- "Today" affects the mark, the month shown with no value, and the day that takes focus. The last
  two decide the whole server HTML.
- Ways out: the app passes today or a time zone (React Aria users asked for this, `11092`); or the
  mark appears only after hydration. The initial month has no such way out without a value.
- React Compiler does not yet know that `Temporal.Now` is impure (React's `38679`, open), so a
  call during render can be cached without a warning.

### 3.5 Non-Gregorian calendars

- Conversions agreed in Node and the three engines for the Japanese, Hebrew, Persian, Buddhist
  and Chinese dates tried. Formatting is weaker: Chromium prints a Hebrew date with `dateStyle` as
  `57861223 12:00 PM`.
- Some default locales are not Gregorian: `th-TH` is Buddhist, `fa-IR` is Persian. "Gregorian
  only" therefore means forcing `-u-ca-gregory`, which Thai and Iranian users would notice.
- A Hebrew leap year has 13 months, and a Japanese year needs an era segment. Use `monthCode` and
  `monthsInYear`, never `1..12`.

## 4. React: what crosses the boundary

Run with react-dom and react-server-dom 19.3.1:

| Case | Development | Production |
| --- | --- | --- |
| Prop from a Server to a Client Component | Arrives as `"2026-09-05"`; `console.error` "Temporal.PlainDate objects are not supported" | Same string, no message |
| Server Function argument, also nested in `details` | Same | Same |
| `structuredClone`, so `postMessage` and IndexedDB | `DataCloneError` in Node and the three engines | |
| `<time dateTime={date}>`, `data-*`, `key`, `defaultValue` | Throws | Throws |
| `{date}` as a child | Throws | Throws |
| `formData.append("d", date)` | `"2026-09-05"` | |

The cause is `toJSON()`: `JSON.stringify` calls it before React sees the object.

- **`temporaryReferences` does not help**; the string is sent all the same.
- **Props.** A Server Component that renders `<Calendar.Root value={date}>` works only if the Root
  accepts a string, and it still logs the error. The clean way is `value={date.toString()}`. For a
  non-ISO calendar the string has a `[u-ca=...]` suffix, which `PlainDate.from` reads.
- **Actions.** `valueChangeAction={saveDate}` with a Server Function typed
  `(next: Temporal.PlainDate) => ...` type-checks and receives a string. This is the same family as
  [server-function-action-props.md](./server-function-action-props.md).
- **Maps of dates** (availability) should be keyed by ISO string; a `Map` or `Set` of strings is
  serialisable.
- **FormData** carries the ISO string; the server calls `Temporal.PlainDate.from()`.
- **Outlook.** A React pull request (`38193`) adds all eight types behind an experimental flag. It
  is open with no maintainer review. HTML's structured clone for Temporal (`6284`) and
  `valueAsTemporal` for inputs (`10882`) are open too.

## 5. Native date inputs

| | Chromium 160 | Firefox 162 | WebKit |
| --- | --- | --- | --- |
| `date`, `time` | yes | yes | yes |
| `datetime-local` | yes | yes; time picker since 154 | No time picker, by design |
| `month` / `week` | yes / yes | no / no | Desktop no / no; iOS yes / yes |
| Display order | `mm/dd/yyyy` whatever `lang` or the page's locale said; presumably the browser's UI language | same | Not checked |
| Typing `09052026` | Complete | Complete | Needs Tab or an arrow between fields |
| `input` while typing the year | `0002-`, `0020-`, `0202-`, `2026-` | Once, when complete | As Chromium |
| Paste of an ISO date | Ignored; `paste` event fires | Ignored | Ignored; `paste` event fires |
| Full-width digits | Ignored | Ignored | Ignored |
| 31 February | `badInput`, empty value | same | same |
| `showPicker()` | 99 | 101 (`date`; not `time`) | 17.4; not on iOS |
| Days outside `min`/`max` greyed | yes | yes | Desktop yes, **iOS no** |
| Styling | `::-webkit-datetime-edit-*`, picker icon | neither pseudo-element | Fields only |

Sources: BCD and our runs. WebKit typing rows are from the Linux build.

- **Accessibility tree** (Chromium): a `Date` node with spin buttons "Month", "Day", "Year" and a
  "Show date picker" button. So the native control is a segmented field itself. Tab stops at each
  part.
- **Screen readers.** Recent fixes show how fresh this is. iOS VoiceOver named date inputs as
  pop-up buttons only from Safari 27.2. VoiceOver not opening the picker under a parent click
  listener, which React's event delegation triggered, was closed in WebKit (`294649`) on
  2026-12-27. Published test data is old (a11ysupport.io, 2020 to 2021).
- **Voice control.** Adrian Roselli reports Dragon users frustrated with native and custom pickers
  alike, and a plain text field usable
  ([article](https://adrianroselli.com/2019/07/maybe-you-dont-need-a-date-picker.html)).
- **Not coming soon.** No engine supports `::picker(date)`. `appearance: base` is experimental in
  Chromium and defined for other controls first. Disabled days are an open HTML issue (`9542`).

**Can we build on it?** Not as the visible field: format, paste and styling rule it out. Usable:

1. **As the hidden form control.** It gives `required`, `min` and `max` validity and submits an
   ISO date, the pattern NumberField already uses.
2. **For touch.** `showPicker()` does not work on iOS, so the input itself would have to receive
   the tap. That picker cannot show availability, and on iOS not even `min`/`max`. It suits a
   plain due date, which an app can have today with `<input type="date">`.

## 6. Calendar

### 6.1 Structure

| | Element with focus | Selected | Today | Month change |
| --- | --- | --- | --- | --- |
| [APG dialog example](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/) | `td` in `<table role="grid">` | `aria-selected` on that cell only | not marked | heading `aria-live="polite"` |
| React Aria 3.54 | `role="button"` inside `gridcell` | `aria-selected` on the cell and in the label | in the label | announced; Root is `role="application"` |
| Ark (zag 1.50) | `role="button"` inside `gridcell` | `aria-selected` | `aria-current="date"` | live region; `role="application"` |
| Base UI 1.10 | No public Calendar. A private one was removed from the package in 2026-04; the request (`1709`) has the most reactions of its date issues | | | |

Libraries read from their published packages.

- **Use `<table role="grid">`**, as our Grid does in interactive mode: header cells give weekday
  names, with the full name in `abbr` or hidden text.
- **The cell label must hold the full date.** "5" alone is not enough when focus jumps a month.
- `role="application"` has no basis in the APG, and our Grid does without it.

### 6.2 Keys, against our collection rules

| Key | APG date grid | `collection.md` / Grid |
| --- | --- | --- |
| Arrows | Day / week, into the next month | Stop at the edge; mounted items only |
| Home / End | Start / end of the week | Row: same |
| PageUp / PageDown | Month | Ten rows |
| Shift+PageUp / PageDown | **Year** | **Extends the range** |
| Enter | **Selects** | **Does not pick** |
| Space | Selects | Picks: same |

The Calendar needs its own key map, with date arithmetic instead of the registry. Focus
handling, the store and the settling rules can be shared.

### 6.3 Range

The APG has no range date example. React Aria and Ark set `aria-multiselectable` and
`aria-selected` on every day in the range. React Aria also describes the next step ("click to
start selecting range") and puts the whole range into the label of both ends. Selection is two
presses, not Shift+arrows. Our Shift+arrow ranges (17.6) would be an addition to that.

### 6.4 Months that load

- The days of a month need no data, so the grid can change at once; only *availability* is
  asynchronous.
- If the old month stays visible while the new one loads, PageDown has no day to focus yet. Focus
  has to stay on the old day and move in the commit that brings the new month. This is the case of
  17.4 rule 4, but with a target date. Repeated PageDown must count from the requested month, not
  from the shown one.
- Alternative: show the new month at once with its days marked busy, and refuse a pick until
  availability is known.
- No library looked at loads months through Suspense, so there is no prior art to copy.

### 6.5 Known problems elsewhere

React Aria issues: calendar not announced on opening with VoiceOver on Safari 26, fixed in 27
(`10641`); wrong first weekday (`4585`, `8810`); flash of the previous month at the start
(`9523`); keys from a popup inside a cell handled by the grid (`10481`, which our 17.12 covers).
Most wanted: week, year and decade views (`4652`). Ark: picking a date in a Dialog closes the
Dialog (`3268`, `3107`).

## 7. Locale data

Compared for 51 locales: Node 26.14, Chromium 160, Firefox 162, WebKit 27.2 (ICU 70).

- **First weekday.** `Intl.Locale.prototype.getWeekInfo()` is in every stable engine (Chrome 130,
  Firefox 153, Safari 17 per BCD). Node, Chromium and Firefox agreed on all 51. The WebKit build
  differed for `zh-CN` and `ar-AE` and ignored `-u-fw-mon`. Its ICU is from 2021, so this shows
  that the answer depends on the ICU version, not that Safari is wrong. An explicit first-day prop
  protects an app from this.
- `minimalDays` has been removed from week info, so week numbers must use ISO weeks
  (`weekOfYear`).
- **Chromium has fewer languages**: 60 of Node's 142 two-letter locales. Basque, Burmese,
  Mongolian, Georgian and Icelandic fall back to English, and Kazakh gives `M01`. A server render
  in those languages **cannot hydrate** in Chromium. Seen in Playwright's full Chrome build too.
- **Safari's** data comes with the operating system, so it can differ from the server's. Short
  month names are the likeliest to differ; numeric forms are the safest.
- **Segment order** from `formatToParts` was the same in Node, Chromium and Firefox for every
  locale Chromium supports except `kk-KZ`. Separators can hold more than one character, a final
  dot (`hu-HU`, `hr-HR`), or direction marks (Arabic).
- **Month names** have two forms: Polish `styczeń` alone, `1 stycznia` in a date. Ask `Intl` for
  the exact combination.
- **Numbering systems.** `ar-EG`, `fa-IR`, `mr-IN` and `bn-BD` format with their own digits.
- **Parsing.** `Intl` has no parser. A library parser can take the order from `formatToParts`,
  split at non-digits, map local digits, and try ISO first. NFKC turns `２０２６／９／５` into
  `2026/9/5` and `㋿8年` into `令和8年`, but does not map Arabic or Persian digits. Ark's parser
  shows the risk: it changed values on blur in `it-CH` and ignored typed dates in `bg` (`3936`).
- **Japanese.** Users may type full-width digits with the IME on, `2026年9月5日`, `令和8年9月5日`
  or `R8.9.5`. `ja-JP-u-ca-japanese` gives an `era` part, and its eras can be built with
  `PlainDate.from({ calendar: "japanese", era, eraYear, ... })`.

## 8. Segments or one text input

| | Segments (React Aria, MUI, native) | One text input (Ark, APG) |
| --- | --- | --- |
| Ambiguity of 05/09 | None: each part is labelled | Needs a visible format hint and feedback |
| Screen readers | 3 spin buttons. VoiceOver's stepper keys do nothing (`8591`); NVDA with Firefox read wrong values (`10081`, closed); on iOS React Aria switches to `textbox`, because spin buttons cannot be focused | An ordinary text field |
| Tab stops | 3 or 4; a single-stop option is requested (`9743`) | 1 |
| Paste and copy | Missing in React Aria (`5285`, open since 2023) and in native inputs | Works |
| IME, full-width | Breaks in React Aria (`3739`, open since 2022) | Works; normalise on parse |
| Mobile keyboard | `inputmode="numeric"` per part | `inputmode="numeric"` may hide the separator, and blocks month names |
| Autofill (`bday`) | Needs a hidden input | Works on the input itself |
| Impossible or partial dates | Special rules, and complaints (`11150`, `4142`, `5364`) | The text stays; `setCustomValidity` explains |
| Cost to build | High: `contenteditable`, composition, caret | Parser and formatter |

- **User evidence favours plain text** for known dates. Roselli reports text fields testing well
  and input masks failing in nearly every test; much of it is informal. GOV.UK uses three text
  inputs, says never to move focus between them automatically, and saw "hundreds of users" type
  month names; accepting those cut errors sharply
  ([date input](https://design-system.service.gov.uk/components/date-input/)).
- No controlled study comparing segments with one input was found.
- The APG's spin-button date picker is marked deprecated.
- One text input also fits what we have (TextField, NumberField's parse on blur, Field errors),
  and a controlled partial text has a precedent in Combobox.

## 9. Method

- BCD 8.1.14, chromiumdash, Mozilla product details, Node's release index, Apple's release notes,
  the Chromium, WebKit and Mozilla trackers, and published npm packages.
- Engines: Playwright 1.66 Chromium 160.0.8195.19 (beta; 159 run for section 3.3 only), Firefox
  162.0 (stable), WebKit 27.2 for Linux with ICU 70. Hydration was run in Chromium and Firefox.
- Scripts and outputs: `memo/platform-researcher/probes/24-date-temporal/`.

**Not checked:** screen readers; phones (pickers, keyboards, autofill); real Safari, including its
locale data and the date input's display language; Chrome for Android's locale data; a real IME
composition (full-width text was inserted directly); the Node version Cloudflare's own build uses
for the dev docs worker; tsdown's handling of the `lib` reference.

## 10. To report upstream (a human task)

- V8: nothing new. `553245554` exists; a backport to Node 26's V8 14.6 could be requested from
  Node.
- React: `38193` and `38679` exist. Worth adding there: a typed Server Function receives a string
  in production without any message.
