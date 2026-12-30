// "Has the user left this part of the page, or did only the window lose the focus?" (combobox.md 5.4;
// menu.md decision 10). No directive: touches the DOM only when called (conventions 7.1).
//
// A `focusout` without a `relatedTarget` does not tell, nor does `document.hasFocus()`: it is
// `false` after a window switch, and after a Tab past the last element to the browser's own UI too
// (#338; the Firefox build of Playwright keeps it `true` there, the released one does not). The active element does: a window or tab that loses
// the focus keeps it, to give the focus back to it.

/**
 * Whether focus is no longer where `from`, the element that had it, is: `inside` is asked for the
 * active element of `from`'s own document or shadow root (outside a shadow tree, the active element
 * is its host).
 */
export function focusHasLeft(from: Element, inside: (node: Node) => boolean): boolean {
  const active = (from.getRootNode() as Document | ShadowRoot).activeElement;
  return active === null || !inside(active);
}

/**
 * For a `focusout` that names no target: calls `left` one task later when the focus went out of the
 * document (Tab past the last element, the page around a frame). Not for a window switch, a press
 * on something that takes no focus, a removed element or a script's `blur()`: those either keep the
 * active element or do not blur the window.
 */
export function onFocusLeftDocument(
  from: Element,
  inside: (node: Node) => boolean,
  left: () => void,
): void {
  const view = from.ownerDocument.defaultView;
  if (view === null) return;
  let blurred = false;
  // Every engine blurs the window right after the element, in the same task.
  const onWindowBlur = (event: FocusEvent): void => {
    if (event.target === view) blurred = true;
  };
  view.addEventListener("blur", onWindowBlur);
  setTimeout(() => {
    view.removeEventListener("blur", onWindowBlur);
    if (blurred && from.isConnected && focusHasLeft(from, inside)) left();
  }, 0);
}
