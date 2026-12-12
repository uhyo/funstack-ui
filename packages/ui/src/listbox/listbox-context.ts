"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import type { RealFocus } from "../internal/collection/use-real-focus.js";
import type { GroupLabelContextValue } from "../internal/use-group-label.js";
import type { Orientation } from "../internal/types.js";

/** One Listbox: what its Root provides to every part (design/components/listbox.md 1). */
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
  readonly orientation: Orientation;
  /** The optimistic selection as a list (pick order); one value or none in single mode. */
  readonly values: readonly string[];
  /** `value` is in the optimistic selection (`aria-selected`, `data-selected`). */
  readonly isSelected: (value: string) => boolean;
  /** `data-pending` of an Option: its optimistic and committed selection differ (17.6 rule 7). */
  readonly isPending: (value: string) => boolean;
  /** The value action is in flight. */
  readonly pending: boolean;
  /** No option is mounted and nothing is loading (`Empty`, `data-empty`). */
  readonly empty: boolean;
  /** A `Listbox.Status` is mounted inside the List (`aria-busy`). */
  readonly loading: boolean;
  /** A `Listbox.Label` is mounted (the List's `aria-labelledby` names it only then). */
  readonly hasLabel: boolean;
  /** A `Listbox.Empty` is mounted (assumed until the first commit). */
  readonly hasEmpty: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly required: boolean;
  /** The Root's `form`, for the validity element. */
  readonly form: string | undefined;
  /** The validity element (listbox.md 7), rendered by the List with `required`. */
  readonly validityRef: RefObject<HTMLSelectElement | null>;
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
  /** The List's `keydown` (listbox.md 5). */
  readonly keyDown: (event: KeyboardEvent) => void;
  /**
   * An Option's events, stable (the Option's view is memoized, collection.md 17.8): `click` is a
   * pick, or a range with Shift (listbox.md 4); `mouseDown` keeps a Shift+press from starting a
   * text selection (collection.md 17.6 rule 5).
   */
  readonly optionEvents: {
    readonly click: (value: string, event: MouseEvent) => void;
    readonly mouseDown: (value: string, event: MouseEvent) => void;
  };
}

export const ListboxContext = createContext<ListboxContextValue | null>(null);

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
