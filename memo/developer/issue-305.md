# #305: stale returnValue after a reopen

- Cause confirmed: HTML show()/showModal() never touch returnValue (spec read 2026-12-09; platform
  row in dialog.browser.test.tsx passes in Chromium + Firefox locally, WebKit in CI). The library
  never reset it, so a dismissal after `Close value="x"` + reopen reported "x".
- jsdom shim models returnValue faithfully (persists across show), so jsdom rows reproduce it.
- Fix in dialog-popup.tsx only (useDialogPopup: Dialog, AlertDialog, Drawer):
  - opening `beforetoggle` (library mode, `!flags.awaitingClose()`): `returnValue = ""`;
  - `handleClose` (library path): read returnValue first, then reset if `element.open` (deferred
    reset of a show inside the close's wait);
  - `reconcileOnMount`: reset (pre-hydration show).
- JS-free mode untouched (no library reader).
- Hydration row: the pre-hydration close's queued `close` event must run before hydrating
  (await tasks in `mutate`), otherwise the hydrated listener hears it as a dismissal of the open
  dialog.
- Nothing in internal/overlay touched.
