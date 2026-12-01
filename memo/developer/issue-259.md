# #259: hiding what is around a popup is not a dismissal (2026-12-01)

Branch `dev/259` (from `design/259`). Design: conventions 3.9.16, popover.md 2.5, the #259
CHANGELOG entries. Four commits, one per step.

## Step 1: containers + Menu

- `layer-gate.ts`: `closeNested` (closing walk), `hideLayer` (WeakMap element -> gate, filled
  by `see`), `isSteppedOut`, `hiddenOrRemoved` + `setOuter`, `closeWithLayer` on the driver.
- `use-apply-open-state.ts`: hide branch walks for both kinds; end-of-run walk is a closing one
  when committed closed; `closesWithLayer` option; cleanup queues `afterDisconnect` (microtask).
- A submenu with listeners attached and shown is left to the parent's `hidePopover()` (its
  `toggle` reports it: existing rows unchanged). Detached (keepMounted + transition): hidden with
  echo, reported directly. Unmounted (no keepMounted + transition): reported by its own
  microtask when `outer.hiddenOrRemoved()`. Two-level unmount needed `hiddenOrRemoved`
  (recursive through the removed outer gates): `outer.connected()` alone missed it.
- Guards (`isSteppedOut`): NavigationMenu focus-leave (probed: fails without, a Drawer closed
  through state returning focus to its opener outside the item), Menubar supersede (read only),
  HoverCard `dismiss` pending branch + `use-interest-dismiss` request (found by the hint
  HoverCard + CSS exit row: closed in state by a request).
- Disabled check: 136 / 350 browser rows fail with the step's sources reverted. Rows that pass
  then pin uniformity (nested dialogs, manual HoverCard containers, transition cells, heard
  submenu toggles).
- Test plan notes: a manual HoverCard nested in a Popover closes itself on a press outside
  (its own rule), so that row asserts one dismiss. HoverCard Escape / press outside with a popup
  inside cannot observe the helper (innermost first / the nested popup is pressed outside too).

## Step 2: boundaries

- `afterDisconnect` boundary branch: `gate.stepOut(false)` + `boundary` mark when committed
  open; direct show consumes it (quiet = `flags.markFact()`), queue / rejoin drop it.
- Quietness propagates through `gate.quietly` / `showingQuietly` (two-level row needs it).
- `showWithFocus` focus put-back (Chromium A9); also fixes #156 in Chromium (new browser row).
- Non-modal Dialog nested in a Popover: not top layer, `onTop` meaningless there.
- Disabled: 88 / 102 fail; guards pass.

## Step 3: panels

- `createPanelGate` / `usePanelLayer(kind, enabled)` / `DETAILS_PANEL` / `UNTIL_FOUND_PANEL`.
- `returning` replaces `boundary` (set by every step out while open). Needed: a popup that
  re-renders in the closing commit queues on the panel and would take focus at reopen.
- Chromium display lock: modal dialog shown right after details opens had nothing focusable;
  `getBoundingClientRect()` on the panel first.
- Disabled: 106 / 108 fail without panel layers; 44 fail without `returning` from step outs.

## Step 4: JS-free popups

- JS-free mode: the apply effect registers a `NestedLayer` (`jsFreeHide`: `hidePopover()` /
  `close()`; no rejoin) and its cleanup's microtask closes it when a boundary hid it.
- Menu has no JS-free mode: NavigationMenu panel used in its place in the rows.
- NavigationMenu's JS-free `data-open` is on its Trigger (the popup's `syncOpen`).
- Disabled: 24 / 24 fail.

## Review fixes (review-259)

- S1 stale `stepped` cleared in the closed branch; N1 until-found watched by MutationObserver;
  N2 `closedOrRemoved` + gate `setOpen`; N3 per-call counts; N4 guarded layout read; N5 quiet
  move rejoin; N6 3.9.16 sentence. New rows fail without (S1, N2, N5); N1 pinned in jsdom.

## Side findings

- NavigationMenu focus-leave request on a stepped-out panel: real (probed), guarded.
- #156 refused re-open of a non-modal Dialog in Chromium: real (focus to body), fixed by the
  `showWithFocus` put-back; browser row added.
- Tooltip in hidden content: hidden by its own rules (pointer leave / focus loss) in Chromium
  and Firefox for Activity, until-found and Collapsible. Nothing to do.

## Release note

Hiding what is around a popup no longer dismisses it (#259). A popup open inside a Popover,
Menu, HoverCard or NavigationMenu panel that the library closes (a Close part or the Trigger
from the keyboard, a controlled `open={false}`, an item's activation, Tab out of a menu, focus
leaving a Combobox, lost interest) no longer gets `onOpenChange(false, { reason: "dismiss" })`:
it leaves the screen with its container, stays open in state, and is shown again, on top, at
the container's next open, as inside a Dialog since #258. What the browser does itself is
still reported: Escape closes the innermost popup, a press outside closes each popup it lands
outside of. A submenu is the exception: a menu that closes, for any cause, reports each open
submenu closed exactly once, also when `transition` hid the content first, and reopens at its
first level. A popup open inside a `keepMounted` Tabs panel switched away, an Accordion or
Collapsible panel that closes, a `keepMounted="until-found"` Tabs panel, a Suspense fallback
shown again or an `<Activity>` of your own now leaves the top layer with it (before, it stayed
there invisible, took the next Escape, and a modal Dialog kept the page inert) and comes back
when it is shown again, without moving focus (a modal Dialog takes focus). A popup in JS-free
mode inside any of them is closed with it. Also fixed: in Chromium, the re-open of a non-modal
Dialog whose dismissal a controlled parent refused took focus off the field the user had
clicked.
