// No directive: a DOM helper with no React (conventions 7.1).
import type { RefObject } from "react";

/** The `triggerRef` of the popup that a control next to the Trigger belongs to. */
const owners = new WeakMap<Element, RefObject<HTMLElement | null>>();

/**
 * `element` is another control of the component whose Trigger is in `triggerRef` (a Combobox's Clear): a click that
 * a `<label>` forwards to it is stopped too.
 */
export function belongsToPopup(element: Element, triggerRef: RefObject<HTMLElement | null>): void {
  owners.set(element, triggerRef);
}

/**
 * A `<label>` around a whole component is also around its popup, so the browser forwards a click on the
 * popup's text to the component's first control: the Trigger (an input of a Combobox), which would close or reopen the
 * popup, or a Clear, which would drop the value. The user did not click it: that click is stopped here, before the browser acts on it and before any
 * listener of the control hears it (conventions 3.9.2.5). Attached with the popup's element; returns the
 * cleanup.
 */
export function stopLabelClicks(
  popup: HTMLElement,
  triggerRef: RefObject<HTMLElement | null>,
): () => void {
  let disarm: (() => void) | undefined;
  const onClick = (click: Event): void => {
    disarm?.();
    const view = popup.ownerDocument.defaultView;
    const control = popup.closest("label")?.control ?? null;
    if (view === null || control === null) return;
    if (control !== triggerRef.current && owners.get(control) !== triggerRef) return;
    const onNext = (event: Event): void => {
      // The browser forwards the click when its listeners have run. One before that is a script's.
      // Not by `eventPhase`, which Firefox resets later.
      if (click.currentTarget !== null || event.composedPath()[0] !== control) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    view.addEventListener("click", onNext, true);
    // It comes in the same task.
    const timer = setTimeout(() => disarm?.(), 0);
    disarm = () => {
      disarm = undefined;
      clearTimeout(timer);
      view.removeEventListener("click", onNext, true);
    };
  };
  popup.addEventListener("click", onClick, true);
  // An armed one stays: the click that removes the popup is forwarded after that.
  return () => popup.removeEventListener("click", onClick, true);
}
