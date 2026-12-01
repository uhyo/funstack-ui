# #247: a popup open on mount inside a Dialog is no longer dismissed (2026-12-01)

Branch `dev/247`. Found in the #244 review (`memo/reviewer/review-244.md` on `review/244`, S1).

## Cause

Every library Popup shows itself in its apply effect, a layout effect. Layout effects run
children first, so when a container and a popup inside it open in the same commit (the inner
`defaultOpen` in content that mounts with the container, both `defaultOpen`, or one controlled
update opening both), the inner `showPopover()` ran first and the container's `showModal()`,
`show()` or `showPopover()` second. HTML runs "hide all popovers until" in all three (a dialog's
`show()` too, not only `showModal()`; a popover's show hides every `auto` popover that is not its
ancestor), so the inner popover was hidden right after it was shown. Its `toggle` reported the hide
as a fact: uncontrolled, `onOpenChange(false, { reason: "dismiss" })` and the popup stayed closed
(`aria-expanded="false"`); controlled with `open={true}`, the same call and then the 3.9.4 re-open.

Confirmed with the fix disabled (`nested-open-on-mount.browser.test.tsx`): all 90 rows fail in
Chromium and in Firefox (180 of 180). Uncontrolled rows: the inner popup is not `:popover-open`
(Combobox `aria-expanded="false"`). Controlled rows: `onOpenChange(false, { reason: "dismiss" })`
once, then the 3.9.4 re-open. Affected: Combobox, MultiSelect, Menu, Popover,
NavigationMenu.Item, HoverCard with `experimental_hint`, inside a modal Dialog, AlertDialog,
Drawer, a non-modal Dialog (`show()` hides popovers too) and a Popover (nested Popovers both
`defaultOpen`). Not affected: a default HoverCard (`popover="manual"`). Select has no
`defaultOpen` (native picker); Tooltip has no `open` prop. WebKit could not be run locally (host
libraries missing: libgtk-4 etc.); CI runs it. Where `hint` is unsupported (Safari 27.0) the
HoverCard rows pass either way.

## Fix

`internal/overlay/layer-gate.ts`: each library Popup (`useApplyOpenState` creates it) provides a
gate to its content through `renderOverlayContent`. The apply effect's show, inside a library
Popup whose element is not shown yet, queues itself on that gate instead of showing; the
container's apply effect runs the queue right after its own show (same layout phase). The queued
entry is cancelled by the next run of the inner apply effect, and re-checks connected / hidden /
not `awaitingClose`. Nested levels chain (the queued show flushes its own gate). JS-free Popups
provide `null` (no layout effect to wait for). No public API change, no change to `reason`
meanings: the hide simply no longer happens.

Design: popover.md 2.5 ("after the enclosing layer") and 2.6, dialog.md 2.5, internal-hooks.md
index; CHANGELOG entry.

## Tests

- jsdom `internal/overlay/layer-gate.test.tsx`: call order of the platform shows (dialog before
  listbox; Popover > Popover > Menu outermost first; a nested open in an already-open dialog
  shows at once), and the gate's queue / cancel. The order rows fail with the gate disabled.
- browser `internal/overlay/nested-open-on-mount.browser.test.tsx`: Combobox, MultiSelect, Menu,
  Popover, NavigationMenu.Item, HoverCard (`experimental_hint`) inside a modal Dialog,
  AlertDialog, Drawer, non-modal Dialog and Popover; container opened by its Trigger, both
  `defaultOpen`, one controlled update. Asserts both shown and no `onOpenChange` call.

## Release note

A popup that is open when its container opens is now shown inside it instead of being closed
right away. Before, a Combobox, MultiSelect, Menu, Popover, NavigationMenu item or hint
HoverCard with `defaultOpen` (or a controlled `open` set together with the container's) inside a
Dialog, AlertDialog, Drawer or Popover opened and was immediately hidden by the container's own
show, and `onOpenChange(false, { reason: "dismiss" })` was called although the user did
nothing. The library now shows a nested popup right after its container, so both stay open and
no callback is called (#247).
