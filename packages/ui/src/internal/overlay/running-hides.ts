// No directive: a DOM helper (conventions 7.1).
import { isPopoverOpen } from "./popover-open.js";

// The library popover parts whose closing `beforetoggle` was heard and that may still be inside
// that hide (conventions 3.9.2.3: a library Dialog does not show there). A hide runs inside the
// task of its `beforetoggle` (the platform hides the popup before the hide algorithm returns),
// so each record is dropped a timer task later at the latest: nothing keeps an unmounted part,
// and a part shown again with no opening `beforetoggle` heard does not keep a Dialog waiting.
// Also forgotten once found hidden or disconnected, and at the part's next opening
// `beforetoggle`. The value tells a record from the one a later hide of the same part made.
const closing = new Map<Element, object>();

/** A popover part heard its closing `beforetoggle`. */
export function noteClosing(element: Element): void {
  const record = {};
  closing.set(element, record);
  setTimeout(() => {
    if (closing.get(element) === record) closing.delete(element);
  }, 0);
}

/** A popover part heard its opening `beforetoggle`: its last hide is over. */
export function noteOpening(element: Element): void {
  closing.delete(element);
}

/**
 * Whether a library popover part is inside its hide: its closing `beforetoggle` was heard in
 * this task (or a timer task has not run since) and it still matches `:popover-open`.
 */
export function popoverHideRunning(): boolean {
  for (const element of closing.keys()) {
    if (element.isConnected && isPopoverOpen(element)) return true;
    closing.delete(element);
  }
  return false;
}
