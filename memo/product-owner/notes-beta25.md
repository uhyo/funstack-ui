## What's Changed

This release defines what happens when a script, rather than the user, opens an overlay (#325). If your app never calls `showPopover()`, `showModal()` or `show()` on a FUNSTACK UI popup, and never writes a dialog's `open` attribute, nothing changes for you.

### Breaking Changes

- **An open by a script has the reason `"platform"`.** When a script opens an overlay with `showPopover()` or `togglePopover()`, `details.reason` is `"platform"` instead of `"activate"`. `"activate"` on an open now means that an element asked: the Trigger, or your own `popovertarget`, `commandfor` or `interestfor` button.
  - `showPopover({ source })` is `"activate"` only if `source` is such a button for this popup.
  - A `popovertarget` or `interestfor` button inside the shadow tree of a custom element is `"platform"` too. A `commandfor` button there stays `"activate"`.
  - The event log has the same reasons, also for overlays in JS-free mode.
- **`showModal()` and `show()` on a dialog are requests.** This applies to a Dialog, AlertDialog or Drawer with any of `open`, `defaultOpen`, `openChangeAction` or `onOpenChange`. The call no longer opens the dialog synchronously: it calls `openChangeAction(true, { reason: "platform" })`, and the dialog opens when that has settled and the content is ready.
  - The `modal` prop decides how the dialog opens, not the method: `show()` opens a modal Root's dialog modal, and `showModal()` opens a `modal={false}` one non-modal.
  - With a controlled `open` and no `openChangeAction`, the call does nothing, and an error is logged in development.
  - `close()` followed by `showModal()` or `show()` in the same task leaves the dialog closed.
  - Your own `beforetoggle` listener on the dialog sees two opening events: the script's, which is cancelled (`defaultPrevented`), and then the one of the real show.
- **The `open` attribute of such a dialog is undone.** A dialog opened by writing the attribute is closed at the next render of the Popup. One hidden by removing the attribute is shown again, or properly closed if its state is closed. An error is logged in development.

### Fixes

- A script's `showModal()` or `show()` no longer opens an empty dialog that the library does not know about. In the worst case, an AlertDialog ended up open but not modal, and Escape did nothing.
- A modal dialog whose `open` attribute was removed by a script, and which was then closed by state, no longer leaves the rest of the page inert.

### Docs

- The Dialog page has a new section, "A script that opens or closes the dialog".

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.24...0.1.0-beta.25
