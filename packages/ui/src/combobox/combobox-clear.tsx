"use client";
import { useCallback } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  MouseEvent,
  PointerEvent,
  ReactNode,
} from "react";
import { dataAttr } from "../internal/data-attr.js";
import { belongsToPopup } from "../internal/overlay/label-click.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { BUTTON_NAME, useNameWarning } from "../internal/use-name-warning.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useButtonRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useComboboxContext } from "./combobox-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Combobox.Clear`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ComboboxClearState {
  /** Optimistic selection; always `null` in multiple mode (read `values`). */
  readonly value: string | null;
  /** Optimistic selection as a list: pick order in multiple mode, `[value]` or `[]` otherwise. */
  readonly values: readonly string[];
  /** The text in the input (urgent). */
  readonly inputValue: string;
  /** Disabled by its own prop or by the Root, or while the Root is read-only. */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's): Clear is disabled too. */
  readonly readOnly: boolean;
}

/**
 * Props of `Combobox.Clear`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export interface ComboboxClearProps extends Omit<
  ComponentPropsWithRef<"button">,
  | "onClick"
  | "onPointerDown"
  | "onMouseDown"
  | "tabIndex"
  | "disabled"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Disables this button; the Root's `disabled` does too. Native `disabled` on a `<button>`; with
   * a link or component `render`, `aria-disabled="true"` instead.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ComboboxClearState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ComboboxClearState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ComboboxClearState>;
  /** Should render a `<button>`. */
  render?: RenderProp<ComponentPropsWithRef<"button">, ComboboxClearState>;
}

/**
 * The optional button that clears the combobox: `<button type="button" tabindex="-1">`. A click
 * empties the text (urgent) and dispatches `valueChangeAction(null)` (in multiple mode: one change
 * that removes every value, announced) unless nothing is selected;
 * the input keeps focus. Always rendered: hide it with CSS (`:placeholder-shown`) or `state`.
 * A click while the listbox is open closes it (the platform's light dismiss: the button is
 * outside the popup).
 *
 * Owned keys: `type` (on a `<button>`), `tabIndex`, `disabled`, `aria-disabled` (link or component
 * `render`), `onClick`, `onPointerDown`, `onMouseDown`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export function ComboboxClear({
  disabled: ownDisabled = false,
  className,
  style,
  children,
  render,
  ...rest
}: ComboboxClearProps) {
  const ctx = useComboboxContext("Combobox.Clear");
  // Read-only (conventions 3.6.1 rule 7): a part whose only job is to change the value.
  // Also its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, {
    disabled: ownDisabled || ctx.disabled || ctx.readOnly,
  });
  const { disabled } = avail;
  const { triggerRef } = ctx.popover;
  const ownRef = useCallback(
    (element: HTMLElement) => {
      belongsToPopup(element, triggerRef);
      return () => {};
    },
    [triggerRef],
  );
  const nameWarning = useNameWarning(
    isDev && "Combobox.Clear: the button has no accessible name. Give it an `aria-label`.",
    BUTTON_NAME,
  );
  const ref = useMergedRefs<HTMLElement>(ownRef, nameWarning);
  const state: ComboboxClearState = {
    value: ctx.value,
    values: ctx.values,
    inputValue: ctx.inputValue,
    disabled,
    readOnly: ctx.readOnly,
  };

  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    tabIndex: -1,
    ...disabledButton(render, avail).props,
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
    },
    onMouseDown: (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
    },
    // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      ctx.clear(event.nativeEvent);
    },
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(ctx.readOnly),
  };

  return useButtonRender<ComponentPropsWithRef<"button">, ComboboxClearState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
    unavailable: avail.unavailable,
  });
}

ComboboxClear.displayName = "ComboboxClear";
