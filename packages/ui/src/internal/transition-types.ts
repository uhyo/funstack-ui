/**
 * Builds the library's View Transition type names for one dispatch (conventions 5.3):
 * `fsui-<component>` plus, when the change has a kind, `fsui-<component>-<change>`.
 *
 * Hyphens only: the names are also matched by `:active-view-transition-type(...)` in CSS.
 */
export function transitionTypes(
  component: string,
  change?: string | null | undefined,
): readonly string[] {
  const base = `fsui-${component}`;
  return change ? [base, `${base}-${change}`] : [base];
}

/** Escapes what a CSS identifier cannot hold: `_<hex>_` per character outside `[A-Za-z0-9-]`. */
function identPart(text: string): string {
  return text.replace(/[^A-Za-z0-9-]/g, (c) => `_${c.codePointAt(0)!.toString(16)}_`);
}

/**
 * The internal instance type of an owner (conventions 5.1, "The instance type"): `fsui-i-<id>`,
 * from the owner's `useId` and, for an Accordion item, the item's `value`. A string
 * `transition` is keyed on it, and the dispatch that changes the owner's state adds it next to
 * the public types. Not API: its text may change.
 */
export function instanceTransitionType(id: string, key?: string): string {
  return key === undefined
    ? `fsui-i-${identPart(id)}`
    : `fsui-i-${identPart(id)}-${identPart(key)}`;
}
