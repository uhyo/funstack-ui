// No directive: pure DOM reads (conventions 7.1).
import { elementsWithin } from "./popup-boundary.js";

/** What interactive content looks like to a click on the item around it. */
const INTERACTIVE =
  'a[href], area[href], button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="checkbox"]';

/**
 * Whether `event` started on interactive content inside `owner`, a Grid's row or a Calendar's day:
 * the click is that content's and does not pick `owner` (design/components/grid.md 4, calendar.md
 * 4). Call it while the event is being dispatched.
 */
export function isOnInteractive(owner: Element, event: Event): boolean {
  return elementsWithin(owner, event)?.some((element) => element.matches(INTERACTIVE)) === true;
}
