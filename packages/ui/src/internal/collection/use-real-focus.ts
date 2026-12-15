"use client";
import { useCallback, useMemo, useRef } from "react";
import type { RefObject } from "react";
import { focusElement, matchesFocusVisible, useFocusRepair } from "./use-focus-repair.js";
import type { FocusRepairOptions } from "./use-focus-repair.js";
import type { CollectionItem, CollectionRegistry } from "./use-collection-registry.js";

/** An item takes focus itself (17.5 rule 1). */
const itemElement = (item: CollectionItem): HTMLElement => item.element;

/** The smallest scroll that shows `element` (17.4 rule 5); a no-op where it is missing (jsdom). */
function scrollToItem(element: HTMLElement): void {
  if (typeof element.scrollIntoView === "function") {
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

export interface RealFocusOptions {
  readonly registry: CollectionRegistry;
  /**
   * Whether `value` is selected (optimistic), for the entry item (17.4 rule 3). Read when focus
   * arrives, never during render.
   */
  readonly isSelected: RefObject<(value: string) => boolean>;
  /** The repair's order of destinations (`useFocusRepair`'s `candidates`; Tree: 17.5 rule 4). */
  readonly repairCandidates?: FocusRepairOptions["candidates"];
}

export interface RealFocus {
  /** The container (`listbox`, `tree`, `grid`) while it is mounted. */
  readonly containerRef: RefObject<HTMLElement | null>;
  /**
   * Call from the container's ref callback: attaches the `focusin` / `focusout` listeners of
   * 17.4 rule 2 and returns their removal. Native listeners, because the repair of 17.5 moves
   * focus inside React's commit, where React dispatches no events.
   */
  readonly attachContainer: (element: HTMLElement) => () => void;
  /** The registered item whose element is or contains `target`, or `null`. */
  readonly itemOf: (target: EventTarget | null) => CollectionItem | null;
  /** A keyboard move (17.4 rule 5): focus with the ring, without the engine's scroll, then the smallest scroll. */
  readonly focusItem: (item: CollectionItem) => void;
}

/**
 * The real-focus strategy of an inline collection (design/collection.md 17.4, 17.5): the active
 * item is the item that has DOM focus, and nothing about it is React state.
 *
 * - Items render a constant `tabindex="-1"` and the container `tabindex="0"`; while focus is on
 *   an item the container's `tabindex` is written to `-1` through the DOM, and back to `0` when
 *   focus leaves, so Shift+Tab from an item leaves the collection (rule 2).
 * - Focus arriving on the container itself is handed to the entry item: the last-focused item if
 *   it is still registered, else the first selected item in document order, else the first
 *   enabled item, else the first (rule 3). It scrolls, and shows the ring, only when the
 *   container matched `:focus-visible`.
 * - With no item, focus stays on the container; an item registering while the container holds
 *   focus hands it on in that commit (rule 4), through a state tick whose layout effect runs
 *   once every item of the commit is registered.
 * - An item that holds focus and unregisters is repaired by `useFocusRepair` (17.5): the next
 *   item still registered, else the previous one (a Tree: `repairCandidates`, 17.5 rule 4),
 *   else focus stays on the container, which hands it to the entry item if items registered
 *   meanwhile (17.4 rule 4).
 * - `focusout` only rewrites the container's `tabindex` (rule 7): the last-focused memory stays.
 */
export function useRealFocus({
  registry,
  isSelected,
  repairCandidates,
}: RealFocusOptions): RealFocus {
  const containerRef = useRef<HTMLElement | null>(null);
  /** The value of the item that last had focus (17.4 rule 3). */
  const lastFocused = useRef<string | null>(null);
  const { ordered } = registry;

  const itemOf = useCallback(
    (target: EventTarget | null): CollectionItem | null => {
      if (!(target instanceof Element)) return null;
      for (const item of ordered()) {
        if (item.element === target || item.element.contains(target)) return item;
      }
      return null;
    },
    [ordered],
  );

  const entryItem = useCallback((): CollectionItem | null => {
    const sequence = ordered();
    if (sequence.length === 0) return null;
    const last = lastFocused.current;
    const remembered = last === null ? undefined : sequence.find((item) => item.value === last);
    if (remembered !== undefined) return remembered;
    const selected = isSelected.current;
    return (
      sequence.find((item) => selected(item.value)) ??
      sequence.find((item) => !item.disabled) ??
      sequence[0]!
    );
  }, [ordered, isSelected]);

  /** Focus on the container goes on to the entry item (17.4 rules 2 to 4). */
  const handOver = useCallback(
    (container: HTMLElement): void => {
      const entry = entryItem();
      if (entry === null) return;
      const visible = matchesFocusVisible(container);
      focusElement(entry.element, { preventScroll: true, focusVisible: visible });
      if (visible) scrollToItem(entry.element);
    },
    [entryItem],
  );

  const { repairing } = useFocusRepair({
    registry,
    containerRef,
    targetOf: itemElement,
    onContainer: handOver,
    handOverOnRegister: true,
    candidates: repairCandidates,
  });

  const attachContainer = useCallback(
    (element: HTMLElement) => {
      containerRef.current = element;
      const onFocusIn = (event: FocusEvent) => {
        if (event.target === element) {
          element.setAttribute("tabindex", "0");
          if (!repairing()) handOver(element);
          return;
        }
        element.setAttribute("tabindex", "-1");
        const item = itemOf(event.target);
        if (item !== null) lastFocused.current = item.value;
      };
      const onFocusOut = (event: FocusEvent) => {
        const next = event.relatedTarget;
        if (next instanceof Node && element.contains(next)) return;
        element.setAttribute("tabindex", "0");
      };
      element.addEventListener("focusin", onFocusIn);
      element.addEventListener("focusout", onFocusOut);
      // The container may hold focus at attach: it took it before hydration (17.9), and the
      // items registered in this commit before the ref attached (children's layout work runs
      // first), so the hand-over of rule 4 happens here.
      const active = element.ownerDocument.activeElement;
      if (active === element) handOver(element);
      else if (active !== null && element.contains(active)) {
        element.setAttribute("tabindex", "-1");
      }
      return () => {
        element.removeEventListener("focusin", onFocusIn);
        element.removeEventListener("focusout", onFocusOut);
        if (containerRef.current === element) containerRef.current = null;
      };
    },
    [handOver, itemOf, repairing],
  );

  const focusItem = useCallback((item: CollectionItem) => {
    focusElement(item.element, { preventScroll: true, focusVisible: true });
    scrollToItem(item.element);
  }, []);

  // One identity while its functions keep theirs, so a context that carries it stays stable.
  return useMemo(
    () => ({ containerRef, attachContainer, itemOf, focusItem }),
    [attachContainer, itemOf, focusItem],
  );
}
