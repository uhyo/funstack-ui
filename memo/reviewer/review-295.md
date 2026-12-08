# Review of dev/295 (head cb6715fb): a popover part's fact at its closing beforetoggle

Against origin/master a9608ca4. Rules: overlay-open-state 3.9.2.1, 3.9.2.2, 3.9.3, 3.9.4,
3.9.16.2.1; nested-popups.md; conventions 16.6; popover.md. Plan memo/architect/295-plan.md, dev
notes memo/developer/issue-295.md. Ran scratch rows in Chromium and Firefox (WebKit cannot start
here).

## Verdict: FIX FIRST (one major finding, the rest minor)

The core change is sound: the fact moves to the closing `beforetoggle`, echoes are recognised
there (`noteBefore`), the `toggle` only ends the hide, the fallback and the #159 replay know
whether the fact was told, the apply effect leaves a popup alone while `awaitingClose()`, and
`toggleFromTrigger` returns first while `hiddenBeforeToggle()`. `reshow()` correctly marks its
hide half as the library's. No double fact and no lost fact in any row I read or ran; the
refused fact re-shows; the rewritten rows are justified (only `event.type` / reason changes, or
"not called yet" turned into "told once"), except the 3.9.4 row noted below. CHANGELOG is
append-only (one new entry at the end).

## M1 (major, regression in Firefox): a commit that hides the Popup between `beforetoggle` and `toggle` leaves it unable to open again

`use-popover-popup.ts:619` / `overlay-show.ts:134`: when an `<Activity>` hides the Popup after the
closing `beforetoggle` and before its `toggle`, the ref cleanup removes the listeners, the
`toggle` reaches nobody, and the reveal re-attaches the **same** element, for which `attach()`
returns at once. `awaitingClose` stays set (and `before` stays `{ echo: false }`); every later
apply run waits on it, so the Popup never shows again: the Trigger gets `data-open`, nothing is
shown.

The window existed before, but nothing of ours committed in it. Now the fact's own commit runs
in it (3.9.3: microtask after the `beforetoggle` listener), so a consumer `onOpenChange` that hides
a container around the Popup triggers it. Scratch row (uncontrolled Popover in
`<Activity mode={visible ? "visible" : "hidden"}>`, `onOpenChange={(o) => !o && setVisible(false)}`,
Escape, reveal, click the Trigger, expect shown): master passes in Chromium and Firefox; the
branch fails in Firefox 2/2 (Trigger `data-open`, popup hidden, not pending), passes in Chromium.

Same root cause, pre-existing in Chromium and in the issue's own gesture: a Popover inside a
`keepMounted` `lightDismiss` Dialog (modal and non-modal), click outside both. Chromium fires the
Dialog's `close` before the Popover's `toggle`, the Dialog's fact hides its `<Activity>`, the
Popover's `toggle` is lost. On master the fact was lost too; on the branch the order is now
right (`Popover false, Dialog false`), but after reopening the Dialog the Popover cannot open
(fails in Chromium on both master and branch, passes in Firefox). So #295's "consistent across
engines" does not hold for `keepMounted` dialogs.

Not in the 3.9.2.1 table: "listeners detached between the two events, same element attached
again". Fix direction (developer/architect): on reattach of the same element with
`awaitingClose()` and the popup hidden, or at the detach itself, end the hide as the #159 replay
does (`told` from `before`), guarded so that a `toggle` that does arrive later does not run the
fallback and tell the fact again (for example a per-hide token cleared by whichever runs first).
Add both rows (Activity hidden by the handler; keepMounted Dialog, Chromium order) to
`fact-order.browser.test.tsx`.

## Minor

- m1 `packages/docs/src/pages/ContextMenuPage.tsx:535`: "`details.event` is the event that caused
  the close ..., not the `toggle`" is stale; now "not the closing `beforetoggle`". (The plan listed
  ContextMenuPage; the page was not touched.)
- m2 `overlay-open-state-suite.tsx:1042-1048` and design 3.9.4: the `startTransition(setOpen)`
  row now asserts only the outcome for popover parts. Justified (a transition can commit before the
  `toggle`, leaving nothing to re-open), but 3.9.4's "re-opened and then closed again" and "the
  Root's `epoch`" no longer describe popover parts. Needs the architect's amendment (already
  raised by the developer); not a code issue.
- m3 Mutation 5 (no forced commit) is near-dead code, not a test gap. In library mode every
  `toggle` that ends a heard hide calls `setShown(isPopoverOpen(element))`, flipping the Root's
  `shown` mirror true -> false; that changes the Root value, re-renders the Popup, and re-runs the
  dependency-less apply effect, which re-shows a refused fact. With no CSS exit `afterClose`'s
  `release()` commits too. `commitHideEnd()` only adds a commit when the mirror was already
  `false` at the `toggle` (an open and a dismissal coalesced in one task, so no open `toggle`
  ran), `held` was already `true`, and an exit animation was found: then the re-open would wait
  for the exit to end. Not reachable without a style flush between a show and a hide in one task.
  Keep it (3.9.3 "it always commits" should not depend on the mirror), and say in its comment
  that `setShown` normally provides that commit, so the next reader does not chase the mutation.
- m4 Menubar switch: the old menu's fact is now told inside `dismissShown`, before the target's
  `requestOpen` (it was a task later). This matches menubar.md 2.2's step order, but no event-log
  row asserts the order (the plan asked for the audit). Suggest one row.

## Nits

- `onToggle`'s `takeBefore()`: if an engine fires no `toggle` for a coalesced hide+show
  (`reshow`), `{ echo: true }` stays until the next closing `beforetoggle` overwrites it; only a
  fallback `toggle` (its `beforetoggle` unheard) in between would misread it as an echo.
  Negligible.

## Checked, fine

- Library hides (`setOpen(false)`, Close parts, item activation, step outs, `closes.hide`): echo
  marked before `hidePopover()`, consumed by `noteBefore`; nothing told at either event.
- Close on a controlled Root without `openChangeAction`: the recorded `"activate"` intent and its
  click win at the `beforetoggle`.
- JS-free log: close at `beforetoggle` with `false` (not the DOM), the `toggle`'s call dropped
  by the WeakMap guard; hide+show in one task logs close then open; show+hide logs nothing.
- Focus: fact told while shown; a handler moving focus out keeps it (row 18); `returnFocus` still
  at the `toggle`.
- Exit animations: held from the `beforetoggle` also with `transition` (rows 12, 13 with a
  MutationObserver).
- StrictMode scratch row (controlled, Escape, reopen): one fact, reopens, Chromium and Firefox.
- #159 replay: `told` passed through `attach`; replay ends the wait and tells nothing again.
- Combobox `inputClick` guard: covered by "openOnClick: a label click keeps the text and does not
  reopen".
- HoverCard #273 row `expect.poll`: the assertion is that the attribute comes back before the
  hover checks; the poll does not hide a behaviour change.
- close-watcher-group row 9: deterministic now, retry/tolerance removed.

# Re-review: dev/295 head d65f61dc (rebased on daaf819c)

Delta: f3b9b673 (a row for mutation 5), d65f61dc (M1 fix, 3.9.2.1 table row, CHANGELOG, m1, m3
comment, m4 row). Scratch probes run in Chromium and Firefox on the branch, on 3d6b06b4 (before
the fix) and on master.

## Verdict: MERGE, with two follow-up issues (R1, R2) for the lead to file

### M1 fixed

`PopupFlags.attach(..., ended)`: the same element attached again while `awaitingClose` and the
popup hidden schedules a timer that, if the wait is still the same hide (`hide` counter), the
element still attached and nothing ended it, consumes `before` / the marker, ends the wait, marks
`replayed`, and runs `endLostHide` (mirror, `whileShown` stop, `handleHidden` with `told` / `echo`,
JS-free log). A late `toggle` with no `before` record and `takeReplayed()` only mirrors.

Races checked:
- late `toggle` before the timer: `endClose` ends the wait, the timer bails. After it: `replayed`,
  mirror only. Both orders are safe, so the task-source order does not matter.
- a new hide in between: `beginClose` bumps `hide` and clears `replayed`; the coalesced `toggle`
  reads the new `before`.
- a new show: blocked by `awaitingClose` until the replay; a coalesced old/new `toggle` that finds
  the popup open takes the open path.
- an element swap: `attached !== element` bails; the #159 path takes over.
- StrictMode: a double attach on reveal schedules two timers; the second finds the wait ended.
- an inline consumer ref re-run by the mid-hide fact commit: the popup still reads open there, so
  `hidden()` is false and nothing is scheduled.

Scratch rows, all passing on d65f61dc in Chromium and Firefox (failing in Firefox on 3d6b06b4):
- my M1 rows: `onOpenChange` hides an `<Activity>`; Popover in a `keepMounted` Dialog;
- the same rows controlled and uncontrolled, with and without StrictMode;
- "flash" variants: hide, then reveal in a microtask, before the `toggle`;
- each row: one fact, opens again, a second Escape is one more fact.

The new jsdom rows (toggle lost; lost then late), the flags rows and the browser rows cover it.
The 3.9.2.1 table row and the CHANGELOG entry (appended, nothing else edited) describe the code
accurately.

- m1 fixed (ContextMenuPage).
- m3: I was wrong that mutation 5 is near-dead in practice. f3b9b673's row (show, layout read,
  `hidePopover()` in the microtask after the opening `beforetoggle`, refused, 60 s exit) kills it
  in Chromium, and the comment now names that row.
- m4: the Menubar event-log row was added.

### R1 (follow-up; introduced by #295, contrived trigger): `InvalidStateError` thrown from the apply effect

Setup: a controlled Popover whose parent refuses the fact (no `setOpen`), and whose `onOpenChange`
hides an `<Activity>` around it and reveals it again in a microtask (`setVisible(false);
queueMicrotask(() => setVisible(true))`). Escape. In Chromium 3/3 the reveal's apply effect calls
`showNow` → `showPopover()` and throws "Invalid to show a popover during another show operation"
(`use-apply-open-state.ts:296`, an uncaught error in a layout effect). Firefox passes; master
passes (no commit mid-hide there).

Likely path: the Activity hide's `afterDisconnect` runs `gate.stepOut(false)` → `stepOutPopup`
while the browser's hide is still in progress. That calls `hidePopover()` again, then
`flags.endClose()`, which clears the wait of a hide the step out did not start. The reveal then
finds `awaitingClose()` false and the popup no longer `:popover-open`, and shows it inside the
browser's hide.

Fix direction: a step out (or `afterDisconnect`) leaves alone a popup whose hide is in progress
(`awaitingClose()`), and the M1 same-element path ends it. Needs the reveal before the hide
finishes, which only code in the fact handler (a microtask) can do. Not blocking.

### R2 (follow-up; pre-existing, Firefox): a Dialog's `close` lost the same way

Setup: a non-modal `lightDismiss` Dialog inside a `keepMounted` Popover; open both; click outside
both. Firefox fires the Popover's `toggle` before the Dialog's `close`. The Popover's end of hide
releases its hold and hides its `<Activity>`, which detaches the Dialog's listeners, so the
Dialog's `close` reaches nobody. The Dialog then:
- reports no fact (the log has only "Popover false");
- keeps `data-open` on its Trigger;
- does not come back when the Popover reopens;
- can never be opened again: a Trigger click shows nothing (its `awaitingClose`, begun at its
  closing `beforetoggle`, stays set; the same element reattaches and `attach()` returns).

Identical on master (daaf819c) and on the branch. Chromium is fine: its `close` comes first and
the Dialog reports.

A Dialog in a user `<Activity>` hidden by an inner Popover's fact is not affected: it steps out
and returns. The fix would be the Dialog analogue of the `ended` path: a same-element attach with
`awaitingClose` and `!element.open` replays `handleClose`, guarded against a late `close`. Plus a
row in `fact-order.browser.test.tsx`. The 3.9.2.1 table says that Dialogs are unchanged; the issue
should say that the table's new row does not cover them yet.

## Nit

- The `ended` timer checks `hidden()` only at attach; re-reading it in the timer would make the
  replay safe against a show that bypassed `awaitingClose` (none known).
- `replayed` can linger after a replay whose `toggle` was truly lost, until the next `toggle` or
  `beginClose`. Only a fallback `toggle` (its `beforetoggle` swallowed) of a coalesced show+hide
  in between would be misread. Negligible.
