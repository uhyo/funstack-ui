# #260: nested defaultOpen popups at hydration, one Escape closes both (2026-12-05)

Branch `dev/260`. The cause is a platform rule, every fix is a user-visible trade-off. The user
chose option 1 (2026-12-05): document it, no library code change.

## Root cause: HTML close watcher grouping (anti-abuse), not hydration

Every `auto` popover and every modal dialog the platform shows gets a close watcher. HTML's
"establish a close watcher" puts a new watcher in a new group only while the window's
close watcher manager has fewer groups than its "allowed number of groups" (1, plus one per user
activation); otherwise the watcher joins the last group. A close request (Escape, Android back)
closes a whole group, last watcher first. So two layers shown before the user's first
interaction share one group, and one Escape closes both.

Repro (first version of `close-watcher-group.browser.test.tsx`, a fresh same-origin iframe = a document with no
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

## Options (option 1 chosen)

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

## Done (option 1)

- Design: overlay-open-state.md 3.9.16 Escape row, conventions 15 "Against the native close
  watchers"; CHANGELOG entry.
- Docs site: concepts/browser-owned-state "One Escape closes one layer" (new paragraph),
  popover "Popups inside a popup" (one clause + link). Skill bullet.
- Tests: `internal/overlay/close-watcher-group.browser.test.tsx` (20 rows in Chromium + Firefox,
  3 local runs green). Raw platform rows, and the three hydrated cases with and without a click
  before. WebKit's event order for the dialog cases was not observable locally: the row accepts
  either documented outcome there.

## Release note

**Nested popups open at page load close together on the first Escape (#260, documented).**
Browsers put the close watchers of popups and modal dialogs a page shows before the user's first
interaction into one group, so one Escape (or the Android back gesture) closes them all: a
Popover inside a Popover, or a Menu or Popover inside a modal Dialog, both `defaultOpen` and
open at hydration. This is the platform's anti-abuse rule; the raw `showPopover()` and
`showModal()` behave the same, and the library does not override it. Popups shown after an
interaction still close one layer per Escape. Each popup the browser hid reports
`onOpenChange(false, { reason: "dismiss" })`, except one removed with its container before its
event arrives (a removal is not reported): Chromium closes a modal Dialog first, so there only the
Dialog reports. Documented under "One Escape closes one layer" on the browser-owned state page
and in the agent skill.
