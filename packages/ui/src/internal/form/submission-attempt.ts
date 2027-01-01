// No directive: DOM helpers with no React (conventions 7.1).
import { supportsUserInvalid } from "./validity.js";
import type { ValidatableElement } from "./validity.js";

// A control named "elements" or "requestSubmit" hides the form's own property, so those are read from the
// prototype, and what a form shares with every node from one of its controls.
function getter<K extends "elements" | "noValidate">(key: K) {
  return (form: HTMLFormElement): HTMLFormElement[K] =>
    Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, key)!.get!.call(form);
}
export const elementsOf = getter("elements");
export const isNoValidate = getter("noValidate");

/** The controls of `form` that block a submission, in document order. */
export function* invalidControls(form: HTMLFormElement): Generator<HTMLInputElement> {
  for (const element of elementsOf(form)) {
    const { willValidate, validity } = element as HTMLInputElement;
    if (willValidate && !validity.valid) yield element as HTMLInputElement;
  }
}

/** The controls with user validity. Not the submit buttons, which validate too. */
const MARKED = "input:not([type=submit]), select, textarea";

/** The `submit` events heard last: those of them that are still being dispatched. */
let submits: Event[] = [];
const isDispatched = (event: Event): boolean => event.eventPhase !== Event.NONE;
const onSubmit = (event: Event): void => {
  submits = [...submits.filter(isDispatched), event];
};

/**
 * The forms being submitted whose controls all had user validity at an `invalid` event of this task. Asked
 * at the first one, before the page hears it: its handler can mount a control, which has none, and the rest of the
 * events of a submission would then look like a script's check.
 */
const marked = new Set<HTMLFormElement>();
let probing = false;
const onInvalid = (event: Event): void => {
  const { form } = event.target as HTMLInputElement;
  if (probing || form == null || marked.has(form) || !canProbe() || !isMarked(form)) return;
  if (!isSubmissionAttempt(form)) return;
  marked.add(form);
  setTimeout(() => marked.delete(form), 0);
};

/** How many parts watch each window or shadow root. */
const watched = new Map<Node | Window, number>();

/**
 * Lets `isSubmissionAttempt` know the `submit` and `invalid` events around `element`, before the app's
 * listeners hear them. Called by every part that asks it. Neither event leaves a shadow root.
 */
export function watchSubmissions(element: Element): () => void {
  const root = element.getRootNode();
  const target = root instanceof Document ? (root.defaultView ?? root) : root;
  const count = watched.get(target) ?? 0;
  if (count === 0) {
    target.addEventListener("submit", onSubmit, true);
    target.addEventListener("invalid", onInvalid, true);
  }
  watched.set(target, count + 1);
  return () => {
    const left = watched.get(target)! - 1;
    if (left > 0) return void watched.set(target, left);
    target.removeEventListener("submit", onSubmit, true);
    target.removeEventListener("invalid", onInvalid, true);
    watched.delete(target);
    submits = submits.filter(isDispatched);
  };
}

/**
 * jsdom has neither `:user-invalid` in every version nor the rule about a submission inside another.
 */
const canProbe = (): boolean =>
  supportsUserInvalid() && "checkVisibility" in HTMLFormElement.prototype;

/** Whether every control of `form` has user validity: a submission marks them all first. */
function isMarked(form: HTMLFormElement): boolean {
  for (const element of elementsOf(form)) {
    const { willValidate } = element as HTMLInputElement;
    if (willValidate && element.matches(MARKED) && !element.matches(":user-valid, :user-invalid")) {
      return false;
    }
  }
  return true;
}

/** Whether the `submit` event of `form` is being dispatched. */
const inSubmit = (form: HTMLFormElement): boolean =>
  submits.some((event) => isDispatched(event) && event.target === form);

/**
 * Called in an `invalid` event: whether the form is being submitted (a submit button, Enter,
 * `requestSubmit()`), and not only checked by a script (`checkValidity()`, `reportValidity()`).
 * Nothing on the event tells, and `:user-invalid` alone does not either: it stays after the first
 * attempt, and comes with an edit too.
 *
 * A check in the form's own `submit` event is part of the submission: a form with `noValidate` whose
 * `onSubmit` checks it.
 *
 * Otherwise: a submission inside a submission does nothing (HTML, "firing submission events"), and that
 * covers the validation. So `requestSubmit()` is called here: if it validates again, nothing was being
 * submitted. It cannot submit, since a control of the form is invalid. Its `invalid` events are stopped
 * at the window, or at the shadow root, which they do not leave: only a listener of the page there, in
 * the capture phase and added before, hears them.
 */
export function isSubmissionAttempt(form: HTMLFormElement): boolean {
  if (inSubmit(form)) return true;
  if (!canProbe()) return true;
  // A form that does not validate fires `invalid` for a script only, and would be submitted.
  const control = invalidControls(form).next().value;
  if (control === undefined || isNoValidate(form)) return false;
  // Without this, the call below would mark the ones the user has not touched: their errors would show
  // while the user types in them.
  if (!marked.has(form) && !isMarked(form)) return false;
  const root = control.getRootNode();
  const target = root instanceof ShadowRoot ? root : control.ownerDocument.defaultView;
  if (target === null) return false;
  let checked = false;
  const onProbe = (event: Event): void => {
    checked = true;
    event.stopImmediatePropagation();
    event.preventDefault();
  };
  target.addEventListener("invalid", onProbe, true);
  probing = true;
  try {
    HTMLFormElement.prototype.requestSubmit.call(form);
  } finally {
    probing = false;
    target.removeEventListener("invalid", onProbe, true);
  }
  if (checked) marked.delete(form);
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
    if (target instanceof HTMLFormElement) HTMLFormElement.prototype.reportValidity.call(target);
    else target.reportValidity();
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
  const { form } = control;
  if (form !== null && inSubmit(form)) return true;
  if (supportsUserInvalid() && !control.matches(":user-invalid")) return false;
  // Without a form nothing is submitted. (The fallback of an old jsdom cannot tell.)
  return form === null ? !supportsUserInvalid() : isSubmissionAttempt(form);
}
