// The keyboard model of `Tree.List` (design/components/tree.md 5, design/collection.md 17.7). A
// plain factory, not a hook (it calls none): the Root calls it on every render. No directive: it
// builds a handler and touches the DOM only when a key is pressed (conventions 7.1).
import type { RefObject } from "react";
import { isPlainKey, resolveArrowKey } from "../internal/arrow-keys.js";
import { listMoveOf } from "../internal/collection/list-navigation.js";
import { navigateTree, treeSiblings } from "../internal/collection/tree-navigation.js";
import type {
  CollectionItem,
  CollectionRegistry,
} from "../internal/collection/use-collection-registry.js";
import type { RealFocus } from "../internal/collection/use-real-focus.js";
import { isComposingKey } from "../internal/escape-key.js";
import { isFromPopup } from "../internal/popup-boundary.js";
import { tagText } from "../internal/tag-removal.js";
import { isTypingAhead, typeaheadMatch } from "../internal/typeahead.js";
import type { TypeaheadBuffer } from "../internal/typeahead.js";
import type { TreeItemEntry, TreeSelectionMode } from "./tree-context.js";

export interface TreeKeyDownOptions {
  readonly selectionMode: TreeSelectionMode;
  readonly loop: boolean;
  readonly registry: CollectionRegistry;
  readonly focus: RealFocus;
  readonly typeahead: RefObject<TypeaheadBuffer>;
  /** The branch is open in the optimistic set (tree.md 5: the arrows read the optimistic state). */
  readonly isOpen: (value: string) => boolean;
  /** The user may open or close this branch: enabled, and the Root is not disabled (tree.md 3). */
  readonly canToggle: (value: string) => boolean;
  /** One open dispatch: `values` opened (`open`) or closed. */
  readonly setOpen: (values: readonly string[], open: boolean, event: Event) => void;
  /** The row's own action of a Row that is not a link: open / close or pick (tree.md 5). */
  readonly activate: (value: string, event: Event) => void;
  /** A range gesture to `target`; `focused` is the item that had focus (`"multiple"`). */
  readonly range: (target: string, focused: string | null, event: Event) => void;
  /** Ctrl+A / Meta+A (`"multiple"`). */
  readonly selectAll: (event: Event) => void;
}

/** One printable character: a single code point (an astral character counts). */
function isPrintable(key: string): boolean {
  return [...key].length === 1;
}

/** A Row rendered as a link (tree.md 7): the browser owns its activation. */
export function isLinkRow(element: Element): boolean {
  return element.matches("a[href], area[href]");
}

const isBranch = (item: CollectionItem, registry: CollectionRegistry): boolean =>
  (registry.items.get(item.value) as TreeItemEntry | undefined)?.branch === true;

/**
 * An item's typeahead text (collection.md 17.2 rule 4): its `label`, else the Row's text without
 * `aria-hidden` content (the `Tree.Indicator`'s chevron is not part of the name; tree.md 10).
 */
export function treeItemText(item: Pick<CollectionItem, "element" | "label">): string {
  return item.label ?? tagText(item.element, () => false);
}

/**
 * The List's `keydown`. Keys reach it from the focused Row (or from the List itself while no item
 * is mounted). A consumer's `onKeyDown` on a Row runs first and opts a key out with
 * `preventDefault()` (conventions 3.10 rule 2). Escape is never handled (17.7).
 */
export function createTreeKeyDown({
  selectionMode,
  loop,
  registry,
  focus,
  typeahead,
  isOpen,
  canToggle,
  setOpen,
  activate,
  range,
  selectAll,
}: TreeKeyDownOptions): (event: KeyboardEvent) => void {
  const multiple = selectionMode === "multiple";
  return (event) => {
    if (event.defaultPrevented || isComposingKey(event)) return;
    const { key } = event;
    const list = focus.containerRef.current;
    // A key pressed in a popup inside an item is the popup's (collection.md 17.12).
    if (list === null || isFromPopup(list, event)) return;

    // Ctrl+A / Meta+A: the one modified key a collection takes, in multiple mode only (17.7).
    if (
      (key === "a" || key === "A") &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey
    ) {
      if (!multiple) return;
      event.preventDefault();
      selectAll(event);
      return;
    }
    if (!isPlainKey(event)) return;

    const current = focus.itemOf(event.target);
    const sequence = (): readonly CollectionItem[] => registry.ordered();
    const indexIn = (items: readonly CollectionItem[]): number =>
      current === null ? -1 : items.findIndex((item) => item.value === current.value);

    const move = listMoveOf(key, resolveArrowKey(key, "vertical", false));
    if (move !== null) {
      event.preventDefault();
      const items = sequence();
      const target = items[navigateTree(items, indexIn(items), move, loop)];
      if (target === undefined) return;
      focus.focusItem(target);
      // Only multiple selection takes Shift (17.6 rule 5).
      if (event.shiftKey && multiple) range(target.value, current?.value ?? null, event);
      return;
    }

    if (key === "ArrowRight" || key === "ArrowLeft") {
      event.preventDefault();
      if (current === null) return;
      const rtl = getComputedStyle(list).direction === "rtl";
      const forward = (key === "ArrowRight") !== rtl;
      const branch = isBranch(current, registry);
      const open = branch && isOpen(current.value);
      if (forward) {
        // Closed branch: open it. Open branch with a mounted child: to the first child.
        if (branch && !open) {
          if (canToggle(current.value)) setOpen([current.value], true, event);
          return;
        }
        if (!open) return;
        const items = sequence();
        const child = items[navigateTree(items, indexIn(items), "first-child", loop)];
        if (child !== undefined) focus.focusItem(child);
        return;
      }
      // Open branch that may close: close it. Otherwise to the parent (none at the top level).
      if (open && canToggle(current.value)) {
        setOpen([current.value], false, event);
        return;
      }
      const items = sequence();
      const parent = items[navigateTree(items, indexIn(items), "parent", loop)];
      if (parent !== undefined) focus.focusItem(parent);
      return;
    }

    // `*`: open every closed, enabled sibling branch, in one dispatch (tree.md 5). Not typeahead.
    if (key === "*") {
      event.preventDefault();
      if (current === null) return;
      const items = sequence();
      const closed = treeSiblings(items, indexIn(items))
        .filter((item) => isBranch(item, registry) && !isOpen(item.value) && canToggle(item.value))
        .map((item) => item.value);
      if (closed.length > 0) setOpen(closed, true, event);
      return;
    }

    // A held key acts once, as a native checkbox, and is one character of a typeahead
    // (collection.md 17.6 rule 4). Not the Enter of a link Row, which is the browser's.
    if (
      event.repeat &&
      (key === " " || (key === "Enter" && !(current !== null && isLinkRow(current.element))))
    ) {
      event.preventDefault();
      return;
    }

    const buffer = typeahead.current;
    // Space belongs to a live typeahead buffer; otherwise it is the row's own action (17.7).
    if (isPrintable(key) && (key !== " " || isTypingAhead(buffer))) {
      event.preventDefault();
      const items = sequence();
      const match = typeaheadMatch(
        buffer,
        key,
        items.map((item) => treeItemText(item).toLowerCase()),
        indexIn(items),
      );
      // Typeahead moves focus and selects nothing.
      if (match !== null && match >= 0) focus.focusItem(items[match]!);
      return;
    }

    if (key === " " || key === "Enter") {
      if (current === null) {
        event.preventDefault();
        return;
      }
      if (isLinkRow(current.element)) {
        // A link Row: Enter is the browser's (it follows the link); Space clicks it (tree.md 7).
        if (key === "Enter") return;
        event.preventDefault();
        current.element.click();
        return;
      }
      // Enter does not submit an enclosing form; Space does not scroll the page.
      event.preventDefault();
      if (key === " " && event.shiftKey && multiple) {
        range(current.value, current.value, event);
        return;
      }
      activate(current.value, event);
    }
  };
}
