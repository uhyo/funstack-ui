# #270 step 1: flaky browser rows (developer notes)

Branch `dev/270-flakes` from origin/master 1015d447. Source: reviewer's
`memo/reviewer/refactor-audit-2.md` 1.1, issue #275.

## Causes

1. **AlertDialog "unrelated updates" controlled row: a library bug, not a slow poll.**
   The failing poll is the third show (`setShown(true, kind)` after a hide). The failure
   screenshot in an old worktree (`agent-a5ec07a8f8fa5a07a/.../alert-dialog.browser.test.tsx/`)
   shows the dialog closed long after the failure: never shown, not late.
   Mechanism: the library's own `close()` fires `beforetoggle(closed)`, which sets
   `awaitingClose`; the apply effect skips a show while it is set. If the re-open commits before
   the `close` event's task (under load Chromium runs that task after the poll's timer and
   React's scheduler task), the show is skipped, and the echo's `close` handler re-rendered
   nothing (`exit.afterClose` returns at once with `transition`; dialogs have no shown mirror),
   so the dialog stayed closed with committed `true`.
   - Without `transition`: the hold release re-renders, no bug.
   - Popover-based popups: `onToggle` calls `setShown(...)` (Root mirror) -> re-render -> apply.
   - Real-engine probe (scratch, not committed): re-open in a microtask after the library's
     `beforetoggle(closed)`. Without fix: Chromium stays closed, Firefox recovered (by chance of
     its event order). With fix: both open.
   - Fix: `dialog-popup.tsx` handleClose: echo + `ctx.deferred` -> `decideAgain()` (local
     `useReducer`). Row: overlay-open-state-suite "a controlled close, then a re-open before the
     close's event: shown" (with and without `transition`); the transition one fails for
     Dialog, AlertDialog, Drawer without the fix.
   - Design: dialog.md 2.5 "The re-open race" amended.
   - The Dialog file has the same row; it could flake the same way (the reviewer just happened
     to see AlertDialog).
2. **Tabs axe row**: confirmed by a MutationObserver probe: when "Billing settings" is
   inserted, the Billing tab has no `aria-controls` and `__reactViewTransition` is set. The
   presence update is flushed in React's spawned work after `ready`. Test fix: poll the
   attribute.
3. **two-step-mount #245 row**: pure budget. 40 tries x React's 300 ms reveal throttle = 12 s
   floor; measured 13.4 s alone (Chromium and Firefox) vs 15 s default timeout. Lost clicks
   would fail `handled === delivered`, not time out. Row timeout = 40 x 3 s bound + 10 s.
4. **escape-last #195 nested Dialog row** (new, seen under doubled load): `closed` read after a
   `settle` that only checked `.open`; the `close` events are tasks. Moved into the settle.

## Not done / notes

- Two-step-mount row logs React act() warnings ("An update to Root ... not wrapped in act")
  although `mountRoot` leaves the act environment; harmless, not investigated.
- `pnpm lint` warns on `combobox-root.tsx:1077` (pre-existing).

## Found under load (6 full Chromium runs with the jsdom suite looping beside them)

Runs 1, 4, 5, 6 green; run 2: close-watcher-group hydration rows (Menu / Popover in a modal
Dialog: the inner reported `"dismiss"`, so `toggle` came before the dialog's `close`); run 3:
latest-intent #251 ("the save is still pending": clicks took 1.0-1.3 s each, the 1.5 s save
ran out). None of the three target rows failed.
- close-watcher-group: Chromium now accepts either order (as WebKit); design 3.9.16 Escape row
  amended. Firefox kept exact.
- latest-intent: the save is a promise the row settles (`releaseSave`), teardown settles it too.

## Firefox full runs

- ff run 1 (jsdom load beside): green; #245 row 16.5 s (over the old 15 s default).
- #245 row alone x5 under load: 16.9, 17.6, 13.3, 13.4, 13.4 s, all pass.
- ff run 2: not-held HoverCard row (no VT recorded). Cause: the pointer a previous file left
  over the Trigger's spot (Firefox hovers on mount). Two-file probe (zz-a leaves the pointer,
  zz-b mounts the card): open at mount without the fix (2/2 runs with a-first order), closed
  with it. Fix: setup `beforeAll` parks the pointer bottom-right.
- ff run 3 stopped (setup changed under it).

## Round 3 (final tree, Firefox and Chromium full runs at the same time)

- Chromium x3 alongside Firefox: one fail, latest-intent #256 Dialog row ("closed within 100 ms";
  the screenshot shows it closed). Load; budget now AT_ONCE_MS, as the other rows (the save no
  longer ends on a timer, so the budget does not carry the discriminator).
- ff run 4: green.
- ff run 5 (with Chromium x5 beside it): green; #245 row 14.0 s.
- Final Chromium x5 (d95b5d12 tree, Firefox beside): all green.
- Branch CI d95b5d12: https://github.com/uhyo/funstack-ui/actions/runs/47491167578 (green).
