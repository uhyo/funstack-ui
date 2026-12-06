# #270 overlay refactor series

Source: memo/architect/refactor-audit-2.md ranks 1-4 and 6, the user's decisions on #270
(2026-12-05: A plan approved, B1 approved, B2 done as #276). One branch per step, each from the
then-current origin/master, pushed for review before the next. Behaviour-preserving except B1
(step 2). Safety net: memo/developer/refactor-270-tests.md.

## Step 1: `refactor/270-a2`, one nested-popup registry (rank 2)

- `layer-gate.ts`: new private `createNestedRegistry(isShown)` with the queue (`afterShow`,
  `flush`), the registered gates (`adopt` with the amortised prune), `isEmpty` and the three
  walks (`stepOutNested`, `closeNested`, `rejoinNested`). `createLayerGate` and
  `createPanelGate` compose it; their public shapes (`OwnLayerGate`, `PanelGate`) are unchanged.
- Differences that were there and stay: the panel never calls `closeNested` (a panel closes
  nothing of its own; its `stepOut` is a pass-through), so the registry's `closeNested` is used
  by the popup gate only. The panel's layout read before its walk checked
  `queue.size > 0 || nested.size > 0` on the unpruned set; `isEmpty()` reads the same.
- Not done: splitting the panel gate into its own file (optional in the audit). Kept in
  `layer-gate.ts` so design references and imports stay put; easy later if wanted.

## Step 2: `refactor/270-a1`, one fact-hide helper (rank 1) plus B1

- First commit: safety-net row LG13 (the review's surviving mutation, from a2's review): in
  `closeNested`, `else layer.stepOut(false)` reaches a nested layer without `closeWithLayer`.
  Rows: Popover > open Collapsible.Panel > Popover, container closed through its state, 4
  variants (keepMounted x CSS exit) in `step-out-branches.browser.test.tsx`. The mutation
  (deleting that `else` line) fails all 4 in Chromium and Firefox.
- `internal/overlay/fact-hide.ts`: `dismissShown(popup, root?, event?)` (shown: record
  `{ reason: "dismiss", event }` on the Root when given, then `hideLayer`; returns whether it
  hid) and `isOpenStillPending(popup, root, { hiddenBeforeToggle = true })` (intended, not
  hidden-before-toggle, not stepped out).
- Sites (ten in the audit; the hide half of Menu's move, `reshow`, keeps `hideLayer`: not a
  close): use-overlay-root `hidePopup` (3.9.14; `requestClose` recorded the intent),
  use-interest-dismiss (both halves; `hiddenBeforeToggle: false` keeps today's check set),
  use-hover-card-interest (both halves), menubar `closeMenu` (both halves), navigation-menu-item
  (both halves; JS-free records nothing), menu-outside (contextmenu, middle pointerdown,
  scroll), menu-gestures (drag release; `DragOptions.root`), menu-popup `onBlur`, combobox
  `hideListbox`, multi-select `leave`.
- One order change, judged not observable: use-interest-dismiss recorded the intent before
  `beforeHide` (HoverCard blurs focus inside the card there) and now records it right before the
  hide, after `beforeHide`; both in the same synchronous block, and the blur's `focusout`
  handlers schedule nothing synchronous that records or hides.
- **B1 (behaviour change)**: Menu (Tab / focus leaving, right- and middle-click outside, the
  context menu's scroll and drag release) and Menubar (a switch, the bar's focus leaving) now
  record their cause, so `details.event` is the `focusout` / `contextmenu` / `pointerdown` /
  `scroll` / `pointerup` / `keydown` / `pointermove` instead of the `ToggleEvent`.
  `MenubarMenu` gained `recordCloseIntent`. Submenus closed with their menu still report their
  own `toggle` (the browser hides them with the parent): an open point for the reviewer if B1
  should reach them too (the walk would need the event).
- Tests: B1 rows added or strengthened in menu.test.tsx (contextmenu, middle-button),
  menu-submenu.test.tsx (focusout), menu-context-trigger.test.tsx (scroll, pointerup),
  menubar.test.tsx (focusout x2, pointermove new row); the shared browser suite's DismissedPress
  got an optional `eventType`, used by Menu's "a real press on a button outside" row (focusout
  where the press moved focus, toggle otherwise). Mutations: no record in `dismissShown` fails
  20 jsdom rows (Menu, Menubar, HoverCard, Combobox, MultiSelect, NavigationMenu, Popover);
  no `hiddenBeforeToggle` check fails the #276 row; no stepped-out check fails the LG3 row.
- Docs: conventions 3.9.6, nested-popups.md 2.4 / 2.7, menu.md 2.2, context-menu.md 5,
  menubar.md 2.4, the docs site's Menu, Menubar and ContextMenu pages; CHANGELOG entry.

### Release note (behaviour change)

- **Behaviour change:** Menu and Menubar now report the event that caused a close the library
  performs as `details.event` of `onOpenChange(false, { reason: "dismiss" })`: the `focusout`
  for Tab or focus leaving, the `contextmenu` / `pointerdown` of a right- or middle-click
  outside, the `scroll` and `pointerup` of a context menu, the `keydown` / `pointermove` of a
  Menubar switch. It was the popup's `ToggleEvent`. `reason` and the types are unchanged; the
  `ToggleEvent` now means the browser hid the menu (Escape, a press outside that moves no
  focus, a script; a submenu closed with its menu).

## a1 follow-up (on `refactor/270-a1`, ad065051)

Coordinator decision: submenus stay as they are (a cascade hide is a browser hide). menu.md 2.2
(the Tab row) and 2.4 (a new bullet) and conventions 3.9.6 now say so explicitly. Review R1 in the same commit: the Menu page lists "a press outside
that moves no focus" among the `ToggleEvent` cases (a press that focuses something outside
closes through the focus-leave rule first, with the `focusout`).

## Step 3: `refactor/270-a3`, one name for what a popup does when hidden (rank 3)

- `WhenHidden = "returns" | "closes" | "closes-with-layer"` in `layer-gate.ts`.
- Popover hook option `whenHidden?: ({ interestOpen }) => WhenHidden` replaces `closesWithLayer`
  and `closesWhenHidden`. Values: Menu `submenu ? "closes-with-layer" : "closes"`; Combobox,
  MultiSelect, NavigationMenu, HoverCard `"closes"`; Popover `interestOpen ? "closes" :
  "returns"`; Dialog none (returns).
- Apply effect `closes` keeps `hide`, `report`, `whenHidden()` (lost `partOfLayer`); the
  driver has `whenHidden` + `close(element, shown, direct)` (lost `closeWithLayer`,
  `partOfLayer`, `closesWhenHidden`); `NestedLayer.closeWithLayer` → `layerCloses`.
- Gate logic, written out: `whenHidden()` is `"returns"` without `close`; step out → close
  directly unless `"returns"`; `layerCloses(direct)` → close unless `"returns"`; the close is
  direct when the walk is, or always unless `"closes-with-layer"`. Equivalence: every user of
  `partOfLayer` (the submenu) also had `closesWhenHidden` true, so `partOfLayer ||
  closesWhenHidden()` = `whenHidden() !== "returns"` (LG12 was this redundancy; it is gone).
- I kept `direct` as the parameter name rather than the audit's `byWalk`: "direct" is what the
  design text and the comments call it (hidden and reported by the walk itself).
- Unit test `layer-gate.test.tsx`: driver fields renamed; the `"part"` kind (closes with its
  layer, steps out otherwise) is not expressible any more, so its rows use `"submenu"` (same
  expectations) and "a stepping walk steps out both" drives two returning popups.

## Step 4: `refactor/270-a4`, step-out state in the gate, `quietNextShow`, LG8, queued check

- Gate (`OwnLayerGate`): `setOpen` → `commit(open)` (also resets `stepped` and `returning` when
  closed, which the effect did by hand with `gate.shown()` + `shared.returning = false`);
  `stillOpen()` / `reportClosed()` replace `link.current.open`; `returning()` /
  `markReturning()` replace `link.current.returning` (the gate's own step out sets it where the
  driver wrapper did; the boundary check calls `markReturning()`, as it set it by hand even when
  the step out did nothing); `shown()` now also ends `returning`; `effectsConnected()` /
  `setEffectsConnected()` replace `link.current.connected` (JS-free mode included). `committed`
  (for `closedOrRemoved`) stays separate from `open` (cleared by a report): merging them would
  make a reported-but-uncommitted menu read as closed to its submenu's unmount check.
- `refusedFact` → `quietNextShow`: `markQuiet` / `clearQuiet` / `takeQuiet`,
  `showWithFocus({ quiet })`; Dialog's `wasQuiet` / `quiet`; design text (3.9.4, popover.md 2.5,
  dialog.md 2.5, internal-hooks.md) and the unit test renamed.
- LG8: `steppedOut: () => stepped`.
- Queued `afterShow` show: `gate.stillOpen() &&` added (the reviewer's optional item; no row can
  reach it, as R277q showed).

## Step 5: `refactor/270-a6`, Dialog.Popup catches up (rank 6)

Branched from a4 and rebased onto origin/master (13819829, the #272 follow-up; a3 and a1 merged):
CHANGELOG append conflict only.

- Dialog listeners (`command`, `submit` on the root node, `close`, `beforetoggle`) in the
  callback ref with `useLatest` handlers (were `useEffectEvent` + a passive effect on the
  `dialog` state, re-attached on `modal` / `lightDismiss` / `experimental_closedBy` changes).
  `listenDialogDismiss` stays in an effect (it takes those props), as do `attachDismiss` and
  the JS-free `autofocus` (an inline `initialFocus` function would make the ref re-run every
  render). Timing change: the listeners are now in place from the mount commit instead of one
  passive effect later; nothing observed depended on the gap.
- `useMountedRef()` in `overlay-popup.tsx`, used by both Popups.
- `reportFact(root, flags, intent, event, recordedEventWins, ...args)` in `overlay-show.ts` for
  the popover `toggle` fact, the popover's direct report and Dialog's `close` fact. The popover
  path passes `true` (a recorded `event: undefined` stays undefined), Dialog `false` (falls back
  to the `close` event): kept as it was. A candidate for B alignment, low value.
- a3 review items folded in: the `closesWhenHidden` case field is `whenHidden` in four browser
  files (the review named two; panel-layer and nested-layer-close had it too), and
  `layerCloses` uses `=== "closes-with-layer"`.
