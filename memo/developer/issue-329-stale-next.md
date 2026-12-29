# #329, trial 13: a removed value came back in a multiple Combobox

- Cause: React's `useOptimistic` in a render that is under way when the action settles; see
  internal-hooks.md 3.4, "Patches", and the CHANGELOG. The defect needs three things: an earlier transition
  that waits for data (the reload after the save before), entangled with the action's own (both update the
  same `useTransition` queue); that data loads; the action settles while React renders it.
- Why the trial's own repro never showed it: its page renders in a few milliseconds. With a reload whose
  content takes 100 ms to render it fails every time, in plain React too.
- `updateReducerImpl` drops an optimistic update when its revert lane is in the render lanes. While the
  action is pending it throws the action's thenable instead; at the settle that thenable is gone, and
  the updates made then are queued behind the render that is under way.
- In the trial's app, "wh" + Enter within 60 ms of the last key adds the text "wh" on a busy machine
  (`allowCustomValue` with `autoHighlight`): the trial's finding 2, not this defect.
- `useTransition`'s `pending` ends early in the same render. It matters where a value is shown "while pending":
  `live` of `useStepCommit`. Hence `useOwnTransition`; do not use a bare `useTransition` for an action's pending.
- Firefox fires `change` on a range only when the value differs from that of its last `change`; writing the
  input in between does not count.
