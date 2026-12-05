# Review of dev/270-flakes (head 6675e531, code d95b5d12)

Reviewed 2026-12-05 against `memo/developer/refactor-270-flakes.md`, issue #275, dialog.md 2.5,
overlay-open-state.md 3.9.16 and the CHANGELOG entry.

## Verdict

**Merge.** The Dialog fix is a real library fix and correct; I reproduced the bug on master in
real Chromium and Firefox and saw the branch fix it. The loosened close-watcher assertion is
scheduling, not a rule. None of the test-only changes weakens a row or hides a library bug; two
of them make rows stricter. No findings above nit.

## Checks

- format, lint, tsc: clean.
- jsdom dialog, alert-dialog, drawer: 778 pass.
- Browser, Chromium + Firefox: dialog, alert-dialog, drawer, tabs, escape-last, latest-intent,
  close-watcher-group: 357 pass, 3 skipped.

## 1. `dialog-popup.tsx` `handleClose`: `decideAgain` on the echo while committed open

- **The new suite row kills the bug.** "a controlled close, then a re-open before the close's
  event" passes 14 / 14 across the `describeOverlayOpenState` members. With `decideAgain()`
  removed, the `transition="pop"` variant fails for Dialog, AlertDialog and Drawer (3), and the
  popover-based members pass (their `setShown` mirror re-renders). That matches the developer's
  mechanism.
- **Real engines.** Throwaway probe: a controlled Dialog. At the library `close()`'s
  `beforetoggle(closed)`, a microtask re-opens with a synchronous `act(() => setOpen(true))`,
  so the deferred render commits before the `close` task.

| | no `transition` | `transition="pop"` |
|---|---|---|
| master, Chromium and Firefox | shown (`bt-open` before `close`) | **stays closed** (`close`, no `bt-open`; ends `open=false` with committed `true`) |
| branch, Chromium and Firefox | shown | shown: one `bt-open`, one `close` |

  With a plain `flushSync` re-open, the deferred render lands after the `close` task and master
  recovers on its own. That is the normal case; the race needs the deferred commit inside the
  window, which load or a fast scheduler gives.
- **Correctness:**
  - *No loop.* `decideAgain` runs only in an echo's `close` handler. The re-render it causes
    shows the dialog and fires no `close`.
  - *No double show.* If the apply effect already showed the dialog, the extra run finds it
    shown and does nothing. The probe saw exactly one `beforetoggle(open)`.
  - *Refused vs accepted.* An accepted library close has committed `false`, so `ctx.deferred`
    is false and nothing happens. A direct close that a controlled parent refuses re-renders
    once, and the apply effect's `closedByStepOut` (`shared.open` false after the report) keeps
    it hidden as designed. Facts (`echo` false) take the old path.
  - *Step outs* never reach `handleClose`: `onClose` returns early for `steppedOutCloses`. So
    nothing re-shows a stepped-out dialog early.
  - *Fresh state.* `handleClose` is read through `useLatest`, so `ctx.deferred` is the latest
    committed value. If the re-open's deferred render has not committed yet, nothing fires; that
    later render runs the apply effect with the wait already ended and shows the dialog.
  - *StrictMode.* A state bump has no effect to double. On an unmounted Popup it is a no-op.
- **Design text** (dialog.md 2.5): accurate, and it says why only the dialog needs it (no shown
  mirror, no hold release with `transition`).

## 2. close-watcher-group hydration rows: Chromium accepts either order

**Justified.** The library rule is unchanged (3.9.2: a popup removed before its event is not
reported; one whose event arrives is a fact). Which applies depends on whether the dialog's
`close` task or the inner `toggle` task runs first. Those are separate queued tasks, and the
developer saw Chromium run them in the other order under load. The row still rejects two reports
and a wrong reason; it only allows both documented outcomes, as it already did for WebKit.
Firefox stays exact.

Nit: Chromium no longer pins its usual order. If a deterministic "removal not reported" row
matters, keep one elsewhere (the jsdom suite with a fixed order).

## 3. Test-only fixes

- **tabs axe row: fine.** The lag it waits through (Panel text in the DOM a frame before the
  Tab's `aria-controls`) is the safe direction: `aria-controls` never names an unmounted panel,
  and the row still checks that General has none. Waiting for the view transition before axe
  is correct.
- **#245 per-row timeout: fine.** Every assertion stays: popup placed each try,
  `delivered >= 2 * TRIES`, `handled === delivered`, no view transition. A lost click still
  fails the count.
  - Nit: "40 tries can never need more than 120 s" ignores each try's `expect.poll` for `#hit`
    and a click straddling the 3 s mark. The +10 s margin covers it in practice.
- **escape-last: fine, and stricter.** The order check is inside `settle`. `closed` only ever
  appends, so a wrong order never becomes right and still fails at the timeout.
- **latest-intent: stronger.** The save no longer ends on a timer, so "while the save is
  pending" holds for as long as the row runs, and `savePending()` is still asserted after the
  urgent changes. The #256 budget at `AT_ONCE_MS` (300 ms) is fine for the same reason: the
  discriminator is the pending save, not the budget. `onCleanup(releaseSave)` leaves no pending
  action lane for the next row.
- **Pointer parked before each file: fine, no masking.** It removes pointer residue between
  files in Firefox's shared mouse (#62). Firefox opening a HoverCard that mounts under a
  resting pointer is the platform's event, not a library bug. The corner (2 px from the bottom
  right) is outside the toast region (16 px inset). The one bottom-right element I found, the
  toast re-raise row's `manual` cover popover, does not react to hover.
