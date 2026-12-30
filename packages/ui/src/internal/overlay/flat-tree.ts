// No directive: DOM reads (conventions 7.1).

/**
 * The parent in the flat tree: the slot an element is assigned to, a shadow root's host. The
 * ancestry of the outside press (`outside-press.ts`) and of a library dialog's walk
 * (`dialog-show-hides.ts`).
 */
export function flatTreeParent(node: Node): Node | null {
  const slot = (node as Element | Text).assignedSlot;
  if (slot != null) return slot;
  const parent = node.parentNode;
  return parent instanceof ShadowRoot ? parent.host : parent;
}

/** Whether `node` is `container` or inside it, in the flat tree. */
export function flatTreeContains(container: Element, node: Node): boolean {
  for (let current: Node | null = node; current !== null; current = flatTreeParent(current)) {
    if (current === container) return true;
  }
  return false;
}
