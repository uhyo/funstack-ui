# #308: a popover hide that gets no `toggle` still ends

Branch `dev/308`, worktree `../funstack-ui-dev308`. Plan `memo/architect/308-plan.md`; changelog
"2026-12-09, #308 implemented".

- Part A as the prototype: `PopupFlags.watchClose`, armed at the closing `beforetoggle` after
  `beginClose()`. `attach` lost its `ended` argument; a same element attached again returns
  at once. The old unit rows were rewritten against `watchClose` (one timer is not enough, two
  are: `advanceTimersToNextTimer` twice).
- Part B: `running-hides.ts` module set; `noteOpening` is the first thing in the opening branch,
  so a routed open that is then cancelled still forgets it. Dialog `openDialog` checks it
  before `takeQuiet()`.
- R5: Dialog.Close is the library's own close, so no `onOpenChange(false)` to unmount on; the
  row waits for the dialog to be closed instead.
- The #304 microtask rows with Escape fail in Firefox when the check is not armed: they relied
  on the removed same-element replay, and now on `watchClose`.
- "check ignores hidden()": no browser row in overlay/popover/menu/context-menu notices.
- Mutation runner: scratch `mutate308.py` (string replace, run, restore).
