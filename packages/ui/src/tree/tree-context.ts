"use client";
import { createContext, use } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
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
 * real-focus strategy and the stable event handlers. Read by the parts that must not re-render
 * when the open set or the selection changes (`Tree.Item`); a separate context from the state.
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

/** What changes with the open set and the selection (design/components/tree.md 2). */
export interface TreeStateContextValue {
  /** Optimistic open branches: the Rows' `data-open`, `state.open`, the Indicators. */
  readonly open: ValueSet;
  /** The open branches the Groups show (deferred committed): `aria-expanded`, the Groups. */
  readonly shown: ValueSet;
  /** `value` is in the optimistic selection; `false` with `selectionMode="none"`. */
  readonly isSelected: (value: string) => boolean;
  /** `data-pending` of a Row: its open or its selection is on its way (tree.md 3; collection.md 17.6 rule 7). */
  readonly isPending: (value: string) => boolean;
  /** An open or value action is in flight, or a Group's content is on its way. */
  readonly pending: boolean;
  /** No item is mounted and nothing is loading (`Empty`, `data-empty`). */
  readonly empty: boolean;
  /** The registry has not settled (collection.md 17.9): the List is busy. */
  readonly unsettled: boolean;
  readonly hasLabel: boolean;
  readonly hasEmpty: boolean;
  readonly disabled: boolean;
  /** The List's `keydown` (tree.md 5). */
  readonly keyDown: (event: KeyboardEvent) => void;
}

export const TreeStaticContext = createContext<TreeStaticContextValue | null>(null);
export const TreeStateContext = createContext<TreeStateContextValue | null>(null);

export function useTreeStatic(part: string): TreeStaticContextValue {
  const context = use(TreeStaticContext);
  if (context === null) throw new Error(`${part} must be rendered inside a Tree.Root.`);
  return context;
}

export function useTreeState(part: string): TreeStateContextValue {
  const context = use(TreeStateContext);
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

/** One `Tree.Row`, for its `Tree.Indicator`. Changes only with that Row's state. */
export interface TreeRowContextValue {
  /** Optimistic. */
  readonly open: boolean;
  readonly branch: boolean;
  /** The Indicator's press: opens or closes the branch (a no-op on a leaf or a disabled item). */
  readonly toggle: (event: Event) => void;
}

export const TreeRowContext = createContext<TreeRowContextValue | null>(null);
