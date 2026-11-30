# #251, #253, #256: implementation notes (dev/251)

Design: master 5c26c3f7 (CHANGELOG entry "#251, #253, #256", decided). Branch `dev/251`.

## What changed in the library

- R3/R4, `internal/overlay/use-overlay-root.ts`: `factOnly` (controlled `open`, no
  `openChangeAction`, read from the last committed render). `requestClose` there records the
  intent and calls the Root's `hide` driver (new option: `usePopoverRoot` passes `hidePopup`,
  which picks `hidePopover()` by `:popover-open`; Dialog passes `close(returnValue)`); no
  dispatch. `requestOpen` there warns once (console.error, dev only) and returns. A popup found
  open at hydration is then hidden by the apply effect (case 1, as a refused pre-hydration open).
  `latestIntent()` is a ref written by `send` and `notifyClosed`, never cleared.
- R4, `use-apply-open-state.ts`: gate `(!pending && latestInFlight() === null) ||
  latestIntent() === deferred`.
- R1, Combobox (`wrapsValue`), `useStepCommit` (`wraps`), `Menu.CheckboxItem`,
  `Menu.RadioGroup`: the hook gets `undefined` when uncontrolled with no consumer action. The
  Menu close runs right after the dispatch in that case. `useStepCommit.commitStateless` with no
  wrapper dispatches nothing (no consumer commit action: nothing to run or reject, and a stateless
  dispatch would otherwise be an awaited transition, held by any pending action; the step action
  still runs). Slider hand-over: `setStepHeld(false)` and the urgent `setInternal` are one batch,
  and `held` stays true in that render through `committed !== deferred`, so `shown` is `live`
  (= next) and then `optimisticShown` (= next): no frame of the old value. Checked in jsdom
  (rows below) and by the browser Slider suite.
- R2, Combobox: `acceptSingle` and `commitText(event, true)` call `requestClose` after the value
  dispatch; `DispatchMeta` keeps only `id` (rollback); the close/generation/typed-meanwhile checks
  are gone.
- R5, `use-combobox-text.ts`: `labelText` state; `writeText(..., label)` sets it or clears it,
  `markLabel` for the no-write cases (allowCustomValue commit, form reset, a controlled parent's
  value+text change detected during render in the Root). `search` / `query` / `stale` per 6.2.

## Tests

- Rewritten (13 Combobox rows that asserted the hold): accept Enter (both), urgent text "is not a
  transition" (both), deferred query walkthrough 6, details.reject, overlap (3 x 2), function
  props.
- `use-popover-hooks.test.tsx`: the onDispatch row opened a controlled, action-less Root through
  `onDispatch`; now passes `openChangeAction={setOpen}` (an open there is dropped by R3).
- New jsdom rows: see commit messages. Checked against master sources: every new row fails there
  except the contrast/unchanged rows (sync action and controlled contrasts, details.reject
  close-part rows, Trigger-less no-warning rows, retyping-same-label, multiple, openChangeAction).

## Findings

- R2 view transition types (spy, `latest-intent.browser.test.tsx`, Chromium and Firefox): a pick
  with a 1.5 s action and `transition="fade"`: call 1 at 40 to 70 ms with
  `["fsui-combobox","fsui-combobox-select","fsui-combobox-close","fsui-i-…"]`; call 2 at about
  1535 ms with the same four types. The second comes from the close's companion transition,
  entangled with the value's action: its update lands in the value's commit with its types, and
  the Popup boundary (named by the instance type) takes part. Popup hidden: no popup animation,
  but a document view transition (root cross-fade). Master: one call at the end. Reported, not
  fixed (needs design). The row pins call 1 only.
- Firefox userEvent typing is slow: a 1.5 s save started before `openListbox` could settle before
  the pick. The R1 row starts the save after the typing, with a programmatic click (no light
  dismiss).
- HoverCard is not in the shared suite (no part closes); R3 there: an open requested on a
  controlled HoverCard without `openChangeAction` is now dropped with the warning.

## Release-note behaviour changes

- Combobox: a pick (click, Enter, Enter on free text with `allowCustomValue`) closes the listbox
  in its own event; it no longer waits for `valueChangeAction`. The save shows as `data-pending`
  on the Input (and on the picked option if the listbox is reopened). A rejection or a refusing
  controlled `value` rolls the text and selection back with the listbox closed. To keep the
  listbox open until the save settles, control `open`.
- Combobox: `query` (List children, `state.query`) is `""` while the input shows the selection's
  unedited label; `stale` compares against that search. `state.inputValue` is the raw text.
- Uncontrolled with no action prop: a Combobox pick, a Slider / NumberField commit and a
  `Menu.CheckboxItem` / `Menu.RadioGroup` change are written urgently; no `data-pending` while
  another action is pending; a `closeOnActivate` close of such an item is requested in the
  activation. NumberField: an invalid typed draft with no `valueCommitAction` dispatches nothing
  (no pending state).
- Controlled overlay (`open` + `onOpenChange`, no `openChangeAction`): Close parts, closing menu
  items, a Trigger click while open, a Combobox pick and `Dialog.Form` submissions now close the
  popup at once and call `onOpenChange(false, { reason: "activate", ... })` (before: nothing
  happened). Opens requested there (Trigger, keys, hover, foreign invokers) are dropped with a
  development warning (before: an optimistic `data-open` / `data-pending` flash, then nothing).
- Controlled overlay with `openChangeAction`: an urgent `open={false}` / `open={true}` from the
  parent is applied to the DOM at once even while a request of the same Root is held by a pending
  action (before: it waited for the held request's transition).
- Combobox with an `openChangeAction`: a pick now calls `openChangeAction(false, { reason:
  "activate", event })` at the pick, with the pick's event (before: after the value's action
  settled, and not at all after a rejection). Even a synchronous `openChangeAction` makes that
  close a transition, so the listbox stays open until a pending save settles.
- Combobox with `transition` on the Popup: a pick with an async `valueChangeAction` starts two
  document view transitions, the second when the save settles (pending the architect's ruling
  on deviation 1).
- R4 can now show or hide a controlled overlay while a request of its own is still held
  (pending the architect's ruling on review S1: a second urgent value that reverses the first
  waits for the held request).
- Combobox: an `onInputValueChange` that transforms the text (trim, case) ends the label rule
  after a pick, so `query` is the text again.
