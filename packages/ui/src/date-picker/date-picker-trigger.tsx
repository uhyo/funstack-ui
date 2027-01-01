"use client";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { toggleFromTrigger, usePopoverTrigger } from "../internal/overlay/use-popover-trigger.js";
import type { PopoverTriggerHookState } from "../internal/overlay/use-popover-trigger.js";
import { useToolbarContext } from "../internal/toolbar-context.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { availability, useButtonRender } from "../internal/use-render.js";
import { useDatePickerContext } from "./date-picker-context.js";

/**
 * State of `DatePicker.Trigger`. `pending`: the popup is about to open, or the day is being saved.
 * `disabled`: also while the Root is disabled or read-only.
 */
export type DatePickerTriggerState = PopoverTriggerHookState;

/**
 * Props of `DatePicker.Trigger`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export interface DatePickerTriggerProps extends Omit<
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
   * The button's own; it is also disabled while the Root is disabled or read-only.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DatePickerTriggerState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DatePickerTriggerState>;
  /** The icon or the text, or a function of the part's state. */
  children?: StateValue<ReactNode, DatePickerTriggerState>;
  /** Should render a `<button>`, as `Popover.Trigger`. */
  render?: RenderProp<ComponentPropsWithRef<"button">, DatePickerTriggerState>;
}

/**
 * Opens and closes the popup: a `<button type="button" popovertarget>` and a Tab stop. Defaults that the
 * consumer's replace: `aria-label` (`"Choose date"`, English: conventions 11), `aria-haspopup`
 * (`"dialog"`).
 *
 * Owned keys (conventions 1.2): those of `Popover.Trigger`; `data-pending` also while the day is being
 * saved.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerTrigger({
  disabled = false,
  className,
  style,
  children,
  render,
  ...rest
}: DatePickerTriggerProps) {
  const ctx = useDatePickerContext("DatePicker.Trigger");
  const toolbar = useToolbarContext();
  const avail = availability(rest, render, { disabled: disabled || ctx.locked });
  const { popover } = ctx;
  const { state, libraryProps, ref } = usePopoverTrigger(popover, {
    part: "DatePicker.Trigger",
    ...avail,
    render,
    alwaysFocusable: toolbar !== null,
    actionPending: ctx.owner.pending,
    onActivate: (event) => {
      toggleFromTrigger(popover, event.nativeEvent, () => ctx.commitDraft(event.nativeEvent));
    },
  });

  return useButtonRender<ComponentPropsWithRef<"button">, DatePickerTriggerState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: { "aria-label": "Choose date", "aria-haspopup": "dialog", ...rest },
    libraryProps,
    ref,
    unavailable: avail.unavailable,
  });
}

DatePickerTrigger.displayName = "DatePickerTrigger";
