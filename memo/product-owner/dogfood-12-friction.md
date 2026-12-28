# FRICTION.md: Depot on `@funstack/ui` 0.1.0-beta.26

Trial app: "Depot", an asset library admin. Vite 8, React 19.3.1, TypeScript 7, own CSS, no router.
Sources used: the npm package only (README, `.d.mts`, `dist/docs`, the bundled skill).
Browsers: Playwright 1.66 Chromium and Firefox (WebKit not tried). Timings come from a
`requestAnimationFrame` probe in the page (`t/run.mjs`), on a production build unless noted.
Latency of the fake server: 300 to 1500 ms, or 3 s in slow mode.

Severity: **blocker** / **bug** / **docs** / **DX** / **nit**. "Good" marks things that went well.

Phase 1 is the git tag `phase1` (defaults only). Phase 3 is `HEAD`.

---

## Phase 1: writing it with defaults only

### 1. Good: the whole app typechecked on the first run

Wrote ~900 lines against 20 components from the Anatomy blocks alone (Grid, Tree, Listbox, Combobox,
TagGroup, Menu with submenu, AlertDialog, Drawer with `Drawer.Form render={<Form.Root/>}`, Field,
NumberField, Select, Switch, MultiSelect, Tabs, Tooltip, Toast, Button, TextField, EventLogProvider).
`tsc` reported nothing about the library. The Anatomy block at the top of each page (parts, the element
each part renders, the main props) is the best part of the docs: I never opened a `.d.mts`.

### 2. Good (my mistake, caught by the library): `display` on a closed popover

I wrote `.toasts { display: flex }` although rule 5 of the skill says not to. The dev build logged
`Toast.Viewport: the element is closed but still displayed, because a stylesheet rule (display: flex; a class?) overrides ...`
with the fix. Same quality for a `Menu.Popup` I put inside a `<p>` in a repro page.

### 3. nit: no attribute on a Tree Row says "this is a branch"

Did: hide the `Tree.Indicator` of leaf rows with CSS (it "takes the same space" by design).
Expected: `data-branch` (I guessed it; it does not exist). Got: nothing matched, all chevrons hidden.
Workaround: `.row:not([aria-expanded]) .indicator { visibility: hidden }`. The data attribute table
has no entry for it, and the docs do not say how to hide a leaf's chevron.

### 4. DX: 1.47 MB of Markdown, and the skill is the only short path

`dist/docs` is 56 files, 1.47 MB (Combobox alone 79 KB, action-props 56 KB). The skill (40 KB) is dense
but accurate; without it I would not have found "pending actions hold transitions" before hitting it.
A human reader has no equivalent short page. The Anatomy-first layout of component pages makes up for it.

### 5. nit: `id` on `Menu.Trigger` is accepted by the types and silently replaced

`<Menu.Trigger id="plain">` renders `id="_r_0_-trigger"`. No type error, no dev message.

---

## Phase 2: using it (Chromium + Firefox; normal, slow, failing)

### 6. Good: Tree, lazily loaded

Chevron turns at the press (45 to 85 ms after the click, the probe's resolution), the `Tree.Status` row
shows at once, children arrive 1.1 s later, focus stays on the row, a second open is instant (my cache).
Collapsing and reopening restores nested open branches. Rapid folder picks: the last one wins. Nothing to add.

### 7. Good: Grid sort and select, when nothing else is pending

Sort arrow flips at once, the table gets `data-pending`, old rows stay, new rows arrive with `aria-sort`,
no fallback flash. Rapid sorts (name, name, size within 300 ms) settle on the last. Row checkboxes and
select-all tick at once.

### 8. bug-level UX by default, documented: every failed action replaces the app with the Error Boundary

Did: failure mode "always", then rename a row / delete from the row menu / confirm the bulk delete /
create a tag / press Undo in a toast.
Expected: the control rolls back and the user is told.
Got: in all five, the root Error Boundary replaced the whole app ("Something went wrong") 0.5 to 1.2 s
after the click (`shots/chromium-s8-*.png`). Selection, filters and the page are gone.
This is the documented default ("a rejection rolls back and goes to the nearest Error Boundary"), but
for a mutation it is never what an app wants. Each of the 9 mutation sites needs
`try { … } catch (e) { toast(…); details.reject(); }` (or `keepDraft`). See DEFAULTS.md, cause A.
Only the Drawer form was fine by default, because a form action naturally returns `{ errors, error }`.

### 9. DX, documented: a `setState` after `await` is urgent, so every refetch showed the Suspense fallback

Did: `await api.deleteAssets(ids); refresh();` (refresh bumps a version that the rows read with `use()`).
Got: after every mutation the 25 rows were replaced by "Loading assets…" for 0.7 to 1.5 s, and focus
was thrown to the `<table>` and then to an arbitrary cell.
This is React's rule and the docs say so ("After an await"), but it is the first thing every user hits.
Fix: one `startTransition` in `refresh` (and the docs' `setTimeout` so the refetch does not extend the hold).

### 10. DX, documented, the central finding: app state set in an action is held while any action is pending

Did (slow mode): commit an inline rename (3 s), then within 300 ms do something else.
Got (`t/s9.mjs`):

- tick two rows: the boxes tick at once, but "N selected" and the Delete/Move/Tag buttons update
  **2.7 s later**; the Delete button stays disabled, so the dialog cannot be opened;
- row menu > "Edit details…": the menu closes at +0.5 s, the Drawer opens at **+3.1 s**. For 2.6 s
  nothing on screen says the click was received;
- sort / folder / saved view / tag pick / Next: the trigger shows the optimistic value, the table follows
  after the save (3 s) plus its own load (3 s);
- Tabs, a Tree branch, menus, the Combobox listbox, tooltips: not held (they have no action prop). Good.
  Even with nothing pending, "N selected" trails the tick by 65 to 140 ms in Chromium and 140 to 165 ms in
  Firefox (production build; 150 to 320 ms in dev), because it commits in a transition render of the whole
  page while the checkbox is optimistic. Visible as a two-step paint.
  The docs explain all of it at length (action-props.md, "Pending actions hold other transitions"), and it
  is React's batching, not the library's. But the natural code is wrong in four different ways, each with
  its own remedy (useOptimistic mirror, `render` onClick, background save, `setTimeout` refetch).

### 11. DX: nothing dims the table when another component's action loads it

Did: pick a folder (Tree), a saved view (Listbox), a tag (Combobox), Next (Button).
Got: the trigger has `data-pending`; the Grid does not, because its own action is not the one pending.
The old rows sit there for up to 1.5 s (3 s slow) looking current. Only a sort dims the table.
Expected by a designer: the region that is about to change shows it. Needs app glue (see DEFAULTS, cause C).

### 12. DX: three rapid clicks on "Next" advance one page

`<Button action={() => setPage(page + 1)}>`: `page` is the committed page, so three clicks within 300 ms
ask for page 3 three times. With an `onClick` + urgent state the closure is fresh on each click; with
transition-by-default it is stale until the load commits. Fix: a functional update, plus an optimistic
page label, plus (my) clamping. Not the library's bug, but its model makes this the default outcome.

### 13. DX: Combobox as an "add" control keeps the picked label; a create option leaves `Create "zebra"` in the field

Did: uncontrolled `<Combobox.Root valueChangeAction={add}>` to add a tag filter.
Got: after a pick the input shows "draft" (and the filter chip appears only when the table has loaded,
0.5 to 1.5 s later). After the create option, the input shows `Create “zebra”` for good.
The docs' create recipe covers a field that keeps its selection; an "add to a list and clear" combobox
needs `value={null}` + controlled `inputValue` reset in the right update. See Phase 3.

### 14. bug (library, reproduced minimally): Escape in a menu inside an interactive Grid cell closes every level and drops focus on the cell

Repro: `src/repro.tsx` + `t/repro1.mjs`, `t/repro2.mjs` (Chromium and Firefox, same result).
A `Menu` with a submenu, once standalone and once in a `Grid.Cell` of a Grid with `selectionMode`
or `cellNavigation`:

- standalone, or in a static Grid: Escape closes the submenu (focus on its SubmenuTrigger), the second
  Escape closes the menu (focus on the Trigger). As documented.
- in an interactive Grid cell: **one** Escape closes submenu and menu, and focus lands on the `<td>`,
  not the Trigger. A one-level menu: Escape closes it and focus lands on the `<td>`.
  ArrowLeft still closes only the submenu. So the Grid's "Escape moves the focus back to the cell" also
  runs for the Escape that a popup inside the cell consumed. "One Escape closes one layer" is broken here,
  and a keyboard user who presses Escape to back out of "Move to" loses the whole menu.

### 15. DX: `Form.Submit` double-click saves twice

Documented ("a second submit during the first is not blocked"). Two writes ran back to back
(request log: 28397 and 29367 ms). `AlertDialog.Action`, `Menu.Item` and `Toast.Action` ignore the
second click; the submit button of a form does not, and `Button` needs `whilePending="ignore"`.
Three different defaults for "click twice".

### 16. nit: my `NumberField` with `min={1} step={30}` made the loaded value 60 invalid

Native step base semantics (valid: 1, 31, 61…). Nothing warned until submit, where the browser's
"nearest valid values are 31 and 61" appeared. My mistake; a dev warning for a `defaultValue` that
mismatches `step` would have saved a run.

### 17. Good: Field/Form with server errors

Field errors from `useActionState` show under the right control (including under the MultiSelect), focus
moves to the first invalid field, an error clears on edit, a form-level error shows in `Form.Error`
and can be retried, `data-pending` on the form. The Drawer closes only on a clean result. Reopening
gives a fresh form. Nothing added for any of that.

### 18. Good: AlertDialog, Toast undo, Tooltip, Menu placement

AlertDialog: focus on Cancel, Action pends and closes on success, a double click deletes once.
Toast.Action: pends, pauses the timer, closes on success. Tooltips and menus (including a submenu that
flips to the left near the edge) are placed with zero positioning CSS from me (`margin: 0; inset: auto`).
`<Tooltip.Trigger render={<Menu.Trigger />}>` composed without trouble.

### 19. DX: an undo toast never expires and only 3 toasts show, so later toasts (errors too) wait unseen

A toast with an `action` has `duration: null` by default, and the Viewport shows `limit` = 3.
Verified with my 10 s duration (`t/p3c.mjs`): four row deletes, then a failing delete. The fourth
"Asset deleted" appeared 5 s late and the `priority: "high"` error toast 6 s after the failure, each
only when an older toast timed out. With the default (never), they would wait until the user closes a
toast by hand. `priority: "high"` does not jump the queue. Workaround: `duration: 10_000` on undo toasts.

### 20. DX: a focused button that becomes `disabled` drops focus to `<body>`

Did: confirm the bulk delete (the selection empties, so the "Delete…" trigger that gets the focus
back is disabled), "Clear selection", and Enter on "Next" until the last page.
Got: `document.activeElement` is `<body>`; a keyboard user starts again from the top of the page.
Workaround: wrap both groups in `Toolbar.Root`, where a disabled library button stays focusable
(`aria-disabled`). Found in the skill's Toolbar line; it reads as a Toolbar detail, not as the answer to
"my button disables itself".

### 21. DX: `Tabs.Panel` unmounts by default, which drops a TextField's unsaved draft and pending state

Did: a rename fails (`keepDraft`, the field shows `data-unsaved`), switch to Activity and back.
Got: the field shows the saved name again; the draft is gone. Also during a pending rename: back on the
tab the field shows the old name with no pending mark until the refetch.
Workaround: `keepMounted` on the panel. Also `tabIndex={-1}`, because a Panel is a Tab stop by default
even when it starts with focusable content (documented).

### 22. nit: a draft kept with `keepDraft` is saved again on every blur

After a failed rename the field keeps focus. Clicking anywhere else (a tab, a row) commits again, fails
again and shows a second error toast. Consistent with "blur is a commit", but for "that name is taken"
the user gets the same error each time they click away, until they press Escape.

### 23. nit: an item with no `action` carries `data-pending` for one or two frames

`Menu.Item render={<button onClick/>}` (no action) and `Menu.SubmenuTrigger` showed `data-pending` for
20 to 35 ms on activation (probe: 133 to 163 ms, 114 to 138 ms). With the usual
`[data-pending] { opacity: .6 }` that is a one-frame blink on every click.

---

## Phase 3: fixing it

### 24. DX: the "add to a list" Combobox needed five things to be right together

Goal: type, Enter, the chip appears, the field is empty and ready for the next tag.
1. `autoHighlight`, or typing "so" + Enter picks nothing (skill item 13; found in the docs).
2. `value={null}`, so the field does not keep a selection (guess).
3. With only that, the picked label stayed in the field until the held transition committed (0.5 to
   1.5 s, 3 s slow), then the library put the old text back. So: controlled `inputValue` and
   `queueMicrotask(() => setText(""))` in the action; a plain `setText("")` there is held (trial and
   error, pattern borrowed from the command palette recipe).
4. For the create option: after the `await`, `setText("")` must be urgent and the list update must be in
   `startTransition` (docs' create recipe, adapted).
5. The chip of a new tag showed its raw id (`t-zebra-8`) for 1.3 s until the tag list reloaded, so I keep
   my own name map (trial and error; the docs warn about this for `Chip`, not for a TagGroup next to it).
Not solved: when the create fails, the typed name is gone (the text goes back to ""). A
`queueMicrotask(() => setText(name))` after `details.reject()` lost against the library's reset.

### 25. DX: types of the escape hatches

- `TextFieldValueCommitDetails` has no `keepDraft`; the action's parameter is
  `TextFieldValueCommitDetails & DraftKeepable`. Passing `details` to my own function needed both names,
  found by reading `text-field.d.mts`.
- `Menu.Popup` takes no `onKeyDown` (it owns one), so the Escape workaround of item 14 goes on
  `render={<div onKeyDown={…} />}`. Skill item 1 says so; the type error does not.

### 26. Could not fix: a pending save still delays every load that an action starts

After all the tuning, in slow mode (3 s), a click on a sort header 300 ms after an inline rename:
arrow, dimmed table and page label at once, **new rows at 6.2 s, table settled at 9.3 s** (save 3 s, then
its own load 3 s, then the rename's refetch 3 s). Same for folder, saved view, tag pick and Next.
The search field is not affected: its rows follow `useDeferredValue`, which React does not hold
(results at 3.7 s in the same test). So in this library's model a "navigation" expressed as an action
prop is slower than the same navigation expressed as urgent state plus a deferred value, whenever
anything is saving. The only way out the docs offer is to make the save a background promise, which
gives up `data-pending`, rollback and `keepDraft` on the field, i.e. the reason to use `TextField`.

### 27. Good: after the tuning

No Suspense fallback after the first load, in any scenario. Focus stays in the renamed field through
the refetch, returns to the row's menu button after the Drawer, stays on the toolbar after a bulk action.
Every failure rolls back and reports: the menu and the AlertDialog stay open for a retry, the name
field keeps the draft, the Undo toast turns into the error. Chromium and Firefox behaved the same in
every script; I saw no engine difference. No dev-build console errors or warnings remain, except the
Drawer's swipe hint about my scroll container (advice, correct).

### 28. Good: the event log

One `EventLogProvider` at the root, `id` providers per row: opens, picks, sorts, selections and
dismissals arrive with a row scope, with no action prop added anywhere. Native search text is not in
it. The one leak is documented: the create option's value `new:<typed text>`, which I redact in `onEvent`.
