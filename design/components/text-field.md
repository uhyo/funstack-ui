# TextField

Status: **accepted** and implemented (#181, user decision 2026-11-27; the textarea's commit
key of section 4.2 and the `search` warning text of section 1: #196, #197, user decision
2026-11-28). The prior-art research, the options that
were not taken and the decisions are in `design/CHANGELOG.md`, entries "#181" and "#196,
#197". Follows `design/conventions.md`; where this document and the conventions
disagree, the conventions win.

Inputs: `docs/vision.md`, `design/conventions.md` (2.1, 2.3 to 2.7, 3.1 to 3.6, 4, 15),
`design/internal-hooks.md` 3.8, `design/components/number-field.md` (the draft-and-commit
model this component copies), `design/components/field-form.md` (4.3, 7, 12),
`design/components/otp-field.md` (one input that is both the surface and the form control),
prior art (Ark UI `Editable` and its Zag machine, Atlassian `InlineEdit`; React Aria, Base UI
and Radix ship no such component), HTML (`change`, `contenteditable="plaintext-only"`,
`field-sizing`), notes in `memo/architect/text-field-notes.md`.

A text field that **saves itself**. The user types freely; when they are done with the text
(they leave the field, or press Enter) the field asks for the new value through an action, shows
`data-pending` while the save runs. A save that fails either keeps the text in the field, marked
`data-unsaved` (`details.keepDraft()`, or a throw, which is also reported), or goes back to the
saved value (`details.reject()`). Escape puts the saved text back. It is NumberField without the
number: the same draft, the same commit, the same pending and rollback, on one `<input>` or
`<textarea>`.

It is **not** the library's text input. A text control with no commit action has no library
state and stays the native element or `Field.Control` (field-form.md 4.3).

## Decisions at a glance

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Shape | A single-element component, `TextField`, from `@funstack/ui/text-field`. Renders `<input type="text">`; `render={<textarea />}` for several lines. No Root, no Label, no Preview, no trigger parts (section 1). |
| 2 | State | `value` / `defaultValue` (`string`, `""` is empty) are the **saved** text. The text being edited is the **draft**: urgent, internal, never an action (NumberField decision 3). |
| 3 | Action | One: `valueCommitAction(next, details)`, once per edit, awaited in the component's transition (`useControllableAction`). No per-keystroke prop of any kind (section 2.1). |
| 4 | Commit | **Blur** and the **commit key**: Enter in an `<input>`, Ctrl+Enter or Cmd+Enter in a `<textarea>`, where Enter alone is a new line. A draft equal to the shown value commits nothing. Never while composing with an IME. The key commits and nothing else: submitting a form from a textarea is the consumer's (sections 4.2, 7). |
| 5 | Revert | **Escape** with an edited draft puts the saved text back and consumes the key (conventions 15), so an enclosing dialog stays open; a second Escape is not the field's (section 4.3). |
| 6 | A save that fails | The value is written when the action resolves, so a failed save never changes it. What the field then shows is the action's choice: `details.keepDraft()` or a throw keeps the text as an unsaved draft, and the commit key tries again; `details.reject()` shows the saved text again (conventions 2.4.2, 2.4.1; section 5). A draft the user has opened meanwhile stays in every case. |
| 7 | Exposure | `data-pending`, `data-unsaved`, `data-disabled`, `data-invalid` (in a Field) on the element. `state.value` is the shown value (optimistic), `state.text` the shown text (the draft while one is open), `state.unsaved` says a commit left that draft unsaved. No `data-dirty`, no `data-editing` (`:focus`). |
| 8 | Forms | One element: it carries `name`, the constraints and the text the form posts (OTPField's shape, no hidden input). Reset and text typed before hydration are `"platform"` commits. Inside a Field it registers like every FUNSTACK control and keeps its own `data-pending` (section 7). |
| 9 | Accessibility | A native `textbox`, always present, named by its label. No read view that turns into an input, no built-in string, no announcement of pending. What the user is told about a save or a failure is the consumer's element (section 8). |
| 10 | ViewTransition | No `transition` prop (NumberField 11). Types `fsui-text-field`, `fsui-text-field-commit`. |
| 11 | SSR | `"use client"`. The server HTML is the input with its value; before hydration typing works and is adopted at mount; nothing is saved without JavaScript (section 10). |

---

## 1. Anatomy

```tsx
import { TextField } from "@funstack/ui/text-field";

// A document title: saved on blur or Enter; a save that throws leaves the text unsaved.
<TextField aria-label="Title" defaultValue={doc.title} valueCommitAction={renameDocument} />

// Notes, several lines: saved when the user leaves the field, or presses Ctrl+Enter / Cmd+Enter.
<TextField render={<textarea rows={4} />} aria-label="Notes" defaultValue={notes} valueCommitAction={saveNotes} />

// In a Field: the label, the description and validation are the Field's.
<Field.Root name="displayName" required>
  <Field.Label>Display name</Field.Label>
  <TextField defaultValue={user.displayName} valueCommitAction={saveDisplayName} maxLength={40} />
  <Field.Error />
</Field.Root>
```

Rendered HTML for the first example, idle and then while the save runs:

```html
<input type="text" aria-label="Title" value="Quarterly report">
<input type="text" aria-label="Title" value="Q3 report" data-pending="">
```

| Part | Element | Role | Renders from | Notes |
| --- | --- | --- | --- | --- |
| `TextField` | `input` (`textarea` through `render`) | `textbox` (native) | shown text, pending | Owns the value (`useControllableAction<string>`), the draft, the commit and revert keys, form reset and mount reconciliation, the Field registration. `value` (the shown text), `data-pending`, `data-disabled`, `data-invalid`. |

Why this shape:

- **A new component, not a prop of `Field.Control`.** Three rules decide it. (1) Conventions
  2.7: `Field.Control` is a Field part and its `data-pending` is the **form's** submission; a
  control keeps its own `data-pending` for its own action "so the two meanings never share an
  element". A commit action on `Field.Control` would put both on one input. (2) On
  `Field.Control`, `value` / `onChange` are the native pair, passed through: the current text,
  per keystroke. The commit model needs `value` to mean the saved text and the library to own
  `onChange`; one prop name would mean two things depending on whether a third prop is
  present. (3) `Field.Control` also renders a `<select>`, where a draft means nothing. Every
  other control with an action (Checkbox, Select, NumberField, OTPField) is its own component
  that is placed inside a Field; this one is too.
- **One element, no Root.** NumberField has a Root because it is a group: two buttons, two
  inputs, a label that names the group. Here there is one element, and the library's
  one-element controls are single components (Toggle, Checkbox, Switch, Button). A Root that
  renders a `div` around one input would exist for symmetry only. A wrapper that shows the
  pending state is the consumer's element and one selector: `.cell:has([data-pending])`.
- **No Label part.** The name comes from a `<label>`, `Field.Label` or `aria-label`, as for
  Checkbox and Switch.
- **No Preview, no Edit / Submit / Cancel parts** (Ark UI's `Editable`). The read view is the
  same input, styled: `field-sizing: content` makes it as wide as its text, and a border that
  appears on hover and focus makes it read as text until it is used (section 9). An input that
  is always in the document is always in the Tab order, is announced as an edit field with
  its name and value, and needs no focus move and no built-in string. Section 8 has the
  accessibility comparison; what a Preview part would add (rich or truncated read content) is
  section 13.
- **`render={<textarea />}`** is `Field.Control`'s spelling; textarea-only props (`rows`,
  `wrap`) and a ref typed for the textarea go on the `render` element.

Element constraints for `render`: an `<input>` whose `type` is `text`, `tel`, `url`, `email` or
`password`, or a `<textarea>`. Any other `type`, given as a prop or on the `render` element, is
a development warning and is otherwise rendered as given, unsupported: `number`, `date` and the
like have a value the browser sanitises (and NumberField exists), and **`search` is not a
supported type** (below).
Library-controlled attributes (`value`, `data-*`, and inside a Field `id`, `aria-invalid`,
the `aria-describedby` tokens) land on whichever element renders (owned keys, conventions 1.2).

**Why not `type="search"`.** In a search field Escape is the engine's own key: it empties the
field. That clear takes the Escape, as the revert of section 4.3 does: a modal dialog or an
`auto` popover around the field stays open on it and closes on the next one (Chromium and
Firefox, probed; the keydown is not `defaultPrevented`, so the library's own layers would not
see it as consumed). It cannot be turned off and still leave the key to the enclosing layer:
cancelling the keydown stops the clear and the close request alike, and writing the saved text
back after the clear leaves the dialog open on every Escape. So a search field would give
Escape two meanings, "empty the field" and "back to the saved text", and every order of the
two is a rule only this type has (the candidates are in the changelog, "#196, #197"). The
component keeps one Escape rule instead.

A search field that saves itself is `type="text"` with `role="searchbox"`, which is the role
`type="search"` gives, and `enterKeyHint="search"` where the on-screen keyboard matters. The
development warning for `search` names all three. What is not carried over is the engine's clear
button; a consumer who wants one renders a button next to the field. A search box that needs
the engine's Escape, and no save of its own, is a native `<input type="search">` or
`Field.Control`.

---

## 2. States and lanes

| State | Owner | Kind | Lane | Library-owned or browser-owned |
| --- | --- | --- | --- | --- |
| `value` (committed, optimistic) | `useControllableAction<string>` with `valueCommitAction` as its action | the saved text | **transition** (optimistic through `useOptimistic`) | Library-owned; residual browser paths: text typed before hydration, form-state restoration (mount reconciliation), form reset. Uncontrolled state is written when a commit resolves. |
| `draft` | `useState<string \| null>` | the text the user is editing; `null` when the input shows the value | **urgent** (written in the `input` event) | Library-owned, internal: the text of a controlled text input, which React requires to be urgent (conventions 2.6). Not controllable, no action, no handler. Cleared by a commit of valid text, a revert and a reset; a commit of invalid text keeps it (4.2), and an action that calls `details.keepDraft()` gets it back when it settles (section 5). |
| `unsaved` | the component | a commit left the draft in the field, and it has not been cleared since | urgent | Library-owned, set and cleared with the draft (conventions 3.3.1 rule 9). Not controllable, no action, no handler. |
| `pending` | the component | a commit is in flight | | Including the Suspense wait of the render the commit caused. |
| focus, selection, composition, validity | DOM | | | Browser-owned. The component never moves focus and never touches the selection. Validity is read by a Field (section 7). |

```ts
const text = draft ?? optimistic;   // what the input shows; NumberField 2.2 without `live`
```

NumberField's `live` layer is not needed: it exists because a step with a synchronous action
settles between two ticks of a hold. Here the only dispatch is the commit, and `useOptimistic`
holds its value for as long as the commit is pending.

A controlled `value` that changes from outside while **no draft is open** shows at once. While
the user is in the field a draft wins; the new value is visible after the next commit or revert.
A kept draft the user has left is replaced by another value (conventions 3.3.1 rule 11). So a title another user renamed does not replace what this user is typing,
and Escape then shows the other user's title.

### 2.1 One action, and its name

The text of an input is a fact, not a request (vision, principle 3; conventions 2.6): a
keystroke cannot be held, and nothing the library does reports one. What the user asks for is
"keep this text", once, when they are done. That is the commit of conventions 2.1,
`<state>CommitAction`: once per gesture, awaited in the owner's transition, the state owner's
dispatch. The gesture here is one edit, from the first keystroke to the blur or the commit key.

- **`valueCommitAction` only.** NumberField has a second action, `valueChangeAction`, for the
  steps of a gesture (each tick of a held button). A text edit has no steps a consumer could
  act on other than keystrokes, so the step channel would be called exactly when the commit
  is, with the same arguments.
- **Not `valueChangeAction`.** The triple of conventions 3.1 would give that name; 3.1 records
  this component as the exception. On a text
  input it reads as React's `onChange`, per keystroke, which is what field-form.md 4.3 rules
  out; and in the two components that have both names the save belongs in the commit action.
  A reader who knows Slider or NumberField finds the save under the same name here.
- **No `onValueChange`, no `inputValue` pair.** Nothing needs the draft outside the component
  (NumberField 13 keeps the same door closed). A consumer who needs every keystroke uses a
  controlled native input, which is not this component.

---

## 3. Props and types

```ts
/** The details of `valueCommitAction`: `<Component><State>CommitDetails` (conventions 9.4). There is no `TextFieldValueChangeDetails`: the component has no change action. */
export interface TextFieldValueCommitDetails extends ActionDetails {
  /** `"activate"`: the user committed an edit (blur, the commit key). `"platform"`: a form reset, or text adopted at mount. */
  readonly reason: ChangeReason;
}

export interface TextFieldState {
  /** The shown value: the optimistic value (the committed one when nothing is in flight). */
  readonly value: string;
  /** The shown text: the draft while the user is editing, else `value`. */
  readonly text: string;
  /** `text` is a draft a commit left unsaved: it was invalid, or the action called `details.keepDraft()` (`data-unsaved`). */
  readonly unsaved: boolean;
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly required: boolean;
  /** Inside a `Field.Root`: an error is shown for the field (`data-invalid`). `false` outside. */
  readonly invalid: boolean;
}

export interface TextFieldProps
  extends Omit<
    ComponentPropsWithRef<"input">,
    | "value" | "defaultValue" | "onChange" | "onKeyDown" | "onBlur"
    | "aria-invalid" | "className" | "style" | "children"
  > {
  /** The saved text, controlled. `undefined` is uncontrolled. */
  value?: string;
  /** Initial saved text in uncontrolled mode, and its form-reset target (latest). Default `""`. */
  defaultValue?: string;
  /** Once per edit (blur or the commit key), and for a platform change. Commits uncontrolled state when it resolves. `details.keepDraft()` refuses and keeps the text (section 5). */
  valueCommitAction?: ChangeAction<string, TextFieldValueCommitDetails & DraftKeepable>;
  /** Native `name`; defaults to the Field's `name` inside a `Field.Root`. */
  name?: string;
  /** Native `disabled`; or the Field's. */
  disabled?: boolean;
  /** Native `readonly`: the text cannot be edited, nothing commits. */
  readOnly?: boolean;
  /** Native `required`; or the Field's. */
  required?: boolean;
  className?: StateValue<string | undefined, TextFieldState>;
  style?: StateValue<CSSProperties | undefined, TextFieldState>;
  /** Must render a text `<input>` or a `<textarea>`. */
  render?: RenderProp<ComponentPropsWithRef<"input">, TextFieldState>;
}
```

- **Value shape.** `string`; empty is `""`, not `null` (the DOM's own empty text, as in
  OTPField and Select; `undefined` stays "uncontrolled"). The text is committed as typed: no
  trimming, no normalisation. A parent that normalises does it in controlled mode by adopting
  the normalised text.
- **`details.keepDraft`** is on the action's `details` only, like `reject`: the named details
  type does not contain it. A consumer who writes the function apart from the JSX annotates
  `details: TextFieldValueCommitDetails & Rejectable & DraftKeepable` (both exported from
  `@funstack/ui/types` and the root entry).
- **Owned keys.** `value` (the shown text), the three handlers in the `Omit`, `data-pending`,
  `data-unsaved`, `data-disabled`; inside a Field also `id`, `name` / `disabled` / `required` (own or the
  Field's), `aria-invalid`, `aria-describedby` (token-merged), `data-invalid`. The handlers
  are omitted from the type because they are the library's prop-form handlers (conventions
  1.5, as on `NumberField.Input`); `onInput`, `onFocus`, `onKeyUp`, `onPaste`, the composition
  handlers and the rest pass through.
- **Pass-through.** Everything else the element takes: `type`, `placeholder`, `maxLength`,
  `minLength`, `pattern`, `autoComplete`, `inputMode`, `enterKeyHint`, `spellCheck`, `form`,
  `aria-label`, `aria-describedby`. The library sets no default for any of them. In
  particular **no `autocomplete="off"`**: unlike a number or a one-time code, this text may be
  a name or an address the browser should offer to fill.
- `transition` is not a prop. `id` passes through outside a Field and is owned inside one.
- `details.event` is the `focusout` or the commit key's `keydown` for `"activate"`, the `reset`
  event for a reset, `undefined` for text adopted at mount.

Subpath `@funstack/ui/text-field`; the root entry re-exports `TextField` and the three types.

---

## 4. Editing

### 4.1 Typing

Every `input` event (typing, cut, paste, composition, autofill, a spelling correction) writes
the draft with the input's DOM value. Nothing is dispatched. The caret, the selection and the
undo history are the browser's.

### 4.2 The commit: blur and the commit key

- **Blur** (`focusout`): the user left the field, by Tab, by a click elsewhere, or because the
  window lost focus.
- **The commit key** (`keydown`): the key that says "done" without leaving the field.

  | Element | Commit key | Enter alone | After the commit |
  | --- | --- | --- | --- |
  | `<input>` | Enter, with or without modifiers (NumberField's rule) | commits | Not `preventDefault()`ed: inside a form the implicit submission follows and posts the same text (section 7). |
  | `<textarea>` | Enter with **Ctrl or Cmd** held (`ctrlKey` or `metaKey`), on every platform | a new line, as with Shift; Alt+Enter is not the field's (the engine's, which inserts nothing in the three probed) | `preventDefault()`ed: the key is the field's alone. |

  In both, focus stays in the field and the caret does not move.
- **Not during an IME composition**: an Enter that confirms a composition (`isComposing`, or
  `keyCode === 229`; `isComposingKey`, conventions 15 rule 1) is the IME's, with any modifier.

The textarea's key, in detail:

- **Ctrl or Cmd, not one per platform.** The library reads no platform anywhere (its other
  keys test `ctrlKey || metaKey` too), and a page that accepts both needs no hint text per
  operating system. Shift or Alt held as well as Ctrl or Cmd changes nothing. Ark UI takes
  Cmd on Apple platforms and Ctrl elsewhere.
- **It is the same commit as a blur**, with the `keydown` as `details.event`. With no draft
  open, a draft equal to the shown value, or a `disabled` / `readOnly` field, nothing is
  dispatched (the list below), and the key is still prevented, so it means one thing whenever
  the field has focus.
- **Why it is prevented.** A textarea has no implicit submission to let through, so there is
  nothing to keep; and a line break inserted after the commit would open a new draft. The
  three engines insert nothing for Ctrl+Enter or Cmd+Enter (probed on Linux); macOS, where
  Ctrl+Return is a text-system key, was not probed, and the rule does not depend on it.
- **It does not submit a form.** HTML has no implicit submission from a textarea, in a
  `Form.Root` or outside, and the field does not invent one: a `Field.Control` textarea next
  to it would not have it. Section 7 has the two lines that add it for a whole form.
- **No prop for it.** The key cannot be changed or turned off; `commitOnBlur` is section 13.

What a commit does:

1. No draft open: nothing.
2. `disabled` or `readOnly`: the draft is cleared, nothing is dispatched (NumberField 4.1).
3. The draft equals the shown value (the optimistic one, conventions 2.3 item 8: typing and
   deleting again, or re-typing the text of a save that is still pending): the draft is
   cleared, nothing is dispatched.
4. The draft is a **kept draft** whose text has not changed since it was kept:
   - kept because it was invalid (below), and still invalid: nothing is dispatched and the
     draft stays (once valid it is committed without waiting for this, conventions 3.3.1 rule 6);
   - kept by `details.keepDraft()` (section 5): a **blur** dispatches nothing and the draft
     stays; **the commit key** goes on to step 5 or 6 and dispatches the same text again.
5. The text is invalid (a native constraint, or a Field's `validate`): **nothing is
   dispatched and the action is not called**, in both modes. The draft is not cleared and no
   value is written. It is now a kept draft, and the field is `data-unsaved` (conventions
   3.3.1).
6. Otherwise the draft is cleared and the value is dispatched: `setOptimistic(next)`,
   `valueCommitAction(next, { reason: "activate" })` awaited, `data-pending` meanwhile. The
   input shows the same characters before and after (the draft, then the optimistic value), so
   the caret does not move.

**The action is never called with invalid text the user typed**, so a save needs no check for
it. A form reset is the one call that can carry invalid text, with `details.valid` `false`
(conventions 3.3.1 rule 10); `valid` is `true` in every other call:

```tsx
<TextField required valueCommitAction={saveName} />
```

**An invalid draft stays a draft** (step 5; conventions 3.3.1). The text the user
typed stays in the input with the Field's error, also after the blur; `state.text` is that
text and `state.value` is still the saved one. Then:

- the user fixes it and commits: a normal commit (step 6). While they type, the field stays
  `data-unsaved`;
- it becomes valid without an edit (another field, a prop): the library commits it, once
  (conventions 3.3.1 rule 6);
- Escape shows the saved text again (4.3);
- a later save that is refused with `details.reject()` returns to the saved text, never to the
  invalid one (section 5);
- a form reset, or `disabled` / `readOnly` turning on, drops it as it drops any draft;
- another controlled value, once the user is out of the field, replaces it (conventions 3.3.1
  rule 11).

Why the draft and not the value: writing the invalid text as the value made it the rollback
target, and a rollback writes the text from script. The platform flags `tooShort` and
`tooLong` only for text the user edited, so the field then showed text that was never saved
and was invalid, with no error (#220). A kept draft is never rewritten by the library, so
those two flags keep working.

A commit of invalid text while a valid save is still in flight does not touch that save:
nothing is dispatched for it (conventions 3.3.1).

Text adopted at mount (4.4) that is invalid is kept as the draft in the same way. A form reset
keeps no draft: the target is dispatched, with `details.valid` (conventions 3.3.1 rule 10). On a
click on a reset button the library gets there before the engine's reset algorithm has written
the text, so it writes the target into the element before it reads the validity.

**The Field shows why** (conventions 3.3.1 rule 4): a blur or the commit key on invalid text
calls the Field's `showCommitError` (field-form.md 2.2). `:user-invalid` alone would miss
Ctrl+Enter in a textarea, which is no interaction the platform knows.

Nothing commits at unmount: a draft that is open when the field is removed (a popover that
closes, a navigation) is dropped. A commit needs a mounted owner for its transition.

### 4.3 Escape: back to the saved text

On the field's own `keydown`, when the key is an Escape request (`isEscapeRequest`, conventions
15 rules 1 and 2: not composing, not already prevented or consumed) **and a draft is open that
differs from the shown value**:

- the draft is cleared, so the input shows the saved (or pending) text again;
- the Escape is consumed (`consumeEscape`, rule 3): an enclosing layer stays open. A modal
  dialog's close watcher sees a cancelled `keydown`; the library's own layers read the mark.
  The next Escape finds no draft, is left alone, and closes the dialog.

The field acts in its own handler and not through `decideEscapeLast`: it handles a key on
itself and is the innermost by construction (rule 4, last paragraph, as the Combobox chip).
Consequence: a Tooltip that happens to be shown stays for that Escape and closes on the next.
NumberField's Input has the same rule (number-field.md 4.2), stated once in conventions 15.

A kept draft is a draft: Escape on a field that is `data-unsaved` shows the saved text and
the mark leaves. That is the way to give up text a save refused.

Escape with no draft, or with a draft equal to the shown value, is not the field's: nothing is
cleared, nothing is consumed. Escape does not cancel a save that is in flight, does not blur
the field, and never dispatches. Focus stays where it is.

The revert is a write to a controlled input, so the browser's undo history for that field is
gone after it; the same holds for a rollback (section 5).

### 4.4 Platform paths

- **Text typed before hydration** (react-dom keeps the DOM text when hydrating and fires no
  event). At mount, when the input's text differs from the value: if the input is still
  focused the text becomes the draft, and the user's blur or Enter commits it; otherwise it is
  dispatched as one `"platform"` commit with `event: undefined` (NumberField 4.5, conventions
  3.5). A browser's form-state restoration after a reload takes the same path, so the action
  can be called at load with `reason: "platform"`, as a restored checkbox's is.
- **Form reset** (a reset button, `form.reset()`, React's reset after a form action): the
  draft is cleared and the reset target (the latest `defaultValue`; controlled: the mount-time
  value) is dispatched as a `"platform"` commit with the `reset` event, unless it equals what
  the user already intends (internal-hooks.md 3.8 rules 1, 5 and 6). The input is a controlled
  value input, so its `defaultValue` mirror is written in the `reset` event itself and the
  target is computed in JS, never read from the DOM. The callback runs through `useFormReset`,
  after the dispatch in both orders (`afterDispatch`, rule 5); a cancelled reset dispatches
  nothing (rule 7).

Both go through the hooks NumberField and Slider use (`useResetTarget`, `useFormReset` or
`useNativeGroupReconciliation`), with the one input as the element.

---

## 5. A save that fails

The value is written when `valueCommitAction` resolves, and only for the latest commit of
**valid** text (an invalid draft is never written, 4.2), so the saved text is always the last
one a valid commit resolved for. A save that fails never changes it. What the field shows
afterwards is the action's choice (conventions 2.4, 2.4.1, 2.4.2):

| The action | The field shows | `data-unsaved` | Reported (conventions 2.4) |
| --- | --- | --- | --- |
| calls `details.keepDraft()` | the text the user typed, as a kept draft | yes | no |
| calls `details.reject()` | the saved text | no | no |
| throws or rejects | the text the user typed, as a kept draft | yes | yes |

Rolling a number back costs the user a few digits. Rolling text back can cost a paragraph, so
**the docs show `keepDraft()` first**, next to the first example, and `reject()` as the choice
for text that must not stay:

```tsx
// Keep the text: nothing the user typed is lost, and the commit key tries again.
<TextField
  render={<textarea rows={4} />}
  defaultValue={notes}
  valueCommitAction={async (next, details) => {
    const result = await saveNotes(id, next);
    if (!result.ok) {
      toast({ type: "error", title: "Could not save your note" });
      details.keepDraft();
    }
  }}
/>

// In a Field: the message is the field's error until the user edits, retries or gives up.
<Field.Root name="displayName">
  <Field.Label>Display name</Field.Label>
  <TextField
    defaultValue={user.displayName}
    valueCommitAction={async (next, details) => {
      const result = await saveDisplayName(next);
      if (!result.ok) {
        toast({ type: "error", title: "Could not save your display name" });
        details.keepDraft(result.message ?? "Not saved. Press Enter to try again.");
      }
    }}
  />
  <Field.Error />
</Field.Root>

// Roll back: the document is gone, so the title the user typed must not stay.
<TextField
  defaultValue={doc.title}
  valueCommitAction={async (next, details) => {
    const result = await rename(doc.id, next);
    if (result.gone) { toast({ type: "error", title: "This document was deleted" }); details.reject(); }
    else if (!result.ok) { toast({ type: "error", title: "Could not rename" }); details.keepDraft(); }
  }}
/>
```

**After `details.keepDraft()`** (conventions 2.4.2 has the full contract):

- The field shows the text that was dispatched, as the draft. The characters did not change
  while the save ran or when it failed, so the caret is where it was and the browser still
  counts the text as the user's edit (`tooShort`, `tooLong`).
- `state.value` is the saved text, `state.text` the kept one, `state.unsaved` is `true`:
  `data-pending` leaves and `data-unsaved` appears, in the same commit.
- **Trying again**: the commit key (Enter; Ctrl+Enter or Cmd+Enter in a textarea) dispatches
  the same text again. A blur with the text unchanged dispatches nothing. After an edit, a
  blur or the commit key commits as usual (4.2 steps 4 to 6). The field never retries by
  itself.
- **Giving up**: Escape shows the saved text (4.3).
- It works the same controlled and uncontrolled: the parent does not adopt the text, and the
  draft is the component's.
- A form reset, and `disabled` or `readOnly` turning on, drop it; unmount drops it silently;
  a controlled `value` changed from outside replaces it once the user is out of the field
  (section 2).
- If the user is typing again when the save fails, their newer text is on screen and stays;
  it is an ordinary draft, not `data-unsaved`, and commits at their next blur or commit key.
- `keepDraft()` and `reject()` in one action: the text is kept, with a development warning.
- **`keepDraft(message)`**: inside a Field the string is shown as the field's error
  (section 7); outside one it is not used. The toast in the examples is not replaced by it:
  the message is what the user reads when they come back, the toast is what tells them now
  (section 8).

**After `details.reject()`**: the optimistic value reverts and the input shows the saved text
again. A controlled parent gets the same by not adopting. **A draft opened meanwhile stays**
here too (NumberField walkthrough 5).

**A caught failure that calls neither resolves**, and a resolved action is a saved value: in
uncontrolled mode the text becomes the value and nothing marks it (conventions 2.4). An action
that catches calls one of the two.

**Overlap.** Latest intent wins (conventions 2.5, single-valued): a second commit while the
first save runs replaces it, `data-pending` stays until both have settled, the uncontrolled
value is the later text whichever save finishes first. `keepDraft()` and `reject()` belong
to their own commit: on the later one they act, on the one it replaced they change nothing.
The library does not order the two requests on the wire; a save that must not be overtaken
aborts or sequences in the action.

**Awaiting is a choice** (conventions 2.3 item 5). An awaited save gives `data-pending` and the
rollback, and holds every other transition of the app until it settles. A field whose save
need not be waited for returns without awaiting (`(next) => { void save(next); }`): the value
commits at once and nothing is pending.

---

## 6. Async walkthroughs

1. **Typed, saved.** `defaultValue="Draft"`, the action resolves after 600 ms. The user types
   `Report` and presses Tab: `focusout` → the draft is cleared, `setOptimistic("Report")`,
   `data-pending`. The text does not change on screen. 600 ms later the value is `Report` and
   `data-pending` leaves.
2. **Typed, the save throws.** Same, the action rejects: the error is reported, the field keeps
   `Report` as an unsaved draft (`data-unsaved`), and Enter tries again (section 5).
3. **Typing while a save is pending.** `Report` is being saved; the user focuses the field and
   types `Report 2`: urgent, shown at once. Enter: a second commit supersedes the first. If the
   first save then rejects, the error is reported and nothing changes on screen.
4. **A save fails mid-edit.** `Report` is being saved (an update-on-success parent); the user
   has typed `Report 2` when the save is refused: the value returns to `Draft`, the draft
   `Report 2` stays on screen, and Escape would now show `Draft`.
5. **Content that suspends.** The page heading renders from the same controlled `title` through
   a resource. The commit's transition re-renders it; it suspends; the old heading stays, the
   field keeps `data-pending` and shows the new text (optimistic), and both settle together
   (conventions 3.2: the field is a trigger part, the heading a content region).
6. **Escape in a dialog.** A rename dialog with the field focused and `Repor` typed. Escape:
   the saved name returns, the dialog stays. Escape again: the dialog closes.
7. **Enter in a form.** The field is in a `Form.Root` with its own `valueCommitAction`. Enter:
   the commit is dispatched in the `keydown`, then the implicit submission runs the form's
   action with the same text. Two channels: `data-pending` on the field for its save, on
   `Form.Submit` and the Field parts for the submission (field-form.md 7.3).
8. **Before hydration.** The server rendered `Draft`; the user types `Report` and tabs away
   before hydration: at mount, one `"platform"` commit with `event: undefined`. Had they still
   been in the field, `Report` would be the draft and their blur would commit it.
9. **Another user renames.** Controlled; the parent's `title` changes to `Plan` while this
   user's draft `Repor` is open: the draft stays. Escape shows `Plan`. A blur commits `Repor`
   over it, as it would in any last-write-wins editor; a parent that must detect the conflict
   compares in the action.
10. **Ctrl+Enter in a textarea.** Notes, `defaultValue="a"`, the action resolves after 600 ms.
    The user types a second line (Enter, `b`) and presses Ctrl+Enter: the `keydown` is
    prevented, the draft is cleared, `setOptimistic("a\nb")`, `data-pending`. No line is added,
    focus and the caret stay, and the user can keep typing, which opens the next draft. Inside
    a form nothing is submitted. A second Ctrl+Enter with nothing typed dispatches nothing.
11. **A save that fails, text kept.** Notes, `defaultValue=""`, the action catches its failure
    and calls `details.keepDraft()`. The user types a paragraph and tabs away: the draft is
    cleared, `setOptimistic(text)`, `data-pending`. The save fails after 2 s: the draft is the
    paragraph again, `data-pending` leaves, `data-unsaved` appears, `state.value` is `""`. On
    screen nothing moved. The user tabs through the field later: nothing is dispatched. They
    focus it and press Ctrl+Enter: the same text is dispatched, `data-unsaved` leaves and
    `data-pending` shows; this time the save resolves and the paragraph is the value.
12. **Text kept, then given up.** The same field, `data-unsaved`. The user presses Escape: the
    field is empty again (the saved text), the mark leaves, nothing is dispatched, and an
    enclosing dialog stays open for that key.
13. **Text kept while the value changes outside.** Controlled; the title `Repor` was refused and
    is kept; another user renames the document to `Plan`. The field keeps showing `Repor`,
    `data-unsaved`; `state.value` is `Plan`. Escape shows `Plan`. Enter dispatches `Repor`.

---

## 7. Forms and Field

The element is an ordinary text control, and the only one (OTPField 7, "Why not NumberField's
model" applies word for word: the text the user sees is the text the form posts).

- **`FormData`**: `name` → the text in the input, which is the draft while one is open. A form
  submitted by a button while the field is focused posts what the user sees, and so does a
  form submitted while the field is `data-unsaved`: the text a save refused is posted.
- **Constraint validation**: the native attributes, on the one element.
- **Implicit submission**: Enter in an `<input>`, native. The commit is dispatched first, in the
  same `keydown`. What a modifier does to it is the engine's: with Ctrl or Cmd held, Firefox
  submits, Chromium and WebKit do not (probed); the commit is dispatched in all three.
- **A textarea submits nothing**, with any key (4.2). A form that wants Ctrl+Enter / Cmd+Enter
  to submit says so once, on the form, for every textarea in it, a TextField or not:

  ```tsx
  <Form.Root
    action={post}
    onKeyDown={(event) => {
      const { isComposing, keyCode } = event.nativeEvent;
      if (!(event.target instanceof HTMLTextAreaElement) || isComposing || keyCode === 229) return;
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) event.currentTarget.requestSubmit();
    }}
  >
  ```

  The handler runs after the field's (the event bubbles to it), so a TextField in that form
  has dispatched its commit first, the order an `<input>`'s Enter has. It must not skip a
  `defaultPrevented` event: the field prevents its commit key. It is for textareas only: an
  `<input>` has the native submission, and Firefox runs it with the modifier held too.
- **Two channels** (conventions 2.7, field-form.md 7.3). The field's own action and the form's
  submission are independent, each with its own pending. A field with a `valueCommitAction`
  inside a submit form saves on its own and is also posted. "Submit when the user is done with
  this field" is `valueCommitAction={() => formRef.current?.requestSubmit()}`; such a form
  also works before hydration, where Enter submits it natively.
- **`autoReset`**: a `Form.Root` that resets after a successful submission resets this field
  too, and the reset target is offered through `valueCommitAction` with `reason: "platform"`,
  as for every control with an action, also when the target is invalid (an empty `required`
  field). An action that saves checks `details.reason` if a reset must not be saved, and
  `details.valid` if only an invalid one must not: `if (!details.valid) return details.reject();`
  shows the saved text again.

Inside a `Field.Root` the component calls `useFieldControl({ labelable: true, … })` and merges
the returned ref and attributes, which is `Field.Control`'s registration:

| Field contract | TextField |
| --- | --- |
| Registered element, validity element, focus target | the input or textarea |
| `labelable` | yes: `Field.Label` is `label[for]` |
| `name` / `required` / `disabled` | own, else the Field's |
| Owned inside a Field | `id`, `aria-describedby` (token-merged), `aria-invalid`, `data-invalid` |
| `data-pending` | its own action's only; never the form's (the Field parts carry that) |
| `validate`'s `value` | `formData.get(name)`: the text in the input, per keystroke |
| A refusal message | The `message` of `details.keepDraft(message)`, passed to the Field while the kept draft is unchanged (`useFieldControl`'s `reportRefusal`, field-form.md 7.1). The Field shows it as an error: `invalid`, `messages`, `Field.Error`, `aria-invalid`, `data-invalid`. The field clears it at the user's next edit, when a commit is dispatched (a retry) and when the draft is cleared (Escape, a reset, `disabled` / `readOnly`), and shows it only while it is `data-unsaved`: a parent that adopted the value gets no message. It is not in the custom-validity slot: the element stays valid for the platform, and the form can be submitted. |
| `useFieldValueChange` | `(text)`: the text changes with no event the Field hears on an Escape revert, a rollback and a controlled change from outside. `takeEdit` is not passed: a revert follows keystrokes the Field already heard as `input`, and a rollback or a controlled change is not the user's edit |

Timing. Typing is an `input` event the Field hears on the control before React does; the Field
writes its custom-validity slot there and its state after the dispatch (field-form.md 2.4), so a
keystroke that flips validity is not overwritten by the field's controlled `value`. The commit
itself changes no text in the DOM, so it needs no notification. A server error shown for the
field (`Form.Root errors`) is dismissed by the first keystroke, as for any text control.

---

## 8. Accessibility

| | |
| --- | --- |
| Role, name, value | The native `textbox`, named by `<label>`, `Field.Label` or `aria-label`; the value is the text. No `aria-roledescription`. |
| Keyboard | Tab reaches it. Enter commits an `<input>`; Ctrl+Enter or Cmd+Enter commits a `<textarea>`, where Enter is a new line (4.2). Escape reverts an edited draft (4.3). Everything else is native text editing. |
| Pending | `data-pending` only. No `aria-busy`, no native `disabled`, no announcement (conventions 3.6): the field stays editable while a save runs. |
| Built-in strings | None (conventions 11). |

**Why there is no read view that turns into an input.** The preview-and-edit shape (Ark UI:
a focusable `span` with `aria-label="edit"` and no role, swapped for the input on focus, click
or double click; Atlassian: a read view the user activates) has costs an always-present input
does not have:

- the element under the user changes when they focus or activate it, so focus has to be moved
  into the input and back, and a screen reader hears two different things for one field;
- the read view needs a role and a name of its own, which means a built-in string ("Edit")
  or a required prop;
- "is this editable?" is answered by styling alone for a sighted user and by the role of the
  read view for everyone else, and the two can disagree.

An `<input>` answers all three with the platform: it is in the Tab order, it is announced as
an edit field with its label and value, and it is edited where it stands. The read-view look is
CSS (section 9). The docs say to keep a visible affordance when the border is removed: a hover
and focus style at least, since a field that looks exactly like text is not discoverable.

**The textarea's key is not discoverable by itself.** Nothing on a textarea says that
Ctrl+Enter saves, and the library adds no text (conventions 11). Blur saves as well, so the key
is a shortcut and not the only way; a page that relies on it says so in visible text the
field's `aria-describedby` names.

**Telling the user about a save.** The library says nothing by itself; the outcome is the
consumer's (conventions 3.6). The docs show the three cases:

- *Saved.* If the page shows a "Saved" mark, it is a status message: an element with
  `role="status"` (WCAG 4.1.3), or a toast. If nothing is shown, nothing is announced.
- *Failed, rolled back.* The text of the field changes while the user is somewhere else, so a
  message is required, not optional: a toast, or text in an element the field's
  `aria-describedby` names, with `role="alert"` when it appears.
- *Failed, text kept* (`details.keepDraft(message)`). Nothing on screen changes when the save
  fails, so the user is told twice, by two things:
  - **at the failure**, by the application: a toast, or an element with `role="alert"`. The
    save usually fails after the user has left the field, and `Field.Error` is not a live
    region (field-form.md 4.2);
  - **for as long as the text is unsaved and untouched**, inside a Field, by the `message`:
    it is the field's error (`Field.Error`, `aria-invalid="true"`, named in
    `aria-describedby`), so it is read when the user returns to the field. It leaves at their
    next edit, at a retry and when the draft ends (section 7).

  `data-unsaved` is for styling; it is not exposed to assistive technology. A standalone field
  (no Field) has no lasting text of the library's: the application cannot keep one in step
  either, because Escape ends the unsaved state and calls nothing. A field whose unsaved
  state must be readable later is placed in a Field.

Inside a `Form.Root`, an error for the field's `name` in `errors` is the Field's and is read as
field-form.md 5.3 describes. A standalone field has no server-error channel in the Field (it has
no form whose settle would show one), which is why the examples above use their own element.

---

## 9. Pending, data attributes, CSS

| Attribute | Meaning |
| --- | --- |
| `data-pending` | A commit is in flight (including the Suspense wait of its render). |
| `data-unsaved` | The field shows text a commit left unsaved, because it was invalid (4.2) or because the action called `details.keepDraft()` (section 5). Stays while the user types on; leaves when the text is saved, reverted or dropped, and while a new commit is pending. Never on a draft no commit has seen. |
| `data-disabled` | The `disabled` prop, or the Field's. `:disabled` also sees `<fieldset disabled>`. |
| `data-readonly` | The `readOnly` prop, or the Field's (conventions 3.6.1 rule 10). The hook every control shares; `:read-only` also matches here, and on every non-editable element elsewhere. |
| `data-invalid` | From a Field (section 7); never outside one. |

Platform pseudo-classes next to them: `:focus` (being edited),
`:placeholder-shown` (empty), `:user-invalid`.

```css
/* Reads as text until it is used; as wide as its content. */
.title { field-sizing: content; min-inline-size: 4ch; border: 1px solid transparent; font: inherit; }
.title:hover, .title:focus-visible { border-color: var(--border); }
.title:not(:focus) { text-overflow: ellipsis; }
.title[data-pending] { color: var(--muted); }
.title[data-unsaved] { border-color: var(--warning); }
.cell:has(.title[data-unsaved])::after { content: "Not saved"; }   /* decoration: say it in a toast too (section 8) */
/* A spinner next to it: an input has no pseudo-elements, so the wrapper draws it. */
.cell:has(.title[data-pending])::after { content: ""; /* spinner */ }
```

---

## 10. Server rendering and before hydration

The file is `"use client"` (state, a transition, DOM listeners). A Server Component may render
it and pass a Server Function as `valueCommitAction` (conventions 2.2); it receives
`(next, details)` with `details.event` absent.

The server HTML is the element with its value. Before hydration the user can type; the text is
adopted at mount (4.4). **Nothing is saved without JavaScript**: progressive enhancement, not a
JS-free mode. The JS-free way to save one text is a form, which Enter submits natively:
`<form action={rename}><input name="title" defaultValue={title} /></form>`.

---

## 11. ViewTransition

No `transition` prop and no `<ViewTransition>` (conventions 5.1, the Select / Slider /
NumberField category): the text is urgent or optimistic, and nothing mounts from library state.
A commit adds the types `fsui-text-field` and `fsui-text-field-commit`, so a consumer's own
boundary around content the saved text drives (the heading of walkthrough 5) can key on them.
A rollback carries no types.

---

## 12. Suspense

- Content the saved value drives re-renders in the commit's transition; if it suspends, what is
  shown stays and the field keeps `data-pending` until it is ready (walkthrough 5).
- The field renders from optimistic state and its function props must not suspend (conventions
  3.2, as every trigger part).
- A field inside a boundary that hydrates late reconciles when it mounts (4.4).

---

## 13. Not in v1

Each of these is a question for a later issue, not a decision made against it.

- **A read view as its own part** (`Preview`, with Edit / Submit / Cancel triggers): for a read
  state that is not plain text (a link, formatted or clamped text). Needs a compound anatomy,
  an edit-mode state with its own action, focus management and three built-in strings.
- **A commit from outside the field** (a "Try again" part, an imperative `commit()`): the
  commit key is the retry of a kept draft (section 5). A button that saves is a form with a
  submit button.
- **A fact handler for the draft or the unsaved state** (`onUnsavedChange`): nothing reports
  the draft outside the component (2.1).
- **The Field speaking a refusal message itself** (`ariaNotify()`), and a message shown for a
  standalone field: the announcement at the failure is the application's (section 8).
- **An opt-in to call the action with invalid text.** Remove the constraint and check in the
  action (`details.keepDraft(message)`, section 5).
- **A commit key that also submits the form**, or a prop that changes or removes the key
  (section 7 has the form-level handler).
- **`commitOnBlur={false}`** (Atlassian's `keepEditViewOpenOnBlur`, for long text), **saving
  while the user types** (a debounced commit), **select all on focus** (`onFocus` is passed
  through).
- **`contenteditable`** as the element: it flows like text, but it is no form control (no
  `name`, no constraints, no `<label for>`).

---

## 14. Test plan

An outline; the rows of `design/testing.md` 10.1 apply as for any state owner, "both" meaning
controlled and uncontrolled.

Probed before the component was written (the results are in the changelog, "#181: the first
steps"): a blur during an IME composition delivers the composed text before the blur in
Chromium (Firefox and WebKit could not be driven and are not recorded); a controlled write
drops the field's undo history in all three engines; `text-overflow: ellipsis` shows on an
unfocused input in all three. Probed for the textarea's commit key and for `search` ("#196,
#197" in the changelog): Ctrl+Enter and Cmd+Enter insert nothing in a textarea; with either
held, Enter in an `<input>` submits its form in Firefox and not in Chromium or WebKit; the
engine's Escape clear of a search field (Chromium, Firefox) keeps an enclosing modal dialog or
`auto` popover open.

jsdom, the component's test file:

| Area | Rows |
| --- | --- |
| Roles and ARIA | Renders one `input[type=text]` with the value; `render={<textarea />}` renders a textarea; no attribute the consumer did not pass, outside a Field. `type="search"` and `type="number"`, as a prop and on the `render` element, each warn once in development and render as given; the `search` warning names `type="text"`, `role="searchbox"` and `enterKeyHint="search"`; `tel`, `url`, `email`, `password` do not warn. |
| Draft | Typing shows at once and dispatches nothing; `state.text` follows the draft and `state.value` does not; a controlled `value` changed from outside shows when no draft is open, does not replace a draft while the field has the focus, and replaces a kept draft the user has left. |
| Commit (both) | Blur and Enter each dispatch once with `(next, { reason: "activate" })` and the native event; Enter is not `defaultPrevented`; a draft equal to the shown value dispatches nothing and is cleared; no draft, nothing; `disabled` / `readOnly` clear and dispatch nothing; an Enter with `isComposing`, and one with `keyCode` 229, dispatch nothing. |
| Commit key, textarea (both) | Enter alone, with Shift and with Alt: nothing dispatched, not `defaultPrevented`. With `ctrlKey`, with `metaKey`, and with Shift or Alt held as well: one dispatch with `(next, { reason: "activate" })` and the `keydown`, `defaultPrevented`, the draft cleared. With no draft, an equal draft, `disabled` and `readOnly`: nothing dispatched, still `defaultPrevented`. With `isComposing` or `keyCode` 229: nothing, not prevented. A blur with a draft open commits; a blur after the key dispatches nothing more. Typing after it opens a new draft and a second key press commits it. An `<input>` with Ctrl+Enter: commits, not prevented (unchanged). |
| Escape | With an edited draft: the text returns, nothing is dispatched, the event is `defaultPrevented` and marked consumed; with no draft, with an equal draft, when already prevented, and while composing: untouched. Inside a non-modal Dialog: the first Escape reverts and the dialog stays, the second closes it. |
| Async action (both) | `data-pending` from the commit until the deferred resolves; the text does not change during it; the field is not disabled and typing during it opens a draft. |
| `keepDraft()` (both) | After the settle: the text is unchanged in the DOM, `state.value` is the saved text, `state.text` the kept one, `data-unsaved` on, `data-pending` off, nothing reported; the uncontrolled value is unchanged and a controlled parent was not asked again. A blur with the text unchanged dispatches nothing and keeps the draft; the commit key dispatches the same text once (and a blur after it nothing more), `data-unsaved` off while it is pending, on again after a second `keepDraft()`, off after a resolve with the value written. An edit keeps `data-unsaved`; its blur dispatches the new text. Escape shows the saved text, removes the mark, dispatches nothing and is consumed. Typing the saved text back and blurring clears it with no dispatch. A draft opened before the settle stays and is not `data-unsaved`. On a superseded dispatch: nothing. With `reject()` in the same action, in both orders: the text is kept and development warns once. Called after the settle: no effect, one warning. A throw after it, or on its own: reported once, the text kept (with the message, if one was given). On a `"platform"` commit (reset, text adopted at mount): the dispatched text is the draft. On a `valid: false` dispatch: uncontrolled, as a bare `return`; controlled, the draft is kept. A reset, and `disabled` / `readOnly` turning on, drop it. A controlled `value` changed from outside does not replace it; Escape then shows the new value. A parent that adopts and calls it: the adopted value, not `data-unsaved`. An invalid kept draft carries `data-unsaved` from the settle, through an edit, until it ends. `keepDraft("m")` outside a Field: as without a message, no warning. |
| Rejection (both) | Reported once; the text stays as a kept draft, `data-unsaved`, and the commit key tries again; the uncontrolled value is unchanged. Caught inside: resolves and commits (uncontrolled). A controlled parent that does not adopt: the saved text returns. A draft opened before the settle is kept in each case. |
| Overlap, superseded rejection (both) | Two commits resolved out of order: the later text wins, `data-pending` until both settled; the older one's rejection is reported once, after and separately while the newer pends. |
| Suspending content (both) | Content keyed on the committed value suspends: the old content stays, no fallback, `data-pending` on, the field shows the new text. |
| Platform path (both) | Hydration with changed text, unfocused: one `"platform"` dispatch with `event === undefined`, once under StrictMode; focused: no dispatch, the text is the draft and a blur commits it. Reset through `form.reset()`, a reset button and React's reset after a form action: one dispatch with the `reset` event and the computed target, `valid: false` for an invalid one, and nothing unsaved after it; an open draft is cleared; a cancelled reset dispatches nothing; a controlled parent that refuses gets its value back in the input. |
| Inside a Field, `keepDraft(message)` | After the settle: `Field.Error` renders the message, `aria-invalid="true"`, the error id in `aria-describedby`, `data-invalid` on the element and the Field parts, `state.invalid`; the element's `validity.valid` is unchanged and `validationMessage` is empty; the form submits. The message leaves at the first keystroke (`data-unsaved` stays), at a retry's dispatch, on Escape, on a reset and when `disabled` / `readOnly` turns on. A second refusal shows its own message; `keepDraft()` with none after one with a message shows none. With a `:user-invalid` text as well: both messages, the refusal first. Without a `Field.Error`: `data-invalid` and `aria-invalid`, no error id. Focus does not move. |
| Inside a Field | The Field's `id`, `name`, `aria-describedby`, `aria-invalid`, `disabled` / `required`; `Field.Label`'s `for`; `data-invalid` on the element; its `data-pending` is its own and the Field parts' is the form's; an Escape revert and a rollback re-run `validate` (no event); a server error is dismissed by the first keystroke. |
| Form | `FormData` holds the text shown, draft included; Enter in a `Form.Root` dispatches the commit and then submits with the same text; `autoReset` after a successful submission dispatches a `"platform"` commit. A textarea's Ctrl+Enter in a `Form.Root` commits and does not submit; with the form-level handler of section 7 the commit is dispatched before the submission, once each. |
| Function props, `render`, post-await rule, directive | As in testing.md 10.1. |
| Types | `valueCommitAction` is a `ChangeAction<string, TextFieldValueCommitDetails>` and joins the action-naming list; no `valueChangeAction`, no `onValueChange`, no `transition`; `onChange`, `onKeyDown` and `onBlur` are not accepted. `details.keepDraft` is a function in `valueCommitAction` and is not a member of `TextFieldValueCommitDetails`; `state.unsaved` is a `boolean`. |

Browser, three engines:

| Rows |
| --- |
| Real keys outside `act`, inside a Field with `validate` and with `required`: the keystroke that flips validity is kept (the #193 rows, for this controlled input), before and after a blur. |
| A real click on a reset button with a draft open and a save pending (the #185 order): the reset value shows and one `"platform"` commit is dispatched. |
| Escape with an edited draft in a **modal** Dialog and in an `auto` Popover: the layer stays open (the close watcher saw a cancelled key); the next Escape closes it. |
| Real Ctrl+Enter and real Cmd+Enter in a textarea with a draft open: one commit, the text has no new line, focus and the caret stay; real Enter adds a line and commits nothing. In a form with a submit button: no `submit` event. |
| `keepDraft()` with real keys: the caret and the selection are where they were after the settle; `minLength` text kept by it still matches `:invalid` (`tooShort`: the text was not rewritten); a real Tab through the unsaved field dispatches nothing; real Enter (and Ctrl+Enter in a textarea) retries. A form submitted while the field is `data-unsaved` posts the kept text. |
| Blur by a real Tab, by a click on a button (the commit is dispatched before the button's `click`), and by the window losing focus where the engine can be driven to it. |
| IME, Chromium through CDP: Enter that confirms a composition commits nothing; a blur during a composition commits the composed text and leaves no draft on the unfocused field. |
| `startViewTransition` is not called by a commit or a rollback. |

