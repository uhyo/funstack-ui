# #329 step 1: errors (developer notes)

Rules: `design/conventions.md` 2.4, 2.4.2, 2.4.3, 2.7. History: the 2026-12-29 entry of
`design/CHANGELOG.md`. This file has only what is useful for the next steps.

- **One report function.** `useActionErrorReport(part, connected)` in
  `internal/action/action-error.ts`. The two action hooks and `Form.Root` call it; nothing else
  may. `outsideScope` runs `onError` outside React's transition scope: without it a `setState` in
  `onError` after a synchronous throw is a held transition update.
- **Every pure trigger passes its `part`**, a required argument, so a new part cannot forget it.
- **A synchronous throw through an `async` wrapper is reported a microtask later.** Button,
  Combobox's value and `useStepCommit` are such wrappers. Step 3 makes them synchronous; the rows
  that `await` a microtask before asserting can then be tightened.
- **`FormActionContext`** exists for `<Form.Root render={<Dialog.Form />}>`. Compare by the
  `action` identity, not by presence: a Dialog.Form inside another form's tree is a new form.
- **A transition that never settles in a test entangles the next tests** of the same worker
  (React keeps one global entangled lane). Settle every hold at the end of a row.
- **Mutations**: a mutation of the trigger's scope survives with Button only, because its work is
  asynchronous. Keep a synchronous trigger (Dialog.Close) among the owners of
  `action-error-provider.test.tsx`.
- **Not verified**: the Next.js advice (`unstable_rethrow` in `onError`) follows from its docs and
  from our rethrow row; it was not tried in a Next app.
