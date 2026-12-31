// No directive: a DOM helper (conventions 7.1).

/**
 * The `keydown` handler of an overlay's Trigger or Close: cancels the repeats of a held Enter or
 * Space, so they activate nothing (conventions 3.9.20). The key was pressed for the element that had
 * the focus then, and an overlay that opens or closes moves the focus under it. A Space held on this
 * element itself still clicks at its release. Returns whether `event` was cancelled.
 */
export function cancelKeyRepeat(event: {
  readonly key: string;
  readonly repeat: boolean;
  preventDefault(): void;
}): boolean {
  if (!event.repeat || (event.key !== "Enter" && event.key !== " ")) return false;
  event.preventDefault();
  return true;
}
