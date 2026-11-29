# #232 Drawer swipe from links and buttons

- Touch (Chromium CDP): `lostpointercapture` of the implicit capture on the pressed element
  bubbles to the dialog's listener and cancelled the swipe. Every descendant press failed, not only
  links. Fix: ignore when `event.target !== element`.
- Mouse: `dragstart` on `<a href>` fires before any `pointermove` past the press (Chromium and
  Firefox), then `pointercancel`. Chromium fires `dragstart` even after the swipe started (capture
  taken). Fix: prevent `dragstart` of default-draggable targets while a press is recorded.
- Touch helper: `cdp()` from `vitest/browser` + `Input.dispatchTouchEvent` at page coordinates
  (`toPagePoint`). No `hasTouch` context needed; pointerType is "touch" and implicit capture works.
- Debug trick: browser test console output is swallowed in this setup; fail an `expect(log).toBe("")`
  to read a trace.

## Follow-ups

- WebKit outcome of the link rows in `drawer.browser.test.tsx` (`linkDragsNatively`): learn
  whether Playwright's WebKit fires a link `dragstart` under a real mouse drag (needs a CI run
  or a machine where WebKit launches), then pin it (a `dragstart` required, or the
  no-drag click branch) instead of accepting either. Review round 2, nit 10.
