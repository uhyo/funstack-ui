# 329: Good by default. Proposal and prototype results

Architect, 2026-12-28. Prototype: branch `proto/329` (commit `81f035a7`, not for merging).
Nothing in `design/` or `docs/vision.md` is changed by this note; the proposed wording is in
section 9.

## 0. Answer in short

1. **A failed action never removes the app.** Recommended, works. A rejection rolls the component
   back, keeps the menu / dialog / toast / typed text, and goes to one `ActionErrorProvider`.
2. **The app's own state never waits for an unrelated save.** Option (b), one adaptive prop,
   **does work**, in one specific form: the library calls every action in its event, outside any
   transition, and waits for it only if it returns a promise. It costs one remaining rule
   ("content that loads reads its state through `useDeferredValue`") and it changes the meaning of
   vision principle 2. Option (a), a handler next to every action, fixes the same things, needs the
   same remaining rule, adds about 20 props and one decision per prop, and cannot express an action
   that sometimes awaits. I recommend (b).
3. **No double submit by default.** Recommended, works: `Button` and `Form.Root` ignore a second
   run while pending; `whilePending="run"` is the opt-out.

Trial app (25 interactions that needed tuning + 1 unsolved): with phase 1 code **unchanged**, 5 are
good under (b), 4 under (a). With about 30 changed lines that contain no library rule (one provider,
three `useDeferredValue`), 13 are good under (b), 12 under (a). 10 of the 26 are other problems
(focus, Combobox modes, toast queue) and are untouched. One thing gets worse and needs an answer:
section 4.

## 1. What React does (measured, Chromium, React 19.3.1)

Probes are in `packages/ui/src/zz-probe.browser.test.tsx` on the branch.

| Probe | Result |
| --- | --- |
| P1. Open an async scope first (`startTransition(async () => { await gate })`), then call the action **outside** any transition | `setState` in the action is urgent: applied in 9 ms, and in 1 ms while another 1.2 s save is pending. The app's own `useOptimistic` set in the action works and lasts until the scope closes. `addTransitionType` gives no error. No console error. |
| P2. Call the action outside a transition with no scope | React error "An optimistic state update occurred outside a transition or action". So the scope must be opened first. |
| P3. A synchronous action through P1 | One render, no flicker, no error. |
| P4. A `useActionState` dispatch called this way | React error "An async function with useActionState was called outside of a transition", and `pending` never becomes true. |
| P5. Only an optimistic update, then a rejection | The optimistic value reverts when the scope closes. |

The cause of the whole "held" family (F 10, F 12, F 26 of the trial) is one React behaviour: **every
transition update made while any async action is pending is held until all pending actions
settle.** The library cannot lift that. It can only stop turning the app's updates into transition
updates. `useDeferredValue` renders are not held by a pending action, do not show a fallback over
shown content, and do run `<ViewTransition>`; that is the only such path React has.

## 2. Item 1: a failed action never removes the app

### Design

```tsx
// once, at the root
import { ActionErrorProvider } from "@funstack/ui/action-error";

<ActionErrorProvider onError={(error) => toast({ type: "error", title: message(error) })}>
  <App />
</ActionErrorProvider>
```

Before (every save, 9 call sites in the trial):

```tsx
<Menu.Item
  action={async (_, details) => {
    try {
      await api.remove(id);
    } catch (error) {
      toast({ type: "error", title: message(error) });
      details.reject(); // forget this: the menu closes and the row looks deleted
    }
  }}
/>
```

After:

```tsx
<Menu.Item action={() => api.remove(id)} />
```

- **Every action prop** (state owners, pure triggers, `Form.Root action`, toast action buttons): a
  throw or rejection rolls back to the committed value, clears pending, leaves the menu / dialog /
  toast open, and calls `onError(error, { component })`. Nothing is thrown into render.
- **TextField / NumberField** keep the typed text (`data-unsaved`) on a rejection. That was
  `details.keepDraft()`; it is now the default.
- **No provider:** `reportError(error)` (the window `error` event, so the console and any error
  tracker see it), plus one development `console.warn` naming the provider. The app stays.
- **Opt-in to an Error Boundary:** `onError={(error) => { throw error; }}`. A throw from `onError`
  is rethrown from the component's render, so the nearest boundary catches it. A provider can wrap
  one region only; the nearest one wins.
- **Forms:** `Form.Root` catches a rejected `action`: no reset, the values stay, the dialog or drawer
  stays open, the error is reported. `Dialog.Form` / `Drawer.Form` render a `Form.Root` by default
  when `action` is a function, so the smallest dialog form gets this without a `render` prop.

### Where else it could live, and why not

- A React root option (`onCaughtError`, `onUncaughtError`): fires after the boundary has already
  replaced the UI. Too late.
- `reportError` only: keeps the app, but the app has no supported way to show a message. It is the
  fallback, not the design.
- The Toast provider: makes Toast a dependency of every component and decides the presentation for
  the app.
- `EventLogProvider`: it must never decide or delay; an error handler that can throw is the opposite
  contract. Sharing one provider component with two props is possible later (question 8).

### Rules that disappear

- "Catch, show a message, and call `details.reject()`": gone. `details.reject()` stays for one use:
  roll back **without** a report, because the action showed its own message.
- "`keepDraft()`, not `reject()`, in a text field or the typed text is lost": gone.
  `details.keepDraft(message)` stays only to put a message under the Field.
- "An Error Boundary per region, per toast": gone.
- "A caught error without `reject()` closes the toast before the message is read": gone.

### Limits (React, not ours)

- An action wrapped in `useActionState` that throws: React rethrows in render, to the boundary. The
  library never sees the error. The docs should say: return `{ error }` from it (as `Form.Root error`
  already expects).
- A plain `<form action={fn}>` and `Button formAction={fn}` are React's path and go to the boundary.
  `Form.Root` is the fix.

### Measured (trial, failure mode, Chromium and Firefox)

| Case | Before | (b) or (a), phase 1 unchanged | with the provider (3 lines) |
| --- | --- | --- | --- |
| Rename fails | crash screen | app stays, draft kept `data-unsaved`, no message | toast, draft kept |
| Row delete fails | crash screen | menu stays open, pending cleared, no message | toast, menu open |
| Bulk delete fails | crash screen | AlertDialog stays open, no message | toast, dialog open for a retry |
| Undo fails | crash screen | toast stays, no message | error toast, Undo toast stays |
| Create tag fails | crash screen | app stays | toast; **the typed text is cleared** (Combobox; belongs to Later 7) |

## 3. Item 2: the app's own state never waits for an unrelated save

### (b) as prototyped: "the action runs in the event"

For every action prop:

1. The library opens an async scope (P1) and calls the action **in the event, outside any
   transition**.
2. **No promise returned:** the scope closes at once. The component writes its own value urgently
   (controlled or not), its content follows in a deferred render as today. Nothing is pending.
3. **A promise returned:** the component shows the optimistic value and `data-pending`, awaits the
   promise in its own transition, then commits or rolls back. As today.

So every `setState` an app makes in an action is an ordinary update, before or after an `await`.

```tsx
// All of these are now correct as written.
<Grid.Root value={sel} valueChangeAction={setSel} sort={sort} sortChangeAction={setSort} />
<Button action={() => setPage(page + 1)}>Next</Button>
<Menu.Item action={() => setEditing(id)}>Edit details…</Menu.Item>
<Dialog.Root open={open} openChangeAction={setOpen} />
<TextField valueChangeAction={async (name) => { await api.rename(id, name); setVersion((v) => v + 1); }} />
```

What goes away from the trial's glue: the `useState` + `useOptimistic` mirror (query, selection),
`startTransition` after `await`, `setTimeout(() => startTransition(refresh))`,
`render={<button onClick>}` for an item that opens something, `queueMicrotask` for a reset, the
functional update in the pager, "never give an app-opened overlay an `openChangeAction`".

**Overlays:** `open` + one callback is enough, either one. `openChangeAction={setOpen}` now also
hears dismissals (Escape, outside press) when no `onOpenChange` is given, called urgently.
`onOpenChange={setOpen}` alone now also hears a Trigger's open. `onOpenChange` could be deprecated.

### The cases asked about

| Case | (b) |
| --- | --- |
| The app's `useOptimistic` in the sync part | Works (P1): the scope is open. Reverts when the action's promise settles. With no promise it lasts one render, which is what `useOptimistic` means. |
| `addTransitionType` in the action | No error. It has no effect on an urgent update. In an async action call it after the first `await` inside `startTransition`, or use the component's `transition` prop. |
| The library's built-in view transitions (`transition` props) | Keep working: the content is a deferred render. 2075 browser tests, see 6. |
| The app's own `<ViewTransition>` around state set in a sync action | **No longer animates** (the update is urgent). It animates again when read through `useDeferredValue`, or set in the app's own `startTransition` (which accepts being held). |
| Suspense outside the component | **Trap T1, section 4.** |
| `async` action with `setState` before the first `await` | Urgent. The promise makes the component pending until the next microtask at least; measured, no flicker. |
| State set after an `await` | An ordinary update. No `startTransition` needed, no fallback risk beyond T1. |
| "Refetch after save" | `setVersion(v => v + 1)` after the `await`; with T1's rule the old rows stay and focus stays (trial item 25). |
| A load started while another save is pending | Starts at once (feedback at 0.7 s instead of 3.4 s in slow mode). |
| Opening an overlay from `Menu.Item action` | At once: 1.1 s instead of 3.4 s with a 3 s save pending. |
| Server Functions | Return a promise: the awaited path, unchanged. |
| Veto | Controlled: do not set the state; the value stays. `details.reject()` works in both paths. |
| Rollback | Async: as today. Sync throw: rolled back and reported (item 1). |
| `event.preventDefault()` | Not part of this. The action now runs inside the event, so a later design could let a sync action refuse the native default; today that is impossible. |
| A `useActionState` dispatch passed directly as an action (`valueChangeAction={dispatch}`) | **Breaks (P4).** It must go to `Form.Root action` (which stays in a transition) or be wrapped in the app's `startTransition`. Rare; needs a development error. |

### (a) as prototyped: `onXChange` next to `xChangeAction`

```tsx
<Grid.Root value={sel} onValueChange={setSel} sort={sort} onSortChange={setSort} />
<Menu.Item render={<button onClick={() => setEditing(id)} />}>Edit details…</Menu.Item>
<Combobox.Root valueChangeAction={pick} /> // sometimes awaits a create, sometimes only sets state
```

Honest comparison:

| | (a) handlers | (b) adaptive |
| --- | --- | --- |
| New things to learn | A second prop on about 20 state owners, `onClick` on pure triggers, and the rule that decides between them: "UI state in the handler, saves in the action; state set in an action waits for every save" | none; one rule fewer than today |
| The wrong choice | Still silent: `xChangeAction={setX}` works in every demo and is held under load | none to make |
| An action that sometimes awaits (Combobox pick that creates on the server, else filters) | Cannot be expressed: the filter chip waits for the table (trial item 17 stays broken, measured 1.5 s) | Works (0.3 s) |
| State set after an `await` in an action | Still a held transition update; "`startTransition` after `await`" rules stay | ordinary update |
| T1 (fallback over shown content) | Same | Same |
| The app's `<ViewTransition>` on such state | Lost in handlers, kept in actions | Lost for sync actions |
| Risk | Low: purely additive | Changes what every existing sync action does; one React edge (P4) |
| Vision | Principle 3 ("no `onClick`-style handlers") is given up for the common case | Principle 2 is reworded |

### Variants considered and dropped

- Detect `async` functions by type: a heuristic; a sync function that returns a promise differs.
- Urgent only while something else is pending: a hidden mode; the behaviour would differ under load.
- Track the promise outside React's scope: breaks the app's `useOptimistic`; forms still hold.
- Wrap every library region's children in `useDeferredValue`: breaks controlled text inputs inside.

## 4. What gets worse under both (a) and (b), and what is left to learn

**T1. State that loading content reads directly now shows the Suspense fallback on every change.**
Today `sortChangeAction={setSort}` keeps the old rows while idle, because the update is a
transition (trial items 6, 7: good by default). Under (a) or (b) the update is urgent, so a table
that reads `sort` directly falls back to "Loading assets…" on every sort, folder, view, tag and page
change (measured in both browsers). The one rule that remains:

```tsx
const shown = useDeferredValue(query); // what loads reads this; labels and arrows read `query`
<Rows query={shown} />
```

In the trial that is three `useDeferredValue` lines plus passing `shown` down (about 25 lines
touched). It replaces both `useOptimistic` mirrors and every `startTransition`. It is React's own
answer and React Compiler removes the `useMemo`. But it is a rule, and forgetting it is visible at
once (a fallback), which is better than today's failure (silent until two things overlap). The
library should add a development warning when a `Status` / fallback replaces content that was
shown. I do not see a way for a headless library to remove this rule: the app owns the state and the
Suspense boundary.

**T2. The table loses `data-pending` during a load a sync action started.** `Grid.Table` had
`data-pending` for the whole sort load; now for about 25 ms. The app needs
`data-stale={query !== shown}` (one line), or the "Later" item 6 mechanism. Under this proposal item
6 stops being optional. A sketch: a Root can detect that a deferred render of its subtree is in
flight (`useDeferredValue` of a marker) and expose it; risk of an attribute blink, not prototyped.

**T3. Deferred renders commit together.** A Combobox pick that also changes a filter kept its list
open until the table had loaded (the popup's close was in the same deferred render as the table's
load). The prototype makes every overlay close urgent, which fixes it (1.1 s instead of 3.4 s) and
**costs the close view transition** (29 more browser tests fail). Proposed final rule: a close is
deferred only when the Popup has a `transition`; not prototyped.

**T4. `useActionState` dispatch as an action** (P4): development error needed.

**T5. The app's own `<ViewTransition>`** around state set in a sync action: see the table in 3.

## 5. Item 3: no double submit by default

```tsx
<Form.Root action={save}><Form.Submit>Save</Form.Submit></Form.Root>   // one save per pending run
<Button action={save}>Save</Button>                                    // one save per pending run
<Button action={enqueue} whilePending="run">Add job</Button>           // the opt-out
<Form.Root action={send} whilePending="run" />                         // the opt-out
```

- `Button` default `whilePending` becomes `"ignore"` (as `AlertDialog.Action` and `Menu.Item`
  already are). The button stays focusable (`aria-disabled`, not `disabled`), so "Later" item 4
  holds.
- `Form.Root` gets `whilePending`, default `"ignore"`: a submit while one is pending is cancelled,
  whichever way it arrives (second click, Enter in a field, `requestSubmit`). `Dialog.Form` and
  `Drawer.Form` inherit it. The guard lasts until the form's status settles, not until `action()`
  returns (a `useActionState` dispatch returns at once; the first prototype missed this and saved
  twice).
- Under (b) a synchronous action is never pending, so a counter with `action={() => setN(n + 1)}`
  needs nothing. Only an async queue needs `whilePending="run"`.
- Measured: double click on the Drawer's Save: 2 saves before, 1 after, Chromium and Firefox.

## 6. Evaluation

### (i) Trial app, 26 interactions (25 tuned + 1 unsolved), Chromium and Firefox

Variants: **b** = phase 1 unchanged. **b1** = b + `ActionErrorProvider` with a toast +
`useDeferredValue` for the query and two versions (diff:
`memo/architect/329-proto/phase1-to-b1.diff` on the branch). **a** = mechanical rename to handlers
(`phase1-to-a.diff`). **a1** = a + the same additions. Y = good, n = not, h = half.

| # | Interaction | before | b | b1 | a | a1 |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | The table shows it is about to change | n | n (fallback) | n (needs T2 line) | n | n |
| 9 | "N selected", bulk buttons follow the tick (2.7 s late under a save) | n | Y | Y | Y | Y |
| 10 | Tick rows while a sort loads | n | n (fallback) | Y | n | Y |
| 11 | Pager label follows the press | n | n (fallback) | Y | n | Y |
| 12 | Next three times: three pages | n | Y | Y | Y | Y |
| 14 | Search as you type, no fallback | n | n | Y | n | Y |
| 17 | Picked filter shows as a chip at once | n | Y | Y | n | n |
| 19 | Create a tag: no flash, no raw id | n | n | h (no flash; raw id is the app's) | n | h |
| 25 | After a save the list reloads without fallback, focus kept | n | n | Y | n | Y |
| 26 | Rename fails | n | h (no message) | Y | h | Y |
| 29 | Menu item opens the Drawer while a save is pending | n | Y | Y | Y | Y |
| 32 | Delete / move / tag fails | n | h | Y | h | Y |
| 34 | Bulk delete fails | n | h | Y | h | Y |
| 38 | Undo fails | n | h | Y | h | Y |
| 44 | Double click on Save | n | Y | Y | Y | Y |
| 51 | A load started while a save is pending | n | h (starts at once, with fallback) | h (label at once; rows come when the app's refetch after the save has loaded) | h | h |
| 13, 16, 18, 23, 28, 30, 35, 39, 41, 50 | focus, Combobox modes, toast queue, Tabs, Drawer exit, log redaction | n | n | n | n | n |

Counts of 26: **before 0; b 5 good + 5 half; b1 13 good + 2 half; a 4 good + 5 half; a1 12 good +
2 half.** The phase 3 tuning reached these with 6 error handlers and 11 pieces of transition glue,
each of them easy to get wrong.

Regressions among the 25 that were good by default: **6 and 7 (Grid sort) and 21 (saved views)** show
the fallback in b and a (T1); in b1 and a1 they are good again except `data-pending` on the table
(T2). No other regression seen in the scripts (overlays, forms, drawer, toasts, tree, tabs behaved
the same; the same script steps passed and failed before and after).

Timings, slow mode (3 s save pending), Chromium (Firefox agrees within noise):

| | before | b | b1 |
| --- | --- | --- | --- |
| "2 selected" after two ticks | 3.4 s | 1.1 s | 1.3 s |
| Delete dialog open | never in the script window | 1.6 s | 1.8 s |
| Drawer open from the menu item | 3.4 s | 1.1 s | 1.3 s |
| Pager label after Next | 6.6 s | 6.4 s (fallback from 0.7 s) | 0.85 s |
| Chip after a Combobox pick | 3.4 s | 0.85 s | 1.1 s |

(The offsets include about 0.7 s of script time before the action.)

### (ii) The auditor's ten common tasks, smallest natural code

| Task | today | (b) + items 1, 3 | (a) + items 1, 3 |
| --- | --- | --- | --- |
| 1 Toggle that saves | failure removes the app | good; failure rolls back and is reported | same |
| 2 Tabs with loaded content | held once controlled | never held; a controlled tab needs nothing for the Panels (their content is deferred by the library); content elsewhere that loads from the tab state needs T1's rule | good with `onValueChange` |
| 3 Dialog with a save form | double submit, failure removes the app | one save; failure keeps the dialog and the values | same |
| 4 Confirm delete | failure removes the app | dialog stays open for a retry | same |
| 5 Menu action | an item that opens something is held | good | good only with `render` + `onClick` |
| 6 Combobox, server search | Enter picks nothing | unchanged (Later 7) | unchanged |
| 7 Filter list | list waits for unrelated saves | never waits; a list that loads needs `useDeferredValue` (T1) | same, with `onCheckedChange` |
| 8 Sortable, selectable table | sort is held; bulk action can read wrong rows | selection is the state at once; rows need `useDeferredValue` (T1) | same, with two handlers |
| 9 Drawer edit form | as 3 | as 3 | as 3 |
| 10 Toast with Undo | failure removes the app | toast stays, error reported | same |

### (iii) Existing tests against the prototype (b)

Tests were not updated. jsdom needs per-file isolation for this run (`FUNSTACK_ISOLATE=1`), because
a failing test that leaves a promise open holds the next file's transitions.

- **jsdom: 389 of 9792 fail.** By test title: 228 assert that a rejection reaches the Error Boundary
  (item 1, intended); 81 other rejection / `reject()` / `keepDraft` semantics (item 1, intended;
  includes "a synchronous throw is treated like a rejection" rows that now report); 25
  `whilePending` default and form resubmission (item 3, intended); 46 expect a sync action to be
  pending, optimistic or inside a transition (item 2, intended); 6 overlay facts now told to
  `openChangeAction` (intended; the HoverCard rows need a look: its action hears the focus-return
  close twice); 3 other (Button rows of the same kinds). I sampled each group; I did not read all
  389.
- **Browser, Chromium: 46 of 2075 fail as committed; 16 with the close deferred** (T3). The 16: 5
  latest-intent rows that assert the old hold, 4 Button default rows, 2 HoverCard, 2 field rollback
  rows that expect the boundary, 1 Combobox, 1 form reset refusal, 1 Tree hydration row (not
  analysed). Firefox and WebKit not run.
- `tsc` passes for `packages/ui`; `pnpm lint` passes with warnings. `format:check` and `build` of the other packages were not run.

### (iv) The whole rule set for actions, for a newcomer

**(b), recommended (about 150 words):**

> 1. A prop named `action` or `fooAction` is called when the user acts. Do anything in it: set
>    state, or `await` a save.
> 2. If it returns nothing, your state updates apply at once. If it returns a promise, the component
>    shows the new value and `data-pending` until the promise settles.
> 3. If it throws or rejects, the component goes back to the last saved value, stays open, and keeps
>    what was typed. The error goes to `<ActionErrorProvider onError>`: put one at the root and show
>    a toast there. Call `details.reject()` to refuse a change without an error.
> 4. A button or form does not run again while its action is pending. `whilePending="run"` allows
>    it.
> 5. Content that loads data should read the state it depends on through `useDeferredValue`, so the
>    old content stays visible while the new loads.
> 6. Give a `useActionState` dispatch to a form, not to another action prop.

**(a) (about 175 words):**

> 1. Every change has two props. `onFooChange` is called at once: set state that only your UI reads
>    there. `fooChangeAction` runs in a transition and is awaited: put a save there. Buttons and
>    menu items: `onClick` and `action` in the same way.
> 2. Do not set UI state in an action: a transition waits for every save that is pending anywhere
>    in the app. After an `await` in an action, set state inside `startTransition`, and expect it to
>    wait too.
> 3. An action that sometimes saves and sometimes only sets state needs both props, or
>    `useOptimistic`.
> 4. While an action is pending the component shows the new value and `data-pending`.
> 5. If an action throws or rejects, the component goes back to the last saved value, stays open and
>    keeps what was typed; the error goes to `<ActionErrorProvider onError>`. `details.reject()`
>    refuses without an error.
> 6. A button or form does not run again while pending; `whilePending="run"` allows it.
> 7. Content that loads data reads its state through `useDeferredValue`.

### (v) Consistency and migration

(b) is one change in three internal hooks (`useControllableAction`, `useActionTrigger`,
`useOverlayRoot`) and reaches every component; wrappers that were `async` for convenience had to
become synchronous (`chainAction`; Combobox, Menu radio / checkbox items, step commit), and any
remaining one silently turns a sync action into a pending one, so a test must guard it. Text
handlers (`onInputValueChange`, `onValueChange` of text fields) stay facts; they could be renamed
later but nothing requires it.

Migration for apps: code written for today keeps working. `useOptimistic` mirrors and
`startTransition` after `await` are now unnecessary but harmless. What changes visibly: (1) T1, a
fallback where a sync action's state feeds loading content; (2) an app that relied on the Error
Boundary for failed actions now gets `reportError` and a rollback; (3) a Button that was meant to
run twice while pending needs `whilePending="run"`; (4) `openChangeAction` hears dismissals when
there is no `onOpenChange`.

## 7. The "Later" items: conflicts

- 4 (a focused button that becomes disabled keeps focus): no conflict; item 3 uses `aria-disabled`.
- 5 (toasts): errors now go to toasts by the recommended one-liner, so F 19 (a never-expiring toast
  starves the queue) becomes more urgent; error toasts must pass the limit.
- 6 (a region looks busy for another component's action): **becomes required** (T2), and its
  mechanism cannot be "the transition is pending" any more.
- 7: skipping the commit for an invalid value is independent. "A development message when a change
  is held" is mostly unnecessary under (b); replace it with the T1 and T4 messages. The JS-free mode
  switch is independent. The add-to-list Combobox should also keep the typed text when the create
  fails. Props that could go: `onOpenChange`; fewer uses of `details.reject()` / `keepDraft()`.

## 8. React limits worth reporting (by a human, not filed)

1. Every transition started while any async action is pending is held until all of them settle,
   app-wide. There is no way to start a transition that is independent of an unrelated action. This
   is the cause of this whole issue.
2. There is no supported way to run a function inside an async action scope but outside a
   transition; the prototype relies on "open a scope, then call outside it" (P1), which works in
   19.3.1 and is not documented.
3. A `useActionState` action that throws is rethrown in render; a library that calls it cannot
   catch it. Its dispatch must be called inside a transition (P4).
4. Deferred renders (`useDeferredValue`) commit together: an unrelated deferred value that suspends
   delays the others (T3).

## 9. Proposed vision wording (not applied)

**Principle 2, new title "Never blocking by default":**

> A user's action shows its result at once and never waits for unrelated work. The library's own
> content is rendered so that it never blocks input and never replaces visible content with a
> fallback, and a change that is being saved is shown optimistically with pending state. The library
> does not turn the app's state updates into transitions: in React a transition waits for every
> action pending anywhere in the app, so "everything is a transition" makes unrelated things wait.
> State an app sets in an action is an ordinary update; content that loads reads it through
> `useDeferredValue`.

**Principle 3, changed sentences:**

> Interactive props are named `action` or `fooAction`. The component calls the action in the event.
> If it returns a promise, the component awaits it in a transition with pending and optimistic
> state; if not, the change is applied at once. A rejection or a throw rolls the change back, keeps
> the surrounding UI (the open menu or dialog, the typed text), and is reported to the app's
> `ActionErrorProvider`; it does not reach an Error Boundary unless the app asks for that.

and add to Consequences: "A trigger does not run its action again while it is pending, unless asked
to."

This is a bet: if React later makes transitions independent of unrelated actions (limit 1),
"transition by default" would be the better default again, and (b) could go back to it without an
API change, because the prop stays the same. That reversibility is an argument for (b) over (a):
(a) would leave 20 handler props behind.

## 10. Breaking changes if adopted

1. A rejected or throwing action no longer reaches an Error Boundary (unless `onError` throws).
2. TextField / NumberField keep the draft on a rejection.
3. A sync action's state updates are urgent: possible fallback (T1); `data-pending` no longer shown
   for it; the app's own view transitions on that state do not run.
4. `Button` default `whilePending="ignore"`; `Form.Root` ignores a submit while pending.
5. `openChangeAction` hears dismissals when there is no `onOpenChange`; `onOpenChange` alone hears a
   Trigger's open. The "controlled Root without `openChangeAction`" development error goes away.
6. `Dialog.Form` / `Drawer.Form` with a function `action` are a `Form.Root`.
7. A `useActionState` dispatch passed directly to a non-form action prop no longer works.

## 11. Questions for the user

1. Accept (b), with principle 2 reworded and one remaining rule (`useDeferredValue` for content that
   loads)? Or (a), which keeps principle 2 and gives up "no handlers"?
2. Is the remaining rule acceptable as React's own, with a development warning, or must the library
   remove it too (I found no way)?
3. No provider: `reportError` plus a development warning (proposed), or keep throwing to the
   boundary until a provider is added?
4. Keep the typed text by default when a field's save fails (proposed)?
5. Overlay close: urgent unless the Popup has a `transition` (proposed), or always deferred (keeps
   every close animation, and a close can wait for a load started by the same event)?
6. Deprecate `onOpenChange` now that `openChangeAction` is enough?
7. Make "Later" item 6 (a region looks busy) part of this round, since T2 needs it?
8. One provider for errors and the event log, or two?

## 12. Prototype state

Branch `proto/329`. Option (a) is behind a global switch (`globalThis.__FSUI_329__ = "a"` and a
`handler(fn)` tag from `@funstack/ui/action-error`), only so one build could run both; that is not
a proposed API. Not done in the prototype: T1 / T4 development messages, the T3 final rule, test
updates, docs, the `design/` rules. Trial scripts and diffs: `memo/architect/329-proto/` on the
branch.
