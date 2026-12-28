// No directive: pure DOM reads and arithmetic (conventions 7.1).
//
// What the removable tags of the library share (design/components/tag-group.md 6 and 10,
// combobox.md 15.6 and 15.7): `TagGroup.Tag` and the chips of `Combobox.Root selectionMode="multiple"`.
import { isPopupElement } from "./popup-boundary.js";

/**
 * The text a tag shows, for the removal announcement (tag-group.md 6, combobox.md 15.7): its
 * text nodes, whitespace collapsed and trimmed, skipping every `[aria-hidden="true"]` subtree and
 * every element `skip` names (the tag's remove button), so a "×" in the button or in an
 * `aria-hidden` span is not read as part of the label, and every popup in the tag, which may be
 * closed (collection.md 17.12). `textContent` would include them all.
 */
export function tagText(tag: Element, skip: (element: Element) => boolean): string {
  let text = "";
  const walk = (node: Node): void => {
    for (let child = node.firstChild; child !== null; child = child.nextSibling) {
      if (child.nodeType === 3) {
        text += child.nodeValue ?? "";
      } else if (child.nodeType === 1) {
        const element = child as Element;
        if (element.getAttribute("aria-hidden") === "true" || skip(element)) continue;
        if (isPopupElement(element)) continue;
        walk(element);
      }
    }
  };
  walk(tag);
  return text.replace(/\s+/g, " ").trim();
}

/**
 * The default removal announcement (conventions 11; combobox.md 15.7, tag-group.md 6): English,
 * `"bug removed"`, `"bug, docs removed"`. Always overridable through `announceRemoved`.
 */
export function defaultRemovedAnnouncement(labels: readonly string[]): string {
  return `${labels.join(", ")} removed`;
}

/**
 * Where focus goes when the item at `index` of `sequence` is removed while it holds focus
 * (design/collection.md 17.5 rule 1, tag-group.md 5, combobox.md 15.6): the candidates in order
 * of preference, the next items first, then the previous ones nearest first. The caller takes
 * the first that can take focus, else its fallback (the container, the List, the Input).
 */
export function removalCandidates<T>(sequence: readonly T[], index: number): T[] {
  return [...sequence.slice(index + 1), ...sequence.slice(0, Math.max(index, 0)).reverse()];
}
