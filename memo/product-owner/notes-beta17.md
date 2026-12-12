## What's Changed

### Behaviour Changes

- Dialog / Drawer: `onOpenChange(false)` can now be called after the Dialog unmounted, when one press closed both the dialog and the Popover, Menu or listbox it is rendered in (#303).
- Dialog / Drawer `lightDismiss`: the right- and middle-click outside listeners moved to the document, like popover parts' (middle click in the capture phase). A `stopPropagation()` of a middle `pointerdown` inside the page no longer keeps the dialog open (#306).
- A library Dialog, AlertDialog or Drawer shown while a library popover part is inside its hide opens one task later, so the hide ends normally and focus returns to the Trigger (#308).

### Fixes

- A Dialog inside a popover part reports its close in Firefox and WebKit when one press closes both, and in Firefox a `keepMounted` Popover no longer leaves the Dialog stuck and unopenable (#303).
- No `InvalidStateError` when `onOpenChange` hides an `<Activity>` around a Popover and reveals it before the hide finishes (#304).
- Dialog `details.returnValue` is `""` for an Escape or light dismiss after a reopen, instead of the previous close's value (#305).
- A right or middle click outside a `lightDismiss` Dialog and the Popover it sits in closes both, innermost first; the Dialog no longer comes back when the Popover reopens (#306).
- A popover show the platform blocks during another popover's hide is retried a task later instead of throwing: a Popover mounted open from `onOpenChange(false)` no longer unmounts the app, and `toast()` from `onOpenChange(false)` now appears (#307).
- A Popover no longer becomes permanently unopenable when a dialog is shown inside its hide (#308).

### Known issues

- WebKit hides open popovers without `beforetoggle` / `toggle` when a dialog is shown, so a library popover part open at that moment stays open in state (#311).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.16...0.1.0-beta.17
