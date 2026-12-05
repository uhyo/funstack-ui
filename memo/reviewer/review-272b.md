# Review of dev/272b: #272 review follow-up (60b31db7)

Reviewed 2026-12-05 against `memo/reviewer/review-272.md`, `memo/developer/issue-272.md`,
dialog.md 6.2, testing.md 10.3 and the CHANGELOG entry. Branch CI 47482925079 green.

## Verdict

**Merge**, resolving the `popover.test.tsx` conflict as below (more than the expected CHANGELOG
conflict, but mechanical). Every new row catches its mutation; the stress mode is opt-in and
works; the design text and CHANGELOG are fine. Two nits, no action required.

## Mutations (scratch worktree, restored after each)

| Mutation | Row | Result |
|---|---|---|
| `onClose` no longer skips the tagged step-out event | "a step out moves no focus to the Dialog's Trigger at its close event" | fails at the focus-spy line (dialog.test.tsx:1404) |
| same, with the old `focusWasInside.current = false` restored in `stepOut` | same | fails, at the reopen check (`popup().open` true, :1411): the event is then a fact |
| `handleClose` condition reduced to `wasInside` | "focus that enters after the record ..." | fails (:1374) |
| `returnFocusToTrigger` ignores `canFocus` | Popover "... when focus fixup ran before the toggle (#272)" | fails (:2098; popover-focus.test.tsx:457 after the merge) |

The developer's "fails without the skip, with or without the clear" holds. With the clear back,
the failure comes from the open-state check, not the focus check, which is fine: the clear is
gone and the row pins the skip.

The L1 analysis holds. Only `handleClose` reads the record. The tagged event never reaches it.
Every `close()` / `requestClose()` / light-dismiss close fires `beforetoggle` first, and that
re-records. The #159 replay needs the wait, and the step out ends that wait. Removing the line
is the right call over a row that could not observe it.

## Stress mode

- Gated on `FUNSTACK_FOCUS_FIXUP=microtask` (and `typeof window`). With it unset, the setup file
  does nothing. Default `test:jsdom`: 7481 passed, 1 skipped, same as with the mode on.
- `jsdom/lib/.../focusing.js` resolves to the same `jsdom@31.0.1` copy vitest uses (a direct
  devDependency). It throws in opt-in mode if a future jsdom drops `_requestFocusFixup`. Good.
- The mode works: the pre-#272 Popover row (37a07608) run alone passed 5 / 6 in the default
  mode and failed 6 / 6 in the stress mode.

## Merge onto origin/master (68 commits ahead of base 2cdc1697)

- `design/CHANGELOG.md`: append conflict. Keep master's entries, then this one at the end.
- **`packages/ui/src/popover/popover.test.tsx`: content conflict.** Master split that file by
  topic (73d3c7be, #270), and the focus rows now live in `popover-focus.test.tsx`. To resolve,
  take master's `popover.test.tsx` and re-apply the branch's Popover hunks to
  `popover-focus.test.tsx`. `git diff 2cdc1697 60b31db7 -- packages/ui/src/popover/popover.test.tsx`
  with the path rewritten applies there with `patch -p1` (offset only, fuzz 2 on one hunk).
- `dialog-popup.tsx` and `dialog.md` auto-merge. Master's #270 re-open change (`decideAgain`)
  does not touch the record.
- On that resolved merge: build, typecheck, lint (design refs, layering), format:check clean.
  `test:jsdom` 7651 passed, 1 skipped (174 files), the same in the stress mode. The step-out
  and canFocus mutations still fail their rows there.

## Design text and CHANGELOG

- dialog.md 6.2 rule 1: "may move it" is fixed. The fallback is explained. The Popover
  differences are stated: the record is required, and the `canFocus` skip. The step-out
  sentence matches the code.
- testing.md 10.3 matches the setup. CHANGELOG: only the new entry is added. The correction to
  the #272 entry is a new bullet, so the file stays append-only.

## Nits (optional)

- **N1. The record now survives a step out as `true`.** "Every other close takes its own record
  first" assumes the `beforetoggle` listener is attached at that close. The listeners are
  attached in a passive effect keyed on the element. A close that lands before that effect
  (a new element, or right after an `<Activity>` re-show), with the `close` listener attached
  in time, would read the step out's stale `true`. The impact is negligible:
  `returnFocusToTrigger` only acts when focus is on `<body>` or inside. Accepting this is fine.
  The old one-line clear was harmless if anyone prefers belt and braces, but it is untestable.
- **N2. dialog.md 6.2 fallback case.** A consumer's React `onBeforeToggle` is attached to the
  element at commit, before the Popup's effect listener, so the record sees its focus move. Only
  a native listener added after mount reaches the fallback. The wording ("a `beforetoggle`
  listener added after the Popup's") is accurate. A note is optional.
