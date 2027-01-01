// No directive: DOM helpers with no React (conventions 7.1).
import type { ValidatableElement } from "./validity.js";

/** The `id` that the `Field.Label` of a Field has, by the Field's element. */
const fieldLabelIds = new WeakMap<Element, string>();

export function setFieldLabelId(field: Element, labelId: string): void {
  fieldLabelIds.set(field, labelId);
}

/**
 * What the app calls `control`, for an announcement about a control that is not on screen: the
 * `Field.Label` of its Field, else its first `<label>`, else its `aria-label`; `""` without one.
 */
export function labelTextOf(control: ValidatableElement): string {
  let label: Element | null = null;
  for (let at: Element | null = control; at !== null && label === null; at = at.parentElement) {
    const id = fieldLabelIds.get(at);
    if (id !== undefined) label = at.ownerDocument.getElementById(id);
  }
  label ??= (control as HTMLInputElement).labels?.[0] ?? null;
  return (label?.textContent ?? control.getAttribute("aria-label") ?? "").trim();
}
