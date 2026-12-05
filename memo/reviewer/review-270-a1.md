# Review of refactor/270-a1 (head 0780965a): LG13 row, A1 `fact-hide.ts`, B1

Reviewed 2026-12-05 against `memo/developer/refactor-270-overlay.md`, conventions 3.9.6 (in
overlay-open-state.md), nested-popups.md 2.4 / 2.7, menu.md, menubar.md, context-menu.md and the
docs pages.

## Verdict

**Merge, after one docs wording fix (R1).** All ten sites keep their exact checks, B1 is
complete for Menu and Menubar and touches nothing else, the suite's `eventType` is a
deterministic per-engine expectation rather than a loosening, and LG13 kills the
`closeNested` survivor. The submenu `ToggleEvent` is consistent with the rule as written (my
view below).

## Checks

- tsc, lint, format: clean. Merges onto master with no conflict (`merge-tree`).
- Full `test:jsdom` after build: 7648 pass.
- Browser (Chromium + Firefox) menu, menubar, context-menu, navigation-menu, combobox,
  multi-select, hover-card, internal/overlay: 1905 pass.

## Mutations (scratch)

| Mutation | Result |
|---|---|
| LG13: `closeNested` without `else layer.stepOut(false)` (my review-270-a2 survivor) | 8 fail: the four "Popover > open Collapsible.Panel > Popover" variants, Chromium + Firefox |
| `dismissShown` without `recordCloseIntent` | 17 jsdom rows fail (Menu focus-leave / outside / drag / scroll, Menubar switch, NavigationMenu, MultiSelect, Combobox, HoverCard) |
| `isOpenStillPending` without the `hiddenBeforeToggle` check | 1 fails (the #276 NavigationMenu row) |
| `isOpenStillPending` without the stepped-out check | 1 fails (the LG3 interest row) |

## The ten sites

Each compared with the old code line by line:

| Site | Shown branch | Pending branch |
|---|---|---|
| Combobox `hideListbox` | record + hide, as before | none |
| MultiSelect `leave` | record + hide, as before | none |
| HoverCard Escape / dismiss | record + hide, then focus logic as before | intended, `!hiddenBeforeToggle`, `!steppedOut`: same |
| Lost interest (`use-interest-dismiss`) | same guards in the task; record + hide | `{ hiddenBeforeToggle: false }`: intended + `!steppedOut`, exactly the old condition |
| NavigationMenu focus-leave | records **only in library mode** (`isLibrary ? { recordCloseIntent } : undefined`); JS-free hides with nothing recorded, as before | `isLibrary &&` intended, `!hiddenBeforeToggle`, `!steppedOut`: same |
| `use-overlay-root` `hidePopup` (3.9.14) | `dismissShown(popup)`, no root: nothing recorded (the intent came from `requestClose`), as before | none |
| Menubar `closeMenu` | now records the switch's event (B1) | intended, `!hiddenBeforeToggle`, `!steppedOut`: same |
| Menu focus-leave (`menu-popup.tsx`) | B1: records the `focusout` | none |
| Menu outside (`menu-outside.ts`) | B1: records the `contextmenu` / `pointerdown` / `scroll` | none |
| Menu drag release (`menu-gestures.ts`) | B1: records the `pointerup`; the `isPopoverOpen` guard moved into `dismissShown` | none |

Menu's reshow still calls `hideLayer` directly (`use-popover-popup.ts:282`, untouched). No other
`hideLayer` / `hidePopover()` call in library mode bypasses the helper (I grepped the tree; the
remaining direct `hidePopover()` calls are JS-free, Tooltip, Toast, Popover.Close JS-free,
NavigationMenu.Link JS-free, and the apply effect's own hides).

**The lost-interest reorder is unobservable: agree.** The order is now `interestHide = true`,
`beforeHide`, then record + hide. `beforeHide` is HoverCard's `blurFocusInside`, used only on
the native `interestfor` path. That path attaches none of the JS listeners (the popup's
`focusout` → `startClose` is behind `!native`), so the blur cannot record or request anything in
between. Popover passes no `beforeHide`. The intent's one-task clear is scheduled at the record,
still right before the hide.

## B1

- **Complete for Menu and Menubar.** Every hide those components perform as a fact goes through
  `dismissShown` with its event: focusout, contextmenu, middle pointerdown, scroll, pointerup,
  and the Menubar switch (keydown / pointermove). `MenubarMenu.recordCloseIntent` is wired in
  `menu-trigger.tsx`, and the drag gets `root` from `menu-context-trigger.tsx`.
- **Nothing else changes.** The other components already recorded their cause before the
  branch (Combobox, MultiSelect, HoverCard, NavigationMenu library mode, lost interest). `reason`
  and transition types are untouched.
- **The suite's `eventType` is not a loosening.** `pressFocused` is `focusAtPress === "target"
  && pressFocusesButtons()`, an engine feature probe (`engine.ts:172`). Each engine therefore
  gets one exact expectation: `focusout` where the press focuses the outside button (Chromium,
  Firefox: the focus-leave close runs first), `toggle` where it does not (the release's light
  dismiss, which is the browser's). The same `pressFocused` already drives `focusAfter` in that
  row.

## Findings

- **R1 (should-fix, docs).** `MenuPage.tsx` `onOpenChange` prop text: "else the browser's
  `ToggleEvent` (Escape, **a click outside**, script; …)". A click outside on an element it
  focuses closes the menu through the focus-leave rule first, so `details.event` is the
  `focusout` (the suite row pins this in Chromium and Firefox). Only a press that moves no focus
  (empty space, or engines where buttons do not take focus on click) is the light dismiss's
  `ToggleEvent`. Suggested: "(Escape, a press outside that moves no focus, script; …)", and
  list "a press outside that focuses something" with the `focusout` cases.
- The design wording (conventions 3.9.6 paragraph, nested-popups.md 2.4 / 2.7, the menu,
  context-menu and menubar tables) is accurate, including the submenu clause.

## Open point: a submenu closed with its menu reports its own `ToggleEvent`

**Consistent with the stated rule, and I would keep it.** The rule as now written is mechanical:
`details.event` is the recorded cause when the library hid that popup, and the `ToggleEvent`
when the browser hid it, "a popup the browser closed together with the one the library hid (a
submenu under its menu)" included.
- That matches what happens: `hideLayer(menu)` walks `closeNested`; the submenu's
  `closeWithLayer(false)` leaves a shown submenu to the menu's own `hidePopover()`, and the
  platform's "hide all popovers until" hides it.
- It is also the same answer the same submenu gets under a light dismiss of the root, so a
  consumer reading only the submenu's Root sees one shape for "closed with its parent".

Propagating the cause would be possible: `closeWithLayer` is a natural place to record it on
the nested Root with `{ unlessRecorded: true }`. But it would make a submenu's `details.event`
depend on whether the library or the browser hid its parent, which is a less useful distinction
than "who hid this popup". Leave it unless a consumer asks; if so, it is a small,
separately-decided change.
