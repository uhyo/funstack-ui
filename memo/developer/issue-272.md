# #272 flaky jsdom focus rows

## Cause
jsdom 31 (bump #266) implements HTML focus fixup in its rendering loop:
`Window.js` `_requestFocusFixup` -> `setInterval(16.7ms)` started by any style invalidation
(`Document._clearStyleCache`) while an element has focus; each tick runs `focusFixup`, which
moves focus to body when the focused element is no longer a focusable area (e.g. under
`display: none` of a hidden popover/dialog). Our shims queue `toggle` / `close` with
`setTimeout(0)`. If the interval was already running (started by the click/focus a few ms
earlier), its tick can expire before the toggle timer, so focus is on body when the library's
listener runs. Shared-window CI load just shifts the odds; `-t` alone failed ~50% locally.

Verified with a blur-listener stack: failing runs blur from `focusFixup <- Timeout._onTimeout`,
passing ones from `returnFocusToTrigger`. Dialog row reproduced deterministically with a 14+ ms
busy-wait before `close()`.

## Fix
- Popover row (test only): library behaviour correct either way (focusWasInside recorded at
  beforetoggle; body -> trigger refused -> no-op). Row now keeps outer + popup rendered via a test
  stylesheet so fixup can't fire and the Trigger is focusable (mutation: canFocus => true now
  fails the row; before, trigger under display:none made `not.toHaveFocus` vacuous).
- Dialog: real library race (browsers can render between close() and the close event).
  `dialog-popup.tsx` records focusWasInside at beforetoggle(closed); close listener applies the
  rule if record || still inside. Design dialog.md 6.2 rule 1 amended + CHANGELOG entry.
  New rows: blur() inside the act stands in for the fixup; and a non-modal close begun with focus
  outside moves nothing.

## Notes
- jsdom 31 `blur()` works on non-focusable targets (whatwg/html#13157).
- Other `contains(activeElement)` sites checked: all synchronous before a hide, not at a queued
  event.

## Results
- Fix commit 488e1d4a on dev/272.
- 5 full `test:jsdom` runs (159 files, 7478 tests) green; 20 targeted runs of both rows green
  (before: the popover row alone failed about half the time).
- Branch CI run 47480185721 (workflow_dispatch).

## Follow-up dev/272b (review-272)
- L1: Dialog step-out clear was dead (tagged close event skips handleClose; every other close
  re-records at beforetoggle). Removed. New row pins the skip (container without Trigger so body
  at the event); it fails without the skip, with or without the clear.
- Popover companion fixup-first row (blur inside act).
- Fallback "still inside" kept; row for it (later beforetoggle listener) keeps the dialog
  rendered, since the fallback itself loses to a fixup-first order.
- Stress mode: FUNSTACK_FOCUS_FIXUP=microtask (src/__tests__/vitest.jsdom.setup.ts, testing 10.3).
  Pre-#272 rows fail 3/3 under it. Node-env files in the jsdom project: guard `typeof window`.
