# @funstack/ui conventions: the shared internal hooks

Part of the API conventions: sections 3.4 and 3.8 of `design/conventions.md`, which keeps their
headings as stubs, and the index of `packages/ui/src/internal/` that section 9.1 points to.
Same status and rank as that document (accepted and binding; `docs/vision.md` wins over it, it
wins over a component design), and the same rule for history (`design/CHANGELOG.md`).

This is the implementer's half of the state model: what the shared hooks guarantee, which
parts call them, and the numbered rules the source cites ("conventions 3.8 rule 6"). Each
hook's doc comment is its contract; where this document and the code disagree, one of them has
a bug.

The sections keep their numbers, so "conventions 3.8" is section 3.8 here. A section number in
the text that is not a heading of this document (2.3, 2.4, 2.5.1, 3.3, 3.5, 3.6, 3.9.5, 7.4) is
a section of `design/conventions.md`.

## 3.4 The shared hook

All of section 3 lives in one internal hook, `useControllableAction`
(`internal/action/use-controllable-action.ts`), so that every component behaves identically. The code
and its comments are the reference for the algorithm; what the hook guarantees:

```ts
const { committed, deferred, optimistic, pending, dispatch, latestInFlight, adopt, adoptFact, epoch, writes } =
  useControllableAction({ controlled, defaultValue, initialValue, action, consumer, transitionTypes, reducer, warn, log });
```

- `committed` is `controlled` when it is not `undefined`, else the internal state (never `??`:
  a controlled `null` is a value); `deferred` is `useDeferredValue(committed)` and is what
  every content region reads (3.2); `optimistic` is computed in render
  from the patches of the dispatches in flight, which a `useOptimistic` list collects, so that
  they are re-based onto a changed `committed` and applied in dispatch order together with the
  changes already written (conventions 3.3); `pending` is the hook's own `useTransition`, or `!Object.is(committed, deferred)`.
  A part that reads `committed` needs a reason a reviewer can check: it shows nothing that may
  suspend (a no-op check, an id lookup for transition types).
- `dispatch(next, details)` is the execution contract of 2.3. It decides the path per call, in
  the event, from the props of the last committed render and from the pending count
  (conventions 2.3.1):
  1. **Controlled, or an action prop, and nothing pending:
     the transition path.** The own transition is entered first, with the transition types
     and the optimistic update, and the action is called and awaited inside it.
  2. **The same, and something pending: the event path.** The hook opens React's action scope
     (a standalone `startTransition` whose async callback awaits a gate; it schedules no update,
     so nothing renders for it), then calls the action in the event, outside any transition.
     The scope is what lets the action set its own `useOptimistic` state there (without it
     React logs "An optimistic state update occurred outside a transition or action"). A throw
     closes the scope and is a rejection. **No promise returned**: the scope is closed, and
     an uncontrolled value is written as on the urgent path and nothing is pending. A controlled owner keeps the request as a patch in a standalone `startTransition` until it is answered (conventions 2.3, "A request that is not answered yet"; `showControlled` decides in render, and an insertion effect records the answer in the patch, so that an answered request never comes back). **A promise returned**: the scope is
     closed when it settles, and the own transition is entered with the types and the
     optimistic update and awaits that promise; the commit and the rollback are those of the
     transition path.
  3. **Uncontrolled, no action prop**: the urgent path. No transition, no optimistic update.
  A component that wraps the consumer's action passes `undefined` when the owner is
  uncontrolled and the consumer passed none (conventions 2.3, "Action prop means the
  consumer's"): Combobox's value, the commit of Slider and NumberField (`useStepCommit`),
  Menu's `CheckboxItem` and `RadioGroup` (whose wrapper tells the menu of the promise, menu.md 2.3
  rule 3). What a wrapper did after the action the part then does directly in the event, after the
  dispatch. **A wrapper
  must stay synchronous when the consumer's action is**: an `async` wrapper would return a
  promise for every call and put a synchronous action on the awaited branch of the event
  path. A wrapper returns a promise only when the inner call did: `chainAction` (`call-action.ts`)
  does this. A wrapper names the consumer's own prop in the `consumer` option, for the development
  messages and for the table of conventions 2.3 (a controlled owner whose consumer passed no
  action stays on the transition path).
  The urgent path is: record the write as the urgent intent; for single-valued state
  (or `{ whole: true }`) `setInternal(next)`; with a `reducer`, the change applied to the
  value in a functional update (conventions 3.3); then the companion transition below. (A call
  can be pending here only when the action prop was removed meanwhile: the write then
  supersedes it as `adoptFact` does.) The write is a plain `setState`: the caller must not be inside a transition scope
  (3.3). An app's action may make a dispatch of another component inside such a scope; it then
  takes the transition path (`takesEventPath`), and a write of the urgent path that must be an
  ordinary update waits until the callback has returned (`afterScope`).
- `writes` counts the dispatches written at once. It is in the contexts of CheckboxGroup and RadioGroup, whose members must render after every dispatch to put `checked` back (a form reset).
- **Patches**: `usePatches` (`use-patches.ts`) is `useOptimistic` for the list of patches of
  `useControllableAction` and TagGroup, without one flaw. A render of React can be under way when
  an action settles: an earlier transition whose data has just loaded is rendered together with the
  action's own. That render drops the optimistic update and does not have what the action wrote
  at its end, so the old value comes back on screen, until whatever that transition loads next has
  arrived, and the next change is made on it. `hold` therefore keeps the patch in a state of
  the same transition as well, and `release`, in the task of the write, takes it out: a render without
  the write shows the patch. The pending state of
  `useTransition` ends early in the same render, and late while another action is pending, so none of the hooks reads it.
  `useActionTrigger` and `Form.Root` use `useOwnTransition` (`use-own-transition.ts`), which holds a patch per run. What the run resolves to, an `EndRun`, is called in the task that ends the pending; `false` keeps it until React commits the transition (a form whose result is the parent's, or that is reset after a success, field-form.md 3.2). `start` returns a function that ends the pending of such a run later: the Form calls it when a newer submission has made the wait pointless. That end and the end of the newer run are ordinary updates then, also when `takesEventPath()` is false: the earlier run may wait for data of its own transition, with no action pending (field-form.md 3.2).
- **`pending`** (conventions 2.3 item 5) is computed from the patches: one whose call has not settled (`settled`, set where the change
  leaves `inFlight`), one that shows and is not written, or an unanswered request; or `deferred` lags. When a call settles
  and `takesEventPath()` is true, the end is an ordinary update: a controlled change becomes a `request`, as one
  whose action returned no promise, and a run is marked `over`. Otherwise it comes with the transition, as the value does. A step of
  Slider or NumberField is shown while its call is pending, so for them this is the value.
- **Turns** (conventions 2.5): one module of `internal/action/` keeps, per owner, whether a
  call is unsettled and which dispatches wait (`"newest"`: a new one replaces the waiting one,
  which resolves as replaced; `"all"`: first in, first out). `useControllableAction` uses it
  for every action (`"newest"` without a reducer, `"all"` with one), `useActionTrigger` with
  the option `turns` (`"newest"` for the steps of `useStepCommit`, `"all"` for TagGroup; absent
  for a pure trigger, whose `whilePending` decides). The owner calls `useTurns` and passes it, so
  that a Button does not contain the module; `work` calls the action of the act. A dispatch that waits enters the owner's
  transition at once with its types and its optimistic update, and awaits its turn there. The
  turn comes in the reaction to the settle of the call before, after that call's write or report,
  and needs no commit. Given its turn, the dispatch takes the path of a dispatch made now (below;
  the count without its own entry), with the action it was made with, and for a reducer owner
  with `next` rebuilt: controlled, from the value and the changes shown at the act, without those
  that failed since; uncontrolled, from the value, which has the changes that resolved.
  `adoptFact` resolves every waiting dispatch as replaced.
- **The write after the `await`** (uncontrolled; conventions 2.3, "The write after the action"): `takesEventPath()` is asked again at
  the write, when the call's own count is gone. True: a plain `setState`. False, or another
  change of the owner is in `inFlight` (it waits): `startTransition`. A failure looks for a write that such a change held back
  (`lastWritten` is newer than the committed `through` and than the last fact) and makes it
  again. No transition types are added: React keeps those of the dispatch while its transition is held.
  The module is `useTurns` (`use-turns.ts`): `during` around a call, which passes the turn at once
  when no promise came back, `pass` when that has settled, `wait` for an act,
  `drop` for a fact, and `lost` for an owner whose render throws from now on
  (`useActionErrorReport`'s function returns whether it does): its waiting dispatches end their
  transitions and are called outside one.
  The option `validity` gives `details.valid` for a rebuilt `next` (conventions 2.2): it is called at the
  act that waits, and the check it returns at the turn.
  Two things are for overlays (overlay-open-state.md 3.9.1). The option `skipRepeat`: a dispatch
  that waited is not called when the call before it has left things as it asks (brought its value about, or
  failed and changed nothing), unless a fact or the parent has changed that since. The field `waited`: the shown value is that of a
  dispatch that had to wait, with the committed value it was made from; until a commit has the
  value, `useOverlayRoot` shows what the user asked for and not the answer to the call before.
  In development a dispatch that has waited 10 seconds warns once per
  owner.
- **The pending count** (conventions 2.3.1) is kept where every action prop is called
  (`callAction`): when the consumer's function returned a thenable, the count is incremented
  and a reaction that decrements it is registered on the promise that is handed to the hook,
  before the hook can react to it. `Form.Root` counts its submissions the same way, or until the
  submission's commit when its action returned no promise. The count lives on `globalThis` under a
  registered symbol, so every copy of the library on the page shares it. An action called as
  a fact (3.9.1) does not go through the counting branch.
- **Which patches still show.** The internal state is `{ value, through }`: every change up to the
  id `through` is in the value or superseded, and its patch is ignored although React still holds
  it. A failed change (not a kept text, conventions 2.5 rule 7), and one that was replaced or dropped, is marked `out` on the patch
  itself. A failed one is taken off by an update of an external store (`useUndoRender`), which React renders in a microtask, with
  every urgent update made by then. A `setState` after an `await` is rendered in a later task, and a press before it
  would read the refused value from the last render: a set's `next` with the refused item, the wrong opposite for a Toggle. The fact count (`epoch`) is apart from both: only a fact makes `deferred` jump to
  `committed` (below), and an urgent write that did would skip its own deferred render.
- `latestInFlight()` also reports an urgent-path write until a commit contains it (a counter
  set with the write and read back through `useLatest`): a second dispatch in the same task,
  before React rendered the first (StrictMode's re-run of a mount reconciliation), must see
  it as the intent, as it sees an awaited dispatch in flight.
- **The companion transition** (5.1) puts the dispatch's types on the deferred commit of the
  urgent path: `startTransition(() => { for (const type of types) addTransitionType(type);
  setTypeTick((tick) => tick + 1); })`, in the same event, after the write, whenever there are
  types. It starts no view transition of its own, so no gate on whether a part has a
  `transition` is needed (CHANGELOG #206 spike S2). An empty transition (types and no state
  update) is not enough: the type was attached only while an action was pending. While an
  action is pending React queues these types again at the end of every later transition
  (conventions 5.1, "The string is live for one commit"); the order of the companion and an
  awaited dispatch in one event changes that for that event only (measured), so no part
  relies on an order, and `useTransitionBoundary`'s `value` gate is what keeps a string
  `transition` to one view transition.
- Errors follow 2.4: every rejection is caught by the hook and reported, after `onReject` ran
  for it. The report goes to the nearest `ActionErrorProvider` (conventions 2.4.3), read from
  context at render and kept in a ref, or to `reportDropped`
  (`internal/action/report-dropped.ts`) without one. Nothing is rethrown inside the
  transition. The one error state the hook holds is a throw from the app's `onError`: it is
  set with a plain `setState` and rethrown from the hook's render, while the owner is
  connected (`useConnected`); otherwise it goes to `reportDropped`. `useActionTrigger` and
  `Form.Root` report through the same function.
- **The event log** (conventions 16).
  `dispatch` is the one place a request of a non-overlay state is logged: right after it has
  read its props, so that an `onEvent` that renders cannot change what this dispatch sees, and
  before the path is chosen, it emits the `"request"` entry, so every path is covered by one call, and no
  component emits by itself. The hook reads the log's context once per owner. The owner names
  the entry with a required `log` option (a new owner must decide): the `component` and `state` strings, the state's class
  (16.7), and for a state the hook holds in another shape than the action receives (a
  `ValueSet`, Accordion's open set, Slider's tuple) a function to the public value, called
  only when a provider listens. `reason`, `added` and `removed` are read from the dispatch's
  `details`. An owner that logs by itself passes `log: undefined` and the hook emits nothing for it:
  `useOverlayRoot`, whose `send` and `notifyClosed` are the overlays' two emit points (a
  request there is not always a `dispatch`, and facts never are). `useStepCommit` passes
  `log` to its commit state only, so steps have no entry; `useMultipleSelection` and
  `useCheckableInput` pass their caller's through. `adopt` and `adoptFact` log nothing.
- `transitionTypes(next, prev, details)` receives `details` so a component can take the
  dispatch's origin into account; `prev` is the committed value at dispatch time, not the
  optimistic one. `details.event.currentTarget` is **not** the dispatching element (for a
  native event it is React's root container by the time the action runs): Tabs derives
  `fsui-tabs-next` / `fsui-tabs-prev` by looking the committed and target tabs up **by id**
  under the root and comparing their DOM order.
- `latestInFlight()` is the base of the residual paths (3.8 rule 1, `intendedValue`);
  `adopt(next)` takes a browser default without a dispatch (uncontrolled Select, 3.8).
- **Every dispatch writes.** An invalid typed draft is not dispatched at all (conventions
  3.3.1): TextField, NumberField and DateField (and DatePicker, through its hook) keep it and mark it unsaved themselves, in the event.
  `onReject` (any dispatch) runs when the action rejects, before the error is reported.
- `dispatch(next, details, { keepDraft: "when-asked" })`: `details.keepDraft` exists, but a throw or a rejection is
  rolled back as without the opt-in (the pick of a DatePicker, whose day is no typed text).
- `dispatch(next, details, { keepDraft: true, onReject })` (conventions 2.4.2, #300):
  the action's `details` gets `keepDraft`, a third virtual property next to `event` and
  `reject`, served only with the opt-in, so every other action's `details.keepDraft` is
  `undefined`. `callAction` reads it at the settle with `reject()`: called, the action throws a
  refusal (`isKeptDraft`; `isHandledRejection` is true for it too, so the hook reports nothing),
  and the message of the last call is in the dispatch's own record. **With the opt-in a real
  throw or rejection becomes a kept-draft refusal that carries the error** (conventions 2.4.2:
  a failed commit keeps the text); the hook reads the error back and reports it. `onReject` is told `{ keptDraft, message, latest,
  mounted }`: `latest` is whether no later dispatch or fact superseded this one (only the
  latest one's `keepDraft()` acts, 2.4.2 item 5), `mounted` whether the owner is still
  mounted at the settle, hidden or not (`useMounted`): a `keepDraft()` that settles after the
  control unmounted has no effect (items 2 and 12), so its message never reaches a Field the
  control has left; one that settles while an `<Activity>` hides it is kept (item 5). `useStepCommit` checks the same in its kept branches. A caller that restores a draft in `onReject` does so in a `startTransition`: the
  update is entangled with the action's transition and commits with its end, so the restored
  draft, `data-unsaved` and the optimistic revert are one commit. A wrapper that calls the
  consumer's action through `callAction` again passes its own record (`useStepCommit`'s
  `onKeptDraft`): the inner call's `attachReject` replaces the outer one's `keepDraft`.

**The `reducer` option.** A component passes **no `reducer`** for single-valued state (the
optimistic value is the dispatched `next`, the uncontrolled commit is the latest dispatch's
`next`): Toggle, Tabs, Select, RadioGroup, overlay `open`, Collapsible `open`, and the
`exclusive` modes of ToggleGroup and Accordion. It passes one for set-valued state: CheckboxGroup, and ToggleGroup
and Accordion without `exclusive`. Passing one changes two things at once: the optimistic value
is re-based change by change, and the uncontrolled commit applies the change instead of
writing `next` (3.3). A reducer:

- reads the change from `details` (a patch's `added` / `removed`, or `item` and `open`), not
  from `next`. It has no exception to make: an absolute dispatch is made with
  `{ whole: true }` and never reaches the reducer (3.3);
- is pure and does not depend on the optimistic value at dispatch time: it runs again, later,
  against a different base;
- is `undefined` for a mode that is single-valued, never a "replace" reducer: with a reducer
  every change would wait its turn instead of the newest (conventions 2.5).

**`tell(next, call, accepted)`** calls the action prop for a fact that `adoptFact` has just adopted, when the
fact has no handler of its own (3.9.1): in the event, or at the action's turn, replaced by a newer
request or fact. A promise that `call` returns takes the turn; nothing is pending for it. `call(true)`
means that the call before it has brought about `next` already, so the action is not called.

**`adoptFact(next)`** (3.9.5) is the one way a state owner takes a change it could not hold.
It is called from the platform event's listener (an overlay's `toggle` / `close`), never inside
a transition, and never calls the action. It:

- drops the dispatches that wait for a turn (conventions 2.5 rule 9);
- advances the latest-dispatch counter, so no dispatch in flight commits uncontrolled state any
  more and a later rejection of one is reported (2.4);
- makes `next` the in-flight intent, so `intended()` and the next Trigger click see it;
- drops the optimistic patches of those dispatches, in the fact's own commit (`through`
  is the id of the fact);
- writes the committed value urgently in uncontrolled mode, and makes `deferred` equal
  `committed` in that same commit (3.2): the hook returns `committed` as `deferred` while
  `useDeferredValue(epoch)` lags behind `epoch` (the fact count) **and**
  `committed` is still the value the fact adopted, so the content regions and the apply effects
  see the fact at once and not one deferred render later. The second condition keeps an
  urgent-path write that lands before the fact's deferred commit deferred itself (content that
  suspends would otherwise mount urgently and show a fallback);
- makes the fact the urgent intent of `latestInFlight()` if an urgent write is still waiting
  for its commit (same serial, so it is dropped with that commit);
- advances `epoch`, which is part of the returned value, so a memoised context built on it
  re-renders its parts in the fact's commit even when a controlled parent keeps its value.
  A refused dismissal is re-shown once it counts as answered (overlay-open-state.md 3.9.4).

Only the overlay Roots call it.

Library state never lives in `useSyncExternalStore`: a store mutation during a transition forces a
blocking re-render and defeats both fallback avoidance and ViewTransition. Reading
`matchMedia` for display only is fine.

**Pure-trigger parts share `useActionTrigger`** (`internal/action/use-action-trigger.ts`): a part with
a bare `action` and its own transition but no state (`Button`, `Dialog.Close`, `Popover.Close`,
`Menu.Item`, `Toast.Action`) runs the action through this hook instead of calling
`useTransition` itself, and so do the steps of the continuous controls (through
`internal/action/use-step-commit.ts`):

```ts
const { pending, awaiting, run, ignoresNow } = useActionTrigger({ openGeneration, ignoreWhilePending, target, turns }); // all optional
const started = run(() => action(details), () => close());   // `then` runs once `work` resolved, after its `await`
if (!started) event.preventDefault();                        // ignored while pending (2.5.1)
```

- `pending` is the part's own transition (`data-pending` on the button or item). `run` takes
  the same two paths as `dispatch`: inside the transition when nothing is pending, in the
  event (inside an opened action scope) when something is. On the event path a `work` that
  returns no promise starts no transition, and `then` runs in the event.
- **A part without an `action` of its own does not call `run`** (4.3: a Close part, a closing
  `Menu.Item`): it calls the owner's request directly from the event, outside any transition
  scope, so an owner on the urgent path writes urgently. It shows the owner's `pending` for
  the request it made (`internal/action/use-owner-request.ts`: set in the event, dropped in
  the first render where the owner is not pending). A part with an `action` makes the same request
  in `then`, and ignores activation until it ends (`isPending()`, synchronous; 2.5.1). `then` of a part with an `action` runs after `work`'s `await`, where
  React's transition scope has ended, so the same holds for its request.
- `ignoreWhilePending` (default `false`: the hook's baseline is React's): `run` returns
  `false` and starts nothing while a promise that `work` returned is unsettled, judged by the
  hook's synchronous counter of such promises alone, not by a render value (2.5.1). A `work`
  that returned no promise is never counted, whatever its transition is still loading. With
  `target`, only an unsettled run for the same target counts: an item of a context menu (menu.md
  2.3 rule 5). The
  hook also returns `awaiting`, an urgent state that is true while that counter is not zero
  (written in the event, after the transition callback returned (`afterScope`), where a
  `setState` is an ordinary update, and when the last promise settles); `aria-disabled` reads it. The option is internal; the
  public surface is the part's `whilePending` prop. The four kinds of part that have the prop
  go through `usePureTrigger({ whilePending, openGeneration?, target? })`
  (`internal/action/use-pure-trigger.ts`), which resolves `(whilePending ?? "ignore") === "ignore"`
  per render, cancels an ignored activation (`runActivation`) and returns the owned pending
  keys (`pendingProps`: `data-pending` from `pending`, `aria-disabled` from `awaiting`, 3.6). It also joins the nearest `ExclusiveActions`
  (`useExclusiveMember`, conventions 2.5.2): `ignoresNow`, `run` and `pendingProps` include the group,
  the part adds `blocked` to its `disabled`, and passes `hold` to `useOwnerRequest` so that the close
  after the action holds the group too. The continuous controls
  reach `useActionTrigger` without `usePureTrigger` (through `useStepCommit`) and run every
  step.
- `then` runs once per burst of overlapping runs: when the last run in flight settles, and only
  if the latest run resolved (it is the latest run's `then`). With one run at a time this is
  the run's own `then` when it resolves. A rejection skips `then` and is reported (2.4).
- `then` still runs when the part unmounted meanwhile (an overlay's close must happen even though
  the part left with the content), so the only thing that cancels it is the **open-generation
  guard**: with `openGeneration` given, the hook reads the counter when `run` is called and skips
  `then` when it has changed by the time `work` resolved, which means the user dismissed and
  re-opened the overlay while the action ran and the close belongs to the earlier open (Popover
  3.4). `Popover.Root`, `Dialog.Root` and `Menu.Root` all carry the counter.
- A re-open dispatched while a run is still pending is not held by it: the run's promise is
  counted (conventions 2.3.1), so the re-open takes the event path or the urgent path.

## 3.8 Native checkable inputs: the shared machinery

Switch, Checkbox and RadioGroup render controlled native inputs, and every form control shares
one dispatch model for the residual browser paths of 3.5 (mount reconciliation, form reset).
The model lives in internal hooks; each hook's doc comment is its contract, and this section is
the list of them plus the rules they implement (numbered: the source cites "3.8 rule N").
`design/components/switch.md` 7 and `design/components/radio-group.md` show them in use.

| Helper (`internal/`) | Used by | What it is |
| --- | --- | --- |
| `useFormOwnerEvent(ref, type, handler, options?)` (`use-form-owner-event.ts`) | `useFormReset`; `Field.Root` (`input` / `change` for cross-field `validate`, `submit` for its flags) | The stable subscription of rule 4 for any event of the form owner (`ref.current.form`; an `<input>`, `<select>` or `<fieldset>`, all honouring `form=`). |
| `useFormReset(ref, onReset, onResetEvent?)` (`use-form-reset.ts`) | the hooks below, Combobox, `CheckboxGroup.Parent`, `OTPField.Root`, `TextField` (directly, or through `useNativeGroupReconciliation`: text-field.md 4.4), `Field.Root` (its validity refresh) | The `reset` subscription: `onResetEvent(event)` synchronously in the event (rule 6's mirror write), then `onReset(event)` after the dispatch and the reset algorithm (`afterDispatch`, rule 5) unless the reset was cancelled (rule 7). |
| `useResetTarget(value, defaultValue)` (`use-form-reset.ts`) | Slider, NumberField, Select, Combobox (value and text), TextField | Rule 6's target by mode; `undefined` when absent, and the caller adds its fallback. |
| `useNativeChecked(options)` (`use-native-checked.ts`) | every `<input type="checkbox" \| "radio">` part: Switch, Checkbox, `RadioGroup.Item`, `CheckboxGroup.Item` and `Parent` | Per element: the ref callback with the dev tag / `type` check, the re-apply effect of rule 8 and, unless `group: true`, the two residual paths of a single control, reported through `onPlatformChange(next, event)`. With `group: true` it reports nothing and calls the group's `onItemMounted` (rule 3). |
| `useNativeGroupReconciliation<T>(options)` (`use-native-group-reconciliation.ts`) | a group Root (`RadioGroup.Root`, `CheckboxGroup.Root`: `element` is the `<fieldset>`); `useNativeSelectValue`; Slider (through its first Thumb's input, with `readDefault` returning the JS-computed target and `onResetEvent` passed through) and NumberField | Mount reconciliation (`readCurrent()` against `base()`) and form reset (`readDefault()` against `base()`), **one dispatch per group** through `onPlatformChange(next, event, path)`; returns the stable `{ onItemMounted }` for late members (rule 3). Comparison is the `equals` option (default `Object.is`; `CheckboxGroup.Root` passes set equality). |
| `useNativeSelectValue(options)` (`use-native-select-value.ts`) | `Select.Root` | The `<select>` analogue: mirrors the reset target into `option.defaultSelected` **and then** re-applies the intended option's `selected` (that order: `defaultSelected = true` on a never-selected option moves the selection), after every commit and for each late Option. Both paths dispatch once per Select and only when the intended option exists. With neither `value` nor `defaultValue` the browser's choice is **adopted** without a dispatch (`adopt(next)` on `useControllableAction`, uncontrolled only). |
| `useCheckableInput(options)` (`use-checkable-input.ts`) | `Checkbox`, `Switch` | The single-input machinery the two share, in one hook order: `useFieldControl`, `useControllableAction<boolean>`, `useFieldValueChange`, `useNativeChecked`, `useMergedRefs`. Returns the input's owned layer (`libraryProps`) and state; the components keep their props, `useRender` call and transition boundary. |
| `useFieldsetGroup(options)` (`use-fieldset-group.ts`) | `RadioGroup.Root`, `CheckboxGroup.Root` | The `<fieldset>` wiring of a group Root: `useFieldControl` (`labelable: false`), the fallback `name` (own, else the Field's, else `useId()`), "own or the Field's" `disabled` / `required`, the element check and the merged `rootRef`. |
| `groupMemberProps(options)` (`group-member.ts`) | `RadioGroup.Item`, `CheckboxGroup.Item` | The owned layer of a group member's `<input>`: `type`, the group's `name` / `form`, `value`, optimistic `checked`, `defaultChecked` never rendered, a checkbox's `aria-checked` removed, the member's own `disabled` (the Root's reaches it through `<fieldset disabled>`), `required`, `aria-invalid` only when given, the state `data-*` attributes and the guarded `onChange` (rule 9). The hydration-time attribute sync next to it is `syncPresences` (`sync-presence.ts`). |
| `useItemOrder(options)` (`use-item-order.ts`) | `CheckboxGroup.Root`, `ToggleGroup.Root` | The Items' document order kept in state for the Root state's `value` (the optimistic set in document order, values with no Item last); re-read after each Root commit, re-rendering only when what renders from it changed. Set and order arithmetic: `value-set.ts` (Accordion too) and `dom-order.ts`. |
| `useFieldControl(options)` (`use-field-control.ts`) | `Field.Control` and the owner part of every FUNSTACK form control: `Checkbox`, `Switch`, the group Roots (their `<fieldset>`, `labelable: false`), `Select.Root`, `Combobox.Input`, `Slider` (one thumb: its input; several: the group element, `labelable: false`), `NumberField.Input` (the visible input, with the hidden number input as `validityElement`), `OTPField.Input` (its one input, as `Field.Control`), `TextField` (its one element, likewise) | How a control becomes a Field's control. Outside a `Field.Root`: `inField: false`, nothing to merge. Inside: a **ref callback** that registers `{ element, labelable, required, disabled }` with the Field (no extra render), the resolved `name` / `disabled` / `required` / `id`, and `attributes`, the owned layer the part spreads: `id` (labelable only), `aria-labelledby` (groups), `aria-describedby` (token-merged by the part), `aria-invalid` (a `group` such as CheckboxGroup moves it to its items), `data-invalid`. **No `data-pending`**: a control keeps its own (2.7). The **Field** attaches its listeners to the registered element and resolves the **validity element** (the element itself when it is a form control, else the first named `willValidate` member of a `<fieldset>`, else the first control inside; or `validityElement()` when given, 3.6). Two registrations in one Field warn (`design/components/field-form.md` 7). |
| `useFieldValueChange(value, takeEdit?, { name })` (`use-field-control.ts`) | every owner part whose DOM value can change **without** an `input` / `change` event the Field hears: `Combobox.Root` (a pick), `CheckboxGroup.Root` (a Parent click, the derived `required`), `Checkbox`, `Switch`, `RadioGroup.Root`, `Select.Root` (a controlled change from outside, a rollback), `Slider` (a pointer gesture), `NumberField.Root` (a step or commit writes the hidden input through the ref), `OTPField.Root` (the filter's write-back and a WebOTP fill write the input during or after its `input` event), `TextField` (keyed on the shown text: an Escape revert, a rollback, a controlled change) | When `value` changed in a commit (never at mount) it calls the Field's `notifyChange(edit)`: the Field re-reads validity and recomputes its slot (dismissing a shown server error when `edit`, as an `input` event would) and asks the `Form.Root` to refresh its other Fields; outside a `Form.Root` only the control's own Field. Not a synthetic event: the consumer's handlers do not see it (`design/components/field-form.md` 7.1). |
| `resolveFieldDefaults(field, own)` (`use-field-control.ts`) | `useFieldControl`; `NumberField.Root`, `Combobox.Root` | The one "own or the Field's" rule: `name` falls back to the Field's, `disabled` and `required` are either's. `FieldControlBinding.fieldName` is the Field's own `name` for a control that must tell the two apart (Slider). |
| `intendedValue(latestInFlight, optimistic)` (`use-controllable-action.ts`) | the group Roots' residual paths, `useNativeChecked`, Accordion, the overlay Roots' `intended()`, `Dialog.Root` | Rule 1's base, with the explicit null check, in one place. |

Rules, which component docs cite instead of restating:

1. **Base comparison.** A residual path dispatches only when the DOM value differs from what the
   user already intends: the latest in-flight dispatch's `next` if there is one, else the
   optimistic value. Always through `intendedValue(latestInFlight, optimistic)`, which checks the
   *dispatch* for null; `latestInFlight()?.next ?? optimistic` silently drops an in-flight
   dispatch *to* `null` (RadioGroup's pending reset to "nothing checked"). Reading the DOM alone
   would lose a pending optimistic change. The comparison also makes the StrictMode double
   layout effect dispatch once.
2. **One dispatch per state owner.** A single control dispatches for itself; a group's Root
   dispatches once for the whole group, never once per radio.
3. **Mount reconciliation** runs in a layout effect at mount, before the re-apply effect, and
   dispatches with `reason: "platform"` and `event: undefined`. It covers clicks before hydration
   and Firefox's form-state restoration (react-dom keeps the DOM `checked` when hydrating, fires
   no `onChange` and logs no mismatch).
   - **Ordering in a group.** Children's layout effects run before the parent's, so
     `useNativeChecked` does **not** re-apply `checked` in the mount commit (StrictMode's re-run
     included); from the second commit on it re-applies after every commit. Uniform for single
     controls too.
   - **Late-mounting items** (inside a Suspense boundary that hydrates after the Root) call the
     adapter's `onItemMounted()` from their mount layout effect. Calls before the adapter's own
     mount reconciliation are ignored (those items are covered by it); later calls queue one
     microtask per commit that compares and dispatches `"platform"` with `event: undefined`.
     **The members' DOM value is recorded in the layout phase** of the commit the late members
     mount in, and the microtask reads that snapshot (CheckboxGroup 8.1): a re-render in between
     would re-apply the optimistic value over DOM state not read yet.
   - **Unsupported: partial hydration of a native radio group.** Clicking a hydrated radio while
     same-`name` siblings are inside a still-dehydrated Suspense boundary makes react-dom throw
     ("Mixing React and non-React radio inputs with the same `name` is not supported"). A React
     limitation: RadioGroup warns in development on the late-mount path and documents "keep all
     Items in the Root's Suspense boundary" (issue #34 tracks the human upstream report).
     Checkbox groups are not affected: CheckboxGroup supports late-mounting Items and Parents
     through the same path, with no warning.
4. **The reset subscription must be stable.** React's automatic reset after a successful
   `<form action>` runs in the commit's mutation phase, between the previous effect cleanup and
   the next subscription, so a listener attached in a deps-less effect never sees it.
5. **`onReset` runs after the reset, in both orders.** The `reset` event precedes the reset
   algorithm, and when the algorithm runs relative to a microtask depends on who started the
   reset:
   - a script `form.reset()` (React's automatic reset included; also `button.click()`,
     Testing Library's `fireEvent`, and any click made inside `act`): script is on the stack,
     so a microtask queued in the listener runs **after** the dispatch and the algorithm;
   - a click the user makes on a `<button type="reset">`: the event is dispatched from a task,
     a microtask checkpoint follows each listener, and the microtask runs **before** the later
     listeners and the algorithm, while `checked` and `value` still hold the user's state.
     Only a real click shows this order (a browser test that clicks outside `act`).

   `useFormReset` therefore calls back through `afterDispatch(event, callback)` (a flat
   module of `internal/`, shared with Dialog's Escape baseline): a microtask, and if the event is still being dispatched
   then (`event.eventPhase !== Event.NONE`), a task (`setTimeout(0)`). Either way the callback
   runs after every listener and after the algorithm, so it may read the DOM: `validity`,
   `:user-invalid`, a `FormData`, the selected option. Every `reset` listener of the library
   goes through `useFormReset`, `Field.Root`'s included; none queues its own microtask.

   Two things the timing does not change. **A checkable input's reset value is read from
   `defaultChecked`, not `checked`**: after React's own reset the re-apply effect has already
   put the optimistic value back into `checked` when the callback runs (a group's
   `readDefault()` returns the value of the radio whose `defaultChecked` is true, or `null`).
   And a target computed in JS (rule 6) stays computed. After a real click the callback is a
   task later than the reset, so a frame may paint the reset DOM before the library's
   dispatch; `onResetEvent`, which is synchronous, is where a write that must precede the
   algorithm goes.
6. **Reset target by mode** (`useResetTarget`). Uncontrolled: the latest `defaultX` prop.
   Controlled: the mount-time value; the reset is **offered to the parent** as a `"platform"`
   dispatch with `event.type === "reset"`, and after settle the DOM follows the parent's
   decision. How the target reaches the DOM depends on the input:
   - a checkable input: mirrored into `el.defaultChecked` by the re-apply effect (a group Root
     passes `defaultValue` down so each item mirrors `defaultValue === value`);
   - **a controlled value input** (`type=text`, `type=range`; Combobox's text, Slider's thumbs):
     react-dom rewrites its `defaultValue` attribute after every value change, so the mirror is
     written in the `reset` event itself (`onResetEvent`) and the dispatch carries the
     JS-computed target, never a DOM read. After the reset algorithm (in `onReset`), a
     controlled `<input>` / `<textarea>` writes its value back to itself (`syncValueTracker`):
     the algorithm restores the value past react-dom's value tracker, and react-dom writes
     nothing when the DOM already shows what it renders, so the first edit back to the
     pre-reset value would be dropped as no change. Five controls call it: TextField,
     NumberField (the visible input), Combobox (the text), Slider (each range input) and
     OTPField;
   - **a hidden input** (Combobox's value) has no reset behaviour at all: the target is computed
     in JS and dispatched from `onReset`;
   - **a library-owned native input that is not the user's surface** (NumberField's hidden
     number input) is uncontrolled: `defaultValue` is the reset target, `.value` is written
     through the ref at every change and re-applied after every commit, so the platform's own
     reset applies and no `onResetEvent` mirror is needed.
   **A target that is refused in the same event** (a synchronous `details.reject()`) changes no
   prop, so react-dom writes nothing and the members of a group keep what the reset algorithm
   wrote. A group of native inputs (RadioGroup, CheckboxGroup, Slider) passes `writeAfterReset`:
   after a reset was dispatched, `useNativeGroupReconciliation` renders once more and the group
   writes `base()` to its members. A single checkable input does it at every commit (rule 8).
7. **A cancelled `reset`** dispatches nothing: the hook reads `event.defaultPrevented` when
   the callback is due (rule 5), after every listener has run, so a `preventDefault()` from
   any of them counts (React's delegated `onReset` on the form, a listener on `document`).
8. **Re-apply after every commit**, in the order `defaultChecked` (if given), `checked`
   (optimistic), `indeterminate` (if given). It is belt-and-braces for `checked` (react-dom
   rewrites it on every commit of the input) and load-bearing for `indeterminate` and
   `defaultChecked`, which React does not manage on a controlled input; the order matters after
   React's automatic form reset, when writing `defaultChecked` would move `checked` too. It also
   ends the `preventDefault()` desync (2.3 item 3) at the next commit.
9. **Click guard**, shared by every part's `onChange` (`guardCheckableChange(event, dispatch,
   componentName?)` in `use-native-checked.ts`): if `event.defaultPrevented` is already true,
   return without dispatching **and without warning** (2.3 item 3); otherwise dispatch, then in
   development warn once per element if the event is now `defaultPrevented`. **While the owner
   is read-only the guard cancels the click itself** (`event.preventDefault()`) and returns
   without dispatching or warning: the browser's cancelled-activation steps restore `checked`
   and no `input` / `change` fires (3.6.1 rule 6).
10. **A read-only control's mount reconciliation restores, and its reset still dispatches**
   (3.6.1 rule 13). With `readOnly` set at mount, the reconciliation of rule 3
   (the late-member path included) writes the rendered value back to the DOM and dispatches
   nothing: what it found is a change made before hydration to a control the user may not
   change. The reset path of rules 4 to 7 is unchanged, because a form reset resets a native
   read-only input too. One rule for every caller, the text controls included.

11. **A reset missed while hidden is handled at the reveal.** The effect of `useFormOwnerEvent`
   is cleaned up while an `<Activity>` hides its caller. For `reset`, and for no other type, the
   hook then watches the form itself, with a listener that ends at the unmount (an insertion
   effect's cleanup, which a hide does not run). When its effect runs again for the same form
   after a reset that was not cancelled, it calls the handler with that event. The DOM is then in
   the state the handler expects (the reset algorithm has run), so every caller behaves as after
   an ordinary reset, later. A missed `submit` or `input` is over: replaying one would release a
   server error that is to block. Until the reveal the control posts its old value, which is one
   reason why a Tabs in a form does not hide with `<Activity>` (`design/components/tabs.md`
   5.4); it is what content hidden by a consumer's `<Activity>` gets.
12. **A reveal is not a mount, and a hide is not an unmount.** `<Activity>` runs layout and
   passive effects again, so a hook that must tell the two apart does it with an insertion
   effect, whose cleanup runs at the unmount only (`useMounted`):
   - the mount reconciliation of rule 3 runs once per mount: a draft kept in the control is not
     a value the platform changed, and is not saved again at the reveal;
   - **a gesture in progress ends at the hide** on its last value, as at a lost pointer capture
     (`useHideEffect`: Slider's drag and held key, NumberField's held button), because nobody
     hears its end any more. It is saved (`valueCommitAction` is called) if it is valid; a Field
     checks it against the control that has just unregistered, and shows a refusal, unspoken, at
     the reveal. At an unmount
     nothing is saved, and under a Suspense fallback the gesture goes on.
13. **A gesture whose element is no longer rendered ends on its last value** and commits it once,
   as at a hide by `<Activity>` (rule 12). "Not rendered" is `isRendered()`: `checkVisibility()`
   is `false` on the part's own element, so a `hidden` attribute, `hidden="until-found"`, a
   closed Accordion or Collapsible and a Tabs in a form (`tabs.md` 5.4) are one case. The effects
   run there, so the part checks for itself at its next event, with no observer: Slider at a
   pointer move and at the release, before it computes anything from the track, which has no size
   then; NumberField at each repeat of a held button. A Slider hidden with no further move
   commits at the release. A held key needs no check: the platform blurs what is hidden, and the
   blur ends the gesture.

## The files of `internal/` (conventions 9.1)

One line per file of `packages/ui/src/internal/` (not exported): the flat helpers first, then
the five subfolders `action/`, `form/`, `overlay/`, `collection/` and `date/` (the layering rule is in conventions
9.1). A new shared helper gets a line here in the commit that adds it. "section N" in a comment
is a section of `design/conventions.md` or of this document.

```
packages/ui/src/internal/
  types.ts                # Action, ActionDetails, ChangeAction, ChangeReason, RenderProp, StateValue
  data-attr.ts            # dataAttr(flag) -> "" | undefined (section 4.1)
  transition-types.ts     # transitionTypes(component, change?) -> string[] (section 5.3)
  platform-attributes.ts  # the one `declare module "react"` (section 7.4)
  use-render.tsx          # resolves render / className / style / children against state
  kept-focus.ts           # the natively disabled parts that take an overlay's focus return (3.6)
  render-element.ts       # the directive-free half of use-render: renderElement (its `unavailable` and `ignoresNow` options, 3.6.2), rendersButton, isHostButton, disabledButton, availability, cancelClick, pendingAriaDisabled (1.2)
  merge-props.ts          # mergeProps, mergeRefs, mergeTokenLists; directive-free
  use-merged-refs.ts      # useMergedRefs(...refs): the memoised ref merge of every part with a library ref (1.4)
  escape-key.ts           # the Escape rule of the JS handlers (section 15): isEscapeRequest(event) (no IME composition, not prevented, not consumed; an Escape first decides the earlier pending Escapes whose dispatch is over, #195), consumeEscape(event), decideEscapeLast(event, decide, options?) (record, then decide after every listener or after the dispatch; global layers first, then innermost first), createEscapeRecord() (a listener's holder of its pending decisions: record, cancel; a new Escape does not cancel an earlier one), isComposingKey(event); directive-free
  after-dispatch.ts       # afterDispatch(event, callback): after the event's dispatch and default action, a microtask or a task (section 3.8 rule 5, dialog.md 2.6, field-form.md 2.4); returns its cancel; directive-free
  use-latest.ts           # useLatest(value): a ref written in an insertion effect
  use-sync-lane-state.ts  # useSyncLaneState(initial): state whose writes from a native callback render in the sync lane without flushSync (conventions 5.5, placement.md 13.2)
  flush-sync.ts           # flushSyncOutsideViewTransition(update, doc?): flushSync, a plain call while `document.activeViewTransition` is set (conventions 5.5); directive-free
  use-dev-warning.ts      # useDevWarning(condition, isDev && message) (7.2), console.error; useDevAdvice, the same with console.warn (9.5); useModeWarnings(controlled, hasDefault, name): the both-set and mode-switch warnings of every controllable state, urgent ones included (conventions 3.1)
  use-element-check.ts    # useElementCheck(isDev && (el) => ...): the rendered-element dev check, once per instance (7.2)
  use-name-warning.ts     # useNameWarning / useShownNameWarning: the accessible-name dev checks; BUTTON_NAME / TEXT_NAME (7.2); useShownDescriptionWarning (AlertDialog's missing Description, judged over the first showing)
  use-locale-warning.ts   # useLocaleWarning(component, locale, resolved): the warning that no `locale` was given and the runtime's differs from `<html lang>` (NumberField, Calendar, DateField)
  dev-warn.ts             # warnOnce (console.error) and adviseOnce (console.warn) for directive-free parts
  paragraph-break.ts      # paragraphBrokenBy(element) / paragraphBreakMessage(part, element, span): the Popup-inside-<p> dev check (conventions 9.5, #221); directive-free
  use-copy-check.ts       # useCopyCheck(): the two-copies warning, registered by useRender (conventions 9.5, #219); registerMountedCopy / resetCopyCheck for the tests
  use-item-order.ts       # section 3.8: the Items' document order in state (CheckboxGroup, ToggleGroup)
  value-set.ts            # set / order arithmetic of the set-valued components; directive-free
  dom-order.ts            # compareDocumentOrder, sortByDocumentOrder; directive-free
  is-rendered.ts          # isRendered(element): checkVisibility(), and the parent's answer for `display: contents`, with a jsdom fallback (section 3.8 rule 13); directive-free
  user-input.ts           # watchUserInput(view): whether a press or an edit is under way in this task, and the number of edits (tabs.md 5.5 point 1); directive-free
  reveal.ts               # requestReveal, onRevealRequest: "show this control", claimed by a hider of its content (tabs.md 5.5); directive-free
  toolbar-context.ts      # section 7.1: ToolbarContext, read across folders: by every library button-like part, for `alwaysFocusable` (conventions 3.6)
  exclusive-context.ts    # conventions 2.5.2: ExclusiveContext (who holds the group, as rendered and now), provided by ExclusiveActions, read by useExclusiveMember
  menubar-context.ts      # section 7.1: MenubarContext (the registry of the bar's menus and the switch), read by Menu.Trigger and Menu.Popup
  use-roving-focus.ts     # section 7.4: DOM-written roving tabindex
  arrow-keys.ts           # resolveArrowKey, isPlainKey (the modifier and `defaultPrevented` guard of conventions 3.10), focusWithRing: used by Tabs.List, Accordion.Root, the Menubar and the roving engine alike; directive-free
  editable-target.ts      # isEditableTarget(target): the user edits text in it (context-menu.md 2.3, conventions 3.9.20); directive-free
  key-repeat.ts           # cancelKeyRepeat(event): the repeats of a held Enter or Space on a Trigger or Close; cancelRestOfPress(doc): those of the key that is down, for code that moves the focus (conventions 3.9.20); directive-free
  details-summary.ts      # the <details> / <summary> pair of Accordion and Collapsible: interceptSummaryClick (the Trigger click rule, accordion.md 2.2), useDetailsCheck / useSummaryCheck (the element checks), cancelSummaryRepeat (a held key toggles once, conventions 3.9.20), isOwnSummaryClick (a click the browser will toggle for; the event log's press, conventions 16.8)
  use-native-focusgroup.ts  # useNativeFocusgroup(flag): the native `focusgroup` detection (section 8)
  user-activity.ts        # watchUserActivity(doc, onSettled): the user is typing, pressing or holding a key (conventions 3.3.1 rule 6); directive-free
  announce.ts             # announce(target, message, priority?), silent for an element that is not on screen; canAnnounce(target) (section 8, number-field.md 8.3); directive-free
  shipped-styles.ts       # FSUI_PRECEDENCE, FSUI_INLINE_PRECEDENCE, INLINE_STYLES_HREF, FSUI_VALUES_PRECEDENCE (section 12, placement.md 12.1); directive-free
  inline-style-recipes.ts # StyleRecipe, the constant recipes, recipeStyle, the CSS serialiser and valueRule (the per-instance rule, its character guard) (placement.md 12.1); directive-free
  use-inline-style.tsx    # useStyleWithheld (the after-hydration decision), withheldStyle (tokens and value rule), useInlineStyle (an element a part renders itself), useWithheld (placement.md 12.1)
  inline-styled.tsx       # InlineStyled: the client component through which Progress.Root and Meter.Root apply or withhold their custom properties (placement.md 12.1, conventions 7.1)
  transition-boundary.tsx # the `<ViewTransition default={transition}>` wrapper, only when `transition` is given (5.1); the two-step mount of a closed Popup is overlay/overlay-popup.tsx (5.1, #257)
  pointer-capture.ts      # setPointerCapture that tolerates a pointer the engine no longer tracks; directive-free
  use-value-set.ts        # a set-valued `value` / `defaultValue` prop as a set
  use-hydrated-mount.ts   # whether this mount is the hydration render (useSyncExternalStore)
  use-register-count.ts   # how many parts of a kind are registered
  use-part-presence.ts    # usePartPresence(): an optional referenced part is mounted, assumed so until the owner's first commit (the server HTML); the Field's Label, Description, Error (field-form.md 4.2, #217); useKeyedPartPresence(): the same per key, the Tabs Panels by `value` (#241); the rule is conventions 1.1.1
  use-title-description.ts # useTitleDescriptionPresence(ids), titleDescriptionRefs(presence): a Popup's or Toast Root's Title / Description references (conventions 1.1.1, #218)
  use-group-label.ts      # useGroupLabel(), useGroupLabelId(group): a group's GroupLabel reference (Menu, Combobox, MultiSelect; conventions 1.1.1, #218)
  use-mount-fixed.ts      # useMountFixed(value, isDev && message): a prop read once at mount (the JS-free / library mode, `exclusive`), with its dev warning
  use-delayed-pair.ts     # an open timer and a close timer that exclude each other
  decimal.ts              # decimal helpers of Slider and NumberField; directive-free
  range-value.ts          # clamp, percentage and formatting of Progress and Meter; directive-free
  csp-context.ts          # what <CSPProvider> gives the parts that render a hoisted <style> (section 12)
  focus-leave.ts          # focusHasLeft, onFocusLeftDocument: has the user left, or did only the window lose the focus? (combobox.md 5.4, menu.md decision 10)
  use-deferred-leave.ts   # the focus-leave decision of a listbox's focus surface, deferred past a press (combobox.md 5.4)
  use-listbox-popup.ts    # useListboxPopup: the hide when focus leaves (useDeferredLeave) and the close when `readOnly` turns on, with the pending edge dropped (Combobox, MultiSelect; combobox.md 5.4, multi-select.md B.4, conventions 3.6.1 rule 8)
  typeahead.ts            # the 500 ms typeahead buffer and its prefix match (Menu, MultiSelect; menu.md 5.1); directive-free
  tag-removal.ts          # tagText (a tag's text without its remove button and aria-hidden content), defaultRemovedAnnouncement, removalCandidates (next, then previous nearest first): what TagGroup and Combobox's chips share (tag-group.md 10, combobox.md 15.6, 15.7); directive-free
  interactive-content.ts  # isOnInteractive(owner, event): a click on a link, a button or an input in a Grid's row or a Calendar's day does not pick it; directive-free
  popup-boundary.ts       # isFromPopup(owner, event) and popupSource: an event React delivered to an item or a container comes from a popup inside it, portalled or not, by the event's path; cancelItemClick (the `unavailable` of an item), keepFocusOnPress, textOutsidePopups, isInPopup (collection.md 17.12); directive-free
  action/                 # actions and triggers (section 3.4, conventions 2); imports flat modules only
    action-details.ts     # createActionDetails (section 2.2); directive-free
    use-controllable-action.ts # section 3.4; also intendedValue (3.8 rule 1)
    use-action-trigger.ts # section 3.4: pure triggers
    use-pure-trigger.ts   # usePureTrigger: the whilePending wiring of the four pure triggers with the prop (2.5.1, 3.6)
    use-exclusive-member.ts # useExclusiveMember: a pure trigger as a member of the nearest ExclusiveActions (conventions 2.5.2)
    use-step-commit.ts    # the step / commit core of the continuous controls, Slider and NumberField (2.3; slider.md 2.4)
    action-error.ts       # section 2.4.3: ActionErrorContext, useActionErrorReport(part, connected) (the one report of a failed action: provider, or reportDropped and the advice; the rethrow of a throwing onError; isNextControlFlow and isCancellation, which never reach it)
    action-scope.ts       # section 3.4: which path a dispatch takes (takesEventPath), React's action scope for the event path (openActionScope), and writes outside or with an action (afterScope, commitWithAction)
    pending-actions.ts    # conventions 2.3.1: the count of awaited actions on globalThis; directive-free
    use-dispatch-check.ts # conventions 2.3.1: the development error for a useActionState dispatch passed as an action prop
    call-action.ts        # callAction: runs an action, settles its `details`, counts it while pending, and tells a refusal (`reject()`, `keepDraft()`, a rejection kept as a draft) from a failure; chainAction, a follow-up that stays synchronous after a synchronous action; ActionRefusal, failureOf; directive-free
    tell-action.ts        # tellAction: calls `openChangeAction` with a fact (overlay-open-state.md 3.9.1): in the event, in React's action scope, not counted, `reject()` calls the caller's `onReject`
    is-thenable.ts        # isThenable; directive-free
    report-dropped.ts     # section 2.4: reportDropped(error) -> global reportError, console.error fallback: `on*` handler errors, and action errors without a provider; directive-free
    use-connected.ts      # section 2.4: useConnected(), whether the owner's effects are connected; both hooks and Form.Root call it
    use-mounted.ts        # section 3.8 rule 12: useMounted(), whether the owner is mounted, hidden or not
    use-hide-effect.ts    # section 3.8 rule 12: useHideEffect(onHide), called when an <Activity> hides the owner, not at its unmount
    use-own-transition.ts # section 3.4: useOwnTransition, useTransition whose pending state lasts until the commit of what the action wrote
    use-patches.ts        # section 3.4: usePatches, optimistic patches that show until the commit of what the action wrote
    reveal-hold.ts        # RevealHoldContext, useRevealHold: an action tells the parts around it that hide their content in an `<Activity>` (tabs.md 5.7 rule 2, conventions 5.5)
    kept-content.tsx      # KeptContent: the `<Activity>` of `keepMounted` in the overlays and Tree.Group, with that hold
    use-turns.ts          # section 3.4: useTurns(part, prop), conventions 2.5: one call at a time of an action prop, whose turn is next, the 10-second development warning
    call-urgent-handler.ts # callUrgentHandler: the one rule of every `on*` handler (2.1); directive-free
    event-log.ts          # EventLogContext (one node per <EventLogProvider>: parent, frozen scope, typedValues, onEvent ref); emitRequest, called by `dispatch` of use-controllable-action.ts, the one place a value is withheld (16.7, with isSecretInput); and emitEventLog, called by overlay/use-overlay-root.ts where `openChangeAction` is or would be asked or told, and through its `logShown` for a JS-free popup's open and close facts (conventions 16, 16.6); in action/ because it calls callUrgentHandler
    use-details-log.ts    # useDetailsLog: the facts of a JS-free <details> (Collapsible.Root, Accordion.Item), its `click` and `toggle` listeners only under a provider (conventions 16.8)
    use-multiple-selection.ts # the set-valued selection of a listbox (Combobox in multiple mode, MultiSelect, Listbox, Tree): patch reducer, absolute reset (combobox.md 15.4); `validity: undefined` leaves `valid` out of the details (Tree)
  form/                   # native form controls and Field (section 3.8); imports action/ and flat modules
    use-late-commit.ts    # useLateCommit: commits a refused value that became valid (conventions 3.3.1 rule 6); useRefusalAdvice (rule 4)
    use-left-draft.ts     # useLeftDraft: a kept draft ends when the controlled value is another one and the user is not in the field (conventions 3.3.1 rule 11); hasFocusIn, focusStaysIn
    use-form-reset.ts     # section 3.8; also useResetTarget(value, defaultValue), the reset target by mode (rule 6)
    use-form-owner-event.ts # section 3.8; declares FormAssociatedElement
    use-native-checked.ts # section 3.8; also exports guardCheckableChange
    use-native-group-reconciliation.ts # section 3.8
    use-native-select-value.ts # section 3.8 (Select)
    use-checkable-input.ts # section 3.8: Checkbox / Switch
    use-fieldset-group.ts # section 3.8: RadioGroup.Root / CheckboxGroup.Root
    group-member.ts       # section 3.8: a group Item's owned input layer
    sync-presence.ts      # hydration-time attribute presence sync (3.8)
    sync-value-tracker.ts # react-dom's value tracker brought up to the DOM value after a reset (3.8 rule 6)
    field-context.ts      # FieldContext, FormContext, fieldDataAttributes (7.1)
    use-field-control.ts  # useFieldControl, useFieldValueChange, fieldInputProps, resolveFieldDefaults (3.8)
    validity.ts, focus-first-invalid.ts, submission-check.ts # Field helpers; directive-free
    shown-text.ts         # shownText(element): what a Field.Error says on screen, for its announcement (field-form.md 2.5); directive-free
    submission-attempt.ts   # isSubmissionAttempt(form), in an `invalid` event: submitted, or checked by a script (tabs.md 5.5 point 1); isAttempt(control), the same or the library's own reportAttempt(target) (field-form.md 2.5); invalidControls(form); directive-free
    form-pending.tsx      # FormPendingProvider (around the children of Form.Root), useFormPending, usePendingEdge: the pending of a form (field-form.md 3.2)
    hidden-values.tsx     # HiddenValues: one hidden input per value of a set-valued Root (Combobox in multiple mode, MultiSelect), `disabled` while the owner is (conventions 3.6); directive-free
  overlay/                # open state, popups, placement, the modal stack (3.9, 13); imports action/ and flat modules
    use-overlay-root.ts   # useOverlayRoot, OverlayRootValue (section 3.9; emits the event log's entries, conventions 16.4, and `logShown`, the JS-free facts the Popups emit through `logShownIfChanged` of overlay-show.ts, 16.6; Dialog; `popupsInStepOne` counts the Root's Popups in step one of the two-step mount, 5.1, #257), usePopoverRoot, PopoverRootValue (plus the `shown` mirror; Popover, Menu, Combobox, HoverCard, NavigationMenu.Item), popoverDetails
    use-popover-popup.ts, use-popover-trigger.ts # the shared Popup and Trigger of Popover, Menu, Combobox, NavigationMenu (its Popup passes `elements: ["DIV"]` and a `whileShown` with `listenInvokerPresses`, for its focus-leave close, and `listenOutsidePress`); `whileShown(popup, shown)` gets `ShownPopup`, whose `source()` is the element the current show used (`outside-press.ts` nests through it, conventions 3.9.17); toggleFromTrigger, the Trigger click rule (popover.md 2.8), also called by Combobox.Trigger. HoverCard uses the Popup hook only, with `quietShow` (every show a no-focus show), `allowOpen` (its "no open until fresh interest" at the `beforetoggle` interception), `elements` (a `<span>` card), `beforeInterestHide` (passed on to `useInterestDismiss`: blur before the lost-interest hide) and `onRoutedOpen`; hover-card.md 12
    overlay-popup.tsx     # renderOverlayContent, useTwoStepMount (a closed Popup's two-step mount, conventions 5.1, #257), useCloseHold, useInitialFocusTarget, returnFocusToTrigger, commandOf, useJsFreePropWarnings, useMountedRef (the #159 replay's mounted check)
    overlay-show.ts       # createPopupFlags (awaitingClose, the library echo, quietNextShow), showWithFocus (a quiet show's `inert`, the `autofocus` write; 3.9.4, 3.9.16.3), reportFact (a fact's `markQuiet` and `notifyClosed`, 3.9.3): the popup state both Popup implementations share; directive-free
    apply-decision.ts     # decideApply: the apply effect's decision (show, queue behind the enclosing layer, step out first, hide, nothing) as a pure function of the popup's state; the effect, its queued show and its `rejoin` all ask it
    use-apply-open-state.ts # useApplyOpenState: the apply effect (popover.md 2.5, dialog.md 2.5) both Popup implementations share, over an `isShown` / `show` / `hide` / `stepOut` driver (and `hiddenByLayerShow`); returns the Popup's layer gate; also the check that steps the popup out when an `<Activity>` or Suspense boundary hid it, and the no-focus show that brings it back (#259)
    layer-gate.ts         # createLayerGate, LayerGateContext: a nested Popup's show waits for its enclosing Popup's show (#247); a hidden layer steps the popups inside it out and its show brings back the open ones (#258); the one helper for a library hide of a layer (step out what is inside, then hide), the gates of the panel layers (Accordion.Panel, Collapsible.Panel, an "until-found" Tabs.Panel), "closes with its layer" for a submenu (#259); nested-popups.md 1 to 9, conventions 3.9.16
    use-overlay-close.ts  # useOverlayClose: the one Close part of Popover and Dialog (and AlertDialog's Cancel and Action); no `commandfor` / `command` with `action` (conventions 7.3)
    content-focus-probe.tsx # useContentFocusProbe (popover.md 6.2)
    use-exit-animation.ts # held content while an exit animates (popover.md 4.4)
    popover-open.ts       # isPopoverOpen(element); directive-free
    popover-show.ts       # tryShowPopover(element, options, streak): every library `showPopover()`, `false` for a show the platform blocked (a popover's show or hide is running), the third blocked show in a row thrown; isBlockedShow (conventions 3.9.2.3); directive-free
    running-hides.ts      # noteClosing, noteOpening, popoverHideRunning: the library popover parts inside their hide, for which a library Dialog holds its show (conventions 3.9.2.3); directive-free
    dialog-show-hides.ts  # registerPopoverPart (called by use-popover-popup.ts with `ShownPopup.source`), hidePopoversForDialogShow: the plain `hidePopover()` of the library popover parts a library dialog's `showModal()` / `show()` would hide, made right before it (dialog-popup.tsx, the JS-free non-modal dialog-trigger.tsx; conventions 3.9.2.4, #311); directive-free
    closed-display-check.ts # useClosedDisplayCheck(part): the dev check of a closed popup an author `display` shows, at attach and after each close, after the element's own exit animations; a callback ref (conventions 9.5, #284)
    trigger-popup.ts      # hasOpenPopup, watchOpenPopup: a trigger's own open popup, over which its Tooltip or HoverCard does not open (tooltip.md 2.2); directive-free
    open-layer.ts         # containsOpenLayer(container, event): a layer open inside that takes Escape first, the stand-down snapshot of conventions 15 rule 4 (HoverCard, Toast); reads the event's path; directive-free
    invokers.ts           # eventSource, namesPopup, markInvokerOpen, openReason, closedByPopoverTarget, isPopoverInvoker, isInterestInvoker, listenInvokerPresses (popover.md 2.3, menu.md 2.2, conventions 3.9.18); directive-free
    outside-press.ts      # listenOutsidePress: the right- and middle-click outside close of Menu, Popover and NavigationMenu, one document listener pair, innermost first (conventions 3.9.17); directive-free
    flat-tree.ts          # flatTreeParent, flatTreeContains: the flat-tree walk of outside-press.ts, dialog-show-hides.ts and press-during-transition.ts; directive-free
    held-key.ts           # cancelRepeatsAcross(popup), called by use-popover-popup.ts and dialog-popup.tsx: the repeats of an Enter or Space pressed on the other side of the popup's opening or closing (conventions 3.9.20); directive-free
    press-during-transition.ts # endTransitionOnPress(popup), called by use-popover-popup.ts and dialog-popup.tsx: a press on a shown popup ends the running view transition; uncoveredTarget(event), what that press is really on, for every JS outside press (conventions 3.9.19); directive-free
    second-press.ts       # swallowSecondPress(popup, event), called by requestClose and recordCloseIntent of use-overlay-root.ts, toast-close.tsx and toast-action.tsx; rememberClicks(popup), called by use-popover-popup.ts and dialog-popup.tsx, for a close whose event is a submit, a command or a beforetoggle: the second press of a double click that closed a popup reaches nothing (conventions 3.9.21); forgetSecondPress(window), for the browser tests' teardown; directive-free
    focus-visible.ts      # QuietFocusTarget, supportsFocusVisibleOption, resetFocusVisibleOption (popover.md 6.1); directive-free
    anchor-position.ts    # positionArea, parsePositionArea, POSITION_TRY_FALLBACKS (section 13); the placement recipes areaRecipe, FLIP, FLIP_INLINE, placementRecipes (placement.md 12.1); directive-free
    use-resolved-placement.ts # useResolvedPlacement, useAnchoredPlacement (13.2)
    css-transition-cut.ts # withCssTransitionCut (5.1); directive-free
    trigger-ref.ts        # the Root's triggerRef, with the second-Trigger dev warning
    use-interest-dismiss.ts # the lost-interest hide of an interest-opened popup (popover.md 2.9); `beforeHide` runs right before it; `interestSource()`, the `source` of an interest open's show
    use-interest-for-attribute.ts # useInterestForAttribute: the library's `interestfor` written through a part's ref after hydration, with #274's rules (HoverCard.Trigger's flag, Popover.experimental_InterestTrigger)
    modal-registry.ts, use-modal-registration.ts # the stack of open modal dialogs (section 3.5); the registry is directive-free
  collection/             # the collection base (collection.md 17, 17.10); imports action/ and flat modules
    use-collection-registry.ts # useCollectionRegistry: value -> { element, label, disabled, parent } from the items' layout effects, the item and Status counts, ordered() (document order, the last sort checked in one pass), itemText, optionId (17.2 rules 1 and 4, 17.3; Listbox, Combobox, MultiSelect); useRegistrySettled: `settled` and the server-content scan of 17.9, over the item and Status selectors (Listbox; TagGroup: `:scope > li`, no Status)
    use-real-focus.ts     # useRealFocus: the real-focus strategy of an inline collection: the container's DOM-written tabindex, the hand-over to the entry item, the hand-over when items register under a focused container (17.4); the repair through useFocusRepair, with the caller's candidate order (`repairCandidates`; Tree: treeRemovalCandidates)
    use-focus-repair.ts   # useFocusRepair: the focus repair of 17.5 (through the container in the removed item's cleanup, then once to the nearest survivor with a target); Listbox and Tree through useRealFocus, TagGroup directly (its target is a tag's enabled Remove, its fallback the List, no hand-over); the order of candidates is an option (`candidates`, default removalCandidates: next, then previous); focusElement, matchesFocusVisible
    use-virtual-focus.ts  # useVirtualFocus: the virtual strategy of 17.4 (Combobox, MultiSelect): the active option as urgent state and its revalidation after every commit; the pending edge, a resolver, the `loading` hold; the auto highlight and its `unsettled` hold; enabledSequence, enabledValue, navigateVirtual (the list function over the enabled options), scrollActiveIntoView (combobox.md 6.5, multi-select.md B.8)
    use-virtual-option.ts # useVirtualOption: a virtual-focus Option's registration, state and owned props (Combobox, MultiSelect; combobox.md 7.1, 14)
    use-label-cache.ts    # useLabelCache(initial?) (the label cache and its render snapshot, learn), useLearnJoinedLabels(cache, values, enabled?), useLearningRegistration (an Option's registration that learns its text; Combobox, MultiSelect; combobox.md 2.3, 15.1, multi-select.md B.7)
    list-navigation.ts    # navigateList, listMoveOf, PAGE_SIZE: the list shape's navigation function over a sequence (17.3 rule 5, 17.7); directive-free
    tree-navigation.ts    # navigateTree (the list moves plus "parent" and "first-child" over a sequence of { value, parent }), treeRemovalCandidates (next siblings, previous siblings, then the parent and upward: tree.md 5, 17.5 rule 4), treeSiblings (`*`); directive-free
    range-selection.ts    # rangeGesture, anchorAt, selectAllPatch: the range anchor, its base and the patch of a range or select-all (17.6 rules 5, 6); directive-free
  date/                   # dates (dates.md 18); imports flat modules only
    date-like.ts          # DateLike, MonthLike: the public input types (18.2), in a file of their own so that the other declarations do not name Temporal (18.7)
    calendar-date.ts      # all date arithmetic, on ISO strings (18.2 rule 4, 18.4): parseDate, parseMonth, addToDate, addToMonth, weeksOfMonth, limits; createDateObjects (18.3 rule 2); requireTemporal (18.1 rule 4); directive-free
    format-date.ts        # formatDate, formatDateToParts, formatDayNumber, formatPattern (`day/month/year`), weekInfoOf: the only text of a date (18.5); directive-free
    read-date.ts          # readDate(text, { locale, format, today, min, max }): the day a typed text means, null, or undefined for no date (date-field.md 4); isReadable (the development check of a `format`); directive-free
    date-input-value.ts   # dateInputValue(date): an ISO date as the value of `<input type="date">`; directive-free
    use-today.ts          # useToday(prop): the browser's today as a store that the server render does not know (18.6)
```
