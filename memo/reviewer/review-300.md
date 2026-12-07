# Review: dev/300, `details.keepDraft(message?)` (#300)

Reviewed `origin/dev/300` at 27480f1e against `origin/master` (merge base 422ec18b).
Verdict: **FIX FIRST** (two bugs, both in the Field's refusal message; the rest is sound).

## Must fix

1. **The message shows when `keepDraft()` leaves nothing unsaved** (PO decision: the message is
   tied to the unsaved state, and text-field.md 8 says "for as long as the text is unsaved and
   untouched"). `keepDraft` in `text-field/text-field.tsx` and `keepRefused` in
   `number-field/number-field-root.tsx` call `reportRefusal(message)` unconditionally, while
   `unsaved` is computed as `unsavedMark && draft !== null && draft !== shown`. Probe (jsdom):
   - TextField, controlled parent that adopts `next` and calls `keepDraft("Not saved")` in a
     Field: `data-unsaved` absent, `aria-invalid="true"`, `Field.Error` = "Not saved".
   - NumberField, the adopt-every-step parent that number-field.md 4.1 names, inside a Field,
     `keepDraft("Not saved")` on a button step: value 2, not unsaved, Root `data-invalid`, error
     "Not saved". Every failed save of that common pattern shows an error on a field that is
     not unsaved; Escape is not the field's there (draft equals shown), so only an edit or a
     commit removes it.
   - The developer memo records it as a known edge ("with an adopting parent inside a Field,
     the message still shows"); the PO decision has not landed on the branch or on master.
   - Fix: report the message only while the control is unsaved (derive what is reported from
     `unsaved`, or withdraw it when `draft === shown`); also covers an outside controlled value
     that later equals the draft. Add a TextField and a NumberField row; amend 2.4.2 / field-form
     2.2 with the rule and a changelog entry.

2. **A refusal that settles after the control left its Field puts the message on the Field.**
   `useFieldControl` withdraws the message in its unmount cleanup, but the settle comes later:
   `useControllableAction` calls `onReject` with `latest: id === latest.current` and no
   connection check, and `useStepCommit` checks only `seq === commitSeq.current`. Probe: a
   `{show && <TextField/>}` inside `Field.Root` with `Field.Error`; blur, unmount, then the
   action calls `keepDraft("Not saved")`: the Root has `data-invalid` and the error reads
   "Not saved" with no control in the Field, and it never goes away. Same inside a hidden
   `<Activity>`. Conventions 2.4.2 items 2 and 12: no effect once the owner is gone.
   Fix: pass `latest && connected.current` (or a separate `connected` flag) to `onReject`, and
   the same in `useStepCommit`'s kept branch. Add a row: mutation "remove the
   `useFieldControl` cleanup" survives today, so the unmount path has no test at all.

## Minor

3. Test gaps (mutations that survive, 924 jsdom rows of text-field, number-field, field, form,
   internal/action):
   - `use-step-commit.ts`: dropping `seq === commitSeq.current` in the kept branch survives.
     The NumberField "superseded commit" row leaves a draft open, so the draft guard hides it;
     add commit 12 (slow, `keepDraft`) then commit 13 (resolves), 12 must not come back.
   - NumberField invalid stateless commit with `keepDraft("m")` in a Field: replacing
     `showRefusal(message)` with `showRefusal(undefined)` in `onKept` survives.
   - The unmount row of item 2.
4. `design/components/field-form.md` 2.2 pseudo-code still says `refusalMessage` "from the
   control, 7.1"; 7.1 now has `reportRefusal`. Rename for consistency.
5. NumberField docs ("A parent that adopts every step ... not `data-unsaved`") should also say
   "and no message" once item 1 is fixed.
6. Merge: two textual conflicts with master (#299 landed after the base): `design/CHANGELOG.md`
   (keep both entries, master's first) and `SKILL.md` (item 3/the EventLogProvider line; keep
   #299's text and the branch's keepDraft wording).
7. Not a defect, a design note for later: a Form.Root submission that saves the text does not
   end the kept draft or its message (only a reset does). React resets an uncontrolled form
   after a form action, so the common case is fine.

## Checked and correct

- Same commit: the restore is a transition update after the await, entangled with the action's
  scope; Profiler row shows draft, `data-unsaved`, message and end of pending in one commit, no
  frame with the saved text, no dangling `aria-describedby` id. A keystroke after the settle
  wins (urgent updates after the queued transition).
- Overlaps (TextField): superseded dispatch and a draft opened before the settle: nothing.
- Retry: commit key re-dispatches unchanged text, blur does not; invalid kept draft still not
  re-dispatched; key then blur is one dispatch.
- Controlled vs uncontrolled, outside value (draft wins, Escape shows the new value), form
  reset, `disabled` / `readOnly` (also after an edit), Escape (consumed, mark and message gone),
  `"platform"` commits (refused reset keeps reset text), NumberField `format(next)` for typed.
- `callAction`: keepDraft wins over reject either order with one dev warning, a throw wins,
  late call warns once per function, empty string = no message, inner `callAction` without the
  opt-in strips it; `reject` path and other callers unchanged (full jsdom suite passes except
  `directives.test.ts`, which needs a build).
- Field: `invalid`, `messages` with the refusal first, `aria-invalid`, `aria-describedby` only
  with `Field.Error` mounted, no `setCustomValidity`, `validity.valid` and the retry's
  `details.valid` true, `requestSubmit` submits and moves no focus.
- Types: `keepDraft` only on TextField's and NumberField's `valueCommitAction`; not on Switch,
  Slider's commit, NumberField's `valueChangeAction`; named details types unchanged.
- CHANGELOG: append-only (two new entries at the end, no existing entry edited).
- Docs: TextFieldNotes (Field + toast + `keepDraft(message)`) is a correct pattern to copy;
  Action props, Field, TextField and NumberField pages match the code.
- Mutations killed: refusal-last ordering, `keepDraft: false` on platform commits,
  `!latest` guard, draft-open guard (TF, NF), keepDraft-loses-to-reject, `unsaved` without the
  draft-equals-shown test, disabled ignoring an edited unsaved draft, NF `reportRefusal` dropped,
  TF stateless message dropped.
