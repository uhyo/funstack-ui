"use client";
import { useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithRef, MouseEvent, PointerEvent, RefCallback } from "react";
import { dataAttr } from "../data-attr.js";
import { isFromPopup } from "../popup-boundary.js";
import { useDevWarning } from "../use-dev-warning.js";
import { availability } from "../use-render.js";
import type { DataAttributes } from "../use-render.js";
import { optionId } from "./use-collection-registry.js";
import type { CollectionItemEntry } from "./use-collection-registry.js";

// The body of a virtual-focus Option (design/collection.md 17.4), shared by `Combobox.Option`
// and `MultiSelect.Option` (design/components/combobox.md 7.1 and 14, multi-select.md B.4):
// registration, the state, and the owned props of a `div[role=option]` that is never focused.

/** What an Option reads of its Root. */
export interface VirtualOptionRoot {
  readonly optionPrefix: string;
  readonly activeValue: string | null;
  readonly isSelected: (value: string) => boolean;
  readonly isPending: (value: string) => boolean;
  readonly registerOption: (value: string, entry: CollectionItemEntry) => () => void;
  readonly setActive: (value: string) => void;
  /** A click: Combobox accepts, MultiSelect toggles. */
  readonly pick: (value: string, event: Event) => void;
}

export interface VirtualOptionInput {
  readonly root: VirtualOptionRoot;
  readonly value: string;
  readonly label: string | undefined;
  /** The `disabled` prop. */
  readonly disabled: boolean;
  /** The pass-through props and `render`, for `availability` (conventions 3.6.2). */
  readonly rest: object;
  readonly render: unknown;
  /** Rendered inside its List; the development warning otherwise. */
  readonly inList: boolean;
  readonly outsideListWarning: string | false;
}

/** The state every listbox Option exposes. */
export interface VirtualOptionState {
  readonly value: string;
  readonly selected: boolean;
  readonly active: boolean;
  readonly pending: boolean;
  readonly disabled: boolean;
}

export interface VirtualOption {
  readonly state: VirtualOptionState;
  readonly libraryProps: ComponentPropsWithRef<"div"> & DataAttributes;
  readonly ref: RefCallback<HTMLElement>;
  readonly unavailable: boolean;
}

const preventDefault = (event: { preventDefault(): void }) => event.preventDefault();

/**
 * One option: registers with the Root's registry (in a layout effect, so the arrow keys, `Empty`,
 * the revalidation and the label cache see it in the commit that mounts it), computes the state,
 * and returns the owned props: `id`, `role`, `aria-selected`, `aria-disabled`, the click that
 * picks, the presses that keep focus on the surface, the hover that makes it active, and the
 * `data-*` state. Pass the result to `useRender` with `unavailable`.
 */
export function useVirtualOption({
  root,
  value,
  label,
  disabled: disabledProp,
  rest,
  render,
  inList,
  outsideListWarning,
}: VirtualOptionInput): VirtualOption {
  // Its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: disabledProp });
  const { disabled } = avail;
  useDevWarning(!inList, outsideListWarning);
  const { registerOption } = root;

  const elementRef = useRef<HTMLElement | null>(null);
  const ref = useCallback((element: HTMLElement) => {
    elementRef.current = element;
    return () => {
      if (elementRef.current === element) elementRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    // A new entry for a changed `label` or `disabled` too, so the label cache learns the text
    // again (combobox.md 2.3); virtual focus has no focused item to keep (17.5 is real focus).
    return registerOption(value, { element, label, disabled, parent: null });
  }, [registerOption, value, label, disabled]);

  const selected = root.isSelected(value);
  const state: VirtualOptionState = {
    value,
    selected,
    active: root.activeValue === value,
    pending: root.isPending(value),
    disabled,
  };

  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: optionId(root.optionPrefix, value),
    role: "option",
    "aria-selected": selected,
    "aria-disabled": disabled ? true : undefined,
    // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      if (isFromPopup(event.currentTarget, event.target)) return;
      root.pick(value, event.nativeEvent);
    },
    // The surface keeps focus, also for an Option rendered outside a Popup.
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => preventDefault(event),
    onMouseDown: (event: MouseEvent<HTMLDivElement>) => preventDefault(event),
    onPointerMove: () => {
      if (!disabled && root.activeValue !== value) root.setActive(value);
    },
    "data-selected": dataAttr(selected),
    "data-active": dataAttr(state.active),
    "data-pending": dataAttr(state.pending),
    "data-disabled": dataAttr(disabled),
  };

  return { state, libraryProps, ref, unavailable: avail.unavailable };
}
