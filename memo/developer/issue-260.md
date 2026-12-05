# #260: nested defaultOpen popups at hydration, one Escape closes both (2026-12-05)

Branch `dev/260`. Investigation only: the cause is a platform rule, every fix is a user-visible
trade-off, so no library change was made (options reported to the PO).

## Root cause: HTML close watcher grouping (anti-abuse), not hydration

Every `auto` popover and every modal dialog the platform shows gets a close watcher. HTML's
"establish a close watcher" puts a new watcher in a new group only while the window's
close watcher manager has fewer groups than its "allowed number of groups" (1, plus one per user
activation); otherwise the watcher joins the last group. A close request (Escape, Android back)
closes a whole group, last watcher first. So two layers shown before the user's first
interaction share one group, and one Escape closes both.

Repro (`issue-260-repro.browser.test.tsx.txt`, a fresh same-origin iframe = a document with no
activation; Chromium + Firefox, local, 2026-12-05):

- Raw platform, no library: `showPopover()` outer + nested `showPopover()`, Escape: both closed.
  Same with `showModal()` + `showPopover()`. After a real click in the frame before the shows:
  first Escape closes the inner only, second the outer.
- A real click *after* the shows does not split the existing group: Escape still closes both.
- Library, client mount (`createRoot`) and hydration (`hydrateRoot` over `renderToString`) behave
  identically: Popover/Popover closes both (`inner dismiss`, `outer dismiss`); modal Dialog +
  Menu and modal Dialog + Popover close both.
- `preventDefault()` on the Escape `keydown` stops the close request in both engines.

The dogfood finding's "client navigation is correct" rows had a click (the navigation) before
the shows: allowed groups = 2. Its "raw platform closes one layer" row must have had an
activation too; without one the raw platform closes both (rows above).

## The Chromium "inner never reported" part

Event order of the grouped close, raw dialog + nested popover:

- Chromium: `beforetoggle:i, cancel:o, beforetoggle:o, close:o, toggle:i, toggle:o`
- Firefox: `beforetoggle:i, cancel:o, beforetoggle:o, toggle:i, toggle:o, close:o`

In Chromium the dialog's `close` comes before the inner popover's `toggle`: the Dialog reports
its dismissal and commits closed (its content unmounts), and the inner popup is a removal by the
time its `toggle` would arrive, which is never reported (conventions 3.9.2), the same as closing
the Dialog with a Close button while the Menu is open. Firefox delivers the inner `toggle` first,
so it reports `inner dismiss`. Consistent with the current rules; no separate bug.

## Options (reported, none implemented)

1. Accept the platform rule, document it (recommended). Docs and design: one Escape closes one
   layer for layers shown on user interaction; layers the page shows on its own before the
   user's first interaction (open at load or hydration, a script or timer) share one close
   group and one Escape or back gesture closes them all, as with the raw platform.
2. Intercept Escape `keydown` (preventDefault, close the topmost library layer as a dismissal).
   Defeats the browser's anti-abuse rule; cannot cover Android back or other close requests;
   group membership is not observable (other dialogs and `CloseWatcher`s share the manager), so
   detection is a heuristic; would re-implement the dialog `cancel` path and `closedby`.
3. Re-show the grouped inner layers at the first user activation so each gets its own group.
   Does not help a first Escape (Escape is no activation); extra toggles and focus handling.

## Release note (draft, option 1)

**Nested popups open at page load close together on the first Escape.** Browsers group the
popups and modal dialogs a page shows before the user's first interaction, so one Escape (or
the Android back gesture) closes them all; this is the platform's anti-abuse rule, and the raw
`showPopover()` / `showModal()` behave the same. Popups opened after an interaction still close
one layer per Escape. Documented on the Popover page (#260).
