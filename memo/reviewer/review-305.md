# Review of #305 (dev/305, fix bea2ed1e, merge 083e4aa6)

Every library-mode Dialog/AlertDialog/Drawer opening resets `returnValue` to `""`: in the opening
`beforetoggle` unless a close still waits for its `close` event, in `handleClose` after reading the
value when the element is open again (deferred reset), and in `reconcileOnMount`. JS-free left to
the browser. Verdict: **acceptable** (no blocking or should-fix; one follow-up for a pathological
multi-close-in-one-task case that the fix does not make meaningfully worse in practice).

Ran in a worktree: build; jsdom dialog, alert-dialog, drawer (13 files, 919 pass); browser
dialog, alert-dialog, drawer in Chromium and Firefox (8 files, 286 pass). WebKit not run (CI green).

## Mutation checks (jsdom, dialog-return-value.test.tsx)

- No fix: 9 of 10 rows fail (JS-free passes), as claimed.
- Without the `handleClose` deferred reset: only "a show before an earlier close's event" fails.
- Without the reconcile reset: only the hydration row fails.
- Without the `!flags.awaitingClose()` guard: the wait row fails.
Claims in the CHANGELOG entry hold.

## Focus points

- #303 kept listener: a detached element has no `beforetoggle` listener, so nothing resets in
  between; `handleClose` reads `element.returnValue` (the listener's own element) before its
  reset. OK.
- #159 replay: `handleClose(lost, ...)` reads the old element's value; the reset is guarded by
  `lost.open` (normally closed). The new element is fresh (`""`), so the skipped reset at its show
  (wait still set while replaying) loses nothing. OK.
- Refused fact re-show: fact read after `endClose`, the re-show's `beforetoggle` resets. Row exists.
- Consumer `close(v)` / `requestClose(v)` while open: fact carries v, next opening resets. A
  consumer write to `returnValue` while closed is wiped by the next opening (by design 8.2).
- `method="dialog"`: library path is `close(value)` (echo, no fact); a `stopPropagation()` opt-out
  closes natively with the submitter value, read by the fact. OK.
- `experimental_closedBy` native light dismiss closes with a null result (no write): covered by the
  `beforetoggle` reset, independent of the close path. No dedicated row (nit N2).
- StrictMode: double layout effect / ref callback only repeat an idempotent reset.
- Engines: dialog `beforetoggle` ships in current Chromium, Firefox, Safari; the vision's policy is
  latest stable only, so no older engine to cover.

## Findings

### Follow-up F1: several closes and shows in one task

Probe (jsdom, temporary file, removed), one task, script calls:
- `close("a"); showModal(); close()`: facts `["a", "a"]`. The second close belongs to an opening
  that should have started at `""`, so `""` is expected. Same as before the fix (not a regression).
- `close("a"); showModal(); close("b"); showModal()` (controlled, refused): facts `["b", ""]`.
  Before the fix `["b", "b"]`: the first event's deferred reset (dialog open again) erases the
  value the second close wrote before the second event reads it. The first fact's `"b"` is the
  platform's overwrite and cannot be fixed by reading at the event.
A complete fix would snapshot `returnValue` at an opening `beforetoggle` inside a wait (that is
the value the pending close left), reset at once, and have each `close` event take the oldest
snapshot (FIFO), falling back to `element.returnValue`. Only worth it if script-driven multi-close
bursts matter; record as a low-priority issue or as an accepted limitation in 8.2.

### Nit N1

`dialog-popup.tsx:537-540` comment "a show since its `beforetoggle` left `returnValue` for this
read" is hard to parse; e.g. "A show during this close's wait skipped its reset: read this close's
value first, then reset for that opening."

### Nit N2

No row for `experimental_closedBy` native light dismiss after a reopen (Chromium-only feature;
the reset is close-path independent, so low value).
