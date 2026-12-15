"use client";
import { use } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useVirtualOption } from "../internal/collection/use-virtual-option.js";
import { useRender } from "../internal/use-render.js";
import { ComboboxListContext, useComboboxContext } from "./combobox-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Combobox.Option`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ComboboxOptionState<V extends string = string> {
  /** The Option's `value` prop. */
  readonly value: V;
  /** Optimistic: this option's value is (in) the optimistic selection. */
  readonly selected: boolean;
  /** `aria-activedescendant` points here (urgent). */
  readonly active: boolean;
  /**
   * The selection is pending and this option is its optimistic target; in multiple mode, the
   * option is being added or removed (its optimistic and committed selection differ).
   */
  readonly pending: boolean;
  /** The Option's `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * Props of `Combobox.Option`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export interface ComboboxOptionProps<V extends string = string> extends Omit<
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
  /** The selection this option stands for. Unique within the Combobox; also its id fragment. */
  value: V;
  /**
   * The text written into the input when this option is accepted. Not used for matching: the
   * library filters nothing.
   *
   * Also the selection's stored name, which focus leaving reverts edited text to: the option
   * stores it as it mounts and whenever `label` changes. Pass `label` when the text can change
   * under a mounted option (a language switch); a change of the children alone is not seen.
   *
   * @defaultValue the element's trimmed `textContent` at that moment
   */
  label?: string;
  /**
   * `aria-disabled`: shown, skipped by the arrow keys, never accepted.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ComboboxOptionState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ComboboxOptionState<V>>;
  /** Rendered from optimistic state; must not suspend. */
  children?: StateValue<ReactNode, ComboboxOptionState<V>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ComboboxOptionState<V>>;
}

/**
 * One result: `<div role="option" id aria-selected>`, never focused (virtual focus through the
 * input's `aria-activedescendant`). A click (or Enter while it is active) accepts it: the input
 * text becomes its label at once, it shows `data-selected` and `data-pending`, and the listbox
 * closes when `valueChangeAction` settles. Hovering makes it active.
 *
 * Owned keys (conventions 1.2): `id` (derived from `value`), `role`, `aria-selected`,
 * `aria-disabled`, `onClick`, `onPointerDown`, `onMouseDown`, `onPointerMove`, `data-selected`,
 * `data-active`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export function ComboboxOption<V extends {} = string>(
  props: ComboboxOptionProps<V & string>,
): ReactNode;
export function ComboboxOption({
  value,
  label,
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: ComboboxOptionProps) {
  const ctx = useComboboxContext("Combobox.Option");
  const inList = use(ComboboxListContext);
  // Registration (design 14): the Root's registry drives the arrow keys, `Empty`, the active
  // option's revalidation, the announcements and the label cache.
  const option = useVirtualOption({
    root: {
      optionPrefix: ctx.ids.optionPrefix,
      activeValue: ctx.activeValue,
      isSelected: ctx.isSelected,
      isPending: ctx.isPending,
      registerOption: ctx.registerOption,
      setActive: ctx.setActive,
      pick: ctx.accept,
    },
    value,
    label,
    disabled: disabledProp,
    rest,
    render,
    inList,
    outsideListWarning:
      isDev && "Combobox.Option: rendered outside a Combobox.List. Options belong in the listbox.",
  });
  const state: ComboboxOptionState = option.state;

  return useRender<ComponentPropsWithRef<"div">, ComboboxOptionState>({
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

ComboboxOption.displayName = "ComboboxOption";
