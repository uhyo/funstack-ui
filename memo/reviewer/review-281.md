# Review: dev/281 (head ac54d222), #281 right- or middle-click outside closes Popover / NavigationMenu

Verdict: **MERGE** (minor follow-ups below, none blocking). Renumber clash with dev/282 to resolve
at the second merge.

## Runs (detached worktree, after `pnpm build`)

- jsdom + jsdom-isolated: 175 files, 7665 passed, 1 skipped.
- Browser, Chromium + Firefox (`outside-press`, `fact-hide-step-out`, `src/menu`, `src/popover`,
  `src/navigation-menu`): first run 2 failures under load (load avg 24-42; one was a 17 s `hover`
  timeout in a hover row, unrelated to this change); rerun clean, 16 files / 614 tests passing.
  WebKit not run locally (developer reports branch CI green on all three engines at 9abb0421;
  ac54d222 adds only the memo).

## Mutations (jsdom: outside-press + menu/popover/navigation-menu/context-menu)

| Mutation | Result |
| --- | --- |
| no innermost-first sort | 2 fail |
| Popover/NavigationMenu do not spare invokers (in `isWithin`) | 2 fail |
| no nesting through `source` | 1 fail |
| `handled` spares only the handler, not popups nested in it | jsdom passes; browser `fact-hide-step-out` "a move" fails (Chromium) - covered |
| no `handled` at all | 10 fail |
| any button's `pointerdown` closes | 47 fail |
| `event.target` instead of `composedPath()[0]` | **survives** (no shadow-DOM row) |
| Menu spares invokers | 1 fail (menu.test "inline Popup ref ... invoker guard") |
| Popover JS-free installs nothing | 1 fail |
| JS-free records on `ctx` | survives (harmless: nothing reads a JS-free Root's intent) |
| `isWithin` depth guard 0 | 1 fail |
| drop `isPopoverOpen(nested.popup)` | survives (equivalent: `snapshot` is already filtered to shown popups) |
| NavigationMenu does not spare its Trigger | 1 fail |

## Checks

- **Menu unchanged.** Same two listeners (contextmenu bubble, middle pointerdown capture), same
  `isHandledBy` move test, scroll/wheel untouched in `menu-outside.ts`. B1 rows in menu.test
  (`details.event` is the contextmenu / pointerdown) pass. Two deliberate widenings, both
  documented in CHANGELOG: a press inside a popup nested through its `source` (rendered
  elsewhere) no longer closes the Menu, and the shadow-tree target is read via `composedPath()`.
  Both match light dismiss. #259 ContextTrigger move: the "handled spares nested" filter is what
  keeps it; the browser row catches its removal.
- **One report per gesture.** Browser rows assert exactly one call after a 100 ms quiet period,
  and the event type; pass in Firefox (Linux: contextmenu before pointerup). Windows Firefox
  (contextmenu after release) is reasoned in 3.9.17, not testable on Linux CI; acceptable.
- **Inside/outside.** popup, DOM descendants, `<button>` invokers (Popover/NavigationMenu only),
  registered popups whose source is inside (recursive, guarded). Matches light dismiss's popover
  ancestry for library components.
- **Innermost first.** Depth = number of other shown registered popups containing it. Menu in
  Popover (jsdom row checks hide order and both `details.event`), Popover in NavigationMenu panel
  (DOM-nested, same rule), Popover in Dialog (Dialog is not registered; the Popover closes, the
  Dialog stays: matches Firefox). Correct.
- **JS-free.** `root: undefined` -> plain `hidePopover()` via `dismissShown`; installed at the
  open `toggle` or at attach when found open (`use-popover-popup.ts` setElement), so a
  pre-hydration open is covered once hydrated. Matches 3.9.17.
- **Trigger consistency question.** Consistent; no change recommended. Popover/NavigationMenu are
  light-dismiss popups: the invoker is part of the popover's ancestry, and natively neither engine
  closes them on a right-click on the Trigger (Chromium ignores the button, Firefox spares the
  invoker), so sparing it keeps the library identical to the native result. Menu follows native
  *menu* semantics (any press outside the menu closes it), which predates this change, is in
  menu.md 2.2 / context-menu.md 5 and is now stated explicitly in 3.9.17. A left-click on either
  Trigger closes either way (toggle), so the only visible difference is the right-click, and each
  matches its pattern's precedent.
- **Changed expectation (`fact-hide-step-out` "Menu: a right-click outside").** Correct new
  behaviour, not a bent test: the right-click is outside the nested Popover too, so the Popover
  is now dismissed as its own fact with the `contextmenu` (the "press outside the whole stack" row
  of 3.9.16.2), exactly as a left-click outside does; Firefox/WebKit's own light dismiss already
  closed it for a real right-click (the old comment said so). The row checks both Roots' event
  identity and that the inner Trigger loses `data-open` (closed, not stepped out).

## Findings

1. (Low) `design/nested-popups.md` 2.4 lists "Menu's Tab-out, right-click, scroll and drag
   closes" among library fact hides; it should now name the right-/middle-click close of Popover
   and a NavigationMenu panel (3.9.17) too.
2. (Low, test) `outside-press.ts:83` `composedPath()[0]` is untested (mutation survives). A jsdom
   row with a consumer element hosting an open shadow root inside the Popover (right-click on the
   shadow child keeps it open, and one outside in a shadow tree closes it) would pin it.
3. (Low, edge) `source` for Popover/NavigationMenu is the Trigger (`ctx.triggerRef`), not the
   element the platform actually used. A Popover rendered outside an outer popup but opened by a
   foreign invoker inside it is nested for the platform yet not for `isWithin`, so a right-click
   inside it closes the outer one. Rare (needs a portal plus a foreign invoker); could read
   `ToggleEvent.source` or record the invoker later. Not blocking.
4. (Nit) `outside-press.ts:55` `isPopoverOpen(nested.popup)` is redundant: callers pass the
   shown-only `snapshot`.
5. (Process) dev/282 also adds `overlay-open-state.md` 3.9.17 (`onOpenChangeRequest`); whichever
   merges second must renumber (and the conventions 3.9 stub range, CHANGELOG references, source
   comments citing 3.9.17).
