// No directive: pure DOM reads (conventions 7.1).
import { cancelClick } from "./render-element.js";

/** The elements that are a layer of their own: a popover, whatever its value, and a dialog. */
const POPUP = "[popover], dialog";

const isElement = (target: EventTarget): target is Element =>
  // Not `instanceof`: a portal into another window has that window's classes.
  "nodeType" in target && (target as Node).nodeType === 1;

/**
 * The elements `event` passed on its way to `owner`, the target first, `owner` left out, or `null`
 * when it did not pass `owner` (a portal, whose events React bubbles through the component tree).
 * Read from the event's path, which is fixed at the dispatch: a handler inside may have replaced
 * the target since. Call it while the event is being dispatched.
 */
export function elementsWithin(owner: Element, event: Event): Element[] | null {
  const path = event.composedPath();
  const index = path.indexOf(owner);
  return index < 0 ? null : path.slice(0, index).filter(isElement);
}

/**
 * Whether an event that React delivered to `owner` (an item, a container) comes from a popup
 * inside it, so that it is the popup's and not the owner's (design/collection.md 17.12):
 * `"inside"`: there is a popup between the target and `owner`; `"portalled"`: the event did not
 * pass `owner` in the DOM; `null`: it is the owner's. A popup around `owner` does not count, nor
 * `owner` itself being one.
 */
export function popupSource(owner: Element, event: Event): "inside" | "portalled" | null {
  const elements = elementsWithin(owner, event);
  if (elements === null) return "portalled";
  return elements.some((element) => element.matches(POPUP)) ? "inside" : null;
}

/** `popupSource`, as a yes or no. */
export function isFromPopup(owner: Element, event: Event): boolean {
  return popupSource(owner, event) !== null;
}

/** Whether `element` is in a popup that is inside `owner`, by the DOM as it is now. */
export function isInPopup(owner: Element, element: Element): boolean {
  // The nearest one is enough: if any popup lies between the two, the nearest does.
  const popup = element.closest(POPUP);
  return popup !== null && popup !== owner && owner.contains(popup);
}

interface OwnerEvent {
  readonly currentTarget: Element;
  readonly nativeEvent: Event;
  preventDefault(): void;
}

/**
 * The `onClick` of an unavailable item (`useRender`'s `unavailable`): `cancelClick`, except for a
 * click in a popup inside it, whose checkbox, link or submit button is not the item's.
 */
export function cancelItemClick(event: OwnerEvent): void {
  if (!isFromPopup(event.currentTarget, event.nativeEvent)) cancelClick(event);
}

/**
 * The press of a surface that keeps focus where it is (a listbox popup, its options, the chips):
 * prevented, except in a popup inside it, whose fields take focus. In a portalled one it stays
 * prevented: focus there would have left the surface, which closes the listbox.
 */
export function keepFocusOnPress(event: OwnerEvent): void {
  if (popupSource(event.currentTarget, event.nativeEvent) !== "inside") event.preventDefault();
}

/** The `textContent` of `element` without the text of the popups inside it, which may be closed. */
export function textOutsidePopups(element: Element): string {
  if (element.querySelector(POPUP) === null) return element.textContent ?? "";
  let text = "";
  for (const node of element.childNodes) {
    if (node.nodeType === 3) text += node.nodeValue ?? "";
    else if (isElement(node) && !node.matches(POPUP)) text += textOutsidePopups(node);
  }
  return text;
}

/** Whether `element` is a popup itself. */
export function isPopupElement(element: Element): boolean {
  return element.matches(POPUP);
}
