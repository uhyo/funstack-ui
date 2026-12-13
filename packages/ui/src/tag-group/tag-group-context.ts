"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";

/** One TagGroup: what its Root provides to every part (design/components/tag-group.md 1). */
export interface TagGroupContextValue {
  readonly ids: {
    /** `TagGroup.Label`'s id: the List's `aria-labelledby` while a Label is mounted. */
    readonly label: string;
    /** `TagGroup.Empty`'s id: the List's `aria-describedby` while Empty renders. */
    readonly empty: string;
  };
  /** The values whose removal is in flight, hidden (tag-group.md 3). */
  readonly removing: readonly string[];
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

/** Provided by `TagGroup.List` (a Tag outside a List warns; an Empty inside warns). */
export const TagGroupListContext = createContext<boolean>(false);

/**
 * What a `TagGroup.Remove` reads from its Root, apart from the changing context above, so that a
 * removal re-renders no Remove (collection.md 17.8). Changes only with `hasAction`.
 */
export interface TagGroupRemoveContextValue {
  readonly remove: TagGroupContextValue["remove"];
  readonly registerRemove: TagGroupContextValue["registerRemove"];
  readonly hasAction: boolean;
}

export const TagGroupRemoveContext = createContext<TagGroupRemoveContextValue | null>(null);

/** Provided by `TagGroup.Tag` to its `TagGroup.Remove`. */
export interface TagGroupTagContextValue {
  readonly value: string;
  /** The Tag's own `disabled` or the Root's. */
  readonly disabled: boolean;
}

export const TagGroupTagContext = createContext<TagGroupTagContextValue | null>(null);
