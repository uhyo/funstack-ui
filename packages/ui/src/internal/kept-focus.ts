// Focus on a natively disabled part (conventions 3.6). No "use client" directive: touches the DOM
// only when called.

/** What a natively disabled part does when it is asked to take the focus. */
const keepers = new WeakMap<Element, () => void>();

/**
 * Registers `keep` for a natively disabled `element`: it renders the element focusable
 * (`aria-disabled`) and focuses it. Returns the cleanup, or `null` when another part composed on
 * the same element (`<Dialog.Trigger render={<Button />}>`) is registered: the innermost one,
 * whose effect runs first, decides, since only it knows of its own `disabled`.
 */
export function registerKeeper(element: Element, keep: () => void): (() => void) | null {
  if (keepers.has(element)) return null;
  keepers.set(element, keep);
  return () => {
    if (keepers.get(element) === keep) keepers.delete(element);
  };
}

/**
 * Asks a natively disabled part to take the focus nothing holds; the focus moves in the part's
 * next commit. Returns `false` when `element` is not such a part.
 */
export function focusDisabled(element: Element): boolean {
  const keep = keepers.get(element);
  if (keep === undefined) return false;
  keep();
  return true;
}

/** Whether `element` is the active element of its document or shadow root. */
export function hasFocus(element: Element): boolean {
  return (element.getRootNode() as Document | ShadowRoot).activeElement === element;
}
