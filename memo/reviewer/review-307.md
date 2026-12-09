# Review of dev/307 (981d5017): a popover show the platform blocks is made a task later

Issue #307; plan `memo/architect/307-plan.md`; rule conventions 3.9.2.3 (design e9110a08,
amended on the branch). Worktree on origin/dev/307, `pnpm install --frozen-lockfile`, `pnpm build`.

## Verdict

Acceptable with minor fixes. The library change is sound; the one blocking item is a timing-
dependent jsdom row that is red on the branch CI.

## Runs

- Branch CI 48298146038: browser Chromium, Firefox, WebKit pass; **`ci` job fails** in
  `test:jsdom`: `blocked-show.test.tsx:68` ("blocked in every task: the third blocked retry is
  thrown"), `expected 2 to be 3`.
- Local: `pnpm test:jsdom` passes (8223), 10 repeats of the new jsdom files pass, also under CPU
  load. Browser (Chromium + Firefox) `internal/overlay popover menu toast tooltip hover-card
  select combobox`: 62 files, 2226 passed.
- CI failure reproduced locally by making the test wrapper's `showPopover` busy-wait 3 ms per
  call: fails the same way with `flushTasks(5)`, passes with `flushTasks(20)` (all four rows).
- Scratch probes (Chromium + Firefox, all pass): P1 `onOpenChange(false)` mounts a Popover
  `defaultOpen`, click outside and Escape: the new popup's first button ends focused (focus
  return of the dismissed one does not undo it, whichever of retry/`toggle` comes first);
  P2 controlled confirm mounted with `open` and closed by a consumer `setTimeout(0)` armed in
  the handler (runs before the retry): never shown, no error, opens later from its Trigger;
  P3 mounted-open Popover with a nested `defaultOpen` Popover: both shown after the retry.

## Findings

### Blocking

B1. `packages/ui/src/internal/overlay/blocked-show.test.tsx:63-68` (and `:52` for the 1/2-task
rows): a fixed `flushTasks(5)` / `flushTasks(blocks + 2)` assumes how many macrotasks a retry
round takes (library timer, then React's scheduler task for the commit). On a slow runner the
third round has not happened yet: CI red. Wait for the condition instead (flush rounds until
`caught` was called / until `counts.shown === 1`, with a bound), then assert the counts and the
"no further calls" part with an extra flush.

### Should-fix

S1. Toast Viewport limit path untested: `toast-viewport.tsx` `catch` rethrow
(`if (isBlockedShow(region, error)) throw error;`) can be deleted with no test failing (no
toast test throws `InvalidStateError`). One jsdom row with a `showPopover` wrapper that always
blocks for the region: the error reaches an error boundary. Same for the Tooltip's limit (it
throws from a timer callback, so `window` `error`).

S2. `fact-order.browser.test.tsx` R3 ("mounts a Popover open and unmounts it in a microtask"):
`not.toContain("return")` passes vacuously if the confirm Popup never mounted or never tried to
show. Add `expect(types).toContain("throw")` so the row proves the blocked path was taken.

### Nits

N1. `popover-show.ts` `isBlockedShow` JSDoc says the other causes of `InvalidStateError` are
the excluded ones; HTML also throws it for an element in fullscreen, a document not fully
active, and a `beforetoggle` listener that changed the `popover` type (that last one is the
design's own limit example). All are classified "blocked" and retried twice before the third
throws: behaviour fine, comment imprecise.

N2. The row count (`createBlockedShowRetry`) is reset only by a show that returns or a commit
that no longer wants the popup; a retry commit that decides not to show while still open
(queued on a hidden enclosing layer, `awaitingClose`) leaves it, so "three tasks in a row" can
span unrelated gestures. Needs three separate hides in a row without a success; theoretical.

N3. R4's focus assertion is `byId("first")).not.toHaveFocus()`, weaker than the plan's "the
active element is what it was before the return" (developer explains the Firefox reason). OK.

N4. Tooltip `showSoon` with another tooltip open: when `show()` is blocked the other is still
hidden at once, so for one task neither is shown. Invisible in practice.

### Follow-up (not for this branch)

F1. Menu's `reshow` with a blocked show half: the popup stays hidden, the retry commit shows it
as a new open (open generation bump, initial focus), and the Menu effect does not re-run
`capturePointer` (its `shownKey` already holds the new key). Not shown to be reachable (needs a
context-menu move committed inside a hide); record only.

## Checked, no finding

- `isBlockedShow` does not swallow: disconnected element (spec step 2 or validity: rethrown),
  no `popover` attribute (NotSupportedError, rethrown), already open popover during a hide
  (Firefox throws, Chromium returns silently per upstream-303-304: the library never shows an
  open popup, and an open one is rethrown), open `<dialog>`/modal dialog (rethrown).
- Every library `showPopover()` goes through `tryShowPopover` (grep: none left besides
  `closed-display-check.ts`'s feature test). Menu, HoverCard, Combobox, MultiSelect,
  NavigationMenu, Popover via `usePopoverPopup`; Viewport; Tooltip JS path.
- Retry after state changes: unmounted (guarded; React's no-op too), committed closed (`reset`
  plus the apply effect's `!ctx.deferred` path, `clearQuiet`, nested closed), Activity hidden
  (no effect runs; the reveal decides), element replaced (effect reads `popupRef`).
- `showNow` returns before `gate.shown()`/flush/`rejoinNested`; nested popups stepped out stay
  returning and come back with the successful show (P3, R5). `quietNextShow` restored only when
  taken by this call.
- Limit throw: Popup and Viewport from a layout effect (error boundary, jsdom R8 covers the
  Popup); Tooltip from a timer/listener (`window` error).
- #304 `awaitingClose` untouched; #308 not made worse (Dialog shows unchanged; the retry's auto
  show finds the dismissed popover already hidden; R1 reopens it).
- Mutation table in the changelog is consistent with the code read; not re-run.
