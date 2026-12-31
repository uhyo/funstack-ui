// No directive: a DOM helper with no React (conventions 7.1).

/**
 * Whether `element` is on screen, scrolled to or not: `false` in a `display: none` subtree (an
 * `<Activity>`, the `hidden` attribute, a stylesheet), a closed `<details>` and
 * `hidden="until-found"`. An element with `display: contents` has no box of its own, and is on screen
 * when its parent is, or at the top of a shadow root, when the host is. jsdom has no `checkVisibility`; `hidden` is the part a test can see there.
 */
export function isRendered(element: Element): boolean {
  if (typeof (element as Partial<Element>).checkVisibility === "function") {
    if (element.checkVisibility()) return true;
    if (getComputedStyle(element).display !== "contents") return false;
    const parent = element.assignedSlot ?? element.parentNode;
    if (parent instanceof ShadowRoot) return isRendered(parent.host);
    return parent instanceof Element && isRendered(parent);
  }
  return element.closest("[hidden]") === null;
}
