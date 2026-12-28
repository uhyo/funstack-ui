# FUNSTACK UI 0.1.0-beta.26 against its own vision

Audit of 2026-12-28. Read-only: nothing in the repo was changed. The scratch worktree is removed.

**How to read the evidence.** "Measured" means I ran it in this audit, in headless Chromium, with a
development build and real timers, outside `act`. "Read" means
it comes from the types, docs, design files or an earlier trial report. "Judged" is my opinion.
Firefox was not run. WebKit cannot run here. The test files are kept in
`/tmp/claude-1000/-home-uhyo-repos-funstack-ui/01b83cbb-97d7-446d-9d05-aa3c71dd9753/scratchpad/av/`
(`zz-audit`, `zz-proto` and `zz-three`, all `.browser.test.tsx`).

## Answer

**Partly.** One uncontrolled component whose save succeeds has excellent async UX with no tuning props.
The vision stops holding by default when a save fails, when a component is controlled, or when two
things happen at once, and most real apps have all three.

**The problem is not the number of props. It is the number of rules.** There are few tuning props, and
fewer than in the libraries I compared. But *whether* you pass an action prop, `onOpenChange`, `open`
or `defaultOpen` silently selects a different timing mode. That is behaviour tuning too, and no prop
inventory shows it.

| | alpha.31 | beta.26 |
| --- | --- | --- |
| Tuning props (part and prop pairs, not experimental) | 84 | 94 |
| Different tuning prop names | 29 | 34 |
| Skill, whole file | 2,194 words | 5,673 words |
| "Things agents get wrong" | 20 items, 845 words | 24 items, 2,231 words |
| Item 3 alone ("a pending save holds every transition") | 145 words | 852 words |

---

## 1. Prop inventory

Method: a script read the exported `*Props` types from the built declarations with the TypeScript
checker. It counts props the library declares, not inherited DOM attributes. Unions such as
`Combobox.Root` count once. My classification of borderline names is a judgement.

| Class | Count | Contents |
| --- | --- | --- |
| Generic (`className`, `style`, `children`, `render`, `ref`) | 721 | the same five on nearly every part |
| Content and semantics | 226 | `value` of an item, `name`, `label`, `disabled`, `min`, `side`, ... |
| State | 70 | `x`, `defaultX`, `errors`, `sort`, ... |
| Action or handler | 61 | 9 of them are the `onOpenChange` half of an overlay pair |
| **Behaviour tuning** | **94** | 34 names, below |
| Experimental flags | 13 | 6 names |

There are 196 exported props types. Without the generic five, that is 464 props. `toast()` adds three tuning options
(`duration`, `priority`, `announce`). The full table for every part is in Appendix A.

### Every tuning prop

"Who" and "best default?" are judgements.

| Prop | On | Default | Who changes it, how often | Best default for most apps? |
| --- | --- | --- | --- | --- |
| `transition` | 16 parts | none | anyone who wants a view transition; often | Safe, but "built in" is then not visible by default (section 5) |
| `keepMounted` | 11 content parts | `false` | apps keeping form or scroll state; sometimes | Yes |
| `loop` | 10 roots | `true` for Tabs, Menu, Menubar, Toolbar, ToggleGroup, Accordion; `false` for Listbox, Combobox, MultiSelect, Tree | almost nobody | Yes. The largest group that nobody needs |
| `whilePending` | 9 parts | `"ignore"`, but **`"run"` on Button** | every Save, Pay and Delete Button; very often | **No on Button** (measured: 2 saves) |
| `closeOnActivate` | 5 parts | `true` on items, `false` on checkbox and radio items | menus with a single choice; sometimes | Mostly. Two trials called the radio default a nit |
| `initialFocus` | 4 popups | platform's choice; Cancel in AlertDialog | long dialogs; sometimes | Yes |
| `closeOnSettle` | 3 Forms | `true` | multi-step dialogs; rarely | Yes |
| `delay`, `closeDelay` | Tooltip, HoverCard, Menu | 250/150, 600/300, 100/150 | rarely | Yes |
| `lightDismiss` | Dialog, Drawer | `false`; the Root's `modal` for Drawer | often for Dialog | Defensible: a stray click does not lose a form |
| `modal` | Dialog, Drawer | `true` | rarely | Yes |
| `swipeDismiss` | Drawer | `true` | rarely | Yes |
| `autoReset` | Form | `true` | edit forms; sometimes | Yes |
| `autoHighlight` | Combobox | `false` | nearly every search combobox; often | **Doubtful** (measured: type, Enter, nothing picked). Base UI has the same prop |
| `openOnClick` | Combobox | `false` | sometimes | Judged acceptable |
| `activationMode` | Tabs | `"automatic"` | tabs whose action is slow; sometimes | Yes |
| `cellNavigation` | Grid | `false` | rarely | Yes |
| `deselectable` | ToggleGroup | `true` | "exactly one" groups; often in that mode | Doubtful for alignment-style groups |
| `focusableWhenDisabled` | Button | `false` | rarely | Yes |
| `limit`, `duration`, `hotkey` | Toast.Viewport | 3, 5000, F8 | once per app | Yes, though the limit can hide an Undo (trial 7) |
| `announce` (3), `announceRemoved` (2), `announceSort` (1) | Combobox, NumberField, Toast, TagGroup, Grid | English text, or none for sort | every non-English app | Unavoidable without a locale layer |
| `stepOnWheel` | NumberField | `false` | rarely | Yes |
| `minStepsBetweenThumbs` | Slider | 0 | rarely | Yes |
| `firstDirection` | Grid.SortTrigger | ascending | rarely | Yes |
| `submitOnComplete` | OTPField | `false` | sometimes | Yes |
| `editableTargets`, `longPressDelay` | Menu.ContextTrigger | native, 500 | almost nobody | Yes |
| `fallback` | Toast.Root | `null` | almost nobody | Yes |
| `inlineStyles` | CSPProvider | `"always"` | every strict-CSP app; once | No when a `nonce` is given (judged) |
| `typedValues` | EventLogProvider | `false` | rarely | Yes. A privacy default worth keeping |
| `experimental_focusGroup` (4), `_closedBy` (2), `_hint` (2), `_interestFor` (2), `_interpolateSize` (2), `_webOTP` (1) | | `false` | nobody needs them for good UX | `_closedBy` is documented as behaving the same as the default |

Dead weight found: `Menu.SubmenuTrigger` exposes `whilePending` although it has no `action`, so it has
nothing to act on. Combobox and Listbox still have the deprecated `multiple`.

### Compared with other libraries

I ran a similar script over `radix-ui` 1.10.1, `@base-ui/react` 1.10.0 and `react-aria-components`
1.23.0. The counts are different names for the whole component; the choice of which names are tuning
is mine.

| Component | FUNSTACK UI | Radix | Base UI | React Aria |
| --- | --- | --- | --- | --- |
| Dialog | **7** (+1 experimental) | 9 | 8 | 6 (+3 unstable) |
| Menu, behaviour | **7** (+1 experimental) | 8 | 13 | not counted |
| Menu, placement beyond side and align | **0** (CSS does it) | 10 | 10 | not counted |
| Combobox, behaviour | **7** | no such component | 15 | 5 on the Root, plus its Popover |

So the prop surface is competitive or better. The libraries I compared have no rule like "omit this
callback or the popup may wait for an unrelated network request".

---

## 2. Subtle combinations

"Silent" means no development message in the case I ran or in the documented behaviour. Frequencies
are judged.

### A. Two things happen at once

The base fact: React holds every transition in the app until every pending async action settles. The
library opts its components in by awaiting the action inside a transition.

Measured, from click to visible change, idle and with an unrelated 1.2 s save pending:

| Written the documented way | Idle | Save pending | Message |
| --- | --- | --- | --- |
| Popover, uncontrolled | 24 ms | 17 ms | - |
| **Popover, `open` + `openChangeAction` + `onOpenChange`** | 11 ms | **1158 ms** | none |
| **Dialog, the same three props** | 14 ms | **1156 ms** | none |
| Tabs, uncontrolled | 10 ms | 20 ms | - |
| **Tabs, `value` + `valueChangeAction={setTab}`** | 21 ms | **1160 ms** | none |
| **Filter checkbox, `checkedChangeAction={setOn}`** (the filtered list) | 18 ms | **1160 ms** | none |
| **Grid, `sortChangeAction={setSort}`** (the sorted rows) | 16 ms | **1156 ms** | none |
| **`Menu.Item action={() => setConfirming(true)}`** | 79 ms | **1166 ms** | none |

| # | Combination or rule | How often | What goes wrong when missed | Silent? |
| --- | --- | --- | --- | --- |
| A1 | A controlled overlay with a Trigger takes three props, and that shape waits for unrelated saves. **Top rule 4 of the skill prescribes it** | very often | the popup opens a second late | yes |
| A2 | Omit an action prop unless needed, because even a synchronous one makes the part wait | very often | the same; it was found by adding a logger in trial 9 | yes |
| A3 | Local state set in an action also needs `useOptimistic`, with both set | often (selection, filters) | **a wrong action.** Measured: 2 rows ticked, the button read "Delete 0" | yes |
| A4 | Open, close or navigate from an item through `render={<button onClick>}` or `queueMicrotask`, not through `action` | often | the dialog or navigation is a second late. Two of the library's own recipes had this mistake (trial 8) | yes |
| A5 | Start a refetch in `setTimeout` after the action | often | held UI also waits for the refetch | yes |
| A6 | `void save()` when the UI need not wait | often | popups wait. The fix gives up pending state and rollback, the main benefit | yes |
| A7 | `data-pending` does not end with its own save | whenever saves overlap | Measured: a 200 ms save still showed pending more than 430 ms later because an unrelated 1.5 s save was running | yes |
| A8 | Combobox with `valueChangeAction` must not have `openChangeAction` | sometimes | Measured: the list closes in 18 ms without it, 1212 ms with it | yes |

### B. A save fails

| # | Combination or rule | How often | What goes wrong when missed | Silent? |
| --- | --- | --- | --- | --- |
| B1 | Every awaited action needs an Error Boundary, or `try` / `catch` / `details.reject()` | **every save** | Measured with Toggle, Button, Menu.Item, AlertDialog.Action, Dialog.Form, TextField and a toast's Undo: **the whole app disappears** when there is no boundary | React's generic advice only, after the crash |
| B2 | A boundary must go around the right part | often | around a toast Viewport it removes every toast; around a field it removes the field and its text (field: measured) | yes |
| B3 | A caught error counts as success, so call `details.reject()` | every handled failure | Measured: an uncontrolled Toggle shows **pressed** after a failed save. A controlled one is correct | yes |
| B4 | TextField and NumberField use `keepDraft()` instead of `reject()` | every inline edit | the user's text is lost | yes |
| B5 | Check `details.valid` first | every inline save with validation | the invalid value is saved | yes |
| B6 | A request failure goes to `error`, a wrong value to `errors` | most forms | Save does nothing on retry (trial 1) | yes |

### C. State, timing and modes

| # | Combination or rule | How often | What goes wrong when missed | Silent? |
| --- | --- | --- | --- | --- |
| C1 | `whilePending="ignore"` on a Save Button | very often | Measured: a double click saves twice. `Form.Submit`, and a submit button in `Dialog.Form`, also save twice, and **`Form.Submit` has no such prop** | yes |
| C2 | `startTransition` after `await`, but not for progress steps, and `useOptimistic` before the first `await` | very often | Mixed. In a simple controlled Toggle, leaving it out had **no visible effect** (measured). Following it for progress freezes the bar (trial 6) | yes |
| C3 | JS-free or library mode is selected by the presence of `open`, `defaultOpen`, `openChangeAction` or `onOpenChange`, so `defaultOpen={false}` is a mode switch | very often. 9 docs examples use it | Measured for Dialog and Drawer: in the bare form, suspending content in a **closed** popup replaced the page with its fallback on load, and Cancel then reopen kept the abandoned text | mostly yes. `transition` and `keepMounted={false}` do warn |
| C4 | `useActionState` goes inside the Popup, and only works that way in library mode | most dialogs with server errors | stale errors on the next open (trial 1) | yes |
| C5 | `openChangeAction` without `onOpenChange`, or the reverse | often | reopens after Escape, or the Trigger does nothing | **no, both have good messages** (measured) |
| C6 | `onOpenChange` sets state directly, never in a transition or after `await` | sometimes | the popup flashes back | yes |
| C7 | A string `transition` for the part's own changes, a type map ending in `default: "none"` plus `addTransitionType` for controlled ones | every animated controlled popup | no animation, or page-wide view transitions that swallow clicks and keys (trial 6; React's behaviour) | yes |
| C8 | Adding `transition` makes a closed popup's `ref` null in mount effects | rarely | a crash or missed setup | yes |
| C9 | Tag picker: `selectionMode="multiple"` + `allowCustomValue` needs `autoHighlight` | every tag picker | "ja" is added instead of "Java" | yes |
| C10 | Menu checkbox and radio items: control them or set `keepMounted` | often | the choice is lost when the menu closes | yes |
| C11 | Chips and `MultiSelect.Value` need your own labels for preselected values | every edit form | raw ids on first paint | yes |
| C12 | "Create new" option: set `value` and `inputValue` in one update | sometimes | an empty field | yes |
| C13 | `added` / `removed`, not `next`, for sets of values | often | overlapping saves overwrite each other | yes |
| C14 | Strict CSP: `nonce` + `inlineStyles` + a framework-specific nonce shape | strict-CSP apps, once | blocked styles | browser console |
| C15 | No `display` on a Popup class; no Popup in a `<p>`; Vite `optimizeDeps` | often | a visible closed popup, a hydration error, two Reacts | **no, there are messages** |

That is 29 combinations, and 26 of them are silent in whole or in part. The messages that exist are
good. They cover misuse of the markup, not the async rules, which are the hard ones.

---

## 3. The common path

"Good" describes the smallest natural code as written.

| Task | Smallest natural code | Good as written? | What must be added |
| --- | --- | --- | --- |
| 1. Toggle that saves | `<Toggle pressedChangeAction={save}>` | **Success: excellent**, instant with pending state. Failure: the app disappears (measured) | boundary, or catch + message + `reject()` |
| 2. Tabs with loaded content | `<Tabs.Root defaultValue="a">` with `<Suspense>` in each Panel | **Yes** (measured). Not once the tab is in the URL or in state: held | keep it uncontrolled, or a `useOptimistic` copy |
| 3. Dialog with a save form | `<Dialog.Root>` + `<Dialog.Form action={save}>` | **Partly.** Stays open while saving, then closes. Double submit saves twice, failure removes the app, abandoned text stays | `defaultOpen={false}`, `useActionState` inside the Popup, `Form.Root errors error`, own submit guard |
| 4. Confirm delete | `<AlertDialog.Action action={del}>` with its own Trigger | **Success: excellent**, focus on Cancel, no double run. Failure: the app disappears | catch + message + `reject()` |
| 5. Menu action | `<Menu.Item action={archive}>` | **Success: good.** An item that *opens* something is held | for opening: the `render` + `onClick` form |
| 6. Combobox, server search | `<Combobox.List>{(q) => <Suspense>…</Suspense>}` | **Mostly.** Typing stays urgent and results are deferred. Enter picks nothing (measured) | `autoHighlight`; no `openChangeAction` |
| 7. Filter list | `<Checkbox checked={on} checkedChangeAction={setOn}>` | **No.** The list waits for unrelated saves (measured) | `useOptimistic` and two setters (measured: 4 ms) |
| 8. Sortable, selectable table | `<Grid.Root sort sortChangeAction={setSort} value valueChangeAction={setSel}>` | **No.** Sorting is held, and a bulk action can read the wrong rows. The library sorts nothing, so the state has to be yours | `useOptimistic` twice |
| 9. Drawer edit form | `<Drawer.Root>` + `<Drawer.Form action={save}>` | As 3. Swipe, focus and closing are good | as 3, plus the page's swipe CSS |
| 10. Toast with Undo | `toast({ title, action: { label: "Undo", action: undo } })` | **Success: excellent.** Failure: the app disappears (measured) | a boundary per toast, or `reject()` |

**Score.** Alone and with a save that succeeds, all ten are good or mostly good. With an unrelated save
pending, tasks 7 and 8 fail, task 2 fails once the tab is controlled, and task 5 fails when the item
opens something. When its own save fails, none of the tasks that save is good as written. The docs
examples reflect this: 46 of 98 use `startTransition`, 16 use an Error Boundary, and 4 use `reject()`
or `keepDraft()`.

---

## 4. Trend

From the published packages:

| | alpha.0 | alpha.10 | alpha.20 | alpha.31 | beta.5 | beta.10 | beta.15 | beta.20 | beta.26 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Props types | 25 | 106 | 136 | 158 | 158 | 158 | 160 | 174 | 196 |
| Tuning props | 20 | 55 | 80 | 84 | 85 | 85 | 85 | 87 | 94 |
| Tuning names | 10 | 23 | 27 | 29 | 30 | 30 | 30 | 30 | 34 |
| Skill, words | - | - | 2,590 | 2,194 | 3,131 | 3,758 | 4,673 | 4,998 | 5,673 |
| "Agents get wrong", words | - | - | 435 | 845 | 1,528 | 1,902 | 2,072 | 2,161 | 2,231 |
| Action props page, words | - | - | 3,129 | 5,328 | 6,263 | 7,122 | 7,481 | 7,618 | 8,397 |
| `design/conventions.md`, words | 14,095 (alpha.0) | 32,723 | 26,342 | 38,926 | | 51,025 | | 57,555 | 61,787 |

**Tuning props grew with new components, not with tuning.** From beta.0 to beta.26 the only new tuning
names are `inlineStyles`, `typedValues` and Grid's three. There has been real discipline here.

**Rules grew steadily, faster than components.** What drives them (judged from the changelog, release
notes and trial reports):

1. **React's limits**: one shared async scope, transition context lost after `await`, view transitions
   that block input. This is the largest source, and item 3 of the skill is all of it.
2. **Our choices on top of those limits**: awaiting inside React's transition, sending errors to
   boundaries, splitting `open` into a request and a fact, making presence of a prop select a mode.
   Each is reasoned, and each one turns a React limit into something the app author must know.
3. **Single trial reports.** The usual response to a finding was another sentence, exception or recipe.
   That is honest documentation, but it moves the cost to the reader.
4. **Browser limits**: Escape layers, light dismiss, event order. These cost much design text but
   little for app authors. The library absorbs them well.

The trials saw this early. Trial 1 called the wait "the biggest practical problem". Beta.5 fixed it for
uncontrolled parts, and since then the rest has been handled mostly with documentation.

---

## 5. Verdict per principle

| Principle | Verdict | Evidence |
| --- | --- | --- |
| 1. Suspense-native | **Mostly carried** | Old content stays, no fallback, also for urgent opens. The exception is the bare Dialog or Drawer (C3) |
| 2. Transition by default | **Eroded** | The good default is now the *urgent* path, reached by passing nothing. The transition path is the one that waits. The vision text already has two exceptions in it |
| 3. Action props | **Partly** | Excellent for a save that succeeds. For local state (`setTab`, `setSort`, `setOpen`) an action is the wrong tool, yet it is the only one offered. Overlays already needed a second prop |
| 4. `<ViewTransition>` built in | **Partly** | An opt-in prop on 16 parts, off by default, with 7 sub-rules in the skill. Mostly React's cost, but not "animates nicely by default" |
| 5. Modern HTML/CSS | **Carried** | No placement engine and no portals; 0 placement props against 10. The price is the JS-free mode switch |
| 6. Accessibility | **Carried** | Trial 10 found 0 axe violations in 19 popup states. No screen reader or Safari evidence in what I read |

---

## 6. Proposals, ranked

### P1. `onOpenChange` alone is enough for a controlled overlay

`<Dialog.Root open={open} onOpenChange={setOpen}>` should work with a Trigger. Today the open is dropped
with an error. When there is no `openChangeAction`, call `onOpenChange(true, details)` urgently.

- **Benefit:** three props become two, the same shape as Radix and Base UI. The held open disappears,
  and so do A1, C5, A8 and most of Top rule 4. `openChangeAction` stays for a real veto or wait.
- **Feasibility: prototyped, about 9 lines in `use-overlay-root.ts`.** With a save pending and content
  that needs 400 ms, Popover, Dialog and Menu opened in 426 to 460 ms, showed no fallback, showed
  `data-pending` meanwhile, moved focus in, and closed by part and by Escape. In the jsdom overlay
  suites 26 tests failed and 4,297 passed; every failure asserts today's "the open is dropped" rule.
- **Breaks:** `onOpenChange` can now receive `true`, so a handler that assumes "dismissed" needs a
  check. It gives the name a second meaning, which is why it was rejected earlier. But a part's close
  has already been reported there with `"activate"` since beta.6, so the purity is gone.
- **Still open:** view transition types for such an open, the event log entry, HoverCard and
  NavigationMenu in a browser.
- **Prevented by React or the browser?** No.

### P2. A failed action rolls back; it does not remove the app

By default, treat an uncaught rejection as `details.reject()` does now: roll back and keep the menu,
dialog or toast open. Report the error to one app-level handler, for example a provider where the app
shows a toast, or to `reportError` without one. An Error Boundary becomes the opt-in. For TextField and
NumberField the default is `keepDraft()`.

- **Benefit:** the largest gain for ordinary code. `action={save}` becomes safe in tasks 1, 4, 5 and
  10. B1, B2, B4 and most of B3 go away.
- **Breaks:** apps that rely on the boundary, and React's own convention for actions. A failure without
  a handler would be visible only as a rollback, so a development message is needed.
- **Feasibility:** good. The rollback path without a boundary exists. Not prototyped. Exception:
  `Dialog.Form` and `Form.Root` pass the action to React's `<form action>`, so they need separate work.
- **Prevented by React?** No, except for those forms.

### P3. No double submit by default

Make `whilePending` default to `"ignore"` on Button, as it already is on the Close parts, `Menu.Item` and
`Toast.Action`, and give `Form.Submit` the same guard.

- **Benefit:** removes C1 and item 8 of the skill.
- **Breaks:** counters and "add another" Buttons need `whilePending="run"`; queued `useActionState`
  form submissions change.
- **Feasibility:** small. **Prevented?** No.

### P4. An urgent way to control local values — needs your decision

The filter, the sort, the selection and a controlled tab have nothing to await, but the only callback
is an action, so they wait. Offer the counterpart of P1: `onValueChange`, `onCheckedChange`,
`onSortChange` and so on, called urgently, with content deferred as it already is.

- **Benefit:** one rule replaces most of item 3: **"local state: `onXChange={setX}`; a save:
  `xChangeAction={save}`".** A2, A3 and tasks 2, 7 and 8 are then good as written.
- **Breaks:** nothing in existing code, but it contradicts principle 3 as written ("not `onClick`-style
  handlers") and adds up to about 20 handler props. App content *outside* the component that suspends
  on the new value would show its fallback.
- **I recommend it**, because the wrong "Delete 0" is worse than an extra name. But it changes the
  product's identity, so it is not a refactoring.
- **Prevented by React?** React prevents fixing this inside an action. It does not prevent this.

### P5. Do not call a save with an invalid value

For TextField and NumberField first: skip `valueCommitAction` when `details.valid` is false, and keep
the draft. Removes B5. Breaks apps that save invalid text on purpose. Feasible: the draft path exists.

### P6. A development message when a change is held

Warn when a part's own action has settled, or it is only setting state, but its commit has waited more
than about 300 ms for another action. Name the part and the fix. Trial 9 asked for this; I saw no
message in any held case. It breaks nothing and is useful even if P1 and P4 are accepted.

### P7. Let `Menu.Item` and `Button` take `onClick`

It already works through `render={<button onClick>}`, which is the documented recipe. Allowing it
directly removes A4. The risk is that people put saves in it and lose pending state; a development
message can catch a returned promise.

### P8. Make the JS-free mode explicit

Choosing a mode with `defaultOpen={false}` is the least discoverable rule here. Either make library
mode the default for Dialog and Drawer with an explicit JS-free opt-in, or at least warn when a closed
JS-free popup suspends. The first is breaking and gives up "works before hydration" by default, so I
would start with the warning. Navigation drawers must keep working before hydration.

### P9. Remove what nobody needs

- `whilePending` on `Menu.SubmenuTrigger`, and the deprecated `multiple`.
- `experimental_closedBy`: use the native feature where it exists, since it behaves the same. Check
  that claim on all engines first.
- `loop` on ten roots: keep the per-component defaults, drop the prop unless a user asks.
- `inlineStyles`: consider `"after-hydration"` as the default when a `nonce` is given.
- `autoHighlight`: default to `true` for a tag picker (C9).

### Tested and not recommended

**Track the action's promise outside React's async scope**, so nothing is ever held. In a prototype an
unrelated transition committed in 8 ms, and the control itself did not flicker. But an app's own
`useOptimistic` inside the action **went back to the old value and then forward again**. The architect
had rejected this idea (#206), partly for a flicker of the control that my prototype did not show; the
conclusion still stands, for this different reason. Note what it means, though: React's shared scope is
a limit, but putting every component's action into that scope is our choice.

### Worth keeping

- **Optimistic trigger, committed content.** It is the heart of the good experience.
- **The urgent path for parts without an action.** It works exactly as promised.
- **`details.added` / `removed`** (C13). Overlapping saves really need it.
- **`error` and `errors`** (B6). They are different things to the user.
- **`keepMounted`, `initialFocus`, `closeOnSettle`, `modal`.** Real needs, good defaults.
- **CSS placement**, which saves about ten props per popup.
- **The privacy default of the event log**, and the existing development messages.
- **AlertDialog's fixed behaviour**: always modal, focus on Cancel.

If P1 to P5 were accepted, Top rules 3 and 4 and items 5 and 8 could go, items 3 and 4 would shrink to
a few lines each, and tasks 1, 4, 5, 7, 8 and 10 would be good as written. That is an estimate.

---

## 7. What was verified and what was judged

**Measured here (Chromium):** the held table, A3, A7, A8, B1 for seven parts, the field case of B2, B3,
C1, C3, C5, the simple case of C2, type then Enter, the `useOptimistic` fix, the P1 prototype with the
jsdom overlay suites, and the prototype I do not recommend.

**Counted by script:** props, versions, words, docs examples.

**Read, not re-run:** everything marked "trial", CSP, Vite, C4, C6 to C15 except where noted.

**Judged:** frequencies, "best default", what drives the trend, principle verdicts, ranking.

**Not established:** Firefox and WebKit behaviour of anything measured here; Tabs whose Suspense
boundary is above the Root (my test for it failed on its setup, so I rely on the design and trials 1
and 8); the cost of P2 to P9 beyond reading the code.


## Appendix A. Every public prop

Without `className`, `style`, `children`, `render` and `ref`. Generated from the declarations. The script puts `Tabs.Root`'s `value` under content; the totals in section 1 count it as state.

| Part | Content and semantics | State | Action or handler | Tuning | Experimental |
| --- | --- | --- | --- | --- | --- |
| AccordionItem | value, disabled | defaultOpen | - | transition | - |
| AccordionPanel | - | - | - | transition | - |
| AccordionRoot | exclusive, disabled | value, defaultValue | valueChangeAction | loop | experimental_interpolateSize |
| AccordionTrigger | - | - | - | - | - |
| AlertDialogAction | value, disabled | - | action | whilePending | - |
| AlertDialogCancel | value, disabled | - | action | whilePending | - |
| AlertDialogDescription | - | - | - | - | - |
| AlertDialogForm | method | - | action | closeOnSettle | - |
| AlertDialogPopup | - | - | - | initialFocus, keepMounted, transition | - |
| AlertDialogRoot | - | open, defaultOpen | openChangeAction, onOpenChange | - | - |
| AlertDialogTitle | - | - | - | - | - |
| AlertDialogTrigger | disabled | - | - | - | - |
| AvatarFallback | - | - | - | - | - |
| AvatarImage | src | - | - | - | - |
| AvatarRoot | alt | - | - | - | - |
| Button | type, disabled | - | action, formAction | whilePending, focusableWhenDisabled, transition | - |
| CSPProvider | nonce | - | - | inlineStyles | - |
| CheckboxGroupItem | value, disabled | - | - | - | - |
| CheckboxGroupLabel | - | - | - | - | - |
| CheckboxGroupParent | values, disabled | - | - | - | - |
| CheckboxGroupRoot | name, form, required, disabled, readOnly | value, defaultValue | valueChangeAction | - | - |
| Checkbox | disabled, readOnly, value | checked, defaultChecked, indeterminate | checkedChangeAction | - | - |
| CollapsiblePanel | - | - | - | transition | - |
| CollapsibleRoot | disabled | open, defaultOpen | openChangeAction | transition | experimental_interpolateSize |
| CollapsibleTrigger | - | - | - | - | - |
| ComboboxChip | value, label | - | - | - | - |
| ComboboxChipRemove | - | - | - | - | - |
| ComboboxChips | - | - | - | - | - |
| ComboboxClear | disabled | - | - | - | - |
| ComboboxEmpty | - | - | - | - | - |
| ComboboxGroupLabel | - | - | - | - | - |
| ComboboxGroup | - | - | - | - | - |
| ComboboxInput | required | - | - | - | - |
| ComboboxLabel | - | - | - | - | - |
| ComboboxList | - | - | - | - | - |
| ComboboxOption | value, label, disabled | - | - | - | - |
| ComboboxPopup | - | - | - | keepMounted, transition | - |
| ComboboxRoot | selectionMode, multiple, allowCustomValue, name, form, disabled, readOnly | value, defaultValue, inputValue, defaultInputValue, open, defaultOpen | valueChangeAction, onInputValueChange, openChangeAction, onOpenChange | announce, autoHighlight, openOnClick, loop, announceRemoved | - |
| ComboboxStatus | - | - | - | - | - |
| ComboboxTrigger | disabled | - | - | - | - |
| DialogClose | value, disabled | - | action | whilePending | - |
| DialogDescription | - | - | - | - | - |
| DialogForm | method | - | action | closeOnSettle | - |
| DialogPopup | - | - | - | keepMounted, initialFocus, lightDismiss, transition | experimental_closedBy |
| DialogRoot | - | open, defaultOpen | openChangeAction, onOpenChange | modal | - |
| DialogTitle | - | - | - | - | - |
| DialogTrigger | disabled | - | - | - | - |
| DrawerClose | value, disabled | - | action | whilePending | - |
| DrawerDescription | - | - | - | - | - |
| DrawerForm | method | - | action | closeOnSettle | - |
| DrawerPopup | side | - | - | swipeDismiss, lightDismiss, keepMounted, initialFocus, transition | experimental_closedBy |
| DrawerRoot | - | open, defaultOpen | openChangeAction, onOpenChange | modal | - |
| DrawerTitle | - | - | - | - | - |
| DrawerTrigger | disabled | - | - | - | - |
| EventLogProvider | id | - | onEvent | typedValues | - |
| FieldControl | id, name, disabled, required, readOnly | - | - | - | - |
| FieldDescription | - | - | - | - | - |
| FieldError | - | - | - | - | - |
| FieldLabel | - | - | - | - | - |
| FieldRoot | name, disabled, required, readOnly | - | validate | - | - |
| FormError | - | - | - | - | - |
| FormRoot | method | errors, error | action | autoReset | - |
| FormSubmit | disabled | - | - | - | - |
| GridCaption | - | - | - | - | - |
| GridCell | - | - | - | - | - |
| GridColumnHeader | column | - | - | - | - |
| GridEmpty | - | - | - | - | - |
| GridRoot | selectionMode, disabled, name, form | sort, defaultSort, value, defaultValue | sortChangeAction, valueChangeAction | cellNavigation, announceSort | - |
| GridRowHeader | - | - | - | - | - |
| GridRow | value, disabled | - | - | - | - |
| GridSection | - | - | - | - | - |
| GridSelectAll | - | - | - | - | - |
| GridSelectRow | - | - | - | - | - |
| GridSortTrigger | disabled | - | - | firstDirection | - |
| GridStatus | colSpan | - | - | - | - |
| GridTable | - | - | - | - | - |
| HoverCardPopup | side, align | - | - | keepMounted, transition | experimental_hint |
| HoverCardRoot | disabled | open, defaultOpen | openChangeAction, onOpenChange | delay, closeDelay | - |
| HoverCardTrigger | - | - | - | - | experimental_interestFor |
| ListboxEmpty | - | - | - | - | - |
| ListboxGroupLabel | - | - | - | - | - |
| ListboxGroup | - | - | - | - | - |
| ListboxLabel | - | - | - | - | - |
| ListboxList | - | - | - | - | - |
| ListboxOption | value, label, disabled | - | - | - | - |
| ListboxRoot | selectionMode, multiple, orientation, name, form, required, disabled, readOnly | value, defaultValue | valueChangeAction | loop | - |
| ListboxStatus | - | - | - | - | - |
| MenuCheckboxItem | label, disabled | checked, defaultChecked | checkedChangeAction | closeOnActivate | - |
| MenuContextTrigger | disabled | - | - | editableTargets, longPressDelay | - |
| MenuGroupLabel | - | - | - | - | - |
| MenuGroup | - | - | - | - | - |
| MenuItem | disabled, label | - | action | closeOnActivate, whilePending | - |
| MenuPopup | side, align | - | - | keepMounted, transition | experimental_focusGroup |
| MenuRadioGroup | - | value, defaultValue | valueChangeAction | - | - |
| MenuRadioItem | value, label, disabled | - | - | closeOnActivate | - |
| MenuRoot | - | open, defaultOpen | openChangeAction, onOpenChange | loop, delay, closeDelay | - |
| MenuSeparator | - | - | - | - | - |
| MenuSubmenuTrigger | label, disabled | - | - | whilePending | - |
| MenuTrigger | disabled | - | - | - | - |
| Menubar | - | - | - | loop | - |
| MeterIndicator | - | - | - | - | - |
| MeterLabel | - | - | - | - | - |
| MeterRoot | value, min, max, low, high, optimum, format, locale, getAriaValueText | - | - | - | - |
| MeterTrack | - | - | - | - | - |
| MeterValue | - | - | - | - | - |
| MultiSelectEmpty | - | - | - | - | - |
| MultiSelectGroupLabel | - | - | - | - | - |
| MultiSelectGroup | - | - | - | - | - |
| MultiSelectLabel | - | - | - | - | - |
| MultiSelectList | - | - | - | - | - |
| MultiSelectOption | value, label, disabled | - | - | - | - |
| MultiSelectPopup | - | - | - | keepMounted, transition | - |
| MultiSelectRoot | name, form, required, disabled, readOnly | value, defaultValue, open, defaultOpen | valueChangeAction, openChangeAction, onOpenChange | loop | - |
| MultiSelectStatus | - | - | - | - | - |
| MultiSelectTrigger | disabled | - | - | - | - |
| MultiSelectValue | placeholder | - | - | - | - |
| NavigationMenuItem | - | open, defaultOpen | openChangeAction, onOpenChange | - | - |
| NavigationMenuLink | - | - | - | closeOnActivate | - |
| NavigationMenuList | - | - | - | - | - |
| NavigationMenuPopup | side, align | - | - | keepMounted, transition | - |
| NavigationMenuRoot | - | - | - | - | - |
| NavigationMenuTrigger | disabled | - | - | - | - |
| NumberFieldDecrement | disabled | - | - | - | - |
| NumberFieldIncrement | disabled | - | - | - | - |
| NumberFieldInput | hiddenInputRef | - | - | - | - |
| NumberFieldLabel | - | - | - | - | - |
| NumberFieldRoot | min, max, step, largeStep, format, locale, name, form, disabled, readOnly, required | value, defaultValue | valueChangeAction, valueCommitAction | stepOnWheel, announce | - |
| OTPFieldInput | - | - | - | - | - |
| OTPFieldRoot | length, charset, name, form, required, disabled, readOnly, dir | value, defaultValue | onValueChange, completeAction | submitOnComplete | experimental_webOTP |
| OTPFieldSlot | index | - | - | - | - |
| PopoverClose | disabled | - | action | whilePending | - |
| PopoverDescription | - | - | - | - | - |
| PopoverInterestTrigger | - | - | - | - | - |
| PopoverPopup | side, align | - | - | keepMounted, initialFocus, transition | - |
| PopoverRoot | - | open, defaultOpen | openChangeAction, onOpenChange | - | - |
| PopoverTitle | - | - | - | - | - |
| PopoverTrigger | disabled | - | - | - | - |
| ProgressIndicator | - | - | - | - | - |
| ProgressLabel | - | - | - | - | - |
| ProgressRoot | value, min, max, format, locale, getAriaValueText | - | - | - | - |
| ProgressTrack | - | - | - | - | - |
| ProgressValue | - | - | - | - | - |
| RadioGroupItem | value, disabled | - | - | - | - |
| RadioGroupLabel | - | - | - | - | - |
| RadioGroupRoot | name, form, required, disabled, readOnly | value, defaultValue | valueChangeAction | - | - |
| SelectGroupLabel | - | - | - | - | - |
| SelectGroup | label, disabled | - | - | - | - |
| SelectOption | value, disabled | - | - | - | - |
| SelectRoot | disabled, readOnly | value, defaultValue | valueChangeAction | - | - |
| SelectSeparator | - | - | - | - | - |
| SelectTrigger | - | - | - | - | - |
| SelectValue | - | - | - | - | - |
| Separator | orientation, decorative | - | - | - | - |
| SliderIndicator | - | - | - | - | - |
| SliderLabel | - | - | - | - | - |
| SliderRoot | min, max, step, orientation, getAriaValueText, name, form, disabled, readOnly | value, defaultValue | valueChangeAction, valueCommitAction | minStepsBetweenThumbs | - |
| SliderThumb | index, name, form, aria-label, aria-labelledby, aria-describedby, inputRef, autoFocus | - | - | - | - |
| SliderTrack | - | - | - | - | - |
| SliderValue | index | - | - | - | - |
| Switch | disabled, readOnly, value | checked, defaultChecked | checkedChangeAction | - | - |
| TabsIndicator | - | - | - | - | - |
| TabsList | - | - | - | - | experimental_focusGroup |
| TabsPanel | value | - | - | keepMounted, transition | - |
| TabsRoot | value, orientation, disabled | defaultValue | valueChangeAction | activationMode, loop | - |
| TabsTab | value, disabled | - | - | - | - |
| TagGroupEmpty | - | - | - | - | - |
| TagGroupLabel | - | - | - | - | - |
| TagGroupList | - | - | - | - | - |
| TagGroupRemove | disabled | - | - | - | - |
| TagGroupRoot | disabled | - | removeAction | announceRemoved | - |
| TagGroupTag | value, label, disabled | - | - | - | - |
| TextField | name, disabled, readOnly, required | value, defaultValue | valueCommitAction | - | - |
| ToastAction | disabled | - | action | closeOnActivate, whilePending | - |
| ToastClose | disabled | - | - | - | - |
| ToastDescription | - | - | - | - | - |
| ToastRoot | toast | - | - | fallback | - |
| ToastTitle | - | - | - | - | - |
| ToastViewport | manager | - | - | limit, duration, hotkey, announce | - |
| ToggleGroupItem | value, disabled | - | - | - | - |
| ToggleGroupRoot | exclusive, orientation, disabled | value, defaultValue | valueChangeAction | loop, deselectable | experimental_focusGroup |
| Toggle | disabled | pressed, defaultPressed | pressedChangeAction | - | - |
| ToolbarRoot | orientation | - | - | loop | experimental_focusGroup |
| ToolbarSeparator | - | - | - | - | - |
| TooltipArrow | - | - | - | - | - |
| TooltipPopup | side, align | - | - | - | experimental_hint |
| TooltipRoot | disabled, provides | - | - | delay, closeDelay | - |
| TooltipTrigger | - | - | - | - | experimental_interestFor |
| TreeEmpty | - | - | - | - | - |
| TreeGroup | - | - | - | keepMounted, transition | - |
| TreeIndicator | - | - | - | - | - |
| TreeItem | value, branch, label, disabled | - | - | - | - |
| TreeLabel | - | - | - | - | - |
| TreeList | - | - | - | - | - |
| TreeRoot | selectionMode, disabled | open, defaultOpen, value, defaultValue | openChangeAction, valueChangeAction | loop | - |
| TreeRow | - | - | - | - | - |
| TreeStatus | - | - | - | - | - |
