// No directive: DOM helpers with no React (conventions 7.1).
import { supportsUserInvalid } from "./validity.js";

/** The controls of `form` that block a submission, in document order. */
export function* invalidControls(form: HTMLFormElement): Generator<HTMLInputElement> {
  for (const element of form.elements) {
    const { willValidate, validity } = element as HTMLInputElement;
    if (willValidate && !validity.valid) yield element as HTMLInputElement;
  }
}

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
  // An attempt marks every control first. Without this, the call below would mark the ones the user
  // has not touched.
  const controls = [...invalidControls(form)];
  if (controls.length === 0) return false;
  if (
    controls.some((el) => el.matches("input, select, textarea") && !el.matches(":user-invalid"))
  ) {
    return false;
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
