# #304: InvalidStateError when onOpenChange hides and re-reveals an Activity mid-hide

Branch `dev/304` (worktree `../funstack-ui-dev304`).

## Root cause (verified)

Fact told at the closing `beforetoggle`; consumer `onOpenChange` hides an `<Activity>` and reveals
it in a microtask. Both commits run in the microtask checkpoint after the `beforetoggle` listener,
i.e. inside the browser's hide algorithm (hiding nesting count > 0).

1. Activity hide -> apply effect cleanup -> `afterDisconnect` -> `gate.stepOut(false)` ->
   `stepOutPopup`: `hidePopover()` (nested, completes at once, events off) + `flags.endClose()`.
2. Reveal -> apply effect: refused fact = committed open, popup hidden, `awaitingClose` false ->
   `showNow` -> `showPopover()` -> throws (spec, all engines).

Fixing only (1) exposed a second path: the reveal re-runs `reconcileOnMount` (layout effect,
`[]` deps; Activity reveal re-mounts effects). The popup still reads `:popover-open` mid-hide, so
it called `ctx.requestOpen(undefined, "platform")` -> the adopted case re-opened. Debugged by
logging `openChangeAction` calls ("action true" after the reveal) and wrapping `showPopover`.

## Fix

`use-popover-popup.ts`: `stepOutPopup` returns when `flags.awaitingClose()`; `reconcileOnMount`
skips while `awaitingClose()`. Browser's hide finishes; the `toggle` reaches the re-attached
listeners (flash case) or the #295 M1 same-element replay ends it (hidden-stays case).

Step out via `closes.hide` (popups that close when hidden) uses the same function; skipping is
fine there: the fact was already told at `beforetoggle`, and `close()` reports nothing while
`awaitingClose`.

## Rows

`fact-order.browser.test.tsx`: 4 rows (click outside / Escape x refused / adopted). Pre-fix:
refused rows threw in Chromium (both gestures) and Firefox (click outside). With only the
step-out guard: adopted rows re-opened (3 failures). Both guards: all pass. Reviewer's scratch
matrix (rev-295/scratch, plus a click-outside copy; StrictMode, uncontrolled, hide/flash) passes,
44 rows on Chromium+Firefox.

## Review nits (review-304 N1-N4)

- N1/N2/N3 documented (layer-gate.ts comment, nested-popups.md 3, popover.md 2.5); no code change.
- N4 row: stays hidden, click outside, refused. Without the sync check right after the reveal it
  passed with the guard removed too (both paths end shown again); the check "not shown in the
  reveal's commit" makes it fail without the guard (Chromium + Firefox, 2/2).
