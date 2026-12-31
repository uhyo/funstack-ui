// No directive: DOM helpers with no React (conventions 7.1).
import { supportsUserInvalid } from "./validity.js";
import type { ValidatableElement } from "./validity.js";

/** The controls of `form` that block a submission, in document order. */
export function* invalidControls(form: HTMLFormElement): Generator<HTMLInputElement> {
  for (const element of form.elements) {
    const { willValidate, validity } = element as HTMLInputElement;
    if (willValidate && !validity.valid) yield element as HTMLInputElement;
  }
}

/** The controls with user validity. Not the submit buttons, which validate too. */
const MARKED = "input:not([type=submit]), select, textarea";

/**
 * Called in an `invalid` event: whether the form is being submitted (a submit button, Enter,
 * `requestSubmit()`), and not only checked by a script (`checkValidity()`, `reportValidity()`).
 * Nothing on the event tells, and `:user-invalid` alone does not either: it stays after the first
 * attempt, and comes with an edit too.
 *
 * A submission inside a submission does nothing (HTML, "firing submission events"), and that covers
 * the validation. So `requestSubmit()` is called here: if it validates again, nothing was being
 * submitted. It cannot submit, since a control of the form is invalid, and the page does not hear
 * its `invalid` events.
 */
export function isSubmissionAttempt(form: HTMLFormElement): boolean {
  // jsdom has neither `:user-invalid` in every version nor the rule about a submission inside
  // another.
  const { checkVisibility } = form as Partial<Element>;
  if (!supportsUserInvalid() || typeof checkVisibility !== "function") return true;
  // A form that does not validate fires `invalid` for a script only, and would be submitted.
  const view = form.ownerDocument.defaultView;
  if (form.noValidate || view === null) return false;
  if (invalidControls(form).next().done === true) return false;
  // An attempt marks every control first, the valid ones too. Without this, the call below would mark
  // the ones the user has not touched: their errors would show while the user types in them.
  for (const element of form.elements) {
    const { willValidate } = element as HTMLInputElement;
    if (willValidate && element.matches(MARKED) && !element.matches(":user-valid, :user-invalid")) {
      return false;
    }
  }
  let checked = false;
  const onInvalid = (event: Event): void => {
    checked = true;
    event.stopImmediatePropagation();
    event.preventDefault();
  };
  view.addEventListener("invalid", onInvalid, true);
  try {
    // Not `form.requestSubmit`, which can be a control of that name.
    HTMLFormElement.prototype.requestSubmit.call(form);
  } finally {
    view.removeEventListener("invalid", onInvalid, true);
  }
  return !checked;
}

/** What `reportAttempt` is reporting now. */
let reporting: HTMLFormElement | HTMLInputElement | null = null;

/**
 * `reportValidity()` for the library: it stands for a submission attempt whose control could not be
 * shown, or whose value `validate` had not judged. So a Field answers it as it answers an attempt.
 */
export function reportAttempt(target: HTMLFormElement | HTMLInputElement): void {
  const outer = reporting;
  reporting = target;
  try {
    target.reportValidity();
  } finally {
    reporting = outer;
  }
}

/**
 * Called in an `invalid` event on `control`: whether the parts that show the error and move the focus
 * act on it (design/components/field-form.md 2.5), not for a script's check.
 */
export function isAttempt(control: ValidatableElement): boolean {
  if (reporting !== null && (reporting === control || reporting === control.form)) return true;
  if (supportsUserInvalid() && !control.matches(":user-invalid")) return false;
  // Without a form nothing is submitted. (The fallback of an old jsdom cannot tell.)
  return control.form === null ? !supportsUserInvalid() : isSubmissionAttempt(control.form);
}
