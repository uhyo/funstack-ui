"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { navigateList } from "./list-navigation.js";
import type { ListMove } from "./list-navigation.js";
import type { CollectionItem, CollectionRegistry } from "./use-collection-registry.js";

// The virtual-focus strategy of design/collection.md 17.4, beside `use-real-focus.ts`: DOM focus
// stays on the input or the trigger, the active option is urgent state that
// `aria-activedescendant` names. Combobox and MultiSelect (combobox.md 6.5, multi-select.md B.8).

/**
 * Where the active option goes once an open has options: the first or last enabled one
 * (ArrowDown / ArrowUp while closed), or what a resolver picks from the enabled options in
 * document order (MultiSelect: the first selected one, a typeahead match; `null`: none).
 */
export type PendingEdge =
  | "first"
  | "last"
  | ((enabled: readonly CollectionItem[]) => string | null);

/** What the strategy reads of the registry. */
export type VirtualFocusRegistry = Pick<CollectionRegistry, "items" | "ordered">;

export interface VirtualFocusOptions {
  /** The Root's popover (`PopoverRootValue`): its shown (deferred) open state and the intent. */
  readonly popover: { readonly deferred: boolean; readonly intended: () => boolean };
  readonly registry: VirtualFocusRegistry;
  /**
   * `autoHighlight`: which of the enabled options (at least one, in document order) becomes active
   * by itself, or `null` for none. Asked once per open and once per edit, when the results for
   * it are there. `null`: the feature is off.
   */
  readonly autoTarget: ((enabled: readonly CollectionItem[]) => string | null) | null;
  /**
   * The options shown are not (all) the ones for the text: older results, or a `Status` in the
   * List. Nothing is auto-highlighted until they are. Read in the layout effect, as `loading`.
   */
  readonly unsettled?: () => boolean;
  /**
   * Whether the List is loading (a `Status` is mounted inside it): the pending edge waits until
   * it settles (MultiSelect, multi-select.md B.8). Read in the layout effect, so it must see a
   * Status that registered in the same commit (a ref count, not render state). Default: never
   * loading, the edge is taken as soon as an enabled option is mounted (Combobox).
   */
  readonly loading?: () => boolean;
}

export interface VirtualFocus {
  /** The value of the option `aria-activedescendant` points at, or `null` (urgent state). */
  readonly activeValue: string | null;
  /** The same, for handlers: written together with the state. */
  readonly activeRef: RefObject<string | null>;
  readonly setActive: (next: string | null) => void;
  /**
   * The active option is the one `autoTarget` chose. Any `setActive`, also with the same option,
   * ends that: the user has reached it.
   */
  readonly autoActiveRef: RefObject<boolean>;
  /** The edge to activate once the open has options (ArrowDown / ArrowUp while closed). */
  readonly pendingEdgeRef: RefObject<PendingEdge | null>;
  /**
   * `autoTarget` is asked once per open and once per edit, when the results for it settle.
   * Home / End / Left / Right clear the active option without re-arming it, so the caret keys
   * really return visual focus to the input.
   */
  readonly autoArmedRef: RefObject<boolean>;
}

/**
 * The navigation sequence of virtual focus: the registered options in document order without the
 * disabled ones, which the arrow keys skip in a popup (listbox.md 5, unlike 17.3 rule 4).
 */
export function enabledSequence(registry: VirtualFocusRegistry): CollectionItem[] {
  return registry.ordered().filter((item) => !item.disabled);
}

/** `value` when it names a mounted, enabled option; else `null` (what Enter acts on). */
export function enabledValue(registry: VirtualFocusRegistry, value: string | null): string | null {
  if (value === null) return null;
  const entry = registry.items.get(value);
  return entry !== undefined && !entry.disabled ? value : null;
}

/**
 * The option a move reaches from the active one over the enabled sequence (17.3 rule 5, the list
 * shape's function): `undefined` with no enabled option.
 */
export function navigateVirtual(
  enabled: readonly CollectionItem[],
  active: string | null,
  move: ListMove,
  loop: boolean,
): CollectionItem | undefined {
  const index = enabled.findIndex((item) => item.value === active);
  return enabled[navigateList(enabled.length, index, move, loop)];
}

/** Brings an option made active into view: the smallest scroll (17.4 rule 5's `nearest`). */
export function scrollActiveIntoView(item: CollectionItem): void {
  if (typeof item.element.scrollIntoView === "function") {
    item.element.scrollIntoView({ block: "nearest" });
  }
}

/**
 * The active option of a listbox with virtual focus, Combobox or MultiSelect
 * (design/components/combobox.md 2 and 6.5; multi-select.md B.8): urgent virtual focus,
 * revalidated against the mounted options in a layout effect after every commit.
 */
export function useVirtualFocus({
  popover,
  registry,
  autoTarget,
  unsettled,
  loading,
}: VirtualFocusOptions): VirtualFocus {
  const [activeValue, setActiveValue] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const autoActiveRef = useRef(false);
  const setActive = useCallback((next: string | null) => {
    activeRef.current = next;
    autoActiveRef.current = false;
    setActiveValue(next);
  }, []);
  const pendingEdgeRef = useRef<PendingEdge | null>(null);
  const autoArmedRef = useRef(true);

  // Revalidation (combobox.md 6.5): urgent, in a layout effect after every commit; never
  // dispatches. The document order is read only when an edge or the auto highlight needs it: a
  // commit that keeps the active option (each keystroke of a search) costs one lookup.
  useLayoutEffect(() => {
    const current = activeRef.current;
    if (!popover.deferred) {
      // Keep the edge of an open that is on its way (the optimistic commit comes first).
      if (!popover.intended()) {
        pendingEdgeRef.current = null;
        autoArmedRef.current = true;
      }
      if (current !== null) setActive(null);
      return;
    }
    let enabled: CollectionItem[] | null = null;
    const sequence = (): CollectionItem[] => (enabled ??= enabledSequence(registry));
    let next = current;
    if (autoTarget === null && autoActiveRef.current) {
      // The feature was turned off: its option goes, one the user went to stays.
      next = null;
      autoArmedRef.current = true;
    }
    let auto = false;
    const edge = pendingEdgeRef.current;
    if (edge !== null && sequence().length > 0 && loading?.() !== true) {
      const items = sequence();
      next =
        typeof edge === "function"
          ? edge(items)
          : (edge === "first" ? items[0] : items.at(-1))!.value;
      pendingEdgeRef.current = null;
    } else if (next !== null && enabledValue(registry, next) === null) {
      next = null;
    }
    if (next !== null) {
      // Something is active (keys, hover): nothing to highlight for these results.
      autoArmedRef.current = false;
    } else if (
      autoTarget !== null &&
      autoArmedRef.current &&
      unsettled?.() !== true &&
      sequence().length > 0
    ) {
      // Only settled results: a stale list's first option is never auto-highlighted, so a fast
      // Enter waits for the results or picks nothing (combobox.md 6.5).
      next = autoTarget(sequence());
      auto = next !== null;
      autoArmedRef.current = false;
    }
    if (next !== current) setActive(next);
    if (auto) autoActiveRef.current = true;
  });

  return { activeValue, activeRef, autoActiveRef, setActive, pendingEdgeRef, autoArmedRef };
}
