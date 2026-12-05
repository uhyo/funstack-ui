# #263: a menu closes when what is around it hides (2026-12-05)

Branch `dev/263`. User decision: option 3 (issue comment). Design: conventions 3.9.16 "A menu
closes when what is around it hides", popover.md 2.5 "Closes when hidden", menu.md 2.2 / 7,
CHANGELOG entry of 2026-12-05.

## Mechanism

- `layer-gate.ts`: driver gets `closesWhenHidden` and `partOfLayer`; `closeWithLayer` callback
  gets `direct`. A gate with `closesWhenHidden` turns every `stepOut` into `closeWith(true)`.
  `closeNested(direct)` passes `direct` down; a popup that is not `partOfLayer` always closes
  directly (and so do its parts).
- `use-apply-open-state.ts`: callback: not direct = #259 submenu path (left to the parent's
  `hidePopover()` when shown + attached); direct = only when shown, hide with echo + report.
  Unmount check unchanged (covers every `closesWithLayer` popup, top-level menus included).
- `use-popover-popup.ts`: `closesWhenHidden` option; `menu-popup.tsx` sets it on every menu.

## Findings

- First version left submenus of a directly-closed menu to the menu's `hidePopover()`: the
  menu's own report commits `false` synchronously, its content unmounts before the submenu's
  `toggle` task, and the submenu's `awaitingClose` (set at its `beforetoggle`) blocked the
  unmount report: submenu never reported (N2 Collapsible row, keepMounted Dialog rows). Fixed
  by `direct` propagation.
- Focus after a keepMounted Dialog (opened by state) closes over a focused menu: `<body>` or
  the button, engine-dependent; the row asserts only "not inside the container".
- Disabled check (`closesWhenHidden: false` in menu-popup): 36 / 36 changed or new browser rows
  fail in Chromium, 2 / 2 jsdom component rows.
- Select has no open state; Combobox / MultiSelect / NavigationMenu keep stepping out.

## Release note

A Menu no longer comes back open without focus (#263). When what is around an open menu hides
(the Dialog, Drawer, Popover or HoverCard it is in closes, an Accordion or Collapsible panel
closes, a tab is switched away, a Suspense fallback is shown again, an `<Activity>` hides it),
the menu now closes: its Root gets `onOpenChange(false, { reason: "dismiss" })` once, each open
submenu too, and the menu is still closed when its surroundings come back. Before, it stepped
out and returned as an open `role="menu"` with focus on `<body>`, so the arrow keys did nothing
until the user clicked into it. This applies to every menu: a Trigger's, a ContextTrigger's, a
Menubar's and submenus (a boundary around a submenu alone closes only the submenu). A controlled
Menu whose parent keeps `open` refuses the close and is shown again with its surroundings,
without moving focus. A controlled Menu inside a container without `keepMounted` is now also
told when the container's close unmounts it, so it no longer reopens with the container. Other
popups (Popover, Combobox, MultiSelect, HoverCard, NavigationMenu, the dialogs) keep leaving the
screen with their surroundings and coming back.

## Round 2 (2026-12-05): one test for which popups come back

Design: `design/stepout` (f6a35b19, merged), conventions 3.9.16 "Which popups come back". User
confirmed: Combobox / MultiSelect listboxes, NavigationMenu panel (library mode), HoverCard and
an interest-opened Popover close too; refused controlled closes come back without focus;
submenus close.

- `closesWhenHidden` became a function on the driver (`() => boolean`), Popover passes
  `"interest"` (reads `useInterestDismiss().isInterestOpen()`).
- Bug found: `reset()` at element detach cleared the interest flag before the boundary check
  read it. Kept now; cleared at the hidden toggle / routed open / direct close.
- Gate: closing walk checks `partOfLayer || closesWhenHidden()` (a Popover with the `closes`
  object but no interest must still step out). `stepped` stays set after a direct close of a
  shown popup (guards for a refused close).
- Review fixes N1 (`closedByStepOut`, no row reaches it), N2 (`closes`), N3 (docs), N4 (rows).
- Disabled check: the five new flags off: 97 browser rows fail (Chromium, `src/internal/overlay`).

## Release note (round 2, replaces the paragraph above)

Popups that focus or the pointer hold open no longer come back without them (#263). When what
is around an open popup hides (the Dialog, Drawer, Popover or HoverCard it is in closes, an
Accordion or Collapsible panel closes, a tab is switched away, a Suspense fallback is shown
again, an `<Activity>` hides it), the library now asks one question: would the popup still be
open if the user had only moved focus and the pointer away? A Popover, Dialog, AlertDialog or
Drawer would, and keeps leaving the screen with its surroundings and coming back. A Menu (with
context menus, Menubar menus and submenus), a Combobox or MultiSelect listbox, a
NavigationMenu panel, a HoverCard and a Popover opened by interest (`interestfor`) would not:
they now close, with `onOpenChange(false, { reason: "dismiss" })` once, and are still closed
when their surroundings come back. Before, they returned open with focus on `<body>`, where
their keys did nothing (and a HoverCard sat over a link nobody pointed at). A controlled popup
whose parent keeps `open` refuses the close and is shown again with its surroundings, without
moving focus. A Combobox's typed text is not touched by this close. For a container the library
closes, that `onOpenChange` runs inside React's commit: set state directly, and do not call
`flushSync` there. A controlled one of these popups inside a container without `keepMounted` is
now also told when the container's close unmounts it.
