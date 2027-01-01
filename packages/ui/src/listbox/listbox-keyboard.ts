// The keyboard model of `Listbox.List` (design/components/listbox.md 5, design/collection.md
// 17.7). A plain factory, not a hook (it calls none): the Root calls it on every render. No
// directive: it builds a handler and touches the DOM only when a key is pressed (conventions 7.1).
import type { RefObject } from "react";
import { isPlainKey, resolveArrowKey } from "../internal/arrow-keys.js";
import { listMoveOf, navigateList } from "../internal/collection/list-navigation.js";
import { itemText } from "../internal/collection/use-collection-registry.js";
import type { CollectionRegistry } from "../internal/collection/use-collection-registry.js";
import type { RealFocus } from "../internal/collection/use-real-focus.js";
import { isComposingKey } from "../internal/escape-key.js";
import { isFromPopup } from "../internal/popup-boundary.js";
import { isTypingAhead, typeaheadMatch } from "../internal/typeahead.js";
import type { TypeaheadBuffer } from "../internal/typeahead.js";
import type { Orientation } from "../internal/types.js";

export interface ListboxKeyDownOptions {
  readonly multiple: boolean;
  readonly orientation: Orientation;
  readonly loop: boolean;
  readonly registry: CollectionRegistry;
  readonly focus: RealFocus;
  readonly typeahead: RefObject<TypeaheadBuffer>;
  /** A plain pick of the focused option (Space, Enter). */
  readonly pick: (value: string, event: Event) => void;
  /** A range gesture to `target`; `focused` is the option that had focus (`multiple`). */
  readonly range: (target: string, focused: string | null, event: Event) => void;
  /** Ctrl+A / Meta+A (`multiple`). */
  readonly selectAll: (event: Event) => void;
}

/** One printable character: a single code point (an astral character counts). */
function isPrintable(key: string): boolean {
  return [...key].length === 1;
}

/**
 * The List's `keydown`. Keys reach it from the focused option (or from the List itself while no
 * option is mounted). A consumer's `onKeyDown` on an Option runs first and opts a key out with
 * `preventDefault()` (conventions 3.10 rule 2). Escape is never handled (17.7).
 */
export function createListboxKeyDown({
  multiple,
  orientation,
  loop,
  registry,
  focus,
  typeahead,
  pick,
  range,
  selectAll,
}: ListboxKeyDownOptions): (event: KeyboardEvent) => void {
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
    const rtl = orientation === "horizontal" && getComputedStyle(list).direction === "rtl";
    const move = listMoveOf(key, resolveArrowKey(key, orientation, rtl));
    if (move !== null) {
      event.preventDefault();
      const sequence = registry.ordered();
      const index =
        current === null ? -1 : sequence.findIndex((item) => item.value === current.value);
      const target = sequence[navigateList(sequence.length, index, move, loop)];
      if (target === undefined) return;
      focus.focusItem(target);
      // Single selection ignores Shift (listbox.md 5).
      if (event.shiftKey && multiple) range(target.value, current?.value ?? null, event);
      return;
    }

    // A held key acts once, as a native checkbox, and is one character of a typeahead
    // (collection.md 17.6 rule 4).
    if (event.repeat && (key === " " || key === "Enter")) {
      event.preventDefault();
      return;
    }

    const buffer = typeahead.current;
    // Space belongs to a live typeahead buffer; otherwise it picks (17.7).
    if (isPrintable(key) && (key !== " " || isTypingAhead(buffer))) {
      event.preventDefault();
      const sequence = registry.ordered();
      const index =
        current === null ? -1 : sequence.findIndex((item) => item.value === current.value);
      const match = typeaheadMatch(
        buffer,
        key,
        sequence.map((item) => itemText(item).toLowerCase()),
        index,
      );
      // Typeahead moves focus and selects nothing.
      if (match !== null && match >= 0) focus.focusItem(sequence[match]!);
      return;
    }

    if (key === " " || key === "Enter") {
      // Enter does not submit an enclosing form; Space does not scroll the page.
      event.preventDefault();
      if (current === null) return;
      if (key === " " && event.shiftKey && multiple) {
        range(current.value, current.value, event);
        return;
      }
      pick(current.value, event);
    }
  };
}
