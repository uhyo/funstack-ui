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

## Open points / to check

- R2 view transition types with a spy (browser).
- HoverCard is not in the shared suite (no part closes); R3 there: an open requested on a
  controlled HoverCard without `openChangeAction` is now dropped with the warning.
