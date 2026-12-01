# #257: a closed Popup with `transition` starts a view transition on mount

Architect notes, 2026-12-01. Design on `design/257`; the proposed rule is in conventions 5.1
("A closed Popup mounts in two steps", "Mounts that still start a view transition", item 3 of
"Input during a view transition") and the decision for the user in `design/CHANGELOG.md`
(entry "#257"). This file keeps what led there.

Probes: `probes-257/` (four browser files, the prototype diff, raw output for Chromium and
Firefox). To re-run: apply `prototype.diff` in a worktree, copy the test files into
`packages/ui/src/__probe257/`, run
`FUNSTACK_BROWSERS=chromium,firefox npx vitest run --project browser src/__probe257/`.
The files report through a failing `report` row. The prototype reads two globals:
`__lazy` (`"off"` = unchanged code, `"on"` = option A with `enter="none"` in the inserting
render, `"enter"` = option A with `enter={c}`, `"two"` = option B) and `__forceTransition`
(a class given to every Popup that has no `transition`; set through `VITE_FORCE` and
`VITE_LAZY` in `vitest.browser.setup.ts` to run the whole suite with it).

## What react-dom does (19.3.1)

- `trackEnterViewTransitions(fiber)` sets `shouldStartViewTransition` when a placed fiber, or
  an Offscreen fiber going from hidden to visible, is a `ViewTransition` or has the static
  bit `33554432` in `subtreeFlags`. No class is read.
- The bit is cleared in `completeWork` of host components and host singletons only (lines
  12973, 12990, 13004, 13142). Nothing without DOM shields: not a portal, not an Activity,
  not a Suspense boundary, not a hoistable.
- Both calls are made only when every committed lane is a transition, retry or idle lane
  (mask `335544064`). The Offscreen lane and the sync lane are not in it. This is what the
  two-step mount uses.
- `measureInstance(...).view` is true for a `display: none` element (a zero rect at 0,0 is
  "in the viewport"), so a boundary placed around a closed `<dialog>` in the commit whose
  layout effect shows it does get its `enter`. (popover.md 10.2 says a boundary *inside* a
  closed popover gets none; not re-checked.)
- `_enabled = false` at line 14898, in every commit; restored in `flushMutationEffects`,
  which a view transition runs in its update callback.

## A harness trap

Under Testing Library's `render`, the first reveal of a Suspense boundary started **no** view
transition with the unchanged code, and with a bare `<ViewTransition>` the content never
appeared at all (6 s). The retry is scheduled while the act queue exists and is lost or
folded into another lane. With `createRoot(...).render(...)` the same scene starts one. So
the #245 case (a first reveal) is real, and rows about reveals must not use `render`.

## Options

| | A: no boundary until the first open | B: two-step mount | V2: replace right after mount |
| --- | --- | --- | --- |
| Mechanism | sticky flag, set in the first render where optimistic or deferred `open` is true; the boundary wraps the element from then on | nothing in the mount commit; the element and boundary in the sync commit a mount layout effect schedules | element without boundary in the mount commit, with boundary in the next sync commit |
| Element | replaced at the first open | created once | replaced right after mount |
| Consumer's `ref` in a mount effect | an element that is replaced later (silent) | `null` (loud) | an element that is gone a moment later (silent) |
| First mount / first reveal / suspending navigation | 0 | 0 | 0 (not prototyped) |
| Second reveal of a never-opened Popup | 0 | 1 | 1 |
| Opening gesture | breaks what was attached to the element in it | untouched | untouched |
| Parent's own transition as the first open | the boundary is placed in that commit | as today | as today |

Why A is fragile, found by forcing `transition="fade"` on every Popup of the browser suite:

- `Menu.ContextTrigger` captures the pointer on the still-hidden popup at `contextmenu`
  (`menu-context-trigger.tsx`, "Capture now, on the still-hidden popup"). The request that
  follows makes the urgent commit that replaces that element.
- `interestfor`: `interest` fires on the popup, the library cancels the show at
  `beforetoggle` and requests the open; the replacement drops the element the platform's
  interest state is about, and lost interest is never reported (the card stayed open).
- A would need one early signal per opening path (a `pointerdown` mark for ContextTrigger, a
  hover mark for HoverCard) and has none for a foreign `interestfor` button.
- Hydrated Popups and `keepMounted` cannot take part (a popup found open at hydration, kept
  content), so the rule would have three exceptions.

What A gets right that B does not: second reveals. A way to give B the same (drop the
element again in the layout cleanup that a hide runs) relies on how React replays a
sync-lane update made inside a hidden tree when the tree is revealed, and it replaces the
element on every reveal. Not proposed. If second reveals turn out to matter in practice
(a list that shows its fallback on every refetch), the answer is the same as for any other
boundary: a DOM element around it, or a transition so that the fallback is not shown again.

## Measured (Chromium and Firefox, identical unless noted)

`document.startViewTransition` calls. "before" is the unchanged code.

| Scene (closed Popup, `transition="fade"`, no DOM element around it) | before | A | B |
| --- | --- | --- | --- |
| Dialog / Popover / Menu placed by `startTransition` | 1 | 0 | 0 |
| The same with `keepMounted` | 1 | 1 (kept as today in the prototype) | 0 |
| First reveal of a Suspense boundary (`createRoot`) | 1 | 0 | 0 |
| A transition that mounts a suspending page | 1 | 0 | 0 |
| Mounted, then the boundary shows its fallback again and reveals | 1 | 0 | 1 |
| Mounted under a hidden `<Activity>`, then revealed | 1 | 0 | 0 (step two runs at the reveal) |
| Any of them inside a `<div>` that mounts with it | 0 | 0 | 0 |

First open and close through the Trigger, string and map: one view transition each, types
`fsui-<c>`, `fsui-<c>-open` / `-close` and the instance type, the class's keyframes on
`::view-transition-new` (open) and `-old` (close), in the first round as in the second, in
all three variants. A: `sameElement=false`. B: `sameElement=true`. Focus returned to the
Trigger after each close in all of them.

Controlled Dialog, first open / second open:

| How the parent opens | before | A (`enter="none"`) | A (`enter={c}`) | B |
| --- | --- | --- | --- | --- |
| urgent `setOpen(true)` | none / none | none / none | none / none | none / none |
| own transition + `addTransitionType`, map | 1 with class / same | 1 with class (as `enter`) / 1 | the same | as before |
| own transition + type, string | none / none | **1, no class** / none | **1 with class** / none | none / none |
| own transition, no type, string | none / none | **1, no class** / none | **1 with class** / none | none / none |
| own transition, no type, map | none / none | **1, no class** / none | **1, no class** / none | none / none |
| `openChangeAction={setOpen}` + Trigger | 1 with class / same | same | same | same |

Refs (a callback ref on the Popup, a `useEffect(…, [])` in its parent that adds a `toggle`
listener through the ref):

- before: `ref-attach, effect:ref=el, toggle-heard`
- A: `ref-attach, effect:ref=el, ref-detach, ref-attach` (the listener is on the old
  element; `toggle` not heard)
- B: `effect:ref=null, ref-attach`

A mount commit that runs a view transition of its own (a consumer boundary entering): B's
element was attached 2 to 7 ms after the `startViewTransition` call, after the update
callback; in Chromium a microtask poll saw the page's content without the popup once. No
React warning. The prototype logged the Trigger's development error "no Dialog.Popup is
rendered for this Dialog.Root" in step one: that check must count a Popup in step one.

The whole Chromium browser suite with the prototype, `transition` as written in the tests:
A fails 19 rows (the 8 "parent's own transition starts none", the 7 `{ default: "fade" }`
contrast rows, which now see no boundary on a never-opened popup, the 3 mount rows, and the
CSP row of `css-transition-cut`, which holds the old element); B fails the 3 mount rows.

## Open points for the developer (option B)

- Where the state lives: the Popup, next to `renderOverlayContent`. `useTransitionBoundary`
  keeps its contract (it always gets an element).
- The Popup must be known to the Root in step one (the Trigger's check; ContextTrigger's
  "no mounted Menu.Popup").
- `useHydratedMount()` is `true` on the server and in the hydrating render only; take it in
  the `useState` initialiser's argument, not later (it flips to `false` after hydration).
- Step one ends in render when optimistic or deferred `open` is `true` (an open asked for
  before the sync render ran).
- The two rows named in the changelog entry's "Not probed".
