// No directive: a DOM helper (conventions 7.1).
import { isPopoverOpen } from "./popover-open.js";

// The library popover parts whose closing `beforetoggle` was heard and that may still be inside
// that hide (conventions 3.9.2.3: a library Dialog does not show there). Forgotten once found
// hidden or disconnected, and at the part's next opening `beforetoggle`.
const closing = new Set<Element>();

/** A popover part heard its closing `beforetoggle`. */
export function noteClosing(element: Element): void {
  closing.add(element);
}

/** A popover part heard its opening `beforetoggle`: its last hide is over. */
export function noteOpening(element: Element): void {
  closing.delete(element);
}

/**
 * Whether a library popover part is inside its hide: its closing `beforetoggle` was heard and
 * it still matches `:popover-open` (the platform hides it before the hide algorithm returns).
 */
export function popoverHideRunning(): boolean {
  for (const element of closing) {
    if (element.isConnected && isPopoverOpen(element)) return true;
    closing.delete(element);
  }
  return false;
}
