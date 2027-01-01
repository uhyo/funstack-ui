"use client";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { swallowSecondPress } from "../internal/overlay/second-press.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { TEXT_NAME, useNameWarning } from "../internal/use-name-warning.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useButtonRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import type { ToastItem } from "./toast.js";
import { useToastRootContext } from "./toast-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Toast.Close`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ToastCloseState {
  /** The `disabled` prop. */
  readonly disabled: boolean;
  /** The toast this Close belongs to. */
  readonly toast: ToastItem;
}

/**
 * Props of `Toast.Close`.
 *
 * @see https://ui.funstack.work/components/toast
 */
export interface ToastCloseProps extends Omit<
  ComponentPropsWithRef<"button">,
  "onClick" | "type" | "aria-disabled" | "className" | "style" | "children"
> {
  /**
   * Never closes. Native `disabled` on a `<button>` (owned; a `render` element cannot re-enable
   * it) and `data-disabled`. With a link or component `render`, `aria-disabled="true"` instead
   * and the click is cancelled (a disabled link does not navigate).
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ToastCloseState>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ToastCloseState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ToastCloseState>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, ToastCloseState>;
}

/**
 * Dismisses the toast (`reason: "dismiss"`, the same as Escape). Label it yourself (`aria-label`
 * or text). No Invoker Command: `hide-popover` would hide the whole region.
 *
 * Owned keys (conventions 1.2), omitted from the props type: `type` (on a `<button>` only),
 * `aria-disabled`, `onClick`. Also owned: `disabled`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/toast
 */
export function ToastClose({
  disabled: disabledProp = false,
  children,
  className,
  style,
  render,
  ...rest
}: ToastCloseProps) {
  const root = useToastRootContext("Toast.Close");
  // Its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: disabledProp });
  const { disabled } = avail;

  const devRef = useNameWarning(
    isDev && "Toast.Close: the button has no accessible name. Give it text or an `aria-label`.",
    TEXT_NAME,
  );

  // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
  const onClick = (event: MouseEvent<HTMLElement>): void => {
    // Conventions 3.9.21: the next toast moves to this place, and a double click is for one.
    swallowSecondPress(event.currentTarget, event.nativeEvent, () => false);
    root.close("dismiss", event.nativeEvent);
  };

  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    // Owned (both keys): a render element must not re-enable a disabled Close.
    ...disabledButton(render, avail).props,
    onClick,
    "data-disabled": dataAttr(disabled),
  };

  return useButtonRender<ComponentPropsWithRef<"button">, ToastCloseState>({
    defaultElement: "button",
    render,
    state: { disabled, toast: root.toast },
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref: devRef,
    unavailable: avail.unavailable,
  });
}

ToastClose.displayName = "ToastClose";
