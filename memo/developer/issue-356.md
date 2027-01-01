# #356: Calendar (single day)

Branch `dev/356`, 2027-01-01. Code: `packages/ui/src/calendar/`, `packages/ui/src/internal/date/`.

## How a month that loads is built

- The Root holds the urgent month. `useDeferredValue` of it goes down in a context that changes in
  deferred renders only (`CalendarShownMonthContext`); everything urgent goes through the store, so that
  no context change reaches a `Month` that is still dehydrated.
- After 50 ms (`BUSY_DELAY`) the store says `covering`, and `Calendar.Month` renders a second `<tbody>` with the
  busy days of the asked month. The first one is `hidden`. Hiding single rows is not possible: they may
  be server HTML that React has not hydrated.
- Focus (`calendar-focus.ts`) is not React state. A day that unregisters with focus parks it on the
  Grid; the day of the same date takes it in the same commit. `settle()` covers the commits in which no
  day registers (the covered month comes back).

- Other content with focus (a Retry) is watched with a `MutationObserver` while it has focus. An error
  boundary that is reset and suspends again keeps its old row in the document, `display: none`, until the
  content is there; the browser takes the focus away at the next frame. Chromium and the others differ in whether
  `focusout` is sent for an element that goes, so a `focusout` to nothing is judged in a microtask.
- The month follows the value only when nothing is pending (`followed`, `userMoved` in the Root). A list of
  the picks was tried first; a day that the server corrects is in no list.

## Testing

- jsdom: a tree that suspends in its first render must be rendered in an async `act`, or React never
  retries it.
- A test that hydrates a stream that is still open needs `document.readyState` to be `"loading"`: in a loaded
  document React takes a pending boundary (`$?`) for one the server gave up, and reports "The server
  could not finish this Suspense boundary". This is the harness, not the component.
- jsdom's role for a `<td>` in a `role=grid` is `cell`; the browsers say `gridcell` (checked with the
  accessibility tree in Chromium).
- Shared suites: rows of a date component have `needsTemporal`; the completeness checks still see them on
  Node 24, and `runnable…` leaves them out of the render.
- The full jsdom suite on Node 24 under a load average above 25: `popover-turns.test.tsx` times out and breaks
  the rest of its worker (`isolate: false`). Alone it passes. CI is the place to look.
- WebKit on this machine: see `issue-333.md`.

## Open

- No screen reader was used. To listen for: the focus moving from a busy day to the loaded day of the
  same date, and the live Heading together with the focused day's name.
- The Calendar is not a `Field` control and has no `required`; the design says nothing about it.
- The server HTML of a first month that loads has busy days, but no `aria-busy` on the Grid until the
  hydration (the Grid is rendered before its rows).

## DateField

- `read-date.ts` knows a locale only from `Intl`: the order of the numbers from the field's own numeric
  format, the names from a week and a year of samples. A word can be a weekday and a month in the same
  language (Spanish `mar`), so a name has both roles and the rest of the text decides.
- The parser was run over 62 locales and 7 formats in Node and the three engines without a failure. The
  repo keeps 21 locales (`read-date-round-trip.ts`). The first read of a locale costs 3 to 7 ms.
- "Not a date" is a custom validity with the browser's `pattern` message. `Field` overwrites that slot
  for `validate` and server messages, hence `ownMessage` in the Field contract (`field-form.md` 7.1).
- Firefox's validation bubble takes the next click; a browser test must cancel `invalid` before it clicks.
- Not checked: a phone's keyboard, a screen reader, the real Safari.
- After the review: every row of the parser had a right answer in mind. The test that finds the rest asks the
  other way round (`read-date-slips.test.ts`): is the text a way to write the day that came back?
- React's `onInput` on a `<form>` runs before `onChange` of the input in it, and a native listener of the form before
  both. What a form may post must be written in a capture listener on the input itself.
- An autosave at every key commits. The text must stay as typed then (`isCommitted`): a re-format in the middle
  of `2026/9/15` turned the next key into `2026/09/015`.
- `DateField.Value` and the hidden input have one source (`textValue`): what is in words is what the form posts.
