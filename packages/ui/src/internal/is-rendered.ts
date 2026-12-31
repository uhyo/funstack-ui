// No directive: a DOM helper with no React (conventions 7.1).

/**
 * Whether `element` is on screen, scrolled to or not: `false` in a `display: none` subtree (an
 * `<Activity>`, the `hidden` attribute, a stylesheet), a closed `<details>` and
 * `hidden="until-found"`. jsdom has no `checkVisibility`; `hidden` is the part a test can see there.
 */
export function isRendered(element: Element): boolean {
  if (typeof (element as Partial<Element>).checkVisibility === "function") {
    return element.checkVisibility();
  }
  return element.closest("[hidden]") === null;
}
