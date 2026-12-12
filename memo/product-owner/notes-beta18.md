## What's Changed

### Behaviour Changes

- **Dialogs close the popovers they cover before opening** (#311). When a library `Dialog`, `AlertDialog` or `Drawer` opens, it first closes the open library popover parts it would cover (Popover, Menu, Combobox and MultiSelect lists, NavigationMenu panels, HoverCard with `experimental_hint`). Popups that contain the dialog stay open. This applies in every browser:
  - the closed part's `onOpenChange(false)` now runs just before the dialog opens, instead of during its show;
  - if focus was inside a closed part, closing the dialog returns focus to that part's Trigger (before: `<body>`).

### Fixes

- In Safari, a popover part no longer stays open in state after a library Dialog opens over it (#311). Safari hides popovers without firing `beforetoggle`/`toggle` when a dialog opens; the library now closes them itself first. An app's own `<dialog>` and the JS-free modal Dialog still hit the Safari bug (documented).
- A Dialog rendered into a shadow root inside an open Popover keeps that Popover open, matching the browser (#311).
- `Select.Value` no longer runs its own refresh after a form reset; current Chrome (158+) and Safari update `<selectedcontent>` themselves (#316).

### Known issues

- Safari: Shift+Tab does nothing after clicking a button's text when something focusable follows it. This is a WebKit focus-navigation bug affecting every button; for an open MultiSelect it leaves focus on the Trigger (#302). Opening from the keyboard is not affected.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.17...0.1.0-beta.18
