# Review: dev/241 (head bf1f12f5), a Tab names its Panel only while the Panel is mounted

Design (master): conventions 1.1.1 "Tabs `aria-controls`", tabs.md 1 / anatomy / 6 / 9.1,
internal-hooks.md, CHANGELOG "2026-11-30, #241". Developer notes: memo/developer/issue-241.md.

**Verdict: acceptable with minor fixes.** No blocking finding. One should-fix: the design's
"a presence change re-renders Tabs and no Panel" holds only when the Root's `children` is an
element, not when it is a function.

## What I ran

- jsdom + jsdom-isolated: src/tabs, part-references, use-part-presence, src/csp: 6 files, 283
  passed. Browser, `FUNSTACK_BROWSERS=chromium,firefox`, src/tabs: 18 passed (9 per engine).
  The ui typecheck, `pnpm lint` and `pnpm format:check` pass. WebKit was not run.
- I put master's tabs-root / tabs-panel / tabs-tab / tabs-context back under the branch's tests.
  jsdom: 14 fail (13 Tabs rows in part-references, all but until-found, plus the roles row in
  tabs.test.tsx). Browser (Chromium): both new #241 rows fail. Matches the developer's claim.
- Server HTML: no change under src/csp/ in the diff; `default-mode-sweep.txt:114-115` (and the
  provider variant) still give both tabs `aria-controls`. The hydration row passes with no
  mismatch warning.
- Probe (scratch, not committed): count the renders of a component inside a Panel, then compare
  the branch with master. With element children: same counts as master (mount 1, switch 1). With
  `children={() => <>…</>}` (fresh elements): mount 2 (master 1), switch 3 (master 2). See S1.

## useKeyedPartPresence (internal/use-part-presence.ts)

- StrictMode: the double layout effects register, unregister, register; the per-key count ends
  at 1. The row passes. OK.
- Duplicate values: counted per key; the key stays present while one Panel is mounted (row). OK.
- Activity: a hidden `<Activity>` disconnects the Panel's layout effect, so the key goes away
  (keepMounted row). An `<Activity>` around the whole Tabs: the Panels unregister while hidden,
  then register again on reveal, and the Root's own effect re-runs. Consistent by analysis; no
  row covers it (N4).
- Suspense: a Panel that suspends in the transition never commits, so there is no reference;
  a boundary keyed around the Panel showing its fallback: no reference, then the reference on
  reveal (rows). A re-suspend of shown content hides it and disconnects its effects, so the
  reference goes away. Consistent with the "Hidden content" rule.
- keepMounted: until-found is mounted and registered; `true` is hidden in an Activity, so no
  reference until revealed, in the reveal commit (rows). OK.
- One commit that unmounts and mounts settles in one batched sync render (several `setPresent`
  calls in one layout phase). OK.

## Other checks

- Consumer tokens: the key is omitted, never `undefined` (tabs-tab.tsx:149). The row covers
  "mine" without and merged with the library's id across a switch. OK.
- The pending, rejected, controlled-ignore and rapid-arrow rows cover the states of tabs.md 6.
  The rapid row checks no dangling id after the middle actions settle and the final swap. OK.
- Act handling: `leaveActEnvironment()` is the shared helper; `onCleanup` restores the value
  after the test. It is needed because the VT commit's settle `setState` runs outside act.
  Correct. The existing fsui-tabs row needing it too is expected.
- The mount deviation (one settle render at every client mount, even when every Panel is
  mounted): acceptable. The default `keepMounted={false}` always has unmounted Panels, so the
  design's "when any Panel is unmounted" is already the common case; the extra case is
  until-found / all-keepMounted only. Avoiding it would need render-time bookkeeping. Once S1
  is fixed it costs a render of the Tabs only. Record it (N1).

## Findings

### Should-fix

**S1. The settle render re-runs the Root's function children: every Panel re-renders.**
packages/ui/src/tabs/tabs-root.tsx:178-180, 233-237. The presence state lives in `TabsRoot`,
so each settle (one at mount, one per switch commit) re-renders the Root and re-resolves
`children` / `render` / `className` / `style` through `useRender`. `children` may be a function
of state (tabs-root.tsx:108, `StateValue<ReactNode, TabsRootState>`). It then returns fresh
elements, and the whole subtree re-renders, Panels and their content included. Probe: a
component inside a Panel renders 2 times at mount (master 1) and 3 times per switch (master 2).
This contradicts tabs.md 6 "Mechanism" ("re-renders Tabs and no Panel") and implementation
task 2. Fix: hold the presence in a small component the Root renders around `element`
(`<TabsPanelPresence>{element}</TabsPanelPresence>`). It provides `has` and a stable `register`
(its own context, or a store created in the Root with useState). A settle then re-renders that
component, which bails out on the unchanged `element`, and its consumers, the Tabs. Add a
render-count row with function children.

### Nits

**N1. Record the mount deviation.** The CHANGELOG cost line (master, entry "2026-11-30, #241")
says the mount render happens "when any Panel is unmounted"; the implementation always does
one. The entry is on master and append-only, so add an implementation note entry (or the
tabs.md 6 sentence) when merging.

**N2. An unchanged set can still schedule.** use-part-presence.ts:93-97: `sync` compares with
the last *scheduled* set. A Panel remounted in one commit (key change) unregisters (schedules
`{}`) and registers again (schedules a new Set equal to the state). `has` changes identity, and
every Tab re-renders with the same output. Harmless; it could compare against the committed
state at flush, or be left as is.

**N3. Long JSDoc lines.** packages/ui/src/tabs/tabs-tab.tsx:95, 100, 101 run to 114-117 columns
(oxfmt does not wrap comments); the file otherwise keeps 100.

**N4. Missing rows.** No row for an `<Activity>` around the whole Tabs (hidden, then visible:
the selected tab names its Panel again). No render-count row (comes with S1).
