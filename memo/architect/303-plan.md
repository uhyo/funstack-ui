# #303: a dialog's `close` is always heard (plan for the developer)

Rules: conventions 3.9.2, 3.9.2.1, 3.9.16.2.1 (`design/overlay-open-state.md`), `dialog.md` 2.3
and 2.5. Changelog entry "2026-12-08, #303". Platform probe: `memo/architect/probes-303/`
(`page.html`, `run.cjs`, `output.txt`; Chromium 156 and Firefox 157, WebKit cannot start here).
Inputs: `memo/platform-researcher/upstream-303-304.md`, `memo/reviewer/review-295.md` R2.

## Decision

**The Dialog's fact stays at `close`. The Popup's `close` listener stays on the element from the
closing `beforetoggle` until that event has come**, also when the ref was detached in between or
the Popup unmounted. One mechanism fixes both parts of the issue:

1. The lost fact (no `keepMounted`, Firefox and WebKit): the Popover's `toggle` unmounts the
   Dialog, the `close` event then fires on the removed `<dialog>` and the listener that stayed
   reports the fact. Order `Popover, Dialog` in every engine, `details.event` the `close` event,
   `returnValue` as written by the close.
2. The stuck Dialog (`keepMounted`, Firefox): the `<Activity>` hide detaches the ref, the `close`
   event still reaches the listener, which ends the wait (`awaitingClose`) and reports. Nothing is
   replayed, so there is no late `close` to guard against.

It only touches `packages/ui/src/dialog/dialog-popup.tsx`. Nothing in `internal/overlay` changes,
so it does not meet the #304 work on `dev/304`.

## Why not the fact at the closing `beforetoggle` (the researcher's suggestion)

It would make dialogs like popover parts (#295), and the event is final (after `cancel`, not
cancelable). Rejected for what the probe shows a handler would get there:

| At the dialog's closing `beforetoggle` | Measured | Cost |
| --- | --- | --- |
| `returnValue` | still the old value; written after the event (`state-script`: `old` at the event, `new` when `close("new")` returns) | Right for Escape, light dismiss and `requestClose()` (they write nothing) and for the library's own closes (it knows the value). Wrong for a script `close(v)` / `requestClose(v)` and a `method="dialog"` submit the consumer kept from the library: the 2.7 row "`dialog.returnValue`" could not be kept |
| A modal dialog | still `:modal`: the listener's `focus()` on a field outside did nothing (`state`: `active` stays in the dialog), and the platform's focus return runs after the event | `onOpenChange={(open) => { if (!open) fieldRef.current?.focus(); }}` works today (the handler runs after the focus return) and would silently stop working for a modal dialog. No way to repair it from the library: nothing outside is focusable until the close has gone on |
| The fact's commit (the microtask after the listener) for a browser's close | Chromium: inside the close (`open=true`); Firefox: after it (`open=false`) (`state`, a backdrop click with `closedby="any"`) | A new engine difference in what an effect of that commit sees, in exchange for the one removed |
| `details.event` | a `ToggleEvent` instead of the `close` `Event` | Every dialog row and docs line that names the event, for Dialog, AlertDialog and Drawer |

For a popover part none of the first three exists (no `returnValue`, nothing inert, focus is
returned only from inside). The gain would be the same order with the same timing; the order is
already the same in every engine with the chosen fix (`Popover, Dialog`: the Popover's fact is
synchronous in the gesture, the Dialog's a task later).

## Why not a report at detach

Telling the fact from the ref's cleanup when a close has begun: it runs inside a React commit,
before the event, so `details.event` is `undefined` in Firefox and WebKit and the `close` event
in Chromium, and a `close` that does arrive later needs a guard. The event itself is better: it
fires on a hidden and on a removed `<dialog>` in Chromium and Firefox (probe rows `removed-*`,
`sync-removed`, `sync-hidden`).

## What the probe showed (the facts the code depends on)

1. `close` fires on a `<dialog>` whose container was hidden (`display: none`) or that was
   removed from the document after its closing `beforetoggle`: Chromium and Firefox, with JS
   `requestClose()` and with `closedby="any"`, removed by the popover's `toggle` or in the task of
   the close. WebKit: expected (`queueTaskToDispatchEvent` on the element), **not measured**; the
   CI rows below decide.
2. Firefox: `beforetoggle@p`, `beforetoggle@d`, `toggle@p`, `toggle@d`, `close@d`. Chromium:
   `close@d` before `toggle@p`. As the researcher measured.
3. Side finding, not this issue: after `close("ok")`, a new `showModal()` and a light dismiss,
   `returnValue` is still `"ok"` (both engines; a close without a value writes nothing). So
   `details.returnValue` of a dismissal is not always `""` as `dialog.md` 2.7 and 8.2 say. By
   reading (`reportFact(..., element.returnValue)`, no reset anywhere in `src`); no library row
   run. Reported to the lead as a candidate issue.

## The change (`dialog/dialog-popup.tsx`)

- One `close` listener function for the life of the Popup instance (for example
  `useState(() => (event: Event) => handlers.current.onClose(event.currentTarget, event))`), so
  that adding it again to the same element is a no-op (`addEventListener` drops a duplicate).
  It is no longer in the `listeners` array of `libraryRef`.
- A ref `kept: HTMLDialogElement | null`: the element whose `close` listener outlived its ref.
- Ref cleanup: remove the other listeners as today. The `close` listener: removed unless
  `flags.awaitingClose()`; then leave it and set `kept.current = element`. This covers a
  dismissal and the library's own `close()` (the echo): today an echo whose listener was
  detached leaves the `libraryClose` marker and the wait set, the same stuck Dialog.
- Ref attach: if `kept.current` is another element, remove the listener from it (a remount: the
  #159 replay of `flags.attach` takes over, unchanged); set `kept.current = null`; add the
  listener.
- `onClose(element, event)`: reads the element from the listener (`currentTarget`), not from
  `popupRef`.
  1. `event.target !== element` → return.
  2. `steppedOutCloses.has(event)` → return (before anything is removed: a step out's event can
     come while a later close waits).
  3. `attached = popupRef.current === element`. If not attached: remove the listener from the
     element and clear `kept`.
  4. `handleClose(element, event, attached)`.
- `handleClose(element, event, attached)` (`attached` is `true` for the #159 replay):
  - `flags.endClose()` as today.
  - The focus work (6.2 rule 1) only when `attached`; `focusWasInside.current = false` either
    way. Detached, what hid or removed the Popup decides where focus goes (as for a step out).
  - Everything else unchanged and in the same order: the intent, the echo, the JS-free log,
    `exit.afterClose`, `decideAgain` for an echo, `takeCloseReturnValue`, `reportFact`. On an
    unmounted Popup the state writes do nothing; `ctx` and the handlers are the last render's.
- No `mounted` check on this path: a close that began while the Popup was mounted is reported
  (conventions 3.9.2.1). The `mounted` check of the #159 replay stays.
- Comments to update: the header of `steppedOutCloses` and the `stepOut` comment ("the `close`
  event may come when no listener hears it") stay true for a step out (it ends its own wait, so
  nothing is kept); the `jsFreeHide` comment ("the ref's cleanup already removed the `close`
  listener") is true there too, since `jsFreeHide` runs on a shown dialog with no wait. Say so
  where the text reads as general.

Check while implementing:

- `clearLater` (`use-overlay-root.ts`) keeps an intent when `popupRef.current` is `null`, so a
  recorded intent (a right-click outside, a Drawer swipe) is still there for the kept listener.
- The apply effect needs nothing: `awaitingClose` already blocks the show of the re-attached
  element until the event, and `layer-gate.ts` `stepOut` returns for a dialog that is not shown,
  so the boundary's step out does not tag the dismissal's `close` (`tagStepOutClose` is not
  reached). Pin it with jsdom row 4.
- JS-free mode goes through the same listener: the close entry of a JS-free Dialog in a library
  Popover is no longer lost in Firefox and WebKit (`logShownIfChanged` drops a second one).

## Tests

### jsdom (`dialog.test.tsx` or a new `dialog-close-kept.test.tsx`; the shim dispatches `close` on a detached element)

1. `keepMounted` Dialog in a consumer `<Activity>`: `requestClose()`, hide the `<Activity>`
   before the `close` task, let it run: one `onOpenChange(false, "dismiss")` with
   `details.event.type === "close"`; reveal: the Trigger has no `data-open`, a Trigger click opens
   the dialog again.
2. The same, the Dialog unmounted (a conditional) before the `close` task: one call, with the
   close's `returnValue` (`close("x")` by script).
3. The same as 1, revealed before the `close` task (hide and reveal in one task): one call, not
   two (the listener is not added twice).
4. A controlled close (`open={false}`: the echo), the `<Activity>` hidden before the `close`
   task, revealed, `open={true}`: the dialog is shown; then Escape is a fact (the marker did not
   outlive the echo).
5. A step out, then shown again, then a dismissal, then the `<Activity>` hidden, all before the
   first `close` task: nothing for the step out's event, one fact for the dismissal.
6. A remount mid-close (#159, a change of `transition`): still one report (the replay), and the
   old element's `close` adds none.
7. Detached at `close`: focus is not moved by the Dialog (focus on a field outside stays).
8. JS-free Dialog under an `EventLogProvider`, hidden by an `<Activity>` between the events: one
   close entry.
9. AlertDialog and Drawer: row 1 through their own suites if the shared suite takes it, else
   one row each (they run `useDialogPopup`).

### Browser rows, every engine (`internal/overlay/fact-order.browser.test.tsx`)

The gesture is a left click outside both where the order of `toggle@p` and `close@d` matters.
Not Escape: Playwright's Firefox sends keys from page script, so microtasks inside the key
dispatch run late and the row would not have real Firefox timing
(`memo/platform-researcher/upstream-303-304.md`). No engine branch in any row.

| Row | Stack | Gesture | Expected |
| --- | --- | --- | --- |
| 1 | the existing #303 row: uncontrolled Popover, non-modal `lightDismiss` Dialog inside, no `keepMounted` | click outside both | `[Popover, dismiss], [Dialog, dismiss]`; the Dialog's `details.event.type` is `"close"`. Remove the `browserName` branch and its comment |
| 2 | the same, the Dialog controlled by state above the Popover (`open` + `onOpenChange={setOpen}`) | click outside both, then open the Popover again | the Dialog is not shown again (the parent heard `false`) |
| 3 | the same as 1 with `experimental_closedBy` | click outside both | as row 1 (where the engine has `closedBy`; the JS path elsewhere, no branch in the assertion) |
| 4 | Popover `keepMounted`, non-modal `lightDismiss` Dialog inside (review R2) | click outside both; open the Popover; click the Dialog's Trigger | both facts in order; after the first click the Dialog's Trigger has no `data-open`; the Dialog does not come back with the Popover; the Trigger click shows it |
| 5 | row 4 with the Dialog `keepMounted` too | the same | the same |
| 6 | Menu (or Combobox) with a `lightDismiss` non-modal Dialog rendered in its popup, if the suite has such a stack; otherwise skip | click outside | popover part, then Dialog |
| 7 | JS-free Dialog in a library Popover, under an `EventLogProvider` | click outside both | log: Popover close, Dialog close |
| 8 | Drawer (non-modal) in a `keepMounted` Popover | click outside both, open again | as row 4 |
| 9 | right click outside both (#292), stack of row 4 | right click | both facts; the Dialog's `details.event.type` is `"contextmenu"` (the intent outlived the detach) |
| 10 | touch, Chromium only (`touch`), stack of row 1 | tap outside both | both facts. If the tap's `click` comes after `toggle@p` (the Dialog is removed while still open, before its JS light dismiss), there is no Dialog fact: then assert what is measured and report it; it is a removal, not this fix |

Existing rows that must still pass unchanged: the #295 rows (Popover in a Dialog), the M1 rows
(Popover in a `keepMounted` Dialog), `close-watcher-group.browser.test.tsx`, the #258 step out
rows (`container-step-out`, `boundary-step-out`), the #159 rows, `dialog-escape.test.tsx`.

## Mutations (each must fail at least one row)

1. Remove the `close` listener at detach always (today's code): browser rows 1, 2, 4 in Firefox
   and WebKit; jsdom rows 1, 2, 4.
2. Keep the listener only for a fact, not for an echo: jsdom row 4.
3. Add a second listener at re-attach (a new function per attach): jsdom row 3.
4. Check `steppedOutCloses` after removing the kept listener: jsdom row 5.
5. Keep the old element's listener at a remount: jsdom row 6 (two reports).
6. Skip the report when the Popup is unmounted (`mounted` check): browser rows 1, 2; jsdom row 2.
7. Run the focus work when detached: jsdom row 7.
8. Read the element from `popupRef` in `onClose`: every detached row.

## Docs to update (developer)

- `packages/docs/src/pages/DialogPage.tsx` (and `PopoverPage`'s nested-popups text if it names
  the case): a dialog inside a popover part that one press closes with it reports after the
  popover part, in every browser. `onOpenChange` can be called after the Dialog unmounted, when
  the same gesture closed what it was rendered in. Remove any "Chromium only" note
  (`grep -rn "303" packages`).
- `EventLogPage.tsx` if it lists the nested order.
- The test comment at `fact-order.browser.test.tsx` 320-323.
- A changelog entry "implemented" with the rows and the mutations.

## Not in this change

- The #159 replay for a replaced element stays a timer replay with `details.event` `undefined`.
  The old element's `close` does fire (probe), so the replay could later become the event
  itself; that touches `PopupFlags.attach`, shared with the popover parts and with `dev/304`.
- The stale `returnValue` of a dismissal after a close with a value (probe fact 3).
- A dialog removed while still open (its JS light dismiss never ran) reports nothing: a removal.
