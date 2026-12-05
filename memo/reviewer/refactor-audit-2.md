# Refactoring audit 2: test safety net and test health (#270)

Reviewer audit, 2026-12-05, of `packages/ui/src` at origin/master 0df41e7 (beta.11). Read-only:
no tracked source or test file changed. Mutations ran in a scratch `git worktree` (node_modules
symlinked, `tsdown` build first), one at a time, each reverted before the next; the worktree was
removed afterwards. Follows `refactor-test-safety.md` (#157, 2026-11-24), whose "add before
refactoring" list landed in test/157-safety-net (review-157-safety-net.md) and is not repeated.
Source duplication is the architect's (memo/architect/refactor-audit-2.md); section 4 is brief.

Tags: **A** internal, behaviour-preserving (tests, test infra, private code); **B** aligns
behaviour; **C** public API. Everything below is A unless tagged otherwise.

## 0. Numbers and method

- jsdom (jsdom + jsdom-isolated): 159 files, 7476 tests (+1 intended `runIf` skip), ~30 s wall.
  At #157: 71 files, 3597 tests, ~20 s.
- Browser, Chromium alone: 64 files, 1679 tests + 8 engine skips, ~55-72 s wall.
- 51 mutations (+5 Firefox re-runs), each against the **whole** jsdom suite and the **whole**
  Chromium browser project unless marked. Firefox re-runs used the overlay, field, submenu and
  NumberField browser files only. WebKit not run in this audit (CI only).
- "K(n)" = failing rows. Browser kills were checked against the flake list of section 1.1; a
  mutation whose only browser failures were known flakes is counted as surviving there.

## 1. Findings, ranked

### 1.1 (A, high) Three Chromium browser rows flake on clean master

Two of three clean full Chromium runs of origin/master failed; across ~40 full runs during the
mutation work the same three rows failed ~11 times with mutations that cannot reach them. Each
passes when its file runs alone (3/3), so it is load or file-parallelism sensitive. CI runs the
same project per engine, so expect red reruns there too.

| Row | Cause (read from the code) | Fix |
| --- | --- | --- |
| `alert-dialog/alert-dialog.browser.test.tsx`, unrelated updates, `transition="fade"` controlled: "the parent's own transition starts none" (5 of ~40) | `__tests__/browser-helpers.ts:446` `expect.poll(isShown).toBe(true)` with the default 1 s poll, inside the shared `unrelatedUpdateRows`; AlertDialog's controlled show misses it under load | longer poll timeout in `unrelatedUpdateRows`, then check whether the show really lags (only AlertDialog fails) |
| `tabs/tabs.browser.test.tsx:170-172`, "axe: settled, during a pending switch, and after it" (3 of ~40) | polls for the Billing panel's text, then asserts `aria-controls` on the Tab **without polling**; the presence settles in the view-transition callback commit, which can land after the text | `await expect.poll(() => tab("Billing").getAttribute("aria-controls")).toBe(...)` |
| `internal/overlay/two-step-mount.browser.test.tsx:400`, "#245: 40 tries" (3 of ~40) | 40 renders, each clicking up to 3 s for a throttled (~300 ms) Suspense reveal, inside the default 15 s test timeout: times out under load | per-row timeout (60 s) or fewer tries |

### 1.2 (A, high) Step-out logic: unit-only or browser-only, and some branches unpinned

`internal/overlay/layer-gate.ts` and `use-apply-open-state.ts` (#258, #259, #263) are guarded by
eight browser files and one jsdom unit file. jsdom cannot see most of it: the popover shim models
only the hide half of "hide all popovers until", and the dialog shim's `showModal()` hides no
popover (`__tests__/popover-shim.ts:38-40`). Results (Cr = Chromium, Ff = Firefox):

| Id | Mutation | jsdom | Browser |
| --- | --- | --- | --- |
| LG1 | `stepOut` no longer steps out nested popups first | K(1) unit | Cr 0 |
| LG2 | `popoversOnly` filter off (a dialog stepped out before its layer's show) | K(1) unit | Cr 0 |
| LG3 | `stepOut` does not set `stepped` (`isSteppedOut`) | K(2) unit | Cr 0 |
| LG4 | closing walk ignores `closeWithLayer` | K(4) | Cr 16 |
| LG5 | `self = direct` only | K(2) unit | Cr 5 |
| LG6 | panel `returning` never set | K(2) unit | Cr 15 |
| LG7 | `closedOrRemoved` without the outer recursion | K(1) unit | Cr 2 |
| LG8 | `steppedOut` ignores `isShown()` | 0 | Cr 0 |
| LG9 | `hideLayer` without the walk | K(1) unit | Cr 9, Ff 9 |
| LG10 | panel `sync` without the forced layout | - | Cr 14, **Ff 0** (Chromium-specific by design) |
| LG11 | `closeWith` never leaves `stepped` | K(1) unit | Cr 2 |
| LG12 | `closeWithLayer` without `partOfLayer === true \|\|` | K(2) unit | Cr 0 (equivalent today, see 4) |
| AO1 | own show does not step out the popovers inside first | K(1) | Cr 0 |
| AO2 | no step out when shown while its layer is hidden | 0 | Cr 0 |
| AO3 | `closedByStepOut` always false | 0 | Cr 0 |
| AO4 | library close without `gate.closeNested()` | K(4669, 76 files, see 1.7) | Cr 40 |
| AO5 | return after a boundary is not quiet | 0 | Cr 9, Ff 9 |
| AO6 | `returning` not set in `afterDisconnect` | 0 | Cr 0 |
| AO7 | "removed with a closed layer" report off | 0 | Cr 13 |
| AO8 | `closeWithLayer` report ignores `awaitingClose` | K(1) | Cr 14 |
| AO9 | `rejoin` does not pass through a shown popup | 0 | Cr 0 |
| AO10 | trailing nested walk after `flush` removed | 0 | Cr 0 |

Reading:
- **Only the unit rows hold LG1, LG2, LG3, LG5, LG7, LG11, LG12 in jsdom**, and those rows drive
  `createLayerGate` through its driver interface (`layer-gate.test.tsx:158-520`). A refactor that
  reshapes the gate (for example merging it with the panel gate, section 4) rewrites them, and
  then LG1-LG3 have no net at all.
- Missing browser rows (before touching layer-gate):
  1. LG1: three levels (Popover > Popover > Popover) open inside a container the library closes
     through its state: no dismissal for either nested level, both back at the reopen. Today's
     three-level row is a boundary row (`boundary-step-out.browser.test.tsx:389`), which walks
     from each popup's own effect.
  2. LG2/AO1: a non-modal Dialog open inside a Popover that is shown again (reopen, or a Popover
     re-shown after a boundary): the Dialog is passed through, not stepped out and re-shown
     (no `close` / `toggle` on it).
  3. LG3: `isSteppedOut` callers (Menubar's supersede, NavigationMenu's focus-leave request,
     HoverCard, `use-hover-card-interest.ts`) must not act on a stepped-out popup. LG11 is caught
     by one NavigationMenu-in-Drawer row only.
- AO2, AO3, AO6, AO9, AO10 and LG8 survive everywhere. AO6 looks equivalent (`driver.stepOut`
  sets `returning` too); the others guard edge orders (a popup shown while its layer is hidden; a
  popup a step out closed being re-shown; a rejoin through a shown middle layer). Ask the
  developer for a scenario per branch: a row if reachable, otherwise a simplification candidate
  (then **B**, since removing a reachable branch changes behaviour).
- Engine spread: LG9, AO5 die in Chromium and Firefox alike; LG10 is Chromium-only by design
  (Chromium's `content-visibility` lock of a just-opened `<details>`); the close-hold and the
  transition cut remain Chromium-only as in #157 (section 3 there).

### 1.3 (A, medium) Step-commit core: four survivors

`internal/action/use-step-commit.ts` (Slider and NumberField through `commit-action-suite.tsx`):
SC1 (rollback "dismiss" for every commit) K(4), SC2 (no yield) K(2), SC3 (equal commit dispatches)
K(8), SC4 (stateless "dismiss" not deferred) K(2, NumberField only), SC5 (deferred notice never
sent) K(1), SC7 (held ignores a pending step) K(2), SC10 (`markGestureStart` overwrites) K(3).
Survived jsdom and Chromium:
- **SC8** `takeEdit` does not consume (`:407`). Missing row: Slider or NumberField in a Field with
  a server error; a user edit dismisses it; a new server error; a parent-driven value change (not
  `"activate"`) must **not** dismiss it.
- **SC11** stateless rejection ignores `seq` (`:189`). Missing row (NumberField): invalid draft
  committed with a slow rejecting `valueCommitAction`, then a valid commit, then the first
  rejects: no extra `"dismiss"` step.
- **SC9** `commitStateless` does not `setLive` (`:350`). Missing row: after a stepped gesture, an
  invalid typed draft committed with a pending action shows the draft, not the earlier gesture
  value.
- SC6 (a `"dismiss"` step sets `stepHeld`, `:281`): near-equivalent (the dismiss value equals the
  committed one); low.

### 1.4 (A, medium) Form validity: jsdom sees only the fallback, several helpers unpinned

The setup file stubs `CSS.supports` (#268), so jsdom always runs the `:user-invalid` fallback;
the real path lives in browser files only (FD1: Cr 1, Ff 1; FD7: Cr 4, Ff 4; jsdom 0 each).
Killed in jsdom: VA2 K(2), VA6 K(5), VA7 K(62), FD3 K(2), FD4 K(1), FD5 K(3), FD6 K(1).
Survived jsdom and Chromium:
- **FD2** the Field's mirror onto the surface (`field/field-root.tsx:329-336`, NumberField's
  visible input). Missing row: NumberField in a Field whose cross-field `validate` turns false
  through **another** field's edit (no NumberField write): the visible input matches
  `:user-invalid` and the Field shows the error.
- **VA4** `focusTargetOf` prefers the checked radio (`internal/form/validity.ts:225`). Missing
  row: RadioGroup in a Field with a server error and the second radio checked: the first-error
  focus lands on the checked radio.
- **VA1** `nativeValid` ignores `badInput` (`validity.ts:89`): jsdom never reports `badInput`.
  Missing browser row: TextField `type="number"` with unparsable input: `details.valid` false.
- **VA5** `setEntries` ignores `disabled` (`validity.ts:103`): low (a disabled control rarely
  dispatches).
- **VA3** (`validityElementOf` prefers a named member) is held by one Dialog row only; add a
  Field-on-fieldset row.

### 1.5 (A, medium) Shared suites have members missing

- `overlay-open-state-suite` runs for Dialog, AlertDialog, Drawer, Popover, Menu, Combobox,
  NavigationMenu, **not HoverCard or MultiSelect**, which both use `useOverlayRoot`.
- `overlay-browser-suite` (exit animation, close hold, ViewTransition, Escape focus return) runs
  for Dialog, Popover, Menu, Combobox, NavigationMenu. **MultiSelect and HoverCard have no exit or
  animation row at all**; they share `use-popover-popup` with Combobox / Popover, so a refactor
  that splits those paths is unguarded for them.
- The JS Escape rule (conventions 15, `internal/escape-key.ts`) has 8 handlers (Dialog
  non-modal, Combobox, TextField, Menubar, NumberField, Tooltip, Toast, HoverCard); the rule's
  rows are uneven: `stopPropagation()` rows exist for Dialog, Tooltip, HoverCard, Toast only; no
  IME row for MultiSelect. Proposal: `escape-layer-suite` with a driver per handler (Escape
  closes; inner `preventDefault()` keeps; `stopPropagation()` still closes after a task; IME
  composition ignored; no window listener left), replacing the per-file copies (dialog-escape,
  tooltip, hover-card share titles verbatim).
- ES1 (`consumeEscape` stops `preventDefault`) is strongly held anyway: jsdom K(42) in 9 files,
  Chromium K(20).

### 1.6 (A, medium) jsdom long pole: `combobox.test.tsx`

In the full jsdom run `combobox/combobox.test.tsx` took 28.0 s of a 30.5 s wall (370 rows, 4904
lines); next are menu.test.tsx 21.1 s, popover.test.tsx 20.6 s, alert-dialog.test.tsx 17.0 s.
The run cannot end before its longest file, so splitting combobox.test.tsx along its top-level
describes (keyboard 899-1426, focus loss 1614-1918, platform 2865-3147, label cache and #253
rows 4024-4904) should take several seconds off every jsdom run. Same, smaller, for menu and
popover. Timings were taken under full-suite contention; measure alone before and after.

Browser: the slowest files are two-step-mount (45 s, 123 rows), container-step-out (36 s),
not-held (34 s), latest-intent (33 s for 21 rows: a 1.5 s save per row, `SAVE_MS`). Lowering
`SAVE_MS` to ~600 ms keeps `AT_ONCE_MS = 300` discriminating and saves ~15 s of one worker;
optional, it narrows the margin on slow CI.

### 1.7 (A, low) Duplication in the new test files

- Step-out browser files (boundary-, container-, fact-hide-, jsfree-step-out, panel-layer,
  closes-when-hidden, nested-layer-close, two-step-mount): `isShown` defined 6 times, `byId` 6,
  `onTop` 3, and the `NestedCase` matrix (Popover / Dialog / Menu / Combobox / MultiSelect /
  HoverCard / NavigationMenu inner cases) copied with small drifts (boundary vs container share 25
  identical 8-line windows). Extract `__tests__/layer-cases.tsx`. Keep the per-file flags
  (`closesWhenHidden`, `modal`, `closesOnFocusLeave`) as case fields so the drift becomes visible.
- `tooltip.test.tsx` and `hover-card.test.tsx` copy the same `:focus-visible` `matches` stub, the
  `globalThis.jest` fake-timer shim for userEvent, and `pointer` / `escape` / `advance` / `task`
  helpers (14 identical windows): an `interest-helpers.ts` next to `interest-shim.ts`.
- `UnrelatedHarness` (13 browser files) is a per-component adapter of the shared
  `unrelatedUpdateRows`: fine as is.
- Teardown is centralised (no `restoreAct`, no per-file `closeOpenTopLayer` left): the wave 18 T1
  item holds.
- No browser file found that could move to jsdom: the low-signal ones (switch, meter,
  details-valid, readonly) each need a real engine for the reason in their header.

### 1.8 (A, low) One shared-path regression floods unrelated jsdom files

AO4 failed 4669 rows in 76 files, with `TypeError: Cannot read properties of undefined (reading
'dispatch')` in files that never render an overlay: the `isolate: false` worker shares the module
graph, and one file's broken state reaches the next. Not a defect of the net (it still fails),
but triage is noisy. Worth a line in CLAUDE.md's test notes: rerun the first failing file alone
(or under `jsdom-isolated`) before reading the flood.

## 2. Other areas spot-checked

- **View transitions** (`internal/transition-boundary.tsx`): strong. VT1 (live gate always on)
  jsdom K(3), Cr K(9); VT2 (map's default not `"none"`) jsdom K(4), Cr K(14) across 13 files; VT3
  (no `enter`) jsdom K(2), Cr K(9).
- **Close-watcher grouping** (#260): no library code to mutate (the decision was to leave the
  platform rule alone). `close-watcher-group.browser.test.tsx` pins the raw rule and three
  hydrated nests; Chromium and Firefox assert exact reports, WebKit accepts either order (a
  documented outcome). A refactor that starts cancelling Escape `keydown` or re-showing layers
  would fail the "a click before" rows. Runs in fresh iframes, not flaky in ~40 runs.
- **Commit actions** (`commit-action-suite.tsx`, the wave 18 T2 proposal) now drive Slider and
  NumberField with one suite: the SC kills come from both files except SC4/SC5 (NumberField's
  stateless commit only), as expected.

## 3. Add before refactoring (priority)

1. Fix the three flakes (1.1). Without that, a refactor's browser run cannot be read.
2. Layer-gate behaviour rows LG1, LG2/AO1, LG3 (1.2) before any reshaping of `layer-gate.ts`.
3. Step-commit rows SC8, SC11, SC9 (1.3) before touching `use-step-commit.ts`.
4. Field rows FD2, VA4, VA1, VA3 (1.4) before touching `field-root.tsx` / `validity.ts`.
5. HoverCard and MultiSelect into `overlay-open-state-suite`; one exit-animation row each (1.5).
6. Developer answer per surviving `use-apply-open-state` branch (AO2, AO3, AO9, AO10): a row or
   a removal (removal is B).

## 4. Source smells (brief; see the architect's memo)

- `layer-gate.ts:203` `createLayerGate` and `:374` `createPanelGate` repeat the queue,
  `afterShow`, `flush`, `adopt` with pruning, `live`, `rejoinNested` and `stepOutNested`
  (~40 lines): one internal nested-set helper. A, after the rows of 1.2.
- `layer-gate.ts:315` `closeWithLayer`'s `partOfLayer === true ||` is redundant with today's
  callers (`menu-popup.tsx` passes `closesWithLayer` and `closesWhenHidden: true` together; LG12
  survives every browser row). Keep or drop deliberately; A.
- `use-step-commit.ts:295, 352, 380`: three copies of "run `stepAction` in the step transition
  with the step types and `callAction`": one local `runStepAction(value, reason, source, event)`.
- Cross-file windows: combobox-option / multi-select-option (8), combobox-list / multi-select-list
  (5), meter-root / progress-root (4). `combobox-root.tsx` is 1466 lines.

## 5. Mutation list

LG1-LG12 and AO1-AO10 as in 1.2. SC1-SC11, VA1-VA7, FD1-FD7 as in 1.3 / 1.4 (FD1 `attempt` always
true; FD2 surface mirror removed; FD3 reset keeps `attempted`; FD4 server message ignores a pending
edit; FD5 `validateNext` ignores the patch; FD6 read-only control focused; FD7 `:user-invalid`
read on the validity element instead of the surface. VA1 `badInput`; VA2 empty strings kept in
error arrays; VA3 named-member preference; VA4 checked radio; VA5 `disabled` in `setEntries`; VA6
form-level error ignored; VA7 native half dropped). VT1-VT3 and ES1 as in 2 / 1.5.
Totals: 51 mutations; 36 killed somewhere (LG1-LG3 only by gate unit rows), 15 survive
everywhere run (LG8, LG12, AO2, AO3, AO6, AO9, AO10, SC6, SC8, SC9, SC11, VA1, VA4, VA5, FD2; of
these LG12 and AO6 look equivalent, SC6 and VA5 near-equivalent).
