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

## Release note

(final paragraph at the end of this file, written after step 4)
