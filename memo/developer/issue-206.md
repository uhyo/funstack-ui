# #206: pending actions hold every other transition (option (d))

Branch `dev/206` (worktree). Design: aaf358fe (conventions 2.3 to 6, internal-hooks 3.4,
testing 10.1, CHANGELOG #206 entry). Architect paper and prototype: `origin/design/206b`
(`memo/architect/pending-entanglement-206.md` part 2, `probes-206b/`; not on master, the master
copy of the paper is part 1 only).

Probes of this spike: `memo/developer/probes-206/` (copied out of `packages/ui/src/probe206/`,
which was deleted before every commit).

## Spike

- **S1 types on the deferred commit** (`spike.browser.test.tsx`, `s1b.browser.test.tsx`;
  Chromium and Firefox). One owner, idle and busy: exactly one view transition, types
  `fsui-tabs`, `fsui-tabs-next` and one instance type; none at the commit that ends the
  unrelated action. Two owners in one task: one view transition with both owners' types (one
  commit). Second dispatch less than a frame after the first, idle: the second owner's types
  land on the first commit, and its own commit has none. The awaited path does the same in
  Firefox at a one-frame gap (`[+2inst] [+0inst]`), so it is React's per-root type queue, not
  the deferred commit. At 50 ms both paths give each dispatch its own view transition with its
  own types. Counted as passed. WebKit: CI (S6).
- **S2 the `animated` gate**: a hook owner with types inside a consumer `<ViewTransition
  default="consumer">`, companion on and off: the same view transition count, idle (1) and busy
  (1 at the dispatch, 1 at the end of the unrelated action, which happens without the companion
  too and has no types). The companion is free: `animated` dropped, the companion starts
  whenever there are types.
- **S3 the narrower rule** (prototype kept as `narrower-rule.use-controllable-action.ts.txt`):
  (a) ok: the library value is not held, the action's `setState` is a transition update (held).
  (b) ok: the jsdom suite passed apart from the expected rows. (c) ok: a synchronous throw
  reached the boundary once (`reportError` 0); `reject()` before return wrote nothing and
  reported nothing. (d) ok: the checkable suite's veto-warning rows passed. (e) ok: no React
  warning. **(f) fails**: an uncontrolled Tabs whose panel reads consumer state set in a
  synchronous `valueChangeAction`, with an unrelated action pending: the panel renders the new tab
  with the old consumer state for the whole unrelated action (jsdom log: `panel=b filter=a` until
  the save resolves); idle, one commit with both. That is wrong content for longer than the
  deferred render, so the fallback: **any action prop means the awaited path**.
- **S4 mixed burst**: under the fallback a burst can only mix when the action prop comes and goes.
  Hook rows: single-valued shows and keeps the urgent value, the older dispatch commits nothing,
  its rejection is reported; set-valued ends with both changes.
- **S5**: button row 15 rewritten for both paths. `escape-last` (two Escapes on nested non-modal
  Dialogs) passes: not deferring facts was the whole fix. Drawer touch drag (#232) failed once in
  the full Chromium run (`33.33px` for `40px`), passed 3/3 alone on the branch and 3/3 on master's
  code; load flake.
- **S6 WebKit**: CI, see the final report.
- **S7 readers of `committed`**: see the table in the CHANGELOG entry.

## Implementation notes

- Two epochs: the design had one epoch both drop optimistic patches (urgent path, facts) and,
  through `useDeferredValue(epoch)` lagging, make `deferred` jump to `committed` (facts). With one
  counter every urgent write would skip its own deferred render. Split into the drop epoch and the
  fact count (`epoch`).
- `latestInFlight()` reports an urgent write until a commit contains it (a `written` state counter
  read back through `useLatest`). Without it, StrictMode's re-run of a mount reconciliation
  dispatched twice (Checkbox, Switch, Menu hydration rows).
- `useNativeSelectValue`: the adoption's microtask-scoped `adopted` ref outlived the urgent
  mount-reconciliation dispatch and re-applied the adopted option; a platform dispatch clears it.
- `useOwnerRequest` (new): the pending state of an action-less Close part / closing Menu.Item.
  Render-time adjustment, not an effect (oxlint `set-state-in-effect`).
- Overlay root: `OverlayRootState.committed` became `deferred`; every reader was a content or
  shown-state reader. Tabs context likewise. Accordion and Collapsible alias `deferred` as
  `committed` in the Root.
- Always awaited, because a library wrapper is always passed as the action: Combobox's value
  (`runValueAction`), Slider / NumberField commit (`runCommit`), Menu checkbox and radio items.
  Not covered by the urgent path; their opens are.
- The shared overlay suite harness always passed an `openChangeAction`, so none of its rows ever
  ran the urgent path; it now has mode `"urgent"`.
- HoverCard browser row: a card mounted under the pointer the previous row left on its Trigger
  opens at mount, before the spy. `cleanup` unhovers.

## Gates

See the final report (local Chromium + Firefox, CI with WebKit).

## Review fixes (review-206.md, origin/review/206)

- S1: Slider keys its controlled value on JSON (new array identity flashed data-pending); row in slider.test.tsx, fails without the fix.
- S2: alert-dialog.md walkthrough 4, menu.md Item without action, dialog.md 3.4 and close row, popover.md Pending and Close row.
- S3/S4: AlertDialog page Cancel bullets; wrapper exceptions (#251) on Action props, Combobox palette, skill item 3.
- S5: Tabs urgent-path suspending row.
- N1 fixed: a fact is undeferred only while committed equals the fact value (factNext state). N2 fixed: adoptFact re-targets the urgent intent.
- N3: router probe (uSES store, Chromium + Firefox) in probes-206/router.browser.test.tsx: panel switches 20-60 ms after the Tab in a deferred commit with a VT; Back no types; click none idle, fsui-tabs-next when busy; wrapping navigate changes nothing.
- N4: comments wrapped.
