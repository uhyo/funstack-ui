# #307: a popover show the platform blocks is made a task later

Branch `dev/307`, worktree `../funstack-ui-dev307`. Plan: `memo/architect/307-plan.md`; rule:
conventions 3.9.2.3; changelog "2026-12-09, #307 implemented".

## What I did

- `internal/overlay/popover-show.ts`: `tryShowPopover`, `isBlockedShow`,
  `createBlockedShowRetry(retry, schedule)`. The retry object owns "one armed retry at a time"
  and the limit, so the three callers share it.
- Counting per armed retry, not per call: a Popover mounted open inside a hide makes **two**
  blocked `showPopover()` calls in the same task (measured in Chromium and Firefox; the second
  commit is probably the two-step mount or the mount reconciliation). A per-call count would
  throw at the first blocked retry. Amended the rule text.
- Toast Viewport: the region's `catch` swallowed everything; a blocked show thrown at the limit
  is recognised with `isBlockedShow` (still true after the throw: hidden, connected, popover)
  and rethrown. The retry callback goes through `handlers` (useLatest) so oxlint does not flag a
  ref read inside the `useState` initialiser; declared after `handlers` (otherwise oxlint's
  "accessed before initialised" warning).
- Tooltip: `schedule` is `timers.open(0, …)`, so a close cancels it; `showSoon` calls
  `reset()` (clears `armed`, since a cancelled timer never clears it).

## Test notes

- jsdom R8 needs "blocked per task", not "blocked N calls": the wrapper's first throw of a task
  arms its own `setTimeout(0)` that ends the task; it runs before the library's retry timer
  (armed after the throw returns).
- A "closed before the retry" jsdom row does not work: an urgent close renders with the old
  deferred value first, and that commit shows the popup (a commit that comes first decides by
  itself). Dropped it.
- R4 focus: the parent needs its own first focusable (`first`) before the child Trigger. The
  child's hide returns focus to its Trigger, inside the parent, so "focus not inside the
  parent" fails in Firefox for a legitimate reason.
- R2 controlled: the mounted Popover must adopt its facts (`open` + `onOpenChange`), or the
  re-open of the dismissed one and the refused re-show of the other hide each other forever.
- Mutation runner: scratch script that replaces one string, runs vitest, restores.
