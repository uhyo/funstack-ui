# Review of dev/251 (#251, #253, #256), head 98e73797

Design: CHANGELOG "2026-11-30, #251, #253, #256: one state's action holds one state
(decided)"; conventions 2.3, 4.3; overlay-open-state 3.9.1, 3.9.2, 3.9.4, 3.9.13, 3.9.14,
3.9.15; internal-hooks 3.4; testing 10.1. User decisions R1 to R5.

**Verdict: acceptable with fixes.** No blocking findings. The library change is small and
matches the decided rules; R1, R2, R3 and R5 are correct as far as I could break them. One
real gap in R4 (S1), which the design text produces, so it goes to the architect. The rest is
test coverage and docs accuracy.

## What was run

- Full jsdom suite on the branch: 156 files, 6879 passed, 1 skipped.
- The branch's tests against master's sources (test files copied onto `origin/master`): 94
  rows fail. Every new #256 row (all eight owners in the shared suites), every #251 "not
  held" row, every R2 row and every R5 row fails on master. The rows that pass on master are
  the contrast rows, as the developer's memo says: sync-action and controlled contrasts,
  "with an openChangeAction the close is that request", "a controlled open that refuses the
  close", retyping the same label, `multiple`, the rejected-close-part rows, the Trigger-less
  no-warning row, and Menu "closeOnActivate, no action: closes before the unrelated action
  settles". The last one does not discriminate (on master the wrapper's `await undefined`
  already let the urgent close through); its sibling "requested in the activation's own
  event" does, and fails on master.
- Browser, Chromium and Firefox: `latest-intent`, `not-held`, all three combobox files,
  dialog, alert-dialog, popover, menu, menu-context-trigger, slider, number-field, drawer.
  26 files, 987 passed, 25 skipped (engine branches), 0 failed.
- Probes (scratch, not committed):
  - jsdom: Dialog.Form on a handler-only Root; MultiSelect handler-only; the R4 staleness
    pair; a Combobox pick with a synchronous `openChangeAction`.
  - Browser, Chromium and Firefox: focus after a part's close for modal and non-modal
    Dialog, Popover and Menu, with and without `openChangeAction`.
  Results are below.
- Conflicts with dev/255: none. dev/255 is already in master and in dev/251 (merge e40bbb09),
  `use-overlay-close.ts` and `use-popover-trigger.ts` are not touched by dev/251, and the merged
  suite passes. Interaction checked: on a handler-only Root the Root is never pending, so the
  #255 `ownerPending` gate never makes a Close part unavailable there.

## Should fix

### S1. R4: a parent's own urgent value is not an intent, so an urgent value that reverses the parent's previous urgent value still waits

Location: `internal/overlay/use-apply-open-state.ts:68` and `internal/overlay/use-overlay-root.ts:362`.

`latestIntent()` is written only by `send` and `notifyClosed`. The parent's own controlled
values never write it. Probed in jsdom, with a Popover using `open` + `openChangeAction={setOpen}`
+ `onOpenChange={setOpen}` and an unrelated action pending:

- Held open (Trigger), then urgent `setOpen(true)`: shown at once (R4). Then urgent
  `setOpen(false)` while the open is still held: **still shown, with Trigger `data-open`,
  until the unrelated action settles.** Here `open={false}` and the DOM disagree for the
  whole save.
- Held close (Close part), then urgent `setOpen(false)`: hidden at once (R4). Then urgent
  `setOpen(true)`: **stays hidden until the save settles**, then shows.

On master neither reversal is visible, because the first urgent value was never applied. So
this is a new state the DOM can be in, although rare: an app that toggles its own state twice
within a held window.

Every step follows 3.9.15 as written ("the `next` of the Root's latest request or fact"), so
this is a design gap. The architect should rule on it. A candidate fix: treat a change of the
rendered value as the latest intent too. For example, the apply effect sets `latestIntent` to
`deferred` whenever `deferred` changed since the previous commit. The three "still waits"
rows keep waiting, because in each of them the rendered value does not change (the
hydration open, the refused fact, the plain awaited close). A held request that lands is the
parent's own state, which the library does not filter (3.9.4, last paragraph). Add both rows
above to the latest-intent describe.

### S2. Docs and skill: "a pick closes the listbox at once" is false with any `openChangeAction`, even a synchronous one

Location: `skills/funstack-ui-knowledge/SKILL.md` item 3, and three places in
`ComboboxPage.tsx`: the `valueChangeAction` props row, "Accepting an option", and "To keep the
listbox open … control `open`".

Probe (jsdom): an uncontrolled Root with `valueChangeAction={() => save.promise}`.

- `openChangeAction={() => {}}`: the listbox stays open for the whole save, and closes when the
  save settles.
- No `openChangeAction`: it closes at once.

The close is a transition request, and React entangles it with the value's pending async
action. That follows from decision 6 and the design's own row ("with `openChangeAction` the
close is awaited"), so the library is right. The docs say otherwise:

- the skill: "A Combobox pick closes its listbox in the same event in every case";
- the props row: "the listbox is asked to close in the pick's own event and does not wait for
  it".

The "load on open" recipe (an `openChangeAction` that preloads on `true`) silently brings back
the #253 symptom. Say so next to the rule. Suggested wording: "with an `openChangeAction`,
even a synchronous one, the close is a request: it waits for the save, like every transition
while an action is pending". In "To keep the listbox open … control `open`", say "with
`openChangeAction`". Plain `open` + `onOpenChange` closes at once (R3).

### S3. Tests: two owners of conventions 2.1 have no #256 rows (MultiSelect, HoverCard), and Dialog.Form has none

The design's R3 rows are "for every owner of conventions 2.1". Coverage on the branch:

- **MultiSelect** does not use `describeOverlayOpenState`, and no row covers a handler-only
  MultiSelect. Its Trigger click while open goes through `requestClose`, so it is a fact
  there, and an open there is dropped. A probe passes: the Trigger closes it,
  `onOpenChange(false, "activate")` is called once, and the next Trigger click opens
  nothing and warns once. Pin that in a row.
- **HoverCard**: the dropped interest open and its warning are a behaviour change (the
  architect is ruling on deviation 4), and no row pins them.
- **Dialog.Form** is in 3.9.14's list, and no handler-only row covers it. Probe:
  - A native `method="dialog"` submit closes in the event with
    `onOpenChange(false, "activate", returnValue "ok", event submit)`, called once.
  - With a form `action`, the close follows the action (held by an unrelated action, as the
    consumer's action should be), told once.

  Add the first as a row in `dialog-form.test.tsx`.

## Nits

- **N1. Focus return on the fact path has no row.** The browser probe passes in Chromium and
  Firefox: focus returns to the opener (the app button) after a handler-only Close or Item,
  identical to the `openChangeAction` path, for modal and non-modal Dialog, Popover and Menu.
  This is cheap to pin in `latest-intent.browser.test.tsx`, because this path depends on
  `focusWasInside` / the platform, not on the apply effect's `hide`.
- **N2. Docs parenthetical copied to pages where it does not fit.** The pages say "On a
  controlled Root with no `openChangeAction`, also a part's close (a Close part, an item, the
  Trigger while open)":
  - Dialog, AlertDialog and Drawer have no item. AlertDialog's parts are Cancel and Action.
  - Popover has no item.
  - MultiSelect has neither a Close part nor an item (only the Trigger while open).
  - The Combobox one should name the pick.
- **N3. Release-note list (memo "Release-note behaviour changes").** Add:
  - With `openChangeAction`, a Combobox pick now calls `openChangeAction(false, { reason:
    "activate", event })` at the pick, with the pick's event. Before, it was called after the
    value's action settled, and not at all after a rejection.
  - With `transition` on `Combobox.Popup`, a pick with an async `valueChangeAction` now starts
    two document view transitions, the second when the save settles (unless the architect's
    ruling on deviation 1 removes it).
  - R4 can now show or hide a controlled overlay while a request of its own is held (and S1,
    if it is not fixed).
- **N4. R5, a controlled text transform defeats the label rule.** A parent whose
  `onInputValueChange` normalizes the text (for example `setText(v.trim())` or a case change)
  gets `labelText !== text` after a pick, so `query` is the label again. This is as designed
  ("inputValue alone ends it"). A sentence in the Combobox docs would help.
- **N5. Two urgent setters together.** A controlled parent that sets `value` in a transition and
  `inputValue` urgently from one handler does not count as "together": the text render comes
  first and ends the rule. As designed. The docs say "together", which is enough.

## Checked, no finding

### R3, `use-overlay-root.ts` `hide` driver

- **Popover versus dialog.** `hidePopup` picks `hidePopover()` by `:popover-open`, so
  `Popover.Popup` (a `<dialog popover>`) works. Dialog uses `close(returnValue)`, not
  `requestClose()`, so there is no `cancel` veto.
- **`returnValue`.** `dialog-root`'s `requestClose` stores it before calling `closeRoot`. The
  `close` listener's `takeCloseReturnValue()` clears it, and `notifyClosed` reads
  `element.returnValue`. Covered by the suite rows that check `returnValue`.
- **No double report.** No library-hide marker is set, so the `toggle` / `close` is a fact
  exactly once. The recorded intent supplies `"activate"` and the click. A second part close
  before the event finds `isShown` false and does nothing. The rows assert one call.
- **Close part with `action`.** The action runs in the part's transition with
  `data-pending`. Its continuation closes as the fact. A rejected action keeps the popup open
  and tells nothing.
- **Nested overlays.** Same path as a dismissal of the outer popup. Inner auto popovers are
  hidden by the platform and report their own facts. Nothing new here.
- **CSS exit.** The fact path, `exit.afterClose(element, false)`, sets `held`. There is no
  transition cut, by design (3.9.8).
- **Dropped opens.**
  - Trigger: the click is cancelled before `requestOpen`.
  - Foreign invoker: `beforetoggle` is prevented.
  - Combobox typing.
  - Menu keys and context menu: they do nothing, which is documented.

  The warning appears once per Root and only in development.
- **Hydration.** The mount reconciliation's `requestOpen` is dropped with the warning. The
  apply effect's case 1 then hides the popup with the library marker, so no `onOpenChange`
  is called.
- **`factOnly`** is read from the last committed render through `useLatest`, which is
  consistent with how the dispatch reads its props.

### R4, staleness

- Per Root ref, so two Roots are independent. A remount starts at `null`, which never
  equals a boolean, so case 1 governs.
- StrictMode keeps refs, and its re-run of the mount reconciliation is deduplicated by
  `intended()`.
- The Root is pending only through its own `send`, and `send` writes the ref, so the ref is
  never stale with respect to the Root's own requests. The only staleness is the parent's own
  values (S1).
- The three "still waits" rows of 3.9.15 hold, and their rows pass.

### R1

- **Wrappers.** Each of these gets `undefined` only when uncontrolled with no consumer action:
  - Combobox `wrapsValue`;
  - `useStepCommit` `wraps`;
  - `Menu.CheckboxItem` and `Menu.RadioGroup` (`wrapsRef` keeps the context value stable).

  The `multiple` hook was already action-less there.
- **`closeOnActivate`.** The close is captured before the dispatch and called after it in the
  activation. The open-generation guard is kept.
- **Controlled.** Controlled parts keep the wrapper, and the snap-back and rollback paths are
  unchanged.
- **Stateless commit.** It dispatches nothing without a wrapper: deviation 2, which the
  architect is ruling on. It is correct as implemented. The step action still runs, and the
  draft is the caller's.

### R2

- `requestClose` comes after the value dispatch, in the pick's event, for accept, re-accept and
  free-text Enter.
- `DispatchMeta` is reduced to `id`.
- A rejection rolls the text and `data-selected` back, and the listbox stays closed.
- Typing during the save re-opens the listbox, and nothing of the value closes it.
- The 13 rewritten rows still assert something meaningful: the close at the pick, `data-pending`
  on the Input, the picked option pending when re-opened, and the hide count.

### R5, write paths audited

- **Writes that set the label:** the pick, the rollback in the action and in the layout effect,
  the focus-leaving revert and the Escape revert. Each passes `label=true`.
- **Writes that end it:** typing, clear, and `multiple`. Each passes `false`.
- **Marked without a write:**
  - the `allowCustomValue` commit;
  - a form reset (the label of a non-null reset value);
  - a controlled `value` and `inputValue` change detected during render;
  - mount with a non-null value.
- **Hydration reconcile:** writes the typed text as no label, which is correct.
- **#239 label learning:** independent of `labelText`. `markLabel` does not bump the write
  counter, so a parent's value-plus-text change is still learnt as the new value's label (the
  layout effect sees it as consumer text).
- **`stale`:** now compares the search with the deferred query, so a pick from "ap" is briefly
  stale while the listbox closes. That is harmless.
