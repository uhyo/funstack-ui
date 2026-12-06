# Review: dev/281 (head ac54d222), #281 right- or middle-click outside closes Popover / NavigationMenu

Verdict: **FIX FIRST** (revised). On its own the branch was MERGE-ready (minor follow-ups below),
but dev/283 merges first and creates two semantic conflicts (R1, R2) that dev/281 must fix after
rebasing. Renumber clash with dev/282 to resolve at the second merge.

## Required fixes (interaction with dev/283, raised by the dev/283 reviewer, verified against
origin/dev/283 e4f3244f)

- **R1. Wrong `source` for an interest open.** `popover-popup.tsx` passes
  `source: () => ctx.triggerRef.current` to `listenOutsidePress`. After dev/283,
  `use-popover-popup.ts` shows an interest open with `interest.interestSource() ?? triggerRef`,
  so for nesting the platform uses the InterestTrigger while `isWithin` uses the Trigger (or null
  when there is none). A Popover opened by interest from an InterestTrigger inside another popup,
  rendered elsewhere, is then not nested for the right-click close: a right-click in it closes
  the outer popup. Fix: read the source the last show actually used (record it in
  `usePopoverPopup` and expose it, or resolve with the same `interestSource() ?? triggerRef`
  expression); this also narrows finding 3 below.
- **R2. A right-click on the InterestTrigger closes what interest just opened.**
  `isPopoverInvoker` (`invokers.ts`) only knows `popovertarget` / `commandfor` on
  `button, input`; the InterestTrigger is `<button interestfor>` or `<a href interestfor>`, so it
  is not spared: a right-click on it (the pointer is on it, interest holds) hides the Popover as a
  `contextmenu` dismissal. Light dismiss counts an interest invoker in the popover's ancestry.
  Fix: in the Popover/NavigationMenu sparing, also treat an element whose `interestfor` names
  the popup (`interestForElement === popup`, or the attribute matching its id where the property
  is missing) as inside, including `<a href>` / `<area href>` (not only `button, input`). Add a
  jsdom row (right-click on the InterestTrigger keeps an interest-opened Popover open) and a
  Chromium browser row for R1/R2.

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

## Re-check at 90c08614 (rebased on dev/283; CI 47632851666 green)

Verdict: **MERGE**. R1 and R2 are fixed correctly; the lows are addressed.

- **R1.** `use-popover-popup.ts` records `shownSource` at the library show (the same `used`
  element passed to `showPopover`, so the interest source after dev/283 included), at the
  `beforetoggle` of a browser-run show (`eventSource(toggle)`, JS-free; not overwritten during the
  library's own show, `opening`), and at attach for a popup found shown with none recorded (the
  Trigger: interestfor is client-written, so a pre-hydration open cannot be an interest one; a
  foreign pre-hydration invoker is approximated by the Trigger, documented). Menu, Popover and
  NavigationMenu all read `shown.source`. Correct.
- **R2.** `isInterestInvoker`: `<button>`, `<a href>`, `<area href>`; `interestForElement` where
  present, else the attribute against the id. Correct; Firefox/WebKit then light-dismiss on their
  own (a `ToggleEvent` fact) for an element that does nothing there, documented and asserted.
- **Design text** (3.9.18, nested-popups 2.4, internal-hooks, CHANGELOG) matches the code;
  renumbered to 3.9.18 with conventions stub "3.9.1 to 3.9.18".
- **Runs:** jsdom subset passing; browser `outside-press`, `fact-hide-step-out`, popover in
  Chromium + Firefox: 205 passed, 17 skipped (WebKit not installed locally; CI green).
- **Mutations (jsdom):** show records null: 3 fail; show records the Trigger: 1 fail; no JS-free
  `ToggleEvent.source`: 1 fail; no interest sparing: 4 fail; no `<a>`/`<area>`: 2 fail; `<a>`
  without href: 2 fail; `event.target` for `composedPath()[0]`: 1 fail (shadow row works).
  Survivors (low, not blocking):
  1. Removing the hydration fallback (`shownSource.current = triggerRef.current` at attach)
     survives: no row has a popup found shown at hydration nested elsewhere. Also relies on the
     Trigger's ref being attached before the Popup's (true when the Trigger comes first).
  2. `isInterestInvoker` attribute path accepting any `interestfor` (not only the popup's id)
     survives: the rows only remove the attribute, never point it at another id.
- Nits: the first browser row's title says "keeps it open" while in Firefox/WebKit it asserts the
  close; 3.9.18 says WebKit light-dismisses on the middle button too, which I did not verify (the
  every-engine middle row passes either way).
