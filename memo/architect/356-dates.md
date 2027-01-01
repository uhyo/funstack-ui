# #356 date components: working notes (architect)

Design: `design/dates.md` (conventions 18), `design/components/calendar.md`. Research:
`docs/research/date-temporal.md`.

## Prototypes (2027-01-01, Chromium 160, React 19.3.1, plain React, no library code)

Temporary browser tests, deleted after the run. A month grid whose days come from
`use(load(month))`, focus on `td tabindex="-1"`, a "wanted day" ref for a key whose target is not
mounted, a day that takes focus in its layout effect when it is the wanted day, and a day that
hands the focus to the table in its layout cleanup when it is removed with focus.

Times are from the key press, sampled per animation frame; the Playwright key press itself
costs 40 to 60 ms of them.

### A. Three ways to show a month that loads (data 600 ms)

| | old month stays (deferred, no boundary) | Suspense fallback of busy days, keyed per month | library busy days + content from the deferred month |
| --- | --- | --- | --- |
| PageDown: new month on screen | 640 to 750 ms | 60 to 110 ms | 7 to 34 ms (no key driver: `setState`) |
| focus meanwhile | old day | new day (busy) | new day (busy) |
| Space 100 ms after | refused (target not shown) | refused (busy) | refused (busy) |
| 3 PageDowns, 150 ms apart | January until 756 ms after the last, then April | Feb, Mar, Apr at once each; April loaded 600 ms after its press | the same |
| focus events when the data arrives | table, then the day | table, then the day | table, then the day |
| loads started by 3 PageDowns | Feb, Mar, Apr | Feb, Mar, Apr | Feb, Mar, Apr |

### B. How long a month is busy, by load time

| load | Suspense fallback | library busy days |
| --- | --- | --- |
| 20 ms | 300 to 330 ms | 81 to 98 ms |
| 50 ms | 300 to 345 ms | 67 to 93 ms |
| 150 ms | 300 to 330 ms | 167 to 193 ms |
| 600 ms | 612 to 639 ms | 639 to 647 ms |
| a month loaded before | not busy at all (loaded after 7 to 81 ms) | busy for 4 to 24 ms, then loaded |

- The floor of the fallback column is React's throttle of a fallback's reveal (300 ms).
- The last row of the right column is why the design holds the busy days back for 50 ms. The
  hold itself was not prototyped.
- First mount in the right column is a real fallback: 300 ms floor, once.

### C. A pending save (an app's `startTransition(async)` of 1.5 s) and PageDown

| month state | new month on screen |
| --- | --- |
| urgent `setState`, grid renders `useDeferredValue` | as with nothing pending (keep: 680 ms; busy: 60 ms) |
| `startTransition(() => setMonth())` | after the save: 1490 ms (busy days then) or 2100 ms (old month stays) |

So the month is urgent state with a handler, not an action.

### D. tsdown and the `lib` reference

`/// <reference lib="esnext.temporal" preserve="true" />` at the top of a source file whose
exported types name `Temporal.PlainDate`: tsdown 0.23.7 (tsgo, TypeScript 7.0.2) emitted the
declaration without the line. `Temporal` types resolve in this repo (`lib: ESNext`).

## Not done

- No screen reader. No Firefox or WebKit run of the prototypes.
- Nothing about DateField's parser.
- The 50 ms hold, streaming of the first month, `offset` grids: designed, not prototyped.

## DateField parser prototype (2027-01-01, Node 26.14)

`memo/architect/356-date-parser.mjs` (`node memo/architect/356-date-parser.mjs table`). A sketch
of `date-field.md` 4, not the implementation: it has no `min`/`max` objects beyond the year, and
its word list is built by formatting twelve months in five formats.

- Round trips of `dateStyle` short, medium, long and full in en-US, en-GB, de-DE, fr-FR, ja-JP,
  ko-KR, hu-HU, ar-EG, pl-PL, es-ES: all read back as the same day.
- Found by running it, now rules: a year-first text must be month then day in every locale
  (`2026-09-05` was 9 May in en-GB); `Sep` is not a month name in en-GB (`Sept` is), hence the
  prefix rule; `2026年9月5日土曜日` needs the weekday after the markers ignored.
- Format names from `Intl.DisplayNames`: `month/day/year`, `day/month/year`, `Tag.Monat.Jahr`,
  `jour/mois/année`, `年/月/日`, `년. 월. 일.`, `év. hónap. nap.`.

### Browser messages (Chromium 160, Firefox 162; WebKit did not launch here)

| | Chromium | Firefox |
| --- | --- | --- |
| `pattern` mismatch | "Please match the requested format." | the same |
| with `title` | the same (the title is only in the bubble) | "Please match the requested format: day/month/year." |
| `type="date"` below `min` | "Value must be 01/01/2027 or later." | "Please select a value that is no earlier than 01/01/2027." |
| `value = "2027-02-31"` by script | value `""`, `badInput` false | |

The limit in the range messages is in the browser's format (en-US here), whatever the page says.

## DatePicker prototype (2027-01-01, Chromium 160 and Firefox 162)

The library's Popover with two buttons as days, a readonly input showing `useOptimistic` of the
value, and a save of 800 ms in the app's own transition started by the pick. Mouse and Enter, a
save that succeeds and one that fails: 40 rows, the same in both engines.

| the pick closes by | Root | closed after |
| --- | --- | --- |
| `hidePopover()` | uncontrolled | 0 ms |
| `Popover.Close` | uncontrolled, no action | 0 to 1 ms |
| `Popover.Close` | uncontrolled with `openChangeAction` | 771 to 818 ms |
| urgent `setOpen(false)` | controlled with `openChangeAction` | 0 ms |
| `Popover.Close` | controlled with `openChangeAction` | 758 to 828 ms |

Text after the pick: the picked day in every row. Focus after the close: the Trigger in every
row. After a failed save: the saved day, popup closed, focus on the Trigger. Combobox for
comparison (no `openChangeAction`, `valueChangeAction` of 800 ms): closed after 0 ms, focus on
the input. So the picker's close of a pick is a fact (date-picker.md 2.1).
