"use client";
import { createContext, use } from "react";
import { dataAttr } from "../data-attr.js";
import type { FieldValidity, FormErrors, ValidatableElement } from "./validity.js";

/** The state every Field part receives (design/components/field-form.md 4.1). */
export interface FieldState {
  /** An error is shown: the control matches `:user-invalid`, a server error for this field is shown, or the control holds a refusal message (`details.keepDraft(message)`, field-form.md 2.2). */
  readonly invalid: boolean;
  /** The messages shown: `[validationMessage]` for a native constraint, the strings `validate` returned for a custom one, the server's strings for a server error, with a refusal message first when the control holds one; `[]` while nothing is shown. */
  readonly messages: readonly string[];
  /** A snapshot of the control's `ValidityState` (all valid on the server and before the first read). */
  readonly validity: FieldValidity;
  /** `Field.Root disabled` or the control's own `disabled`. */
  readonly disabled: boolean;
  /** `Field.Root required` or the control's own `required`. */
  readonly required: boolean;
  /**
   * `Field.Root readOnly` or the control's own `readOnly` (conventions 3.6.1): the value is
   * focusable and submitted, the user cannot change it, and it never blocks a submission.
   */
  readonly readOnly: boolean;
  /** A submission of the enclosing `Form.Root` is not over; in a plain `<form>`, `useFormStatus().pending`; `false` outside a form. */
  readonly pending: boolean;
}

export interface FieldIds {
  readonly control: string;
  readonly label: string;
  readonly description: string;
  readonly error: string;
}

/** What a control reports to its Field (design 7.1). */
export interface FieldControlRegistration {
  /** The element the Field labels, describes and listens to (the input, or a group's fieldset). */
  readonly element: HTMLElement;
  /** `<label for>` can target it. Groups report `false`. */
  readonly labelable: boolean;
  /** The control's own `required` / `disabled` props (for the Field's `data-*` state). */
  readonly required: boolean;
  readonly disabled: boolean;
  /** The control's `readOnly`, own or the Field's (conventions 3.6.1): barred from validation. */
  readonly readOnly: boolean;
  /**
   * Where `validity`, `validationMessage` and the custom-validity slot are read and written when
   * that is not the registered element (NumberField: the hidden `input[type=number]` after the
   * visible text input). `:user-invalid`, the listeners and the focus target stay on `element`;
   * after writing the slot the Field mirrors this element's `validationMessage` into `element`
   * (design/components/field-form.md, `validityElement`). Resolved on every read.
   */
  readonly validityElement?: (() => ValidatableElement | null) | undefined;
  /**
   * A constraint of the control's own that no native one expresses (DateField: a text that is not a
   * date; Combobox: a search text that is not the selection): its message, `""` while it is met.
   * The Field owns the custom-validity slot, so it writes this there, before the message of
   * `validate` (not run then: the control has no value to judge) and the server's. Read at every
   * refresh.
   */
  readonly ownMessage?: (() => string) | undefined;
  /**
   * `true` while the next commit of the control settles the text without an error (a two-digit
   * year, field-form.md 7.6; a Combobox's search), until a submission was refused for it: it blocks
   * a submission, and no error shows. One would be about a text that is not wrong.
   */
  readonly isUnfinished?: (() => boolean) | undefined;
  /**
   * For a group whose `validityElement` is one of several: the visible element of the one at fault (a range
   * of dates). It gets the message and the focus, which the first member does otherwise.
   */
  readonly surface?: (() => HTMLElement | null) | undefined;
  /**
   * For a control with several entries in the form (a range of dates): their names, in the order of their
   * messages. Each is a key of a server error; the Field's own `name` is none then.
   */
  readonly names?: readonly string[] | undefined;
  /**
   * With `names`: what `validate` gets, read from the DOM. `null`: there is no value to judge (half a range),
   * and `validate` is not run.
   */
  readonly readValue?: (() => string | null) | undefined;
}

/**
 * The Field ids a control may reference (design/components/field-form.md 4.2, "Referenced only
 * while mounted"): a part's id while that part is mounted, `undefined` otherwise, so no
 * `aria-labelledby` / `aria-describedby` token dangles (field-form.md 4.2). Before the Field's
 * first commit every part counts as mounted (the server HTML and the hydration render). `error`
 * also needs the error to be shown: `Field.Error` renders nothing while valid.
 */
export interface FieldReferencedIds {
  readonly label: string | undefined;
  readonly description: string | undefined;
  readonly error: string | undefined;
}

export interface FieldContextValue {
  /** The parts' own ids: each part renders its own; a control references `referencedIds`. */
  readonly ids: FieldIds;
  readonly referencedIds: FieldReferencedIds;
  /** `Field.Root name`. */
  readonly name: string | undefined;
  /** `Field.Root disabled` / `required` / `readOnly` (the props, not the merged state). */
  readonly disabled: boolean;
  readonly required: boolean;
  readonly readOnly: boolean;
  readonly state: FieldState;
  /** Of the control's `names`, the ones whose server error is shown. */
  readonly errorNames: readonly string[];
  /** The registered control is labelable (default `true`, also before any registration). */
  readonly labelable: boolean;
  /**
   * The registered control's element, or `null` (handlers only): `Field.Label` focuses a
   * `<button>` control instead of activating it (MultiSelect, multi-select.md B.10).
   */
  readonly controlElement: () => HTMLElement | null;
  /** Registers the Field's control; returns the unregister function. The first one wins. */
  readonly registerControl: (registration: FieldControlRegistration) => () => void;
  /** A `Field.Label` is mounted. Call from a layout effect; returns the unregistration. */
  readonly registerLabel: () => () => void;
  /** A `Field.Description` is mounted. Call from a layout effect; returns the unregistration. */
  readonly registerDescription: () => () => void;
  /**
   * A `Field.Error` is mounted: the Field may cancel the platform bubble, and lists its id while
   * an error is shown. Call from a layout effect; returns the unregistration.
   */
  readonly registerError: () => () => void;
  /**
   * The control's value changed in the DOM without an `input` / `change` event the Field could
   * hear (a Combobox selection, a CheckboxGroup's derived `required`, a rolled-back optimistic
   * value): re-reads the slot and the mirror after the commit that wrote it, and refreshes the
   * other Fields of the `Form.Root` (cross-field rules, server errors that block). `edit`: the user made the change, so a
   * shown server error is dismissed as by an `input` event. Call from a layout effect.
   */
  readonly notifyChange: (edit: ReportedEdit) => void;
  /**
   * The custom half of `details.valid` (design 7.5): takes `validate` and the form's data as they
   * are now, and returns the check: whether `validate` returns no message for that data with
   * `patch` applied (`null`: the DOM already holds the requested value). To be called once.
   * `true` without `validate`, while read-only, and before a control registered. Writes no state
   * and no slot. Handlers only.
   */
  readonly validator: () => (patch: ((formData: FormData) => void) | null) => boolean;
  /**
   * The control's refusal message (field-form.md 2.1, 2.2: the `message` of
   * `details.keepDraft(message)`), or `undefined` to withdraw it. Urgent state of the Field, set
   * by the control in the same batch as its own kept draft, so the error and `data-unsaved`
   * appear in one commit. Not a constraint: no slot write, no focus, no `dismissed` flag.
   */
  readonly reportRefusal: (message: string | undefined) => void;
  /**
   * The user committed an invalid value, which no commit action hears (conventions 3.3.1 rule 4;
   * field-form.md 2.2). Shows the error as a submission attempt does, also where `:user-invalid`
   * does not match yet. `speak`: focus is still in the control, so nothing else would say the
   * message; `false` for a blur. A commit key passes its event: if it also submits the form, that
   * attempt speaks.
   */
  readonly showCommitError: (speak: KeyboardEvent | boolean) => void;
  /**
   * Re-reads the control's validity: a constraint prop changed, which no event tells. Renders
   * nothing when nothing changed.
   */
  readonly refresh: () => void;
  /**
   * The Field may write a message of its own (`validate`, a server error) into the control's
   * custom-validity slot, so the control needs an element that has one.
   */
  readonly usesCustomValidity: boolean;
  /** The Field can show a message: a `Field.Error`, or a function `children` / `render`. */
  readonly showsError: () => boolean;
}

export const FieldContext = createContext<FieldContextValue | null>(null);

export function useFieldContext(part: string): FieldContextValue {
  const ctx = use(FieldContext);
  if (ctx === null) throw new Error(`${part} must be rendered inside a Field.Root.`);
  return ctx;
}

/**
 * A change that a control tells its Field or Form: not the user's (`false`), or the user's in a control
 * with or without a `name`. The data of the form does not show an edit in one without.
 */
export type ReportedEdit = false | "named" | "unnamed";

/** What a Field registers with its Form (design 3.5). */
export interface FormFieldRegistration {
  /** The keys of its server errors: the Field's `name`, or its control's `names`. */
  readonly names: () => readonly string[];
  /** The control, or a group's first enabled (or checked) member. */
  readonly getFocusTarget: () => HTMLElement | null;
  /** The Field shows a server error at the latest commit. */
  readonly showsServerError: () => boolean;
  /** The server messages shown, for an announcement when focus does not move. */
  readonly serverMessages: () => readonly string[];
  /** Re-runs `validate` and re-reads validity (another control changed; `edit`: by the user). */
  readonly refresh: (edit: boolean) => void;
  /**
   * `refresh` from a listener of `event`: the validity is written now, React state only after the
   * dispatch, so that no render gets between a native change and React's own listener (design 2.4).
   */
  readonly refreshAt: (event: Event) => void;
}

/** A submission as `Dialog.Form` needs it: one object for its whole life. */
export interface FormSubmission {
  readonly event: Event;
  /** The submitter's `value` when it submitted, `""` without one: the dialog's `returnValue`. */
  readonly value: string;
}

export interface FormContextValue {
  readonly errors: FormErrors | undefined;
  /** The result has an error, hidden ones and ones that cannot be shown included (design 3.7 rule 2). */
  readonly hasError: boolean;
  /** The form-level error (`Form.Root error`, or the action's result), normalised: the form-level messages, `[]` for none (design 3.7). */
  readonly error: readonly string[];
  /** A `Form.Error` is mounted: the Form announces the form-level messages at a settle (3.7). */
  readonly registerFormError: () => () => void;
  readonly registerField: (registration: FormFieldRegistration) => () => void;
  /**
   * The `FormData` of the newest submission when the Form ran it itself (the intercepted path),
   * else `null`; read while one is in flight: the stale-value suppression of design 3.2 item 2 is computed against it.
   */
  readonly submittedData: () => FormData | null;
  /**
   * Refreshes every registered Field except `source` (a change no DOM event carried). `edit`: the
   * user made it, so no server error blocks the next submission any more (design 3.4), and a
   * success does not reset the form (3.2).
   */
  readonly refreshFields: (source: FormFieldRegistration | null, edit: ReportedEdit) => void;
  /**
   * Whether `data` differs from what the newest submission sent, or from what the form held when it
   * mounted with errors: they are not about these values (design 3.4).
   */
  readonly changedSinceSent: (data: FormData) => boolean;
  /**
   * The newest submission the Form ran threw or rejected (design 3.6), until the next one starts:
   * its settle brings no result, so nothing is shown, focused, reset or closed for it.
   */
  readonly failed: boolean;
  /**
   * The newest submission, also after it settled; `null` before the first one the Form saw. Not a
   * submit that was ignored or that the consumer's `onSubmit` vetoed.
   */
  readonly newestSubmission: () => FormSubmission | null;
  /**
   * A submission began between the commit that ended the newest one and the effects of its settle:
   * they do nothing, and the new one decides (design 3.2).
   */
  readonly isSuperseded: () => boolean;
  /**
   * For what the form's success started (a `Dialog.Form`'s close, dialog.md 8): while `isHeld()`,
   * a submit that repeats the newest submission is still ignored after that one has settled.
   * `null`: nothing.
   */
  readonly holdRepeats: (isHeld: (() => boolean) | null) => void;
  /**
   * For a `Dialog.Form`: whether its dialog closes for a success of the newest submission, or is
   * closed already. Then the form is reset even if the user has edited it (design 3.2).
   * `wasHidden`: the success came while the form was hidden, and is seen at the reveal. `null`: no
   * dialog.
   */
  readonly closesOnSuccess: (closes: ((wasHidden: boolean) => boolean) | null) => void;
}

export const FormContext = createContext<FormContextValue | null>(null);

/**
 * The function `action` of the `Form.Root` whose element is being rendered; `null` among its
 * children and without one. A `Dialog.Form` given the same function is that element
 * (`<Form.Root render={<Dialog.Form />}>`) and renders no second `Form.Root`. A context of its own: an inline `action` must not re-render the Fields.
 */
export const FormActionContext = createContext<((formData: FormData) => unknown) | null>(null);

/** The five state attributes every Field part renders (design 6.1). */
export function fieldDataAttributes(state: FieldState) {
  return {
    "data-invalid": dataAttr(state.invalid),
    "data-disabled": dataAttr(state.disabled),
    "data-required": dataAttr(state.required),
    "data-readonly": dataAttr(state.readOnly),
    "data-pending": dataAttr(state.pending),
  };
}
