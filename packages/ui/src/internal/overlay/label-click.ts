// No directive: DOM helpers with no React (conventions 7.1).
import { listenInvokerPresses } from "./invokers.js";

/** The popup that was clicked in the running task. */
let clicked: Element | null = null;

/**
 * While a listbox popup is shown: `listenInvokerPresses`, and the clicks inside it are remembered
 * for {@link isForwardedFromPopup}. Returns the cleanup.
 */
export function listenListboxPresses(popup: HTMLElement): () => void {
  const onClick = () => {
    clicked = popup;
    // The browser forwards the click in the same task.
    setTimeout(() => {
      if (clicked === popup) clicked = null;
    }, 0);
  };
  const stopPresses = listenInvokerPresses(popup);
  popup.addEventListener("click", onClick, true);
  return () => {
    stopPresses();
    popup.removeEventListener("click", onClick, true);
  };
}

/**
 * Called in a `click` on a control: whether it is the one that the browser makes for a click inside
 * `popup`, because a `<label>` of the control is around both. The user did not click the control.
 */
export function isForwardedFromPopup(click: Event, popup: Element | null): boolean {
  if (popup === null || clicked !== popup) return false;
  const { labels } = click.target as HTMLInputElement | HTMLButtonElement;
  return Array.from(labels ?? []).some((label) => label.contains(popup));
}
