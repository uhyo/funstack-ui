"use client";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import type { RenderProp, StateValue } from "../internal/types.js";
import { usePopoverTrigger } from "../internal/overlay/use-popover-trigger.js";
import type { PopoverTriggerHookState } from "../internal/overlay/use-popover-trigger.js";
import { useToolbarContext } from "../internal/toolbar-context.js";
import { availability, useButtonRender } from "../internal/use-render.js";
import { usePopoverContext } from "./popover-context.js";

/**
 * State of `Popover.Trigger`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export type PopoverTriggerState = PopoverTriggerHookState;

/**
 * Props of `Popover.Trigger`.
 *
 * @see https://ui.funstack.work/components/popover
 */
export interface PopoverTriggerProps extends Omit<
  ComponentPropsWithRef<"button">,
  | "onClick"
  | "type"
  | "aria-disabled"
  | "aria-expanded"
  | "commandfor"
  | "command"
  | "popoverTarget"
  | "popoverTargetAction"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Never dispatches. Native `disabled` on a `<button>` (no longer an invoker); in library mode
   * with a link or component `render`, and in every mode inside a `Toolbar.Root` (conventions
   * 3.6), `aria-disabled="true"` instead: the element stays focusable, with no `popovertarget`.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, PopoverTriggerState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, PopoverTriggerState>;
  /** Rendered from optimistic state; must not suspend. */
  children?: StateValue<ReactNode, PopoverTriggerState>;
  /**
   * Should render a `<button>`; another element works only in library mode (click handler), and
   * a press on it while the popup is open is a light dismiss rather than the awaited close.
   */
  render?: RenderProp<ComponentPropsWithRef<"button">, PopoverTriggerState>;
}

/**
 * The toggle: `<button type="button" popovertarget>`, with no `aria-expanded`: the browser exposes
 * the popover's state on its invoker. In JS-free mode the browser toggles the popover and the
 * Popup keeps `data-open` current. In library mode the click is cancelled (so the toggle does not
 * run) and dispatched through the Root's transition: an open, or a library-owned close while open.
 * The button shows optimistic `data-open` and `data-pending` until the change has landed; a
 * non-button `render` renders `aria-expanded` from the shown popup (in the top layer).
 *
 * Owned keys (conventions 1.2), omitted from the props type: `type` (on a `<button>` only),
 * `aria-disabled` (library mode, link or component `render`, or inside a Toolbar),
 * `popoverTarget`, `aria-expanded`, `onClick` (library mode); `commandfor`, `command` and
 * `popoverTargetAction` (never written). Also owned: `disabled`, `data-open`, `data-pending`,
 * `data-disabled`. `aria-haspopup` and
 * `aria-controls` pass through.
 *
 * @see https://ui.funstack.work/components/popover
 */
export function PopoverTrigger({
  disabled = false,
  className,
  style,
  children,
  render,
  ...rest
}: PopoverTriggerProps) {
  const ctx = usePopoverContext("Popover.Trigger");
  // Inside a Toolbar a disabled Trigger stays focusable and in the arrow sequence (conventions
  // 3.6).
  const toolbar = useToolbarContext();
  // Its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, { disabled });
  const { state, libraryProps, ref } = usePopoverTrigger(ctx, {
    part: "Popover.Trigger",
    ...avail,
    render,
    alwaysFocusable: toolbar !== null,
  });

  return useButtonRender<ComponentPropsWithRef<"button">, PopoverTriggerState>({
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

PopoverTrigger.displayName = "PopoverTrigger";
