// A held Enter or Space across the opening or closing of a popup (conventions 3.9.20). No
// directive: DOM listeners only (conventions 7.1).
import { isComposingKey } from "../escape-key.js";
import { isShown } from "./press-during-transition.js";

/**
 * The popups inside which the Enter or Space that is down was pressed, also once they have closed.
 * By element, not in the closure below: a Popup whose merged ref changes listens anew.
 */
const pressedInside = new WeakSet<HTMLElement>();

/**
 * Cancels the repeats of an Enter or Space that was pressed on the other side of `popup`'s opening
 * or closing: pressed before the popup took the focus, and now repeating inside it, or pressed
 * inside, and now repeating where the focus went when it closed. The key was not pressed for the
 * control that has the focus now, whatever that is (a button, a field that submits its form, a
 * link). A key pressed and held in the open popup repeats as the browser does it. In both modes.
 * Only an event with `repeat` is cancelled, so a `keyup` that is lost (the window loses focus)
 * leaves nothing behind: the next press is no repeat. A key of an IME composition is left alone.
 * Returns the cleanup.
 */
export function cancelRepeatsAcross(popup: HTMLElement): () => void {
  const doc = popup.ownerDocument;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const inside = isShown(popup) && event.composedPath().includes(popup);
    if (!event.repeat) {
      if (inside) pressedInside.add(popup);
      else pressedInside.delete(popup);
    } else if (
      !isComposingKey(event) &&
      (isShown(popup) ? inside && !pressedInside.has(popup) : pressedInside.has(popup))
    ) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    pressedInside.delete(popup);
    if (!isShown(popup)) stop();
  };
  // Capture on the document: before the handlers of the control. Adding them again is a no-op.
  const start = (): void => {
    doc.addEventListener("keydown", onKeyDown, true);
    doc.addEventListener("keyup", onKeyUp, true);
  };
  const stop = (): void => {
    doc.removeEventListener("keydown", onKeyDown, true);
    doc.removeEventListener("keyup", onKeyUp, true);
  };
  // The `beforetoggle`, not the `toggle`: it comes before the show or hide moves the focus.
  const onBeforeToggle = (event: Event): void => {
    if (event.target !== popup) return;
    if ((event as ToggleEvent).newState === "open") {
      // A key still down since this popup was open before was not pressed for this opening.
      pressedInside.delete(popup);
      start();
    } else if (!pressedInside.has(popup)) {
      stop();
    }
  };

  popup.addEventListener("beforetoggle", onBeforeToggle);
  if (isShown(popup)) start();
  return () => {
    popup.removeEventListener("beforetoggle", onBeforeToggle);
    stop();
  };
}
