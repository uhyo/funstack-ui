# Review of refactor/270-a6, commit f24f183d (A6: Dialog.Popup catches up with the popover hook)

Reviewed 2026-12-06. Only f24f183d. The commits under it, a3 (rebased) and a4, are out of scope
(a4 is rev-272b's).

## Verdict

**Merge, after rebasing onto master.** The commit preserves behaviour for Dialog, AlertDialog
and Drawer in everything I could drive. Every Dialog mutation I ran is killed, and both a3
review items were applied.

**Merge mechanics.** The branch carries a3 as a rebased copy (2dc68be6), while master has the
original (a913e630, merged as 4e27311b). A direct merge of the branch **conflicts in four
files**: CHANGELOG, the developer memo, `layer-gate.ts` and `use-apply-open-state.ts`.
`git rebase --onto origin/master 2dc68be6 refactor/270-a6` is clean:
- `range-diff` shows the two a3 commits differ only in CHANGELOG context;
- the rebased tree equals the branch tree under `packages/` and `design/`.

So rebase (dropping the duplicate a3) before merging.

## Checks (branch head)

- tsc, lint, format: clean. Full `test:jsdom` (after build): 7651 pass.
- Browser (Chromium + Firefox) dialog, alert-dialog, drawer, internal/overlay, popover, menu,
  hover-card, toast: 2011 pass.

## Mutations (scratch, Chromium for browser)

| Mutation | Result |
|---|---|
| `decideAgain` call removed (the re-open race, review-270-flakes) | 3 jsdom rows fail |
| `#272` fallback `wasInside \|\|` removed | 1 fails |
| step-out tagged closes no longer ignored in `onClose` | 48 browser rows fail |
| `#159` replay off (`mounted.current` branch removed) | 4 fail |
| ref cleanup no longer removes the listeners | 1 jsdom, 19 browser rows fail |
| `submit` listened on the element instead of its root node | 5 fail |

## Callback ref vs passive effect

- **Consumer ref identity (the #271 lesson).** An inline `ref` on `Dialog.Popup` re-runs the
  callback ref on every render. The cleanup removes only the four listeners, nulls `popupRef`
  and `setDialog(null)`; the re-attach puts all of it back. Nothing else is reset: the flags,
  `focusWasInside` and the handlers are refs, and `flags.attach` with the same element replays
  nothing. The `setDialog` null/element pair settles on the same value, so the dialog effects do
  not re-run; the old ref did the same.
  - Probe (Chromium + Firefox, modal and non-modal, branch vs its parent): an inline ref, two
    re-renders while open (2 re-attaches), then Escape, re-open, re-render and a
    `<form method="dialog">` submit. Both trees give exactly one `dismiss` with the `close`
    event, then one `activate` with the `submit`, and the dialog ends closed.
- **Earlier attach (commit vs passive).** The listeners are now in place for anything the
  layout phase does, so a show the apply effect makes in the mounting commit is heard. That
  covers `defaultOpen`, a two-step mount opening, and an `<Activity>` / Suspense reveal (the ref
  re-attaches before the apply effect's quiet return).
  - Before, those `beforetoggle(open)` events reached no listener. So `nextOpenGeneration()` and
    `contentProbe.forget()` did not run for them; now they do, the same as for every later show
    and as Popover always did (its listeners were already in the ref).
  - This is not a pure "no behaviour change". It makes Dialog consistent with Popover and with
    its own later opens, and I found no observable difference. A probe with a `Dialog.Close`
    action pending across an `<Activity>` hide and reveal gave identical results before and
    after, because the pending close keeps the dialog from returning.
  - Worth one sentence in the CHANGELOG entry: "a show in the mounting or revealing commit now
    counts as an opening, as later shows always did."
- **Detach.** The old passive cleanup ran after the remount's layout effects. The ref cleanup
  runs in the mutation phase, before the new element attaches. For #159 that is still correct:
  the lost element's `close` task is never heard by either version, and the replay is scheduled
  by `flags.attach` on the new element (mutation-checked above).
- **Prop changes.** The four listeners are no longer removed and re-added when `modal`,
  `lightDismiss` or `experimental_closedBy` change. Only `listenDialogDismiss` is, still in its
  effect. That is correct: the handlers read the latest props through `useLatest`.

## `reportFact` and `useMountedRef`

- Dialog: `intent?.event ?? event` is reproduced by `recordedEventWins: false`, and the
  returnValue is passed through. `markQuiet` now runs after `takeCloseReturnValue()`; the two are
  independent.
- Popover `toggle`: `intent !== undefined ? intent.event : event` is `recordedEventWins: true`.
  Popover direct report: `intent?.event` with `event` undefined, the same.
- `useMountedRef`: `[]` deps for both (Dialog's `[mounted]` was the same), and `mounted` was
  added to Popover's ref deps (a stable ref, harmless).

## a3 review items

Both applied:
- `layerCloses` is now `whenHidden() === "closes-with-layer" ? closeWith(direct) :
  stepOut(false)`;
- no `closesWhenHidden` remains in `packages/ui/src`; the four matrices use `whenHidden:
  WhenHidden`.
