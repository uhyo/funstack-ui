# #325 script-driven opens (branch dev/325)

- `internal/overlay/invokers.ts`: `namesPopup`, `markInvokerOpen` (module WeakSet keyed by the
  popup, no context plumbing), `openReason` (consumes the mark). Both Popups call it at the
  opening `beforetoggle` in both modes; JS-free keeps the result in `openedBy` until `toggle`.
- `dialog-popup.tsx`: `opening` is set around `showModal()` / `show()` only, not around
  `hidePopoversForDialogShow` (a handler's `showModal()` there is a script's).
- `known` holds the element, not a boolean: a remount (`transition` set later) must not read as
  "closed, known". Reset from the DOM at mount and at every reveal (`reconcileOnMount`):
  a step out after a boundary runs with the `beforetoggle` listener detached.
- Never false "open, not known": that would close a good dialog. Do not clear `known` in the
  ref's cleanup (an inline consumer ref detaches at every render).
- jsdom has no `popover` IDL, so `hidePopoversForDialogShow` hides nothing there: rows about
  handlers inside a dialog's show need the browser.
- `gainInterest` (interest-shim) defines `interestForElement` on the source only; on the
  prototype it would switch engine detection on for the worker's other files.
- Known leftover: a dialog found open at a reveal or before hydration keeps the modality it was
  opened with, also when committed `open` was already `true` (3.9.18 item 8, unsupported).
