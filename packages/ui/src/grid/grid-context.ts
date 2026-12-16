"use client";
import { createContext, use } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import { useItemState } from "../internal/collection/use-collection-store.js";
import type {
  CollectionStore,
  SettledSnapshot,
  SnapshotFields,
} from "../internal/collection/use-collection-store.js";
import type { GridFocus } from "../internal/collection/use-grid-focus.js";
import type { ValueSet } from "../internal/value-set.js";

/** `Grid.Root`'s `selectionMode`, fixed at mount (design/components/grid.md 4). */
export type GridSelectionMode = "none" | "single" | "multiple";

/** A sort direction (design/components/grid.md 3). */
export type GridSortDirection = "ascending" | "descending";

/** The sorted column and its direction (design/components/grid.md 3): one column in v1. */
export interface GridSort {
  /** The `column` of the sorted `Grid.ColumnHeader`. */
  readonly column: string;
  readonly direction: GridSortDirection;
}

/** The section a Row is in (`Grid.Head`, `Grid.Body`, `Grid.Foot`). */
export type GridSection = "head" | "body" | "foot";

/**
 * What never changes for one Grid (design/components/grid.md 1): ids, the mode, the
 * registrations, the focus strategy, the stable event handlers and the Root's stores
 * (design/collection.md 17.11 rule 1). The object keeps its identity for the Root's lifetime.
 */
export interface GridStaticContextValue {
  readonly ids: {
    /** `Grid.Empty`'s id: the Table's `aria-describedby` while Empty renders. */
    readonly empty: string;
  };
  readonly selectionMode: GridSelectionMode;
  /** Interactive mode (grid.md 2): `role="grid"`, cells take focus. Fixed at mount. */
  readonly interactive: boolean;
  readonly focus: GridFocus;
  /** Registers a mounted body Row; returns the unregistration. */
  readonly registerRow: (value: string, entry: CollectionItemEntry) => () => void;
  /** Registers a mounted Row of a `Head` or a `Foot` (a navigation row with no value). */
  readonly registerSectionRow: (element: HTMLTableRowElement, section: GridSection) => () => void;
  /** A body Row's `disabled` changed in place: what `SelectAll` counts is read again. */
  readonly rowsChanged: () => void;
  /** Registers a mounted `Grid.Status` with the registry (busy, `Empty`, the 17.9 scan). */
  readonly registerStatus: () => () => void;
  readonly registerEmpty: () => () => void;
  /** A `ColumnHeader` with a `column`: its element, for the `announceSort` label. */
  readonly registerColumn: (column: string, element: HTMLElement) => () => void;
  /** The Table's ref: server rows not registered yet keep the Grid busy (collection.md 17.9). */
  readonly observeServerContent: (container: HTMLElement) => () => void;
  /** Everything that changes, apart from the shown sort (collection.md 17.11 rule 2). */
  readonly store: CollectionStore<GridStoreState>;
  /** The enabled body rows, for `SelectAll` (read in effects and handlers, published here). */
  readonly rowsStore: CollectionStore<GridRowsState>;
  /** The Table's `keydown` (grid.md 6); stable, it reads the latest Root. */
  readonly keyDown: (event: KeyboardEvent) => void;
  /** Stable event handlers of the parts (memoized Row views, collection.md 17.8). */
  readonly events: {
    /** A click on a body Row (grid.md 4: a plain click picks). */
    readonly rowClick: (value: string, event: MouseEvent, row: HTMLElement) => void;
    /** A press on a body Row: a Shift+press starts no text selection. */
    readonly rowMouseDown: (value: string, event: MouseEvent, row: HTMLElement) => void;
    /** A `SelectRow` press: a toggle, or a range with Shift. */
    readonly selectRow: (value: string, event: Event) => void;
    /** A `SelectAll` press (17.6 rule 5). */
    readonly selectAll: (event: Event) => void;
    /** A `SortTrigger` press (grid.md 3). */
    readonly sort: (column: string, first: GridSortDirection, event: Event) => void;
  };
}

/**
 * The item state of a Grid (design/collection.md 17.11 rule 2): what the Rows, the sort
 * triggers, the select checkboxes and the Table render from. One object per change, memoized on
 * its fields.
 */
export interface GridSnapshot {
  /** The optimistic selection; empty with `selectionMode="none"`. */
  readonly selected: ValueSet;
  /** The committed selection. */
  readonly committed: ValueSet;
  /** The value action is in flight. */
  readonly selectionPending: boolean;
  /** The optimistic sort: the triggers' `data-sort`. */
  readonly sort: GridSort | null;
  /** The sort action is in flight. */
  readonly sortPending: boolean;
  /** A sort or value action is in flight. */
  readonly pending: boolean;
  readonly disabled: boolean;
}

/**
 * What the parts read from the Root and that changes after hydration (design/collection.md 17.11
 * rule 2): in the Root's store, never in a context.
 */
export interface GridStoreState extends SnapshotFields<GridSnapshot> {
  /** No body Row is mounted and nothing is loading (`Empty`, `data-empty`). */
  readonly empty: boolean;
  /** A `Status` is mounted, or the registry has not settled (collection.md 17.9): `aria-busy`. */
  readonly busy: boolean;
  /** A `Grid.Empty` is mounted (the Table's `aria-describedby` while it renders). */
  readonly hasEmpty: boolean;
}

/** The enabled body rows (`SelectAll`), written after a commit that changed them. */
export interface GridRowsState {
  readonly enabled: readonly string[];
}

export const GridStaticContext = createContext<GridStaticContextValue | null>(null);

/**
 * The sort the rows are shown in (deferred committed; conventions 3.2): `aria-sort` and the
 * ColumnHeaders' `data-sort` (grid.md 3). The one changing context besides the settled snapshot
 * (collection.md 17.11 rule 1), only in the sort's transition or a deferred render, so
 * `aria-sort` moves in the commit that brings the rows in their new order.
 */
export const GridShownSortContext = createContext<GridSort | null>(null);

/** The settled snapshot (collection.md 17.11 rule 1). Read through `useGridItemState`. */
export const GridSnapshotContext = createContext<SettledSnapshot<GridSnapshot> | null>(null);

/** A part's own value of the Grid's item state (collection.md 17.11 rule 4). */
export function useGridItemState<R, K = undefined>(
  statics: GridStaticContextValue,
  select: (snapshot: GridSnapshot, key: K) => R,
  key?: K,
): R {
  const settled = use(GridSnapshotContext)!;
  return useItemState(statics.store, settled, select, key as K);
}

export function useGridStatic(part: string): GridStaticContextValue {
  const context = use(GridStaticContext);
  if (context === null) throw new Error(`${part} must be rendered inside a Grid.Root.`);
  return context;
}

/** The section the parts inside a `Head`, `Body` or `Foot` are in; `null` outside them. */
export const GridSectionContext = createContext<GridSectionContextValue | null>(null);

export interface GridSectionContextValue {
  readonly section: GridSection;
  /** Registers a mounted `Grid.Status` in this section (a `Body`). */
  readonly registerStatus: () => () => void;
}

/** One `Grid.Row`, for the parts inside it: static (the parts subscribe themselves, 17.11 rule 7). */
export interface GridRowContextValue {
  /** The Row's `value`; `null` in a `Head` or `Foot`. */
  readonly value: string | null;
  readonly section: GridSection;
  /** The Row's own `disabled`. */
  readonly disabled: boolean;
}

export const GridRowContext = createContext<GridRowContextValue | null>(null);

/** A `ColumnHeader`, for its `SortTrigger`: the column id. */
export const GridColumnContext = createContext<string | null>(null);
