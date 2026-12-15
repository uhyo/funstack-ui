"use client";
import { useCallback, useInsertionEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { removalCandidates } from "../tag-removal.js";
import { useLatest } from "../use-latest.js";
import type {
  CollectionItem,
  CollectionRegistry,
  CollectionRegistryListener,
} from "./use-collection-registry.js";

/** Focus with or without the ring; `focusVisible` is ignored where it is not supported. */
export function focusElement(
  element: HTMLElement,
  options: FocusOptions & { focusVisible?: boolean },
): void {
  element.focus(options as FocusOptions);
}

/** `:focus-visible`, `false` where the engine (jsdom) cannot match it. */
export function matchesFocusVisible(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return false;
  }
}

export interface FocusRepairOptions {
  readonly registry: CollectionRegistry;
  /** The container (`listbox`, a TagGroup's `<ul>`): focus waits on it during the repair. */
  readonly containerRef: RefObject<HTMLElement | null>;
  /**
   * What takes focus for a surviving `item`, or `null` when it cannot be a destination (a tag
   * without an enabled Remove). Read in the repair's layout effect. Listbox: the item itself.
   */
  readonly targetOf: (item: CollectionItem) => HTMLElement | null;
  /**
   * Focus is on the container and the repair found no destination, or an item registered while
   * the container held focus (`handOverOnRegister`). Listbox: the hand-over of 17.4 rule 4.
   * Without it focus stays on the container (TagGroup's List, tag-group.md 5).
   */
  readonly onContainer?: ((container: HTMLElement) => void) | undefined;
  /** An item registering while the container itself holds focus calls `onContainer` (17.4 rule 4). */
  readonly handOverOnRegister: boolean;
  /**
   * The destinations to try, in order of preference, when the item at `index` of the kept
   * `sequence` went (17.5). Default: `removalCandidates` (the next items, then the previous ones
   * nearest first; 17.5 rule 1). Tree: its siblings, then its parent, upward (17.5 rule 4). The
   * repair takes the first one that survived and has a target, so a lazy iterable stops there.
   */
  readonly candidates?:
    | ((sequence: readonly CollectionItem[], index: number) => Iterable<CollectionItem>)
    | undefined;
}

export interface FocusRepair {
  /**
   * Stable. A repair is waiting for its re-render: focus on the container is the repair's, not
   * the user's.
   */
  readonly repairing: () => boolean;
}

/**
 * The focus repair of design/collection.md 17.5, shared by the real-focus strategy (Listbox,
 * `use-real-focus.ts`) and TagGroup, which has no hand-over and no roving `tabindex`
 * (tag-group.md 5).
 *
 * An item that holds focus (or contains it: a tag's Remove, a link in it) and unregisters moves
 * focus, in its own layout cleanup and so before the element leaves the DOM, to the container,
 * and records the document order of that moment and the removed element's `:focus-visible`. The
 * commit's other removals then find focus on the container and do nothing. A sync re-render
 * scheduled from the cleanup (before paint) moves focus once to the nearest survivor of that
 * order that has a target (`targetOf`): the next one, else the previous one (or the caller's
 * `candidates` order: a Tree's siblings, then its parent); else focus stays on the container and
 * `onContainer` runs. One sort and two focus moves however many items the
 * commit removes; no `focusout` towards `<body>`.
 *
 * Installs the registry's listener; call it once per registry.
 */
export function useFocusRepair({
  registry,
  containerRef,
  targetOf,
  onContainer,
  handOverOnRegister,
  candidates = removalCandidates,
}: FocusRepairOptions): FocusRepair {
  /**
   * A repair waiting for the re-render (17.5): the order when the focused item went, its index
   * and its ring. An element that only changed its value stays in the document: react-dom gives
   * it focus back at the end of the mutation phase (it restores the focused element of before the
   * commit when that element is still connected), and the re-render then finds focus off the
   * container and does nothing.
   */
  const repair = useRef<{
    readonly sequence: readonly CollectionItem[];
    readonly index: number;
    readonly visible: boolean;
  } | null>(null);
  const [tick, setTick] = useState(0);
  const latest = useLatest({ targetOf, onContainer, candidates });

  const { ordered, items } = registry;

  const listener: CollectionRegistryListener = {
    registered() {
      if (!handOverOnRegister) return;
      const container = containerRef.current;
      if (container === null) return;
      // 17.4 rule 4: focus waiting on the container goes to the entry item once every item of
      // this commit is registered (the layout effect of the tick below).
      if (container.ownerDocument.activeElement === container) setTick((n) => n + 1);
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

  // The repair (see `unregistering`), else 17.4 rule 4 (see `registered`). Only this effect
  // clears `repair`: if the Root is hidden by `<Activity>` in the same sync pass, it runs on
  // reveal, and a container's hand-over stays suppressed until then (focus is not in a hidden
  // subtree meanwhile, so nothing is lost).
  useLayoutEffect(() => {
    const pending = repair.current;
    repair.current = null;
    if (tick === 0) return;
    const container = containerRef.current;
    if (container === null || container.ownerDocument.activeElement !== container) return;
    if (pending !== null) {
      const { sequence, index, visible } = pending;
      for (const candidate of latest.current.candidates(sequence, index)) {
        if (items.get(candidate.value)?.element !== candidate.element) continue;
        if (!candidate.element.isConnected) continue;
        const target = latest.current.targetOf(candidate);
        if (target === null) continue;
        // No `preventScroll` (17.5 rule 1): the ring follows the removed element's.
        focusElement(target, { focusVisible: visible });
        return;
      }
    }
    latest.current.onContainer?.(container);
  }, [tick, items, containerRef, latest]);

  const repairing = useCallback(() => repair.current !== null, []);
  return { repairing };
}
