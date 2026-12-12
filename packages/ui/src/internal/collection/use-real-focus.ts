"use client";
import { useCallback, useInsertionEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type {
  CollectionItem,
  CollectionRegistry,
  CollectionRegistryListener,
} from "./use-collection-registry.js";

/** Focus with or without the ring; `focusVisible` is ignored where it is not supported. */
function focusElement(element: HTMLElement, options: FocusOptions & { focusVisible?: boolean }) {
  element.focus(options as FocusOptions);
}

/** `:focus-visible`, `false` where the engine (jsdom) cannot match it. */
function matchesFocusVisible(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return false;
  }
}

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
 * - An item that holds focus and unregisters moves focus, in its own cleanup and so before the
 *   element leaves the DOM, to the container, and records the document order of that moment.
 *   The commit's other removals then find focus on the container and do nothing. A sync
 *   re-render scheduled from the cleanup (before paint) moves focus once to the nearest
 *   survivor of that order: the next item still registered, else the previous one, else it
 *   stays on the container, which hands focus to the entry item if items registered meanwhile
 *   (17.5, 17.4 rule 4). One sort and two focus moves however many items the commit removes.
 * - `focusout` only rewrites the container's `tabindex` (rule 7): the last-focused memory stays.
 */
export function useRealFocus({ registry, isSelected }: RealFocusOptions): RealFocus {
  const containerRef = useRef<HTMLElement | null>(null);
  /** The value of the item that last had focus (17.4 rule 3). */
  const lastFocused = useRef<string | null>(null);
  /**
   * A repair waiting for the re-render (17.5): the order when the focused item went, its index
   * and its ring. While it is set, focus on the container is not handed over. An element that
   * only changed its value stays in the document: react-dom gives it focus back at the end of
   * the mutation phase (it restores the focused element of before the commit when that element
   * is still connected), and the re-render then finds focus off the container and does nothing.
   */
  const repair = useRef<{
    readonly sequence: readonly CollectionItem[];
    readonly index: number;
    readonly visible: boolean;
  } | null>(null);
  const [tick, setTick] = useState(0);

  const { ordered, items } = registry;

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

  const attachContainer = useCallback(
    (element: HTMLElement) => {
      containerRef.current = element;
      const onFocusIn = (event: FocusEvent) => {
        if (event.target === element) {
          element.setAttribute("tabindex", "0");
          if (repair.current === null) handOver(element);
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
    [handOver, itemOf],
  );

  const listener: CollectionRegistryListener = {
    registered() {
      const container = containerRef.current;
      if (container === null) return;
      const doc = container.ownerDocument;
      // Rule 4: focus waiting on the container goes to the entry item once every item of this
      // commit is registered (the layout effect of the tick below).
      if (doc.activeElement === container) setTick((n) => n + 1);
    },
    unregistering(item) {
      const container = containerRef.current;
      // The container is unmounting too (its ref was detached first): nothing to repair.
      if (container === null || !container.isConnected) return;
      const active = item.element.ownerDocument.activeElement;
      if (active === null || !item.element.contains(active)) return;
      const sequence = ordered();
      repair.current = {
        sequence,
        index: sequence.findIndex((other) => other.value === item.value),
        visible: matchesFocusVisible(active),
      };
      // Off the element before it leaves the DOM: no `focusout` towards `<body>`.
      container.focus({ preventScroll: true });
      setTick((n) => n + 1);
    },
  };
  // Read by the registry's callbacks in the items' layout effects, which run before this
  // component's own: an insertion effect runs before every layout effect of the commit.
  const listenerRef = registry.listener;
  useInsertionEffect(() => {
    listenerRef.current = listener;
  });

  // The repair of 17.5 (see `unregistering`), else rule 4 (see `registered`). Only this effect
  // clears `repair`: if the Root is hidden by `<Activity>` in the same sync pass, it runs on
  // reveal, and the container's hand-over stays suppressed until then (focus is not in a hidden
  // subtree meanwhile, so nothing is lost).
  useLayoutEffect(() => {
    const pending = repair.current;
    repair.current = null;
    if (tick === 0) return;
    const container = containerRef.current;
    if (container === null || container.ownerDocument.activeElement !== container) return;
    if (pending !== null) {
      const { sequence, index, visible } = pending;
      const alive = (other: CollectionItem) =>
        items.get(other.value)?.element === other.element && other.element.isConnected;
      let destination: HTMLElement | null = null;
      for (let i = index + 1; i < sequence.length && destination === null; i++) {
        if (alive(sequence[i]!)) destination = sequence[i]!.element;
      }
      for (let i = index - 1; i >= 0 && destination === null; i--) {
        if (alive(sequence[i]!)) destination = sequence[i]!.element;
      }
      if (destination !== null) {
        // No `preventScroll` (17.5 rule 1): the ring follows the removed element's.
        focusElement(destination, { focusVisible: visible });
        return;
      }
    }
    handOver(container);
  }, [tick, handOver, items]);

  const focusItem = useCallback((item: CollectionItem) => {
    focusElement(item.element, { preventScroll: true, focusVisible: true });
    scrollToItem(item.element);
  }, []);

  return { containerRef, attachContainer, itemOf, focusItem };
}
