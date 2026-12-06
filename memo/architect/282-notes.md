# #282 notes: observe-only request handler

Accepted by the user on 2026-12-06 and written into the rules (`design/CHANGELOG.md`, #282 entry);
the proposal file (commit 31e40f79) is deleted. Plan: `memo/architect/282-plan.md`.

## What I read

- `docs/vision.md` principle 3: `fooAction` = request, `onFoo` = fact, one handler rule.
- conventions 2.1 (naming, handler list, type guard allow-list), 2.3 (urgent vs awaited path:
  only the consumer's action prop decides), `overlay-open-state.md` 3.9.1, 3.9.2, 3.9.5, 3.9.11
  to 3.9.14.
- #262 callout: `packages/docs/src/pages/ActionPropsPage.tsx` ("Logging without waiting"),
  `packages/docs/src/pages/shared-props.ts`, skill rule 3.
- Code: `use-overlay-root.ts` `send` (the one place a request is dispatched), `requestOpen` /
  `requestClose` (the no-op guard `intended()`, the `factOnly` branch of 3.9.14),
  `use-controllable-action.ts` `dispatch` (the urgent path returns before any transition).

## Reasoning kept out of the proposal

- "A request was made" passes as a fact under 2.1's wording (already happened, cannot be held),
  but it fails the letter of the 2.1 test ("can the library put the UI back?") because the test
  is about a state change. The amendment has to say the handler reports the request, not a
  change. That is why vision.md needs half a sentence.
- Call point: before `onDispatch` / `dispatch` in `send`, and before `hide` in the `factOnly`
  close. Both are synchronous in the event except: the hydration open (mount effect), a Close
  part's continuation after its own `action`, HoverCard / interest timers. Same caveat as F6
  for `onOpenChange` (may run inside a commit or an effect): the docs should say "where the
  request is made", not "in the event".
- Not verified by a probe: nothing new to measure. The urgent path of an uncontrolled Root with
  no action is the existing measured behaviour (F5's 273 ms, #206); a handler called before it
  adds no transition. An implementation test should assert it anyway (a pending save elsewhere,
  the handler present, the open is not held).
- 3.9.14 close double report: kept, because "a part asked" then has one meaning on every Root.
  Dedupe key for a logger: `details.event` is the same object in both calls.
- Dropped open not reported: reporting it creates a third way to drive `open`
  (`onOpenChangeRequest={setOpen}`), which would need its own design (the dev warning text, the
  docs' "urgent open" recipes). Left as open question 3.
- Generalising: `use-controllable-action.ts` `dispatch` is the single point for the other
  owners, but parts that wrap the consumer's action (Combobox value, Slider commit, Menu
  checkable items, conventions 2.3 "Action prop means the consumer's") need the handler passed
  separately from the wrapped action. `stateless` dispatches (3.3.1 rule 10) with no action
  return early today; the handler must be called before that return.
- Set-valued states: the handler gets the same `added` / `removed` details. Form controls: the
  same `valid`.
- OTPField has `onValueChange` (fact) and no `valueChangeAction`, so no `onValueChangeRequest`
  there; no name clash.

## If approved

- conventions 2.1: naming table row, handler list row, type guard allow-list (10.1).
- 3.9.1 third row, 3.9 call table, 3.9.11, 3.9.13; component docs' channel tables get a column
  or a sentence.
- Docs: Action props page, shared props, skill rule 3, each owner's props table.
- CHANGELOG entry; delete the proposal file.
