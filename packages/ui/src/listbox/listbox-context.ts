"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import { useItemState } from "../internal/collection/use-collection-store.js";
import type {
  CollectionStore,
  SettledSnapshot,
  SnapshotFields,
} from "../internal/collection/use-collection-store.js";
import type { RealFocus } from "../internal/collection/use-real-focus.js";
import type { GroupLabelContextValue } from "../internal/use-group-label.js";
import type { Orientation } from "../internal/types.js";
import type { ValueSet } from "../internal/value-set.js";

/**
 * The item state of a Listbox (design/collection.md 17.11 rule 2): what the Options, the List and
 * the Label render from. One object per change, memoized on its fields.
 */
export interface ListboxSnapshot {
  /** The optimistic selection (`aria-selected`, `data-selected`). */
  readonly selected: ValueSet;
  /** The committed selection: an Option is pending while the two differ (17.6 rule 7). */
  readonly committed: ValueSet;
  /** The value action is in flight. */
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly required: boolean;
}

/**
 * What a Listbox's parts read from its Root and that changes after hydration
 * (design/collection.md 17.11 rule 2): in the Root's store, never in a context, so that an urgent
 * change does not reach a Suspense boundary in the List that is still dehydrated. Parts read it
 * with `useCollectionStore` / `useItemState` and a selector for their own value.
 */
export interface ListboxStoreState extends SnapshotFields<ListboxSnapshot> {
  /** No option is mounted and nothing is loading (`Empty`, `data-empty`). */
  readonly empty: boolean;
  /** A `Listbox.Status` is mounted inside the List, or the registry has not settled (`aria-busy`). */
  readonly loading: boolean;
  /** A `Listbox.Label` is mounted (the List's `aria-labelledby` names it only then). */
  readonly hasLabel: boolean;
  /** A `Listbox.Empty` is mounted (assumed until the first commit). */
  readonly hasEmpty: boolean;
  readonly orientation: Orientation;
  /** The Root's `form`, for the validity element. */
  readonly form: string | undefined;
}

/**
 * One Listbox: what its Root provides to every part (design/components/listbox.md 1). Only values
 * that never change (collection.md 17.11 rule 1): the context object keeps its identity for the
 * Root's lifetime.
 */
export interface ListboxContextValue {
  readonly ids: {
    readonly label: string;
    readonly list: string;
    /** `Listbox.Empty`'s id: the List's `aria-describedby` while Empty renders. */
    readonly empty: string;
    /** `${root}-option-`: an Option's id is this plus `encodeURIComponent(value)`. */
    readonly optionPrefix: string;
  };
  /** `multiple`, fixed at mount. */
  readonly multiple: boolean;
  /** Everything that changes (17.11 rule 2). */
  readonly store: CollectionStore<ListboxStoreState>;
  /** The validity element (listbox.md 7), rendered by the List with `required`. */
  readonly validityRef: RefObject<HTMLSelectElement | null>;
  /** The `name` the selection is posted under. */
  readonly name: string | undefined;
  /** Whether the user made the change of the selection that the List is showing; read once. */
  readonly takeEdit: () => boolean;
  /** The real-focus strategy (collection.md 17.4): the List attaches itself through it. */
  readonly focus: RealFocus;
  /** Registers a mounted Option; returns the unregistration. */
  readonly registerOption: (value: string, entry: CollectionItemEntry) => () => void;
  /** Registers a mounted `Listbox.Status` inside the List. */
  readonly registerStatus: () => () => void;
  /** Registers a mounted `Listbox.Label`. */
  readonly registerLabel: () => () => void;
  /** The List's ref: server content not registered yet keeps the List busy (collection.md 17.9). */
  readonly observeServerContent: (container: HTMLElement) => () => void;
  /** Registers a mounted `Listbox.Empty`. */
  readonly registerEmpty: () => () => void;
  /** The List's `keydown` (listbox.md 5); stable, it reads the latest Root. */
  readonly keyDown: (event: KeyboardEvent) => void;
  /**
   * An Option's events, stable: `click` is a pick, or a range with Shift (listbox.md 4);
   * `mouseDown` keeps a Shift+press from starting a text selection (collection.md 17.6 rule 5).
   */
  readonly optionEvents: {
    readonly click: (value: string, event: MouseEvent) => void;
    readonly mouseDown: (value: string, event: MouseEvent) => void;
  };
}

export const ListboxContext = createContext<ListboxContextValue | null>(null);

/**
 * The item state snapshot as of the last settled value action (collection.md 17.11 rule 1): it
 * changes only in the transition that ends an action, so what settles there (a rollback,
 * `data-pending` clearing) is rendered in that commit. Read through `useListboxItemState`.
 */
export const ListboxSnapshotContext = createContext<SettledSnapshot<ListboxSnapshot> | null>(null);

/** A part's own value of the Listbox's item state (collection.md 17.11 rule 4). */
export function useListboxItemState<R, K = undefined>(
  context: ListboxContextValue,
  select: (snapshot: ListboxSnapshot, key: K) => R,
  key?: K,
): R {
  const settled = use(ListboxSnapshotContext)!;
  return useItemState(context.store, settled, select, key as K);
}

export function useListboxContext(part: string): ListboxContextValue {
  const context = use(ListboxContext);
  if (context === null) {
    throw new Error(`${part} must be rendered inside a Listbox.Root.`);
  }
  return context;
}

/** Provided by `Listbox.List` (an Option outside a List warns; a Status inside marks loading). */
export const ListboxListContext = createContext<boolean>(false);

/** `Listbox.Group`: the id its `Listbox.GroupLabel` renders and its registration (conventions 1.1.1). */
export const ListboxGroupContext = createContext<GroupLabelContextValue | null>(null);
