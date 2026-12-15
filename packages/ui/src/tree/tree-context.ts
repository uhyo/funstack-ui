"use client";
import { createContext, use } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import { useItemState } from "../internal/collection/use-collection-store.js";
import type {
  CollectionStore,
  SettledSnapshot,
  SnapshotFields,
} from "../internal/collection/use-collection-store.js";
import type { RealFocus } from "../internal/collection/use-real-focus.js";
import type { ValueSet } from "../internal/value-set.js";

/** `Tree.Root`'s `selectionMode`, fixed at mount (design/components/tree.md 4). */
export type TreeSelectionMode = "none" | "single" | "multiple";

/** A Tree item's registry entry: the shared one plus whether it is a branch (tree.md 5). */
export interface TreeItemEntry extends CollectionItemEntry {
  branch: boolean;
}

/**
 * What never changes for one Tree (design/components/tree.md 1): ids, the registrations, the
 * real-focus strategy, the stable event handlers and the Root's store (design/collection.md 17.11
 * rule 1). The object keeps its identity for the Root's lifetime.
 */
export interface TreeStaticContextValue {
  readonly ids: {
    readonly label: string;
    readonly list: string;
    /** `Tree.Empty`'s id: the List's `aria-describedby` while Empty renders. */
    readonly empty: string;
    /** `${root}-item-`: a Row's id is this plus `encodeURIComponent(value)`. */
    readonly itemPrefix: string;
  };
  /** The Root's `useId`, for the instance transition types of the Groups (conventions 5.1). */
  readonly rootId: string;
  readonly selectionMode: TreeSelectionMode;
  readonly focus: RealFocus;
  /** Registers a mounted Row; returns the unregistration. */
  readonly registerItem: (value: string, entry: TreeItemEntry) => () => void;
  /** Registers a mounted `Tree.Status` with the registry (`Empty`, the 17.9 scan). */
  readonly registerStatus: () => () => void;
  readonly registerLabel: () => () => void;
  readonly registerEmpty: () => () => void;
  /** The List's ref: server content not registered yet keeps the Tree busy (collection.md 17.9). */
  readonly observeServerContent: (container: HTMLElement) => () => void;
  /** Everything that changes, apart from the shown open set (collection.md 17.11 rule 2). */
  readonly store: CollectionStore<TreeStoreState>;
  /** The List's `keydown` (tree.md 5); stable, it reads the latest Root. */
  readonly keyDown: (event: KeyboardEvent) => void;
  /**
   * The Rows' and Indicators' events, stable (the Row's view is memoized, collection.md 17.8):
   * `rowClick` is the row's own action (tree.md 5); `rowMouseDown` keeps a Shift+press from
   * starting a text selection; `toggle` opens or closes a branch (the Indicator).
   */
  readonly events: {
    readonly rowClick: (value: string, event: MouseEvent, row: HTMLElement) => void;
    readonly rowMouseDown: (value: string, event: MouseEvent, row: HTMLElement) => void;
    readonly toggle: (value: string, event: Event) => void;
  };
}

/**
 * The item state of a Tree (design/collection.md 17.11 rule 2): what the Rows, the Indicators,
 * the List and the Label render from. One object per change, memoized on its fields.
 */
export interface TreeSnapshot {
  /** Optimistic open branches: the Rows' `data-open`, `state.open`, the Indicators. */
  readonly open: ValueSet;
  /** The optimistic selection; empty with `selectionMode="none"`. */
  readonly selected: ValueSet;
  /** The committed selection. */
  readonly committed: ValueSet;
  /** The value action is in flight. */
  readonly selectionPending: boolean;
  /** An open or value action is in flight, or a Group's content is on its way. */
  readonly pending: boolean;
  readonly disabled: boolean;
}

/**
 * What the parts read from the Root and that changes after hydration (design/collection.md 17.11
 * rule 2): in the Root's store, never in a context, so that an urgent change does not reach a
 * Suspense boundary in a Group that is still dehydrated. Written in the Root's layout effect;
 * parts select their own value with `useCollectionStore` / `useTreeItemState`.
 */
export interface TreeStoreState extends SnapshotFields<TreeSnapshot> {
  /** No item is mounted and nothing is loading (`Empty`, `data-empty`). */
  readonly empty: boolean;
  /** The registry has not settled (collection.md 17.9): the List is busy. */
  readonly unsettled: boolean;
  /** A `Tree.Label` is mounted (the List's `aria-labelledby`). */
  readonly hasLabel: boolean;
  /** A `Tree.Empty` is mounted (the List's `aria-describedby` while it renders). */
  readonly hasEmpty: boolean;
}

export const TreeStaticContext = createContext<TreeStaticContextValue | null>(null);
/**
 * The open branches the Groups show (deferred committed; conventions 3.2): the Groups and the
 * Rows' `aria-expanded`. The one context that changes (collection.md 17.11 rule 1), only in the
 * open action's transition or a deferred render, so a Group opens with the action's transition
 * types and keeps old content while new content suspends.
 */
export const TreeShownContext = createContext<ValueSet | null>(null);

/**
 * The item state snapshot as of the last settled open or value action (collection.md 17.11 rule
 * 1): it changes only in the transition that ends an action, so what settles there (a rollback,
 * `data-pending` clearing) is rendered in that commit. Read through `useTreeItemState`.
 */
export const TreeSnapshotContext = createContext<SettledSnapshot<TreeSnapshot> | null>(null);

/** A part's own value of the Tree's item state (collection.md 17.11 rule 4). */
export function useTreeItemState<R, K = undefined>(
  statics: TreeStaticContextValue,
  select: (snapshot: TreeSnapshot, key: K) => R,
  key?: K,
): R {
  const settled = use(TreeSnapshotContext)!;
  return useItemState(statics.store, settled, select, key as K);
}

export function useTreeStatic(part: string): TreeStaticContextValue {
  const context = use(TreeStaticContext);
  if (context === null) throw new Error(`${part} must be rendered inside a Tree.Root.`);
  return context;
}

export function useTreeShown(part: string): ValueSet {
  const context = use(TreeShownContext);
  if (context === null) throw new Error(`${part} must be rendered inside a Tree.Root.`);
  return context;
}

/**
 * The container an item or a `Status` is in: the List, or a branch's Group (tree.md 2:
 * `loading` is per container). `null` outside the List.
 */
export interface TreeContainerContextValue {
  /** Registers a mounted `Tree.Status` in this container (its `aria-busy`) and the registry. */
  readonly registerStatus: () => () => void;
}

export const TreeContainerContext = createContext<TreeContainerContextValue | null>(null);

/** One `Tree.Item`, for its Row, its Group and the Items inside that Group (collection.md 17.2 rule 5). */
export interface TreeItemContextValue {
  readonly value: string;
  /** 1-based. */
  readonly level: number;
  /** The enclosing Item's value; `null` at the top level. */
  readonly parent: string | null;
  readonly branch: boolean;
  /** The Item's own `disabled`. */
  readonly disabled: boolean;
  readonly label: string | undefined;
}

export const TreeItemContext = createContext<TreeItemContextValue | null>(null);

/** One `Tree.Row`, for its `Tree.Indicator`: static (the Indicator subscribes itself, 17.11 rule 7). */
export interface TreeRowContextValue {
  readonly value: string;
  readonly branch: boolean;
  /** The Indicator's press: opens or closes the branch (a no-op on a leaf or a disabled item). */
  readonly toggle: (event: Event) => void;
}

export const TreeRowContext = createContext<TreeRowContextValue | null>(null);
