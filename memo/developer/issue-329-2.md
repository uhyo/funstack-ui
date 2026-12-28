# #329 step 2: double submit

What is not obvious from the code, for steps 3 to 5.

- `inFlight` and `unsettled` in `use-action-trigger.ts` are two counters on purpose. `inFlight`
  counts runs and times the one `then` of a burst; `unsettled` counts promises and is the guard.
- A part that wraps its action must not wrap it in an `async` function, or a synchronous action
  gets a promise and its second click is ignored. `while-pending.test.tsx` has a row per part.
- A Button whose `action` is a `useActionState` dispatch returns no promise, so it is not guarded.
  Step 3 has the warning for it.
- `Form.Root` compares with the newest pending submission only. Ignoring every submit lost changed
  data (review); field-form.md 3.6 has the rule. The settle effect is too late to end a plain
  action's submission, and the promise is too early for a dispatch, which ends with a state written
  in its own transition, because the form's status can begin and end unseen (hidden form).
- An empty file input puts a new `File` dated now into every `FormData`.
- React replays submissions made before hydration from `document.$$reactFormReplay`, with no
  `submit` event. In tests `innerHTML` does not run React's inline script; the browser row runs it
  by hand.
- Mutations that survived the first round: the guard inside React's `onSubmit` (needed only while
  the form is hidden), the type name queued for a synchronous Button action, and a Close part
  whose `action` disappears during its run. Each has a row now.

Seen, not changed (all older than this step):

- `Dialog.Form`: once its action has settled, the form is idle while an awaited
  `openChangeAction(false)` runs, so another submit runs the action again.
- The reset after the newest submission also clears text typed since, which was never submitted.
  React's own reset does the same.
- A `Dialog.Form` with `keepMounted`, closed during a save: reopening shows the dialog only when
  the save settles (master does the same).
- A `Dialog.Form` with unmounted content that is closed and reopened during a save is a new form,
  so it does not know the first submission.
