# Review: #303 on `dev/303` (9aaac43f, memo commit f5aba96c)

Verdict: **acceptable with minor fixes**. No blocker. One follow-up issue (a pre-existing bug,
deviation 1), one should-fix (the design now states something row 9 contradicts), nits.

## What I checked

- `dialog/dialog-popup.tsx` against conventions 3.9.2, 3.9.2.1, 3.9.16.2.1 and dialog.md 2.3, 2.5,
  and against `createPopupFlags` (`internal/overlay/overlay-show.ts`) and `layer-gate.ts`.
- Worktree of `origin/dev/303`: jsdom `src/dialog`, `src/alert-dialog`, `src/drawer` (902 pass);
  browser `dialog-close-kept` and `fact-order` in Chromium and Firefox (66 pass, 2 skipped).
- Mutations, each run against `dialog-close-kept.test.tsx` + `dialog.test.tsx` (jsdom):
  M1 always remove at detach (old code): rows 1, 2, 4, 5, 7, 8, AlertDialog, Drawer fail.
  M2 keep only for a fact (not the echo): row 4 fails. M3 a second listener on re-attach of the
  same element: row 3 (and a #159 row) fail. M4 tag checked after the removal: row 5 fails.
  M5 old element's listener kept at a remount: row 6 + six #159 rows fail. M6 a mounted check in
  `onClose`: 8 rows fail. M7 focus work when detached: row 7 fails. M8 element from `popupRef`:
  8 rows fail. Browser (Chromium + Firefox): M1 fails rows 1, 2, 3, 4, 5, 7, 8; skipping the report
  for a disconnected element fails rows 1, 2, 3, 7. Every mutation claim of the changelog holds.
- All jsdom rows of the new file wrapped in `<StrictMode>` (temporary copy): 11 pass.

## Correctness of the kept listener

- One stable function (`useState`), so a re-attach of the same element is a no-op add; the ref's
  cleanup keeps it only while `awaitingClose()`; the attach drops a kept *other* element's
  listener before adding (the #159 replay takes over). No double report found: remount (row 6),
  hide+reveal (row 3), StrictMode double attach (no wait at mount) all report once.
- Leak: the listener (and through `handlers` the last render's closures) lives on a detached
  element only until its `close` event, which HTML always queues after a closing
  `beforetoggle`; then `onClose` removes it. Bounded by the element's life otherwise.
- Step out: it ends its own wait before or at the cleanup, so nothing is kept for it; a kept
  listener that hears an earlier step out's tagged event skips it before removing itself
  (row 5, M4). Correct.
- Activity hide/reveal, Suspense: same element re-attached -> `kept = null`, `flags.attach`
  returns for the same element, apply waits on `awaitingClose` (row 3 asserts the dialog is not
  re-shown before the event).
- A harmless corner: while a #159 replay is queued `awaitingClose` stays true, so a new element
  detached in that window is "kept" with no close pending. Nothing fires on it (it cannot be
  shown during the wait); the next attach clears `kept`. No action.
- Focus when detached: skipped, as the design says (3.9.2.1 table). Row 7 is the right shape
  (blur to body; a field outside would not discriminate).

## Findings

### Should-fix

S1. `dialog/dialog-close-kept.browser.test.tsx` row 9 pins behaviour that the amended design
text contradicts. conventions 3.9.16.2.1 (last table row, "a press outside both") says both
facts are told in every engine, and 3.9.17 (Dialog with `lightDismiss`) says a right/middle
click outside closes the dialog. Row 9 asserts the opposite. Pinning is fine, but the design (or
at least the row's comment and the CHANGELOG) should name the exception and the follow-up issue
(F1), so the rule and the test do not silently disagree.

### Nits

N1. `dialog/dialog-close-kept.test.tsx:6-7`: the header says the cross-engine rows are in
`internal/overlay/fact-order.browser.test.tsx`; they are in
`dialog/dialog-close-kept.browser.test.tsx` (f5aba96c fixed the memo, not this comment).

N2. `packages/docs/src/pages/DialogPage.tsx` onOpenChange row: "A dialog inside a Popover, Menu
or listbox that the same press closes reports after it" reads as if the press closes the
dialog's container *and* is ambiguous about what "it" is. Suggest: "When one press closes both
the dialog and the Popover, Menu or listbox it is rendered in, `onOpenChange` is called after
that popup's, in every browser, and may be called after the Dialog unmounted with it." Same for
DrawerPage. (Also true only for a left click until F1 is fixed.)

N3. `dialog-popup.tsx` libraryRef: the #159 replay passes `attached: true` unconditionally,
also when a Suspense hide detached the new element before the replay ran (the case the
comment above it names). Then rule-1 focus work can move focus to the Trigger while the Popup is
hidden, which the new "detached: move no focus" rule would not do. Pre-existing; passing
`popupRef.current !== null` would align it. Not required for #303.

## F1 (follow-up issue): a right/middle click outside a non-modal lightDismiss Dialog inside a Popover closes only the Popover

Measured (temporary probe on `dev/303`, Dialog controlled by state above the Popover):

| Engine | Button | Popover keepMounted | Facts | Popover reopened: Dialog shown? |
| --- | --- | --- | --- | --- |
| Chromium | right | no / yes | `Popover/contextmenu` only | yes / yes |
| Chromium | middle | no / yes | `Popover/pointerdown` only | yes / yes |
| Firefox | right | no | `Popover/contextmenu` only | yes |
| Firefox | middle | yes | `Popover/pointerdown` only | yes |

A left click on the same spot reports both and the Dialog stays closed.

Cause: `outside-press.ts` closes the Popover through `dismissShown` -> `hideLayer`, which steps out
the popups shown inside it (`closeNested`) synchronously in the `contextmenu` / middle
`pointerdown` dispatch. The Dialog's own listener (`listenDialogOutsidePress`, window, bubble)
runs after the document listener by design ("after the popups inside the dialog ... innermost
first"), which is right for a popup inside a dialog and wrong for a dialog inside a popup: it
finds the dialog already closed by the step out. A step out is no fact, the open state stays
`true`, so the Dialog comes back when the Popover opens again (in the unmounting case too,
because the state survived). With a left click the order is different: the Popover's hide is the
platform's light dismiss, whose step out of the nested dialog comes later, after the Dialog's own
`click` handler dismissed it.

Pre-existing: independent of #303 (no close of the Dialog's own is pending, the kept listener is
never involved); it dates from #292 (Dialog right/middle-click dismissal) on top of the #259
`hideLayer` step out. Not a merge blocker for #303.

Is it a bug? Yes: it violates 3.9.17 (lightDismiss Dialog closes on a right/middle click
outside) and the 3.9.16.2.1 row "a press outside both: both facts", and one gesture class
(left vs right/middle) gives different open state for the same stack.

Fix direction: make the outside-press order structural, not by listener phase. Let a
`lightDismiss` dialog join the `outside-press.ts` registry (an entry whose "shown" test is
`dialog.open` and whose dismiss records the intent and calls `requestClose()`), so the existing
innermost-first sort by nesting depth covers dialogs and popover parts together. A Dialog in a
Popover is then dismissed (a fact, `details.event` the press) before the Popover's `hideLayer`,
whose step out finds it not shown; the #303 kept listener reports it at `close` even when the
Popover's hide unmounts or hides it. A Popover in a Dialog keeps today's order (deeper first).
Alternative, narrower: in `onOutsidePress`, before `dismissShown(entry)`, dismiss the shown
lightDismiss dialogs nested in `entry` that the press is outside of. Rows: right and middle
click, keepMounted on/off, Dialog controlled above, in all three engines; and the existing
"Popover in a lightDismiss Dialog, right click" rows must keep their order.
