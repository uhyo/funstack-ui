"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { isComposingKey } from "../internal/escape-key.js";
import { sortByDocumentOrder } from "../internal/dom-order.js";
import { chipText } from "./chip-text.js";
import type { ComboboxChipEntry } from "./combobox-context.js";

// The chips of `Combobox.Root multiple` (design/components/combobox.md 15.1, 15.6, 15.7): the
// registry of mounted chips and their `ChipRemove` elements, the focus repair when a focused chip
// unmounts, and the keys of a focused chip.

/** A mounted chip, in document order (`orderedChips`). */
export interface OrderedChip {
  readonly value: string;
  readonly element: HTMLElement;
}

export interface ComboboxChips {
  readonly registerChip: (value: string, entry: ComboboxChipEntry) => () => void;
  readonly registerRemove: (element: Element) => () => void;
  /** The mounted chips in document order. Reads the DOM: handlers and effects only. */
  readonly orderedChips: () => OrderedChip[];
  /**
   * The name a removal announces (design 15.7): the Chip's `label`, else `cached` (the label
   * cache's entry), else the chip's text without its `ChipRemove`, else the value. Read before the
   * optimistic render unmounts the chip.
   */
  readonly announcedName: (value: string, cached: string | undefined) => string;
}

/**
 * The chip registry. Its layout effect moves focus when a focused chip unmounted by anything but
 * its own keys (a rolled-back addition, a controlled parent dropping the value, a reset): the
 * next chip, else the previous one, else the Input, as Backspace and Delete on a chip move it
 * (design 15.6). Call it where the Root's layout effects want it: after the children's effects,
 * so a chip that only re-registered (a new `label`) is still connected.
 */
export function useComboboxChips(inputRef: RefObject<HTMLInputElement | null>): ComboboxChips {
  const [chipRegistry] = useState(() => new Map<string, ComboboxChipEntry>());
  /** The mounted `ChipRemove` elements: left out of a chip's announced text (design 15.7). */
  const [chipRemoves] = useState(() => new Set<Element>());
  const registerRemove = useCallback(
    (element: Element) => {
      chipRemoves.add(element);
      return () => {
        chipRemoves.delete(element);
      };
    },
    [chipRemoves],
  );
  const orderedChips = useCallback(
    (): OrderedChip[] =>
      sortByDocumentOrder(
        [...chipRegistry]
          .filter(([, entry]) => entry.element.isConnected)
          .map(([chipValue, entry]) => ({ value: chipValue, element: entry.element })),
        (chip) => chip.element,
      ),
    [chipRegistry],
  );
  /**
   * A chip that held focus as its registration ended (design 15.6): the element, and the chips
   * that may take focus over, next ones first, then the previous ones nearest first.
   */
  const focusedChipGone = useRef<{
    element: HTMLElement;
    candidates: readonly string[];
  } | null>(null);
  const registerChip = useCallback(
    (chipValue: string, entry: ComboboxChipEntry) => {
      chipRegistry.set(chipValue, entry);
      return () => {
        // A layout cleanup runs before React removes the host node, so focus is still there.
        const element = entry.element;
        if (element.contains(element.ownerDocument.activeElement)) {
          const chips = orderedChips();
          const index = chips.findIndex((chip) => chip.element === element);
          if (index >= 0) {
            const record = {
              element,
              candidates: [...chips.slice(index + 1), ...chips.slice(0, index).reverse()].map(
                (chip) => chip.value,
              ),
            };
            focusedChipGone.current = record;
            // Good for this commit only: the layout effect below runs before microtasks
            // when the Root commits too. A cleanup in a commit without the Root (a `label` from
            // state below it, a boundary inside it toggled from below) must not leave a record
            // that a later Root commit acts on, pulling focus back from wherever it went.
            queueMicrotask(() => {
              if (focusedChipGone.current === record) focusedChipGone.current = null;
            });
          }
        }
        if (chipRegistry.get(chipValue) === entry) chipRegistry.delete(chipValue);
      };
    },
    [chipRegistry, orderedChips],
  );
  useLayoutEffect(() => {
    const gone = focusedChipGone.current;
    if (gone === null) return;
    focusedChipGone.current = null;
    if (gone.element.isConnected) return;
    const doc = gone.element.ownerDocument;
    const active = doc.activeElement;
    if (active !== null && active !== doc.body) return;
    for (const candidate of gone.candidates) {
      const element = chipRegistry.get(candidate)?.element;
      if (element !== undefined && element.isConnected) {
        element.focus();
        return;
      }
    }
    inputRef.current?.focus();
  });

  const announcedName = (chipValue: string, cached: string | undefined): string => {
    const entry = chipRegistry.get(chipValue);
    const text = entry === undefined ? "" : chipText(entry.element, (el) => chipRemoves.has(el));
    return entry?.label ?? cached ?? (text !== "" ? text : chipValue);
  };

  return { registerChip, registerRemove, orderedChips, announcedName };
}

export interface ChipKeyDownOptions {
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly multiple: boolean;
  readonly orderedChips: () => OrderedChip[];
  readonly focusInput: () => void;
  /** Removes one value outside the listbox and announces it. */
  readonly removeValue: (value: string, event: Event) => void;
}

/** The keys of a focused chip (design 15.6). Built every render; reads the DOM per key. */
export function createChipKeyDown({
  disabled,
  readOnly,
  multiple,
  orderedChips,
  focusInput,
  removeValue,
}: ChipKeyDownOptions): (event: KeyboardEvent) => void {
  return (event) => {
    if (disabled || !multiple) return;
    // Read-only (conventions 3.6.1 rule 3): the chip keys still move focus; Backspace and Delete
    // remove nothing (and move nothing).
    if (readOnly && (event.key === "Backspace" || event.key === "Delete")) return;
    const chips = orderedChips();
    const index = chips.findIndex((chip) => chip.element === event.target);
    if (index < 0) return;
    // AltGr is reported as Ctrl+Alt on Windows: a character typed with it is still a character.
    const modified = (event.ctrlKey || event.metaKey) && !event.getModifierState?.("AltGraph");
    // A printable key types into the Input: focused in the `keydown`, the character lands there
    // (an astral character is one code point, two code units). An IME start (`"Process"`,
    // keyCode 229) hands over the same way, so the composition runs in the Input. Space does
    // nothing (a chip has no action of its own).
    if (isComposingKey(event)) {
      focusInput();
      return;
    }
    if ([...event.key].length === 1 && event.key !== " ") {
      if (!modified) focusInput();
      return;
    }
    if (modified) return;
    const element = chips[index]!.element;
    const rtl = element.ownerDocument.defaultView?.getComputedStyle(element).direction === "rtl";
    const focusChip = (i: number): void => {
      chips[i]?.element.focus();
    };
    switch (event.key) {
      case rtl ? "ArrowRight" : "ArrowLeft":
        event.preventDefault();
        if (index > 0) focusChip(index - 1);
        return;
      case rtl ? "ArrowLeft" : "ArrowRight":
        event.preventDefault();
        if (index < chips.length - 1) focusChip(index + 1);
        else focusInput();
        return;
      case "Home":
        event.preventDefault();
        focusChip(0);
        return;
      case "End":
        event.preventDefault();
        focusChip(chips.length - 1);
        return;
      case "Backspace":
      case "Delete": {
        event.preventDefault();
        // Focus moves before the dispatch: the next chip, else the previous one, else the Input.
        const target = chips[index + 1] ?? chips[index - 1];
        if (target !== undefined) target.element.focus();
        else focusInput();
        removeValue(chips[index]!.value, event);
        return;
      }
      case "Escape":
        // Prevented: the close request of an enclosing Dialog or Popover is not run.
        event.preventDefault();
        focusInput();
        return;
    }
    // Enter and the rest: nothing.
  };
}
