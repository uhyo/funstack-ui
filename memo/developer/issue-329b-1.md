# #329 part 1 (items 3 to 6 of memo/architect/329b-notes.md), dev/329b-1

Rules are in `design/`, decisions and changed rows in the CHANGELOG entries of 2026-12-29. Only what is
useful for the next change here:

- `useStepCommit` holds the kept value (`kept` state and ref). `endKept()` is the one way out; a
  parent that adopts every step ends it in a layout effect.
- `useButtonRender` (internal/use-render.tsx) must be used by every part that spreads
  `disabledButton`. The sweep in `render-sweep.test.tsx` finds a forgotten one (it found
  NavigationMenu.Trigger).
- Without `keptBy` two composed parts (Dialog.Trigger with a Button) both keep the focus, and the
  Button's `state.disabled` is wrong.
- `Form.Root`: `settled` must be a transition update after the action's `await`. Urgent, it shows the
  old error while the new result waits for content.
- Test traps: a sync `act` around a blur of a part whose action is pending leaves the render
  suspended; use `await act(async () => ...)`. A sync `rerender` with a pending transition too.
- A reset button's click runs React's reset listeners before the engine writes the values: read
  validity only after writing the target.

After the review (`useLateCommit`, `internal/form/use-late-commit.ts`):

- Removing the `value` attribute of a number input nobody has written to empties it: write the value
  first. React puts the attribute back in updates; the no-deps layout effect removes it again.
- During a click on a reset button React can commit between the listeners, so `resetting` keeps the
  attribute until the reset algorithm has run.
- `details.event` is not enumerable: `toMatchObject({ event })` never matches.
- jsdom has one validation message for every constraint; a row about a changed message needs a browser.
- `fireEvent.change` in a test is a native `change` for the form listeners. Use `fireEvent.input` for typing.

Second review (`internal/user-activity.ts`):

- NumberField's step buttons and the Slider take no focus away from a text (`preventDefault` on the
  press), so a draft elsewhere is not committed by pressing them.
- In a browser row, an error that disappears at `mousedown` moves what is below it, and the click misses.
- jsdom's `FormData(form)` includes disabled options, and `user.upload` sets a `files` property it does
  not read: rows about these need a browser. In jsdom `event.target` of a window event is not
  `document.defaultView`.
- `nextValidity.native` and the Field's slot need a validity element: a MultiSelect or Listbox that is not
  `required` has none, so `validate` shows no error there (older than this branch).

#334: MultiSelect and Listbox render the validity `<select>` for a Field's own message as well
(`useNeedsValidityElement`), after hydration. This replaces the last item above.
