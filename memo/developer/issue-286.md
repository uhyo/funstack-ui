# #286 Menu submenu hover reports pointerout/pointerover

- Cause: React's `onPointerEnter`/`onPointerLeave` are synthesised from native `pointerover`/`pointerout`,
  so `event.nativeEvent` was the over/out event, not `pointerenter`/`pointerleave` (menu.md 7).
- Fix: `listenHover` in `packages/ui/src/menu/menu-hover.ts` (native listeners, touch filtered);
  SubmenuTrigger attaches it in its `hoverRef` callback ref (with `registerSubmenuHover`), the
  submenu Popup in its `pressRef` (only when `submenu`). Timing untouched (same timers, same calls).
- Menubar: its hover switch is `pointermove` by design (menubar.md, "not pointerenter"), correct.
  NavigationMenu: no JS hover handlers (browser-owned / click). Nothing to change there.
- Left as is: `onPointerEnter`/`onPointerLeave` stay omitted from SubmenuTrigger/Popup prop types
  (owned per menu.md and the docs). Conventions 7.4's "feature-detected" row says a native-listener
  part omits nothing; un-owning them is a design call (architect), not done here.
  Conventions 7.4 also has no row for "React synthesises it but with the wrong native event".
- Rows: jsdom `menu-submenu.test.tsx` hover intent (event type/target for open, popup leave,
  trigger leave; over/out alone do nothing) — all 4 fail on the old code. Browser row in
  `menu.browser.test.tsx` hover intent asserts type on Chromium/Firefox (failed on old code with
  `pointerout`). WebKit not runnable locally (host libs); CI covers it.
