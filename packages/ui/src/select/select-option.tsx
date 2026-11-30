"use client";
import { useEffectEvent, useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { syncPresence } from "../internal/form/sync-presence.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useHydratedMount } from "../internal/use-hydrated-mount.js";
import { useRender } from "../internal/use-render.js";
import { useSelectContext } from "./select-context.js";
import { useSelectPartRef } from "./select-dom.js";

/**
 * State of `Select.Option`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface SelectOptionState<V extends string = string> {
  /** The Option's `value` prop. */
  readonly value: V;
  /** Optimistic: true as soon as the user picks this option, before the action settles. */
  readonly selected: boolean;
  /** The Root is pending and this option is the optimistic target. */
  readonly pending: boolean;
  /**
   * Disabled by its own prop, a disabled `Select.Group`, or `Root disabled` (as `:disabled`); also
   * an unselected option while the Root is read-only.
   */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or its Field's): `data-readonly`. */
  readonly readOnly: boolean;
}

/**
 * Props of `Select.Option`.
 *
 * @see https://ui.funstack.work/components/select
 */
export interface SelectOptionProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"option">,
  "value" | "selected" | "className" | "style" | "children"
> {
  /** The option's value. Required: React cannot infer a value from rich children. */
  value: V;
  /**
   * Native `disabled`: not pickable, skipped by keyboard navigation.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, SelectOptionState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, SelectOptionState<V>>;
  /**
   * The option's content. Keep it readable as plain text: engines without customizable select
   * (Firefox today) show only the text. Give icons `aria-hidden` and no text. Avoid the `label`
   * attribute (Chromium names the option from it but shows the content).
   */
  children?: StateValue<ReactNode, SelectOptionState<V>>;
  /** Replace the rendered element. Must keep an `<option>`. */
  render?: RenderProp<ComponentPropsWithRef<"option">, SelectOptionState<V>>;
}

/**
 * One `<option>`. It never renders `selected`: the selection is the Root's `value={optimistic}`
 * plus the Root's re-apply for options that mount after the select's own commit (a Suspense
 * boundary or `use()` inside the select), which the Option reports from its mount layout effect.
 *
 * Owned keys: `value`, `selected` (never rendered), `disabled` (also while the Root is read-only
 * and this option is not the selected one), `data-selected`, `data-pending`, `data-disabled`,
 * `data-readonly`.
 *
 * @see https://ui.funstack.work/components/select
 */
export function SelectOption<V extends {} = string>(
  props: SelectOptionProps<V & string>,
): ReactNode;
export function SelectOption({
  value,
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: SelectOptionProps) {
  const ctx = useSelectContext("Select.Option");
  const selected = ctx.optimistic === value;
  const pending = ctx.pending && selected;
  const readOnly = ctx.readOnly;
  // Read-only (conventions 3.6.1 rule 6): the platform refuses a pick of a disabled option, so
  // every option but the selected one is disabled while the Root is read-only.
  const lockedOut = readOnly && !selected;
  const disabled = ctx.disabled || ctx.groupDisabled || disabledProp || lockedOut;
  const hydrated = useHydratedMount();
  const { ref, node } = useSelectPartRef<HTMLOptionElement>("Select.Option", "option");

  // Reads the mount render's values: for a hydrated option that is the hydration render, which
  // used the server snapshot (`hydrated === true`).
  const reportMount = useEffectEvent(() => {
    const el = node.current;
    if (el !== null) {
      // Hydration keeps server attributes that differ from the client render (React only warns);
      // an option hydrating after its Root can render a different state than the server did.
      syncPresence(el, "data-selected", selected);
      syncPresence(el, "data-pending", pending);
      syncPresence(el, "data-disabled", disabled);
      syncPresence(el, "data-readonly", readOnly);
    }
    ctx.optionMounted(el, hydrated);
  });
  useLayoutEffect(() => {
    reportMount();
  }, []);

  const state: SelectOptionState = { value, selected, pending, disabled, readOnly };

  return useRender<ComponentPropsWithRef<"option">, SelectOptionState>({
    defaultElement: "option",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      value,
      selected: undefined,
      // The Option's own prop and read-only: `Root disabled` and the Group disable natively
      // themselves.
      disabled: disabledProp || lockedOut,
      "data-selected": dataAttr(selected),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-readonly": dataAttr(readOnly),
    },
    ref,
  });
}

SelectOption.displayName = "SelectOption";
