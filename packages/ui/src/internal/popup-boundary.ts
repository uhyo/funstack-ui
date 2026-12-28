// No directive: a pure DOM read (conventions 7.1).

/** The elements that are a layer of their own: a popover, whatever its value, and a dialog. */
const POPUP = "[popover], dialog";

/**
 * Whether an event that React delivered to `owner` (an item, a container) comes from a popup
 * inside it, so that it is the popup's and not the owner's (design/collection.md 17.12):
 *
 * - `target` is inside a popup that is inside `owner` (a popup that contains `owner` does not
 *   count, nor `owner` itself being one);
 * - `target` is not in `owner` at all: a portal, whose events React bubbles through the component
 *   tree.
 */
export function isFromPopup(owner: Element, target: EventTarget | null): boolean {
  // Not `instanceof Element`: a portal into another window has that window's classes.
  if (target === null || !("closest" in target)) return false;
  const element = target as Element;
  if (!owner.contains(element)) return true;
  // The nearest one is enough: if any popup lies between the two, the nearest does.
  const popup = element.closest(POPUP);
  return popup !== null && popup !== owner && owner.contains(popup);
}
