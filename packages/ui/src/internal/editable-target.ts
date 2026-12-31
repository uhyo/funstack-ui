// No directive: a DOM helper (conventions 7.1).

/** `<input>` types that take no text. */
const NON_TEXT_INPUTS = new Set([
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "range",
  "color",
  "file",
  "image",
  "hidden",
]);

/**
 * Whether the user edits text in `target`: a
 * text-taking `<input>`, a `<textarea>`, or editable content. Its keys and its
 * context menu (context-menu.md 2.3) are the browser's.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (target === null || (target as Node).nodeType !== 1) return false;
  const element = target as HTMLElement;
  if (element.closest("textarea") !== null) return true;
  const input = element.closest("input");
  if (input !== null && !NON_TEXT_INPUTS.has(input.type)) return true;
  // `isContentEditable` where implemented (every engine; not jsdom).
  if (typeof element.isContentEditable === "boolean") return element.isContentEditable;
  return element.closest('[contenteditable]:not([contenteditable="false"])') !== null;
}
