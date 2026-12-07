# #300 sketch: `details.keepDraft()`, a failed save that keeps the user's text

Status: **sketch for the user to react to**. Not a rule, nothing in `design/` is changed.
Source: issue #300, `memo/product-owner/dogfood-11-friction.md` F10, text-field.md 13
("Keeping a refused text as an open draft").

## 1. The idea in one paragraph

TextField and NumberField already have a stage the other controls lack: the **draft**, and
since #220 a **kept draft** (conventions 3.3.1: text that was invalid at its commit stays in the
input, unsaved, also after a blur). `keepDraft()` is a second way into that same state: the
action says "this text was not saved; put it back as the draft". Nothing new is invented for
what the field then shows, posts, or does on Escape; those are the kept draft's rules.
`reject()` keeps its one meaning everywhere: roll back.

```tsx
<TextField
  render={<textarea rows={4} />}
  defaultValue={notes}
  valueCommitAction={async (next, details) => {
    try {
      await saveNotes(id, next);
    } catch {
      toast({ type: "error", title: "Could not save your note" });
      details.keepDraft();     // the text stays, marked unsaved; Ctrl+Enter tries again
    }
  }}
/>
```

| The action | Value | Text in the field | Error Boundary |
| --- | --- | --- | --- |
| resolves | `next` is saved | `next` | no |
| `details.keepDraft()` | unchanged (the saved text) | `next`, as an unsaved draft | no |
| `details.reject()` | unchanged | the saved text (the draft is dropped) | no |
| throws | unchanged | the saved text | yes |

## 2. API shape

```ts
/** Only on the commit details of the two draft controls. Exported from @funstack/ui/types. */
export interface DraftKeepable {
  /** Call before the action settles: the request is refused and its text returns as an unsaved draft. */
  readonly keepDraft: () => void;
}
// TextField
valueCommitAction?: ChangeAction<string, TextFieldValueCommitDetails & DraftKeepable>;
// state, both components
readonly unsaved: boolean;   // + `data-unsaved` on the element (NumberField: Root and Input)
```

- **A call, not a return value**, for the reasons `reject()` is one (2.4.1: return values are
  never read, Server Functions return data). Same mechanics: a virtual, non-own property of
  `details`, read once when the action settles, not serialised (a Server Function needs the
  client wrapper), no effect and a dev warning after the settle, no effect on a superseded
  dispatch or when the owner is gone.
- **It is a refusal.** Everything a rejection does still happens (nothing is written, the
  optimistic value reverts, nothing is thrown or reported); the one difference is that the
  draft is restored instead of dropped. `keepDraft()` and `reject()` both called: `keepDraft`
  wins (the outcome that loses nothing) with a dev warning. A throw after it: the throw wins.
- **Which components**: TextField and NumberField, the two controls of 3.3.1, through the
  shared hook so they cannot differ. Not the others: a Switch, Select or Slider has no draft
  stage, so "keep what the user entered without saving it" has no place to live, and their
  values are one gesture to redo. OTPField's code already stays typed after `reject()`.
- **Every `reason`.** It also works on a `"platform"` commit: text typed before hydration
  whose save fails is kept instead of erased.
- **NumberField**: on a typed commit the draft is the text as typed (not re-formatted). On a
  stepped commit (a key, a button) there is no typed text; the sketch keeps one rule, "what
  the user sees stays": the draft becomes the formatted stepped number. (Alternative: there it
  equals `reject()`. See open question 5.)

## 3. The state after `keepDraft()`

- **Shown text**: the text that was dispatched, as the draft. The characters on screen never
  change (draft, optimistic value, draft again), so the caret and the platform's "the user
  edited this" flag (`tooShort`, `tooLong`) are untouched.
- **`state`**: `value` is the saved text, `text` the unsaved one, `pending` false,
  `unsaved` true. Attributes: `data-pending` leaves, **`data-unsaved`** appears.
- **`unsaved` lasts as long as that draft does**: through further typing, until the draft is
  cleared by the next commit dispatch, Escape, a reset, or typing the saved text back.
  A retry therefore shows `data-pending` without `data-unsaved`, and a second failure brings
  the mark back.
- **Why `data-unsaved` and not `data-dirty`**: "dirty" in form libraries is "differs from the
  initial value", true while typing normally. This is narrower: a save was attempted and the
  text is still not saved.
- **Proposed unification**: the invalid kept draft of 3.3.1 gets `data-unsaved` too. It is the
  same thing on screen (unfocused text that is not the value), and one attribute then answers
  "does this field hold text that is not saved?".
- **Forms**: TextField posts the text in the input, so the unsaved text (unchanged rule).
  NumberField's hidden input keeps the draft's number, as it does for an invalid kept draft.
- **If the user typed again before the failure arrived**: their newer draft stays and is an
  ordinary draft (existing rule); nothing is lost, nothing is marked.

## 4. Retry

- **Edited text, then blur or the commit key**: a normal commit.
- **Unchanged text, commit key** (Enter; Ctrl/Cmd+Enter in a textarea): dispatches again. This
  is the retry, and it differs on purpose from an invalid kept draft (3.3.1 rule 5, never
  re-dispatched): invalidity is deterministic, a failed save often is not.
- **Unchanged text, blur**: dispatches nothing. Otherwise tabbing through a form, or clicking
  the field and away, would re-run a failing save each time.
- **Loop risk**: none from the library. It never retries by itself; every dispatch needs a key
  press or an edit. Enter then blur is one dispatch (the draft is cleared while pending).
- **A "Try again" button** has no library path in this sketch: the draft is internal and there
  is no imperative commit (open question 4).

## 5. Escape, and a value changed from outside

- **Escape** reverts to the saved text and consumes the key, exactly as for any edited draft
  (4.3). `data-unsaved` leaves. Nothing is dispatched.
- **A controlled `value` that changes while the unsaved draft is open**: the draft wins, as
  for every draft (text-field.md 2); Escape or the next successful save shows the new value.
  The cost: an unfocused field can hide a newer saved value for as long as the user ignores
  it. The alternative (the outside value drops the draft) silently loses text, which is what
  this issue is against.

## 6. Telling the user

- The library holds no message (2.4.1 item 12 stays): the action that calls `keepDraft()`
  shows it. **A toast fits best**: the failure is an event, a toast is announced once, and
  it cannot go stale when the user presses Escape.
- **The lasting mark** is `data-unsaved` in CSS (`.cell:has([data-unsaved])`).
- **The gap**: a persistent *text* next to a standalone field ("Not saved", named by
  `aria-describedby`) needs React state the app cannot keep in step, because Escape ends the
  unsaved state without calling anything. Two ways to close it (open question 2):
  (a) inside a Field, `keepDraft("Could not save")` shows the string in `Field.Error` with the
  lifecycle a server error already has (shown, `aria-invalid`, in `aria-describedby`,
  dismissed by the next edit or when the draft ends), and it must not block a form submission;
  (b) a fact handler for the end of the unsaved state.
- **Accessibility**: the text does not change when the save fails, so nothing is announced
  unless the app says it: `role="alert"` (toast or inline) at the failure. A screen reader
  user who returns to the field later hears nothing about "unsaved" from CSS alone; (a) above
  gives them `aria-invalid` and the described-by message. The library adds no string.

## 7. Interactions

| Case | Behaviour |
| --- | --- |
| Overlapping commits | `keepDraft()` has the standing of a rejection of its own dispatch: on the latest it restores the draft, on a superseded one it does nothing. |
| Uncontrolled | The value is not written; the draft is restored. |
| Controlled | The same, and this is the gain over the recipe: the draft is the component's in both modes. The parent does not adopt. A parent that adopts and also calls `keepDraft()` gets the adopted value, no draft, a dev warning. |
| With `valid: false` | Already a kept draft; `keepDraft()` equals a bare `return`. |
| Form reset | Drops it, as any draft; the reset target is dispatched as usual. |
| `disabled` / `readOnly` turning on | Drops it (3.3.1 rule 4, unchanged). Worth a second look: here it discards text the user was told is kept. |
| Unmount | Dropped silently, as any draft. No warning: a navigation is not a mistake. An app that wants a leave guard asks `document.querySelector("[data-unsaved]")`. |
| NumberField `valueChangeAction` | The kept draft's existing notices: one `"dismiss"` step with the shown number when the draft ends without a step. |
| ViewTransition | No types, as a rollback. |
| Event log | Unaffected: it covers overlay `open` only, and has no outcome entries (16.2 item 4). A retry is one more request, if TextField is ever covered. |

## 8. Should keeping be the default for text?

My view: **no change to what `reject()` or a throw does; make `keepDraft()` the documented
default for text.**

- Making `reject()` keep the draft on TextField breaks the one rule of 2.4.1 ("as if it had
  rejected") and 3.3.1 rule 6, where `return details.reject()` is the documented way to
  *discard* an invalid draft. One word would then mean opposite things on a Select and on a
  TextField, and a discard signal would have to be added to get rollback back.
- A throw cannot keep anything: the boundary replaces the field.
- Cost of not changing the default: a generic helper (`catch { toast(); details.reject(); }`)
  used on every control still erases text. Mitigation: the docs' first TextField example and
  the agent skill use `keepDraft()` and say "for text, keep; `reject()` when the text must
  not stay" (the document was deleted, permission was lost).

## 9. Alternatives considered

- **A prop** (`keepDraftOnReject`): works with a generic `reject()` helper, but it decides per
  field, not per failure, and gives `reject()` two meanings.
- **`details.reject({ keepDraft: true })`**: honest about being a refusal, but puts an option
  on a function every component shares.
- **Docs-only recipe** (text-field.md 5 today: adopt the text, keep your own "unsaved" flag):
  controlled only; "saved" then means "what I showed last", so Escape reverts to unsaved text;
  no retry on Enter (an equal draft does not dispatch).

## 10. Open questions for the user

1. **The signal**: `details.keepDraft()` as sketched, and is `data-unsaved` / `state.unsaved`
   the right name? Should the invalid kept draft of 3.3.1 carry it too?
2. **The message**: toast plus CSS mark only, or also `keepDraft(message)` shown by
   `Field.Error`, or a fact handler for standalone fields?
3. **Retry**: commit key retries unchanged text, blur does not. Agreed?
4. **A "Try again" button**: needed? It would be the library's first imperative commit.
5. **NumberField**: include it now (typed and stepped commits alike), typed commits only, or
   TextField alone first?
6. **`disabled` / `readOnly` turning on**: keep dropping the unsaved draft, or keep it shown?
7. **An outside value while unsaved**: the draft wins (sketched), or the new value replaces it?
