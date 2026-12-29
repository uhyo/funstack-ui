# Issue 329, queue step 1: turns for values

Design: conventions 2.5, internal-hooks 3.4 "Turns". Code: `use-turns.ts`, `use-controllable-action.ts`.

## React facts found on the way

- **A render error is not shown while an async action is pending.** React retries a failed render with
  every pending lane; the entangled action lane then suspends it, so the boundary (and every ordinary
  update of the root) waits for the action. Anything that waits for a commit from inside an async
  transition can deadlock on this. That is why a turn has a fallback and why an owner that rethrows
  takes its waiting acts out of their transitions (`lost`).
- Under `act`, a boundary that suspends while an async transition is open renders forever, without any
  library code. Such rows must be browser rows with a real root.
- React keeps the optimistic patch of a finished dispatch while any other async action is pending. So
  the patches on screen are enough to rebuild a set's `next`; a separate list of resolved changes was
  written and removed again (the 1500-seed model passes without it).
- Two programmatic `.click()`s in one task both read the first render. In a browser row wait a task
  between them.

## Tests

- `turns-model.test.tsx` finds hook mistakes within the first 150 seeds. For a bigger run copy the file
  and raise the loop.
- A mutation that survives on purpose: `at >= due` in `committed` (a commit older than the turn that is
  due needs a passive effect that runs after the 1-second fallback and the next settle).
- `settleOpenDeferreds` (helpers) runs in rounds, because settling one call starts the next.

- `vitest.setup.ts` fails a test in which a turn came by the 1-second fallback. A row that provokes
  it calls `takeLateTurns()` and asserts the count.
- What `useStepCommit` counts (`commitSeq`) is counted where a commit is made. A new way to commit
  must count itself too (`commitKept` did not, after the merge of 329b-1).

## Left for the next steps

- `useActionTrigger` (steps, TagGroup), overlay facts and `Form.Root` still overlap. When
  `useActionTrigger` gets turns it needs the same `lost` handling: `useActionErrorReport` returns
  whether the owner's render throws from now on.
