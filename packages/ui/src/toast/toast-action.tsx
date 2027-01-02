"use client";
import { useLayoutEffect, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callAction } from "../internal/action/call-action.js";
import { dataAttr } from "../internal/data-attr.js";
import type {
  Action,
  Rejectable,
  RenderProp,
  StateValue,
  WhilePending,
} from "../internal/types.js";
import { usePureTrigger } from "../internal/action/use-pure-trigger.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useButtonRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { swallowSecondPress } from "../internal/overlay/second-press.js";
import type { ToastActionDetails, ToastItem } from "./toast.js";
import { useToastRootContext } from "./toast-context.js";

/**
 * State of `Toast.Action`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ToastActionState {
  /** This part's action is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or another button of its `ExclusiveActions` runs. Not set by pending. */
  readonly disabled: boolean;
  /** The toast this Action belongs to. */
  readonly toast: ToastItem;
}

/**
 * Props of `Toast.Action`.
 *
 * @see https://ui.funstack.work/components/toast
 */
export interface ToastActionProps extends Omit<
  ComponentPropsWithRef<"button">,
  "onClick" | "type" | "aria-disabled" | "className" | "style" | "children"
> {
  /**
   * Runs in this part's own transition: `data-pending` on the Action and the Root, the toast's
   * timer paused. When it resolves the toast closes with `reason: "activate"` (unless
   * `closeOnActivate` is `false`); a rejection keeps the toast, and the Action can be pressed
   * again; it is reported to the nearest `ActionErrorProvider`. A caught error counts as success
   * and closes the toast: to keep it, show the failure (`toast.update`) and call
   * `details.reject()`, which reports nothing (conventions 2.4.1).
   *
   * @defaultValue the toast's `action.action`
   */
  action?: Action<[details: ToastActionDetails & Rejectable]>;
  /**
   * Close the toast when the action resolves.
   *
   * @defaultValue `true`
   */
  closeOnActivate?: boolean;
  /**
   * What a click does while a promise this part's action returned is unsettled (a synchronous
   * action runs on every click). `"ignore"`: nothing (the click is
   * cancelled, `aria-disabled="true"` meanwhile): one Undo, one Retry. `"run"`: the action runs
   * again; the Action and the Root stay `data-pending` and the timer paused until every run has
   * settled. With `closeOnActivate` the toast then closes once, if the latest run resolved; a
   * rejected latest run keeps it, as in `"ignore"` mode.
   *
   * @defaultValue `"ignore"`
   */
  whilePending?: WhilePending;
  /**
   * Never runs the action. Native `disabled` on a `<button>` (owned; a `render` element cannot
   * re-enable it) and `data-disabled`. With a link or component `render`, `aria-disabled="true"`
   * instead and the click is cancelled (a disabled link does not navigate).
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * The button's content, or a function of the part's state.
   *
   * @defaultValue the toast's `action.label`
   */
  children?: StateValue<ReactNode, ToastActionState>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ToastActionState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ToastActionState>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, ToastActionState>;
}

/**
 * The toast's action button (Undo, Retry, View): a `button type="button"` whose `action` runs as
 * a transition. Renders nothing when neither the part nor the toast has an action. Never natively
 * disabled while pending: a second click meanwhile is ignored and the Action is `aria-disabled`,
 * unless `whilePending` is `"run"`.
 *
 * Owned keys (conventions 1.2), omitted from the props type: `type` (on a `<button>` only),
 * `onClick`, `aria-disabled`. Also owned: `disabled`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/toast
 */
export function ToastAction({
  action,
  closeOnActivate = true,
  whilePending,
  disabled: disabledProp = false,
  children,
  className,
  style,
  render,
  ...rest
}: ToastActionProps) {
  const root = useToastRootContext("Toast.Action");
  const effective = action ?? root.toast.action?.action;
  const trigger = usePureTrigger({ part: "Toast.Action", action: effective, whilePending });
  const { pending } = trigger;
  const [token] = useState(() => ({}));
  const { setActionPending } = root;

  // The Root (and through it the Viewport's timer) sees this part's pending state.
  useLayoutEffect(() => {
    if (!pending) return;
    setActionPending(token, true);
    return () => setActionPending(token, false);
  }, [pending, setActionPending, token]);

  // Its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: disabledProp });
  // Not natively: a part that its group blocks keeps the focus (conventions 2.5.2).
  const disabled = avail.disabled || trigger.blocked;
  const disabledProps = disabledButton(render, avail).props;
  const state: ToastActionState = { pending, disabled, toast: root.toast };

  // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
  const onClick = (event: MouseEvent<HTMLElement>): void => {
    if (effective === undefined) return;
    const native = event.nativeEvent;
    const details = createActionDetails(native, { id: root.toast.id });
    // When ignoring, a second click while this Action's own promise is unsettled starts nothing and
    // is cancelled (the hook's guard): one Undo, one Retry.
    trigger.runActivation(
      event,
      () => callAction("Toast.Action", details, effective),
      () => {
        // Closing is idempotent: a dismissal meanwhile already closed it.
        if (!closeOnActivate) return;
        // Conventions 3.9.21: the next toast moves to this place, and a double click is for one.
        // The target itself: a pending label may have replaced what was clicked in the button.
        if (native.target instanceof Element)
          swallowSecondPress(native.target, native, () => false);
        root.close("activate", native);
      },
    );
  };

  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    disabled: disabledProps.disabled,
    onClick,
    // While the action's promise is unsettled when ignoring (conventions 3.6), and when disabled on a link
    // or component `render`; native `disabled` wins. Owned, so an idle Action removes a render
    // element's own.
    ...trigger.pendingProps(disabledProps),
    "data-disabled": dataAttr(disabled),
  };

  const element = useButtonRender<ComponentPropsWithRef<"button">, ToastActionState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children: children ?? root.toast.action?.label,
    props: rest,
    libraryProps,
    unavailable: avail.unavailable,
    // Ignoring while its own promise is unsettled (conventions 2.5.1, 3.6.2).
    ignoresNow: trigger.ignoring ? trigger.ignoresNow : undefined,
  });
  return effective === undefined ? null : element;
}

ToastAction.displayName = "ToastAction";
