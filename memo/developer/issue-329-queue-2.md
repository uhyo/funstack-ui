# #329, turns, steps 2 to 4 (`dev/queue-2`)

Continues `issue-329-queue-1.md`.

- `useTurns.during(call)` is the only place that takes a turn. The owner passes it when the promise has
  settled, after its own write or report; forgetting that blocks the owner for good.
- `callInTransition` for an action called at its turn: after an `await` React no longer knows the scope.
- Overlay facts: `tell` in `use-controllable-action.ts`. What a fact told late needs, and the model
  (`popover/popover-turns.test.tsx`) found one after the other: `unanswered` from the event on (`untold`),
  `latestIntent` not overwritten by the answer to the older request, `waited` kept until the deferred
  value has the write, and `repeatsLast`, or one close calls `navigation.back()` twice.
- An `expect` inside an action does not fail the test: the library reports the throw. Collect what is
  wrong in a list and assert it outside.
- With React's transition path, an open action's own `setOpen(true)` does not show the popup before the
  action has settled. A test of "dismissed during a slow open" needs another action pending first.
- `Form.Root`: a submission React replayed at hydration cannot make anything wait (its promise is
  invisible, and the form's status would wait for the one that waits).
- `listbox-hydration.test.tsx`, "a pick during the window; its transition commits once the boundary
  hydrated" failed in 2 of about 20 full jsdom runs (`data-pending` gone too early, line 153). Not reproduced
  alone, under CPU load, or with other transition lanes. Cause unknown.

## Rule 4: the action of the act (user decision, 2026-12-29)

- `useTurns` waits for no commit any more. The parts of `issue-329-queue-1.md` about the commit after the
  settle, the 1-second fallback and view transitions are history.
- React holds a render error while an async action is pending. A component that throws in the update after a
  settle therefore still delays that update and all later ones until the waiting calls have settled; it no longer
  stops them. `lost` is still needed, for the same reason.
- `Change.onto` in `use-controllable-action.ts`: the ground of a controlled set's change that waits. "Another
  record" and "the parent cleared the set" look the same at the turn, so both are ignored.
- `validity` is a function that returns the check, because the Field's `validate` and form data must be read
  at the act and the `next` is known at the turn.
- `during` passes the turn at once: the waiting act continues in a
  promise reaction anyway, after the write of the call.

## Review of queue-2

- `reached` in `use-controllable-action.ts` is now what is in effect after the last call, also after a failure
  (the value from before it). The committed value is no proof of that after an uncontrolled fact, hence `null`.
- Not covered: a request made while nothing runs, after a failed open whose end another action still holds on
  screen. It is called in the event as always (`false` for a popup that never opened).
