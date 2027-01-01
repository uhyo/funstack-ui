// Directive-free helpers for Field and Form (design/components/field-form.md 2, 14): the validity
// snapshot, error-value normalisation, the `:user-invalid` read and the element resolution.

/** A field error: a message, several messages, or nothing (`""`, `[]`, `null`, `undefined`). */
export type FieldErrorValue = string | readonly string[] | null | undefined;

/** Field errors keyed by field `name` (usually `state.errors` from `useActionState`). */
export type FormErrors = Readonly<Record<string, FieldErrorValue>>;

/**
 * A plain, serialisable snapshot of the control's `ValidityState` (all `false` and
 * `valid: true` on the server and before the first read).
 */
export interface FieldValidity {
  /** A required control has no value. */
  readonly valueMissing: boolean;
  /** The value does not match the `type` (email, url). */
  readonly typeMismatch: boolean;
  /** The value does not match `pattern`. */
  readonly patternMismatch: boolean;
  /** The value is longer than `maxLength`. */
  readonly tooLong: boolean;
  /** The value is shorter than `minLength`. */
  readonly tooShort: boolean;
  /** The value is below `min`. */
  readonly rangeUnderflow: boolean;
  /** The value is above `max`. */
  readonly rangeOverflow: boolean;
  /** The value is not on the `step` grid. */
  readonly stepMismatch: boolean;
  /** The browser cannot convert the input to a value, or a DateField cannot read its text as a date. */
  readonly badInput: boolean;
  /** A custom message is set (`validate`, or a server error for these values). */
  readonly customError: boolean;
  /** No constraint is violated. */
  readonly valid: boolean;
}

const VALIDITY_KEYS = [
  "valueMissing",
  "typeMismatch",
  "patternMismatch",
  "tooLong",
  "tooShort",
  "rangeUnderflow",
  "rangeOverflow",
  "stepMismatch",
  "badInput",
  "customError",
  "valid",
] as const satisfies readonly (keyof FieldValidity)[];

export const VALID: FieldValidity = Object.freeze({
  valueMissing: false,
  typeMismatch: false,
  patternMismatch: false,
  tooLong: false,
  tooShort: false,
  rangeUnderflow: false,
  rangeOverflow: false,
  stepMismatch: false,
  badInput: false,
  customError: false,
  valid: true,
});

/** The control's own message is set (`FieldControlRegistration.ownMessage`): a text it cannot read. */
export const UNREADABLE: FieldValidity = Object.freeze({ ...VALID, badInput: true, valid: false });

export function snapshotValidity(validity: ValidityState): FieldValidity {
  const result = {} as Record<keyof FieldValidity, boolean>;
  for (const key of VALIDITY_KEYS) result[key] = validity[key];
  return result;
}

/**
 * The native half of `details.valid` (design/components/field-form.md 7.5): every
 * `ValidityState` flag except `customError` is false. Not `validity.valid`: the custom slot may
 * still hold the previous value's `validate` message or a server error.
 */
export function nativeValid(element: ValidatableElement): boolean {
  const v = element.validity;
  return !(
    v.valueMissing ||
    v.typeMismatch ||
    v.patternMismatch ||
    v.tooLong ||
    v.tooShort ||
    v.rangeUnderflow ||
    v.rangeOverflow ||
    v.stepMismatch ||
    v.badInput
  );
}

/**
 * A `details.valid` patch that sets `name` to `values` (field-form.md 7.5): `delete` and one
 * `append` per value. `null` (patches nothing) without a name or for a disabled control, which
 * is not in the form's data.
 */
export function setEntries(
  name: string | undefined,
  values: readonly string[],
  disabled = false,
): ((formData: FormData) => void) | null {
  if (name === undefined || name === "" || disabled) return null;
  return (formData) => {
    formData.delete(name);
    for (const value of values) formData.append(name, value);
  };
}

/** The controls that post nothing by themselves. */
const BUTTON_TYPES = new Set(["button", "reset", "submit", "image"]);

/**
 * The entries that the named controls inside `root` would add to a form's data, for controls that
 * have no form (field-form.md 2.1): the HTML "constructing the entry list", which the platform
 * offers for a `<form>` only.
 */
export function formDataWithin(root: Element): FormData {
  const formData = new FormData();
  const controls = isValidatable(root) ? [root] : root.querySelectorAll("input, select, textarea");
  for (const control of controls) {
    if (!isValidatable(control) || control.form !== null) continue;
    const { name } = control;
    if (name === "" || control.matches(":disabled")) continue;
    if (control instanceof HTMLSelectElement) {
      for (const option of control.selectedOptions) {
        if (!option.matches(":disabled")) formData.append(name, option.value);
      }
    } else if (control instanceof HTMLTextAreaElement) {
      formData.append(name, control.value);
    } else if (control.type === "file") {
      const files = [...(control.files ?? [])];
      if (files.length === 0) files.push(new File([], "", { type: "application/octet-stream" }));
      for (const file of files) formData.append(name, file);
    } else if (control.type === "checkbox" || control.type === "radio") {
      if (control.checked) formData.append(name, control.value);
    } else if (!BUTTON_TYPES.has(control.type)) {
      formData.append(name, control.value);
    }
  }
  return formData;
}

export function validityEquals(a: FieldValidity, b: FieldValidity): boolean {
  return VALIDITY_KEYS.every((key) => a[key] === b[key]);
}

const NONE: readonly string[] = Object.freeze([]);

/** `""`, `[]`, `null` and `undefined` mean no error; empty strings inside an array are dropped. */
export function normaliseErrorValue(value: FieldErrorValue): readonly string[] {
  if (value === null || value === undefined || value === "") return NONE;
  if (typeof value === "string") return [value];
  const list = value.filter((v) => typeof v === "string" && v !== "");
  return list.length === 0 ? NONE : list;
}

/** Some entry of `errors` is a non-empty error. */
function hasAnyError(errors: FormErrors | undefined): boolean {
  if (errors === undefined) return false;
  return Object.values(errors).some((v) => normaliseErrorValue(v).length > 0);
}

/**
 * "The form has an error" (design/components/field-form.md 3.7 rule 2): `errors` has a non-empty
 * entry (hidden stale ones included) or the form-level `error` is not empty. The one predicate of
 * `autoReset` and of `Dialog.Form`'s settle close.
 */
export function hasFormError(errors: FormErrors | undefined, error: FieldErrorValue): boolean {
  return hasAnyError(errors) || normaliseErrorValue(error).length > 0;
}

let userInvalidSupport: boolean | undefined;

/**
 * Whether the environment implements `:user-invalid` (every engine the library supports does).
 * Decided once per module, so the read is not on a hot path.
 *
 * Detected with `CSS.supports("selector(:user-invalid)")` rather than by `matches()` throwing:
 * jsdom's selector engine knows the name and silently answers `false` (it does not throw). jsdom
 * 30 and earlier report `false` here, so the fallback engages there and nowhere else
 * (memo/developer/field-form.md). jsdom 31.1 and later implement the selector (user validity is
 * set by a submission attempt, `form.requestSubmit()` or a submit button's activation), so the
 * real path runs there. jsdom 31.0.x reports `true` but never matches the selector, so errors never
 * show on a submission attempt: consumers upgrade jsdom or stub `CSS.supports` in their test setup
 * (the Field docs page, "Testing in jsdom"; #268, repro in memo/developer/repro-268). The fallback
 * rows are in src/field/field-fallback.test.tsx.
 */
export function supportsUserInvalid(): boolean {
  if (userInvalidSupport === undefined) {
    try {
      userInvalidSupport =
        typeof CSS !== "undefined" &&
        typeof CSS.supports === "function" &&
        CSS.supports("selector(:user-invalid)");
    } catch {
      userInvalidSupport = false;
    }
  }
  return userInvalidSupport;
}

/** Forgets the decision of {@link supportsUserInvalid}, so a test can stub `CSS.supports`. */
export function resetUserInvalidSupport(): void {
  userInvalidSupport = undefined;
}

/** An element that takes part in constraint validation. */
export type ValidatableElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isValidatable(el: Element): el is ValidatableElement {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLSelectElement ||
    el instanceof HTMLTextAreaElement
  );
}

/**
 * Where `validity`, `validationMessage`, `:user-invalid` and `setCustomValidity` are read and
 * written (design 7.1): the element itself when it is a form control, else the first named
 * `willValidate` member of a `<fieldset>` (a group's first enabled item, not a CheckboxGroup
 * Parent, which has no name), else the first `input` / `select` / `textarea` inside.
 */
export function validityElementOf(el: Element | null): ValidatableElement | null {
  if (el === null) return null;
  if (isValidatable(el)) return el;
  const members =
    el instanceof HTMLFieldSetElement
      ? [...el.elements]
      : [...el.querySelectorAll("input, select, textarea")];
  const controls = members.filter(isValidatable);
  return (
    controls.find((c) => c.willValidate && c.name !== "") ??
    controls.find((c) => c.willValidate) ??
    controls[0] ??
    null
  );
}

/**
 * What the Field focuses (design 2.5): the control itself (a form control or a button), or for a
 * group the checked radio if
 * any, else the first enabled named member (a group's first item, not a CheckboxGroup Parent,
 * which has no name), else the first enabled member.
 */
export function focusTargetOf(el: Element | null): HTMLElement | null {
  if (el === null) return null;
  if (isValidatable(el)) return el;
  // A button control (MultiSelect's Trigger, whose validity lives on a hidden element), or a
  // collection's container (Listbox.List, which hands focus on to an option).
  if (el instanceof HTMLButtonElement) return el;
  if (el instanceof HTMLElement && el.getAttribute("role") === "listbox") return el;
  const members = (
    el instanceof HTMLFieldSetElement
      ? [...el.elements]
      : [...el.querySelectorAll("input, select, textarea, button")]
  ).filter(
    (m): m is HTMLElement =>
      m instanceof HTMLElement &&
      !(m as HTMLInputElement).disabled &&
      (m as HTMLInputElement).type !== "hidden",
  );
  const checkedRadio = members.find(
    (m) => m instanceof HTMLInputElement && m.type === "radio" && m.checked,
  );
  return (
    checkedRadio ??
    members.find((m) => isValidatable(m) && m.name !== "") ??
    members.find(isValidatable) ??
    members[0] ??
    null
  );
}
