# Trial 13A: Depot `phase1` on today's master

Old code, new library. The 51 interactions of dogfood 12 judged again, with the old criteria.

## Result

|                                       | good   | half | bad                        |
| ------------------------------------- | ------ | ---- | -------------------------- |
| beta.26 (old judgement)               | 25     | –    | 26 (25 tuned + 1 unsolved) |
| **1**: phase1 + `ActionErrorProvider` | **32** | 3    | 16                         |
| **2**: 1 + what the eight rules say   | **34** | 4    | 13                         |

- One row got worse: **42** (a server error on the MultiSelect now blocks the next submit).
- Row **51** is still bad and looks worse on screen: the table is now replaced by its fallback for the whole wait.
- Variant 2 is 4 changes, 12 lines added and 10 removed, no behaviour prop. Phase 3 was 30 additions and 246 lines added.
- One more hook from the explanation text of `action-props.md`, not from the eight rules, fixes rows 14 and 51 (36 good). See "Variant 2+".

## Setup

- Copies in `trial13/a`: `v0` (phase1, registry beta.26, the baseline I ran again), `v1`, `v2`, `v3`.
- New library: the tarball, installed with `file:`. `dist/action-error` exists in `v1` to `v3` and not in `v0`.
- Production builds (`vite build` + `vite preview`), Playwright 1.66, Chromium and Firefox.
- Conditions: idle (300 to 1500 ms), slow (3 s), overlapping with a pending rename or delete, and `?fail=always`.
- Scripts: the old `t/*.mjs`, `s10.mjs` and `dbl.mjs` from `proto/329`, and my `x1` to `x7` in `trial13/a/tt`. Output is in `trial13/a/out`.
- Chromium and Firefox gave the same order of events in every case, except where the table says otherwise.
- The beta.26 column is the old judgement. Where I compare numbers, they are from my own run of `v0`.

### What I changed for variant 1

Nothing was needed to compile: `tsc` passed on phase1 unchanged.

1. `src/App.tsx`, 12 lines: an `ActionErrorProvider` around `<Depot />` with the `onError` of the docs (`toast({ type: "error", title: "That did not work", description: error.message })`). The app's own `Toast.Viewport` is inside it.
2. `src/api.ts`: the request log of phase3 (`window.__requests`), in all variants including `v0`. It is test tooling and changes no behaviour.

### What I changed for variant 2 (4 changes)

| Rule | Change                                                                          | Where                             |
| ---- | ------------------------------------------------------------------------------- | --------------------------------- |
| 5    | `pageChangeAction((p) => Math.min(p + 1, pages))`, and the same for Previous    | `Pager`, 2 lines + 2 type lines   |
| 6    | `onOpenChange` becomes `openChangeAction`                                       | `Drawer.Root`, 1 line             |
| 8    | `refresh = () => startTransition(() => setVersion(…))`                          | `App.tsx`, 1 line + import        |
| 8    | `startTransition(() => { tagCreated(); addAction(tag.id); })` after the `await` | Combobox create, 4 lines + import |

Rules 1 to 4 ask for nothing here. Rule 7 does not apply: phase1 sets no state before an `await`.

## All 51 rows

G = good, H = half, B = bad. "=" means the same as variant 1.

| #   | Interaction                                   | b.26 | 1                  | 2            | Reason if not good                                                                                                                                                                                           |
| --- | --------------------------------------------- | ---- | ------------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | First load                                    | G    | G                  | G            |                                                                                                                                                                                                              |
| 2   | Tree: open a lazy branch                      | G    | G                  | G            |                                                                                                                                                                                                              |
| 3   | Tree: close, reopen, arrows                   | G    | G                  | G            |                                                                                                                                                                                                              |
| 4   | Tree: pick a folder                           | G    | G                  | G            | Under a pending save: see 51                                                                                                                                                                                 |
| 5   | The table shows it is about to change         | B    | B                  | B            | Unchanged: only the trigger is pending, old rows look current for up to 1.5 s (3 s slow)                                                                                                                     |
| 6   | Grid: sort                                    | G    | G                  | G            | Under a pending save: see 51                                                                                                                                                                                 |
| 7   | Grid: three sorts fast                        | G    | G                  | G            |                                                                                                                                                                                                              |
| 8   | Grid: tick, select all, Shift range           | G    | G                  | G            |                                                                                                                                                                                                              |
| 9   | "N selected" and bulk buttons follow the tick | B    | H                  | H            | Fixed under a pending save (same frame, Delete opens). Idle lag unchanged: 1 frame in Chromium, 2 in Firefox, same as `v0`                                                                                   |
| 10  | Tick rows while a sort loads                  | B    | B                  | B            | Unchanged: the count waits for the sort (3.1 s slow)                                                                                                                                                         |
| 11  | Pager: Next                                   | B    | B                  | B            | Unchanged: page label changes only with the rows                                                                                                                                                             |
| 12  | Pager: Next three times                       | B    | B                  | G            | 1: still one page                                                                                                                                                                                            |
| 13  | Pager: Enter on Next to the last page         | B    | G                  | G            |                                                                                                                                                                                                              |
| 14  | Search as you type                            | B    | B                  | B            | Unchanged: fallback from the first key to the result                                                                                                                                                         |
| 15  | Combobox: open, type, filter                  | G    | G                  | G            |                                                                                                                                                                                                              |
| 16  | Combobox: type + Enter                        | B    | B                  | B            | Unchanged: Enter does nothing                                                                                                                                                                                |
| 17  | Combobox: the pick shows as a chip            | B    | B                  | B            | Unchanged: the chip comes with the loaded table                                                                                                                                                              |
| 18  | Combobox: field empty after a pick            | B    | B                  | B            | Unchanged: keeps "draft", and `Create “zebra”`                                                                                                                                                               |
| 19  | Combobox: create a tag                        | B    | B                  | H            | 1: fallback flash after the create. 2: no flash, chip has its name; a failed create shows the toast but empties the field, so the typed name is lost                                                         |
| 20  | TagGroup: remove                              | G    | G                  | G            |                                                                                                                                                                                                              |
| 21  | Listbox of views                              | G    | G                  | G            | Under a pending save: see 51                                                                                                                                                                                 |
| 22  | Tabs: switch                                  | G    | G                  | G            |                                                                                                                                                                                                              |
| 23  | Tabs: back to a draft or pending field        | B    | B                  | B            | Unchanged: the panel unmounts, the draft is gone. No dev warning                                                                                                                                             |
| 24  | Inline rename                                 | G    | G                  | G            |                                                                                                                                                                                                              |
| 25  | After a save the list reloads                 | B    | B                  | G            | 1: fallback 0.4 to 1.5 s (3 s slow), focus thrown to the table                                                                                                                                               |
| 26  | Rename fails                                  | B    | G                  | G            | Toast, draft kept with `data-unsaved`, focus stays, Enter retries, a blur does not save again                                                                                                                |
| 27  | Row menu: open, placement, submenu            | G    | G                  | G            |                                                                                                                                                                                                              |
| 28  | Row menu: Escape in the submenu               | B    | H                  | H            | The bug is fixed in both engines. New: if the pointer rests on the trigger, its tooltip opens over the menu 265 ms after the submenu closed, and the next Escape closes the tooltip, not the menu            |
| 29  | Row menu > Edit details                       | B    | G                  | G            | Drawer at 0.46 s under a pending save                                                                                                                                                                        |
| 30  | Row menu > Move to while saving               | B    | B                  | B            | Unchanged: the menu stays open with a pending item for the whole save                                                                                                                                        |
| 31  | Row menu > Delete                             | G    | G                  | G            |                                                                                                                                                                                                              |
| 32  | Delete / move / tag fails                     | B    | G                  | G            | Menu stays open, toast                                                                                                                                                                                       |
| 33  | AlertDialog                                   | G    | G                  | G            |                                                                                                                                                                                                              |
| 34  | Bulk delete fails                             | B    | G                  | G            | Dialog stays open, toast above it                                                                                                                                                                            |
| 35  | Focus after a bulk action                     | B    | G                  | G            | Stays on the `aria-disabled` button                                                                                                                                                                          |
| 36  | Bulk menus with lazy items                    | G    | G                  | G            |                                                                                                                                                                                                              |
| 37  | Toast with Undo                               | G    | G                  | G            |                                                                                                                                                                                                              |
| 38  | Undo fails                                    | B    | G                  | G            | The undo toast stays, error toast beside it                                                                                                                                                                  |
| 39  | Many undo toasts                              | B    | B                  | B            | Unchanged, and now it hides the error toast of the provider too: after three undo toasts a failed delete showed nothing in 14 s                                                                              |
| 40  | Drawer: open, focus, Escape                   | G    | G                  | G            |                                                                                                                                                                                                              |
| 41  | Drawer: content while it slides out           | B    | B                  | B            | Unchanged: empty panel for 230 ms in Chromium                                                                                                                                                                |
| 42  | Form: server errors, retry, focus             | G    | **H, worse**       | **H, worse** | The "internal cannot be shared" error on the MultiSelect now blocks the submit until the tags are edited. Turning the switch off and pressing Save does nothing (`v0`: saved). Everything else is good       |
| 43  | Form: save, Drawer closes, toast              | G    | G                  | G            |                                                                                                                                                                                                              |
| 44  | Form: double click on Save                    | B    | G                  | G            | One write, also for Enter twice                                                                                                                                                                              |
| 45  | Form: Escape or Cancel while saving           | G    | G                  | G            |                                                                                                                                                                                                              |
| 46  | Tooltips                                      | G    | G                  | G            | See 28 for the one new case                                                                                                                                                                                  |
| 47  | Keyboard                                      | G    | G                  | G            | `kbd.mjs` output is identical to `v0` in both engines                                                                                                                                                        |
| 48  | Reduced motion                                | G    | G                  | G            |                                                                                                                                                                                                              |
| 49  | Event log                                     | G    | G                  | G            |                                                                                                                                                                                                              |
| 50  | Event log: no typed text                      | B    | B                  | B            | Unchanged: `new:secretword` is logged                                                                                                                                                                        |
| 51  | A load started while a save is pending        | B    | B, worse on screen | =            | No longer held: the request starts at 0.33 s. But the table and the pager are replaced by the fallback at once and for the whole time (5.7 s slow, 0.5 to 2.4 s normal), and the rows come no sooner (6.1 s) |

How I counted overlaps: as in dogfood 12, the cost of a pending save is booked on row 51, not on each navigation. If it were booked per row, rows 4, 6, 11, 12 and 21 would be half in variants 1 and 2, because each of them shows the fallback when a save is pending.

## Rows that got worse

**42, the form.** The app puts a cross-field error ("an asset tagged internal cannot be shared") on `tags`. On beta.26 the MultiSelect showed it and did not block. Now it blocks like a text field, as `field.md` documents. The user who fixes it with the switch cannot save: Save moves the focus to the tags, whose error still shows. Both engines, variants 1 and 2. Consistent with the docs, but it is a behaviour change that hits a natural server error.

**51, and every navigation under a pending save.** In slow mode, rename and then sort within 300 ms:

|                                | 0.4 s            | 3.1 s    | 3.4 s    | 6.1 s         |
| ------------------------------ | ---------------- | -------- | -------- | ------------- |
| `v0`                           | old rows, dimmed | fallback | fallback | rows          |
| 1 and 2                        | **fallback**     | fallback | fallback | rows          |
| phase3 on beta.26 (old report) | old rows, dimmed | –        | –        | rows at 6.2 s |

- The request log of variant 2 shows the sorted list arriving at 3.3 s. It is never shown, because the refetch of the rename replaced it.
- The Grid has `data-pending` for one frame only.
- The pager is gone meanwhile: a click on Next or on a row checkbox timed out in `s10.mjs`.
- The same for folder, view, tag pick and Next, in both engines.
- A developer who follows all eight rules sees no fallback when idle and a blank table whenever a click overlaps a save.

What did improve under a pending save: the count follows the tick, the Delete dialog opens, the Drawer opens at 0.46 s (was 3.1 s), the chip shows at once.

## Rows still not good in variant 2, by cause

**The library's default (8)**

- 5: no part is pending for another component's action.
- 16: `autoHighlight` is off.
- 18: no "pick is a command" mode for Combobox.
- 23: `Tabs.Panel` unmounts, and nothing warns.
- 28 (half): the tooltip of a `Menu.Trigger` opens over its open menu.
- 30: a menu stays open for the whole save.
- 39: undo toasts never expire and three fill the Viewport. This now also hides the provider's error toast.
- 50: the create option's value carries the typed text.

**The library's default, by design (1)**

- 42 (half, worse): a server error on a field blocks the submit until that field is edited.

**React (5)**

- 9 (half), 10, 11, 17: state set in an action is shown when the transition's content has loaded, so the count, the page label and the chip wait for the table.
- 14: an urgent `setState` in `onChange` shows the fallback.

The docs are wrong for the first four: "In an action that awaits nothing: set the state, and it applies at once." Rule 7 names only state set before an `await`.

**React and the library together (1)**

- 51: the library now calls the action outside a transition while another action is pending, so React shows the app's fallback.

**The app's design (2)**

- 41: `open={editing !== null}` empties the Drawer while it closes.
- 19 (half): the create option's label replaces the typed text, so a failed create has nothing to go back to. Rule 3 says "typed text stays", and here it does not.

## Variant 2+: one hook from the explanation text

`action-props.md`, "While another action is pending", says to read state that loads content through `useDeferredValue`. This is not one of the eight rules. I built it as `v3`: five `useDeferredValue` calls on the query and one `sort` prop passed through, 12 lines added.

- 51 becomes good: rows at 3.4 s, no fallback, the Grid stays dimmed for a sort.
- 14 becomes good: old rows stay while typing.
- No fallback in any overlap, slow or normal, in both engines.
- 10, 11 and 17 stay bad.
- Count: 36 good, 4 half, 11 bad.

So the remedy exists and is cheap, but a developer who reads only the rules does not find it. Nothing in the dev build points to it either.

## Glue compared with phase 3

|                    | Changes | Lines added | Behaviour props                                                                                          | Things that must be right together |
| ------------------ | ------- | ----------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| phase 3 on beta.26 | 30      | 246         | 7 (`autoHighlight`, `value={null}`, `inputValue`, `keepMounted`, `tabIndex`, `duration`, `Toolbar.Root`) | 7 combinations                     |
| variant 1          | 1       | 12          | 0                                                                                                        | none                               |
| variant 2          | 1 + 4   | 12 + 12     | 0                                                                                                        | none                               |
| variant 2+         | 1 + 5   | 12 + 24     | 0                                                                                                        | none                               |

Gone without replacement: all six failure handlers (`try/catch` + toast + `reject()` or `keepDraft()`), the `setTimeout` around the refetch, `render={<button onClick/>}` for "Edit details", both `Toolbar.Root`, the CSS guard on the submit button, the Escape workaround.

Still needed for the rows that stay bad: the `useOptimistic` mirror (9 to 11, 17), the `stale` flag (5), the four Combobox props (16, 18), `keepMounted` (23), `duration` (39), the background promise (30), the redaction (50), the `{ id, open }` state (41).

## New kinds of problems

1. **Fallback in place of a hold** (row 51 above). The most visible new problem.
2. **A discarded load.** Under a pending save the navigation's own request completes and is thrown away. The user waits for the refetch.
3. **Wrong pending state.** In that case the Grid drops `data-pending` after one frame while its table shows "Loading assets…".
4. **Silent failure.** With three undo toasts on screen, the provider's error toast never appears (row 39). The menu stays open, the item stops pending, and nothing says why.
5. **Blocked form** (row 42).
6. **Tooltip takes an Escape** (row 28). Reproduced in both engines with the pointer on the trigger, not with the pointer away.
7. **Lost text.** A failed create empties the Combobox (row 19).

Not found: queues that feel slow, stale content left on screen, lost focus (focus was better everywhere), console messages in the production build.

Dev build, Chromium: one new and useful error, `NumberField.Root: defaultValue (60) does not fit step (30, counted from 1)…`, which is the mistake of F16. The Drawer's swipe hint is unchanged. Nothing is logged for the fallback of problem 1 or for the unmounted draft of row 23.

## Verdict

The round paid off where it aimed: failures, double submits, focus after a disable and the holds on unrelated UI are good with one provider and no glue, and the code a developer must write went from 30 additions to 5. It did not reach half of the old problems (13 of 26 still bad in variant 2), because state shown beside loading content, the Combobox as a command, and the toast queue were not in scope. And it traded the hold for a fallback that the eight rules do not mention: add `useDeferredValue` to the rules, or the first overlap a user hits blanks the table.

## Files

- Variants: `/tmp/claude-1000/-home-uhyo-repos-funstack-ui/01b83cbb-97d7-446d-9d05-aa3c71dd9753/scratchpad/trial13/a/v0` to `v3`
- Scripts: `/tmp/claude-1000/-home-uhyo-repos-funstack-ui/01b83cbb-97d7-446d-9d05-aa3c71dd9753/scratchpad/trial13/a/tt` (`dg.cjs` in the parent folder prints the comparisons)
- Raw output: `/tmp/claude-1000/-home-uhyo-repos-funstack-ui/01b83cbb-97d7-446d-9d05-aa3c71dd9753/scratchpad/trial13/a/out` (`-slow`, `-fail`, `-ov` suffixes), dev build in `devout`
- Screenshots: `/tmp/claude-1000/-home-uhyo-repos-funstack-ui/01b83cbb-97d7-446d-9d05-aa3c71dd9753/scratchpad/trial13/a/runs/<variant>-<browser>/shots`
