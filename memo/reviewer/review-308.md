# Review: dev/308 (#308, a popover hide that gets no `toggle` still ends)

Branch `dev/308` at f22d66bc (4 commits over master). Plan `memo/architect/308-plan.md`, design
88578016, developer notes `memo/developer/issue-308.md`. Branch CI 48568798687 green.

**Verdict: acceptable with minor fixes.** Part A is correct and simpler than the #295 replay it
replaces; part B works but its module set has no bound (S1). Fix S1 before merge (small); the
rest can go with it or later.

## Verified

- Worktree at origin/dev/308, `pnpm install --frozen-lockfile`, `pnpm build`: ok.
- jsdom (`jsdom` + `jsdom-isolated`): 189 files, 8241 passed.
- Browser, Chromium + Firefox, `src/internal/overlay src/popover src/menu src/dialog`: 50 files,
  2086 passed, 32 skipped. WebKit not run locally (branch CI).
- WebKit claim checked against WebKit main `Source/WebCore/html/HTMLDialogElement.cpp`: both
  `show()` and `showModal()` call `hidePopoversForTopLayerElement(*this, FireEvents::No)`. HTML
  runs "hide all popovers until" with fireEvents true. The R6 branch is a real platform
  difference, not a library bug being hidden (#311 is open).
- Mutations, fact-order.browser.test.tsx, Chromium:
  - check not armed (`watchClose` call skipped): 15 rows fail: R1 to R4, R9, the turned #304
    row, **and** the #295 row "onOpenChange that hides an Activity around the Popover: told once,
    and it opens again after the reveal", the two "Popover inside a keepMounted lightDismiss
    (non-)modal Dialog" rows, and the six #307 "reveals it in a microtask" rows (see N1).
  - `popoverHideRunning()` always false: the four R5 rows fail. Matches.
  - no `noteOpening`: R6 modal times out (Dialog never shown), R6 non-modal, R7, R9 fail after it
    (contamination from the stuck row). Matches the changelog.

## Correctness of the end-of-hide check (no finding)

- A `toggle` that is merely late (after the second timer): the check does the `toggle`'s work
  with `told` true; `handleHidden` with `told` reads no intent and no event, so the work is the
  same; the late `toggle` reads `takeReplayed()` and only mirrors. A coalesced hide+show toggle
  also reads the mark and finds the popup shown: mirror only. Idempotent as the plan says.
- Hide then show inside the window (Menu reshow): `hidden()` false, no end; the coalesced
  `toggle` ends the wait. A second hide: `hide !== waiting`, its own check takes over.
- Replaced element: `attached !== element`, the #159 replay tells it (jsdom row). Unmount:
  `mounted` guard.
- `<Activity>` hidden mid-hide: `useMountedRef` is a passive effect, so `mounted` is false while
  hidden; the check clears the wait and sets `replayed` but skips `endLostHide`. At the reveal
  the apply effect shows a refused popup quietly and `releaseIfIdle` releases a held exit; JS-free
  `syncOpen` runs in `reconcileOnMount`. The plan accepts this (R8). See N3 for the comment.
- Suspense hide: passive effects stay, the check runs `endLostHide` while hidden, as the old
  replay did at re-attach.
- Focus: the check's `returnFocus` is guarded by `returnFocusToTrigger` (only when focus is on
  `<body>` or inside the popup), so a consumer's non-modal `show()` that focused its dialog keeps
  focus.
- R8's synchronous `expect(shown("popup")).toBe(true)` after `flushFor(50)` is not a fixed-time
  race: both nested timers are registered before the 50 ms sleep's timer and timers run in
  deadline order.

## Findings

### Should-fix

**S1. `running-hides.ts` keeps elements with no bound.**
`packages/ui/src/internal/overlay/running-hides.ts:7`, `:23-29`. An element is added at every
closing `beforetoggle` of every popover part (Popover, Menu, Combobox, MultiSelect, HoverCard,
NavigationMenu, both modes) and removed only by its next opening `beforetoggle` or by a
`popoverHideRunning()` call, which only a library Dialog's show makes.
1. Memory: in an app that opens no library Dialog (or not soon), every popover part closed and
   then unmounted (row menus in a list, a route change) stays strongly referenced by the module
   Set, with its subtree and the React fiber/props reachable from it.
2. A wait with no end: an element noted closing and later shown with no opening `beforetoggle`
   heard (a foreign invoker or script `showPopover()` while an `<Activity>` has detached the
   Popup's listeners) keeps `popoverHideRunning()` true for as long as it stays shown. Every
   library Dialog then never opens and re-arms its 0 ms timer every task
   (`packages/ui/src/dialog/dialog-popup.tsx:355-361`): a commit loop with no counter. The plan's
   premise that "inside its hide" is exact holds only while the listeners see every show.
Fix: "inside its hide" is only the synchronous `beforetoggle` dispatch (after the hide algorithm
returns the popup is hidden or shown again), so membership can be bounded to that hide: delete
the element in the `watchClose` timer (it always fires two tasks later), or at the `toggle` and
in the ref cleanup. A running-hides unit row for the bound, and the "noteOpening" mutation then
needs re-checking.

### Nit

**N1. The changelog's mutation table understates "the check not armed".**
`design/CHANGELOG.md`, "2026-12-09, #308 implemented". In Chromium it also fails the #295
Activity row, the two keepMounted lightDismiss Dialog rows and the six #307 "reveals it in a
microtask" rows (15 in all, listed above): these are now held by `watchClose`, having been held by
the removed same-element replay. Worth a correction entry (append-only), since it records which
rows depend on the check.

**N2. R6's `data-open` assertion is trivially true.**
`packages/ui/src/internal/overlay/fact-order.browser.test.tsx:1342`: the Root is controlled with
`open` that never goes false, so the Trigger's `data-open` cannot change. In WebKit the row's
meaningful assertions are the Dialog shown, the stable fact count, at most two facts, no error
(enough: the "no `noteOpening`" mutation is caught in every engine by the Dialog never showing).
Drop it or say it is the committed state.

**N3. The `mounted` guard's meaning changed.** `use-popover-popup.ts:500-502`: the check runs
while an `<Activity>` hides the Popup, where `mounted` is false, so the end is skipped and the
reveal's apply effect covers it. Correct, but neither the call site nor `endLostHide`'s comment
says so; one line would save the next reader the derivation done above.

**N4. Comment lines over the wrap width** at `use-popover-popup.ts:379` and `layer-gate.ts:375`
(edited by this branch).

### Follow-up

**F1. Part B creates the WebKit outcome of R6.** With A alone, the Dialog shows inside the hide
and the refused Popover is shown after it: both shown in every engine. With B the Dialog's held
show and the Popover's re-show are unordered; when the Popover comes first, WebKit hides it with
no event and it stays open in state and hidden; Chromium and Firefox tell a second
`onOpenChange(false)` for one gesture. Both are recorded (#311, plan). Add to #311 that the
architect's workaround (a library Dialog hiding other open popover parts with `hidePopover()`
before its show) would also settle R6's order, and that B made this case reachable from a single
dismissal.
