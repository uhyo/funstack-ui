# #300 implementation plan: `details.keepDraft()`

For the developer. The rules are on branch `docs/300`: conventions 2.2, 2.4.2 (new), 3.3.1
(rules 4, 5, 11), `text-field.md` (5, 4.2, 9, 14), `number-field.md` (4.1, 2.4, 9.1, 12), and the
changelog entry "#300: `details.keepDraft()`" (NumberField's test plan is there). Read 2.4.2
first; this file is only the order of work and the traps.

**The message is decided** (2026-12-07): `keepDraft(message)`, shown by `Field.Error`
(changelog entry "#300: the message"). Section 6 is part of the work. The Field does not speak
the message (`ariaNotify()` is not in v1); the docs examples keep the application's toast.

## 1. The signal (`internal/`)

- `internal/types.ts`: `DraftKeepable { readonly keepDraft: (message?: string) => void }`, exported from
  `@funstack/ui/types` and the root entry next to `Rejectable`.
- `internal/action/action-details.ts`: `keepDraft` is the third virtual property (`get` / `has`
  traps, write rejected like `event` and `reject`). Served only when the caller attached one,
  so every other action's `details.keepDraft` is `undefined` and `"keepDraft" in details` is
  `false`.
- `internal/action/call-action.ts`: an opt-in for the caller ("this dispatch may keep its
  draft"). Read at the settle with `reject`. Outcomes:
  - `keepDraft()` called: throw a second frozen sentinel. `isHandledRejection` is true for it
    (the two hooks must swallow it exactly as today), plus a new `isKeptDraft(error)`.
  - both called, either order: the kept sentinel, and one dev warning.
  - called after the settle: no effect, one dev warning (copy the wording pattern of `reject`).
  - a real throw wins over both, unchanged.
- `useControllableAction.dispatch`: pass the opt-in through, for writing and `stateless`
  dispatches. `onReject` already runs "when the action rejects, before the error takes its
  route"; give it the error (or add `onKeepDraft`) so the component can tell the two. Amend
  `design/internal-hooks.md` 3.4 in the same commit.

## 2. TextField (`text-field/text-field.tsx`)

- `keptRef` becomes `{ text, kind: "invalid" | "refused" }`. Add `unsaved` (state; set with the
  kept draft, survives `writeDraft`, cleared by `clearDraft`; reported `false` when
  `draft === optimistic`).
- `commit` needs to know blur from the commit key. Step 4 of text-field.md 4.2:
  `invalid` and still invalid: return. `refused`: blur returns, the key falls through.
- On the kept sentinel, in `onReject`: only if this dispatch is still the component's latest
  and `draftRef.current === null`, set the draft to the dispatched text with kind `refused`.
  The existing invalid path (`stateless`) keeps its own token logic; `keepDraft()` there is a
  no-op for uncontrolled (already kept) and the restore for controlled.
- `data-unsaved`, `state.unsaved`, the owned-keys list in the JSDoc.

**Trap: no frame with the saved text.** `onReject` runs after the action's `await`, so
`setDraft` there is urgent and commits before the optimistic value reverts at the end of the
transition. Prove it: a jsdom row that records the input's `value` at every commit
(`useLayoutEffect` in a probe, or a `MutationObserver`-free read in `render`) and asserts the
saved text never appears between the dispatch and the settle; and the browser row for the
caret. If React batches the two the other way round in some path (a synchronous action that
calls `keepDraft()`), restore the draft before the hook's own state write instead.

**Trap: the platform's edit flag.** The draft must be restored with the same string React last
wrote, so react-dom writes nothing to `input.value`. The browser row with `minLength` checks
`tooShort` after the settle.

## 3. NumberField (`number-field-root.tsx`, `internal/action/use-step-commit.ts`)

- Remember the gesture's text when a commit is dispatched: the typed draft string for
  `source: "input"`, else `format(next)`.
- The wrapped commit action (number-field.md 2.4): on the kept sentinel, for the latest commit
  with no draft open, in **both** modes: skip the `"dismiss"` step, set the draft to the
  remembered text, write the hidden input to the number. Reuse the invalid kept draft's
  machinery (`commitStateless`'s kept state) with a second kind, so the end-of-kept-draft
  `"dismiss"` notice comes for free. That notice is uncontrolled-only today because a kept
  draft was; for kind `refused` it is sent in controlled mode as well.
- Enter on an unchanged refused draft: a full gesture (`step` + `commit`). Check the no-op test
  in `step`: it compares with the shown value, which is the saved number, so it dispatches.
- `data-unsaved` on Root and Input, `state.unsaved` in the one state object.
- The adopt-every-step parent: the restored draft equals `format(shown)`; `unsaved` must read
  `false` and Escape must not be consumed (the existing `draft !== format(shown)` test).

## 4. Tests

- `call-action.test.ts`, `action-details.test.ts`, `use-controllable-action.test.tsx`: the
  signal's rows (section 1).
- `text-field.test.tsx`, `text-field.browser.test.tsx`: the `keepDraft()` rows of
  text-field.md 14. `text-field.types.test.tsx`: `keepDraft` on the action's details, not on
  `TextFieldValueCommitDetails`; `state.unsaved`.
- `number-field.test.tsx`, browser, types: the changelog's NumberField plan.
- A type row that `details.keepDraft` does not exist on another component's action
  (`Switch`, `Slider`'s commit, NumberField's `valueChangeAction`).
- Mutations worth running: blur retrying a refused draft; the key not retrying; `unsaved`
  cleared by an edit; the `"dismiss"` step sent at the refusal.

## 5. Docs, skill, example

- TextField and NumberField pages: the state field, the attribute, the `details` call, and the
  first failure example changed to `keepDraft()` with `reject()` second (text-field.md 5).
  Remove the "adopt the text and keep your own flag" recipe.
- The page that documents `details.reject()`: one paragraph and a link.
- `skills/funstack-ui-knowledge`: the items that tell an agent to catch, toast and
  `reject()` (dogfood 11 followed items 4 and 5 into F10) get "for TextField and NumberField,
  `keepDraft()`".
- `packages/example`: a notes textarea with a failing save.
- A changelog entry for the implementation.

## 6. The message (`keepDraft(message)`)

Rules: conventions 2.4.2 "The message", field-form.md 2.1, 2.2, 7.1, text-field.md 7 and 8.

- `DraftKeepable.keepDraft` is `(message?: string) => void`. `callAction` keeps the last
  message; the kept sentinel cannot carry it (it is a shared frozen object), so return it
  beside the sentinel (a per-call record the caller reads in `onReject`). An empty string is
  no message.
- The control holds `refusalMessage` next to its kept draft: set with the restore, cleared in
  `writeDraft` (the user's edit), at every commit dispatch and in `clearDraft`. For NumberField
  also by a step. It is separate from `unsaved`, which survives the edit.
- `useFieldControl({ refusalMessage })`: the control passes it on every render; the Field
  stores what its control reports (urgent state, as the rest of the display state, field-form
  2.4) and computes `invalid` and `messages` with it. No `setCustomValidity`, no `dismissed`
  flag, no focus, not part of `showsServerError` (the Form's server-error focus must skip it).
- **Trap: same commit.** The message must be in the DOM in the commit that shows
  `data-unsaved`, and gone in the commit of the keystroke that dismisses it, or the control's
  `aria-describedby` names an element that is not there (the #217 rule: an id is listed only
  while its part is mounted).
- **Trap: `details.valid` of the retry.** It is computed from the validity element; assert it
  is `true` for a retry of valid text with a message shown.
- Outside a Field the message is dropped without a warning.
- Tests: text-field.md 14 "Inside a Field, `keepDraft(message)`", the changelog's field-form
  plan, NumberField's copies. Docs: the Field page (`invalid` and `messages` wording, a
  TextField-in-a-Field example with `Field.Error`), and "say it in a toast as well" on the
  TextField and NumberField pages.

## 7. Questions to send back rather than decide

- Any path where the draft cannot be restored without a visible frame of the saved text.
- Whether a dev warning is wanted when `keepDraft()` leaves nothing unsaved because the parent
  adopted the value (2.4.2 item 9 says no warning; NumberField's adopt-every-step parent would
  hit it on every failure).
