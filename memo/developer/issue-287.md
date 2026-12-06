# #287: first pick's close/value wait for the closing List's Suspense

Branch `dev/287` (on `dev/280`). Source: #285 / dogfood 10 F15; TW probe in the PO scratchpad.

## Cause

Pick → search "" (6.2 label rule) + close in the same event. The close hold keeps Popup children
through the hiding commit (non-urgent); `useDeferredValue` gives the latest ("") there; the List
suspends under its shown boundary → React holds the commit, and since all transition lanes render
together, the value transition too.

## Fix

Root: `shown` state {query, stale} updated during render while `popover.deferred`; context gets
`shownQuery/shownStale/shownEmpty` for Popup, List, Empty. Input stays live (first attempt froze
`ctx.stale` for everyone and broke Input state `stale`).

## Not fixed: `multiple`

Listbox stays open after a pick, text cleared → List renders "" while shown → stale old results
(designed) but the value transition (data-pending, controlled value) waits for "" too (React batches
transition lanes). Chip is optimistic so visible UI is right. Reported to lead for a decision.
Options: accept + document; or keep the search un-cleared until the value commits (worse: list
refresh waits for the save).

## Tests

jsdom: combobox-label.test.tsx "#287" (3 modes). Browser: "the first pick with an async search"
(no exit / CSS exit), Chromium + Firefox, fail without fix. Changed "the same with an async search".

Decision (lead): (a) accept + document. Done in combobox.md 15.3 and the docs multiple list.

## Follow-ups (dev/287b)

Review-287 findings 1-3: Popup render-prop query row, frozen stale/busy in the CSS-exit browser row
(Chromium holds through the exit; Firefox releases first), keepMounted in 6.2. Live `shownEmpty`
mutation survives (held list has options); noted in CHANGELOG.
