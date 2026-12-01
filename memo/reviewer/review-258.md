# Review of `dev/258` (head 76834c3f), #258

Reviewed 2026-12-01. Diff `origin/master...origin/dev/258`: layer-gate.ts, use-apply-open-state.ts,
use-popover-popup.ts, dialog-popup.tsx, nested-layer-close.browser.test.tsx, layer-gate.test.tsx,
design (popover.md 2.5/2.6, dialog.md 2.5, internal-hooks.md, CHANGELOG), memo/developer/issue-258.md.

## Verdict

**Needs rework** (one blocker; small, local fix). The mechanism (adopt / step out / rejoin) is
sound and the issue's two cases are fixed, but the Dialog step-out leaves a stale
`libraryClose` marker in the most common keepMounted configuration, which swallows the nested
dialog's next real dismissal: the exact class of bug #258 is meant to remove.

## Runs

- jsdom (whole ui package): all pass except `directives.test.ts` (needs `pnpm build`; environment).
- Browser, Chromium + Firefox: `src/internal/overlay`, `src/dialog`, `src/popover`, `src/menu`,
  `src/combobox`: 1243 passed. WebKit not run.
- `tsc --noEmit` clean.
- Spot-check without the fix (layer-gate.ts, use-apply-open-state.ts, dialog-popup.tsx,
  use-popover-popup.ts restored from master), Chromium: 35 rows of nested-layer-close and
  nested-open-on-mount fail. The tests do exercise the fix.
- Probe rows written in a scratch worktree (not committed); the code is quoted below where it
  matters.

## B1 (blocker): the nested Dialog's step-out marker outlives its listener; the next dismissal is swallowed

`dialog-popup.tsx:329-338`. The guard `popupRef.current === element` assumes "ref attached now"
means "the `close` listener will hear the event". It does not hold when the container closes
with **no CSS exit animation** (the default) or in **Firefox/WebKit** (no `<dialog>` exit there):

1. Close commit: `useCloseHold` holds the content through the close commit (`holdDuringRender`), so
   the `<Activity>` is still visible, the nested ref is attached, and the container's apply effect
   runs `hide` (outer `close()`) and then `stepOutNested(false)`: nested `markLibraryClose()` +
   `close()`. Two `close` events are queued: the outer's, then the nested's.
2. The outer's `close` task runs first: `exit.afterClose` finds no animation and releases the hold;
   that commit hides the `<Activity>`. The nested ref detaches and its listener effect is
   disconnected.
3. The nested `close` task finds no listener. **The marker stays set.**
4. Container reopens: `rejoin` / the queue shows the nested dialog again (`showModal()` consumes
   no marker; only a `close` does).
5. The user dismisses the nested dialog (Escape, light dismiss, Drawer swipe): `handleClose` takes
   `echo === true` and returns. **No `onOpenChange(false, { reason: "dismiss" })`, committed state
   stays `true`** while the DOM is closed: the Trigger keeps `data-open`, and the container's next
   close/reopen brings the dismissed dialog back through `rejoin`. If the container also closes
   and is refused (controlled `onOpenChange` that keeps it open), its re-show's `rejoinNested`
   re-shows the nested dialog at once.

Probe (Chromium and Firefox, outer modal and non-modal, all 4 rows fail on dev/258):

```tsx
<Dialog.Root open={open} modal={outerModal} onOpenChange={(o) => setOpen(o)}>
  <Dialog.Popup keepMounted>
    <Dialog.Title>Outer</Dialog.Title>
    <Dialog.Root defaultOpen onOpenChange={och}>
      <Dialog.Trigger>Details</Dialog.Trigger>
      <Dialog.Popup data-testid="inner-popup">...</Dialog.Popup>
    </Dialog.Root>
  </Dialog.Popup>
</Dialog.Root>
// setOpen(false); settle; setOpen(true); settle; Escape
// expect(inner.open).toBe(false)              -> passes
// expect(och).toHaveBeenCalledWith(false, ...) -> FAILS (never called)
```

On master the non-modal-outer rows pass, so this is a regression; the modal rows failed on master
for the old case-1 reason. Confirmed the cause: clearing the marker in the Dialog listener
effect's cleanup makes all 4 rows pass. That exact patch is not the fix to ship: the effect also
re-subscribes when `modal` / `lightDismiss` change, and the echo of a library close in flight
must survive that. Better options: clear the marker at the ref detach when the element is
closed (the release commit detaches the ref before the stale `close` task), or have the dialog
step-out not depend on the marker at all, for example by recording the element it closed and
treating the first `close` from it as the library's. Add a row that dismisses the nested popup after the
close/reopen cycle and expects the callback: no current row dismisses anything after the cycle,
which is why the suite is green. Popover parts are not affected: their marker is consumed by the
reopen's own `toggle` (probe rows passed for Popover).

## S1 (should-fix): focus goes to `<body>` when a container closes with a nested modal Dialog open

`use-apply-open-state.ts:163-169, 187`. The container's library close calls `hide` (outer
`close()`, which restores focus to the outer opener) and *then* steps the nested dialog out. The
nested `close()` then runs its own focusing steps: its "previously focused element" is inside the
now-closed container, so focus ends on `<body>` (Chromium and Firefox, keepMounted or not,
with or without exit CSS). This was already the case on master, where the outer opener also
lost focus. Since this change now owns the step-out order, it can fix it: stepping nested popups
out *before* the container's own `close()` for a dialog container (`!hiddenByLayerShow`) left
focus on the outer opener in all four probe rows (experiment:
`if (!hiddenByLayerShow) gate.stepOutNested(false);` before `markLibraryClose(); hide(element)`). A
popover container must keep the current order (2.6: its `hidePopover()` hides the nested popovers
itself). APG Dialog: closing returns focus to the invoking element. If you do not take it, file a
follow-up issue. The fix needs a design 2.5 rule either way.

## S2 (should-fix, minor): registrations of unmounted nested Popups pile up while the container stays open

`layer-gate.ts:113-117, 138-140`. `adopt` never deregisters; `live()` prunes only when the
container walks, which happens on its hide or show. The two-step mount (#257) applies only with
`transition`, so every nested Popup that mounts (a Menu per row of a virtualised list inside a
long-lived open Drawer or non-modal Dialog panel) adds a gate. Each gate keeps its detached
`<dialog>`/`<div>` (`seen`, `popupRef`) and its driver closure until the container closes.
Unbounded while open. Cheap fix: prune disconnected entries in `adopt` too (amortised), or
deregister in a passive unmount cleanup that tells a real unmount from an Activity
disconnect.

## Nits

- N1. Focus after a rejoin: a nested modal Dialog shown by the container's show (rejoin, or #247's
  mount path) records the container's initial-focus target as its previously focused element.
  Escape on it then returns focus to that element (`outer-first` in the probe), not to the
  nested Trigger. This happened on master too for the mount path. It is the platform's focus
  restore; consider `returnFocusToTrigger` for a library-shown nested dialog, or record the
  limitation in 2.5 "Focus".
- N2. The Popover step-out's marker (`use-popover-popup.ts:311`) is safe only because "the next
  toggle of a hidden popover is an open". A show and a dismissal coalesced into one `toggle`
  in the same task would be read as the echo. Very unlikely; worth one line in the comment.
- N3. `rejoin` closures capture the last run's `ctx.pending`, while `latestInFlight` /
  `latestIntent` are read live. I found no wrong outcome: any state change re-renders the Popup
  and replaces the closure, and an in-flight request makes `settled()` false through the live
  reads. The JSDoc could say which values are live and which come from the last run.
- N4. CHANGELOG: the first #258 entry's "Firefox" bullet is corrected by a second entry, which is
  fine for an append-only log. popover.md 2.5 still describes the dialog marker as safe "only
  while its ref is attached". Amend it together with B1's fix.

## Checked and fine

- StrictMode (double layout effects): adopt is idempotent (Set), `setRejoin` is reset and set again. The
  Menu probe in StrictMode passed: stepped out, back on reopen, no callback, later Escape reported.
- `rejoin` vs a consumer close while the container is hidden: the nested apply runs at
  reconnect (Activity) or on the close commit (held), replacing the closure; a nested popover
  closed in state while the container was hidden stays closed on reopen, and a later
  open + Escape is reported (probe P4).
- Ordering with #247's queue: nested apply (children first) queues, container `showNow` →
  `stepOutNested(true)`, show, `flush`, `rejoinNested`. A nested popup shown by the flush is
  seen as shown by its rejoin (only recurses). No double show.
- #257 step one: a Popup in step one has no element, so its apply returns before `adopt`.
  Nothing to walk.
- No spurious `onOpenChange` in case 1 / case 2 rows, and none in probe rows for Popover and Dialog
  with keepMounted on/off, exit CSS, reopened after or during the exit (Chromium, Firefox).
  Exception: B1, where a callback that should come is missing.
- Non-keepMounted dialog with exit CSS: nested popup leaves at the close's start. This matches
  2.6 (a closing Popover hides its nested popovers at once) and the vision's "the declared
  state wins". The decision is recorded in CHANGELOG. Acceptable.
- Dialog step-out with the ref detached (`<Activity>` hid content before the container's layout
  effect): no marker. The `close` event is ignored by `onClose` (`popupRef.current === null`)
  even if the passive listener has not been disconnected yet. Correct.

## Re-review of 97bad43b (2026-12-01)

Diff `76834c3f..97bad43b`. **Verdict: do not merge yet.** One new blocker, introduced by the B1 fix. The fix itself is a one-line target check.

### Runs

- jsdom `src/internal`, `src/dialog`, `src/popover`: 1499 passed.
- Browser, Chromium and Firefox, `src/internal/overlay`, `src/dialog`, `src/drawer`,
  `src/alert-dialog`: 797 passed.
- B1 probe (keepMounted Dialog with a nested Dialog; close, reopen, Escape; outer modal and non-modal):
  all 4 rows pass now. B1 is fixed.
- S1: a library close of a keepMounted Dialog with a nested modal Dialog open returns focus to the
  container's opener (Chromium, Firefox). Escape on the container is a platform close: the probe
  covered a nested non-modal Dialog or a Popover, with keepMounted on and off. The container is
  reported as dismissed, focus goes back to the opener, and the nested non-modal Dialog is not
  reported and comes back on reopen. The results are the same as on 76834c3f, so no regression.
- S2: `adopt` prunes once the set reaches `pruneAt`, then sets `pruneAt = max(16, 2 × size)`.
  That is correct and amortised O(1). A pruned gate whose Popup is still mounted registers
  again on its next apply run, because `see` runs before `adopt`.

### RB1 (blocker): the capture tagging listener tags a *descendant* dialog's `close`, so the middle dialog of a nested chain is reported as dismissed

`dialog-popup.tsx` stepOut: `element.addEventListener("close", tag, { once: true, capture: true })`.
`close` does not bubble, but it still has a capture phase through every ancestor. Step-outs go
deepest first. Take container C, nested dialog B, and dialog A inside B:

1. A's step-out adds a listener on A and calls `A.close()`.
2. B's step-out adds a listener on B and calls `B.close()`.
3. A's `close` event fires first. On its capture path, B's once-listener tags *A's* event, and is
   removed.
4. B's own `close` event is then untagged. `handleClose` takes no echo, so B gets
   `onOpenChange(false, { reason: "dismiss" })` and committed `false`. B is then not brought back
   on reopen, although the user did nothing.

Probe: C (a Dialog controlled through state) contains B (`defaultOpen`, modal and non-modal),
which contains A (`defaultOpen`). Closing C through state fails 8/8 rows (keepMounted on/off ×
B modal on/off × Chromium/Firefox): B's `onOpenChange` is called once. With the 76834c3f
`dialog-popup.tsx` the same rows pass, so this is a regression from the fix.

Fix, verified with all 14 probe rows passing in both engines: only tag the element's own
event, and remove the listener by hand.

```ts
const tag = (event: Event) => {
  if (event.target !== element) return;
  element.removeEventListener("close", tag, true);
  steppedOutCloses.add(event);
};
element.addEventListener("close", tag, true);
```

It also covers a consumer's own native `<dialog>` closing inside B in that window. Add the
two-level row (Dialog in Dialog in a closing Dialog) to `nested-layer-close.browser.test.tsx`.

### Remaining nits (not blocking once RB1 is fixed)

- RN1. Two step-outs of the same dialog before its first `close` task runs leave two
  listeners. This needs a step-out, a rejoin show and another step-out in one task, for example
  a container closed, reopened and closed again in one task with `flushSync`. Both listeners tag
  the first event, and the second `close` goes untagged and is reported. A per-element pending
  count (a WeakMap of element to number, decremented per tagged own event) would close that gap.
  Very unlikely.
- RN2. The tagged path in `onClose` calls `flags.endClose()`. A tagged event that arrives after
  a later library `close()` of the same dialog has begun (same-task rejoin, then a controlled
  close) would end that close's wait early. Also an edge case; only `awaitingClose` is
  affected, and that close's own event still arrives.
- Tagging approach otherwise sound. Step-out only runs on an open dialog, so `close()` always
  queues exactly one `close`, and it fires even after a same-task reshow or after the element
  left the document. Target-phase capture listeners run before the Popup's bubble-phase
  `onClose` in all engines (DOM "capture first at target"). StrictMode doubling cannot add a
  second listener: the second step-out sees the dialog closed. In the earlier failing order (the
  container's `close` task releases the hold first), the tag leaves nothing behind.
