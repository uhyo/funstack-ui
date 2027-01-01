// No directive: a DOM helper with no React (conventions 7.1).
import type { RefObject } from "react";

/**
 * A `<label>` around a whole component is also around its popup, so the browser forwards a click on the
 * popup's text to the Trigger (an input of a Combobox), which would close or reopen the popup. The
 * user did not click the Trigger: that click is stopped here, before the browser acts on it and before any
 * listener of the Trigger hears it (conventions 3.9.2.5). Attached with the popup's element; returns the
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
    const trigger = triggerRef.current as HTMLButtonElement | null;
    // Only a labelable element has `labels`; a Trigger that is a link has none.
    if (view === null || !Array.from(trigger?.labels ?? []).some((l) => l.contains(popup))) return;
    const onNext = (event: Event): void => {
      // The browser forwards the click when its listeners have run. One before that is a script's.
      // Not by `eventPhase`, which Firefox resets later.
      if (click.currentTarget !== null || event.composedPath()[0] !== trigger) return;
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
