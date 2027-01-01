"use client";
import type { RefObject } from "react";
import { isComposingKey } from "../internal/escape-key.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import type { PopoverRootValue } from "../internal/overlay/use-overlay-root.js";
import { findTypeahead, isTypingAhead, pushTypeahead } from "../internal/typeahead.js";
import type { TypeaheadBuffer } from "../internal/typeahead.js";
import type { ListMove } from "../internal/collection/list-navigation.js";
import { itemText } from "../internal/collection/use-collection-registry.js";
import type { CollectionItem } from "../internal/collection/use-collection-registry.js";
import {
  enabledSequence,
  enabledValue,
  navigateVirtual,
  scrollActiveIntoView,
} from "../internal/collection/use-virtual-focus.js";
import type {
  PendingEdge,
  VirtualFocus,
  VirtualFocusRegistry,
} from "../internal/collection/use-virtual-focus.js";

export interface MultiSelectKeyboardOptions {
  /** The Root's `disabled`, `readOnly` and `loop`. */
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly loop: boolean;
  readonly popover: Pick<PopoverRootValue, "popupRef" | "requestOpen" | "requestClose">;
  readonly registry: VirtualFocusRegistry;
  readonly active: Pick<VirtualFocus, "activeRef" | "setActive" | "pendingEdgeRef">;
  /** The typeahead buffer (a ref of the Root). */
  readonly typeahead: RefObject<TypeaheadBuffer>;
  /** The initial active option of an open: the first selected one, else `fallback` (B.8). */
  readonly selectedEdge: (fallback: "first" | "last") => PendingEdge;
  /** A pick (B.5). */
  readonly toggle: (optionValue: string, event: Event) => void;
}

/** The keys that move the active option without an arrow (B.8). */
const KEY_MOVES: Readonly<Record<string, ListMove>> = {
  Home: "first",
  End: "last",
  PageDown: "page-next",
  PageUp: "page-prev",
};

/** One printable character: a single code point (an astral character counts). */
function isPrintable(key: string): boolean {
  return [...key].length === 1;
}

/** What typeahead matches: each option's `label`, else its text content (B.8). */
function typeaheadTexts(enabled: readonly CollectionItem[]): string[] {
  return enabled.map((option) => itemText(option).trim().toLowerCase());
}

/**
 * The keyboard model of `MultiSelect.Trigger` (design/components/multi-select.md B.8), the
 * select-only counterpart of `combobox/combobox-keyboard.ts`. A plain factory, not a hook (it
 * calls none): the Root calls it on every render. DOM focus stays on the Trigger; the options
 * are virtual focus. "Open" is judged against the popup's `:popover-open`.
 */
export function createMultiSelectKeyDown({
  disabled,
  readOnly,
  loop,
  popover,
  registry,
  active,
  typeahead,
  selectedEdge,
  toggle,
}: MultiSelectKeyboardOptions): (event: KeyboardEvent) => void {
  const { activeRef, setActive, pendingEdgeRef } = active;

  const enabledOptions = (): CollectionItem[] => enabledSequence(registry);

  const activate = (target: CollectionItem | undefined): void => {
    if (target === undefined) return;
    // The user moved: an edge armed for the open (still loading) must not replace this.
    pendingEdgeRef.current = null;
    setActive(target.value);
    scrollActiveIntoView(target);
  };

  // The arrows, Home / End and PageUp / PageDown over the enabled options (17.3 rule 5).
  const move = (to: ListMove): void => {
    activate(navigateVirtual(enabledOptions(), activeRef.current, to, loop));
  };

  const activeEnabled = (): string | null => enabledValue(registry, activeRef.current);

  const open = (event: Event, edge: PendingEdge): void => {
    pendingEdgeRef.current = edge;
    popover.requestOpen(event, "activate");
  };

  return (event: KeyboardEvent): void => {
    if (disabled || event.ctrlKey || event.metaKey) return;
    if (isComposingKey(event)) return;
    const isOpen = isPopoverOpen(popover.popupRef.current);
    const key = event.key;
    // Read-only (conventions 3.6.1 rule 8): nothing opens, moves or toggles. A popup a controlled
    // parent keeps open can still be closed: Alt+ArrowUp here, Escape by the platform (the auto
    // popover's close watcher, as always). Every other key is left alone, not prevented.
    if (readOnly) {
      if (key === "ArrowUp" && event.altKey && isOpen) {
        event.preventDefault();
        popover.requestClose(event, "activate");
      }
      return;
    }
    // A held key acts once (conventions 3.9.20): the Enter that opened the listbox picks nothing.
    if (event.repeat && (key === "Enter" || key === " ")) {
      event.preventDefault();
      return;
    }
    const buffer = typeahead.current;
    // Space belongs to a live typeahead buffer; otherwise it opens or toggles (B.8).
    const typeaheadKey =
      !event.altKey && isPrintable(key) && (key !== " " || isTypingAhead(buffer));

    if (!isOpen) {
      if (typeaheadKey) {
        event.preventDefault();
        pushTypeahead(buffer, key);
        // The match is taken once the options are there (they mount with the open).
        open(event, (enabled) => {
          const index = findTypeahead(buffer, typeaheadTexts(enabled), -1);
          return index < 0 ? null : enabled[index]!.value;
        });
        return;
      }
      switch (key) {
        case "Enter":
        case " ":
        case "ArrowDown":
          event.preventDefault();
          open(event, selectedEdge("first"));
          return;
        case "ArrowUp":
          event.preventDefault();
          // Alt+ArrowUp closes; with the listbox closed there is nothing to do.
          if (!event.altKey) open(event, selectedEdge("last"));
          return;
        case "Home":
          event.preventDefault();
          open(event, "first");
          return;
        case "End":
          event.preventDefault();
          open(event, "last");
          return;
        default:
          return;
      }
    }

    if (typeaheadKey) {
      event.preventDefault();
      pushTypeahead(buffer, key);
      const enabled = enabledOptions();
      const current = enabled.findIndex((option) => option.value === activeRef.current);
      const index = findTypeahead(buffer, typeaheadTexts(enabled), current);
      if (index >= 0) activate(enabled[index]);
      return;
    }
    switch (key) {
      case "ArrowDown":
        event.preventDefault();
        if (!event.altKey) move("next");
        return;
      case "ArrowUp":
        event.preventDefault();
        // A pick toggles and never closes: Alt+ArrowUp only closes (B.4).
        if (event.altKey) popover.requestClose(event, "activate");
        else move("prev");
        return;
      case "Home":
      case "End":
      case "PageDown":
      case "PageUp":
        event.preventDefault();
        move(KEY_MOVES[key]!);
        return;
      case "Enter":
      case " ": {
        event.preventDefault();
        const current = activeEnabled();
        if (current !== null) toggle(current, event);
        return;
      }
      default:
        // Escape is the platform's (the auto popover's close watcher); Tab moves focus on and
        // the leave rule closes the listbox without toggling anything (B.8).
        return;
    }
  };
}
