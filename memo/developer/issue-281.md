# #281: right- or middle-click outside closes Popover and NavigationMenu (branch dev/281)

Source: dogfood run 10, F7. User decision: close everywhere, as Menu does.

## What was done

- `internal/overlay/outside-press.ts` `listenOutsidePress(popup, { root, source, sparesInvokers,
  handled })`: Menu's `contextmenu` (bubble) + middle `pointerdown` (capture) close, moved out of
  `menu-outside.ts` and shared. One document listener pair per document for all shown popups;
  closes innermost first (depth = how many other registered popups it is nested in).
- "Inside" = light dismiss's ancestry, approximated: composed path from the real target
  (`composedPath()[0]`) up through slots / shadow hosts; reaching the popup; a `<button>`
  invoker of it (Popover, NavigationMenu only; `isPopoverInvoker`); or reaching another
  registered shown popup whose `source` is inside (a nested Popover portalled elsewhere).
- Popover.Popup and NavigationMenu.Popup install it via `whileShown` (root only in library mode;
  JS-free = plain hide). Menu keeps `sparesInvokers: false` + `handled: isHandledBy` (move).

## Why innermost first

Per-popup listeners in show order: the Popover's listener runs first, `hideLayer` steps the
nested Menu out ("closes") with no intent recorded -> Menu's `details.event` undefined (losing
B1). The jsdom row "a right-click outside both" checks the hide order (mutation: removing the
sort fails 2 rows).

## Engine observations (local, Chromium + Firefox; WebKit not installed here)

- Chromium: without the change, Popover/NavigationMenu stay open (browser rows fail).
- Firefox (Linux headless): `contextmenu` fires before the `pointerup` light dismiss; our close
  reports `contextmenu`, no second report. Without the change Firefox reports a ToggleEvent (the
  browser rows' event-type assertion fails).
- Firefox spares the invoker on right-click too (Trigger right-click keeps the Popover open).
- Right-click inside the Popover (on a <p>) while a nested Menu is open: the Menu closes on
  `focusout` first in both engines (mousedown focuses the dialog). Browser row accepts focusout
  or contextmenu for the Menu.
- Windows Firefox (contextmenu after mouseup): light dismiss first, ToggleEvent reported; not
  testable here (CI is Linux). Documented in 3.9.18.

## Not extended

Combobox / MultiSelect (close already, focusout vs toggle), HoverCard (any pointerdown), Dialog
lightDismiss (closedby=any, click-based), Tooltip.

## Later in the same change

- A `contextmenu` a menu handled (ContextTrigger move) spares that menu and every popup nested
  in it (the move's re-show steps them out and back, #259). Found by the full browser run:
  fact-hide-step-out "a move" row failed without it.
- fact-hide-step-out "Menu: a right-click outside" now expects the nested Popover to close as its
  own fact with the contextmenu (no longer a step out).
- Full local browser run (Chromium + Firefox): only those rows failed before the fix; one
  overlay-browser-suite Escape row timed out once under load (other agents running browser
  suites), passed on rerun.
- Branch CI run 47625748214 on 9abb0421: ci, chromium, firefox, webkit all green.

## Review round (review-281.md, MERGE with fixes)

- Rebased on master after #282: renumbered to 3.9.18 (section moved after #282's 3.9.17),
  conventions stub 3.9.1 to 3.9.18, source comments, CHANGELOG entry.
- nested-popups.md 2.4 names the shared right-/middle-click close.
- Shadow-DOM jsdom row (Popover rendered in an open shadow root): `event.target` mutation fails it.
- Dropped the redundant `isPopoverOpen` in `isWithin` (snapshot is shown-only).
- R1 / R2 (after dev/283 landed): `usePopoverPopup` records the source each show used
  (`ShownPopup.source`, passed as whileShown's second argument; library show source incl. the
  interest source, JS-free `ToggleEvent.source`, Trigger when found shown at hydration). Menu,
  Popover, NavigationMenu read it. `isInterestInvoker` (invokers.ts): button / a[href] /
  area[href] whose `interestForElement` (else attribute vs id) is the popup; spared with
  `sparesInvokers`. Firefox has no interestfor: its own light dismiss closes on a right-click
  on an InterestTrigger (ToggleEvent); the browser row asserts that branch.
- Mutations: Popover source back to triggerRef fails 2 jsdom rows + the Chromium nested row;
  no isInterestInvoker fails 4 jsdom rows + 2 Chromium rows; no JS-free eventSource record
  fails the JS-free foreign-invoker row.
