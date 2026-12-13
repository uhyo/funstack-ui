"use client";
import { use } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useVirtualOption } from "../internal/collection/use-virtual-option.js";
import { useRender } from "../internal/use-render.js";
import { MultiSelectListContext, useMultiSelectContext } from "./multi-select-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `MultiSelect.Option`, passed to the function forms of `className`, `style`, `children`
 * and `render`.
 */
export interface MultiSelectOptionState<V extends string = string> {
  /** The Option's `value` prop. */
  readonly value: V;
  /** Optimistic: this option's value is in the optimistic selection. */
  readonly selected: boolean;
  /** `aria-activedescendant` points here (urgent). */
  readonly active: boolean;
  /** The value action is in flight and this option is being added or removed. */
  readonly pending: boolean;
  /** The Option's `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * Props of `MultiSelect.Option`.
 *
 * @see https://ui.funstack.work/components/multi-select
 */
export interface MultiSelectOptionProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"div">,
  | "id"
  | "role"
  | "aria-selected"
  | "aria-disabled"
  | "onClick"
  | "onPointerDown"
  | "onMouseDown"
  | "onPointerMove"
  | "className"
  | "style"
  | "children"
> {
  /** The value this option stands for. Unique within the MultiSelect; also its id fragment. */
  value: V;
  /**
   * The option's text for typeahead and for the label cache (`MultiSelect.Value`). Renders
   * nothing.
   *
   * @defaultValue the element's trimmed `textContent` at that moment
   */
  label?: string;
  /**
   * `aria-disabled`: shown, skipped by the arrow keys and typeahead, never toggled.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, MultiSelectOptionState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, MultiSelectOptionState<V>>;
  /** Rendered from optimistic state; must not suspend. */
  children?: StateValue<ReactNode, MultiSelectOptionState<V>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, MultiSelectOptionState<V>>;
}

/**
 * One choice: `<div role="option" id aria-selected>`, never focused (virtual focus through the
 * Trigger's `aria-activedescendant`). A click (or Enter or Space while it is active) toggles it:
 * `aria-selected` and `data-selected` flip at once, it shows `data-pending` until the change
 * commits, and the listbox stays open (design/components/multi-select.md B.5). Hovering makes it
 * active.
 *
 * Owned keys (conventions 1.2): `id` (derived from `value`), `role`, `aria-selected`,
 * `aria-disabled`, `onClick`, `onPointerDown`, `onMouseDown`, `onPointerMove`, `data-selected`,
 * `data-active`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/multi-select
 */
export function MultiSelectOption<V extends {} = string>(
  props: MultiSelectOptionProps<V & string>,
): ReactNode;
export function MultiSelectOption({
  value,
  label,
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: MultiSelectOptionProps) {
  const ctx = useMultiSelectContext("MultiSelect.Option");
  const inList = use(MultiSelectListContext);
  // Registration (B.4): the Root's registry drives the keys, typeahead, `Empty`, the
  // active option's revalidation and the label cache.
  const option = useVirtualOption({
    root: {
      optionPrefix: ctx.ids.optionPrefix,
      activeValue: ctx.activeValue,
      isSelected: ctx.isSelected,
      isPending: ctx.isPending,
      registerOption: ctx.registerOption,
      setActive: ctx.setActive,
      pick: ctx.toggle,
    },
    value,
    label,
    disabled: disabledProp,
    rest,
    render,
    inList,
    outsideListWarning:
      isDev &&
      "MultiSelect.Option: rendered outside a MultiSelect.List. Options belong in the listbox.",
  });
  const state: MultiSelectOptionState = option.state;

  return useRender<ComponentPropsWithRef<"div">, MultiSelectOptionState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: option.libraryProps,
    ref: option.ref,
    unavailable: option.unavailable,
  });
}

MultiSelectOption.displayName = "MultiSelectOption";
