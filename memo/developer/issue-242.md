# Issue #242: a string `transition` is a type map of the part's own types

Design: conventions 5.1 "The string is a type map", 5.2, 5.3, 5.5; testing.md 10.1; changelog
"2026-11-30, #242". Branch `dev/242`. Probes moved out of `src/` into `probes-242/` here (copy
back into `packages/ui/src/probe242/` to run; they report through a failing `report` test).

## Built

- `internal/transition-boundary.tsx`: `useTransitionBoundary(part, transition, types, node)`.
  String `c` other than `"none"`: `default={{ [types]: c, default: "none" }}` (useMemo on `c`
  and `types`), `enter={c}`, `exit={c}`. `"none"` and a map: `default={transition}`. The only
  state is the existing remount-warning `useState`; no effect besides the dev warning.
  `openCloseTransitionTypes(component)` gives `fsui-<c>-open`, `fsui-<c>-close`.
  `transitionBoundary` removed.
- Type constants per part (module level): Dialog/AlertDialog `dialog`, Drawer `drawer` (by
  namespace in `useDialogPopup`), Popover, HoverCard, Menu, Combobox, MultiSelect,
  NavigationMenu, Accordion Item+Panel, Collapsible Root+Panel: open/close; Tabs.Panel
  `["fsui-tabs"]`; Button `["fsui-button"]`.
- Button adds `fsui-button` per `action` run (see "Types lost" below for the second add).
- JSDoc of every `transition` prop.

## Findings

### Types lost in an action that schedules no transition update (React 19.3.1)

`queueTransitionTypes(root, types)` only queues on a root that has a transition lane pending
(`root.pendingLanes & TransitionLanes`). At the end of `useTransition`'s sync prefix the
Button's root has none: the `pending` flip is a sync optimistic update and the pending reset is
dispatched after `S` runs. The types go to `entangledTransitionTypes`, which is re-queued only
by a later `startTransition` while the action is entangled. An action that never starts one
(`action={() => save()}` with no state update) ends in a commit **without** `fsui-button`, so a
string never animated (probe `button.browser.test.tsx`: map + sync-prefix type = 0 calls; plus a
post-await `startTransition(() => addTransitionType("x"))` = 1). Fix in Button: after the
awaited `callAction`, `startTransition(() => addTransitionType("fsui-button"))` while still
entangled; it queues on the pending reset lane. Other pure triggers with types in a sync prefix
only (OTPField `completeAction`) have the same gap for consumers' own boundaries; not changed.

### Submenu (open point 4)

The parent Popup with a string cross-fades on a submenu open: one view transition, parent
`old` + `new` with the class, whether the submenu Popup has `transition` undefined, `"none"` or
a class, click or ArrowRight, Chromium and Firefox (`probes-242/submenu.browser.test.tsx`).
Recorded in `menu.md` 9 as open; pinned in `menu.browser.test.tsx`. Fix would be a separate
kind for a submenu's dispatch: a design change, left to the user.

### Siblings: unchanged items are not hidden (design claim wrong)

conventions 5.1 ("React animates the ones that changed or moved and hides the rest") and
accordion.md 8.3 ("An item that neither changed nor moved is hidden by React"): not in
react-dom 19.3.1. `commitAfterMutationEffectsOnFiber`'s root case restores names and hides
groups (`opacity: 0`) only when **no** boundary changed. When one changed, every other named
boundary keeps its name and both images are captured; the class runs on identical images.
Probe `siblings.browser.test.tsx`, items w (open, above), x (opens), y, z (open, below), all
`transition="slide"` or the equivalent map: all four play `old` and `new` with the class in
Chromium and Firefox; y and z have a moving group, w a static one. With a fade class that is
invisible; with a slide keyframe it is a visible slide of the unchanged item. Pinned in
`accordion.browser.test.tsx` as measured.

### React's reach in an unrelated commit is topology-dependent

`probes-242/nested.browser.test.tsx` (Chromium): an unchanged sibling subtree's boundary is
named when it sits right under the sibling's first element (`div>[U, div>VT]`: 1 call) and not
two elements down (`div>[U, div>div>VT]`: 0). Real parts with `{ default: "fade" }` next to
an unrelated `<output>`: Dialog, Popover, Menu, Combobox, MultiSelect, Collapsible, Button: 1;
Tabs, Accordion, NavigationMenu, the HoverCard harness: 0. So the contrast row for those uses
the inside change (`contrast: "inside"`). I did not find the line in react-dom that stops the
walk.

### Tabs rows

A Panel with `keepMounted` false or true mounts or is revealed on a switch, and `enter`/`exit`
carry the string: a controlled untyped switch runs one view transition (pinned). The
controlled rows of 10.1 hold only for `keepMounted="until-found"`, which the Tabs harness uses.

### Prop shape (task 3)

One boundary with the map default plus enter/exit: unrelated 0, untyped content change 0,
typed change old+new, base type (`fsui-shape`) 0, untyped unmount old only, untyped mount new
only, no React warning; Chromium and Firefox (`transition-boundary.browser.test.tsx`).

## Round 2: instance keying (design e6115d81)

The user accepted the architect's amendment: a string is keyed on `fsui-i-<id>` of the owner.
The "Built" section above is superseded where it differs:

- `useTransitionBoundary(part, transition, instanceType, node)`; `openCloseTransitionTypes`
  and the per-part constants are gone. `instanceTransitionType(id, key?)` in
  `internal/transition-types.ts` (escapes non-ident characters as `_<hex>_`).
- Owners: `useOverlayRoot` (every overlay Root, NavigationMenu Item, submenu Root), Tabs Root
  (`rootId`), Accordion item (Root id + value), Collapsible Root, Button.
- Overlay, Collapsible, Tabs add the instance type only when `next !== prev` (committed).
- Spy: `recordedTransitionTypes()` filters `fsui-i-`; `recordedInstanceTypes()` new.
- Browser rows: instance row (`Second`), controlled string 0 with or without the type, kind
  map plus type 1; Accordion siblings (string: only x; kind map: all four play; `"auto"` recipe:
  y/z move, w static, only x's Panel plays fade; root cross-fade runs); submenu (string: parent
  not named, sub plays new; kind map on the parent: parent plays).
- The second-instance contrast is skipped for Tabs and Accordion: React does not reach them.
- Docs: Transitions page rewritten (string vs map table, controlled recipe, siblings recipe,
  type maps, public types table, input facts); component props rows and Transition types
  sections; Dialog/Combobox/Menu examples moved to strings; Accordion recipe; skill bullet.
- Gates (round 2): build, typecheck, lint, format:check, test:jsdom green; browser rows of the
  14 transition files green in Chromium and Firefox (1149 passed). WebKit not runnable here.

## Round 3: review (S1-S4, N1-N5) and WebKit

- WebKit: two CI rows failed on image pseudo-elements; probe in CI run 46347851379 (all engines). Engine difference, recorded in cross-engine.md "View transition images"; `imageGenerated` filter, menu map row branches on WebKit (old image generated, not animated: stays opaque under the new one).
- S1: Tabs/Accordion unrelated rows put the `<output>` inside the Root (`besideBoundary`); the instance row nests the first instance inside the outer Panel (`secondWraps`), contrast back on. Verified with the pre-#242 implementation files checked out (Chromium): all string rows of Tabs/Accordion fail, kind-map rows and contrasts pass.
- S2: Transitions #controlled and skill: a part that mounts, unmounts or is revealed still animates. Maps: "that the commit reaches", with the reach rule.
- S3: Transitions page "Upgrading" section with the full list.
- S4: first notes entry marked superseded where stale.
- N1-N5 done; N2 (open then close while pending: one view transition) accepted and written in the changelog.
