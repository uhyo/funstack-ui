# Field and Form

Status: **accepted**, implemented. History (conventions feedback, the notes for the product
owner, review corrections, the `validityElement` amendment as written, implementation notes,
the test plan): `design/CHANGELOG.md`, parts "field-form.md". The code under
`packages/ui/src/field/`, `packages/ui/src/form/` and the `internal/` helpers it names is the
ground truth where this document is silent. Follows `design/conventions.md`; where this
document and the conventions disagree, the conventions win.

Inputs: `docs/vision.md`, `design/conventions.md`, `docs/research/field-form.md` (binding: native
constraint validation as the source of validity, `:user-invalid` as the show-timing signal,
`aria-describedby` for description and error with an explicit `aria-invalid`, the native bubble
suppressed and the first invalid control focused by the library, React's automatic form reset
after every successful action including one that returns field errors, `setCustomValidity`
persisting until cleared, `useFormStatus` from portals, the verified reset workarounds),
`docs/research/form-controls.md` §2 and §5 (the reset path, the two channels),
`docs/research/react-async-apis.md` (entanglement), the accepted Dialog design (8.1: `Dialog.Form`
keeps the action unwrapped and observes the form channel through a `useFormStatus` watcher), the
accepted Combobox and Slider designs (`Label` registration, the urgent lane, `useFormReset`), the
WAI-ARIA APG "Form" patterns and ARIA in HTML, prior art (Base UI Field / Form, React Aria
TextField / FieldError / Form, Radix Form, Ark UI Field), the react-dom 19.3.1 submit plugin
source (read for this design, see `memo/architect/field-notes.md`), and the probes in
`memo/platform-researcher/probes/14-field-form/`.

Field and Form are where React's own async form model (`<form action>`, `useActionState`,
`useFormStatus`) meets the platform's own validation model (`required`, `pattern`,
`setCustomValidity`, `:user-invalid`, `validationMessage`). The library adds no validation
engine, no schema and no touched/dirty bookkeeping: **the DOM's validity is the truth**, the
platform's interaction heuristic decides when an error is shown, the browser's localised message is
the default text, and the form posts to a Server Function before hydration. What the library adds
is the wiring the platform does not do (`aria-describedby`, an explicit `aria-invalid`, the ids),
a styleable error element instead of the native bubble, the first-invalid focus the bubble's
suppression loses, and the Async React half: a submission runs in a transition with `data-pending`
on the form and its submit button, a field-level error returned from the action lands on its field
and is cleared by the next edit, and React's automatic form reset happens **only when the action
reported no errors**, so a failed submission never wipes what the user typed.

## Decisions at a glance

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Anatomy | `Field.Root` (`div`), `Field.Label` (`label[for]`), `Field.Control` (a native `input`, or `textarea` / `select` through `render`), `Field.Description` (`p[id]`), `Field.Error` (`div[id]`, rendered only while an error is shown). `Form.Root` (`form`), `Form.Submit` (`button[type=submit]` with `data-pending`), `Form.Error` (`div`, rendered only while the form has a form-level error, 3.7). Any FUNSTACK form control (Checkbox, Switch, RadioGroup, CheckboxGroup, Select, Combobox, Slider, FileUpload) placed inside a `Field.Root` is the field's control (section 7), no wrapper part needed. |
| 2 | Validity source | Native constraints (`required`, `type`, `pattern`, `min`/`max`, `minLength`, …) plus **one custom-validity slot** the Field owns: `validate(value, formData)` (sync, re-run on every `input` / `change` in the form and after a FUNSTACK control's value change that fired no event, 7.1) and the server error for the field, both written with `setCustomValidity`. Cleared on the control's next edit. No JS schema, no `validationMode`. |
| 3 | When an error is shown | `invalid = userInvalid \|\| serverShown \|\| refusalShown` (`refusalShown`: a TextField or NumberField in the Field holds a message from `details.keepDraft(message)`, 2.2). `userInvalid` is read from the DOM (`control.matches(":user-invalid")`) on `input`, `change`, `focusout`, `invalid` and after `reset`: the platform's heuristic (changed-then-blurred, or a submission attempt; live afterwards; cleared by a reset). `serverShown` is the field's entry in `Form.Root errors` until the user edits the control, re-armed by the next settled submission (each Field re-arms itself on its own `useFormStatus` edge, in the settle commit, 3.4). |
| 4 | The display state is urgent | `invalid`, `messages` and `validity` are a **mirror of a browser-owned fact**, written with plain `useState` from the DOM event (the urgent lane of conventions 2.6, like virtual focus): the DOM already holds the truth, and the error must be in the DOM when focus moves to the field. No `transition` prop on any Field or Form part; `Field.Error` animates with CSS. |
| 5 | ARIA | `Field.Label` is `<label for>` (for a group control it renders no `for` and the group gets `aria-labelledby`). The control carries `aria-describedby` = consumer tokens + the description id + the error id while invalid, and a group's `aria-labelledby` the label id, each **only while its part is mounted** (registered from a layout effect; every part counts as mounted until the Field's first commit, so the server HTML references them all, 4.2), and an **explicit** `aria-invalid="true" \| "false"` (for a CheckboxGroup, on every Item: ARIA 1.2 does not support it on `group`, 5.1). `aria-errormessage` is **not rendered in v1** (VoiceOver ignores it, NVDA would read the error twice); if it is ever added it is only ever in addition to `aria-describedby`. No live region on the error: focus moving to the control reads it, and when focus is already there the message is spoken through `ariaNotify()` (2.5, 3.5). |
| 6 | The bubble | After hydration a Field cancels the control's `invalid` event **when a `Field.Error` is mounted and the form is being submitted** (2.5: not for a script's `checkValidity()` or `reportValidity()`, also after a first attempt), renders the message instead, and focuses the first such control in document order (module-level collector, works in any form). A `checkValidity()` or `reportValidity()` call, and a Field without `Field.Error`, keep the platform's behaviour. Before hydration the bubble is the fallback. |
| 7 | Submission | `Form.Root` renders `<form action={action}>` **unwrapped** (progressive enhancement: the server HTML posts to the Server Function) and, after hydration, intercepts `submit`: `preventDefault()` and `await action(formData)` inside the Form's own `useTransition`. react-dom then skips its own action run (and its automatic reset) and still starts the form's pending status, so the app's own `useFormStatus` works. A result the action returns (`{ errors, error }`) is the Form's own, and errors in it end the submission when the action's promise has settled (3.2). A submitter with its own `formaction` and a string `action` are left to React / the browser. |
| 8 | Reset policy | `autoReset` (default `true`): the form is reset when a submission the Form ran **settles with no errors** (3.7 rule 2, tested at the settle commit, hidden stale errors included). Such a submission is pending until React commits it (3.2). **A form on the page that the user has edited since the submission is not reset** (3.2): what they typed stays. A submission that returns field errors leaves every value, `:user-invalid` and custom validity in place. `false`: never; the consumer resets. |
| 9 | Server errors | `Form.Root errors` (keyed by field `name`, from `useActionState`'s result or anything else) reach each Field through context. Shown at once, `setCustomValidity`'d, cleared by the field's next edit; they block a submission only until something in the form changes (3.4); the Form focuses the first errored field after the settle. An error for a field whose value changed while the submission was in flight is not shown (it was about a value the user already replaced), and stays hidden until the next settle, also while the next submission is in flight (3.4). A **form-level** error (not about one field: "the server is unavailable") is a second prop, `Form.Root error`, shown by `Form.Error`: it keeps the form from resetting and a dialog from closing, as a field error does, but it is never written into a control's validity, so the same values can be submitted again (3.7). |
| 10 | Pending | `Form.Root`, `Form.Submit` and `Form.Error`: `data-pending` while a submission of the Form is not over (3.2): for a Form that owns its result, its own work; for a result that is the parent's, until React shows it. `Field.Root`: `data-pending` from the same state of the enclosing `Form.Root` (in a plain `<form>`, `useFormStatus().pending`), the one deliberate exception to "a part never folds the form channel into its own `pending`", because a Field has no action of its own. Controls inside keep their own `data-pending` for their own actions. |
| 11 | Repeat submits | A **duplicate** of the pending submission (the same form data) is cancelled by default (`Form.Root whilePending`, `"ignore"`; #329). A submit with other data waits its turn and is called with the `FormData` of its submit, in order (conventions 2.5, 2.7); a `useActionState` dispatch is queued by React itself (3.6). `"run"`: everything runs at once. |
| 12 | Directives | Every part file is `"use client"` (context, `useId`, `useFormStatus`). Server Components may render all parts with serialisable props: `Form.Root action={serverFn} errors={…}`, `Field.Root name required`; `validate` is a function and needs a client component. |

---

## 1. Anatomy

```tsx
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";

<Form.Root action={formAction} errors={state.errors} error={state.error}>  {/* form */}
  <Form.Error />                                                   {/* div, only while `error` is not empty */}
  <Field.Root name="email">                                        {/* div */}
    <Field.Label>Email</Field.Label>                               {/* label[for] */}
    <Field.Control type="email" required autoComplete="email" />  {/* input */}
    <Field.Description>We never share it.</Field.Description>     {/* p[id] */}
    <Field.Error />                                                {/* div[id], only while invalid */}
  </Field.Root>
  <Field.Root name="newsletter">
    <Field.Label>Newsletter</Field.Label>
    <Checkbox />                                                   {/* any FUNSTACK control, section 7 */}
  </Field.Root>
  <Form.Submit>Create account</Form.Submit>                         {/* button[type=submit] */}
</Form.Root>
```

Rendered HTML (idle, no error; ids come from one `useId` in `Field.Root`):

```html
<form action="…">                                                 <!-- the Server Function's endpoint on the server -->
  <div data-required="">
    <label id="_r_1_-label" for="_r_1_-control">Email</label>
    <input id="_r_1_-control" name="email" type="email" required autocomplete="email"
           aria-describedby="_r_1_-description" aria-invalid="false">
    <p id="_r_1_-description">We never share it.</p>
  </div>
  <div>
    <label id="_r_2_-label" for="_r_2_-control">Newsletter</label>
    <!-- no Field.Description: the server HTML still references one; hydration drops the token (4.2) -->
    <input id="_r_2_-control" name="newsletter" type="checkbox" aria-describedby="_r_2_-description" aria-invalid="false">
  </div>
  <button type="submit">Create account</button>
</form>
```

After a submission attempt with the email empty (the Field cancelled the bubble, rendered the
message, and focused the control):

```html
<div data-required="" data-invalid="">
  <label id="_r_1_-label" for="_r_1_-control" data-invalid="">Email</label>
  <input id="_r_1_-control" name="email" type="email" required
         aria-describedby="_r_1_-description _r_1_-error" aria-invalid="true" data-invalid="">
  <p id="_r_1_-description">We never share it.</p>
  <div id="_r_1_-error" data-invalid="">Please fill out this field.</div>   <!-- the browser's localised message -->
</div>
```

| Part | Element | Role (native) | Library state rendered | Notes |
| --- | --- | --- | --- | --- |
| `Field.Root` | `div` | | `data-invalid`, `data-disabled`, `data-required`, `data-readonly`, `data-pending` (form channel) | Owns `useId`, `name`, `disabled`, `required`, `readOnly`, `validate`, the validity mirror, the control registration and the listeners. `children(state)` receives `FieldState`. |
| `Field.Label` | `label` | | same five attributes | `id`; `for` → the control id while the registered control is labelable (default); a group control (a `<fieldset>` Root) removes it and names itself with `aria-labelledby` → this id while the Label is mounted (it registers, 4.2). |
| `Field.Control` | `input` (`textarea` / `select` through `render`) | the element's | `data-invalid`, `data-disabled`, `data-required`, `data-readonly`, `data-pending` | `id`, `name` (the Field's unless given), `disabled` / `required` / `readOnly` (own or the Field's), `aria-describedby` (token-merged), `aria-invalid`. The native constraint attributes are ordinary pass-through. Must stay a native form control. |
| `Field.Description` | `p` | | same five attributes | `id` = `${id}-description`; referenced by the control's `aria-describedby` while it is mounted (it registers, 4.2). |
| `Field.Error` | `div` | | same five attributes | `id` = `${id}-error`; renders **nothing** while `invalid` is false. Default content: the messages (`validationMessage` for a native or custom constraint, the server's text for a server error). Its mount registers "an error element exists" so the Field knows it may cancel the bubble, and the control lists its id only then (4.2). |
| `Form.Root` | `form` | form | `data-pending` | Owns the submission intercept, `errors`, the submitted `FormData` (for the stale-value rule), the first-error focus, the cross-field refresh and the reset policy. `children(state)` receives `{ pending }`. |
| `Form.Submit` | `button` | button | `data-pending`, `data-disabled` | `type="submit"`; pending with the enclosing `Form.Root` (3.2), in a plain `<form>` with `useFormStatus().pending`. `name` / `value` pass through (the submitter's value reaches the action's `FormData`). |

Why these parts:

- **`Field.Root` is a `div`, not a `<fieldset>`.** A fieldset carries the `group` role and legend
  naming, which belong to the group controls (RadioGroup, CheckboxGroup) and not to a text field,
  and its layout quirks are well known. `disabled` and `required` propagate through context to
  the control instead of through fieldset inheritance.
- **`Field.Control` exists** for the plain native control, which is the common case and the
  JS-free one. It does nothing a FUNSTACK control does not also do inside a Field: it calls the
  same internal hook (section 7). `render={<textarea />}` and `render={<select />}` keep it a
  native control; the hook warns in development for any other element. It works inside a Field
  or alone: outside a `Field.Root` it is the plain control with nothing added (4.3).
- **`Field.Error` is library-mounted** (rendered only while an error is shown) so that the
  consumer writes it once, unconditionally, and the accessible description is exactly the visible
  text. One `Field.Error` per Field (a second is a dev warning): messages are a list, so a single
  element with function `children` covers the per-constraint wording that Radix and Base UI spell
  with several `match` elements.
- **`Field.Description` is referenced only while mounted**, like `Dialog.Description`: it
  registers from a layout effect, and until the Field's first commit it counts as mounted, so the
  server HTML keeps the reference (4.2; conventions 1.1.1).
- **`Form.Root` is a part** because the three things React's form channel does not do (keep the
  user's input after a failed validation, route field errors to fields, focus the first error)
  need the `submit` event, the `FormData` and the settle edge of one form, and because
  `data-pending` on the form is the library's vocabulary for "an action is in flight".
- **`Form.Submit` is a part** so that the pending vocabulary is uniform: `data-pending` and
  `state.pending` on the button the user pressed, as on every trigger in the library, without
  each consumer writing the `useFormStatus` component by hand. `Dialog.Form`'s docs can point to
  it.
- **No `Form.Field`** (Radix) and **no `Field.Validity`** (Base UI): Field is its own namespace
  so it works in any form (a plain `<form>`, `Dialog.Form`, a form the consumer owns), and
  function `children` on `Field.Error` / `Field.Root` give the validity state without a part.

Element constraints for `render`: `Field.Control` must render an `<input>`, `<textarea>` or
`<select>`; `Field.Label` a `<label>`; `Form.Root` a `<form>`; `Form.Submit` a `<button>` (a
`render={<input type="submit" />}` is also a submitter and works). The library warns in
development when the mounted element is wrong.

---

## 2. Validity: one source of truth

### 2.1 Three kinds of constraint, one `ValidityState`

| Constraint | Where it lives | Example | Message |
| --- | --- | --- | --- |
| Native | the control's attributes, rendered by the consumer (and, for `required`, by `Field.Root required`) | `required`, `type="email"`, `pattern`, `minLength`, `min` / `max` / `step` | the browser's, localised (`validationMessage`) |
| Custom | `Field.Root validate(value, formData)`; sync; written into the control with `setCustomValidity` | "Passwords do not match" | the string(s) `validate` returned |
| Server | `Form.Root errors[name]` (from `useActionState`'s result, a loader, anything); written with `setCustomValidity` while shown | "This email is already registered" | the string(s) in `errors[name]` |

**A fourth message that is not a constraint: the refusal message.** A TextField or a
NumberField whose own save was refused with `details.keepDraft(message)` (conventions 2.4.2)
gives the message to its Field, which shows it as an error (2.2). It says "this text is not
saved", not "this value is wrong": it is **not** in the control's `validity` and never written
with `setCustomValidity`, so the control stays valid for the platform, `details.valid` of the
retry does not see it, and a form submission, which is a legitimate way to save the text, is
not blocked. A FileUpload hands over the message for files it refused (wrong type, too large, too many) the same way: it is
shown until the next file is added or removed, and blocks nothing (`file-upload.md` 5).

The three constraints end up in the control's `validity`: the native flags, and `customError` for the other
two. That is why the Field has no `invalid` prop and no validity of its own: the DOM's
`ValidityState` is read into a plain snapshot, `FieldValidity`, and that snapshot is the
`validity` every function prop receives.

**The custom-validity slot is owned by the Field.** `setCustomValidity` holds one string, and
the Field writes it after every event it observes:

```
customMessage = serverBlocks ? serverMessages.join("\n")     // section 3.4
              : (validate?.(value, formData) normalised) ?? ""
control.setCustomValidity(customMessage)
```

A server error wins while it blocks (3.4: shown, and nothing in the form has changed since it
arrived); afterwards `validate` decides, also while the message is still shown. A control inside a Field must not call `setCustomValidity` itself
(CheckboxGroup's "at least one" stays the attribute-based constraint of conventions 3.6, which is
a native constraint and unaffected).

`validate` runs: once at mount (layout effect), on every `input` and `change` that bubbles to the
**form owner** (so a cross-field rule such as "confirm equals password" is re-evaluated when the
other field changes), after a commit in which a FUNSTACK control inside **any** Field of the
`Form.Root` changed its value without an event (a Combobox selection, a CheckboxGroup Parent
checking its Items, a controlled change, a rolled-back optimistic value; the control's
`useFieldValueChange` tells its Field, and the Field asks the Form to refresh the others, 7.1),
on blur, at a submission (below), after a `reset`
(`useFormReset`, when the values are the reset values), and after a commit in which the `validate`
prop changed (by identity: keep it stable with `useCallback` or a module-level function, see the
note under 4.1). `value` is `formData.get(name)` when it is a string, else `""`; `formData` is
`new FormData(form)`. **Outside a form** it holds the entries that the named controls inside the
Field would add to one (`formDataWithin`, `internal/form/validity.ts`: the platform's rules for
disabled, checked, multiple and file controls), so `value` is the same with and without a form. If a
function `render` drops the Field's `ref`, only the registered control is read. Without a `name`
there is no entry in either case, `value` is always `""`, and a development error says so (which
element holds the value is known by its name only). `validate` is
**sync in v1**; an async or debounced validator is a v2 question (section 12).

**At a submission `validate` has judged the values that are posted**, whoever changed them: a value can change with no event that
the Field hears (the state of a controlled native control, a write through a ref, a native control that a rule of another Field
reads). `internal/form/submission-check.ts` has one set of listeners per document or shadow root, for the
Fields with a `validate`:

- **At the `submit` event**, in the capture phase of the root, each `validate` of the form runs on one `FormData` of the form. If
  a Field refuses now and nothing of it blocked before, the submission is cancelled before the form's and the app's own
  listeners hear of it, and `reportAttempt(form)` (2.5) fires the `invalid` events. The attempt has set the user validity already,
  so the errors show, and focus moves, as in 2.5. This covers a click, Enter, `requestSubmit()`, and a value that the `onClick` of the
  submit button writes. `form.submit()` validates nothing, as in the platform.
- **A `validate` that throws here** does not refuse: the form could never be sent, and no message would say why. The error goes to the global
  `reportError`, and the other Fields are asked.
- **Where React runs it in an effect** (at mount, after a settle, a new `validate`, a changed value with no event) a throw would
  unmount the page. It is reported the same way and the slot holds no message of `validate`. Once per Field until `validate` answers again:
  an inline function runs at every render. In an event listener the error is an uncaught one, and the page stays.
- **Before the browser validates** (a click on a submit button, Enter in an input), a Field whose slot holds a custom message runs
  its `validate`: one that accepts the value now, or throws, does not block. A click is heard twice, on the way down and, after the app's
  handlers, on the way up: an `onClick` can correct the value (trim it), or stop the event. A `requestSubmit()` has no such event: a stale refusal cancels
  it once, and that attempt re-reads the slot.

Not checked, as before: a read-only Field, a form with `novalidate`, a submitter with `formnovalidate`, and a Field in an
`<Activity>` that is hidden, whose effects are stopped. A change with no event shows no message before the submission.

**`setCustomValidity` is cleared on the control's next edit**, which is the research's finding
2: a custom message persists until cleared and would block the next submission even after the
user fixed the value. "Cleared" means recomputed: the server message is dropped (the field was
edited, 3.4), and `validate` runs again on the new value. An edit is an `input` or `change`
event on the control, or a FUNSTACK control's `notifyChange(true)` for a change the user made
with no event (a Combobox pick, 7.1).

### 2.2 When an error is shown

```
commitAttempted = the user committed an invalid value on this element, since the last reset   // 7.1
userInvalid = control.matches(":user-invalid") || (commitAttempted && !validity.valid)
                                                    // read on: input, change, focusout, invalid, after reset
serverShown = serverMessages.length > 0 && !dismissed && !suppressed   // section 3.4
refusal     = the message the control last passed to reportRefusal   // 7.1; TextField, NumberField and DateField only
refusalShown = refusal !== undefined                // reported only while the control is unsaved
invalid     = userInvalid || serverShown || refusalShown
own         = userInvalid && !serverBlocks ? [validationMessage, or validate's strings] : []
messages    = [refusal if shown, ...own, ...(serverShown ? the server's strings : [])]   // each once
```

**The refusal message's lifetime is the control's, not the Field's.** The control holds it
with its kept draft and withdraws it at the user's next edit (the rule a server error has), when
a commit is dispatched and when the draft is cleared (Escape, a reset, `disabled` or `readOnly`
turning on), and it is shown only while the control is `unsaved` (a refusal whose value the
parent adopted reports none, conventions 2.4.2). The Field only displays what the control
currently reports: it has no `dismissed` flag for it, does not re-arm it, and does not focus
the control for it (nothing was submitted). While it is shown, `invalid` is `true` although `validity.valid` may be: a function prop that
needs the difference reads `validity`. `:user-invalid` does not match for it; `data-invalid`
does, on every Field part.

**A commit of an invalid value is an attempt** (conventions 3.3.1 rule 4). TextField, NumberField,
Slider and OTPField call no action for it, so the error is all the user gets, and it must not
wait for a blur: the control calls `showCommitError` (7.1). From then on the error is shown
whenever the element is invalid, until a reset, as after a submission attempt. The mark belongs
to the element: a control that leaves the Field takes it, and the error, with it. The Field's
context also has `refresh()` (re-read the validity: a constraint prop changed, which no event
tells) and `showsError()` (a `Field.Error` is mounted, or a function `children` / `render` may show
the messages), for conventions 3.3.1 rules 6 and 4.
A control that is unmounted loses its kept draft: a Dialog that closes on an invalid draft shows
the saved value at the next open.

`:user-invalid` is the platform's heuristic and the library does not re-implement it: it starts
matching after the user changed the value and left the field, or after a submission attempt
(including one whose `invalid` event was cancelled, verified in both engines), then updates live
on every keystroke, and stops matching after a form reset. A `typeMismatch` while the user is
still typing their first email address is therefore not shown; an empty `required` field is not
shown as an error until the user tries to submit or leaves it. `Field.Root` offers no
`validationMode`: Base UI's `onBlur` / `onChange` modes are this heuristic made configurable, and
the platform's single answer is the one every native form on the web already uses.

The read happens in the Field's own listeners on the registered control (capture, so the events
of a group's members are seen on the group's `<fieldset>`): `input`, `change`, `focusout`,
`invalid`; plus `reset` on the form owner through `useFormReset` (a reset clears the
user-validity flag, so the Field re-reads after the reset algorithm, when the DOM holds the
reset values: conventions 3.8 rule 5, also after a click on a reset button). The `invalid` listener is the one that fires for a submission attempt: it
fires once per invalid control, synchronously, before `submit` would (which never comes).
After an `input` or `change` (the control's own, or another field's on the form owner) the
mirror is read once the event's dispatch is over (2.4).

Where `:user-invalid` is not supported by the environment (jsdom 30 and earlier), the Field falls
back to "`invalid` fired for this control and it is still invalid" (cleared by reset), which is
identical to the platform's answer for the submission-attempt case and misses only the
changed-then-blurred case. The fallback engages where `CSS.supports("selector(:user-invalid)")` is
false (jsdom 30's selector engine knows the name and silently answers `false` to `matches()`, so
"when `matches` throws" would never have engaged; developer finding); it is a test aid, not a
browser path (section 13). jsdom 31.1 and later implement the selector for the submission-attempt
case and run the real path; jsdom 31.0.x claims support without matching, which the Field docs
page ("Testing in jsdom") tells consumers to fix by upgrading or with a setup stub (#268).

### 2.3 `aria-invalid`, explicit

The research's finding 3: Chromium exposes a native `customError` or `typeMismatch` as `invalid`
to assistive technology at once (too early) and never exposes `valueMissing` (too late).
`aria-invalid` overrides the native state in both directions, so the control renders
`aria-invalid={invalid ? "true" : "false"}`, always explicit. `"false"` is the ARIA default and
harmless; it is what stops Chromium announcing "invalid entry" while the user is still typing
their email.

### 2.4 The display state is urgent

`invalid`, `messages` and `validity` are a **mirror of browser-owned state** (`:user-invalid`,
`validity`, `validationMessage` are the DOM's, changed by the browser before the library hears of
them). They are written with plain `useState` from the DOM event, never inside `startTransition`,
for two reasons that are specific, as the vision's urgent opt-out requires:

1. **Focus must find the error.** When a submission attempt fails, the Field cancels the bubble
   and focuses the first invalid control in a microtask (2.5). Assistive technology reads the
   control's description at focus time; the `Field.Error` text and the `aria-describedby` token
   must already be in the DOM. A transition commit would land later, and later still while any
   async action is pending anywhere (conventions 2.3 item 5), including the submission the user
   just made in another form.
2. **Nothing is awaited and nothing can roll back.** There is no action, no optimistic value and
   no consumer veto on "the field is invalid": the DOM already says so. This is the same category
   as Combobox's active option and Slider's `live` value (conventions 3.2: "it is focus, which is
   immediate and browser-owned everywhere else").

**Edits: the slot in the listener, the state after the dispatch.** On an `input` or `change`
(the control's own, or another field's on the form owner) the Field writes the custom-validity
slot in its listener, so the platform's validity follows the new value at once (an Enter in the
next task submits against it), and writes no React state there. The state (the mirror, a
dismissal of the server error, the stale-value flag of 3.4) is written through `afterDispatch`
(internal-hooks.md 3.8 rule 5), which recomputes the slot first: a controlled parent that did
not adopt the value has had React restore the old one by then. The reason is the order of
listeners: the Field's listener is on the control and React's on the root, so it runs first,
and Chromium runs a microtask checkpoint after each listener of an `input` or `change` the user
caused (Firefox only after the whole dispatch). A state write in the Field's listener committed in that checkpoint, before React had
seen the event, and the commit wrote a controlled control's previous `value` back over the
keystroke (#193: a Combobox's text, a controlled `Field.Control`, a `Select`, OTPField). It is
still urgent, not a transition: the deferred writes are committed synchronously (`flushSync`; the
dispatch is over, so nothing can be clobbered any more), in a task after the event where the
engine is still dispatching at the first microtask checkpoint (Chromium), else in that
microtask (a script dispatch, Firefox's `input`). Without `flushSync` a write made outside any
event would get React's default lane and could let a frame paint the previous error state.
The `flushSync` goes through `flushSyncOutsideViewTransition` (conventions 5.5, #227): while a
view transition runs (a Combobox's open that an earlier keystroke started, still preparing) the
writes are a plain update instead, so React does not skip the transition; the error state then
lands a task later, behind the transition's live new image.
`invalid`, `focusout` and the reset keep their timing: no user edit is in flight in them. Until
the edit's state write, the edit already counts for the slot: a refresh in between (a blur, a
submission attempt) leaves a server message the user edited away out of it.

Consequences: Field parts have **no `transition` prop** (an urgent commit never starts a view
transition, conventions 5.1, third category), `Field.Error` animates its appearance with CSS
`@starting-style` and has no exit animation in v1, and content rendered inside `Field.Error` or
through a Field part's `children` function **must not suspend** (an urgent render that suspends
shows the nearest fallback; the same rule as every trigger part).

The server-error half arrives through the Form's settle (3.2), one commit (the
result and the end of the Form's pending land together); the Field renders `serverShown`
from props and context in that same commit, then the Form's effect focuses the first errored field
(3.5). The order "error in the DOM, then focus" holds on both paths.

### 2.4.1 While a press is on, the shown error does not change

**A Field's shown error neither appears nor goes while a press is on; it does so one task after the
release.** A press on a button takes the focus from the control, and the blur is when most errors
change: an invalid value gets its error (2.2), a text that the blur reads or drops loses it (7.1).
Either moves what is below the Field. The button is then no longer under the pointer at the
release, the browser fires `click` on a common ancestor, and the press does nothing (#354, #364:
measured in Chromium and Firefox with a press of 80 ms, and for a touch tap in Chromium).

- **What waits** is everything the Field shows for the error, together: the messages of
  `Field.Error`, `data-invalid`, `aria-invalid`, the error's id in `aria-describedby`, and the
  `invalid`, `messages` and `validity` of the state. Nothing is shown half.
- **What never waits** is the validity itself: the control's value and text, a hidden input, the
  custom-validity slot, the control's own message. A click that follows posts, or is refused, by
  what is true at the click.
- **A press is on** from a `pointerdown` or a `mousedown` until one task after a `pointerup`, a
  `mouseup` or a `pointercancel` (heard on the document, in capture); a new `pointerdown` or
  `mousedown` before that task keeps it on. Both pairs are needed: on a touch tap the focus moves
  in the tap's `mousedown`, after the `pointerup`. One task after, because the `click` follows the
  release in the same task.
- **It also ends at once** at: a submission attempt and a settle of the form (what they show is
  shown now, with everything that was held, so the error, the focus and the announcement of 2.5 and
  3.2 come once and in their order; server errors that arrive during a press are not held); a
  `keydown`; the window losing the focus or being hidden; a pointer event that reports no button
  down (a `pointerup` that never reached the page). There is no time limit: a slow press is a press.
  In a Field without a `Field.Error`, which does not tell an attempt from a script's check (2.5),
  an `invalid` event ends it only once the press is released, as in a click.
- **At the end the newest state is shown**, in one urgent write (2.4). A change that was undone
  meanwhile shows nothing.
- **A drag** holds it as long as it lasts: the error of the field that was left appears when a text
  selection in another field ends, and a Slider's at the end of its drag.
- **With no press on, nothing changes**: Tab, Enter, a script, a screen reader's activation.
- The app has nothing to do for it. Its own `:user-invalid` CSS still changes at the blur, which is
  the browser's; style `[data-invalid]`, which follows this rule.

### 2.5 The bubble, cancelled; the focus, restored

The native validation bubble is not styleable, disappears on its own, and shows one field at a
time; the research's verdict is to avoid it as the error UI. After hydration the Field listens to
`invalid` on its control and, **when both hold**:

- a `Field.Error` is mounted in this Field (it registered from its layout effect), so the message
  will be visible somewhere; and
- the form is being submitted (the test below),

it calls `event.preventDefault()` (no bubble), updates the mirror (the error renders), and hands
the control to the module-level **first-invalid collector**: every Field that cancelled an
`invalid` during the current task adds its focus target; a microtask later the collector focuses
the first one in document order and clears. Cancelling `invalid` also cancels the browser's own
focus move (finding 4), which is why the library does it; focusing in a microtask makes "first in
document order" independent of the browser's dispatch order and of how many forms are on the page.
The collector skips the focus when something inside the same form already received focus during
the attempt (a plain `<input required>` with no Field keeps the native behaviour, bubble and
focus, and the library does not fight it). An `invalid` that arrives during the collector's own `focus()` call comes from an
app that checks its form in `blur` or `focus`: it is no new attempt, and is not collected.

The focus target is the control; for a group (`<fieldset>`) it is the first enabled **named**
member (RadioGroup: the checked radio if any, else the first; CheckboxGroup: the first Item, never
a `CheckboxGroup.Parent`, which has no `name`; the validity element is resolved the same way). It
is focused with `focus()`, which scrolls it into view.

**When focus is already on the first invalid control**, `focus()` moves nothing and nothing is
read: this is the implicit submission (Enter in a text field that is itself the first invalid
one), where the cancelled bubble was the platform's announcement. The collector then speaks the
Field's messages through `element.ariaNotify()` (feature-checked; every supported engine has it,
research survey; nothing elsewhere), once per attempt, and never after a focus move in the same
batch. A blur-and-refocus was the alternative; it is noisier and moves the caret. Product-owner
decision (review M2).

**The commit key in a control** (`showCommitError`, 7.1) uses the same collector, so an Enter
that commits invalid text and also submits the form speaks the message once. When the submission
is certain to validate (an enabled submit button without `formnovalidate`, a form without
`novalidate`) it is left to that attempt.

**A submission attempt, not a script's check** (#352). `:user-invalid` alone does not tell them
apart: it is false for a script's check before any attempt, but it stays after the first
refused submission and also comes with an edit, and from then on a script's
`form.checkValidity()` fires the same `invalid` event on the same control. Measured: an app that
enables its Save button with `checkValidity()` in `onInput` had the focus moved to the invalid
Field while the user typed in another one, and the rest of the text landed there. So the test
is `isAttempt(control)` (`internal/form/submission-attempt.ts`), the one of
`design/components/tabs.md` 5.5 point 1 plus the library's own reports:

| The `invalid` event comes from | Test | What the Field does |
| --- | --- | --- |
| A submission (submit button, Enter, `requestSubmit()`) | `isSubmissionAttempt(form)` | cancels, shows the message, joins the collector (above) |
| A check in the form's own `submit` event: a form with `noValidate` whose `onSubmit` calls `checkValidity()` or `reportValidity()` | the `submit` event of the form is being dispatched (`watchSubmissions`) | the same as an attempt: this is how such a form validates. A check after an `await` in `onSubmit` is a script's check (limit) |
| The library reporting a control it has just made visible or wants seen (`reportAttempt(control)`: Tabs after it opened the panel, 5.5 point 3 and point 5 there) | a module flag set for the length of that synchronous `reportValidity()` call | the same: the call stands for the attempt that could not show the control |
| The check at a submission reporting a refusal of `validate` (2.1) | `reportAttempt(form)`, the same flag | the same as an attempt |
| An app's `form.checkValidity()` or `control.checkValidity()` | neither | nothing: no cancel (there is no bubble to cancel), no focus, no announcement. The mirror is read as on any event, so a message that is already shown stays right |
| An app's `reportValidity()` | neither | nothing either, so the platform does what the app asked for: its bubble and its focus. A Field that already shows its message shows both; an app that wants the Field's message only calls `checkValidity()` and focuses the control itself |

**An autosave that calls `requestSubmit()` while the user types** is a submission that the app asked for, so the Field acts, as the
browser focuses a plain invalid input then. Tabs does not (`design/components/tabs.md` 5.5 point 1), because opening
a tab is something the library adds.

The two script rows cannot be told from each other in the event, which is why both leave the
event alone: cancelling a `checkValidity()` changes nothing, and not cancelling a
`reportValidity()` gives the platform's UI. The same test replaces the `:user-invalid` test in
the other parts that focus at an `invalid` event (Listbox's list, MultiSelect's trigger). Before
any attempt nothing changes: `isSubmissionAttempt` is false as soon as a control, valid or not, has no
user validity (`:user-valid, :user-invalid`), without probing. The probe marks every control, so it must not
run before: the errors of untouched fields would then show while the user types in them.
The controls are looked at in the first `invalid` event of a task, at the window or the shadow root, before the page hears
it: a handler of the page can mount a control, which has no user validity. If the form is being submitted, that every control had it
is remembered until the next task; whether the form is being submitted is asked each time. What is left: a required Field mounted
during a refused Save can show its error at once if a script checks the form in the next frame.

The probe's `invalid` events are stopped at the window, or at the shadow root around the form, which they do not leave. A capturing
`invalid` listener that the app added there earlier hears them.

The bubble of Listbox and MultiSelect stays cancelled for a script too, because their validity is on a hidden element: an
app's `reportValidity()` returns `false` and shows nothing for them. jsdom has no way to tell a script's check after a first
attempt, so there it still counts as an attempt.

A Field with no `Field.Error` mounted leaves the event alone: the platform shows its bubble and
focuses the control, as before. Before hydration no listener exists, so the bubble is the
fallback on the server-rendered page (section 8).

---

## 3. Submission: `Form.Root`

### 3.1 Two paths, one markup

```tsx
// In a client component
const [state, formAction] = useActionState(signUp, { errors: {} });   // signUp: "use server"

<Form.Root action={formAction} errors={state.errors}>…</Form.Root>
```

`Form.Root` renders `<form action={action}>` with the function **unwrapped**, exactly as
`Dialog.Form` does, so React's server renderer emits the Server Function's endpoint (and the
`useActionState` permalink and hidden fields) and a submission before hydration posts to the
server. After hydration the Form installs its own `onSubmit`:

```ts
// inside FormRoot (prop-form handler; `onSubmit` is omitted from the props type, conventions 1.5)
onSubmit={(event) => {
  if (typeof action !== "function") return;                       // a navigating form: the browser's
  const submitter = event.nativeEvent.submitter;
  if (submitter?.hasAttribute("formaction")) return;              // a per-button action: React's own path
  // A duplicate of the pending submission was cancelled by the capture listener (3.6).
  event.preventDefault();                                         // react-dom now skips its action run and its reset
  const formData = new FormData(event.currentTarget, submitter);
  submission.current = { formData, intercepted: true };
  startOwnTransition(async () => {                                // the Form's useTransition
    await action(formData);                                       // a Server Function, a useActionState dispatch, or a client function
  });
}}
```

What react-dom does with that (its submit plugin, read for this design): because the native event
is `defaultPrevented` it does **not** call `action` and does **not** schedule the automatic
reset; because a transition lane was requested in the same event (the Form's own
`startTransition` always does), it starts the form's **host transition with no action**, so
`useFormStatus()` reports `pending: true` with `data`, `method` and `action` for every reader in
the form (`Form.Submit`, `Field.Root`, a consumer's own component, also through a portal), and its
`NotPending` update is entangled with the Form's async transition, so it lands when the action
settles. The research verified this shape without an `action` prop on the form (probe F8b); the
only addition here is that the `action` attribute is also rendered, which the plugin only reads
when the event was not cancelled. The first browser test row of section 13 pins the combination.

`useActionState`'s dispatch returns nothing and queues the action; a plain Server Function or
client function is awaited directly. A result reaches the Fields in one of two ways: the action
returns it, or the parent passes it as the `errors` and `error` props (3.2, 3.3). Interactive constraint validation runs before `submit`
fires, so an invalid form never reaches the handler on either path.

| | Intercepted (function `action`, ordinary submitter) | React's path (submitter with `formaction`) | Browser (string or no `action`) |
| --- | --- | --- | --- |
| Who runs the action | the Form, inside its `useTransition` | react-dom's host transition | navigation |
| `useFormStatus` (the app's own reader) | pending with `data`, `method`, `action`, until every pending action in the app has ended (3.2) | pending | n/a |
| Automatic reset | **never**; the Form resets on a settle with no errors (`autoReset`) | after every successful action (React) | n/a |
| Errors thrown by the action | caught by `Form.Root`: no reset, values kept, reported (conventions 2.4) | the same | n/a |
| `errors` and the settle edge (re-arm, focus) | yes | yes (the watcher and every Field see the edge) | n/a |
| A `render` element's own `onSubmit` calling `preventDefault()` | cancels the submission (the Form runs nothing; React's plugin skips a prevented submit too) | same | the browser's |

### 3.2 Pending and the settle

**A Form is pending for its own submission, and the settle is the end of that.** `data-pending`
on the form, `state.pending` in `children(state)`, `Form.Submit`, `Form.Error` and the
form-channel `pending` of every `Field.Root` inside are one value, the Form's, passed through the
form context (`useFormPending`). The Form reads `useFormStatus` once, around its children, so a result
that React commits with the end of the status is on screen in the same commit as the end of the
pending. A part compares its own status object with the Form's: a plain `<form>` that is portalled
out of a `Form.Root` has another one while one of the two is pending for React, and keeps its own
status. The part remembers that it saw another one, because all idle forms share one object, and the
Form can be pending while React's status for it is idle already: when the action settles while React
renders data of an earlier transition (`internal-hooks.md` 3.4, "Patches"). Two limits:
before its first submission a plain form has no status of its own in React, and a part that mounts
only in that idle moment has not seen another object yet. Both show the Form's pending until it ends.

When a submission is over depends on whose the result is, and on whether a success has work left:

| The result is | How the app writes it | The submission is over |
| --- | --- | --- |
| **the Form's, with an error** | the action returns it (`{ errors, error }`, below) | when the promise of `action` has settled |
| **a success, nothing left to do** | the Form has neither an `errors` nor an `error` prop, `autoReset={false}`, and it is not the form of a `Dialog.Form` | when the promise of `action` has settled |
| **a success with a reset or a close to come** | neither prop, and `autoReset` or a `Dialog.Form` around it | when React commits the submission's transition |
| **the parent's** | the Form has an `errors` or `error` prop: `useActionState`, a `useState` the action sets, a loader | when React commits the submission's transition, the commit that shows what the parent wrote |
| React's | a submitter with its own `formAction`; a submission React replays at hydration | when the form's status ends (`useFormStatus`) |

"Has the prop" is about its presence, not its value: `errors={state.errors}` is the parent's result
also while it is `undefined`, so `errors={undefined}` written out counts as having the prop: that is
what it is on the first render. An action that returns **neither a promise nor a result** ends with the
transition too, without the props as well: it may be a `useActionState` dispatch, whose work the
Form cannot see. An `async` action that calls a dispatch and does not await it resolves at once. With a
reset or a close to come it still waits for the dispatch, whose work is in the same transition; with
`autoReset={false}` it is over, so pass the dispatch itself, or the props.

**A success waits for React's commit when something follows it**, because the reset and the close are
about what the submission brought. That is on screen only in that commit, which React holds while any
other action is pending. At the settle, a reset would go back to the old defaults (a settings form shows the old
value, and the next Save sends it), and would clear a form whose errors reach the props in that
commit. Ending the pending at the settle and resetting at the commit is no way out: the form would be live
with the content it has sent, and a composer's message could be sent twice. So:

- **Whether there is an error, the reset and the close are decided at that commit, with its props.**
- **The form is pending in the whole window.** A repeat of the submission is ignored (3.6), and other data is sent
  as its own submission. What an earlier submission returned stays on screen until the commit.
- **The newest submission ends it.** A success waits only for its own reset or close, and only the newest submission has
  one. If a newer submission returns errors or throws while an earlier success waits, the form is over at that settle: the
  errors show at once, and the commit of the earlier success resets and closes nothing. A success that settles
  after a newer submission has begun does not wait. A run whose promise has not settled, or that returned none, still
  keeps the form pending. This holds whatever the earlier success waits for: another action that is pending, or data that its
  own transition loads. In both cases React holds a transition update, so the newer result is written as an ordinary update
  and the newer run's pending ends with it, as conventions 2.3 has it while another action is pending.
- **An app that wants an empty composer at once** clears the field itself at the submit; what the user types next is an
  edit, and stays (below). With `autoReset={false}` too, or to clear it in its action after the send, the form is over at
  the settle, and nothing of this window applies to it.

**A form that the user has edited since the submission is not reset.** The user can type while a submission is pending
(nothing is disabled for it), and a reset would throw that text away: a composer's next words, a settings field changed
meanwhile. So at the commit that would reset, the Form resets only a form that still shows what was sent:

- **Edited** means both of these. The user made an edit after the `submit` event: an `input` event from a control of the
  form (one outside its element too, with the `form` attribute), or an edit that a control of the library reports without one (7.1, `notifyChange` with `edit`; without a Field, `refreshFields`). And the form's
  entries now differ from those at the `submit` event, or the edit was in a control without a `name` or in a
  contenteditable inside the form: the data shows neither. A control that belongs to another form is not one of this form, also inside its element.
- **A limit**: a control without a `name` that submits its form from its own handler or action counts as edited after the submit, because its
  edit is heard only then, and the form is kept. With a `name` the entries decide, and the form is reset. `OTPField` is exempt (7.1).
- **The commit at a submission is no edit**: a NumberField, a DateField or a Combobox that commits its typed text at the `submit` event
  does not report it as one, with or without a `name`. The edit was the typing before it, which has also dismissed a server error.
- **The entries** are those of the controls (`new FormData(form)`), so the name and value of the submit button play no part.
  They are compared in order; a file by name, size, type and date, not by content. A draft counts, because a control with a
  draft keeps its entry in step with its text (7.6).
- **The visible input of a DateField or a NumberField** has no `name`, and counts by the entry of its hidden input: with a `name`
  on the control, text typed and taken back is no edit. The entry does not tell every text: `1.5` and `1.50` are one number, and
  `1/` has the entry of an empty text. So a text that the user has typed in since must also be the one of the `submit`
  event. Without typing the entry alone counts: a blur that formats the sent text (`1234`, now `1,234`) is no edit. **A Combobox
  is not counted so**: a search has no entry and no sign of its own in the data, and a reset would delete it. Any typing in
  its Input keeps the form, also when it is taken back.
- **What the app changed is no edit**: a hidden input that the save renders with a new value (a version, a token), a default
  or a controlled value that the result brought, a control that the app added, removed or disabled meanwhile, a value set by
  a script. Without an edit of the user the form is reset as always, whatever its entries are.
- **Typed and taken back** is no edit either: the entries are the sent ones again. If the app changed an entry as well, the
  form is kept: the Form cannot tell the two apart, and keeping is the safe side.
- **Not reset means nothing else changes.** The submission is over, the pending ends, no error shows. The form is live
  with what the user sees; the next submit sends it, and is not a repeat (3.6), since its data differs or an unnamed control
  was edited. The cost: a value that the server changed (`new ` saved as `new`) is not shown in a form that was kept, and a
  composer keeps the sent text inside the edited one (`hello` in `hello world`).
- **The whole form, not field by field**: a form that is half reset is a state no app designed.
- **The same for a result in props** (`errors` / `error`, `useActionState`): the test runs at React's commit, after "has no
  error", with the same two conditions.
- **A reset in between**, by the user or the app, takes the edits back: only an edit after it counts. One that a handler
  cancelled changes nothing.
- **A form whose dialog closes for this success, or is closed already, is reset as before**, edited or not (`Dialog.Form`, `Drawer.Form`, `AlertDialog.Form`;
  `dialog.md` 8.1): a dialog that stayed open after a successful save would look as if it had failed, and the next Save would
  create the record twice. A form in a dialog that the user has closed is not on screen, and with `keepMounted` a kept one
  would show the late edit of a saved record at the next open. Its content is hidden then, so the Form sees the success, and resets, at that open. A form that the app hides in a dialog
  that stays open (an `<Activity>`, Tabs) follows the rule of the page. The rule of the page applies in a dialog that is open and stays open: with
  `closeOnSettle={false}`, or when it was closed and is open again before the success is on screen (by the Trigger, a controlled `open`, or in JS-free mode). A dialog that is just closing, before its `close` event, can count as
  open too: with `closeOnSettle={false}` and `keepMounted`, the edit then shows at the next open.
- React's own path (a `formAction` submitter, a replayed submission, a plain `<form action>`) is React's: it resets the form
  at its commit.

**Errors that the props get only after the settle.** A success with nothing left to do is over at the settle. If React's
commit of its transition then brings errors by props (an `errors` prop that is only passed when there are some),
they are shown and the first is focused in that commit, as at a settle. Nothing is announced twice: if the settle
saw the same result, this does nothing.

This is the pair every state in the library has (conventions 3): a result the Form holds is
uncontrolled and is written when the action has resolved; a result in props is controlled, and
the parent's update decides when it is on screen.

**The result the action returns.**

```ts
/** What a `Form.Root`'s `action` may return or resolve to. */
export interface FormActionResult {
  readonly errors?: FormErrors;
  readonly error?: FieldErrorValue;
}
```

```tsx
<Form.Root
  action={async (formData) => {
    const result = await signUp(formData);          // a Server Function, a fetch
    if (!result.ok) return { errors: result.errors };
  }}
>
```

- Read when the promise has settled: a non-null object with an own `errors` or `error` key. Any
  other value is a success with no result (an action may return what its own caller needs).
- `action` returns `unknown`, so the object can be the app's own, with another meaning of the two names
  (`{ data, error: { message } }`). What is falsy there is no error (`null`,
  `false`, `0`, `""`), and neither is an empty list. **Anything else is a failure**: no reset, and a
  `Dialog.Form` stays open (3.7 rule 2). Only strings and lists of strings are shown: the text inside another
  shape (`error.message`) may not be meant for the user. Development
  logs one message per Form for such a value.
  - **The success of a `{ data, error }` client is `error: null`**, so it is a success here too: reset and close as usual.
  - **A foreign entry of `errors` (`{ title: { message } }`) is a failure of the form**, not an error of that
    field: the field is not invalid and gets no focus.
  - **A failure that nothing on screen tells is reported** as if the action had thrown (conventions 2.4): an
    `Error` of the library with the value as its `cause`. So an app that handles failed actions shows its usual
    message. A part with a string next to the foreign value is shown, and not reported. One report per submission,
    `error` before `errors`.
- The Form keeps it as state and gives it to the Fields and `Form.Error` exactly as the props
  would (3.3, 3.4, 3.7). The newest submission's result replaces it; a success clears it, in the commit that ends it; a throw
  or a rejection leaves it as it was (3.6). It is gone with the Form: the rule of 3.6.1 for a Form
  mounted again is about the props only.
- The write follows conventions 2.3, "The write after the action": a transition update, in one
  commit with the end of `data-pending`, when nothing else is pending; an ordinary update while
  another action is pending. So it is never held.
- The newest submission decides: an older one that ends later (`whilePending="run"`), or one that
  ends while the next waits its turn, writes nothing. A `formAction` submission clears the result,
  in one commit with React's end of it.
- With an `errors` or `error` prop the result is the parent's: a returned result is ignored, and
  development warns once (`Form.Root: the action returned a result, and the form has an
  \`errors\` or \`error\` prop. Pass one of the two.`).
- Before hydration the browser posts the form and React drops what the action returns. Field
  errors without JavaScript need `useActionState` and the `errors` prop (section 8).

**What an unrelated save changes** (measured in Chromium: the form's action takes 200 ms, another
component's save 1500 ms and is pending at the submit; `memo/architect/345-form-pending.md`):

| | Nothing else pending | The other save pending: the result is the Form's | result in props (`useActionState`, or `setErrors` before the `await` or in `startTransition`) |
| --- | --- | --- | --- |
| `data-pending` ends on the Root, `Form.Submit`, the Fields: errors, or a success with nothing left to do | 0.2 s | 0.2 s | 1.5 s |
| The errors are shown, the first is focused and announced | 0.2 s | 0.2 s | 1.5 s |
| A success with a reset or a close: `data-pending` ends, the form is reset, a `Dialog.Form` closes | 0.2 s | 1.5 s | 1.5 s |
| The app's own `useFormStatus().pending` ends | 0.2 s | 1.5 s | 1.5 s |

The last column is React's and is not worked around, and neither is the wait of a success: React holds every transition update until
every pending async action has ended, a `useActionState` result is such an update, and a Form
that ended its pending before its errors are on screen would reset a form whose answer is still
to come (measured: at the commit that follows the action's settle, a result written in a
transition is not there; one the action returned is). The parts of such a Form stay together:
nothing is shown half.

The last row is React's too. Inside an intercepted submission react-dom starts the form's status
itself and ends it with the last pending action. So **an app's own `useFormStatus` reader in a
`Form.Root` can stay pending after the Form's parts have ended**. Use `Form.Submit`, or
`children(state)` of the Root. The library does not keep react-dom from starting the status
(running the action outside the submit event would do it): `useFormStatus().data` and a
`useActionState` dispatch both need it.

**One value for all parts.** The Form's pending is `own || reacts`: `own` is the pending of its
submissions by the table above; `reacts` is the form's status while the submission that started
it was not intercepted (a `formAction` submitter, a replay). The Fields re-arm (3.4) on the
`true → false` edge of that value in their render, and the Form's settle effect runs after the
same commit, so the order "the errors are in the DOM, then the focus" holds on every path.

The settle is seen twice, on purpose:

1. **By every `Field.Root`, in the settle render.** Each Field reads the Form's pending from the
   form context and, on its `true → false` edge (the render-phase derived-state pattern), re-arms: `dismissed`
   is cleared and the flight's "suppress at the next settle" flag is promoted to `suppressed`
   (3.4). The action's result and the end of the Form's pending land in the **same
   commit**, so the next errors are in the DOM, slot written, when the Form's effect runs. A Form
   effect advancing a counter one commit later (the first draft's "settle generation") would have
   focused a field whose new error was not rendered yet and whose slot did not block yet
   (developer choice 1, agreed by the review).
2. **By the Form, in its settle effect**, in this order (after **a submit in between**, below, it does nothing):
   1. if any registered Field **shows** a server error at this commit (`serverShown`, which
      already excludes dismissed and hidden stale ones): **focus** the first such Field's target
      in document order (3.5), or announce when focus is already there;
   2. otherwise, if `autoReset`, the submission was intercepted, the user has not edited the form since
      (above; not asked when its dialog closes for this success or is closed already), and the form **has no error**
      (`errors`, the prop at this commit, read through `latest`, has no non-empty entry at all,
      hidden stale entries included, and `error` is empty, 3.7): `form.reset()`. A result that flags only a value the user replaced during the
      flight (walkthrough 5) therefore resets nothing: the user's new value stays and is
      submitted next (developer choice 3; the first draft's "no non-empty, non-suppressed entry"
      would have wiped it).
   3. in both cases, when `error` is not empty and a `Form.Error` is mounted, the form-level
      messages are announced (3.7).

`form.reset()` from the effect, not `requestFormReset`: the latter must run inside a transition
and resets at that transition's commit, which here would be a second commit for the same result;
the plain call fires the same `reset` event every native-input component and every Field already
listens to (conventions 3.8), in the same task as the settle commit. A reset after success is
what React does by default and what a "create" form expects; a "save settings" form whose values
should persist passes `autoReset={false}`, and a settings form whose defaults come from the
server gets the new defaults applied before the reset (React's `defaultValue` rule): they are in the
commit that ends the submission (above).

### 3.3 `errors`

```ts
export type FieldErrorValue = string | readonly string[] | null | undefined;
export type FormErrors = Readonly<Record<string, FieldErrorValue>>;
```

Keyed by field **`name`**; `""`, `[]`, `null` and `undefined` mean no error. The object usually
is the action state's own (`state.errors`), but it can be anything: a loader result, a prop from a
Server Component (serialisable), or a constant for a story. A form-level message (not about one
field) does not go here: it is the `error` prop (3.7). The library reserves no key in `errors`.

**A field error is a statement about the values that were sent**, shown at one of them. While the
form still holds them it is the control's custom validity, so the browser blocks the same
submission (3.4): right for "this title is taken", wrong for "the request failed". What fixes it can
be another field ("Only Dr. Tanaka does X-rays" on the service, fixed by choosing the doctor), so any
edit in the form lets the next submission through. A transient failure, or anything else the user
cannot fix by editing the form, belongs in `error`.

An entry whose key matches no Field keeps its behaviour: nothing shows it, nothing is focused or
announced, and it still counts as an error for `autoReset` and for a dialog's close. That is what
the error-summary pattern (11.6) relies on; it is not the form-level channel, and a misspelt
field name ends up there silently.

A result reaches the Fields in one of two ways (3.2): the action returns it, which is the short
way and the one whose form never waits for another component's save; or the parent passes
`errors`, usually `state.errors` of `useActionState`, which is the pattern React documents and the
one that shows field errors without JavaScript. An action that **throws** produces no result: it
is reported (conventions 2.4), nothing is reset, no focus moves and nothing is announced (3.6).

### 3.4 Server errors on a Field: shown, dismissed, re-armed, suppressed

A `Field.Root` inside a `Form.Root` reads `{ errors, submittedData }` from the Form context and
keeps three flags of its own. For its `name`:

- `serverMessages` = `errors[name]` normalised to `readonly string[]`.
- `dismissed` = the user edited the control (`input` or `change` on it, or a FUNSTACK control's
  `notifyChange(true)`) **since the last settle**: set by the edit, cleared by the Field on the
  `true → false` edge of the Form's pending (3.2), so a settle re-arms every field at once with no
  reset bookkeeping, and the next submission's errors are shown even when they are the same
  strings (the research's "clearing a server error on next input", with a precise re-show rule).
  It is kept as the count of settles the Field had committed when the edit happened (dismissed
  while it equals the current count), not as a flag: an edit's state write lands after its
  event's dispatch (2.4), and when that event started a submission (OTPField's
  `submitOnComplete`, an Enter) the write, or React's rebase of it over the settle's
  render-phase update, would otherwise hide the answer to the very submission it preceded.
- **Two hide flags for a stale value** (review M1). `suppressNext` is written during a flight:
  every refresh while the form is pending and the Form ran the submission compares
  `formData.getAll(name)` with `submittedData().getAll(name)` (string entries element-wise; a
  `File` counts as unchanged) and records whether the value differs from what was sent. It is
  reset to `false` on every `submit` event (a queued second submission sends the current values,
  and never crosses a pending edge) and at the `false → true` edge. At the `true → false` edge it
  is **promoted** to `suppressed`, which then stays **fixed until the next settle**. The split is
  what keeps a hidden stale error hidden while the next submission is in flight: `errors` still
  holds the old result during that flight, `dismissed` was cleared at the settle, and a single
  flag cleared on `submit` re-showed "a@b.c is taken" for a value the server never judged, blocked
  a queued second click through the slot and moved focus (the review's reproduction). The first
  draft's per-generation set had the same frozen-until-settle property; the two flags keep it in
  the per-Field model.
- `suppressed`: the user changed the value while the submission was in flight, so the error is
  about a value they already replaced; showing it would also block the resubmission of the new
  value through `setCustomValidity` until they edited the field again.
- `serverShown` = `serverMessages.length > 0 && !dismissed && !suppressed`.

**What blocks.** `serverBlocks` = `serverShown && !released && !changed`. While it holds, the Field
writes the messages into the custom-validity slot (2.1), so the control matches `:invalid` and
`:user-invalid`, `validity.customError` is true, and a resubmission of the unchanged values is
blocked by the browser (the `invalid` event then runs the usual cancel-and-focus path, 2.5: "fix this
first"). Otherwise the slot is `validate`'s, the platform sees no server error, and the message
stays on screen with `data-invalid` and `aria-invalid="true"`, until the Field's own edit or the
next settle. Shown and blocking are two things, because the server names one field and the user may
fix another. After the next settle the same errors show, block and take focus again.

- `released` (a ref of each Field, cleared at its settle edge): something happened that makes the next
  submission a new one. An `input` event on the form owner, a FUNSTACK control's change by the
  user (`notifyChange(true)`; a control without a Field tells the Form itself, 7.1), a form reset, and
  a `submit`: what has gone through once is not blocked after a failure (3.6), when `errors` is
  still the old result. Not a `change` event: the focus on the errored field blurs the one where
  the user pressed Enter, and the browser fires its `change` then, for text that was just sent.
- `changed`: the form's data differs from what the newest submission sent (without the submitter's
  entry), or, before the first one, from what the form held when it mounted with errors. It covers
  what no event tells: a value your state changed, a rolled-back value, an edit made while the
  submission ran. Read with every recomputation of the slot, and in the capture phase of what makes
  the browser validate next: a click on a submit button of the form, and Enter in one of its inputs
  (a form without a submit button gets no click). Never a click on another control: a checkbox is
  toggled before its `click` is dispatched, and a render between that and React's listener would
  write the old `checked` back. For the same reason only the slot is written there, and the state
  after the dispatch, as for an edit (2.4). It is a comparison, not a flag: back at the values that
  were sent, the error blocks.
- Known limit: `requestSubmit()` from a script after a change that no event told: the first attempt is
  still blocked, and its `invalid` event updates the slot, so the next one goes through.

Native constraints and `validate` are not touched. When one of them fails on a Field that still shows
a released server message, its own message comes first: that is what blocks. A refusal message
(`details.keepDraft(message)`, 2.2) is the control's and is not released: it never blocked.

Errors present at mount (initial action state, a server-rendered page after a progressive
enhancement post-back, a Server Component prop) are shown: nothing was dismissed, nothing is
suppressed. The Form does not focus on mount (3.5). A Field **outside** any `Form.Root` has no
server-error channel (`validate` and native constraints only).

Why the settle edge and not the `errors` object's identity: the identity changes on every render
for an inline object (`errors={{ email: state.emailError }}`), which would re-show a dismissed
error on every keystroke of a controlled form. The cost of the edge rule is that an `errors`
change that did **not** come from a submission through this Form (a consumer updating the object
from elsewhere after the user dismissed the error) is not re-shown until the next settle;
documented, and rare.

### 2.6 A Field in hidden content

A hidden control is still in its form: it is validated and posted. What the Field does depends
on how it is hidden.

- **In a panel of a Tabs inside the form** the panel is hidden by the `hidden` attribute and
  the Field's effects run (`design/components/tabs.md` 5.4): `validate`, the registration with
  the Form, a server error and a reset all work as on screen. The message is in the DOM and
  not visible, and the control cannot be focused, so a submission attempt and a server error
  select its tab first (tabs.md 5.5, and 3.5 below).
- **Under an `<Activity mode="hidden">`** (the app's own, or a Tabs outside the form whose
  control names the form with the `form` attribute) the Field's effects are stopped, and the
  Field does nothing until it is shown: the control keeps the custom validity it had at the
  hide, so an error corrected elsewhere still blocks and a rule broken since does not;
  `validate` and the server errors are read again when the Field is shown; a reset is heard
  then (`internal-hooks.md` 3.8 rule 11). A Field that was never shown has not validated at
  all. This is a documented limit: a form split over hidden parts is hidden the plain way.

### 3.5 Focusing the first errored field

After a settle with errors (3.2) the Form focuses the first Field, in document order, that shows a
server error (`serverShown` at this commit). Fields register `{ getFocusTarget, showsServerError,
serverMessages, refresh }` with the Form from a layout effect (the Form sorts by
`compareDocumentPosition` at settle time, so the registration order does not matter). The focus
target is the control, or for a group its first enabled named member (2.5). The effect runs after
the commit that rendered the errors, so the control's description already lists the error (2.4).

When the target **already has focus** (the user pressed Enter in that very field and the server
rejected it), `focus()` does nothing and a changed `aria-describedby` on the focused element is
not announced by NVDA or VoiceOver. The Form then speaks the Field's server messages through
`target.ariaNotify()` instead (the same fallback as the collector's, 2.5; review M2,
product-owner decision). Nothing is announced when focus moved: the description is read at focus.

**A control in hidden content.** Before focusing, the Form looks for errors whose control is
not rendered (`checkVisibility()` is `false`): the control of a Field in a hidden panel, which
is registered and shows its error there (2.6), and, for an error without a registered Field,
the first control of that name in `form.elements`. If one of them precedes every shown candidate in
document order, the Form makes a reveal request for it (`design/components/tabs.md` 5.5). The
request is answered with `true` when the control is shown or nothing claimed it, with `false` when
the reveal was refused. The Form then focuses the first errored Field that is shown: the revealed
one if the reveal worked, otherwise the first shown candidate as before. If there is none, the label and the server
messages of the control are announced, with the form-level ones before them (`tabs.md` 5.5 point 5). A control that is not
rendered and that no panel hides (`type="hidden"`, the app's own CSS) is passed over.

**An answer that came while the form itself was hidden** (a form inside a panel the user has left)
is handled at the reveal without a focus move and without an announcement: the user is doing
something else then. The messages are there, and `autoReset` applies.

No focus on mount, even with initial errors: focusing on page load is the kind of focus move
assistive-technology users complain about, and a progressive-enhancement post-back lands on a
fresh page where the consumer decides (an error summary with `tabIndex={-1}` and `autoFocus`, or
nothing). No focus when the errors have no matching Field, and none for a form-level `error`: it
is announced instead (3.7).

### 3.6 Repeat submissions, resets in flight, errors thrown

- **A duplicate submit is cancelled by default** (`whilePending`, default `"ignore"`, conventions
  2.5.1 and 2.7; #329), whether it comes from a second click, Enter in a field or
  `requestSubmit()`:
  - *What a duplicate is.* The form data equals that of the **newest** submission, while that one
    is pending: the same entries (name and value) in the same order, with the submitter's own.
    Files are compared by name, size, type and `lastModified`. On, off, on is three submissions:
    each differs from the one before. A submission that is older than the newest is not compared
    with, also when it is the only one still pending.
  - *A submit with other data waits its turn.* What the user changed is never dropped, and the
    server gets the submissions in the user's order. The `FormData` is taken at the submit; a
    plain function is called with it when the submissions before it have settled, also when they
    failed, and also when the form is unmounted by then. It is the function of the submit
    (conventions 2.5 rule 4). Every submission is sent, so a form that submits itself on every key
    builds a backlog, which also delays the page's transitions: debounce it.
  - *A form that switches to another record needs a `key`* (conventions 2.5 rule 4), or the id in its
    data (a hidden input): with `action={approve.bind(null, id)}` alone, the same data for B is a duplicate
    of A's pending submission and is ignored.
  - *A `useActionState` dispatch.* It returns no promise and is queued by React itself (its action
    queue). The Form's `pending` stays true until the last settles; one settle per
    status edge, which is one edge for the whole overlap. **The newest submission decides** it:
    an older one's result neither resets the form nor closes a dialog nor clears newer text. The
    new `submit` event resets every Field's `suppressNext` (3.4), since it sends the values of that
    moment.
  - *What the data does not show.* A control without a `name` is not in the form data, and an
    action may read it from React state. So an `input` event in the form, from a control that has
    no `name` or does not belong to the form, counts as a change since the newest submission.
    `input` alone: a `change` can come with the blur of a click on the submit button, for text
    that Enter has already submitted. **Known gap:** a change without an `input` event inside the
    form (a button that sets state, a nameless control in a popup) is not seen, and a repeat of
    the same data is taken for a duplicate even if the user means it (the same chat message
    twice). Give the control a `name`, or set `whilePending="run"`.
    - *How long it is pending.* As long as the Form is pending for it (3.2): until the promise of the
    `action` settles, or until React commits the submission's transition, or until it throws. So a
    form that looks pending ignores a repeat, also while an unrelated action holds the commit. Its count as a
    pending action (conventions 2.3.1) ends when the promise settles, and without a promise (the
    dispatch of `useActionState`) at the commit or when the form unmounts; every overlapping submission counts
    for itself. The submission itself always runs in the Form's transition, never in the event. A throw, a rejection and a framework's
    navigation error end it too. The record is a ref, so two submits in one task are one.
  - *While the dialog around it is closing.* `Dialog.Form` (Drawer's and AlertDialog's too) asks for
    its close when the action has settled, and an awaited `openChangeAction(false)` can keep the
    dialog on screen after that. A repeat of the settled submission stays a duplicate until that
    close ends (`holdRepeats` of the form context), so a click there does not save twice. The form
    may have been reset meanwhile, so data that equals the form's data right after the reset is a
    repeat too. A close that the parent refuses, or whose action fails, ends the hold, and the
    submit button works again. As everywhere, other data runs, and `whilePending="run"` runs
    everything. Nothing shows on the submit button for the hold: the Root's `data-pending` does.
  - *Before hydration* the browser submits, and nothing is ignored. A submission that React replays
    after hydration has no submit event for the Form to see: the Form takes its data from the
    form's status, and it is pending until that status ends. Its promise is React's: the Form does not see
    it settle before the status ends, and the status would wait for a submission that waits. So a
    submission after it does not wait: the two overlap.
  - *Cancelled early.* The Form's native capture listener `preventDefault()`s the event. While the
    form is hidden (`<Activity>`, a Suspense fallback) the listener is detached and the Form's
    `onSubmit` does the same check. A duplicate, and a submit that a consumer's `onSubmit` vetoes,
    are no submissions: the one in flight stays the newest, for the Form and for a `Dialog.Form`
    (`FormContextValue.newestSubmission`).
  - *Not covered*: a submitter with its own `formaction`. It is React's path (3.1): it is never
    ignored, nothing is compared with it, and it neither waits nor makes wait. `Button formAction` has its own guard (button.md 5.2).
- **A submit in between** the commit that ends the pending and the settle effect, which React can run some milliseconds later.
  The Form notes in that commit which submission has ended, so a new one is not taken for it: the settle effect does
  nothing (no reset, no focus, nothing spoken), and no dialog closes. The new submission decides at its own settle. A submit with the same data is a
  duplicate also then, if the success is about to reset the form or close its dialog; after an error, or in a form that is not
  reset, it runs.
- **With `whilePending="run"`** every submit calls the action at once, a duplicate and one with other
  data alike.
- **A form inside the form.** React bubbles the `submit` of a form that is portalled out of this
  one (a dialog among the children). The Form's `onSubmit` ignores an event whose target is not
  its own element.
- **A user reset while pending** (`<button type="reset">`): the values go back to their defaults
  and `:user-invalid` clears; every control listening to `reset` dispatches its platform change.
  When the result arrives, its errors are about values that changed → hidden (`suppressNext`
  promoted at the settle, 3.4), which is the right answer for a form the user just emptied, and
  they stay hidden through the next flight.
- **The action throws** (a network failure): `Form.Root` catches it. Nothing is reset, no
  settle effect runs, no focus moves, the values stay, and the error is reported (conventions
  2.4), whichever submission it was. A consumer who wants the message in the form returns
  errors instead, which is what `useActionState` is for.
- **The action redirects** (`redirect()` of Next.js throws a special error): not a failure. The
  Form rethrows it from render, so Next's own Error Boundary gets it and navigates (conventions
  2.4.3 item 12). The provider is not called.
- **Children suspend after the settle** (the result re-renders a suspending list): the settle
  commit waits, `pending` stays true, the errors appear together with the content (Suspense-native
  order, as Dialog 8.1).

---

### 3.6.1 A Form that is mounted again

```tsx
const [state, formAction] = useActionState(save, {});   // above the dialog
<Dialog.Popup>
  <Dialog.Form action={formAction} errors={state.errors}>…</Dialog.Form>
</Dialog.Popup>
```

The dialog closes after a failed submission and is opened again: the form is new and empty, and
`state.errors` still holds the errors of the old one. So:

- **A `Form.Root` that mounts with the result a Form unmounted with ignores it, until it
  changes.** The result is `errors` and `error`. "The same" is by identity: the same `errors`
  object, or, with no `errors`, the same `action` function and the same `error`.
- **Only a result of a submission that the unmounted Form made itself is remembered.** Errors
  given from elsewhere (a constant, a result loaded with the page) show at every mount.
  Such a result is what the props hold at the unmount after a submission of that Form settled, or
  what they changed to since it mounted, if it made a submission. A submission that threw has none.
- The next result shows as always: other props, or the settle of a submission of the new Form that did not
  throw. The second matters for the same error twice, which can be the same string or object. It
  is read in the commit of the result, so neither the pending time nor a result that waits for its
  content shows the old error.
- An `errors` without an entry counts as no `errors`, so `errors={state.errors ?? {}}` is fine.
- A Form that replaces another in the same commit (a new `key`) is covered: it looks again in a
  layout effect, because the old one is unmounted after the new one rendered.
- A Form hidden by `<Activity>` is not unmounted.
- Not affected: a form that stays mounted (a `keepMounted` popup: its values stay too, and the
  errors still belong to them); a submission without JavaScript, whose errors arrive with
  hydration; a server render, which remembers nothing.
- **Values you hold yourself come back without their error.** A wizard step that is mounted again
  with the refused values in your state shows them with no error until they are changed or
  submitted: keep the Form mounted, or keep the errors with the values and pass a new `errors`
  object.
- Not recognised: an `errors` object that is rebuilt on every render (`errors={{ ...state.errors }}`).

The memory is a module-level `WeakMap` keyed by the `errors` object or the action, written in
the unmount cleanup, so it holds nothing alive.

### 3.6.2 A submission that waits for files

A FileUpload makes a submission wait while its files are not ready (`file-upload.md` 7). It is the only control that
does. **The press takes the fields, the submitter and the action in the `submit` event, as every submission does; only
the files are taken later, from the lists.** So what `pending` does to the form afterwards (a `<fieldset
disabled={pending}>`), another record shown in the same form, or an unmount changes nothing of what is sent. A plain
`<form>` cannot wait, and refuses instead.

1. **When.** At a `submit` event that passed the browser's validation and is no repeat (3.6, with the entries that
   3.6 keeps for controls disabled while pending), the Form looks at the FileUploads of the form that post: those in
   the form at the press with a `name` and not disabled, with their `name`, `required` and `readOnly` of the press. If
   the files of one are **not ready**, the submission waits. Not ready: an upload is `"waiting"` or `"uploading"`, or
   a dropped folder is still being read, with or without `uploadAction`.
   - A file is not ready from the event that adds it until React has committed it. The FileUpload renders what it
     has at the `submit` event, before the Form looks (`file-upload.md` 7), so a result that only lacked its render
     does not make the submission wait.
   - The Field's `validate` is not judged at the press for a FileUpload whose files are not ready: a rule "at least
     two files" must not refuse while two files upload. The native constraints are judged: the input holds the
     chosen files, so `required` is met by a file that still uploads.
   - Every FileUpload of the press has a place in the data, also one whose list is empty then.
   - **A FileUpload that `pending` disabled** (`disabled={pending}` on it, its Field or a fieldset around it) is
     locked in the sense of 3.6: at a press that replaces (rule 5) it counts as it did at the press before, with its
     props of that press. It is waited for, and its files are sent.
   With every file ready, nothing of this section applies.
2. **What is sent.** The `FormData` of the press, with the submitter's entry, to the action of the press. When every
   file is ready, the entries of each FileUpload of the press are taken **from its list, not from the DOM**, and put
   in its place: the values of the uploaded files in list order, or the files themselves without `uploadAction`. An
   entry of another input with the same `name` (the kept ids of an edit form, `file-upload.md` 14) is the one of the
   press.
   - A file added or replaced during the wait is waited for and sent. A file removed is not sent, whether it was
     uploaded or not. A file whose `removeAction` still runs then is not sent and not waited for; if that removal is
     rejected, the file is back in the list of a record that was saved without it. Accepted.
   - A field the user edits during the wait is **not** sent with this press. The edit stays in the form, which a
     success then does not reset (3.2); the next press sends it (rule 5).
3. **The files are judged when they are taken**, from the lists and never from the input's validity:
   - a failed upload: rule 6;
   - `required` and no file left: refused, with the browser's message for a missing value;
   - then every Field's `validate` runs on the data that will be sent, not on a new reading of the form, which may
     be disabled, edited or gone.
   Not valid: the submission ends as a refused attempt (2.5) and nothing is sent. **`pending` ends first, and is
   committed, and then the message shows and the focus moves**: a control that `pending` disabled takes no focus and
   has no message before that. A message of `validate` that was judged on the data to be sent is shown at its Field
   only, as a refusal message (2.1), and is no constraint. It goes at the next edit there or at the next press,
   which judges the form as it is then: the form on the screen may be valid by now (a note that is
   needed without a file, typed during the wait, and then the file removed), and the user must still be told why
   nothing was sent. With a submitter that has
   `formNoValidate`, `required` and `validate` are not judged, as at its press.
4. **`pending`** is true from the press: `data-pending` on the form, `Form.Submit`, `Form.Error` and the Fields, and
   `state.pending`. It ends as 3.2 says for the run. The wait is outside any transition and is not counted as a
   pending action (conventions 2.3.1): a control the user changes meanwhile saves as on an idle page. The Form's
   transition, and its count, begin when the action is called. The app's own `useFormStatus` is React's: it is not
   pending during the wait.
5. **A press while it waits replaces it.** Nothing has been sent yet, so the last press counts, and there is one
   record.
   - The new press is compared with the waiting one without the FileUploads' entries: they are left out for as long
     as a file added now would still join the waiting submission. The same data is a repeat and is ignored. Other
     data, or another submitter, replaces: the fields, the submitter and the action are those of the new press, and
     "edited since the submit" (3.2) starts again from it. Its data is the one of 3.6, with the entries kept for
     controls that `pending` disabled.
   - A press that the browser refuses fires no `submit` event, and one that a handler of the app cancels is no
     submission: both leave the waiting one as it is. "Save draft", then "Publish" on a form that is not valid,
     shows the errors and saves the draft.
   - **With `whilePending="run"` nothing is replaced**: the prop says that every press calls the action, and means it
     here. Each press during the wait is a submission of its own, also with the same data, with the fields, the
     submitter and the action of its press. The next press fixes the file set of the ones before it: a file added
     later belongs to the newest only, a file removed later leaves every one that still waits. Each action is
     called when its own files are ready and judged, in the order of the presses when several are ready together;
     none waits for another's action, as always with `"run"`. A failed upload ends every submission whose set has
     that file, with one message.
   - **Once the files are taken** (the action is called, or the submission waits for its turn behind an earlier
     one), it is an ordinary submission. A later press is compared with all of its entries, the files included, and
     other data is a second submission with a wait of its own (3.6).
   - **Only a press on the same filling replaces.** After a reset that was not the reset button, or an unmount of
     the form (rule 8), the waiting submission is detached: its file set is fixed, it is never replaced and never
     compared with as a repeat, and the next press is a submission of its own, after it in order. Title T with file
     a, a press, `form.reset()` from code, title T with file b, a press: two submissions, the second with b.
   - A FileUpload that unmounts alone (rule 8) fixes its own list for the waiting submission, and the form is still
     the same filling: a press replaces the fields and keeps that list. If another FileUpload has mounted in its
     place, the files of the one that was in the form at the press count.
   - **A form that shows another record without a `key` loses the first one**: a press for A, the switch, a press
     for B during A's wait, and B replaces A, which is not saved. 3.6 asks for the `key`; here forgetting it costs a
     record. The docs page says so.
6. **An upload fails** (its item is `"failed"`): the submission ends and the action is not called. It is a refused
   attempt (2.5): the control's message shows, focus moves to the Trigger's input, and the message is spoken. An
   upload that ends by `details.reject()` removed its file; that is no failure. A file added during the wait is part
   of the submission, so its failure ends it as well. The failure is a constraint of the input from the moment the
   upload settles, written to the element then and not with a render, so it also holds while an `<Activity>` hides
   the FileUpload.
   - **A FileUpload that is hidden inside a form that is shown** is a hidden control of a refused attempt (2.5,
     `tabs.md` 5.5): a reveal is requested, and without one the label and the message are spoken.
   - **When the form itself is not rendered** (a dismissed dialog that keeps its content, an `<Activity>` around the
     form), nobody sees the message: the failure is reported as in rule 8, also one the action handled with
     `details.keepDraft(message)`, and the message is at the control when the form is shown again. The same holds
     for a refusal of rule 3 there.
7. **The reset button withdraws it** (the one that waits on this filling; a detached one goes on): nothing is sent, `pending` ends, nothing is reported, and the reset cancels the
   uploads. The user has emptied the form before anything left it. The Form knows the button by its click on a reset
   button of this form that no handler cancelled; the `reset` event does not tell. So an app's own "Discard?"
   dialog that calls `form.reset()` after a confirmation is a reset from code (rule 8), and the record is sent: the
   docs page says that such an app must not offer it while the form is pending, or must use a reset button. Once the action has been called
   a reset changes nothing of that run, as in 3.6.
8. **Any other reset, and an unmount, detach it: the submission is still sent.** `form.reset()` from code, React's
   own reset after a `formaction` submission, the unmount of the form: the user pressed the button, and none of
   these is their wish to take it back. The lists of that moment
   stay the submission's, and so does the list of one FileUpload that unmounts alone (a conditional field), while
   the rest of the form goes on as before. They are taken before the FileUploads clear them; their uploads go on, not cancelled through
   `signal`; when they have ended the files are judged (rule 3) and the action is called. Uploads of files that
   belong to no submission are cancelled as always (`file-upload.md` 8). **Nothing there can show a failure**, so it
   is reported (conventions 2.4) and nothing is sent: a throw as itself, once; a `details.keepDraft(message)` as an
   `Error` with that message, or with the fallback of `file-upload.md` 7; a refusal of rule 3 as an `Error` with its
   message. The report is the only sign that the record was not saved: the app gets it in the `onError` of an
   `ActionErrorProvider` that is above what unmounts (around the dialog, not inside it) and shows it there, for
   example as a toast; without one it goes to `reportError`. A form hidden by an `<Activity>` goes on as a mounted
   one does.
9. **A submitter with its own `formaction`** is React's path and cannot wait. While files are not ready the Form
   cancels that submit and shows the control's message `"Wait until the files are ready."`. In a `Form.Root` it is
   shown as a refusal message (2.1), not as a constraint: the normal button is not refused by it, so its press
   waits, or replaces, as always. It goes when the files are ready or at the next press, and it never touches a
   submission that waits (rule 3 judges from the lists). In a plain form it is a constraint, while files are not
   ready.
10. **`ExclusiveActions`** (conventions 2.5.2): the Form is no member, waiting or not. An app that must block
    buttons during a submission reads the Form's `pending`, which covers the wait.
11. **In a `Dialog.Form`** the dialog stays open through the wait and the run, and closes after a success, as
    before. A dialog the user dismisses while the submission waits: it is sent all the same (rule 8 when the content
    unmounts; as a mounted form when it is kept), and the close that the success asks for finds the dialog closed.
12. **The event log** has no entry for the wait; the submission has none either (conventions 16.5).

### 3.7 Form-level errors: `error` and `Form.Error`

```tsx
const [state, formAction] = useActionState(createTask, {});
// state: { errors?: { title?: string }, error?: string }

<Form.Root action={formAction} errors={state.errors} error={state.error}>
  <Form.Error className="form-error" />
  <Field.Root name="title" required>…</Field.Root>
  <Form.Submit>Create</Form.Submit>
</Form.Root>
```

`error` has the type of one entry of `errors` (`FieldErrorValue`: a string, several strings, or
nothing), normalised the same way. The two props are the two kinds of failure:

| | `errors[name]` | `error` |
| --- | --- | --- |
| Says | this field's value is wrong | the submission failed |
| Shown by | the `Field.Error` of the Field with that name | `Form.Error` |
| Custom validity | written on the control while it blocks (3.4) | never |
| Submitting the same values again | blocked until something in the form changes | allowed: that is the retry |
| Dismissed by | the field's next edit | nothing; replaced by the next result |
| At the settle | the first such field is focused | announced, no focus move |
| `autoReset`, `Dialog.Form` close | prevented | prevented |

Rules:

1. **`Form.Error` is a mirror of the prop.** It renders its `<div>` exactly while `error` has a
   message, and `null` otherwise: at mount (a post-back, a loader result), after a settle, and
   while the next submission is in flight (the action state still holds the previous result;
   `data-pending` is on the part for a consumer who wants to dim it). There is no dismissed or
   suppressed state as a Field has (3.4): the message is not about a value the user can edit.
2. **"The form has an error"** is one predicate, used by `autoReset` (3.2) and by `Dialog.Form`'s
   settle close (dialog.md 8.1): `errors` has a non-empty entry, `error` is not empty,
   or the returned result has a failure that cannot be shown (3.2). It is
   `FormContextValue.hasError`. A submission that reports a form-level error therefore keeps every value and keeps the dialog
   open.
3. **The announcement.** After a settle at which `error` is not empty, the Form speaks the
   messages (joined with a space) through `ariaNotify()` on the form element, once per settle,
   also when the text is the same as last time (a second failed retry is news). Only while a
   `Form.Error` is mounted (it registers its presence with the Form, as `Field.Error` does with
   its Field): a consumer who renders the message in their own markup owns its announcement.
   When the same settle also announces a Field's server messages because focus was already on
   that field (3.5), the two are one announcement, form-level messages first. Nothing is
   announced at mount.
4. **No focus move.** Focus goes to the first errored Field if there is one (3.5), else it stays
   where it was (usually the submit button, which is where the retry is).
5. **No `role="alert"` and no `aria-live`** on `Form.Error`, for the reason `Field.Error` has
   none (4.2): the announcement is rule 3's, and a live region would read it twice.
6. Several `Form.Error` parts may be mounted (top and bottom of a long form); the announcement
   is still one. A `Form.Error` outside a `Form.Root` throws (conventions 9.5).
7. Before hydration and without JS the part is plain markup in the server HTML for whatever
   `error` the page was rendered with. `error` is serialisable, so a Server Component may pass
   it.
8. No `transition` prop (section 9). The part appears in the settle's commit and animates with
   CSS `@starting-style`.

An action that **throws** is reported to the app (3.6, conventions 2.4), which can only show
it as a generic message. `error` is for a failure the action caught and returned, shown in
the form.

## 4. Props and types

Shared types come from `packages/ui/src/internal/types.ts`. Every Field part's function props
(`className`, `style`, `children`, `render`) receive the same `FieldState` (one state object for
the whole Field, see conventions feedback 10).

### 4.1 `Field.Root`

```ts
/** A plain, serialisable snapshot of the control's `ValidityState` (all `false` and `valid: true` on the server and before the first read). */
export interface FieldValidity {
  readonly valueMissing: boolean;
  readonly typeMismatch: boolean;
  readonly patternMismatch: boolean;
  readonly tooLong: boolean;
  readonly tooShort: boolean;
  readonly rangeUnderflow: boolean;
  readonly rangeOverflow: boolean;
  readonly stepMismatch: boolean;
  readonly badInput: boolean;
  readonly customError: boolean;
  readonly valid: boolean;
}

export interface FieldState {
  /** An error is shown: the control matches `:user-invalid`, a server error for this field is shown, or the control holds a refusal message (`details.keepDraft(message)`, 2.2). */
  readonly invalid: boolean;
  /** The messages shown: `[validationMessage]` for a native or custom constraint, the server's strings for a server error, with a refusal message first when the control holds one; `[]` while nothing is shown. */
  readonly messages: readonly string[];
  readonly validity: FieldValidity;
  readonly disabled: boolean;
  readonly required: boolean;
  /** `Field.Root readOnly` or the control's own (`data-readonly`). */
  readonly readOnly: boolean;
  /** A submission of the enclosing `Form.Root` is not over (3.2); in a plain `<form>`, `useFormStatus().pending`; `false` outside a form. */
  readonly pending: boolean;
}

export type FieldValidate = (value: string, formData: FormData) => FieldErrorValue;

export interface FieldRootProps
  extends Omit<ComponentPropsWithRef<"div">, "className" | "style" | "children"> {
  /** Form field name: the control's default `name`, the key in `Form.Root errors`, and the entry `validate` reads. */
  name?: string;
  /** Disables the control (native `disabled`) and marks every part `data-disabled`. */
  disabled?: boolean;
  /** Makes the control `required` (native) and marks every part `data-required`. */
  required?: boolean;
  /**
   * Makes the control read-only (conventions 3.6.1) and marks every part `data-readonly`: the
   * value is focusable and submitted, the user cannot change it, and it never blocks a submission.
   */
  readOnly?: boolean;
  /**
   * A custom constraint, written into the control with `setCustomValidity`. Sync. Receives the
   * field's submitted value (`formData.get(name)` as a string, `""` when absent) and the whole
   * form's `FormData`, so a cross-field rule can read the other field (outside a form: this field's
   * entries only). Runs at mount, on every
   * `input` / `change` in the form (and a FUNSTACK control's value change), on blur, after a
   * reset, at a submission (on the values that are posted, whoever changed them), and when this prop changes (by identity: keep it stable with
   * `useCallback` or a module-level function). Return a string or strings for an error,
   * `null` / `undefined` / `""` for none. Shown when the platform's `:user-invalid` heuristic
   * says so, like a native constraint. Not serialisable: a Field with `validate` is rendered
   * from a client component.
   */
  validate?: FieldValidate;
  className?: StateValue<string | undefined, FieldState>;
  style?: StateValue<CSSProperties | undefined, FieldState>;
  children?: StateValue<ReactNode, FieldState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, FieldState>;
}
```

Owned keys: `data-invalid`, `data-disabled`, `data-required`, `data-readonly`, `data-pending`.
`Field.Root` has no `id` of its own; the ids live on the parts.

**`Field.Root readOnly`** (conventions 3.6.1) reaches the control the way
`disabled` and `required` do: `useFieldControl` takes the control's own `readOnly` and returns
"own or the Field's", and the registration carries it, so every Field part shows
`data-readonly` whichever of the two set it. While the control is read-only the Field treats
it as HTML treats a read-only text input, **barred from constraint validation**: the
custom-validity slot is kept empty (`validate` is not run, a server error does not block the
submission, and the control is skipped by the first-invalid focus and the Form's server-error
focus), an `input` / `change` from
it is not an edit, and a server error for the field is still shown, with nothing to dismiss
it until the next submission. There is no inherited `readOnly`: a native `<fieldset>` has none
(7.4), so a read-only group of Fields is the prop on each. A `Field.Control` renders the
attribute natively, which the platform honours on text-like inputs and a textarea; on any
other element (`render={<select />}`, a checkbox) it warns in development, because nothing
would be read-only there: use `Select`, `Checkbox` and the other library controls.

**`Field.Root disabled` means the control is not submitted**, whatever the control is
(conventions 3.6): a native control gets `disabled`, and a control that submits through hidden
inputs (Combobox, MultiSelect) renders those `disabled` too. Every control inside a Field also
exposes the Field's error as `state.invalid` next to its `data-invalid`, and `state.required`
where it takes or inherits `required` (conventions 4.1 rule 5). Nesting a `Field.Root` inside another is a dev
warning (the inner control would register with the inner Field only).

**`validate` and the prop's identity** (review L4, product-owner decision). A new `validate`
function **takes effect at the commit in which the prop changed**, as 2.1 says: the slot effect
is keyed on the function's identity. The review pointed out the cost: an inline function changes
identity on every render of the Field, including both pending edges of every submission, and
each run builds a `FormData` of the whole form (O(fields × form size) per render in a large
form). The fix commit ae4640d read `validate` through a latest-ref instead, so a new function was
used only from the next read (an edit, blur, reset or attempt): cheaper, but a rule that closes
over outside state (`validate={(v) => v === other ? null : "…"}`) then stayed stale until the
user touched the form, and the docs had to say "derive the rule from its arguments". The product
owner chose the 2.1 semantics: a changed prop is a changed constraint and must be visible at once,
as a changed `pattern` would be; the cost is the consumer's to avoid with `useCallback`, which the
prop doc and the docs page recommend. The latest-ref read was **reverted in d94c22f**: the slot
effect is keyed on `validate`'s identity again, the JSDoc says "in every commit in which this
prop changed identity" with the `useCallback` advice, and the docs page and the `field.test.tsx`
row match.

### 4.2 `Field.Label`, `Field.Description`, `Field.Error`

```ts
export interface FieldLabelProps
  extends Omit<ComponentPropsWithRef<"label">, "htmlFor" | "id" | "onClick" | "className" | "style" | "children"> {
  className?: StateValue<string | undefined, FieldState>;
  style?: StateValue<CSSProperties | undefined, FieldState>;
  children?: StateValue<ReactNode, FieldState>;
  /** Must render a `<label>`. */
  render?: RenderProp<ComponentPropsWithRef<"label">, FieldState>;
}

export interface FieldDescriptionProps
  extends Omit<ComponentPropsWithRef<"p">, "id" | "className" | "style" | "children"> { /* same three + render */ }

export interface FieldErrorProps
  extends Omit<ComponentPropsWithRef<"div">, "id" | "className" | "style" | "children"> {
  className?: StateValue<string | undefined, FieldState>;
  style?: StateValue<CSSProperties | undefined, FieldState>;
  /**
   * Rendered only while `state.invalid`. Default: `state.messages` joined by a space (a refusal message of the control's `details.keepDraft(message)` is one of them, 2.2). A function
   * gets the state: `({ validity, messages }) => validity.valueMissing ? "Enter your email" : messages.join(" ")`.
   * Must not suspend (urgent render, section 2.4).
   */
  children?: StateValue<ReactNode, FieldState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, FieldState>;
}
```

Owned keys: `Label`: `id`, `htmlFor` (present while the registered control is labelable, which is
the default before any control registers; removed when a group control registers), `onClick`
(omitted from the props type, conventions 1.5, as on `MultiSelect.Label`; a `render` element's
own `onClick` runs first and its `preventDefault()` leaves the Label's handler with nothing to
do), the five `data-*`. **A `<button>` control** (MultiSelect's
Trigger, `design/components/multi-select.md` B.8): a `<label for>` would forward its click to
the button and activate it, so the Label's click is cancelled and the button is focused instead
(unless it is disabled), as a label focuses a `<select>` without opening it. Every other control
keeps the platform's label activation. `Description`: `id`, the five `data-*`. `Error`: `id`, the five `data-*`. None of them
takes `role`-changing props from the library: `Field.Error` has no `role="alert"` and no
`aria-live` (research §2: the focus move reads the description; a live region would read it twice
and has broken `aria-describedby` in older VoiceOver), and a consumer who wants an announcement for
a blur-time error adds `aria-live="polite"` through pass-through, accepting the double read after
a submission.

**Referenced only while mounted (#217).** `Field.Label`, `Field.Description` and `Field.Error`
each register their presence with the Field from a layout effect and unregister on unmount
(`usePartPresence`, one per kind). A control references a part's id only while that part is
mounted: the description id in `aria-describedby`, the error id there while `invalid` as well
(`Field.Error` renders `null` while valid: no element, no id), and the label id in a group
control's `aria-labelledby` and in the other library references to the Field label (the
NumberField step buttons, the Combobox and MultiSelect List, Combobox's chips). The Field
exposes these as `referencedIds` (`undefined` for a part that is not mounted) next to `ids`, the
parts' own ids. A key with nothing to reference is omitted from the control's owned attributes,
not set to `undefined`, so the consumer's own tokens stay. No reference dangles after the
Field's first commit; a part mounted later (behind a condition, revealed by a Suspense boundary)
adds its token when it mounts and removes it when it unmounts. A part hidden by `<Activity>` or
by a Suspense boundary that suspends again loses its token while hidden (its layout effects are
disconnected, so it unregisters) and gets it back when shown. `Field.Error`'s registration
also tells the Field it may cancel the bubble (2.5).

Server rendering and hydration: **every part counts as mounted until the Field's first commit.**
The server cannot know whether a part rendered after the control exists (a Description below
the input is the common layout), and the hydration render must match the server HTML, so both
reference every part; the Field's own layout effect, which runs after its children's, settles
the real presence before the first paint and the next render drops the tokens of absent parts.
No hydration mismatch: the change is a post-hydration render. The trade-off: a server page (and
a no-JS page) with a `Field.Label` keeps the label token, as before, but one **without** a
Description, Error or group Label references ids no element has until hydration. The
alternatives were worse: registering into a mutable object during render reaches only the
controls rendered after the part (never a Description below the control) and is a render-phase
side effect; starting from "not mounted", as `useRegisterCount` does for `NumberField.Label`,
would drop the Field label from every server page. A part inside a Suspense boundary that is
still dehydrated has not registered yet, so its token is missing until the boundary hydrates.

### 4.3 `Field.Control`

```ts
export interface FieldControlProps
  extends Omit<ComponentPropsWithRef<"input">, "aria-invalid" | "className" | "style"> {
  /** Native `id`, outside a Field only; inside a Field the Field's (owned). */
  id?: string;
  /** Native `name`; defaults to the Field's `name`. */
  name?: string;
  /** Native `disabled`; the Field's `disabled` also disables the control. Owned. */
  disabled?: boolean;
  /** Native `required`; the Field's `required` also requires the control. Owned. */
  required?: boolean;
  /** Native `readonly`; the Field's `readOnly` also applies (conventions 3.6.1 rule 14). Owned. */
  readOnly?: boolean;
  className?: StateValue<string | undefined, FieldState>;
  style?: StateValue<CSSProperties | undefined, FieldState>;
  /** Must render an `<input>`, `<textarea>` or `<select>`: `render={<textarea rows={3} />}`. */
  render?: RenderProp<ComponentPropsWithRef<"input">, FieldState>;
}
```

No `children` prop (`<input>` is void; a `render={<select />}` carries its options on the render
element, as `Select.Root`'s do). Owned keys inside a Field: `id`, `name`, `disabled`, `required`,
`readOnly`, `aria-invalid`, `aria-describedby` (token-merged with the consumer's, the consumer's
tokens first), `data-invalid`, `data-disabled`, `data-required`, `data-readonly`, `data-pending`. Everything else is
pass-through: `type`, `defaultValue`, `value` / `onChange` for a controlled input, `pattern`,
`minLength`, `autoComplete`, `inputMode`, `placeholder`, `onBlur`, … The library's own listeners
are native (`addEventListener` through the ref, section 14), so no `on*` prop is omitted and the
consumer's `onInput` / `onBlur` run independently.

**There is no `Input` and no `Textarea` part** (#169). A text control has no library state
outside a Field: its text is the browser's, typing is free, and the request is the form's
submission, which `Form.Root` already runs. So:

- **Outside a Field the control is the native element**: `<input aria-label="Search">`,
  `<textarea>`. A part there would render the same element and add nothing (the rule conventions
  7.3 applies to the directive-free form controls).
- **A textarea is `Field.Control render={<textarea />}`**; textarea-only props (`rows`, `wrap`)
  and a `ref` typed for the textarea go on the `render` element. It grows with its content
  through `field-sizing: content` in the consumer's CSS (6.2), which is why there is no
  `autoSize` prop.
- **No `valueChangeAction` on text.** The text of an input is a fact, not a request (vision,
  principle 3; conventions 2.6): it cannot be held, and rolling it back on a rejection would
  delete what the user typed. A controlled input is the native `value` / `onChange`, passed
  through. What the text drives (a search, a filter) leaves the urgent lane in the consumer's
  code (`useDeferredValue`, or Combobox when the result is a list of options).
- **No commit action in this part.** "Save this text when the user is done with it" (blur or
  Enter, `data-pending` on the input, a rule for a rejected save) is a component of its own
  with NumberField's draft-and-commit model, not a prop of `Field.Control`: `TextField`
  (`design/components/text-field.md`).

**`Field.Control` outside a `Field.Root`** (#169) renders the plain control instead of
throwing. Every FUNSTACK form control works both inside and outside a Field (`useFieldControl`
returns nothing to merge outside, 7.1), and a consumer's own styled input built on
`Field.Control` must work for a search box or a table cell without a wrapping `Field.Root`.
Outside a Field the library adds nothing: no `aria-invalid`, `aria-describedby` or `data-*`;
`id`, `name`, `disabled` and `required` are ordinary pass-through (a `render` element's own win,
as for any pass-through prop); the function props receive a `FieldState` whose `disabled` and
`required` are the control's own props (as inside a Field, where they are "own or the Field's",
and as a standalone Checkbox or Switch reports its own), while `invalid` (`false`), `messages`
(empty), `validity` (valid) and `pending` (`false`) are constant: there is no validation without
a Field. Still no `data-*` attribute outside a Field; a `render` element's own `disabled` is not
seen by the state, as inside a Field. `id` is in the props type; inside a Field it stays
owned (ignored with the existing development warning). The other Field parts keep throwing: a
Label, Description or Error outside a Field is a mistake, a control is not. The docs keep
recommending the native element for a direct call site.

### 4.4 `Form.Root`

```ts
export interface FormRootState {
  /** A submission is not over (3.2): the Form's own work, or, for a result that is the parent's, until React shows it. */
  readonly pending: boolean;
}

export interface FormRootProps
  extends Omit<ComponentPropsWithRef<"form">, "onSubmit" | "method" | "action" | "className" | "style" | "children"> {
  /**
   * React form action (`(formData) => unknown`: a Server Function, a `useActionState` dispatch,
   * or a client function), rendered on the form unwrapped so React's progressive enhancement is
   * kept, and run by the Form inside its own transition after hydration (no automatic reset; see
   * `autoReset`). A string is a navigating form. A submitter with its own `formAction` is left to
   * React (automatic reset applies to it). A second submit with the same data is
   * ignored while the first is pending (`whilePending`).
   *
   * It may return (or resolve to) a `FormActionResult`: the Form shows it and is then the owner
   * of its result, and errors in it end the submission when the promise has settled (3.2). Anything
   * else it returns is a success.
   */
  action?: string | ((formData: FormData) => unknown);
  /**
   * Field errors keyed by field `name` (usually `state.errors` from `useActionState`). Each
   * `Field.Root` with that name shows its entry, writes it into the control's custom validity,
   * and clears it on the user's next edit; the next settled submission shows the new entries.
   * Errors present at mount are shown without moving focus.
   */
  errors?: FormErrors;
  /**
   * A form-level error: a failure that is not about one field (usually `state.error` from
   * `useActionState`). Shown by `Form.Error` and announced when a submission settles. Never
   * written into a control's validity, so the same values can be submitted again. While it is
   * not empty the form is not reset and a `Dialog.Form` stays open.
   */
  error?: FieldErrorValue;
  /**
   * Reset the form (`form.reset()`) when a submission the Form ran settles with no error: no
   * non-empty entry in `errors` at all (an error hidden because the user replaced the value
   * during the flight still counts) and an empty `error`. Default `true`. A submission that reports errors never resets, so the
   * user's input, `:user-invalid` and custom validity stay. `false`: never reset.
   */
  autoReset?: boolean;
  /**
   * What a submit does when it repeats the data of the newest submission while that one is
   * pending (3.6; conventions 2.5.1). `"ignore"`: nothing, the event is cancelled. `"run"`: it is
   * submitted again. A submit with other data always runs. Default `"ignore"`.
   */
  whilePending?: WhilePending;
  /** Only with a string `action`. Owned otherwise (React's own with a function action). */
  method?: ComponentPropsWithRef<"form">["method"];
  className?: StateValue<string | undefined, FormRootState>;
  style?: StateValue<CSSProperties | undefined, FormRootState>;
  children?: StateValue<ReactNode, FormRootState>;
  /** Must render a `<form>`. */
  render?: RenderProp<ComponentPropsWithRef<"form">, FormRootState>;
}
```

Owned keys: `action`, `method` (except with a string action), `onSubmit`, `data-pending`.
`noValidate` passes through (the consumer opts out of interactive validation; the action then
runs with invalid data and the Fields show nothing until a server error arrives). `onReset`
passes through (React 19.3 fires it for every reset, the Form's included). A `render` element's
own `onSubmit` is merged and runs first; if it calls `preventDefault()` the Form runs nothing
(the conventions' veto rule, as a `preventDefault()` in `onClick` cancels a Checkbox's change;
review L3). React's own action plugin skips a prevented submit as well, so neither path runs the
action.

### 4.5 `Form.Submit`

```ts
export interface FormSubmitState {
  /** A submission of the enclosing `Form.Root` is not over (3.2); in a plain `<form>`, `useFormStatus().pending`. */
  readonly pending: boolean;
  readonly disabled: boolean;
}

export interface FormSubmitProps
  extends Omit<ComponentPropsWithRef<"button">, "type" | "aria-disabled" | "onClick" | "className" | "style" | "children"> {
  /** Native `disabled`; owned. Never set by the library (conventions 3.6). */
  disabled?: boolean;
  className?: StateValue<string | undefined, FormSubmitState>;
  style?: StateValue<CSSProperties | undefined, FormSubmitState>;
  children?: StateValue<ReactNode, FormSubmitState>;
  render?: RenderProp<ComponentPropsWithRef<"button">, FormSubmitState>;
}
```

Owned keys: `type` (`"submit"`, when the rendered element is a `<button>`), `disabled`,
`aria-disabled`, `onClick` (installed while disabled only, to cancel the click; omitted from the
props type in every state, conventions 1.5, as `aria-disabled` is: a submit is the Form's
`action`, not a click to listen to), `data-pending`, `data-disabled`. `disabled` is native
on a submitter: no `render`, a host `<button>` or `<input>`, or a component (assumed to render a
`<button>`, `rendersButton`; only native `disabled` stops a submitter before hydration). A host
element of another tag (`<a>`) gets `aria-disabled="true"` and a cancelled click instead
(conventions 1.2). Pending never makes it unavailable: `data-pending` alone (3.6). `name`, `value`, `formAction`, `formNoValidate` pass through;
`formAction` as a function takes the submission out of the Form's hands (3.1). `Form.Submit` may
be used in any React-rendered form: inside a `Form.Root` (a `Dialog.Form` with a function
`action` renders one) it reads the Form's pending (3.2), in a plain `<form action>`
`useFormStatus`.

### 4.6 Namespaces

```ts
// src/field/index.ts
export const Field = { Root: FieldRoot, Label: FieldLabel, Control: FieldControl, Description: FieldDescription, Error: FieldError } as const;
export type { FieldRootProps, FieldState, FieldValidity, FieldValidate, FieldLabelProps, FieldControlProps, FieldDescriptionProps, FieldErrorProps } from …;

// src/form/index.ts
export const Form = { Root: FormRoot, Submit: FormSubmit, Error: FormError } as const;
export type { FormRootProps, FormRootState, FormErrors, FieldErrorValue, FormSubmitProps, FormSubmitState, FormErrorProps, FormErrorState } from …;
```

Subpaths `@funstack/ui/field` and `@funstack/ui/form`; both re-exported from the root entry.

### 4.7 `Form.Error`

```ts
export interface FormErrorState {
  /** The form-level messages: `Form.Root error`, normalised. Never empty while the part renders. */
  readonly messages: readonly string[];
  /** The enclosing form's submission is in flight. */
  readonly pending: boolean;
}

export interface FormErrorProps
  extends Omit<ComponentPropsWithRef<"div">, "className" | "style" | "children"> {
  className?: StateValue<string | undefined, FormErrorState>;
  style?: StateValue<CSSProperties | undefined, FormErrorState>;
  /**
   * Rendered only while the form has a form-level error. Default: `state.messages` joined by a
   * space. A function gets the state. Must not suspend.
   */
  children?: StateValue<ReactNode, FormErrorState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, FormErrorState>;
}
```

The shape of `Field.Error` (4.2), without the Field's validity. Owned key: `data-pending`. `id`
is the consumer's (nothing references the part). Must be rendered inside a `Form.Root`; the
rules are section 3.7.

---

## 5. Accessibility

### 5.1 ARIA wiring

| Element | Attributes |
| --- | --- |
| `Field.Label` | `id`; `for` → the control id (labelable control); none for a group control, which renders `aria-labelledby` → this id |
| the control (`Field.Control` or a FUNSTACK control's labelable element) | `id`; `aria-describedby` = consumer tokens + `${id}-description` (while a `Field.Description` is mounted) + (`invalid` ? `${id}-error`, while a `Field.Error` is mounted), absent when that leaves nothing (4.2); `aria-invalid="true" \| "false"`; `required` / `disabled` native |
| a group control (`RadioGroup.Root`, `CheckboxGroup.Root`, multi-thumb `Slider.Root`) | `aria-labelledby` → the Label id while a `Field.Label` is mounted (token-merged; 4.2); `aria-describedby` as above on the group element (a global property, read when focus enters the group); `required` / `disabled` through the group's own props |
| `aria-invalid` for a group | **RadioGroup**: on the `radiogroup` fieldset (a supported role). **CheckboxGroup**: on every Item (`checkbox`), not on the fieldset: WAI-ARIA 1.2 made `aria-invalid` widget-specific and deprecated it on `group` (review L1; the first draft's "valid on `group` / `radiogroup`" held for `radiogroup` only). The Items need it explicitly anyway: the slot's `customError` sits on the first Item, which Chromium would otherwise expose as invalid too early (2.3). The fieldset keeps `data-invalid` and `aria-describedby`. The multi-thumb Slider (#60) is a `group` and gets the same treatment (each thumb's `slider` input). |
| `Field.Description` | `id` |
| `Field.Error` | `id`; no role, no live region |
| `Form.Root` | nothing beyond the form; `aria-busy` is the consumer's through pass-through |
| `Form.Submit` | nothing beyond `type="submit"` |

Why `aria-describedby` for the error and not `aria-errormessage`: the research probed Chromium's
`errormessage` relation and found VoiceOver on macOS still not announcing it (Ark UI #4150, 2026,
fixed by switching to `describedby`), NVDA supporting it, and a11ysupport.io listing it as
unsupported in Safari. `aria-describedby` with the description and the error concatenated
("Use 8+ chars. Too short.") works in every screen reader. **If `aria-errormessage` is added
later it will be in addition to `aria-describedby`, never instead**, and rendered only while
`aria-invalid="true"` as ARIA requires; it is left out of v1 because with both attributes NVDA
reads the error twice, and the single attribute is the one that works everywhere today. Revisit
when VoiceOver supports it (for the product owner, question 4).

Why an explicit `aria-invalid="false"`: 2.3.

Why no live region: 2.5 and 4.2. The error is reached by focus after a submission attempt and by
the next focus for a blur-time error. The one case focus cannot reach, the control that already
has focus (Enter pressed in it), is covered by `ariaNotify()` on that control (2.5, 3.5): one
announcement, from the element the user is on, with no second read when focus moves. An error
summary that is focused after a failed submission is a consumer pattern (section 11.6).

### 5.2 Keyboard

Nothing the platform does not do: Tab order is the DOM's; Enter in a text control submits
(implicit submission, which dispatches a synthetic click on the default button, so a `Form.Submit`
gets `data-pending` the same way); Space / Enter on `Form.Submit`; a click on `Field.Label`
focuses (or activates) the labelable control. The library installs no key handler.

### 5.3 What assistive technology hears, in order

1. Submission attempt, empty required email: focus lands on the email control; announced as
   "Email, edit text, invalid entry, required, We never share it. Please fill out this field."
   (the description includes the error because the `aria-describedby` token and the text were in
   the DOM before the focus move, 2.4).
2. The user types a valid address and submits; the server says the email is taken: focus lands
   on the control again with "This email is already registered" in its description (3.5).
3. The user edits: the error disappears, `aria-invalid` goes back to `"false"`, nothing is
   announced (a correction is not an event).
4. The user presses Enter in the email field itself and the server rejects it, or the field is
   empty and the attempt fails on it: focus is already there, so the message is spoken through
   `ariaNotify()` ("This email is already registered" / "Please fill out this field."), once; the
   description is unchanged for the next focus.
5. The server could not be reached and the action returned a form-level `error`: `Form.Error`
   appears, focus stays on the submit button, and the message is spoken through `ariaNotify()`
   on the form (3.7). Pressing the button again retries; a second failure is spoken again.
6. A TextField's own save is refused with `details.keepDraft("Not saved. Press Enter to try
   again.")` after the user tabbed on: nothing is announced by the Field (the application's
   toast says it). When the user returns to the field they hear "Display name, edit text,
   invalid entry, Not saved. Press Enter to try again." They press Enter: the message leaves
   with the dispatch.

---

## 6. Pending, data attributes, CSS

### 6.1 Attributes

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-invalid` | every Field part | an error is shown (`FieldState.invalid`) |
| `data-disabled` | every Field part, `Form.Submit` | disabled by prop (Field or control) |
| `data-required` | every Field part | `Field.Root required` or the control's own `required` (the control reports its own through the registration) |
| `data-readonly` | every Field part | `Field.Root readOnly` or the control's own `readOnly` (through the registration; conventions 3.6.1) |
| `data-pending` | every Field part, `Form.Root`, `Form.Submit`, `Form.Error` | a submission of the form is not over (3.2) |

Platform pseudo-classes next to them (conventions 4.2): `:user-invalid` / `:user-valid` on the
control and `:has(:user-invalid)` on the Root cover the native half of `data-invalid` with no JS
and before hydration; `data-invalid` is needed for server errors and for the parts that are not
ancestors of the control. `:required`, `:disabled`, `:placeholder-shown`, `:autofill` are the
control's. `form:has([data-pending])` is the same as `form[data-pending]`.

### 6.2 CSS, including `field-sizing`

The library ships no CSS. The recipe the docs show:

```css
.field[data-invalid] .control            { border-color: var(--danger); }
.field:has(.control:user-valid) .control { border-color: var(--ok); }      /* no JS needed */
.field[data-disabled]                    { opacity: .5; }
.field[data-required] .label::after      { content: " *"; }
.error                                   { color: var(--danger); }
.error { opacity: 1; transition: opacity 150ms; @starting-style { opacity: 0; } }   /* enter only (2.4) */

/* The control grows with its content: no JS auto-resize for textareas. */
.control                                  { field-sizing: content; }
textarea.control                          { min-height: 3lh; max-height: 12lh; }
select.control                            { field-sizing: content; }                 /* width follows the selected option */

form[data-pending]                        { cursor: progress; }
form[data-pending] .field                 { opacity: .7; }
.submit[data-pending]::after              { content: ""; /* spinner */ }
```

`field-sizing: content` (Chrome 123, Safari 26.2, Firefox 152; research table) makes a
`<textarea>` and a text `<input>` size to their content, which replaces every "auto-growing
textarea" hook; it is consumer CSS and the library has nothing to add, which is the point. The
docs show it on the `Field.Control render={<textarea />}` example (11.2).

Tailwind: `data-invalid:border-red-500 data-pending:opacity-70 field-sizing-content`.

---

## 7. Existing controls in a Field

### 7.1 The contract: `useFieldControl`

One internal hook, called by `Field.Control` and by the owner part of every FUNSTACK form
control. Outside a Field it returns nothing to merge; inside, it returns the owned attributes and
registers the element:

```ts
// packages/ui/src/internal/form/use-field-control.ts  ("use client")
export function useFieldControl(options: {
  /** `<label for>` can target the element (input, select, textarea, the Combobox Input, a single Slider thumb's input). Groups pass `false`. */
  labelable: boolean;
  /** The control's own props, so "own or the Field's" can be computed. */
  name?: string;
  disabled?: boolean;
  required?: boolean;
  readOnly?: boolean;
  /** The consumer's own `id`: ignored inside a Field (the Field owns it), with a warning. */
  id?: string;
  /** Dev warning tag. */
  component: string;
}): {
  readonly inField: boolean;
  /** Merge into the part's library ref: registers the element with the Field (the input/select/textarea, or a group's `<fieldset>`). `undefined` outside a Field. */
  readonly ref: RefCallback<HTMLElement> | undefined;
  readonly id: string | undefined;                 // labelable inside a Field: the Field's control id; else the consumer's
  readonly name: string | undefined;               // own ?? the Field's
  readonly disabled: boolean;                      // own || the Field's
  readonly required: boolean;                      // own || the Field's
  readonly readOnly: boolean;                      // own || the Field's (conventions 3.6.1)
  /** Owned attributes, empty outside a Field: `id` (labelable), `aria-labelledby` (groups: the Label id), `aria-describedby` (description + error while invalid; token-merged by the part; each id only while its part is mounted, a key omitted when it has none, 4.2), `aria-invalid` ("true" | "false"), `data-invalid`. */
  readonly attributes: FieldControlAttributes;
  readonly state: FieldState | undefined;
  /** TextField, NumberField and DateField: hand the Field the message of `details.keepDraft(message)` (`undefined` withdraws it; 2.2). Called in the same batch as the control's own state write. A no-op outside a Field. */
  readonly reportRefusal: (message: string | undefined) => void;
  /** The controls with a commit action: the user committed an invalid value, which no action hears (2.2). Shows the error; with `speak` also says it, on the control and without moving focus, when a `Field.Error` is mounted. `false`: a blur, or a value that already shows the error. A commit key passes its event (2.5). A no-op outside a Field. */
  readonly showCommitError: (speak: KeyboardEvent | boolean) => void;
};

/** Tells the Field, after the commit, that the control's value changed with no `input` / `change` event the Field could hear. Nothing at mount. */
export function useFieldValueChange(value: unknown, takeEdit?: () => boolean, options?: { name?: string; attempts?: boolean }): void;
```

What the hook does inside a Field: **registers the element from the returned ref callback**
(not a layout effect: no extra render, and the callback returns the cleanup, so `mergeRefs`
never calls it with `null`; StrictMode re-runs it and a change of `required` / `disabled`
re-registers without re-attaching listeners, which are keyed on the element; developer choice
8) with `{ element, labelable, required, disabled }`, so `Field.Label` can drop `for` for a group
(4.2) and the Field knows where to listen and what to focus. The **Field** attaches its native
listeners to the registered element (`input`, `change`, `focusout`, `invalid`, all capture) and
`input` / `change` / `submit` / `reset` on the form owner, and resolves the **validity element**
(the element itself when it is a form control, else the first `willValidate` member of a
`<fieldset>`'s `elements` that has a `name`, else the first control inside), which is where
`validity`, `validationMessage`, `:user-invalid` and `setCustomValidity` are read and written.
Two registrations in one Field warn in development (the first wins).

**The refusal message is reported, not passed as an option.** The control calls
`reportRefusal(message)` where it writes its own kept draft (the settle that keeps it, the
user's edit, a commit's dispatch, the clear), and the Field holds the message as urgent state.
Both writes are in one batch, so the commit that shows `data-unsaved` is the commit that shows
the error and lists its id in `aria-describedby` (4.2: an id only while its part is mounted),
and the keystroke that withdraws it removes both in its own commit. An option read on every
render could only reach the Field's state from an effect, one commit late. The hook withdraws
the message when the control unmounts. A refused save's restore is a transition update, so the
message also lands with the end of the control's `data-pending` (text-field.md 5).

**A group of which one member is at fault** (a range of dates, `date-picker.md` 5) registers with `surface?: () =>
HTMLElement | null` as well, next to its `validityElement`: the visible element of that member. It is mirrored into and
focused, where a group's first member is otherwise.

**A control with several entries** (the same range) registers `names?: readonly string[]` and `readValue?: () => string | null`.
Each name is a key of a server error; the messages come in the order of the names, and the context's `errorNames` tells the control
which ones are shown. The Field's own `name` is not used then, and warns. `validate` gets what `readValue` returns, and is not run for `null`.
The names are known from the first commit on, so the server's HTML shows no server error for such a control
(#377: to be designed before 1.0, for a form posted without JavaScript).

**Amendment (#67, NumberField).** The registration may carry `validityElement?: () =>
ValidatableElement | null`. When given, `validity`, `validationMessage` and the custom-validity
slot are read and written on that element instead of the resolved validity element, while
`:user-invalid`, the capture listeners and the focus target stay on the registered element;
after writing its slot the Field mirrors `validityElement.validationMessage` into the
registered element's `setCustomValidity`, so its own `:user-invalid` read in the same handler
sees the new state. Controls that register no `validityElement` are unchanged. See the
`design/components/number-field.md` 7.1 and conventions 3.6 / 3.8.

**A constraint of the control's own** (`ownMessage?: () => string` in the registration; DateField, and Combobox for a search text).
No native constraint says "this text is not a date", and the Field owns the custom-validity slot,
so a message the control wrote there would be gone at the next refresh. The Field asks for the
message at every refresh. While it is not `""`, the Field writes it into the slot, before the
strings of `validate` and the server's, and does not run `validate`: the control has no value to
judge. Everything else is as for a native constraint: it blocks a submission, shows at the commit
or the attempt, and is spoken. In the `validity` that the Field hands out (a snapshot) it is
`badInput` alone (not `valueMissing` with `required` either: the field is not empty), so `Field.Error`'s function form can tell it from `validate`; the platform's
`ValidityState` has `customError`, the only flag a script can set. `reportRefusal` is not for this: it
is no constraint, and carries `keepDraft(message)` only.

**An unfinished text** (`isUnfinished?: () => boolean` in the registration; DateField, NumberField, Combobox). While it is
`true`, `ownMessage` blocks a submission and the Field shows no error: the next commit settles the text without one
(DateField reads a two-digit year, 7.6; NumberField puts the saved number back for a text that is none; a Combobox drops a
search, `combobox.md` 11.1.1). An error there would be about a text that is not wrong: it would stay while the user types and
go at the blur. A refused submission ends it, not a script's check (2.5): then the error shows, until the next edit. When the blur of a press then takes
that error away, it goes after the release (2.4.1).

**Amendment (#165, MultiSelect).** A registered element that cannot validate itself (its
resolved validity element is `null`: a `<button>`) and whose `validityElement` lies outside it
(MultiSelect's hidden validity `<select>`, a sibling of the Trigger) gets the Field's `invalid`
listener on the `validityElement` too, since the event fires there and does not bubble.
`:user-invalid` is then read on the `validityElement` (there is no surface to read it on) and no
message is mirrored. The focus target of a `<button>` control is the button itself
(`focusTargetOf`). NumberField's surface validates itself, so nothing changes for it.

The hook returns **no `data-pending`**: a control inside a Field keeps its own `data-pending`
for its own action and nothing else (conventions 2.7 and 7.3; `Field.Control`, which is a Field
part, carries the form's). The first draft's signature comment said the part merges the form
channel's pending with its own ("either"), contradicting 7.3 and the test row; the developer
followed 7.3 (choice 4) and the review agreed.

The part merges `attributes` into its **owned** layer, so a `render` element cannot re-introduce
another `id` or `aria-invalid` (conventions 1.2), and `aria-describedby` through the token-merge
path so the consumer's own tokens survive. A control's `id` prop is therefore **owned by the
Field while inside one** (a consumer `id` on a Checkbox inside a Field is a dev warning and
ignored): `Field.Label`'s `for` must point at it.

**`useFieldValueChange` and `notifyChange`** (review H1). A Combobox pick writes the Input's text
and the hidden input's value through React, with **no** `input` or `change` event; the same
holds for a CheckboxGroup Parent checking its Items, a controlled value changed from outside, and
an optimistic value rolled back by a rejected action. The Field's listeners never fire, so
`validate` (which reads the hidden input) and a shown server error went stale: the review showed
Enter right after a pick blocked on the old "Pick a country", with the Field's own `invalid`
handler then clearing it (a silent failed submission), and a server error for a selection the
user had replaced blocking Save until they typed. The fix is a second hook every owner part
calls: `useFieldValueChange(value, takeEdit?, { name })` is a layout effect with no deps that compares
`value` with the last committed one and, when it changed, calls the Field context's
`notifyChange(edit)`; `edit` is `false` when `takeEdit?.()` is not `true`, else `"named"` or `"unnamed"`: the form's data does
not show an edit in a control without a `name`, and the Form needs to know (3.2). `OTPField` always reports `"named"`: the Form
has heard its `input` event, and a code that submits the form is reported after that submit. The Field then refreshes (with the
dismissal of a shown server error when `edit`, exactly as an `input` event would) and asks the
Form to refresh its **other** Fields through `FormContext.refreshFields(source, edit)`, so cross-field
rules follow. **Cross-field refresh for such a change works only inside a `Form.Root`**: the
DOM-event path reaches the other Fields through the form owner, but a change no event carried
has no owner to bubble to, so a Field in a plain `<form>` is refreshed only by its own control.
A control in a `Form.Root` but in no Field calls `refreshFields(null, edit)` itself.
Which controls pass what:

| Control | `value` compared | `takeEdit` |
| --- | --- | --- |
| `Combobox.Root` | the optimistic selection | `true` for a change its own `dispatchValue` caused (a ref set when the dispatched value differs from the optimistic one), so a pick dismisses a server error like typing; `false` for a controlled change from outside |
| `CheckboxGroup.Root` | the sorted optimistic set plus the derived "at least one" `required` | nothing (the Items' own `change` already dismisses); covers a Parent click and the attribute flip |
| `Checkbox`, `Switch`, `RadioGroup.Root`, `Select.Root` | the optimistic value | nothing (their native `input` / `change` already dismiss); covers a controlled change from outside and a rollback |
| `MultiSelect.Root` | the optimistic selection | `true` for a change its own pick dispatched, `false` for a controlled change, a reset or a rollback |
| `Slider.Root` (#60, proposed: slider.md 9.4) | the optimistic values joined (`optimisticValues.join("\u0000")`): one notification per gesture commit (uncontrolled), per adopted step (a controlled adopt-steps parent), and on a rollback | `true` when the latest commit's `reason` was `"activate"` (a pointer gesture, a key press, a JS-normalised vertical / RTL arrow), which are the gestures that fire no native `input` / `change`; `false` for `"platform"` and a rollback |
| `TextField` | the shown text (the draft while one is open, else the optimistic value) | nothing: a revert follows keystrokes the Field heard, a rollback and a controlled change are not the user's edit |
| `Field.Control` | nothing | a native control's value changes only through events the Field hears |

The alternative was a synthetic bubbling `change` on the Combobox's hidden input (closest to the
platform, and visible to non-Field form code). Rejected for the library's own wiring: a
synthetic event would reach the consumer's `onChange` on the form and every `useFormOwnerEvent`
subscriber as if the user had typed, and the Combobox already has a dispatch the library owns;
the hook is the same post-commit layout effect every native-input component already runs. The
hook is also what Slider needs (#60): a pointer gesture fires no native `input` / `change`.

### 7.2 Per component

| Component | Registers | `labelable` | `Field.Label` names it through | Validity element | Also inside a Field |
| --- | --- | --- | --- | --- | --- |
| `Field.Control` | the input / textarea / select | yes | `for` | itself | |
| `Checkbox`, `Switch` | the `<input>` | yes | `for` | itself | `name` / `required` / `disabled` default from the Field. `indeterminate` unaffected. `useFieldValueChange(optimistic)`. |
| `RadioGroup.Root` | the `<fieldset>` | no | `aria-labelledby` on the fieldset; `RadioGroup.Label` (legend) is for standalone use | the first enabled radio (`:user-invalid` matches every radio of a required empty group, so one suffices; `setCustomValidity` on the first blocks the group) | `name` default from the Field (else the Root's `useId`); `required` / `disabled` on the Root. `aria-invalid` on the fieldset (`radiogroup`). Focus target: the checked radio, else the first enabled. `useFieldValueChange(optimistic)`. |
| `CheckboxGroup.Root` | the `<fieldset>` | no | `aria-labelledby` | the first enabled **named** item (never the Parent) | the dynamic "at least one" `required` of its design is untouched (an attribute, not the slot); `Field.Root required` is that `required` (choice 6). `aria-invalid` on every Item, not the fieldset (5.1, L1). Focus target: the first Item, never a `CheckboxGroup.Parent` (L2). `useFieldValueChange` keyed on the sorted set + the derived `required`. |
| `Select.Root` | the `<select>` | yes | `for` | itself | `name` / `required` / `disabled` default from the Field. Nothing changes for `<selectedcontent>`. `useFieldValueChange(optimistic)`. |
| `Combobox` | `Combobox.Input` registers the input (labelable); the Root reads `FieldContext` directly for the hidden input's `name` and `disabled`, the Input's id, and the List's `aria-labelledby` when no `Combobox.Label` is mounted (choice 7; the Field's `referencedIds.label`, so only while a `Field.Label` is mounted, 4.2) | yes | `for` on the Input | the Input (`required` lands there) | `Combobox.Root name` defaults from the Field (hidden input). `validate`'s `value` is `formData.get(name)`, the hidden input: the **selection**, not the typed text. A pick is an edit: `useFieldValueChange(selection, takeEdit)` re-runs `validate` and dismisses a server error at once (H1). `Combobox.Label` stays for use outside a Field. |
| `Slider` (#60, **proposed**: the design is slider.md 9.4, pending product-owner acceptance) | `Slider.Root` calls the hook (the thumb count is known there) with `labelable: count === 1`; the returned ref registers the only Thumb's `<input type="range">` (through context) or, with several thumbs, the Root's group `div` | per shape | `for` (the Root makes `thumbId(0)` the Field's control id) / `aria-labelledby` on the Root, token-merged with `Slider.Label`'s id | the first Thumb's input in DOM order (a range has no native constraints; the slot carries `validate` and server errors; `:user-invalid` matches it after a submit attempt) | `name` / `disabled` default from the Field (a Thumb's own `name` still wins; `errors` and `validate` key on the Field's name). `required` is not applicable (a range always has a value; `Field.Root required` warns). `aria-invalid` on every Thumb input (never on the group `div`, 5.1); `aria-describedby`: the input (one thumb) or the Root (several). `useFieldValueChange` keyed on the optimistic values, `edit = true` for `"activate"` commits (pointer and normalised keys fire no native event). `Slider.Label` stays for use outside a Field. |
| `DateField`, `DatePicker` with `selectionMode="range"` | the Root, `role="group"` | no | `aria-labelledby` and the description's id on the group; the error's id and `aria-invalid` on the input at fault | the hidden date input at fault, the start first | `names`, `readValue` and `surface` (7.1); `validate`'s `value` is `"start/end"` or `""` (`date-picker.md` 5). `useFieldValueChange` of the range and its draft; a pick is an edit. |
| `MultiSelect` | `MultiSelect.Trigger` registers the button (labelable) with the validity element as `validityElement` while it is rendered (`required`, or the Field's `usesCustomValidity`: `validate` or a server error); the Root reads `FieldContext` for `name`, `disabled`, `required`, the Trigger's id and the List's `aria-labelledby` (`referencedIds.label`: only while a `Field.Label` is mounted, 4.2) | yes | `for` on the Trigger; the Label's click focuses it (4.2) | the hidden one-option `<select>`, while rendered; else none (nothing to hold) | `validate`'s `value` is the first value (`formData.get(name)`); a rule over the selection reads `formData.getAll(name)`. The browser's bubble is never shown (multi-select.md B.10), so `Field.Error` is where the `required` message appears. `useFieldValueChange(selection, takeEdit)`. |
| `OTPField` (#171) | `OTPField.Input` registers the one `<input>` (labelable), as `Field.Control` does; the Root reads `FieldContext` for `name`, `disabled`, `required` and `data-invalid` | yes | `for` on the Input | the Input itself (`required`, the derived `pattern`) | No hidden input and no validity mirror: the text shown is the value posted (`design/components/otp-field.md` 7). `useFieldValueChange(value, takeEdit)`: `takeEdit` is `true` for the library's write-back and a WebOTP fill, `false` for a controlled change, a reset and text adopted at hydration. |
| `TextField` (#181) | its one `<input>` or `<textarea>` (labelable), as `Field.Control` does | yes | `for` | itself | `name` / `required` / `disabled` default from the Field. The text shown is the value posted, the draft included, and `validate` sees it per keystroke (`design/components/text-field.md` 7). Its `data-pending` is its own `valueCommitAction`'s. `useFieldValueChange(text)` with no `takeEdit`: an Escape revert, a rollback and a controlled change move the text with no event. |
| `FileUpload` (#381) | `FileUpload.Trigger` registers its file `<input>` (labelable); the Root reads `FieldContext` for `name`, `disabled`, `required`, `readOnly` | yes | `for` on the input; a click on the Label opens the picker, as the platform does | the input itself: it always holds the files of the list, so `required` is native | With `uploadAction` the `name` is on the Root's hidden inputs, one per uploaded file. `ownMessage` (7.1): a failed upload blocks; outside a `Form.Root` a running upload blocks too, and inside one the submission waits (3.6.2). `reportRefusal`: the refused files. `validate`'s `value` is `""` for files and the first string with `uploadAction`; a rule about the files reads `formData.getAll(name)`. `useFieldValueChange` of the list; an add or a removal is an edit. |
| `Toggle`, `Menu`, `Tabs`, … | nothing | | | | not form controls; a Field around them is a dev warning (no registration). |

Landing Field therefore touches each of these parts with one hook call and the owned-layer merge
(section 14), and the Switch / Checkbox / RadioGroup / Select / Combobox / Slider test files gain
one "inside a Field" row each (section 13).

### 7.3 The two channels stay separate

A `Checkbox checkedChangeAction={saveSetting}` inside a Field inside a `Form.Root`: the
Checkbox's `data-pending` is its own action; the Field's and the Form's `data-pending` are the
form's submission; the two never mix (conventions 2.7), and while both are pending React
commits their ends together (conventions 2.3 item 5), as everywhere. "Submit on change" is
`checkedChangeAction={() => formRef.current?.requestSubmit()}`, which runs through the Form's
intercept like a click (`requestSubmit()` fires `submit`; `submit()` never does and must not be
used, research §1).

### 7.4 Fields in a native `<fieldset>`

**There is no `Fieldset` part** (#169). A set of Fields with a common caption is the native
element, which already does the three jobs a part would have:

```tsx
<fieldset disabled={!canEdit} aria-describedby="address-hint">
  <legend>Shipping address</legend>
  <p id="address-hint">Used for this order only.</p>
  <Field.Root name="street"><Field.Label>Street</Field.Label><Field.Control required /><Field.Error /></Field.Root>
  <Field.Root name="city"><Field.Label>City</Field.Label><Field.Control required /><Field.Error /></Field.Root>
</fieldset>
```

- **Naming and description.** `<legend>` names the `group`; `aria-describedby` describes it.
  Screen readers read both when focus enters the group, before the control's own label.
- **No `readOnly`.** A fieldset has no read-only attribute, and the library adds none: lock
  each Field with `Field.Root readOnly` (4.1).
- **`disabled`.** `<fieldset disabled>` disables every native control inside it, which is
  every FUNSTACK form control's own element (`Field.Control`, Checkbox, Switch, the radios, the
  `<select>`, a Thumb's range input, NumberField's two inputs, the Combobox Input, MultiSelect's
  Trigger, any `Button`). The platform then excludes them from the `FormData`, bars them from
  constraint validation (a `validate` result on one does not block the submission) and skips
  them in the Tab order.
- **Errors stay per Field.** There is no group-level validity: a rule over several controls is
  one Field's `validate`, which receives the whole `FormData` (4.1), and a server error is keyed
  by one field's `name` (3.3). A message that belongs to no control is the consumer's element,
  referenced from the fieldset's `aria-describedby`.

What the library's state does **not** see: `disabled` inherited from a fieldset is a platform
fact, so `data-disabled` and `state.disabled` stay the props' (conventions 3.6, as RadioGroup
and CheckboxGroup already document for their Items). Style inheritance with the platform's
selector, which covers both sources:

```css
.field:has(.control:disabled) { opacity: .5; }   /* Field.Root disabled, or an ancestor fieldset */
```

Rules that follow:

- **A group control is its own fieldset.** `RadioGroup.Root` and `CheckboxGroup.Root` render
  the `<fieldset>` and their `Label` the `<legend>`; do not wrap one in another fieldset to
  caption it. Nesting is for a real outer group (an address fieldset that contains a RadioGroup).
- **`Field.Root` is not a fieldset** and does not become one (section 1).
- **Do not disable a fieldset while a submission is pending.** `<fieldset disabled={pending}>`
  drops focus from the control the user is on (conventions 3.6); mark pending with
  `form[data-pending]` (6.2).
- **A part's pointer surface honours inherited `disabled`** (#180, conventions 3.6). Where a
  part handles a pointer itself (`Slider.Track`, a Thumb's styled `span`, NumberField's
  Increment / Decrement), the handler also bails when the part's native control matches
  `:disabled`, read at the press. Reproduced in Chromium and Firefox before the fix: a drag
  inside `<fieldset disabled>` moved the Slider and dispatched, and a press on a
  fieldset-disabled Increment stepped, because both engines still dispatch `pointerdown` to a
  natively disabled `<button>` (only `click` is withheld).

---

### 7.5 `details.valid`

Conventions 2.2: every change action of a form control carries `details.valid`, "the control
would be valid holding this value". It has two halves, and each control supplies the first:

```
valid = native(next) && custom(next)
```

- **`native(next)`**: the control's native constraints for the requested value. A control whose
  DOM already holds that value when it dispatches reads it from the validity element: every
  `ValidityState` flag except `customError` is false. (Not `validity.valid`: the custom slot
  may still hold the previous value's `validate` message or a server error, and a click-driven
  `onChange` runs before the `input` / `change` the Field listens to.) A control whose value
  reaches the DOM only in the commit after the dispatch computes it from its own props.
- **`custom(next)`**: inside a Field with a `validate`, `validate(value, formData)` returns no
  message, where `formData` is that of 2.1 **as it would be
  with the requested value**, and `value` is `formData.get(name)` as in 2.1. A control whose DOM
  already holds the value needs nothing; the others patch their own entries into the
  `FormData`. `true` outside a Field, without `validate`, and while read-only (`validate` is not
  run then, 4.1).

One internal hook does the second half and the conjunction, next to `useFieldControl`:

```ts
interface NextValidity {
  /**
   * For event handlers: `native && custom`. `patch` writes the control's own entries for the
   * requested value into the FormData `validate` will see; `null` when the form's DOM already
   * holds them. Reads the latest `validate`; writes no state and no custom-validity slot (the
   * Field's own refresh does that after the dispatch, 2.4).
   */
  (native: boolean, patch: ((formData: FormData) => void) | null): boolean;
  /** The same check for one later call, with the `validate` and the form data of now. */
  now(): (native: boolean, patch: ((formData: FormData) => void) | null) => boolean;
  /** The "read" controls of the table below: `nativeValid(element)` (`true` without one), no patch. */
  native(element: ValidatableElement | null): boolean;
}
export function useNextValidity(): NextValidity;
```

A change of a set that waited for its turn is checked again there if its `next` was rebuilt
(conventions 2.2, 2.5 rule 6): the owner passes `validity` to `useControllableAction`,
which calls `now()` at the act: it takes the `validate` and the form data of that moment, so a Field that
is gone or shows another record at the turn does not matter.

`validate` is therefore called once more per dispatch. It is already required to be a sync,
pure function of its arguments (2.1).

| Control | `native(next)` | `patch` | Notes |
| --- | --- | --- | --- |
| `Checkbox`, `Switch` | read from the `<input>` | `null` | The dispatch is in the click; the browser has already toggled `checked`, also for a controlled input (React restores it after the handler). |
| `RadioGroup` | read from the validity element (the first enabled radio) | `null` | A checked radio clears `valueMissing` on every radio of the group. |
| `Select` | read from the `<select>` | `null` | The dispatch is in `change`. |
| `TextField` | read from the `<input>` / `<textarea>`, which holds the draft being committed | `null` | Used for the commit's own check: an invalid value is not dispatched (conventions 3.3.1) and the commit details carry no `valid`. `tooShort` / `tooLong` are flagged by the platform only for text the user edited: the check follows the platform. |
| `OTPField` (the check before `completeAction`) | `true`: a complete code satisfies `required` and the derived `pattern` by construction | set `name` to the code | The patch is needed because the Field's `input` listener saw the browser's text before the filter's write-back (otp-field.md 3.1). Only `validate` can make it `false`. |
| `NumberField` (the steps, and the commit's own check) | write the hidden `input[type=number]` first (`syncHidden(next)`, which a step already calls in the same task; the typed-text commit does the same before it dispatches), then read the hidden input | `null` (the hidden input is the form control and now holds the value) | `rangeUnderflow`, `rangeOverflow`, `stepMismatch` and `valueMissing` apply to a script-set value. The Input's layout effect re-syncs the hidden input to the shown value after every commit, so a rollback restores it. A `"dismiss"` notice is computed for the value it reports. |
| `Slider` (the steps, and the commit's own check) | `true` (a range is never invalid, slider.md 9) | set each thumb's name to its next value | Only `validate` can make it `false` (the "narrow the range" rule of slider.md 9.4). |
| `CheckboxGroup` | `!(required && next.length === 0)` | set the group's `name` to the next values | Computed, never read: a Parent click changes the Items only in the next commit. `required` is the Root's or the Field's (the derived "at least one"). |
| `MultiSelect` | `!(required && next.length === 0)` | set `name` to the next values | The hidden inputs and the hidden validity `<select>` change in the next commit. |
| `Combobox` | `!(required && next === null)` | set `name` to `next ?? ""` | `required` is on the Input and means "empty text"; a committed value always has text and a cleared one has none, so the selection decides. Other constraints a consumer passes to `Combobox.Input` (`pattern`, `minLength`) describe the typed text, not the value, and are not part of `valid`. |
| `Combobox` with `multiple` | `!(required && next.length === 0)` | set `name` to the next values | The computed `required` of combobox.md 15.8. |

A patch "sets a name" with `formData.delete(name)` and one `append` per value; a control with no
`name`, or a disabled one, patches nothing (it is not in the form's data).

**Feasibility.** No control depends on the order of the Field's listener and React's: the read
controls ignore the custom slot, and the computed controls do not touch the DOM. The three that
were in question:

- **NumberField**: feasible because the hidden input is uncontrolled and written only by the
  library; the step path already writes it before dispatching. The one change of order is in
  the typed-text commit.
- **MultiSelect** and **Combobox**: feasible without the DOM, since their only native constraint
  is `required` on a value the Root already has. The cost is that the predicate is written
  twice (the attribute the part renders, and this function), so each has a test row that
  compares `details.valid` with the validity element's `validity.valid` after the commit
  (conventions 10).

The same comparison row exists for every control: after the dispatch has committed, with no
server error shown, `details.valid` equals `validityElement.validity.valid`.

**What an invalid value does to the control's state** (conventions 3.3.1):

| Control | An invalid value | The control shows | A later rejected request returns to |
| --- | --- | --- | --- |
| `TextField` | not dispatched; the text stays a draft | the draft, untouched, with its error | the saved text |
| `NumberField` | not dispatched; the text or the stepped number stays a draft, and the hidden input keeps the draft's number | the draft, with its error | the saved number |
| `DateField` | not dispatched; the text stays a draft, and the hidden input keeps the day that was read (empty for a text that is not a date) | the draft, with its error | the saved day |
| `Slider` | not dispatched; the thumbs keep it | the value, with its error | the saved value |
| `Checkbox`, `Switch`, `RadioGroup`, `Select`, `Combobox` | dispatched; written when it resolves | what the user chose, with its error | that state |
| `CheckboxGroup`, `MultiSelect`, `Combobox` with `multiple` | dispatched; the change is kept when it resolves | the set the user made, with its error | the set without the rejected change |
| `OTPField` | `completeAction` is not called | the code, with its error | not applicable |

A draft kept by `details.keepDraft()` (conventions 2.4.2) is the same thing to the Field: the
control's DOM value (NumberField: the hidden input holds its number). Its message, if the
action gave one, is the refusal message of 2.2, which is outside `details.valid`: the retry's
`valid` is computed from the constraints alone.

Inside a Field nothing else changes: the kept draft is the control's DOM value, so `validate`,
`:user-invalid`, `Field.Error`, the first-invalid focus and a submission all see it. The
comparison row above reads, for a kept draft, "after the dispatch has settled".

### 7.6 A control with a draft: what the form posts

**The form posts what the field shows, or is refused.** This holds for every control whose text
is not yet its value while the user types (a draft, conventions 3.3.1), with or without a Field.

- **A control that posts its own input** (TextField) posts the draft: nothing to do.
- **A control that posts through a hidden input** (DateField, NumberField; Combobox, `combobox.md` 11.1.1) keeps that input
  in step with the draft at every `input` event: a text it can read writes its value there, so
  the native constraints speak for what is on screen; a text it cannot read empties it and sets
  the control's own message (7.1), so the form is refused. Nothing is requested by this: the
  action runs at the commit, as before, and when the error shows is still the Field's rule (2.2).
- **A submission is a commit**: at the form's `submit` event an open draft is committed as at
  Enter. **While the focus is in the field it leaves the text as typed**, so an autosave or Ctrl+S
  never changes the text under the caret; the blur re-formats it, and requests nothing more. The
  user's own Enter re-formats it as always. There is no event before a form's validation, which is why the hidden input must be
  right already when `requestSubmit()` is called.
- **Text that arrives without the focus** (autofill, a script's `input` event) is committed at
  once: no blur will follow.
- **A reading that guesses is the commit's alone.** What the user's own blur or Enter may
  complete (DateField: a two-digit year), an uncommitted draft does not: for the form it is a
  text that cannot be read. A text that is a value already is posted as it stands, also when the user is on the way to
  another one (`2026/9/1` before `2026/9/15`); only what would need a guess is held back.
- **One exception to "what the field shows"**: the form posts the value that the field will write at the blur. In a
  NumberField, a number with more fraction digits than its format allows is posted rounded (`1.239` posts 1.24), which
  the user sees at the blur.
- **A draft that ends on the saved value** (Escape; in a NumberField also Enter, the blur or a step) tells the
  Field, although the value has not changed: the error of the refused text goes with the text.
- **After `details.reject()`** the field shows the saved value, also when the submission made the commit
  and the focus is in the field, controlled or not. A text edited since stays.
- **Text typed before hydration** is read by the format the user saw: the control renders the
  locale it formatted with, and reads text found at mount with the locale in the DOM. Without one the text is not read: an unsaved draft in a DateField, the saved number
  again in a NumberField.

## 8. Server rendering, progressive enhancement, before hydration

Every part is a client module and every part may be rendered from a Server Component with
serialisable props. The common progressive-enhancement form needs no client component of the
consumer's at all:

```tsx
// app/subscribe.tsx: a Server Component.
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import { subscribe } from "./actions"; // "use server"; (formData) => Promise<void>; throws or redirects on failure

export function Subscribe() {
  return (
    <Form.Root action={subscribe}>
      <Field.Root name="email" required>
        <Field.Label>Email</Field.Label>
        <Field.Control type="email" autoComplete="email" />
        <Field.Error />
      </Field.Root>
      <Form.Submit>Subscribe</Form.Submit>
    </Form.Root>
  );
}
```

| | Before hydration | After hydration |
| --- | --- | --- |
| Constraint validation | native: `required` and `type="email"` block the submit; the **bubble** shows; the browser focuses the control | the Field cancels the bubble and renders `Field.Error`; the collector focuses |
| Submission | the browser posts to the Server Function's endpoint (React's progressive enhancement: the `action` URL and hidden fields are in the server HTML); full page response | the Form runs the action in a transition; `data-pending` |
| `aria-describedby`, `aria-invalid="false"`, ids | in the server HTML; the label, description and error ids are referenced whether or not those parts are rendered (4.2) | unchanged where the part is mounted; a reference to a part that is not there is removed |
| Server errors | with `useActionState(…, initial, permalink)` the post-back page renders the result state on the server: `Field.Error` with the messages, `aria-describedby` listing the error id, `aria-invalid="true"`, `data-invalid` | shown, dismissible, re-armed (3.4) |
| `Field.Label` for a group control | `for` is in the server HTML pointing at the group's id (the default is "labelable"); a validator flags it until hydration removes it; browsers ignore a `for` that does not target a labelable element | removed; `aria-labelledby` on the group |
| `data-pending` | never (no status without React) | the Form's pending (3.2) |
| `validate` | not run (no JS); the server validates | runs |

What the server HTML never contains: `:user-invalid`-derived state (nothing is user-invalid on
load), the custom-validity slot (a DOM property), and a focus move for initial errors (3.5).
Firefox's form-state restoration of typed text across a reload lands in the DOM before
hydration; the Field reads validity at mount, so a restored value that violates a constraint is
not shown as an error until the user interacts (the user-validity flag is not restored), which
matches a plain form.

---

## 9. ViewTransition

No Field or Form part takes `transition`. The Field's state is an urgent mirror (2.4): its commits
never start a view transition, so a boundary would animate nothing and would still pay the page
cross-fade whenever a Field mounted inside another component's transition commit (conventions
5.1, the Toast category). `Form.Root`'s own commits (pending, the settle) change nothing the form
element itself displays; what the result changes is the consumer's content, which is theirs to
wrap. `Field.Error` enters with `@starting-style` (6.2) and leaves instantly in v1 (an
exit-animated error through `useExitAnimation` is a possible v2 if a demo wants it).

---

## 10. Async walkthroughs

1. **Native failure.** The user clicks `Form.Submit` with the email empty. The browser validates:
   `invalid` fires on the email control; the Field (with a `Field.Error` mounted) reads
   `:user-invalid` = true, cancels the event, sets `invalid` (urgent), registers the control with
   the collector. No `submit`. Microtask: the collector focuses the control. The error text is in
   the DOM, the description lists it, the screen reader reads both. `pending` never turned on.
2. **Server error round trip.** The user types `a@b.c` and submits. `submit` → the Form
   intercepts, `pending` on (the form, the Submit, the Field); the Field's `false → true` edge
   clears `suppressNext`. The action (a `useActionState` dispatch) returns `{ errors: { email:
   "Already registered" } }`. The settle commit renders the new `errors` prop and `NotPending`
   together; the Field sees its `true → false` edge in that render (`dismissed` cleared,
   `suppressNext` = `false` promoted to `suppressed`), computes `serverShown`, renders the error,
   writes the slot. The Form's effect, after the commit: the email Field shows a server error →
   focuses the email control (it was on the Submit button). No reset.
3. **Dismiss and resubmit.** The user types one more character: `input` → the Field sets
   `dismissed`, recomputes the slot without the server message (`validate` absent, native
   constraints pass), `userInvalid` = false (`:user-invalid` tracks live, the value is valid),
   `invalid` false, the error unmounts, `aria-invalid="false"`. Submit again → the server accepts
   → the settle with empty errors → the Field re-arms (nothing to show) → the Form's effect:
   no Field shows an error, `errors` has no entry → `autoReset`: `form.reset()`; the controls
   dispatch their platform changes; the Field re-reads in the reset microtask: all clear.
4. **Same error twice.** As 2, then the user edits and submits the same bad value again: the
   settle render clears `dismissed`, so `serverShown` is true again even though the strings are
   identical, and the slot blocks the next click until an edit.
5. **Edited during the flight.** As 2, but while the action is pending the user changes the email
   to `x@y.z`: the `input` refresh compares `x@y.z` with the submitted `a@b.c` → `suppressNext`
   = `true`. The settle render promotes it: `suppressed` → not shown, no slot write; the Form's
   effect finds no Field showing an error, but `errors` has a non-empty entry, so **no reset**
   either (the user's new value stays); the user submits the new value unobstructed. Had the
   server also flagged `name`, unchanged, that one is shown and focused.
5b. **The next flight after 5** (review M1). The user submits `x@y.z`. The `submit` event and the
   `false → true` edge reset `suppressNext`; `suppressed` stays `true`, so although `errors`
   still holds `{ email: "a@b.c is taken" }` and `dismissed` is clear, the stale error is **not**
   shown during the flight, the slot is empty and a queued second click is not blocked. At the
   settle the new result replaces `errors`, `suppressNext` (`false`, the value was not changed
   this time) becomes `suppressed`, and whatever the server said about `x@y.z` is shown.
6. **Double click.** Two submits before the first settles, `action` a `useActionState` dispatch:
   the second is queued by React and runs after the first with the FormData it captured; the
   watcher stays pending through both; one settle; the last result's errors show. With a plain
   async function both run concurrently and the consumer's function decides what that means.
7. **Reset button while pending.** Values go to their defaults; every FUNSTACK control and every
   Field re-reads (`:user-invalid` false) and records `suppressNext` for every value the reset
   changed. The result's errors for those fields are hidden at the settle, and stay hidden through
   the next flight (5b).
8. **The action throws.** The error is reported (conventions 2.4) and `pending` ends. No reset,
   no focus move, no announcement; the form keeps its values, the server errors shown before
   stay as they were, and the submit button keeps focus for another try.
9. **Content suspends after the settle.** The action's result makes a `<Suspense>`-wrapped list
   below the form re-render with new data: the settle commit waits for it, `data-pending` stays,
   then errors, content and the focus move land together.
10. **Progressive-enhancement post-back.** No JS: the browser posts, the server runs the action,
    the page re-renders with `useActionState`'s result as its initial state. `Field.Error` is in
    the HTML with its id in `aria-describedby`; nothing is focused (3.5); the user edits →
    hydration has happened by then, so the error dismisses as in 3.
11. **A Field in a `Dialog.Form`.** A plain `<Dialog.Form action={dispatch}>` is React's path: the
    automatic reset runs after a result with errors (the Dialog design documents it). The Fields
    still validate, suppress the bubble, focus the first invalid control, and show
    `data-pending`; server errors need a `Form.Root`, which composes as
    `<Dialog.Form render={<Form.Root errors={state.errors} />} action={dispatch}>`.
    Through `render`, `Form.Root` **receives the `action` as a prop and intercepts** the submit,
    so it is `Form.Root`'s policy that applies, not React's: the action runs once (the Form's
    call), the errors are routed to the Fields and the first is focused, the typed value is
    kept, and the form is reset only on a settle with no errors (`autoReset`, passable on the
    `Form.Root` element). The two refs merge (Dialog's submit-capture ref and Form.Root's), both
    watchers see the host transition's edge, and there is no double run (verified by the review
    and pinned by a jsdom row). `Dialog.Form`'s `closeOnSettle` is **error-aware** in this
    composition (#59, Dialog 8.1 and "Dialog.Form and Form.Root (#59)"): a child among the
    form's children reads the `FormContext`, and the settle close is requested only when
    `hasAnyError(errors)` is false at the settle commit, the `autoReset` predicate, so a result
    with errors keeps the dialog open (the Form focuses the first errored field) and a clean
    settle resets and then closes the dialog through the Root. No `errors` / `autoReset` on
    `Dialog.Form`: the composition is the one shape. A plain `Dialog.Form` without a `Form.Root`
    still closes on every settle that does not throw. The docs' Field page has this
    composition; the Dialog page points to it.
12. **A Combobox pick, then Enter** (review H1). A country Field with `validate={(v) => v === ""
    ? "Pick a country" : null}`: the user types "Jap", ArrowDown, Enter. The Combobox dispatches
    the selection; React writes the hidden input; no event. Its `useFieldValueChange` fires in
    the commit's layout effect with `edit = true`: the Field refreshes, `validate("jp", …)`
    returns `null`, the slot is cleared, a shown server error for the old selection is dismissed,
    and the Form refreshes the other Fields. Enter again submits at once. Without the hook, the
    slot still said "Pick a country", the `invalid` event blocked the submit, and the Field's own
    refresh in that handler then cleared it: nothing sent and nothing shown.
13. **Enter in the invalid field** (review M2). The email field is empty and focused; the user
    presses Enter. Implicit submission → `invalid` on the email control → cancelled, rendered,
    collected. The microtask finds the first target already active: no focus move, so
    `email.ariaNotify("Please fill out this field.")` once. The same when the user presses Enter
    in a valid field and the server rejects that field: the Form's settle effect announces instead
    of focusing.

---

## 11. Call-site examples

### 11.0 Sign-up, errors returned by the action

```tsx
"use client";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import { signUp } from "./actions";   // "use server": (formData) => Promise<{ errors?: Record<string, string> }>

export function SignUp() {
  return (
    <Form.Root action={signUp} className="stack">
      <Field.Root name="email" required>
        <Field.Label>Email</Field.Label>
        <Field.Control type="email" autoComplete="email" />
        <Field.Error />
      </Field.Root>
      <Form.Submit>Create account</Form.Submit>
    </Form.Root>
  );
}
```

No state in the component: the Server Function resolves to `{ errors }` or to nothing, and the
Form shows the errors, focuses the first, or resets (3.2). It is over with its own request, also
while another save is pending. What it does not do is show the errors of a submission made
before hydration: that is 11.1.

### 11.1 Sign-up with `useActionState`, server field errors, reset on success

The form of React's docs, and the one whose errors are in the post-back page without JavaScript.
Its result is React's state, so while another component's save is pending the form waits for
that save before it shows the errors or resets (3.2).

```tsx
"use client";
import { useActionState } from "react";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import { signUp } from "./actions";   // "use server": (prev, formData) => Promise<{ errors?: Record<string, string> }>

export function SignUp() {
  const [state, formAction] = useActionState(signUp, {});
  return (
    <Form.Root action={formAction} errors={state.errors} className="stack">
      <Field.Root name="email" required>
        <Field.Label>Email</Field.Label>
        <Field.Control type="email" autoComplete="email" />
        <Field.Description>We never share it.</Field.Description>
        <Field.Error />
      </Field.Root>
      <Field.Root name="password" required>
        <Field.Label>Password</Field.Label>
        <Field.Control type="password" minLength={8} autoComplete="new-password" />
        <Field.Error>
          {({ validity, messages }) => (validity.tooShort ? "Use at least 8 characters." : messages.join(" "))}
        </Field.Error>
      </Field.Root>
      <Field.Root
        name="confirm"
        required
        validate={(value, formData) => (value === formData.get("password") ? null : "Passwords do not match.")}
      >
        <Field.Label>Confirm password</Field.Label>
        <Field.Control type="password" autoComplete="new-password" />
        <Field.Error />
      </Field.Root>
      <Form.Submit className="btn">{({ pending }) => (pending ? "Creating…" : "Create account")}</Form.Submit>
    </Form.Root>
  );
}
```

The "passwords do not match" rule re-runs when either field changes (the Field listens on the
form owner) and is shown when the confirm field matches `:user-invalid`: after the user leaves it
or tries to submit. A server-side "already registered" lands on the email field, is focused, and
goes away on the next keystroke. A successful sign-up resets the form (then the action usually
redirects).

### 11.2 A textarea that grows, from a Server Component

```tsx
// Server Component; `postComment` is a Server Function that redirects on success.
<Form.Root action={postComment}>
  <Field.Root name="body" required>
    <Field.Label>Comment</Field.Label>
    <Field.Control render={<textarea rows={2} maxLength={2000} />} className="comment" />
    <Field.Error />
  </Field.Root>
  <Form.Submit>Post</Form.Submit>
</Form.Root>
```

```css
.comment { field-sizing: content; min-height: 2lh; max-height: 10lh; }
```

### 11.3 FUNSTACK controls as the field's control

```tsx
<Field.Root name="plan" required>
  <Field.Label>Plan</Field.Label>                      {/* no `for`; the group is aria-labelledby it */}
  <RadioGroup.Root defaultValue={null}>
    <label><RadioGroup.Item value="free" /> Free</label>
    <label><RadioGroup.Item value="pro" /> Pro</label>
  </RadioGroup.Root>
  <Field.Description>You can change this later.</Field.Description>
  <Field.Error />                                      {/* "Please select one of these options." after a submit attempt */}
</Field.Root>

<Field.Root name="country">
  <Field.Label>Country</Field.Label>
  <Combobox.Root>
    <Combobox.Input required />                        {/* id, aria-describedby, aria-invalid from the Field */}
    <Combobox.Popup><Combobox.List>…</Combobox.List></Combobox.Popup>
  </Combobox.Root>
  <Field.Error />
</Field.Root>

<Field.Root name="terms">
  <Field.Label>I accept the terms</Field.Label>
  <Checkbox required />
  <Field.Error />
</Field.Root>
```

### 11.4 Autosave control inside a submit form (two channels)

```tsx
<Form.Root action={saveProfile} errors={state.errors}>
  <Field.Root name="name" required>
    <Field.Label>Name</Field.Label>
    <Field.Control defaultValue={profile.name} />
    <Field.Error />
  </Field.Root>
  <Field.Root name="notifications">
    <Field.Label>Email notifications</Field.Label>
    <Switch defaultChecked={profile.notifications} checkedChangeAction={setNotifications} />  {/* saves on its own; its own data-pending */}
  </Field.Root>
  <Form.Submit>Save</Form.Submit>
</Form.Root>
```

### 11.5 Keeping values after success

```tsx
<Form.Root action={formAction} errors={state.errors} autoReset={false}>…</Form.Root>
```

### 11.6 An error summary (consumer pattern)

```tsx
const summaryRef = useRef<HTMLDivElement>(null);
const errorList = Object.entries(state.errors ?? {}).filter(([, v]) => v);
useEffect(() => { if (errorList.length) summaryRef.current?.focus(); }, [state]);   // the consumer's focus policy; the Form's own focus goes to the first field

<Form.Root action={formAction} errors={state.errors}>
  {errorList.length > 0 && (
    <div ref={summaryRef} tabIndex={-1} role="group" aria-labelledby="sum">
      <h2 id="sum">Please fix {errorList.length} problems</h2>
      <ul>{errorList.map(([name, v]) => <li key={name}><a href={`#${idFor(name)}`}>{v}</a></li>)}</ul>
    </div>
  )}
  …
</Form.Root>
```

(Two focus moves compete here; the consumer who wants the summary focused passes an `errors`
object whose names have no Field, or focuses in a later effect. The docs show the field-first
default and mention the summary as the alternative.)

### 11.7 Tailwind and `render`

```tsx
<Field.Root name="handle" className="group grid gap-1" validate={noSpaces}>
  <Field.Label className="text-sm group-data-invalid:text-red-600">Handle</Field.Label>
  <Field.Control className="rounded border px-2 py-1 data-invalid:border-red-500 field-sizing-content" />
  <Field.Error className="text-sm text-red-600" />
</Field.Root>
<Form.Submit render={<MyButton variant="primary" />} className="data-pending:opacity-60">Save</Form.Submit>
```

### 11.8 A search box (no Field)

```tsx
// No label element, no description, no validation: nothing for a Field to wire. The native
// element is the control; the query leaves the urgent lane through useDeferredValue.
const [query, setQuery] = useState("");
const deferredQuery = useDeferredValue(query);

<input type="search" aria-label="Search issues" value={query} onChange={(e) => setQuery(e.target.value)} />
<Suspense fallback={<Spinner />}>
  <Results query={deferredQuery} />            {/* stale results stay while the new ones load */}
</Suspense>
```

---

### 11.9 A form-level error, and a dialog that forgets it

```tsx
"use client";
async function createTask(_: State, formData: FormData): Promise<State> {
  try {
    const result = await api.createTask(formData);
    return result.ok ? {} : { errors: result.fieldErrors };  // "title": "Already exists"
  } catch {
    return { error: "Could not reach the server. Try again." };  // nothing to fix in a field
  }
}

function NewTaskForm() {
  const [state, formAction] = useActionState(createTask, {});
  return (
    <Dialog.Form action={formAction} render={<Form.Root errors={state.errors} error={state.error} />}>
      <Form.Error className="form-error" />
      <Field.Root name="title" required>
        <Field.Label>Title</Field.Label>
        <Field.Control />
        <Field.Error />
      </Field.Root>
      <Form.Submit>Create</Form.Submit>
    </Dialog.Form>
  );
}

<Dialog.Root defaultOpen={false}>   {/* library mode: see below */}
  <Dialog.Trigger>New task</Dialog.Trigger>
  <Dialog.Popup><NewTaskForm /></Dialog.Popup>
</Dialog.Root>
```

Both kinds of error keep the dialog open and the values in place. The field error blocks the
same title until it is edited; the form-level one does not, so "Create" retries.

**`useActionState` lives inside the Popup, and the dialog is in library mode.** In library mode
(`open`, `defaultOpen` or `openChangeAction` on the Root; here `defaultOpen={false}`) the Popup's
content is unmounted while the dialog is closed (without `keepMounted`), so the action state,
and with it the errors, starts fresh at the next open. In JS-free mode (none of those props) the
content stays mounted in the closed `<dialog>`, as it does with `keepMounted`, and the errors
survive the close wherever the hook is: such a dialog clears them itself (a `key` on the form
component that changes at each open, or a reset of its own state). With the hook in the component that renders `Dialog.Root`, the state outlives
the close, and the next open starts without its errors too (3.6.1). The docs write the recipe
with the hook inside.

## 12. Not in v1

- A `Fieldset` / `Legend` part (7.4) and `Input` / `Textarea` parts (4.3): the native elements.
- A commit action on `Field.Control` (save on blur or Enter): that is `TextField`, a component
  of its own (`design/components/text-field.md`).
- Async or debounced `validate` (Base UI's `validationDebounceTime`): a v2 question once a demo
  needs a uniqueness check before submit; the sync slot and the server channel cover it today.
- `Field.Root invalid` / `error` overrides (Base UI's `invalid`, React Aria's `isInvalid` +
  `errorMessage`): `validate` and `Form.Root errors` are the two channels; a third would need a
  display rule of its own.
- `aria-errormessage` (5.1).
- **Announcing a refusal message** (`ariaNotify()` when a TextField's save is refused, as 5.3
  item 4 does for a submission): the application says it at the failure, with a toast or an
  alert (text-field.md 8).
- A refusal message for the other controls: only TextField and NumberField have
  `details.keepDraft()` (conventions 2.4.2 item 1).
- A `Form.Root data-invalid` ("any field shows an error"): `form:has([data-invalid])` is CSS.
- A `Form.Reset` part, a `Field.RequiredIndicator` part (Ark): `data-required` and CSS.
- Exit animation for `Field.Error`.
- An error summary part.
- Dropping repeat submissions while pending (3.6).
- Localisation of the browser's messages: the function form of `Field.Error children` is the
  override, per `ValidityState` key; the library adds no English string (conventions 11: the
  default text is the browser's own, which is already localised).

---

## 13. Test plan

Moved to `design/CHANGELOG.md` (part "field-form.md"). Not part of the contract: the code and the tests are the reference.

## 14. Implementation notes

Moved to `design/CHANGELOG.md` (part "field-form.md"). Not part of the contract: the code and the tests are the reference.
