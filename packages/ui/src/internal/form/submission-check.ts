// Directive-free: the check of the Fields' `validate` at a submission (design/components/field-form.md
// 2.1). A value can change with no event (the app's state, a ref), so the last answer may be about
// another value than the one that is posted.

import { reportDropped } from "../action/report-dropped.js";
import { isNoValidate, reportAttempt } from "./submission-attempt.js";

/** One Field with a `validate`. */
export interface SubmissionCheck {
  /** The form that its control belongs to now. */
  readonly form: () => HTMLFormElement | null;
  /** Checks the values that are posted. `true`: it refuses them, and the browser did not know. */
  readonly refuses: (formData: FormData) => boolean;
  /** A submission may follow `event`: an answer that no longer refuses must not block it. */
  readonly beforeAttempt: (event: Event, formData: () => FormData) => void;
}

/**
 * The form that the browser may submit because of `event`, before it validates: a click on a
 * submit button, or Enter in an input, which clicks one if there is one. Not a click on a checkbox
 * or radio: it is toggled already, and React has not seen it yet.
 */
export function attemptedForm(event: Event): HTMLFormElement | null {
  const target = event.composedPath()[0];
  if (!(target instanceof Element)) return null;
  let from: Element | null;
  if (event.type === "click") {
    from = target.closest("button, input");
    if (!/^(submit|image)$/.test((from as HTMLButtonElement | null)?.type ?? "")) return null;
  } else {
    const { key, isComposing } = event as KeyboardEvent;
    if (key !== "Enter" || isComposing) return null;
    from = target.closest("input");
  }
  return (from as HTMLInputElement | null)?.form ?? null;
}

interface Watch {
  readonly checks: Set<SubmissionCheck>;
  readonly stop: () => void;
}

/** One set of listeners per document or shadow root, however many Fields and forms it has. */
const watches = new Map<Node, Watch>();

function watch(root: Node): Watch {
  const checks = new Set<SubmissionCheck>();
  const onAttempt = (event: Event): void => {
    const form = attemptedForm(event);
    if (form === null) return;
    let formData: FormData | undefined;
    for (const check of checks) {
      if (check.form() === form)
        check.beforeAttempt(event, () => (formData ??= new FormData(form)));
    }
  };
  // The browser has validated and found nothing. Whatever changed a value, and however late (the
  // `onClick` of the button), it is in the controls now. In the capture phase of the root: neither
  // the form's own listeners nor React hear of a submission that is refused here.
  const onSubmit = (event: Event): void => {
    const form = event.target as HTMLFormElement;
    const { submitter } = event as SubmitEvent;
    if (event.defaultPrevented || isNoValidate(form) || submitter?.hasAttribute("formnovalidate")) {
      return;
    }
    let formData: FormData | undefined;
    let refused = false;
    for (const check of checks) {
      if (check.form() !== form) continue;
      formData ??= new FormData(form);
      // One that throws does not refuse, or the form could never be sent and no message would say
      // why; and it does not keep the others from being asked.
      try {
        if (check.refuses(formData)) refused = true;
      } catch (error) {
        reportDropped(error);
      }
    }
    if (!refused) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // The `invalid` events of a refused submission. The attempt has set the user validity of every
    // control, so the errors show as after any other.
    reportAttempt(form);
  };
  root.addEventListener("click", onAttempt, true);
  // Again after the app's handlers, which can correct a value: the browser validates after them.
  root.addEventListener("click", onAttempt);
  root.addEventListener("keydown", onAttempt, true);
  root.addEventListener("submit", onSubmit, true);
  return {
    checks,
    stop: () => {
      root.removeEventListener("click", onAttempt, true);
      root.removeEventListener("click", onAttempt);
      root.removeEventListener("keydown", onAttempt, true);
      root.removeEventListener("submit", onSubmit, true);
    },
  };
}

/** Runs `check` at every submission in the document or shadow root of `element`. */
export function checkAtSubmission(element: Element, check: SubmissionCheck): () => void {
  const root = element.getRootNode();
  let current = watches.get(root);
  if (current === undefined) watches.set(root, (current = watch(root)));
  const { checks, stop } = current;
  checks.add(check);
  return () => {
    checks.delete(check);
    if (checks.size > 0) return;
    stop();
    watches.delete(root);
  };
}
