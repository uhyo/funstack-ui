"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import type { CollectionStore } from "../internal/collection/use-collection-store.js";

/**
 * What a TagGroup's parts read from its Root and that changes after hydration
 * (design/collection.md 17.11 rule 2): in the Root's store, never in a context, so that a change
 * does not reach a Suspense boundary in the List that is still dehydrated. Parts read it with
 * `useCollectionStore` and a selector for their own value.
 */
export interface TagGroupStoreState {
  /** The values whose removal is in flight, hidden (tag-group.md 3). */
  readonly removing: readonly string[];
  /**
   * How many removals had ended when this value was rendered: a Tag whose context holds a later
   * epoch renders from the context, which is newer (`TagGroupRemovingContext`).
   */
  readonly epoch: number;
  /** A `removeAction` dispatched through this Root is in flight. */
  readonly pending: boolean;
  readonly disabled: boolean;
  /** No Tag is mounted and the registry has settled (`Empty`, `data-empty`; collection.md 17.9). */
  readonly empty: boolean;
  /** A `TagGroup.Label` is mounted (the List names it only then; conventions 1.1.1). */
  readonly hasLabel: boolean;
  /** A `TagGroup.Empty` is mounted (it describes the empty List; tag-group.md 6). */
  readonly hasEmpty: boolean;
  /** The Root has a `removeAction` (a Remove without one warns). */
  readonly hasAction: boolean;
}

/**
 * One TagGroup: what its Root provides to every part (design/components/tag-group.md 1). Only
 * values that never change (collection.md 17.11 rule 1): the object keeps its identity for the
 * Root's lifetime.
 */
export interface TagGroupContextValue {
  readonly ids: {
    /** `TagGroup.Label`'s id: the List's `aria-labelledby` while a Label is mounted. */
    readonly label: string;
    /** `TagGroup.Empty`'s id: the List's `aria-describedby` while Empty renders. */
    readonly empty: string;
  };
  /** Everything that changes (17.11 rule 2). */
  readonly store: CollectionStore<TagGroupStoreState>;
  /** The List (the focus fallback of tag-group.md 5 and the announcement's target). */
  readonly listRef: RefObject<HTMLElement | null>;
  /** The List's ref callback: the container ref and the 17.9 server-content scan. */
  readonly attachList: (element: HTMLElement) => () => void;
  /** Registers a mounted Tag; returns the unregistration (collection.md 17.3). */
  readonly registerTag: (value: string, entry: CollectionItemEntry) => () => void;
  /** Registers a mounted `TagGroup.Remove` of the Tag with `value` (focus target, text skip). */
  readonly registerRemove: (value: string, element: HTMLElement) => () => void;
  /** Registers a mounted `TagGroup.Label`. */
  readonly registerLabel: () => () => void;
  /** Registers a mounted `TagGroup.Empty`, rendering or not. */
  readonly registerEmpty: () => () => void;
  /**
   * Stable: a press on the Remove of the Tag with `value` (tag-group.md 3). Announces and
   * dispatches; does nothing while disabled or without a `removeAction`.
   */
  readonly remove: (value: string, event: Event) => void;
}

export const TagGroupContext = createContext<TagGroupContextValue | null>(null);

export function useTagGroupContext(part: string): TagGroupContextValue {
  const context = use(TagGroupContext);
  if (context === null) {
    throw new Error(`${part} must be rendered inside a TagGroup.Root.`);
  }
  return context;
}

/** The removing set as the Root rendered it in the transition that ended a removal. */
export interface TagGroupEndedRemovals {
  /** How many removals had ended (the Root's counter, moved in each one's transition). */
  readonly epoch: number;
  readonly removing: readonly string[];
}

/**
 * The removing set of the transition that ended the latest removal (resolved or rejected). It
 * changes only in that transition (collection.md 17.11 rule 1), so a tag that comes back (a
 * rejected removal) renders in the commit that ends the action, inside its view transition
 * (tag-group.md 8). The urgent hide comes from the store, which is published after each commit:
 * a Tag reads the context while its epoch is newer than the store's, the store otherwise.
 */
export const TagGroupRemovingContext = createContext<TagGroupEndedRemovals>({
  epoch: 0,
  removing: [],
});

/** Whether the Tag with `value` is hidden: see `TagGroupRemovingContext`. */
export function isRemoving(
  s: TagGroupStoreState,
  ended: TagGroupEndedRemovals,
  value: string,
): boolean {
  return (ended.epoch > s.epoch ? ended.removing : s.removing).includes(value);
}

/** Provided by `TagGroup.List` (a Tag outside a List warns; an Empty inside warns). */
export const TagGroupListContext = createContext<boolean>(false);

/**
 * Provided by `TagGroup.Tag` to its `TagGroup.Remove`: static facts only; the Remove reads the
 * Root's `disabled` from the store itself (collection.md 17.11 rule 7).
 */
export interface TagGroupTagContextValue {
  readonly value: string;
  /** The Tag's own `disabled` prop. */
  readonly disabled: boolean;
}

export const TagGroupTagContext = createContext<TagGroupTagContextValue | null>(null);
