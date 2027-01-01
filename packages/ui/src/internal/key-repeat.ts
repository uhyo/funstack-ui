// No directive: a DOM helper (conventions 7.1).
import { isEditableTarget } from "./editable-target.js";
import { isComposingKey } from "./escape-key.js";

/**
 * The `keydown` handler of an overlay's Trigger or Close: cancels the repeats of a held Enter or
 * Space, so they activate nothing (conventions 3.9.20). The key was pressed for the element that had
 * the focus then, and an overlay that opens or closes moves the focus under it. A Space held on this
 * element itself still clicks at its release, and in a text field the repeats are the user's text.
 * Returns whether `event` was cancelled.
 */
export function cancelKeyRepeat(event: {
  readonly key: string;
  readonly repeat: boolean;
  readonly target: EventTarget | null;
  preventDefault(): void;
}): boolean {
  if (!event.repeat || (event.key !== "Enter" && event.key !== " ")) return false;
  if (isEditableTarget(event.target)) return false;
  event.preventDefault();
  return true;
}

/**
 * For code that moves the focus while a key may be down (conventions 3.9.20): the repeats of an
 * Enter or Space that is held activate nothing until it is released or another key is pressed.
 * With no key down, the next key press ends it.
 */
export function cancelRestOfPress(doc: Document): void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!event.repeat) stop();
    else if ((event.key === "Enter" || event.key === " ") && !isComposingKey(event)) {
      event.preventDefault();
    }
  };
  // Not the release of another key (a Shift): the held one goes on repeating.
  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.key === "Enter" || event.key === " ") stop();
  };
  const stop = (): void => {
    doc.removeEventListener("keydown", onKeyDown, true);
    doc.removeEventListener("keyup", onKeyUp, true);
  };
  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("keyup", onKeyUp, true);
}
