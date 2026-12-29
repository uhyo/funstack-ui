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
