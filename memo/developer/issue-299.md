# #299 event log in JS-free mode (dev/299)

- Emit: `ctx.logShown` (use-overlay-root.ts) via `logShownIfChanged` (overlay-show.ts, WeakMap per
  element, DOM state). Popover popups: `toggle` in use-popover-popup.ts. Dialog: `toggle` (opens),
  `handleClose` (closes). `logAtAttach` in the callback ref → "platform".
- Reasons come from the existing close intents (`takeCloseIntent`); the popovertarget intent was
  library-only before, now both modes. NavigationMenu.Link JS-free close records "activate".
- jsdom shims coalesce toggles like the spec, so `newState` == DOM for a plain merge; the
  newState mutation is only caught by a capturing consumer listener that hides on open.
- Test gotchas: Popup has no `id` prop (generated); set `popovertarget`/`commandfor` on consumer
  buttons after render. A `<dialog>` popup has extra cancel/close listeners from elsewhere, so a
  listener-count row is brittle: the unmount row re-appends the detached element and checks no log.
- Browser: an open NavigationMenu panel covers the next Trigger, so reach it with focus + Enter.
- WebKit cannot launch locally: check CI.
- Review fix: a boundary hide (`jsFreeHide`, after the ref cleanup removed the listeners) must
  log its own "dismiss", or the stale WeakMap `true` swallows the next open.
