// No directive: a DOM helper (conventions 7.1).

/** On the element around the content that `ConcealedContext` is `true` in: for DOM code. */
export const CONCEALED = "data-fsui-concealed";

/** Rendered as shown content while a submission is held, and not to be seen (tabs.md 5.9 point 3). */
export function isConcealed(element: Element): boolean {
  return element.closest(`[${CONCEALED}]`) !== null;
}
