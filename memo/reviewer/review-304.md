# Review of #304 (dev/304: fix 7b49ef72, merge a82f3171)

Issue: `InvalidStateError` when a Popover's `onOpenChange(false)` hides an `<Activity>` around it
and reveals it in a microtask (review-295 R1). Fix in
`packages/ui/src/internal/overlay/use-popover-popup.ts`: `stepOutPopup` returns while
`flags.awaitingClose()`; `reconcileOnMount` does not request an open while `awaitingClose()`.
Design: popover.md 2.5, nested-popups.md 3, overlay-open-state.md 3.9.2.1 table row, CHANGELOG.

## Verdict: ACCEPTABLE (merge as is). One follow-up issue (F1), nits optional.

## Verification

- Worktree on origin/dev/304, Chromium + Firefox (WebKit cannot start here).
- The 4 new rows pass. Mutation check of the developer's claim, both confirmed:
  - step-out guard removed: the 2 refused rows fail in Chromium, the click-outside refused row in
    Firefox (Escape rows pass in Firefox: Playwright key-dispatch microtask artefact, as
    documented in the row comment).
  - reconciliation guard removed: the 2 adopted rows fail in Chromium, click-outside adopted in
    Firefox (re-opened).
- Scratch matrix A (nested Popover in a controlled Popover; the child's `onOpenChange` closes the
  parent; child uncontrolled / adopted / refused; no Activity, Activity around the child hidden,
  flashed; click inside the parent / Escape; then re-open both): 36/36 pass on the branch. On
  master the 3 "refused, flash" rows throw (the #304 bug through a nested popup). No regression.
  Probe: the parent's close does not commit mid-hide here (its `deferred` lags), so the parent's
  `closeNested` + `hidePopover()` never runs inside the child's hide in this shape.
- Scratch matrix B (Activity around the *parent*; the child's fact hides it, stays hidden or
  flashes): the "stays hidden" rows (12) pass on both; the "flash" rows (9 of 12) throw
  `InvalidStateError` on master **and** on the branch (F1).
- Scratch files kept outside the repo (session scratchpad, rev304/).

## Correctness of "a step out does nothing while a hide is awaited"

Who calls `stepOutPopup` while `awaitingClose`:
- `afterDisconnect` (Activity / Suspense hide in the fact's commit, mid-hide): the browser hide
  completes on its own. Flash: the `toggle` reaches the re-attached listeners. Stays hidden: the
  `toggle` is lost and the wait now lasts until the reveal, where the #295 M1 same-element path
  (`flags.attach` `ended`, `hidden()` true) ends it a timer task later. Before the fix the step
  out ended the wait at once; now it is held across the hidden period. Nothing reads it there
  (effects disconnected; parent walks find the child not shown). Fine.
- A parent's `stepOutNested` / `closeNested` / `hideLayer` while the child is mid-hide: skipping
  leaves the child to the browser; if the parent's `hidePopover()` then runs inside the child's
  hide, "hide all popovers until" nested-hides the child (events off) and the child's outer hide
  aborts with no `toggle`. Same element, listeners attached, wait never ended would be stuck, but
  this shape needs a synchronous parent hide inside the child's hide: only a boundary around the
  parent does that, which detaches the child too, so the M1 reattach ends it (matrix B "hide"
  rows pass). Not reachable through a controlled parent close (matrix A).
- `closes.hide` (Menu submenus, popups that close when hidden): skipping is consistent; the
  following `!flags.awaitingClose()` check already suppresses the second report. Before the fix
  that path ended the wait first and could have reached `closes.report()` for a fact already told.
  An improvement.
- Different element / unmount: not through `stepOutPopup` (`gate.connected()` false, or the
  #159 `replayLostFact` path). Unchanged.
- Never-ending hide: a closing `beforetoggle` always ends in a hidden popup (not cancelable); the
  only way to lose the end is a lost `toggle`, covered by the same-element replay or #159.

`reconcileOnMount` skip: at a true mount `awaitingClose` is false, so the pre-hydration case is
unchanged. The only stale-true window is "stays hidden, `toggle` lost"; if a script showed the
popup natively while the boundary was hidden (listeners detached), the reveal would find it open,
`ended` would not schedule (`hidden()` false), and reconciliation now skips: the Root is not told
until its next `toggle`. Before the fix the step out had ended the wait and reconciliation would
request the open. Contrived (needs a script `showPopover()` on a `display: none` popup); not worth
code. N3.

## Findings

### Blocking

None.

### Should-fix

None.

### Nits

- N1 `layer-gate.ts` `stepOut`: after `driver.current.stepOut(current)` returns without hiding
  (#304 guard), the gate still sets `stepped = true` and `returning = true`. Benign as measured
  (the refused re-open is quiet anyway; `commit(false)` clears both for an adopted fact), but
  `isSteppedOut()` reads true for a popup that is closing by a fact until its `toggle`. Either
  accept and say so in nested-popups.md 3, or let the driver report whether it hid.
- N2 popover.md 2.5 new paragraph: "Both are reached when the fact's commit hides an Activity
  ... and a later commit inside the same hide reveals it". The step-out guard is also reached
  when the boundary stays hidden (no reveal), and there it changes behaviour: the wait is kept
  until the reveal's same-element replay instead of ending at the step out. Worth one sentence.
- N3 (above): reconciliation with a stale wait and a native show while hidden. Note only.
- N4 Tests: the only "stays hidden" committed row (`fact-order.browser.test.tsx` ~497) is
  uncontrolled and Escape, so in Firefox it does not reach the mid-hide path that the fix now
  changes. A click-outside, refused variant of it (comes back after the reveal) would pin the
  "wait held until the reveal" behaviour in all engines. Scratch matrix A covers it nested.

### Follow-up issue

- F1 (pre-existing, same class as #304, not fixed by it): the `InvalidStateError` is reachable
  through *another* popup's step out. Nested Popover in a Popover, an `<Activity>` around the
  parent; the child's `onOpenChange(false)` hides that Activity and reveals it in a microtask.
  The parent's step out (not awaiting) hides the parent inside the child's hide, and the reveal's
  `showNow` of the parent calls `showPopover()` inside it. Chromium: click and Escape, all child
  modes (6/6); Firefox: click (3/3). Same on master. HTML throws on any show while any popover
  hide runs, so a per-popup `awaitingClose` cannot cover it; a fix would need a document-level
  "a popover hide is running" record (set at any closing `beforetoggle` heard, cleared at the
  end of that dispatch's microtask checkpoint / next task) that defers library shows, or a
  catch-and-retry of `InvalidStateError` in a task. Contrived; low priority.
