# #295: a popover part's fact at the closing `beforetoggle` (plan for the developer)

Rules: conventions 3.9.2.1, 3.9.2.2, 3.9.3, 3.9.16.2.1 (`design/overlay-open-state.md`),
conventions 16.6 item 3, `nested-popups.md` 2.1 and 5, `popover.md` 2.5 and 4.4. Changelog entry
"2026-12-08, #295". Platform probe: `memo/architect/probes-295/` (`page.html`, `run.cjs`,
`output.txt`; Chromium and Firefox, WebKit not run here).

## What the probe showed (the three facts the code depends on)

1. Light dismiss fires the popover's closing `beforetoggle` **before the `pointerup` is
   dispatched to the page** (order: `pointerdown`, `beforetoggle`, `pointerup`, `click`,
   `toggle`). Nothing recorded at `pointerup` or `click` can name the cause.
2. After a browser's hide, the microtask that follows the `beforetoggle` listener still finds
   `:popover-open`. React flushes a discrete update there, so **the fact's commit runs in the
   middle of the hide**.
3. A `hidePopover()` in that microtask returns with the popup hidden and **no `toggle` is ever
   fired**. Today's apply effect would do exactly that (`!ctx.deferred && shown` → `hide`), and
   `awaitingClose` would stay set forever.

## Files

### `internal/overlay/use-popover-popup.ts` (the change)

`onBeforeToggle`, closing branch. After the existing bookkeeping (`recordCloseIntent` for a
`popovertarget` source, `beginClose`, `recordBaseline`, `focusWasInside`):

- read the echo: `const echo = flags.takeLibraryClose()`. Keep it for the `toggle` of this hide
  (a per-hide record on the flags, for example `flags.noteBefore(echo)` / `flags.takeBefore()`
  returning `{ echo } | undefined`).
- library mode, not an echo: take the close intent, set the hold (`exit.holdDuringRender()` is
  a `setHeld(true)`; it must also apply when `transition` is set), `interest.noteClosed()`, and
  `reportFact(ctx, flags, intent, event, true)`.
- JS-free mode: `logShownIfChanged(ctx.logShown, element, false, intent?.reason ?? "dismiss")`
  with the intent taken here. Pass `false`, not the DOM read: the popup is still open.

`onToggle` / `handleHidden`:

- `const before = flags.takeBefore()`. `echo` is `before.echo` when a `beforetoggle` was heard,
  else `flags.takeLibraryClose()` as today (the fallback).
- Report (`reportFact`, or the JS-free log) **only when `before` is undefined**. The JS-free
  call can stay as it is: the `WeakMap` guard drops the second one.
- Everything else stays: `endClose`, `setShown`, `syncOpen`, the focus return,
  `exit.afterClose(element, echo)`, `whileShown` cleanup, `takeLostInterest`.
- The end of a fact's hide must commit, also when nothing else changed (a refused controlled
  fact with no CSS exit: `afterClose` calls `release()`, which is a `setHeld(false)` over
  `held === true`, so it does commit once the hold is set at the report; check the case where
  the parent's commit already released it, and force the `epoch` then).
- An opening `beforetoggle` drops a marker left by a hide nobody heard
  (`flags.takeLibraryClose()` in the opening branch, before `opening.current` is read for
  anything else). It replaces "consumed by the `toggle` of the next show".

`replayLostHide` (#159): report only when the `beforetoggle` did not (`takeBefore()`
undefined). The rest of the replay (end the wait, exit, focus) stays.

`closes.report` (the direct close of `nested-popups.md` 6.2) and `stepOutPopup`: unchanged in
effect. They mark the echo before `hidePopover()`, so the `beforetoggle` inside it reports
nothing; check that `closes.report()` still runs when that `beforetoggle` was heard
(`use-apply-open-state.ts` guards it with `!flags.awaitingClose()`, and `stepOutPopup` calls
`endClose()` right after the hide: keep that order).

### `internal/overlay/use-apply-open-state.ts`

- The hide branch: `else if (!ctx.deferred && shown && !flags.awaitingClose())`. One line, and
  the mutation with the largest effect (fact 3).
- The step out of a popup shown inside a hidden layer already checks `!flags.awaitingClose()`.
- `exit.releaseIfIdle` already waits for `awaitingClose`.
- The nested walk at the end runs only when `!isShown(element)`: in the mid-hide commit the
  popup still reads as shown, so nothing walks then, and the `toggle`'s commit walks. Keep it
  that way: the platform's own light dismiss of a dialog inside comes right after the popover's
  hide and must find the dialog still open (conventions 3.9.16.2, "every popup the platform
  hid: its own fact").

### `internal/overlay/overlay-show.ts`

- `PopupFlags`: the per-hide record above. `attach()` clears it for a new element.
- `logShownIfChanged`: unchanged.

### `internal/overlay/use-popover-trigger.ts` (conventions 3.9.2.2)

- User decision (2026-12-08): no press intent. A non-button Trigger pressed while open is a
  plain light dismiss: `"dismiss"`, `details.event` the `beforetoggle`.
- `toggleFromTrigger`: check `ctx.hiddenBeforeToggle()` **first**, before `intended()`, and
  return without recording anything. (`intended()` is `false` by the click now, so today's
  order would fall into the open branch and show the popup again.) The `shown` mirror stays at
  the `toggle`, which comes after the `click`, so the check still sees the window.
- Update the header comment of `toggleFromTrigger`, and the non-button development warning if
  its text names the reason.
- Combobox.Trigger and Menu's triggers use `toggleFromTrigger` too; they are `<button>`s in the
  supported shape, check their non-button `render` rows.

### `hiddenBeforeToggle` (use-overlay-root.ts, menubar.tsx, navigation-menu-item.tsx, fact-hide.ts, use-hover-card-interest.ts)

It stays: `toggleFromTrigger` needs it (above). For its other readers the fact is now adopted
at the `beforetoggle`, so `intended()` is `false` before they run and the check is redundant
for an uncontrolled Root and an adopting parent. Leave them unless the #276 rows
(`double-report.browser.test.tsx`) and the Menubar switch rows show a difference for a
controlled parent that refuses; do not widen this change to remove them.

### `use-interest-dismiss.ts`, `hover-card/*`, `menubar/menubar.tsx`, `combobox/*`, `navigation-menu/*`

No rule change. Every `dismissShown` now reports **inside the call**, in the component's own
event handler, so anything the handler does after it comes after the fact. Audit the order in
each caller against its design table and the event log rows:

- Menubar switch: close of the old menu (fact) versus `requestOpen` of the target (request).
  The fact was a task later before; it is now wherever `dismissShown` is called.
- Combobox / MultiSelect focus leaving: the open fact versus the text revert or commit
  (`inputValueChangeAction`, `valueChangeAction`) of the same `focusout`.
- HoverCard: `beforeInterestHide` blur, then the hide.
- Lost interest in Chromium: `loseinterest` fires before the hide's `beforetoggle`; the intent
  it records must be in place (it is recorded before the timer's `hidePopover()`).

### `dialog/dialog-popup.tsx`

Unchanged. Its fact stays at `close`.

### Shims

`__tests__/invoker-shim.ts` and the jsdom popover shim already dispatch a synchronous closing
`beforetoggle`. Check that every scripted hide in jsdom fires it before `toggle` and not for a
removal.

## Tests

### jsdom (`overlay-open-state-suite.tsx`, per popover-part component)

- A dismissal calls `onOpenChange` synchronously inside `hidePopover()` (assert right after
  the call, before any `await`), `details.event.type === "beforetoggle"`, `newState ===
  "closed"`.
- Once: `beforetoggle` then `toggle` → one call, one log entry.
- Fallback: dispatch a `toggle` (closed, popup hidden) with no `beforetoggle` → one call with
  the `toggle` event.
- An echo: the apply effect's hide → no call at either event.
- A marker left by an unheard hide is dropped by the next show (a dismissal right after that
  show is a fact).
- Committed `false` and `data-open` gone before the `toggle`; the children still mounted
  until it; with `transition` set too.
- Controlled, refusing parent: told at `beforetoggle`, re-opened at `toggle`, quiet.
- A mid-hide commit: in a `beforetoggle` listener added by the test after the library's,
  `flushSync(() => {})`, then let the hide finish → the `toggle` still arrives, `awaitingClose`
  ends, one fact.
- `event-log-jsfree.test.tsx`: the close entry at `beforetoggle`; hide and show in one task →
  close, then open; show and hide in one task → nothing.

### Browser rows, every engine (new file `internal/overlay/fact-order.browser.test.tsx`)

One shared log of `[component, reason]` from both `onOpenChange` handlers and from an
`EventLogProvider`. Each row must hold in Chromium, Firefox and WebKit with no engine branch,
except where noted.

| Row | Stack | Gesture | Expected order |
| --- | --- | --- | --- |
| 1 | uncontrolled Popover in a modal `lightDismiss` Dialog | left click outside both | Popover, Dialog |
| 2 | the same, Popover controlled (`open` + `onOpenChange`) | left click | Popover, Dialog |
| 3 | Menu in a `lightDismiss` Dialog | left click | Menu, Dialog |
| 4 | Combobox / MultiSelect listbox in a `lightDismiss` Dialog | left click | listbox, Dialog |
| 5 | Popover in a non-modal `lightDismiss` Dialog | left click | Popover, Dialog |
| 6 | Popover in a Dialog, native `closedby` and the JS baseline | left click | Popover, Dialog (branch on the feature check only for which path runs) |
| 7 | Popover in a non-modal Dialog | right click, middle click outside both (#292) | Popover, Dialog. Replaces the per-engine assertion and the comment at `outside-press.browser.test.tsx` 479-482 |
| 8 | Menu with an open submenu in a Popover | left click outside all | submenu, Menu, Popover |
| 9 | a Dialog and a Popover inside it, both shown before any user activation | one Escape (the grouped close watcher) | Popover, Dialog |
| 10 | JS-free Popover in a library Dialog, under a provider | left click | log: Popover close, Dialog close |
| 11 | JS-free Popover in a JS-free Dialog | left click | the same |
| 12 | Popover with a CSS exit (`@starting-style` / `allow-discrete`) | Escape | `onOpenChange` first, the content still mounted while the exit runs (Chromium, WebKit), unmounted at once in Firefox |
| 13 | Popover, `transition` set, CSS exit | Escape | the same: the content is not unmounted before the exit |
| 14 | controlled Popover whose parent refuses | Escape | told once, shown again, focus not moved (the #156 rows, unchanged outcome) |
| 15 | non-button Trigger (`render={<a />}`), popup shown | click the Trigger | one fact, `"dismiss"`, `details.event.type === "beforetoggle"`, the popup stays closed after the click, no request entry in the log |
| 16 | the same | press on the Trigger, release outside | one fact, `"dismiss"` |
| 17 | the same, touch (Chromium only, `touch`) | tap the Trigger | as row 15 |
| 18 | focus moved by the handler: `onOpenChange` focuses a field outside | Escape | focus stays on that field |
| 19 | (documents the open gap) non-modal `lightDismiss` Dialog in an uncontrolled Popover, no `keepMounted` | left click outside both | Popover first in every engine; the Dialog's fact: Chromium yes, Firefox and WebKit no. Branch on `server.browser` with a comment that names conventions 3.9.16.2.1 and the follow-up issue |

Rows 1 and 7 are the issue. Row 9 replaces the "may or may not report" case of the grouped
Escape (#270): it must be deterministic now, remove any retry or tolerance there.

### Existing rows that change

- Every assertion of `details.event` being a `toggle` `ToggleEvent`: `type` is `"beforetoggle"`
  now (`grep -n '"toggle"' src/**/*.test.tsx`; the suites listed by
  `grep -rl "ToggleEvent" packages/ui/src --include=*.test.tsx`).
- Rows that wait a task for `onOpenChange` after a dismissal still pass; rows that assert
  "not called yet" right after a hide do not.
- The #115 rows (non-button Trigger): the reason was `"activate"` and `details.event` the `click`; now `"dismiss"` and the `beforetoggle`.
- Event log order rows around a Menubar switch and a Combobox focus-out (see the audit above).

## Mutations (each must fail at least one row)

1. Report at `toggle` again (drop the `beforetoggle` report): rows 1, 3, 7, 9, 10 in Chromium.
2. Report at both events: the "once" jsdom row, row 14.
3. Drop the `awaitingClose` guard on the apply effect's hide: the mid-hide jsdom row; rows 1
   and 12 in a browser (no `toggle`: the content is never released, the next open is stuck).
4. Do not hold the children at the report: rows 12 and 13 (the exit animates an empty popup);
   with only the `transition` case dropped: row 13.
5. Do not force the commit at the `toggle`: row 14 (no re-open).
6. Treat the echo as a fact at `beforetoggle`: the jsdom echo row, any Close-part row.
7. Keep the marker after an unheard hide: the jsdom marker row, the boundary step-out rows.
8. Log the JS-free close from the DOM read at `beforetoggle` (it reads open): rows 10, 11.
9. Record an `"activate"` intent at the click again: nothing consumes it for this close; add
   a jsdom row that the next dismissal after such a press is `"dismiss"` (no stale intent).
10. Drop the click guard, or check it after `intended()`: row 15, the popup opens again.
11. Remove the `toggle` fallback: the jsdom fallback row.

## Docs to update

- `packages/docs/src/pages/PopoverPage.tsx`: line 248 (the nested-popups text that says the
  handler is called from the `toggle` after the click), line 346 (the `onOpenChange` prop
  row), the non-button Trigger note and the reason table (a non-button Trigger pressed while
  open is `"dismiss"` now).
- `MenuPage.tsx` 294-296, and the same sentence on `ComboboxPage`, `MultiSelectPage`,
  `HoverCardPage`, `NavigationMenuPage`, `ContextMenuPage`: "called from the browser's
  `beforetoggle` event, while the popup is still shown; do not call `flushSync` in it".
- `DialogPage.tsx` (and `AlertDialogPage`, `DrawerPage` where they describe nesting): a
  popover-based popup inside the dialog that the same gesture closes reports first, in every
  browser. Remove any note about Chromium.
- `EventLogPage.tsx`: the order of entries for nested popups (popovers innermost first, then
  dialogs); a JS-free popover's close is logged when the hide starts, its open when it has
  happened.
- `packages/ui/skills/funstack-ui-knowledge/SKILL.md` if it states when `onOpenChange` runs.
- Test comments: `outside-press.browser.test.tsx` 479-482 (the #295 note), the #270 note at
  `overlay-open-state-suite.tsx` 2080 if it describes the lost report, `memo/developer/issue-291.md`
  stays as history.
- A changelog entry "implemented" with the test plan and the mutations, as usual.

## Not in this change

- The Dialog's fact stays at `close`. A Dialog inside a popover part that one gesture closes
  with it is the remaining engine difference (row 19); the fix would be a report at detach for
  a dialog whose close has begun, a separate decision.
- The `shown` mirror (`aria-expanded` on a non-button Trigger, the Combobox Input) stays at
  the `toggle`.
