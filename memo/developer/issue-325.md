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

- The dialog Popup's `beforetoggle` listener is the capture one (an inline consumer ref re-attaches
  it after Drawer's swipe listener). It hears nested popups' events too: keep the target check.
- jsdom's dialog shim ties `:modal` to `open`, so "still modal without the attribute" needs a
  browser.

## Breaking change, wording for the release notes

Complete text; it replaces the shorter footer of `21748379`.

1. **An open by a script has the reason `"platform"`.** When a script opens an overlay with
   `showPopover()` or `togglePopover()`, `details.reason` is `"platform"` instead of
   `"activate"`. `"activate"` on an open now means that an element asked: the Trigger, or your own
   `popovertarget`, `commandfor` or `interestfor` button.
   - `showPopover({ source })` is `"activate"` only if `source` is such a button for this popup.
   - A `popovertarget` button inside the shadow tree of a custom element is `"platform"` too. A
     `commandfor` button there stays `"activate"`.
   - The event log has the same reasons, also in JS-free mode, for dialogs too.
2. **`showModal()` and `show()` on a dialog are requests.** This applies to a Dialog, AlertDialog
   or Drawer with any of `open`, `defaultOpen`, `openChangeAction` or `onOpenChange`. The call no
   longer opens the dialog synchronously: it calls
   `openChangeAction(true, { reason: "platform" })`, and the dialog opens when that has settled and
   the content is ready.
   - The `modal` prop decides how the dialog opens, not the method: `show()` opens a modal Root's
     dialog modal, and `showModal()` opens a `modal={false}` one non-modal.
   - With a controlled `open` and no `openChangeAction`, the call does nothing (an error is logged
     in development).
   - `close()` followed by `showModal()` or `show()` in the same task leaves the dialog closed.
   - Your own `beforetoggle` listener on the dialog sees two opening events: the script's, which is
     cancelled (`defaultPrevented`), and then the one of the real show.
3. **The `open` attribute of such a dialog is undone.** A dialog opened by writing the attribute is
   closed, and one hidden by removing it is shown again, or properly closed if its state is
   closed, at the next render of the Popup. An error is logged in development.
