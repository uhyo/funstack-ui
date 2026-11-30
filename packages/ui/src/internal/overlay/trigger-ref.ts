import type { RefObject } from "react";

const isDev = process.env.NODE_ENV !== "production";

/** The Roots that already warned about a second Trigger, keyed by their `triggerRef`. */
const warned = new WeakSet<RefObject<HTMLElement | null>>();

/**
 * Registers `element` as the Root's one Trigger (`triggerRef`, last mounted wins) and returns
 * the ref cleanup. In development, a second Trigger mounting while another is registered
 * warns once per Root (popover.md 14.2): only the registered one is the popup's `source` (anchor,
 * focus return) and, in JS-free mode, the one whose `data-open` is kept current.
 */
export function registerTrigger(
  triggerRef: RefObject<HTMLElement | null>,
  element: HTMLElement,
  part: string,
): () => void {
  // A Trigger's own cleanup clears the ref first (a remount, StrictMode, a ref change), so a
  // registered element here is another, still mounted Trigger. The same element again is a
  // re-attach, not a second Trigger (merged refs coalesce those, conventions 1.4).
  if (isDev && triggerRef.current !== null && triggerRef.current !== element) {
    if (!warned.has(triggerRef)) {
      warned.add(triggerRef);
      console.error(
        `${part}: a second ${part} mounted for the same popup. A popup supports one ${part}: ` +
          "it only follows the last one mounted (its anchor, focus return and, " +
          `without an action, data-open). Render one ${part} per popup.`,
      );
    }
  }
  triggerRef.current = element;
  return () => {
    if (triggerRef.current === element) triggerRef.current = null;
  };
}
