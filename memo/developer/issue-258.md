# #258: a hidden layer keeps nothing shown inside it (2026-12-01)

Branch `dev/258`. Follow-up of #247 ("Not covered" in its CHANGELOG entry, review-247 S2).

## Mechanism

- `layer-gate.ts`: a gate now also keeps the gates of the popups inside it (`adopt`, called by
  every nested apply run; never removed by the effect cleanup, pruned when the nested element is
  disconnected), and offers `stepOut(popoversOnly)` / `rejoin()` per nested layer.
- `use-apply-open-state.ts`:
  - end of every run: if this popup is hidden, `gate.stepOutNested(false)` (deepest first,
    popovers and dialogs), after its own hide. This is what reaches nested Popups whose effects
    the `<Activity>` already disconnected (the ref is detached too; `see` keeps the element).
  - `showNow`: `stepOutNested(true)` (popover parts only), show, flush, `rejoinNested()`.
  - every run sets `gate.setRejoin(...)` (this run's show decision), cleanup clears it.
  - `stepOut` is required in the driver; `hiddenByLayerShow` (popover parts true, Dialog false).
- Dialog `stepOut`: `close()`, marker only while `popupRef.current === element`.

## Findings

- A nested Popover comes back after a reopen-during-exit even without `rejoin` in Chromium: the
  step out's `toggle` calls `setShown(false)`, which re-renders its Popup, whose apply queues on
  the gate. A nested Dialog's `close` re-renders nothing: only `rejoin` covers it.
- Firefox and WebKit (CI) run no exit for a `<dialog>` with `overlay`/`display` allow-discrete transitions in
  these rows: content released at the close. Case 2 rows assert `held` only in Chromium.
- Nested modal Dialog inside a `keepMounted` Dialog that closes: stayed `:modal` (page inert),
  and the reopen put the outer above it. Fixed by the same walk.

## Measured (Chromium + Firefox)

- Whole change disabled (sweep, rejoin, pre-show step out): 66 failures = all 33 rows per engine
  of the new file's case 1 + nested modal + case 2 (case 2 then failed at the step-out check),
  plus the S2 row of nested-open-on-mount.
- Only `rejoin` disabled: 4 Chromium rows fail (case 2, nested modal Dialog).
- Sweep + rejoin + pre-show step out disabled, case 2 only: the Popover rows fail in Chromium
  (the issue's symptom: the container's show hides the nested popup).

## Release note

A popup left open inside a Dialog, AlertDialog or Drawer that closes now leaves the screen with
it and comes back when it reopens. Before, a Combobox, MultiSelect, Menu, Popover or other popup
open inside a `keepMounted` dialog stayed in the top layer after the dialog closed: invisible,
yet the first to take an Escape or an outside click, and a Dialog open inside one kept the whole
page inert. A dialog reopened while it was still fading out could also close the popup inside
it and report `onOpenChange(false, { reason: "dismiss" })` although the user did nothing. The
nested popup now stays open in state while its container is closed and is shown again, above
the container, when the container opens; no callback is called (#258).

## Review fixes (review-258)

- B1: dialog step out no longer marks `libraryClose`; one-shot capture `close` listener tags the
  event (`steppedOutCloses` WeakSet in dialog-popup.tsx), `onClose` ends the wait and returns.
  Repro rows: Escape after close/reopen. Old code fails nested-Dialog rows (Chromium no-exit 2,
  Firefox 4).
- S1: hide branch steps out nested first for dialog containers. 8 focus rows, all fail with old
  order in both engines.
- S2: `adopt` amortised prune (PRUNE_MIN 16, doubling). jsdom row.
- N1 documented as known limit; N2/N3 comments.

## Re-review fixes

- RB1: tag only `event.target === element`; RN1: per-element pending count, one permanent capture listener; RN2: tagged branch ends no wait. Two-level rows: 8/8 fail with 97bad43b code.
