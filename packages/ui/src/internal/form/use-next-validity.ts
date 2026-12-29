"use client";
import { use, useMemo } from "react";
import { FieldContext } from "./field-context.js";
import { nativeValid } from "./validity.js";
import type { ValidatableElement } from "./validity.js";

/** Writes the control's own entries for the requested value into a `FormData`. */
export type NextValidityPatch = ((formData: FormData) => void) | null;

type NextValidityCheck = (native: boolean, patch: NextValidityPatch) => boolean;

/**
 * What `useNextValidity` returns: `(native, patch) => native && custom`, plus `now()` and
 * `native(element)`.
 */
export interface NextValidity extends NextValidityCheck {
  /**
   * The same check, for one call later: with the `validate` and the form's data of now (a change
   * of a set that waits for its turn, conventions 2.5 rule 6).
   */
  now(): NextValidityCheck;
  /**
   * For a control whose element already holds the requested value (the form's DOM needs no
   * patch): its native validity (`nativeValid`, `true` without an element) and the Field's
   * `validate` on the form as it is.
   */
  native(element: ValidatableElement | null): boolean;
}

/**
 * `details.valid` (conventions 2.2, design/components/field-form.md 7.5): returns a function for
 * event handlers, `(native, patch) => native && custom`. `native` is the control's half (its
 * native constraints for the requested value); `custom` is the enclosing Field's `validate` for
 * the form's data with `patch` applied (`null` when the form's DOM already holds the value).
 * Outside a Field `custom` is `true`. Reads the latest `validate`; writes no state and no
 * custom-validity slot (the Field's own refresh does that after the dispatch).
 */
export function useNextValidity(): NextValidity {
  const validator = use(FieldContext)?.validator;
  return useMemo(() => {
    const now = (): NextValidityCheck => {
      const custom = validator?.();
      return (native, patch) => native && (custom?.(patch) ?? true);
    };
    const next: NextValidityCheck = (native, patch) => now()(native, patch);
    return Object.assign(next, {
      now,
      native: (element: ValidatableElement | null): boolean =>
        next(element === null || nativeValid(element), null),
    });
  }, [validator]);
}
