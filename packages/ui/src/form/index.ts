// Ships the platform typings with this subpath (conventions 7.4). Type-only: the built JS has no
// import of it.
import "../internal/platform-attributes.js";
import { FormError } from "./form-error.js";
import { FormRoot } from "./form-root.js";
import { FormSubmit } from "./form-submit.js";

/**
 * Form: `Root` (`form`) runs its `action` in a transition with `data-pending`, routes server
 * `errors` to the matching `Field.Root`s, focuses the first invalid field and resets only when the
 * action reported no errors; `Submit` (`button[type=submit]`) shows the form's pending state;
 * `Error` (`div`) shows the form-level `error`, which is announced when a submission settles.
 *
 * @see https://ui.funstack.work/components/field
 */
export const Form = { Root: FormRoot, Submit: FormSubmit, Error: FormError } as const;

export type {
  FormActionResult,
  FormRootProps,
  FormRootState,
  FormErrors,
  FieldErrorValue,
} from "./form-root.js";
export type { FormSubmitProps, FormSubmitState } from "./form-submit.js";
export type { FormErrorProps, FormErrorState } from "./form-error.js";
