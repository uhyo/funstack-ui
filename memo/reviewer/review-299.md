# Review: dev/299 (7973c84f), the event log in JS-free mode (#299)

Verdict: **FIX FIRST** (one rule violation with a follow-on lost entry; the rest is sound).

## Findings

### 1. Major: a JS-free popup hidden by a boundary logs no close, and its next open is lost

`internal/overlay/use-apply-open-state.ts` `afterDisconnect` -> `closeJsFree` calls `jsFreeHide`
(`hidePopover()` / `close()`) in a microtask after the effects disconnected. When an `<Activity>`
(or a Suspense fallback shown again) hides the Popup, the callback ref's cleanup already removed
the `toggle` / `close` listeners (use-popover-popup.ts `setElement` cleanup, dialog-popup.tsx
likewise), so the hide's event is never heard:

- 3.9.16.6 and conventions 16.6 item 6 say this close is a `"dismiss"` fact. It is not logged.
- Worse, `lastLogged` (overlay-show.ts, WeakMap) still holds `true` for the element, which is the
  same element after the reveal. The next user open's `toggle` finds `true === true` and logs
  nothing; the following close logs. The log reads `[open, close]` with the middle close and open
  missing, which breaks "a later close has an open before it" and open counting.

Reproduced (probe, not committed) for Popover and Dialog in jsdom, Chromium and Firefox:
open via Trigger -> `<Activity mode="hidden">` -> visible -> Trigger again. Expected values
`[true, false, true]`, got `[true]`.

Suggested fix: have the JS-free hide log the dismissal itself, e.g. the Popups' `jsFreeHide`
calls `logShownIfChanged(ctx.logShown, element, false, "dismiss")` after the hide (the guard
de-duplicates when the listener is still attached and hears the `toggle` too). Add a jsdom row:
JS-free Popover and Dialog under a provider, open, `<Activity>` hidden -> one `"dismiss"` fact;
visible, Trigger -> one `"activate"` fact. The existing "hidden with its layer" row only covers
the layer walk with listeners still attached.

### 2. Minor: JSDoc misplaced in the shared suite config

`packages/ui/src/__tests__/overlay-open-state-suite.tsx:323-335`: the new `jsFreeCloses` doc
comment was inserted between the `closeIntents` doc comment and `closeIntents`, so the stale-intent
doc now sits on nothing (and editors show the wrong doc for `closeIntents`). Move it above.

### 3. Nit

- `navigation-menu/navigation-menu-item.tsx:90`: the JSDoc line grew to ~150 columns; rewrap.
- `EventLogPage.tsx` reason table, "dismiss" row says "the layer around it closing"; the rule
  says "the layer or boundary around it hiding". Add "or a boundary hiding it" once finding 1 is
  fixed.
- Popover's `jsFreeCloses` lists only the Trigger (its harness has no Close in `partCloses`); a
  plain JS-free `Popover.Close` was checked by a probe and logs `"activate"`, but no committed row
  covers it (the `action` variant is covered in event-log-jsfree.test.tsx).

## Checked and fine

- Facts only, `kind: "fact"` with `value: true` for opens; no request in JS-free mode.
- Reasons: Trigger/Close/Cancel/Action/`commandfor`/`popovertarget`/`method="dialog"`/Link ->
  `"activate"`; Escape, light dismiss, `requestClose()`, script, outer popover -> `"dismiss"`;
  found open at attach -> `"platform"`.
- `popovertarget` intent ungated (use-popover-popup.ts `onBeforeToggle`): library mode's condition
  is unchanged (it was `isLibrary && ...`, now `...`), so library reasons/details are unchanged;
  in JS-free mode the intent is consumed by `handleHidden`'s `takeCloseIntent` and only feeds the
  log. `clearLater` clears a stale one.
- Link's new `recordCloseIntent` runs only when the panel is open and right before `hidePopover()`.
- DOM read, not `newState`; WeakMap guard; StrictMode double attach (row passes); mode is
  `useMountFixed`, so no mode switch and no double entries.
- `logShown` reads `callbacks.current.eventLog` at call time; provider id change re-attaches no
  listener (row). No document listener added. Unmount while open logs nothing (row).
- No change to prop types, `EventLogEntry` shape (JSDoc only), or server HTML.
- CHANGELOG: one entry appended, no existing line removed.
- Docs/skill accurate apart from nit 3.

## Mutations run (jsdom)

| Mutation | Result |
| --- | --- |
| `logShown` without `isLibrary` gate + popover open logged in library mode | caught (many library rows) |
| drop `logAtAttach` in use-popover-popup.ts | caught (platform + StrictMode rows, Popover and NavigationMenu) |
| dialog JS-free close always `"dismiss"` | caught (Dialog, AlertDialog, Drawer rows) |
| drop `event.target !== element` in dialog `onToggle` | survives: native `toggle` does not bubble, so the filter is defensive only; acceptable |

jsdom: event-log, popover, dialog, alert-dialog, drawer, navigation-menu all pass (1549). CI green
on three engines per the lead.
