# Calendar

Status: **accepted** (#356; decided by the user on 2027-01-01); implemented in
`packages/ui/src/calendar/`. The first date component;
`design/dates.md` (conventions 18) holds the rules it shares with `DateField` and `DatePicker`,
and this document does not repeat them.

Inputs: `docs/vision.md`, `design/conventions.md` (2.3, 2.5, 3.2, 6), `design/dates.md`,
`design/collection.md` (17.4, 17.5, 17.11), `docs/research/date-temporal.md` (sections 3, 6,
7), the WAI-ARIA APG date picker dialog example, prior art (React Aria `Calendar` and
`RangeCalendar`, Ark UI `DatePicker`), and the prototypes in `memo/architect/356-dates.md`.

What it is: one month of days, in the page, from which the user chooses a day, or a range of
days. Its days can depend on data that loads per month.

A "section N" below is a section of this document; "18.x" is `design/dates.md`, "17.x" is
`design/collection.md`, "research N" is `docs/research/date-temporal.md`.

## Decisions at a glance

1. **A month that loads shows within 50 ms, with its days busy** (section 3). The old month does not
   stay. The busy days are drawn by the library; the loaded days replace them when the data is
   there, with no minimum time.
2. **`Calendar.Month` is a Suspense boundary of the library's**, the second after Toast's
   (conventions 6). That is what makes the shortest code right.
3. **The shown month is urgent state** with a handler, `onMonthChange`, not an action. A save
   that is pending does not hold the keys.
4. **Choosing a day is a request**, `valueChangeAction`, as every other control (section 4).
5. **The keys are the APG's date grid keys**, not the collection's (section 5).
6. **A range is two picks**, designed here and shipped after the single day (section 6).

## 1. Anatomy

```tsx
import { Calendar } from "@funstack/ui/calendar";

// The shortest Calendar. `Calendar.Grid` with no children renders the weekday names and the days.
<Calendar.Root defaultValue="2027-01-15" valueChangeAction={(date) => date && saveDue(date.toString())}>
  <Calendar.Previous>‹</Calendar.Previous>
  <Calendar.Heading />
  <Calendar.Next>›</Calendar.Next>
  <Calendar.Grid />
</Calendar.Root>

// The same, written out. Each part's default children are the line below it.
<Calendar.Grid>
  <Calendar.Weekdays />
  <Calendar.Month>
    {({ month }) => (
      <Calendar.Days>{(date) => <Calendar.Day date={date} />}</Calendar.Days>
    )}
  </Calendar.Month>
</Calendar.Grid>
```

| Part | Element | Notes |
| --- | --- | --- |
| `Root` | `div` | State and context. `role="group"`, named by the Heading. Carries `data-pending`, `data-disabled`, `data-readonly`. |
| `Heading` | `div` | The shown month as text (`January 2027`), `aria-live="polite"`. `format` takes `Intl.DateTimeFormat` options; the default is `{ month: "long", year: "numeric" }`. A function `children` receives `{ month }`. |
| `Previous`, `Next` | `button` | One month back or on. Default `aria-label`: `"Previous month"`, `"Next month"` (conventions 11). `aria-disabled` when the whole month is outside `min` / `max`. |
| `Grid` | `table` | `role="grid"`: the container and the one Tab stop (17.4). Named by the Heading. Carries `aria-busy`, `data-pending`. |
| `Weekdays` | `thead` | One row of `th scope="col"`: the short weekday name as text, the long one in `abbr`. `format` is `"narrow"`, `"short"` (default) or `"long"`. |
| `Month` | `tbody` | The region that shows one month. `children` is a function of `{ month }`. **A Suspense boundary** (section 3). `transition` as every content region (section 9). |
| `Days` | `tr`s | The weeks of the month it is in. Calls `children(date)` once per day of the month. `busy` marks every day busy. |
| `Day` | `td` | One day. `date` (required), `disabled`, `busy`. Default children: the day's number. |

- **A week is a row of seven cells.** The cells before the first day and after the last are
  empty `td`s: the days of the neighbouring months are not shown (section 12).
- **`Calendar.Day` is the item**: it takes focus, it is what a press picks, and it carries the
  state (`aria-selected`, `aria-current`, `aria-disabled`, `data-*`).
- A generator with a function per day is new in the library (a collection has none, 17.1). A
  calendar's days are not the application's data: the library computes them.

## 2. State

| State | Props | Lane |
| --- | --- | --- |
| The chosen day | `value` / `defaultValue` / `valueChangeAction` | A request: transition, optimistic, awaited (section 4) |
| The shown month | `month` / `defaultMonth` / `onMonthChange` | Urgent. The `Month` region and the Heading render `useDeferredValue` of it |
| The wanted day | none (internal) | Urgent, a ref: the day the keys act from while it is not on screen (section 5) |
| The range being chosen | none (internal); `state.anchor` | Urgent (section 6) |

```ts
// Calendar.Root
value?: DateLike | null;
defaultValue?: DateLike | null;
valueChangeAction?: (next: Temporal.PlainDate | null, details: CalendarValueChangeDetails & Rejectable) => unknown;
month?: MonthLike;
defaultMonth?: MonthLike;
onMonthChange?: (next: Temporal.PlainYearMonth, details: CalendarMonthChangeDetails) => void;
min?: DateLike;
max?: DateLike;
today?: DateLike;          // 18.6
locale?: string | readonly string[]; // 18.5
weekStartsOn?: 1 | 2 | 3 | 4 | 5 | 6 | 7; // 18.5
disabled?: boolean;
readOnly?: boolean;
name?: string;             // a hidden input with the ISO string
form?: string;
```

- **`next` is `null` only for a form reset to an empty value** (`reason: "platform"`). The UI
  cannot deselect: picking the chosen day again does nothing.
- **Why the month is not an action.** Measured: a month change made in a transition waits for
  every pending async action of the page. With a save of 1.5 s pending, PageDown showed the
  next month after 1.5 s. As urgent state with a deferred render it showed in the same time as
  with nothing pending (conventions 3.2, "the deferred render is not a transition for React's
  async actions"). A controlled `month` is set with a plain `setState`, as `inputValue` is.
- **`onMonthChange` reports** a move by a key, by `Previous` / `Next` (`reason: "activate"`),
  and the month following a value that changed from outside (`"platform"`).
- **The first month**: `month` or `defaultMonth`, else the month of the value, else of today
  (18.6).
- **The month follows the value.** When the committed value becomes a day that is not shown,
  the month moves to that day (a date typed in a DatePicker's field). Not while an action is
  pending: a controlled value then goes through what the older saves gave, which can be a day
  that the server corrected. When nothing is pending any more, the month of the value shows,
  unless the user has gone to another month since the first pick that was pending (a form reset
  starts anew). Not since the newest one: when its save fails after an older one succeeded, the
  month would go back to the older day. With a
  save that never ends, a change from outside is therefore not followed.
- **Month and year menus** need no part: the application renders its own controls and sets a
  controlled `month`.

## 3. Months that load

The days of a month need no data; only what the application knows about them does
(availability, a price). The component that reads that data suspends inside `Calendar.Month`:

```tsx
<Calendar.Root today={today} min={today} valueChangeAction={(date) => date && book(date.toString())}>
  <Calendar.Previous>‹</Calendar.Previous>
  <Calendar.Heading />
  <Calendar.Next>›</Calendar.Next>
  <Calendar.Grid>
    <Calendar.Weekdays />
    <Calendar.Month>{({ month }) => <FreeDays month={month} />}</Calendar.Month>
  </Calendar.Grid>
</Calendar.Root>;

function FreeDays({ month }: { month: Temporal.PlainYearMonth }) {
  const taken = use(takenDays(month.toString())); // a Set of ISO days; the app caches the promise per month
  return (
    <Calendar.Days>
      {(date) => <Calendar.Day date={date} disabled={taken.has(date.toString())} />}
    </Calendar.Days>
  );
}
```

That is all the code. There is no `<Suspense>` to write and no loading state to hold.

### 3.1 What happens

The user presses PageDown on 10 January. The data of February takes 600 ms.

| When | On screen | Focus | Keys |
| --- | --- | --- | --- |
| After 50 ms at most | Heading "February 2027". The days of February, each busy: `aria-disabled="true"`, `data-busy`. Grid `aria-busy="true"` | 10 February (busy) | Every move key works. Space and Enter on a busy day do nothing |
| PageDown twice more | March, then April, each at once (busy days are already showing) | 10 March, then 10 April | The same |
| The data of April arrives | The days of April, the taken ones disabled. `aria-busy` gone | 10 April, the loaded cell, in that commit | A pick works |

- **The busy days are the library's**: `Calendar.Month` renders its `fallback` (default
  `<Calendar.Days busy />`) for the month that was asked for in a second `<tbody>`, and keeps
  rendering the application's days from the deferred month in the first one, which is `hidden`
  and `display: none` while it is of another month. Two elements, because the first may hold a
  boundary that is not hydrated yet, whose rows React cannot hide one by one. `ref` and `id` are
  the first one's; `className`, `style` and `render` apply to both. React finishes that deferred render when the data is there, and the same commit shows
  the loaded days and removes the busy ones.
- **No minimum time.** Measured in Chromium: with data that takes 20, 50, 150 and 600 ms the
  loaded days replaced the busy ones after 81 to 98, 67 to 93, 167 to 193 and 639 to 647 ms.
  A month shown through a Suspense fallback stayed busy for at least 300 ms in every case
  (React throttles the reveal of a fallback), which is why the busy days are not one.
- **A month whose data the application has already** (its promise is settled and React has
  read it) shows loaded, after one render. For that, the busy days are held back for 50 ms after a
  request made from a loaded month: without the hold they would show for one frame, and the
  focus would move twice. Until then the screen and the focus are as before the key.
- **Every month on the way is requested.** Three PageDowns start the loads of February, March
  and April. The application's cache keeps them for the way back.
- **A save that is pending changes nothing of this** (section 2).
- **The first render** has no older month to keep: `Calendar.Month` is a `<Suspense>` boundary
  whose fallback is the same busy days. On the server the busy month is in the first HTML and
  the loaded days stream in. This one reveal has React's 300 ms minimum.
- **`fallback` on `Calendar.Month`** replaces the busy days, for an application whose days have
  content of their own (a price):
  `fallback={<Calendar.Days busy>{(date) => <PriceDay date={date} />}</Calendar.Days>}`.
- **The application's own boundary inside** works as everywhere (conventions 6): one that is
  already shown keeps the library's busy days until its content is ready; one that is new for
  the month shows its own fallback.
- **A load that fails** throws where the application read it, to its error boundary.

### 3.2 The alternative that was prototyped: the old month stays

The same code with no busy days: the month changes in the deferred render only, and React keeps
January until February's data is there. Measured with data of 600 ms:

| | The old month stays | The new month at once, busy (chosen) |
| --- | --- | --- |
| After PageDown | January, `data-pending`, for 640 ms | February after 50 ms (10 to 30 ms without the hold) |
| Focus | Stays on 10 January for 640 ms | 10 February, with the month |
| Space meanwhile | Must be refused: the day it would choose is not on screen | Refused on a busy day, which says so (`aria-disabled`) |
| Three PageDowns, 150 ms apart | January until 750 ms after the last one, then April | February, March, April, one after the other |
| A screen reader | Hears nothing until the data arrives | Hears the new day with the month, and again when it has loaded |
| Data in 50 ms | February after about 80 ms, never busy | The same, or busy from 50 ms to about 80 ms |

The old month is better only when every load is fast, and there the chosen design is within a
frame of it. With a slow load it leaves the focus on a day of a month the user has left.

## 4. Choosing a day: the save

```tsx
<Calendar.Root value={due} valueChangeAction={async (next) => { await saveDue(next?.toString() ?? null); setDue(next); }} />
```

As every single value (conventions 2.3, 2.5, 3.2):

- A click, Enter or Space on a day **requests** it: `valueChangeAction(next, details)` runs in
  the Root's transition.
- **At once**: the day is `aria-selected="true"` and `data-selected` (optimistic). `data-pending`
  is on the Root, the Grid, the day that was picked and the day it replaces, until the action
  settles.
- **The action rejects**: the selection returns to the saved day, and the error goes to the
  application's `ActionErrorProvider`, unless `details.reject()` refused the request (2.4).
- **Another pick meanwhile** shows at once and waits; only the newest is passed to the action
  (2.5).
- **Nothing is disabled while pending**, and the month can change.
- `details` is `{ reason, event, previous }`.
- **A held Enter or Space picks once** (17.6 rule 4), and not at all when the press began elsewhere.
- **Not picked**: a disabled day, a busy day, any day of a `disabled` or `readOnly` Root, and by
  a click on interactive content in the day (a link, a button, an input), as in a Grid's row
  (`grid.md` 4; `internal/interactive-content.ts`).

## 5. Focus and keyboard

Real focus (17.4): every `Day` renders `tabindex="-1"`, the Grid `tabindex="0"` and hands focus
to the **entry day**: the day that last had focus, if it is shown; else the chosen day (the
start of a range); else today; else the first enabled day of the month; else its first day.
While a day has focus, the library writes `tabindex="0"` on it and `-1` on the Grid, through the DOM: with both at `-1`, WebKit takes Tab
to the first stop of the popover around the calendar, and the user cannot leave it by Tab. Both are written back
when the focus leaves the Grid, or goes to the Grid itself, and when the Grid unmounts or an `<Activity>` hides it: the Grid is the one stop again.

| Key | Does |
| --- | --- |
| ArrowLeft / ArrowRight | One day back / on (mirrored under `rtl`, 14.1), into the neighbouring month |
| ArrowUp / ArrowDown | One week back / on |
| Home / End | First / last day of the week |
| PageUp / PageDown | One month back / on |
| Shift+PageUp / Shift+PageDown | One year back / on |
| Enter, Space | Picks the day |
| Escape | Only while a range is being chosen (section 6); otherwise not handled |
| Tab / Shift+Tab | Leaves the grid |

- **Date arithmetic, not the registry.** A move computes its day with Temporal
  (`add`, clamped to the month's length), so it reaches days that are not mounted. These keys
  are the APG's for a date grid and differ from 17.7 in PageUp, Shift+PageUp and Enter.
- **A move to a day that is not shown** sets the **wanted day** and the month (urgent). The
  Day for the wanted day takes focus in the commit that mounts it. Until then focus stays
  where it is, **every key counts from the wanted day** (three quick PageDowns are three
  months), and Space and Enter do nothing. Focus leaving the Grid drops the wanted day.
- **When a focused day is replaced** (the busy days by the loaded ones), the day of the same
  date takes focus in that commit, before paint (the mechanism of 17.5).
- **Month moves keep the day of the month they started from**: PageDown from 31 January goes
  to 28 February, and again to 31 March.
- **No day on screen** (the month failed to load, or is not hydrated yet): focus stays on the
  Grid, and the move keys count from the number of the day that last had focus, else from the
  entry day.
- **Disabled and busy days take focus** (3.10 rule 3): a user can read why a day cannot be
  chosen.
- **Other content of the Month** (the Retry of an error boundary, a button in a day) may go
  while it has focus: removed, or hidden by React while the days load again. Focus then goes to
  the day it would enter on, the busy one first, and waits on the Grid while there is none. It
  is never on the body, and not taken back when the user has moved it elsewhere. Enter and
  Space on such content are its own.
- **`min` and `max`**: a move beyond the limit goes to the limit's day, but never the other way:
  on a day before `min` (it can be clicked), ArrowLeft, ArrowUp, Home and PageUp do nothing, and
  ArrowRight goes to `min`. The same at `max`.
- **The ends of Temporal's range**: a key or a month button does not go to a month that has days
  which are no dates (September 275760 and April -271821).
- **`Previous` and `Next`** change the month and keep focus on the button, also when the last
  month is reached (`aria-disabled`, never the native `disabled`).
- **A popup inside a day** owns its own events (17.12).

## 6. Ranges

`selectionMode="range"` on the Root, fixed at mount (3.1); the default is `"single"`.

```tsx
<Calendar.Root
  selectionMode="range"
  defaultValue={{ start: "2027-01-10", end: "2027-01-14" }}
  valueChangeAction={(range) => range && saveStay(range.start.toString(), range.end.toString())}
/>
```

```ts
interface DateRange { readonly start: Temporal.PlainDate; readonly end: Temporal.PlainDate }
interface DateRangeLike { readonly start: DateLike; readonly end: DateLike }
// value / defaultValue: DateRangeLike | null; the action receives DateRange | null (null: a form reset)
```

- **Two picks.** The first sets the **anchor**: urgent state of the library, nothing is
  dispatched. While there is an anchor, the range from it to the focused or hovered day shows as
  a preview (`data-range-preview`), and the saved range does not show. The second pick
  dispatches one request with `start` before or equal to `end`. Picking the anchor again is a
  range of one day, and so is a double click on a day: conventions 3.9.21 is about what lies under a popup that has closed, and does not
  make the second click on a day no pick. The range that is the value already is no request.
- **The preview** goes to the day that the user last moved to, by focus or by the pointer; when the pointer leaves the Grid,
  to the focused day. By `pointermove`, not `pointerover`, which also comes when a month changes under a pointer that
  rests. Not for touch. It goes only as far as a range can (below). It has `data-range-start` and `data-range-end` on
  its ends as a range has. Only the anchor is `aria-selected`.
- **Escape drops the anchor**, and the saved range shows again. Focus may leave the Grid
  between the two picks (to press `Next`); the anchor stays, and Escape drops it from anywhere in the Root. That Escape is consumed, so
  that a popup around the calendar stays open. A form reset drops the anchor too, and so does a Root that becomes `disabled` or
  `readOnly`, and an anchor whose day becomes disabled or goes outside `min` / `max`. The end of an older save, and a value from outside, do not.
- **Shift+click, Shift+Enter, Shift+Space** pick the end from the start there is (the anchor,
  else the saved start) in one step. Without either it is a first pick. From a saved start that is disabled, or over a disabled
  day, nothing happens. There are no Shift+arrow ranges: Shift+PageUp is the year. A press with Shift selects no text.
- **A range holds no disabled day that is shown.** While there is an anchor, the days beyond
  the nearest disabled day on either side cannot be picked as the end: they are disabled meanwhile (`aria-disabled`, `data-disabled`).
  The disabled days of every month that was shown count, as they were last. Busy days say nothing. A month that was never
  shown between the two ends is not known to the library: the application's action refuses
  such a range with `details.reject()`.
- **Shown as**: `aria-multiselectable="true"` on the Grid; `aria-selected="true"` and
  `data-selected` on every day of the range; `data-range-start` and `data-range-end` on its
  ends. Pending as section 4, on the days whose selection differs.
- **The month** follows a value that changes (section 2) to the range's first month, unless a month of the range shows: the user who has
  picked an end in March stays there. Between the two picks it does not follow at all, nor afterwards to a value that came then. Focus enters at the anchor, else at the start.
- **Two ends in the wrong order** in a prop are swapped, with a development warning.
- **Inside**, a range is one string (`"2027-01-10/2027-01-14"`, 18.2 rule 4).
- **In a form**: `startName` and `endName`, two hidden inputs. Between the two picks they have the saved range: the anchor is neither a text nor a
  value but a gesture that has begun, as a Slider's drag, and the Calendar has no control that the browser could report on. (A DatePicker shows
  the half range as text, and refuses: `date-picker.md` 5.)
- **What a screen reader is told**, by `ariaNotify` on the Grid. After the first pick `"Start: Sunday, January 10, 2027. Choose the end date."`, and the
  same again when the focus comes back into the Grid while an end is to come (not by a press, whose click speaks for itself). After the second pick the range, by
  `Intl`'s `formatRange`, also when it is the saved one. Nothing at a move in the preview, nor at Escape. `announce({ start, end }, state)` on the
  Root replaces both texts: `end` is `null` after the first pick, and a returned `null` is silence.
- Two months side by side will be `Calendar.Grid offset={1}` (section 12, not built).

## 7. `min`, `max`, `disabled`, today

- **`min` / `max`**: the days outside are disabled, as a `Day` with `disabled`.
- **A day with `aria-disabled` alone** is a disabled day in every respect, as one with `disabled`, also for a range (section 6).
- **A disabled day**: `aria-disabled="true"`, `data-disabled`, focusable, never picked. A chosen
  day that is disabled stays chosen.
- **`disabled` on the Root**: `aria-disabled` on the Grid, `data-disabled` on every part; the
  move keys and the month buttons still work, nothing is picked, the hidden input is disabled.
  **`readOnly`**: the same, and the value is posted.
- **Today** (18.6): `aria-current="date"` and `data-today` on the day.

## 8. ARIA and attributes

| Part | ARIA | Data attributes |
| --- | --- | --- |
| Root | `role="group"`, `aria-labelledby` → Heading | `data-pending`, `data-disabled`, `data-readonly` |
| Heading | `aria-live="polite"`, `aria-atomic="true"` | |
| Grid | `role="grid"`, `aria-labelledby` → Heading, `aria-busy`, `aria-multiselectable` (range), `aria-disabled`, `aria-readonly` | `data-pending` |
| Weekdays | `th scope="col" abbr` | |
| Day | `aria-label`: the full date (`dateStyle: "full"`); `aria-selected="true"` on a chosen day; `aria-current="date"`; `aria-disabled` | `data-selected`, `data-today`, `data-disabled`, `data-busy`, `data-pending`, `data-range-start`, `data-range-end`, `data-range-preview`, `data-weekend` |

- **The label holds the full date**, because focus can jump a month. An application whose day
  has more to say passes its own `aria-label`.
- No `role="application"` (research 6.1).

## 9. ViewTransition

`Calendar.Month` takes `transition` (5.2). The month change is a deferred render, so the
boundary animates the old days out and the new ones in. Types: `fsui-calendar`;
`fsui-calendar-next` / `fsui-calendar-prev` for the month; none for a pick in single mode (5.3).

Stated cost: React holds later deferred commits until a running view transition ends
(conventions 5.1), so with a `transition` repeated PageDown shows each month only after the
animation before it. Without the prop there is no boundary and no wait. In a month that loads, the
busy days show at once and the loaded days animate in, with the same types.

## 10. Server rendering and hydration

- The server HTML is complete when the month is known (18.6): the Heading, the weekday names,
  the days with their labels, the chosen day, one Tab stop, the hidden input. Days that load
  are busy in the first HTML and stream in. The Grid has no `aria-busy` there until the
  hydration: its start tag is written before the days that load are known. The busy days are
  `aria-disabled` from the start.
- Before hydration the Grid takes focus and nothing else happens (17.9).
- **State by subscription** (17.11): a `Day` reads its selection, the anchor and the preview
  from the Root's store, because `Calendar.Month` is a Suspense boundary that may hydrate late
  and an urgent context change above it would replace its server HTML with the fallback.
- Every text comes from 18.5's function, so the server and the browser agree where their locale
  data does.

## 11. Async walkthroughs

1. **A pick that fails.** Click 14 January: selected at once, pending. The action rejects after
   a second: the selection returns to the 10th, the error is reported.
2. **A pick, then a month change.** Click the 14th (a save of 1.5 s), PageDown at once: February
   shows, busy, then loaded; the save ends meanwhile and the Root's `data-pending` goes.
3. **A month changes while its days load, and the user Tabs away.** The wanted day is dropped;
   the loaded days replace the busy ones and nothing takes focus.
4. **A range across a month that loads.** Pick 28 January (anchor), PageDown twice, pick
   3 March while March is still busy: refused. After the load, pick it: one request. February
   was on screen only busy, so the application's action checks it.
5. **The first month, server-rendered with `today`.** The HTML has the busy days of the month;
   the loaded days stream in and replace them; focus is not in the Grid, so nothing moves.

## 12. Not in the first version

- **Several months** side by side: `Calendar.Grid offset={n}` shows the month `n` after the
  Root's. The arithmetic and the focus rules are written for it.
- The days of the neighbouring months in the first and last week; a fixed number of six weeks.
- Week numbers; year and decade views; several separate days (`selectionMode="multiple"`).
- A range that skips disabled days.
- Other calendar systems (18.4).

## 13. To verify at implementation

- With a screen reader (none was used): what is announced for the focus moving to a busy day and
  again to the loaded day of the same date; `aria-selected` on the chosen day only; the live
  Heading together with the focused day's label.
- Safari itself (Playwright's WebKit was used), and a touch screen.
