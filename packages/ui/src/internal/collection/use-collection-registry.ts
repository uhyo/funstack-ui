"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { compareDocumentOrder } from "../dom-order.js";
import { useRegisterCount } from "../use-register-count.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * What a mounted item tells its Root (design/collection.md 17.3). The item owns the object and
 * updates `label`, `disabled` and `parent` in place from a layout effect: only a new value or an
 * unmount re-registers, so a changed prop of the focused item never looks like a removal (17.5).
 */
export interface CollectionItemEntry {
  readonly element: HTMLElement;
  /** The `label` prop; `undefined`: the element's trimmed `textContent` at the moment of use. */
  label: string | undefined;
  disabled: boolean;
  /** The value of the item this one is a child of (17.2 rule 5); `null` at the top level. */
  parent: string | null;
}

/** A registered item with its value, as the ordered sequence lists it (a snapshot). */
export interface CollectionItem {
  readonly value: string;
  readonly element: HTMLElement;
  readonly label: string | undefined;
  readonly disabled: boolean;
  readonly parent: string | null;
}

interface SortedEntry {
  readonly value: string;
  readonly entry: CollectionItemEntry;
}

const snapshot = ({ value, entry }: SortedEntry): CollectionItem => ({
  value,
  element: entry.element,
  label: entry.label,
  disabled: entry.disabled,
  parent: entry.parent,
});

/**
 * Told about registrations, from the layout effects that make them (the real-focus strategy,
 * `use-real-focus.ts`). Called after the registry changed for `registered`, and before it changes
 * for `unregistering` (the order before the removal is still known then).
 */
export interface CollectionRegistryListener {
  registered(item: CollectionItem): void;
  unregistering(item: CollectionItem): void;
}

export interface CollectionRegistry {
  /** The mounted items by value. Handlers and effects only (17.3 rule 2). */
  readonly items: ReadonlyMap<string, CollectionItemEntry>;
  /** How many items are mounted, as of this render (`Empty`, `data-empty`). */
  readonly itemCount: number;
  /**
   * The registrations of the first commit are in: `false` on the server and in the hydrating
   * render, when the counts below are 0 whatever is mounted (17.9).
   */
  readonly committed: boolean;
  /** How many `Status` parts are mounted inside the container, as of this render (loading). */
  readonly statusCount: number;
  /** The same count, current before the re-render a registration scheduled (effects only). */
  readonly statusCountRef: RefObject<number>;
  /** Stable. An item's layout effect calls it; returns the unregistration. */
  readonly registerItem: (value: string, entry: CollectionItemEntry) => () => void;
  /** Stable. A `Status` inside the container calls it from a layout effect. */
  readonly registerStatus: () => () => void;
  /** The registered items in document order (17.3 rule 1). Handlers and effects only. */
  readonly ordered: () => readonly CollectionItem[];
  /** Where registrations are reported; set by the focus strategy. */
  readonly listener: RefObject<CollectionRegistryListener | null>;
}

/**
 * The item registry of a collection (design/collection.md 17.3): `value → { element, label,
 * disabled, parent }`, written by each item's layout effect and removed in its cleanup, so a
 * commit that mounts or unmounts items (Suspense, a transition, an optimistic removal, an
 * `<Activity>` that hides) is reflected before the browser paints. Render never reads it; it
 * keeps the item and Status counts in state for `Empty` and `aria-busy`.
 *
 * `ordered()` sorts by document order when asked. The last sorted list is kept and checked in
 * one linear pass first (same entries, consecutive pairs still in document order): a keyed
 * reorder moves elements without any registration changing.
 */
export function useCollectionRegistry(
  /** The part name for the duplicate-value warning (`"Listbox.Option"`). */
  part: string,
  /** The Root's name for the same warning (`"Listbox"`). */
  owner: string,
): CollectionRegistry {
  const [items] = useState(() => new Map<string, CollectionItemEntry>());
  const [itemCount, setItemCount] = useState(0);
  const {
    count: statusCount,
    register: registerStatus,
    countRef: statusCountRef,
  } = useRegisterCount();
  const listener = useRef<CollectionRegistryListener | null>(null);
  const warnedDuplicate = useRef(false);
  const sorted = useRef<SortedEntry[] | null>(null);

  const registerItem = useCallback(
    (value: string, entry: CollectionItemEntry) => {
      const existing = items.get(value);
      if (
        isDev &&
        !warnedDuplicate.current &&
        existing !== undefined &&
        existing.element !== entry.element &&
        existing.element.isConnected
      ) {
        warnedDuplicate.current = true;
        console.error(
          `${part}: two items have the value ${JSON.stringify(value)}. Ids are derived from ` +
            `the value, so it must be unique within one ${owner}.`,
        );
      }
      items.set(value, entry);
      sorted.current = null;
      setItemCount(items.size);
      listener.current?.registered(snapshot({ value, entry }));
      return () => {
        if (items.get(value) !== entry) return;
        listener.current?.unregistering(snapshot({ value, entry }));
        items.delete(value);
        // The kept order stays valid: a deletion cannot reorder the others. `ordered()` drops
        // the entry lazily, so a commit removing many items sorts nothing again.
        setItemCount(items.size);
      };
    },
    [items, part, owner],
  );

  const ordered = useCallback((): readonly CollectionItem[] => {
    let list = sorted.current;
    if (list !== null && list.length !== items.size) {
      // Entries deleted since the last sort; a registration after it cleared the list.
      list = list.filter(({ value, entry }) => items.get(value) === entry);
    }
    if (list === null || list.length !== items.size || !stillSorted(list, items)) {
      list = [];
      for (const [value, entry] of items) list.push({ value, entry });
      list.sort((a, b) => compareDocumentOrder(a.entry.element, b.entry.element));
    }
    sorted.current = list;
    return list.map(snapshot);
  }, [items]);

  // The server render and the hydrating one have no registrations: `committed` tells the counts
  // apart from "no item" (17.9), so a server-rendered List is neither empty nor done loading.
  const [committed, setCommitted] = useState(false);
  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the first commit is what it records
    setCommitted(true);
  }, []);

  return {
    items,
    committed,
    itemCount,
    statusCount,
    statusCountRef,
    registerItem,
    registerStatus,
    ordered,
    listener,
  };
}

/** The kept list still names the registered entries and is still in document order. */
function stillSorted(
  list: readonly SortedEntry[],
  items: ReadonlyMap<string, CollectionItemEntry>,
): boolean {
  for (let i = 0; i < list.length; i++) {
    const { value, entry } = list[i]!;
    if (items.get(value) !== entry) return false;
    if (i > 0 && compareDocumentOrder(list[i - 1]!.entry.element, entry.element) > 0) return false;
  }
  return true;
}

/**
 * An item's text (17.2 rule 4): its `label` prop, else the trimmed `textContent` of its element
 * now. `textContent`, not `innerText`: no layout, and it reads content `content-visibility` skips.
 */
export function itemText(item: Pick<CollectionItem, "element" | "label">): string {
  return item.label ?? (item.element.textContent ?? "").trim();
}
