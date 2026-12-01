## What's Changed

This release finishes the nested-popup work from beta.7 (#247), for containers that close and reopen (#258).

### Fixes

- **A `keepMounted` container closed while a popup inside it is open** (#258).
  - **Applies to:** a Popover, Combobox, Menu or Dialog nested in a Dialog, AlertDialog or Drawer.
  - **Before:** the nested popup stayed invisibly open in the top layer, so the next Escape or outside click went to it. A nested modal Dialog stayed modal, which left the whole page inert.
  - **Now:** the nested popup leaves the screen with its container. Nothing is reported and it stays `open`. When the container reopens, the popup is shown again above it.
- **Reopening a container during its CSS exit animation** no longer reports a nested popup as `"dismiss"`, even when the nested Popup doesn't re-render (#258).
- **Focus:** when a Dialog closes with a modal Dialog open inside it, focus now returns to the element that opened the outer Dialog instead of `<body>`.

### Behaviour change

A Dialog without `keepMounted` that has a CSS exit animation now removes the popups inside it from the top layer when it starts closing. Before, they stayed above the fading dialog until its content unmounted. Popover containers already behaved this way.

Remaining cases are tracked in #259.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.8...0.1.0-beta.9
