"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { compareDocumentOrder } from "../dom-order.js";
import { textOutsidePopups } from "../popup-boundary.js";
import { useHydratedMount } from "../use-hydrated-mount.js";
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
 *
 * Both focus strategies use it (17.4): the real-focus collections (Listbox) also call
 * `useRegistrySettled` for 17.9; the virtual-focus popups (Combobox, MultiSelect) do not.
 */
export function useCollectionRegistry(
  /** The part name for the duplicate-value warning (`"Listbox.Option"`). */
  part: string,
  /** The Root's name for the same warning (`"Listbox"`). */
  owner: string,
  /** What the warning calls the items (`"options"`: Combobox, MultiSelect). */
  noun = "items",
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
          `${part}: two ${noun} have the value ${JSON.stringify(value)}. Ids are derived from ` +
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
    [items, part, owner, noun],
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

  return {
    items,
    itemCount,
    statusCount,
    statusCountRef,
    registerItem,
    registerStatus,
    ordered,
    listener,
  };
}

/** Whether a collection's counts describe what is mounted (17.9); `useRegistrySettled`. */
export interface RegistrySettled {
  /**
   * The registry's counts describe what is mounted (17.9): `false` on the server, in the
   * hydrating render, and after it while server-rendered items or a server-rendered `Status`
   * are in the container without a registration (a Suspense boundary inside it not hydrated
   * yet).
   */
  readonly settled: boolean;
  /**
   * Call from the container's ref callback: looks for server content that has not registered
   * (17.9) and keeps `settled` false until it has, or has left the DOM. Returns the cleanup.
   */
  readonly observeServerContent: (container: HTMLElement) => () => void;
}

/** What server content of a collection's items looks like (17.9), for `useRegistrySettled`. */
export interface ServerContentSelectors {
  /** An item element, matched inside the container (`[role="option"]`, a TagGroup's `:scope > li`). */
  readonly item: string;
  /**
   * A server-rendered `Status` row, counted only while no `Status` is registered
   * (`STATUS_ROW_SELECTOR`); `null`: the collection has no `Status` part (TagGroup).
   */
  readonly status: string | null;
}

/**
 * The marker a `Status` inside its container renders (`data-fsui-status`), so the 17.9 scan
 * finds Status rows only. Its `role="none"` is not enough: a Tree's Items and any `role="none"`
 * element of the consumer have it too, and one of them alone in a boundary would keep the
 * container busy forever.
 */
export const STATUS_ROW_ATTRIBUTE = "data-fsui-status";
export const STATUS_ROW_SELECTOR = `[${STATUS_ROW_ATTRIBUTE}]`;

/** A Listbox's options and its `Status` rows inside the List. */
const LISTBOX_SERVER_CONTENT: ServerContentSelectors = {
  item: '[role="option"]',
  status: STATUS_ROW_SELECTOR,
};

/**
 * When the registry has settled (design/collection.md 17.9), for an inline collection whose
 * server HTML holds its items. Call it right after `useCollectionRegistry`. It re-renders the
 * Root once after its first commit, so a popup collection (rendered by the client, its items
 * mount with the open) does not use it. `selectors` name the item elements and `Status` rows
 * the scan looks for (a constant; default: a Listbox's).
 */
export function useRegistrySettled(
  { items, itemCount, statusCount, statusCountRef }: CollectionRegistry,
  selectors: ServerContentSelectors = LISTBOX_SERVER_CONTENT,
): RegistrySettled {
  const { item: itemSelector, status: statusSelector } = selectors;
  // The server render and the hydrating one have no registrations: `committed` tells the counts
  // apart from "no item" (17.9), so a server-rendered List is neither empty nor done loading.
  const [committed, setCommitted] = useState(false);
  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the first commit is what it records
    setCommitted(true);
  }, []);

  // Selective hydration: the shell commits while a Suspense boundary inside the container still
  // holds server HTML (options, or a Status fallback) that has not registered. Until it does, or
  // leaves the DOM, the counts say nothing (17.9). Only a hydrating mount has server HTML: a
  // client mount scans nothing, so an element the consumer adds that matches the item selector
  // (a TagGroup's "Add" `<li>`) never holds the settling.
  const hydrating = useHydratedMount();
  const [hydratedMount] = useState(hydrating);
  const [serverPending, setServerPending] = useState(false);
  const committedAttach = useRef(false);
  const pendingContainer = useRef<HTMLElement | null>(null);
  const scanServerContent = useCallback((): boolean => {
    const container = pendingContainer.current;
    if (container === null || !container.isConnected) return false;
    const registered = new Set<Element>();
    for (const entry of items.values()) registered.add(entry.element);
    const candidates = new Set<Element>();
    for (const item of container.querySelectorAll(itemSelector)) {
      if (!registered.has(item) && !hiddenWithin(item, container)) candidates.add(item);
    }
    // A Status fallback in server HTML is a marked row with no registration.
    if (statusSelector !== null && statusCountRef.current === 0) {
      for (const row of container.querySelectorAll(statusSelector)) {
        if (!hiddenWithin(row, container)) candidates.add(row);
      }
    }
    return candidates.size > 0 && dehydratedContent(container, candidates, registered);
  }, [items, statusCountRef, itemSelector, statusSelector]);
  const observer = useRef<MutationObserver | null>(null);
  const settle = useCallback(() => {
    if (pendingContainer.current === null) return;
    const pending = scanServerContent();
    setServerPending(pending);
    if (!pending) {
      observer.current?.disconnect();
      observer.current = null;
      pendingContainer.current = null;
    }
  }, [scanServerContent]);
  const observeServerContent = useCallback(
    (container: HTMLElement) => {
      if (!committedAttach.current) {
        // The container's first attach, in the first commit's layout phase (hydration or a
        // client mount); the items of that commit registered before it (children first).
        committedAttach.current = true;
        // A client mount has no server content.
        if (!hydratedMount) return () => {};
        pendingContainer.current = container;
        if (!scanServerContent()) {
          pendingContainer.current = null;
          return () => {};
        }
        // The re-render this schedules runs before paint, together with `committed`'s.
        setServerPending(true);
      } else if (pendingContainer.current === null) {
        return () => {};
      } else {
        // A new ref callback (or a new element) while server content is pending.
        pendingContainer.current = container;
      }
      // Server content can also leave without a registration (a boundary rendered on the
      // client): checked again after each change of the container's subtree.
      const mo = new MutationObserver(settle);
      mo.observe(container, { childList: true, subtree: true });
      observer.current?.disconnect();
      observer.current = mo;
      return () => {
        mo.disconnect();
        if (observer.current === mo) observer.current = null;
      };
    },
    [scanServerContent, settle, hydratedMount],
  );
  // Registrations arrive in a commit: check again once it is over (one scan per commit).
  useLayoutEffect(() => {
    if (serverPending) settle();
  }, [itemCount, statusCount, serverPending, settle]);

  return { settled: committed && !serverPending, observeServerContent };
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
 * The id of an item (17.2 rule 1): the Root's `useId` prefix and the value, URI-encoded so it has
 * no whitespace. Stable across result sets (combobox.md 3.5).
 */
export function optionId(prefix: string, value: string): string {
  return `${prefix}${encodeURIComponent(value)}`;
}

/**
 * An item's text (17.2 rule 4): its `label` prop, else the trimmed `textContent` of its element
 * now. `textContent`, not `innerText`: no layout, and it reads content `content-visibility` skips.
 * The text of a popup inside the item is left out (17.12).
 */
export function itemText(item: Pick<CollectionItem, "element" | "label">): string {
  return item.label ?? textOutsidePopups(item.element).trim();
}

/**
 * Whether one of `candidates` (unregistered item elements and `Status` rows) can still register:
 * it is inside a Suspense boundary of the server HTML (`<!--$-->` ... `<!--/$-->`, also `$?` and
 * `$!`) none of whose own items has registered, which is a boundary selective hydration has not
 * reached. Content outside any boundary hydrated with the container, and a boundary with a
 * registered item has hydrated: an unregistered element there is the consumer's own (17.9).
 */
function dehydratedContent(
  container: Element,
  candidates: ReadonlySet<Element>,
  registered: ReadonlySet<Element>,
): boolean {
  const open: { candidate: boolean; registered: boolean }[] = [];
  const walker = container.ownerDocument.createTreeWalker(
    container,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT,
  );
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const range = open.at(-1);
    if (node.nodeType === Node.COMMENT_NODE) {
      const data = (node as Comment).data;
      if (data.startsWith("$")) open.push({ candidate: false, registered: false });
      else if (data === "/$") {
        const closed = open.pop();
        if (closed !== undefined && closed.candidate && !closed.registered) return true;
      }
    } else if (range !== undefined) {
      if (registered.has(node as Element)) range.registered = true;
      else if (candidates.has(node as Element)) range.candidate = true;
    }
  }
  // A boundary still streaming has no end marker yet.
  return open.some((range) => range.candidate && !range.registered);
}

/**
 * Inside an element that `<Activity mode="hidden">` hides (an inline `display: none`) between
 * `element` and `container`: unregistered on purpose, not server content.
 */
function hiddenWithin(element: Element, container: Element): boolean {
  for (
    let node: Element | null = element;
    node !== null && node !== container;
    node = node.parentElement
  ) {
    if (node instanceof HTMLElement && node.style.display === "none") return true;
  }
  return false;
}
