# DEFAULTS.md: what was good by default in Depot, and what needed tuning

`@funstack/ui` 0.1.0-beta.26, React 19.3.1. Phase 1 (git tag `phase1`) uses only the props that say what
a thing is. Phase 3 (tag `phase3`) is the tuned app. Judged in Chromium and Firefox with the scripts in
`t/` (normal 300 to 1500 ms, slow 3 s, failures always). Numbers are from a production build.
"F n" points to a finding in FRICTION.md.

## Every interaction judged

**G** = good by default, nothing added. **T** = needed tuning. **X** = not good, and I could not fix it.

| #   | Interaction                                                                         | Default | What I saw by default                                                                         | Tuning                                                        |
| --- | ----------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1   | First load: table, tree, views                                                      | G       | Status rows, no layout jump                                                                   | –                                                             |
| 2   | Tree: open a lazily loaded branch                                                   | G       | Chevron at the press, Status row at once, children after 1.1 s                                | –                                                             |
| 3   | Tree: close, reopen, arrow keys                                                     | G       | Instant, nested open branches come back                                                       | –                                                             |
| 4   | Tree: pick a folder (row)                                                           | G       | Row selected at the press; rapid picks: last wins                                             | –                                                             |
| 5   | Folder / view / tag / page: the table shows it is about to change                   | T       | Old rows look current for up to 1.5 s (3 s slow); only the trigger is pending (F 11)          | `stale` flag from three sources + CSS                         |
| 6   | Grid: sort                                                                          | G       | Arrow at once, `data-pending`, old rows stay, no fallback                                     | –                                                             |
| 7   | Grid: three sorts within 300 ms                                                     | G       | Last wins, one settle                                                                         | –                                                             |
| 8   | Grid: tick a row, select all, Shift range                                           | G       | Box ticks at once                                                                             | –                                                             |
| 9   | "N selected" and bulk buttons follow the tick                                       | T       | 65 to 165 ms late when idle; 2.7 s late while a save is pending, Delete stays disabled (F 10) | `useOptimistic` mirror of the selection                       |
| 10  | Tick rows while a sort is loading                                                   | T       | Boxes tick, the count waits for the sort (1.6 s)                                              | same mirror                                                   |
| 11  | Pager: Next                                                                         | T       | No feedback but the button's own `data-pending`; page label changes with the rows             | optimistic page in the mirror                                 |
| 12  | Pager: Next three times fast                                                        | T       | One page forward (F 12)                                                                       | functional update                                             |
| 13  | Pager: Enter on Next up to the last page                                            | T       | Focus drops to `<body>` (F 20)                                                                | `Toolbar.Root`                                                |
| 14  | Search as you type                                                                  | T       | The table collapses to "Loading assets…" on the first key, until the result                   | `useDeferredValue` (React, no library part for it)            |
| 15  | Combobox: open, type, filter, arrow keys                                            | G       | Opens in 40 ms also while a save is pending                                                   | –                                                             |
| 16  | Combobox: type + Enter picks the match                                              | T       | Enter does nothing                                                                            | `autoHighlight`                                               |
| 17  | Combobox: the picked filter shows as a chip                                         | T       | Chip appears with the loaded table, 0.5 to 1.5 s later                                        | chips read the optimistic mirror                              |
| 18  | Combobox: field is empty after a pick                                               | T       | Keeps "draft"; after a create keeps `Create “zebra”` (F 13)                                   | `value={null}` + `inputValue` + `queueMicrotask` reset        |
| 19  | Combobox: create a tag on the server                                                | T       | Fallback flash after the create; chip shows a raw id                                          | `startTransition` after `await`, own name map                 |
| 20  | TagGroup: remove a filter, two in a row                                             | G       | Hidden at once, focus to the next Remove, then to the list                                    | –                                                             |
| 21  | Listbox of saved views: pick, typeahead, rapid picks                                | G       | Selected at the press, `data-pending`, last wins                                              | –                                                             |
| 22  | Tabs: switch, also while a save or load is pending                                  | G       | 60 ms, never held                                                                             | –                                                             |
| 23  | Tabs: come back to a panel with a draft or a pending field                          | T       | Draft and pending state are gone (F 21)                                                       | `keepMounted`, `tabIndex={-1}`                                |
| 24  | Inline rename: Enter / blur saves, Escape reverts                                   | G       | `data-pending` on the field, typing never blocked                                             | –                                                             |
| 25  | After any save: the list reloads                                                    | T       | 25 rows replaced by the fallback for 0.7 to 1.5 s, focus thrown to the table (F 9)            | refetch in `setTimeout` + `startTransition`                   |
| 26  | Rename fails                                                                        | T       | Whole app replaced by the Error Boundary (F 8)                                                | `try/catch` + toast + `details.keepDraft()` + `details.valid` |
| 27  | Row menu: open, placement, submenu with lazy folders                                | G       | 20 ms, flips at the edge, no positioning CSS                                                  | –                                                             |
| 28  | Row menu: Escape in the submenu                                                     | T       | Closes both levels, focus on the cell: library bug (F 14)                                     | `stopPropagation` on the Popup's `render` element             |
| 29  | Row menu > "Edit details…" opens the Drawer                                         | T       | Fine when idle (160 ms); 2.6 s of nothing while a save is pending (F 10)                      | `render={<button onClick/>}`, no `action`                     |
| 30  | Row menu > Move to: the menu while saving                                           | T       | Menu stays open with a pending item for the whole save (3 s slow)                             | background promise + `toast.promise`                          |
| 31  | Row menu > Delete: pending item, menu closes on success                             | G       | Second click ignored                                                                          | –                                                             |
| 32  | Delete / move / tag fails                                                           | T       | Error Boundary (F 8)                                                                          | `try/catch` + toast + `details.reject()`; menu stays open     |
| 33  | AlertDialog: open, focus, pending Action, close, double click, Escape while pending | G       | One delete, focus back on the trigger                                                         | –                                                             |
| 34  | Bulk delete fails                                                                   | T       | Error Boundary                                                                                | same triple; dialog stays open for a retry                    |
| 35  | Focus after a bulk action empties the selection                                     | T       | `<body>` (F 20)                                                                               | `Toolbar.Root`                                                |
| 36  | Bulk menus with lazily loaded items                                                 | G       | Menu opens at once with a loading line, items fill in                                         | –                                                             |
| 37  | Toast with Undo: pending, timer paused, closes on success                           | G       | –                                                                                             | –                                                             |
| 38  | Undo fails                                                                          | T       | Error Boundary                                                                                | `toast.update` + `details.reject()`                           |
| 39  | Many undo toasts                                                                    | T       | Never expire; the 4th toast and later errors wait unseen (F 19)                               | `duration: 10_000`                                            |
| 40  | Drawer: open with suspending content, focus, Escape, focus return                   | G       | Opens at once with its fallback, focus back on the row's menu button                          | –                                                             |
| 41  | Drawer: content while it slides out                                                 | T       | Empty panel for the 300 ms exit (my `open={id !== null}`)                                     | keep the id, separate `open` flag                             |
| 42  | Form: server field errors, form error, retry, focus, fresh on reopen                | G       | Everything, including the error under the MultiSelect (F 17)                                  | –                                                             |
| 43  | Form: save succeeds, Drawer closes, toast                                           | G       | –                                                                                             | –                                                             |
| 44  | Form: double click on Save                                                          | T       | Two saves (F 15)                                                                              | CSS `pointer-events: none` on the pending submit              |
| 45  | Form: Escape or Cancel while saving                                                 | G       | Closes at once, the save finishes, toast reports                                              | –                                                             |
| 46  | Tooltips: hover, focus, Escape, on a `Menu.Trigger`                                 | G       | 320 ms delay, hides when the menu opens                                                       | –                                                             |
| 47  | Keyboard: Tree, Listbox, Grid cells, Enter into a cell, F8 to the toasts            | G       | As documented                                                                                 | –                                                             |
| 48  | Reduced motion                                                                      | G       | The library adds no motion without `transition`; my CSS only                                  | –                                                             |
| 49  | Event log for analytics                                                             | G       | Row scopes, no action props                                                                   | –                                                             |
| 50  | Event log: no typed text sent                                                       | T       | `new:<typed text>` is the value of the create option                                          | redact in `onEvent`                                           |
| 51  | A load started while a save is pending (sort, folder, view, tag, Next)              | X       | Starts only when the save has settled: rows at 6.2 s, settled at 9.3 s in slow mode (F 26)    | mitigated by 5, 9, 11, 17; not solved                         |

## Counts

- 51 interactions judged: **25 good by default, 25 needed tuning, 1 not solved.**
- Good by default, by kind: everything that happens inside one component (its trigger, its pending
  mark, its popup, its focus, its keyboard, its Suspense content): 25 of 25.
- Needed tuning, by kind: a failure (4), app state another part reads (6), a refetch or a
  search load written the naive way (2), a control whose default does not fit the use (7), focus after a
  control disables itself (2), another component's pending state (1), a library bug (1), my own state
  design (1), privacy (1).
- Phase 1 to Phase 3 in `src`: about 245 lines added for tuning on a 1000-line app (`git diff phase1 phase3`).

## Every behaviour prop and piece of glue, by cause

How found: **D** docs or skill, **T** trial and error, **G** guess. "Wrong?" = can a user get it subtly wrong.

### A. A rejected action goes to the Error Boundary (6 handlers for 9 call sites)

| Added                                                                             | Where                                         | Found | Wrong?                                                                                                                                      | Could the library do it?                                                                                                                                                                             |
| --------------------------------------------------------------------------------- | --------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `try/catch` + `toast()` + `details.reject()`                                      | row Delete, bulk Delete, bulk tag, create tag | D     | Yes. Without `reject()` the menu or dialog closes and the control keeps the new value as if saved. `void save().catch(…)` rejects too late. | Yes: an app-level handler (`<ActionErrors onError>` or a provider prop) that rolls back and reports, so the Error Boundary is the fallback and not the default. Every mutation in an app wants this. |
| `try/catch` + `toast()` + `details.keepDraft(msg)` + `if (!details.valid) return` | inline rename                                 | D     | Yes: `reject()` instead of `keepDraft()` throws away what the user typed; the `valid` guard is easy to forget.                              | Same handler; `keepDraft` could be the default for a TextField whose save rejects.                                                                                                                   |
| `toast.update(details.id, …)` + `details.reject()`                                | both Undo toasts                              | D     | Yes: a caught error without `reject()` closes the toast before the message is read.                                                         | Same.                                                                                                                                                                                                |
| `toast.promise(…, { error })`                                                     | background Move                               | D     | Little.                                                                                                                                     | –                                                                                                                                                                                                    |

### B. State set in an action is a held transition update (11)

| Added                                                                | Where                                                                             | Found                             | Wrong?                                                                                                                                                                             | Could the library do it?                                                                                                                                                                                                        |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useState` + `useOptimistic` mirror, both set in one function        | the query (folder, tags, sort, page, view)                                        | D (the Checkbox example), adapted | Yes: read the optimistic value for labels and the committed one for data; a setter called after an `await` needs `startTransition` or React warns.                                 | Partly: export the mirror as a hook (`const [shown, committed, set] = useActionValue(initial)`). The rule is React's; the pattern is the library's to own, since every `xChangeAction={setState}` in the docs has this problem. |
| the same mirror                                                      | the selection                                                                     | D                                 | same                                                                                                                                                                               | same; or `Grid.Root` could expose its optimistic `value` outside the Root (it has it in `children`'s state, but the bulk bar is a sibling).                                                                                     |
| `startTransition` after `await`                                      | prune the selection after a delete; add the created tag; reset the page on search | D                                 | Yes: forget it and the update is urgent (fallback flash); it also commits in completion order.                                                                                     | No (React). A dev warning when a `Grid.Status` / `Tree.Status` fallback comes back after its content was shown would point at it.                                                                                               |
| `setTimeout(() => startTransition(refresh))` + `useTransition` flag  | the refetch after every save                                                      | D                                 | Yes: without `startTransition` the fallback flashes; without `setTimeout` everything held by the save also waits for the refetch. Two wrappers with opposite purposes on one line. | A helper (`afterAction(fn)`) would at least name it.                                                                                                                                                                            |
| `render={<button onClick/>}` and no `action`                         | "Edit details…"                                                                   | D                                 | Yes: `action={() => setOpen(true)}` works in every demo and fails only under a pending save.                                                                                       | A dev warning is hard. A `Menu.Item` prop for "opens something" (urgent) would make the right thing the obvious thing.                                                                                                          |
| `queueMicrotask(() => setText(""))`                                  | Combobox, after a pick                                                            | T                                 | Yes: a plain `setText("")` in the action is held, silently.                                                                                                                        | Yes: see D below.                                                                                                                                                                                                               |
| urgent `setText("")` after `await`, list update in `startTransition` | Combobox create                                                                   | D + T                             | Yes: order and urgency both matter.                                                                                                                                                | Yes: see D below.                                                                                                                                                                                                               |
| functional update `page + step`                                      | pager                                                                             | T                                 | Yes: `setPage(page + 1)` reads a page that is stale until the load commits.                                                                                                        | No, but worth a line next to the Button docs.                                                                                                                                                                                   |
| `open` + `onOpenChange`, no `openChangeAction`                       | Drawer the app opens                                                              | D (top rule 4)                    | Yes: adding `openChangeAction={setOpen}` looks harmless and makes Close wait for saves.                                                                                            | –                                                                                                                                                                                                                               |

### C. No part knows that another component's action is loading it (1)

| Added                                                                                            | Where          | Found | Wrong?                                                             | Could the library do it?                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------ | -------------- | ----- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stale = shown !== committed \|\| refreshing \|\| search !== deferredSearch`, `data-stale` + CSS | table scroller | G     | Yes: three sources, easy to miss one (I first had only the first). | Partly: `Grid.Table` gets `data-pending` only for the Grid's own action. A way to say "this region is pending when that transition is" (a `pending` prop, or a provider that exposes "a transition that renders me is pending") would remove the most visible gap in the defaults. |

### D. Defaults that did not fit the use (7)

| Added                                                            | Where                         | Found | Wrong?                                                     | Could the library do it?                                                                                              |
| ---------------------------------------------------------------- | ----------------------------- | ----- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `autoHighlight`                                                  | Combobox                      | D     | No.                                                        | Could be the default whenever the List filters by `query`; today Enter is a no-op.                                    |
| `value={null}` + controlled `inputValue`                         | Combobox that adds to a list  | G + T | Yes (F 24).                                                | Yes: a mode or prop for "pick is a command, clear the field", as `closeOnActivate` is for menus.                      |
| own name map for new chips                                       | TagGroup next to the Combobox | T     | Yes.                                                       | –                                                                                                                     |
| `duration: 10_000`                                               | undo toasts                   | D     | No, but the default silently starves the queue (F 19).     | Yes: let `priority: "high"` pass the limit, or count never-expiring toasts apart.                                     |
| background promise + `toast.promise`                             | Move to                       | D     | The docs list what you give up (pending, rollback, focus). | A matter of taste; the default is defensible.                                                                         |
| CSS `pointer-events: none` on `form[data-pending] [type=submit]` | Drawer form                   | D     | Keyboard Enter still submits twice.                        | Yes: `Form.Submit` could ignore a second click as `AlertDialog.Action` does (`whilePending="ignore"` as its default). |
| `keepMounted` + `tabIndex={-1}`                                  | Tabs.Panel                    | D     | No.                                                        | A dev warning when a panel with a pending or unsaved field unmounts.                                                  |

### E. Focus (2)

| Added                                  | Where    | Found | Wrong? | Could the library do it?                                                                                                                                  |
| -------------------------------------- | -------- | ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Toolbar.Root` around the bulk buttons | bulk bar | D     | No.    | Yes: a library `Button` or Trigger that becomes disabled while it has the focus could stay focusable (`aria-disabled`) everywhere, not only in a Toolbar. |
| `Toolbar.Root` around the pager        | pager    | T     | No.    | same                                                                                                                                                      |

### F. Library bug, privacy, my own design (3)

| Added                                                      | Where                | Found | Wrong?                                                       | Could the library do it?                                                                                  |
| ---------------------------------------------------------- | -------------------- | ----- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `render={<div onKeyDown={stop Escape} />}` on `Menu.Popup` | row menu in the Grid | T     | Yes: on the Trigger it would break "Escape leaves the cell". | Fix F 14.                                                                                                 |
| redact `new:` values in `onEvent`                          | event log            | D     | Yes: nothing fails if you forget.                            | The Combobox could mark a value built from the query, if the option said so (`<Combobox.Option custom>`). |
| `{ id, open }` instead of `id \| null`                     | Drawer               | T     | Common mistake in any library.                               | No.                                                                                                       |

Total: **30 additions** (6 + 11 + 1 + 7 + 2 + 3).

## Combinations that had to be right together

1. **Failure triple.** `try/catch`, a toast, and `details.reject()` before the action settles; on a
   TextField `keepDraft()` instead, behind `if (!details.valid) return`. Missing any one gives: a crash
   (no catch), a silent failure (no toast), or a control that shows unsaved data as saved (no reject).
2. **Optimistic mirror.** `useState` + `useOptimistic` + one function that sets both + labels read the
   optimistic value, data reads the committed one + `startTransition` around it after any `await`.
3. **Refetch.** `setTimeout` (so the refetch does not extend the hold) around `startTransition` (so it
   does not flash the fallback), with `useTransition` for the flag that item 5 needs.
4. **Add-to-list Combobox.** `autoHighlight` + `value={null}` + controlled `inputValue` +
   `queueMicrotask` reset on a pick + urgent reset and `startTransition` list update after a create.
5. **Stale region.** optimistic !== committed, or refetching, or the deferred search is behind.
6. **An overlay the app opens.** `open` + `onOpenChange` without `openChangeAction`, opened from a
   `render` element's `onClick` and not from an `action`, with the id kept until it has closed.
7. **A button that disables itself.** `disabled` + a `Toolbar.Root` ancestor.

## Verdict

**"Do components give nice async UX by default, or did you need subtle combinations of props everywhere?"**

Both, and the line between them is sharp.

_Inside a component, yes._ All 25 interactions that live within one component were good with nothing
added: the trigger answers in the same frame, pending is an attribute, suspending content never flashes a
fallback, the last click wins, popups place and close themselves, focus goes where it should, Chromium and
Firefox agree. Tree, Grid sort, Listbox, Tabs, Menu, AlertDialog, Toast.Action and Field/Form were right
the first time, and I spent no time on timing, flicker or focus for them. That is better than any headless
library I have used.

_Between components, no._ Every time an action did what actions in an app do (failed, set state that
another part reads, was followed by a refetch, opened something else, or loaded a region owned by
another component), the natural code was wrong: 25 of 51 interactions, 30 additions, 7 combinations.
Not props "everywhere": the tuning sits at the seams, but an admin tool is mostly seams. Two of the
defaults are bad enough to call out: a failed mutation replaces the app with the Error Boundary, and a
menu item that opens a dialog does nothing visible for the length of any pending save.

The docs are honest about all of it and name the remedy each time, and that is the problem in one
sentence: the remedies are `useOptimistic`, `startTransition`, `setTimeout`, `queueMicrotask`,
`render` + `onClick`, `details.reject()` and `keepDraft()`, each for a different case, each silently
wrong if swapped for its neighbour. A user who has not read "Pending actions hold other transitions"
ships an app that works on a fast network and stalls on a slow one.

One thing stayed wrong after tuning: a load that an action starts waits for every pending save (6 to 9 s
in slow mode), while the same load driven by `useDeferredValue` does not. Transition-by-default is the
right default for a control's own value and a costly one for navigation.

What would move the most rows from T to G: (1) an app-level handler for rejected actions that rolls back
and reports; (2) a shipped hook for the optimistic mirror, used in every `xChangeAction={setState}`
example; (3) a way for a region to be pending for another component's action; (4) a "command" mode for
Combobox; (5) disabled-while-focused buttons that keep the focus; (6) the Grid Escape fix (F 14).
