# Review: dev/286 (#286, native hover events for Menu submenus)

Branch head 107f116b (273a0e2f fix + un-own commit). Worktree at the head, detached.

## Verdict: MERGE

No blocking or medium findings. Two low test gaps (both pre-existing, not introduced here) and
one nit.

## Checks

- **Timing unchanged.** `hoverEnter` / `hoverLeave` / `scheduleHoverClose` / `cancelClose` are
  the same calls with the same timers; only the event source changed. Submenus are DOM
  descendants (no portal; `menu-gestures.ts` relies on it), so native `pointerenter` /
  `pointerleave` fire on exactly the boundaries React's over/out-derived enter/leave did
  (trigger -> own Popup: Popup is a DOM sibling, leave fires; level-1 Popup -> nested Popup:
  descendant, no leave, both before and after). No safe triangle exists in v0 (menu.md 7), so
  nothing there to preserve; the grace is the `closeDelay` plus the `:hover` recheck, untouched.
- **Context-menu drag** (`registerSubmenuHover`): still registered from the same ref callback;
  under pointer capture neither React's nor the native enter/leave fire on the trigger, so no
  double `enter`. Unchanged.
- **Touch** filtered in `listenHover` for both enter and leave, as before.
- **Listeners.** Trigger: `hoverRef` (stable deps) registers + listens, cleanup does both. Popup:
  `pressRef` adds hover listeners only when `submenu`, deps `[checkElement, submenu, latestMenu]`,
  cleanup removes pointerdown + hover. Handlers read `latestHover` / `latestMenu`, so a re-attach
  from a changed merged ref (inline consumer ref) is harmless; no double listeners.
- **Consumer handlers.** Native listeners are on the target element, so they run at target phase
  before React's root listener; a consumer `stopPropagation()` in `onPointerEnter` cannot stop
  them, and nothing in the hover intent reads `defaultPrevented`. Row covers both parts.
- **Conventions 7.4 row.** Consistent with HoverCard (`use-hover-card-interest.ts`) and Tooltip
  (`use-tooltip-interaction.ts`), which listen natively and own no `onPointer*` keys. The
  `onFocus` / `onBlur` carve-out is right: the 2.2 reason table explicitly says `type` is
  `"focusin"` for React's `onFocus`. The row is scoped to events that reach `details.event`, so
  `Toast.Viewport`'s React `onPointerEnter` / `onPointerLeave` (hover pause, no action event)
  correctly stays.
- Docs page, menu.md 3.3 / 3.8 / 7, CHANGELOG all updated; typecheck clean.

## Runs

- jsdom, full: green apart from load/environment failures (machine load ~63): `directives.test.ts`
  needs a build (green after `pnpm build`), `form-error.test.tsx` 5 s timeout (green alone).
  Menu files: 516/516.
- Browser, Chromium + Firefox, `src/menu/menu.browser.test.tsx` + `src/menubar`: 159 pass, 1
  Firefox timeout in the unrelated `experimental_focusGroup` JS-path row under load; the Firefox
  file rerun alone 69/69.

## Mutations (jsdom menu-submenu, menu-context-trigger, menu)

| Mutation | Result |
|---|---|
| touch enter not filtered | killed (1) |
| touch leave not filtered | **survives** (also in Chromium browser) |
| Popup enter does not cancel close | killed (2) |
| Popup leave does not schedule close | killed (2) |
| hover listeners on a top-level Popup too | **survives** (also all Chromium menu/menubar/context-menu browser) |
| Trigger cleanup does not unlisten | survives |
| Popup cleanup does not unlisten | survives |
| listen to pointerover / pointerout | killed (5) |
| no native listener on Trigger | killed (9) |

## Findings

1. Low (pre-existing gap) `menu-submenu.test.tsx:300`: the touch row only fires a touch
   `pointerenter`. Dropping the leave filter survives; with it, a touch tap that opened a
   submenu would be followed by the touch `pointerleave` (after `pointerup`) and close it 150 ms
   later. Add a touch `pointerleave` on the trigger / Popup of an open submenu and assert it
   stays open.
2. Low (pre-existing gap) `menu-popup.tsx:289`: nothing asserts a top-level Popup has no hover
   close; `submenu ? listenHover(...)` -> always survives. A row: open the top-level menu, mouse
   `pointerleave` from its Popup, advance 500 ms, still open.
3. Nit: leak mutations survive (cleanup not removing listeners). The code is visibly right and a
   row needs a `render` element swap; optional.
4. Nit `internal/overlay/use-popover-trigger.ts:92`: `PopoverTriggerHandlers` still lists
   `onPointerEnter` / `onPointerLeave` ("Menu's keys and hover intent"); no caller passes them
   now. Could be trimmed to keep the internal API honest.
