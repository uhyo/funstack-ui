# #286 Menu submenu hover reports pointerout/pointerover

- Cause: React's `onPointerEnter`/`onPointerLeave` are synthesised from native `pointerover`/`pointerout`,
  so `event.nativeEvent` was the over/out event, not `pointerenter`/`pointerleave` (menu.md 7).
- Fix: `listenHover` in `packages/ui/src/menu/menu-hover.ts` (native listeners, touch filtered);
  SubmenuTrigger attaches it in its `hoverRef` callback ref (with `registerSubmenuHover`), the
  submenu Popup in its `pressRef` (only when `submenu`). Timing untouched (same timers, same calls).
- Menubar: its hover switch is `pointermove` by design (menubar.md, "not pointerenter"), correct.
  NavigationMenu: no JS hover handlers (browser-owned / click). Nothing to change there.
- Second commit (lead's request): `onPointerEnter`/`onPointerLeave` un-owned on SubmenuTrigger and
  Menu.Popup (props widened), menu.md 3.3/3.8/7, docs props tables, a new conventions 7.4 row
  ("React synthesizes from a different native event"), CHANGELOG entry. Harness `SubmenuContent`
  got a `subTrigger` prop for the consumer-handler row.
- Branch was rebased onto master (pull --rebase) before the second commit, so dev/286 was
  force-pushed (with lease); first head 9b1e5e9b became 273a0e2f.
- One unexplained docs `test:jsdom` failure in a gate run (log lost); 3 reruns green.
- Rows: jsdom `menu-submenu.test.tsx` hover intent (event type/target for open, popup leave,
  trigger leave; over/out alone do nothing) — all 4 fail on the old code. Browser row in
  `menu.browser.test.tsx` hover intent asserts type on Chromium/Firefox (failed on old code with
  `pointerout`). WebKit not runnable locally (host libs); CI covers it.
