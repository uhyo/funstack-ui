"use client";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { dataAttr } from "../internal/data-attr.js";
import { cancelKeyRepeat } from "../internal/key-repeat.js";
import { useToolbarContext } from "../internal/toolbar-context.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useButtonRender,
} from "../internal/use-render.js";

/**
 * State of `Toggle`, passed to the function forms of `className`, `style`, `children` and `render`.
 */
export interface ToggleState {
  /** Optimistic pressed state: what the user sees, including an in-flight change. */
  readonly pressed: boolean;
  /** An action dispatched by this Toggle is in flight (including the resulting render). */
  readonly pending: boolean;
  /** The `disabled` prop. */
  readonly disabled: boolean;
}

/** Details passed as the second argument of `pressedChangeAction`. */
export interface TogglePressedChangeDetails extends ActionDetails {
  /**
   * Always `"activate"`: a button has no platform path (no form reset, no find-in-page). The
   * field exists because every change details type has it (conventions 2.2), so one handler
   * types against every component.
   */
  readonly reason: ChangeReason;
}

/**
 * Props of `Toggle`.
 *
 * @see https://ui.funstack.work/components/toggle
 */
export interface ToggleProps extends Omit<
  ComponentPropsWithRef<"button">,
  "onClick" | "type" | "aria-pressed" | "aria-disabled" | "className" | "style" | "children"
> {
  /** Controlled pressed state. `undefined` means uncontrolled. */
  pressed?: boolean;
  /**
   * Initial pressed state in uncontrolled mode.
   *
   * @defaultValue `false`
   */
  defaultPressed?: boolean;
  /**
   * Called with the next pressed state on every user-initiated change. Runs inside the Toggle's
   * transition; may be sync or async. A rejection rolls the change back and is reported to the
   * nearest `ActionErrorProvider`.
   *
   * A `setState` placed after your own `await` is not a Transition update; wrap it in
   * `startTransition` (React limitation).
   */
  pressedChangeAction?: ChangeAction<boolean, TogglePressedChangeDetails>;
  /**
   * Never dispatches. Native `disabled` on a `<button>`; with a link or component `render`,
   * `aria-disabled="true"` instead (the element stays focusable). Inside a `Toolbar.Root`,
   * `aria-disabled="true"` on every element, so the button stays in the toolbar's arrow sequence
   * (APG Toolbar, conventions 3.6). A click runs no `onClick` (a `render` element's included)
   * and is cancelled; a `render` element's own `disabled` disables the Toggle too (conventions
   * 3.6.2).
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ToggleState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ToggleState>;
  /** Rendered from optimistic state inside the button; must not suspend. */
  children?: StateValue<ReactNode, ToggleState>;
  /** Replace the rendered element (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, ToggleState>;
}

/**
 * A two-state button (WAI-ARIA "Button" pattern, toggle variant). Renders
 * `<button type="button" aria-pressed>`; the pressed state flips optimistically and the element
 * carries `data-pending` while `pressedChangeAction` is in flight.
 *
 * No `transition` prop: everything it renders is optimistic (conventions 5.1). Animate the flip
 * with a CSS `transition` on `[data-pressed]`; to animate the commit that ends the action, wrap
 * the content in your own `<ViewTransition>` keyed on the `fsui-toggle` types.
 *
 * Owned keys (conventions 1.5): `type` (on a `<button>`), `aria-pressed`, `disabled`,
 * `aria-disabled` (inside a Toolbar, or a link or component `render`), `data-pressed`,
 * `data-pending`, `data-disabled`, `onClick`, `onKeyDown`; while disabled and not natively disabled, also
 * `commandfor`, `command` and `popoverTarget`, removed (conventions 3.6.2 rule 5).
 *
 * @see https://ui.funstack.work/components/toggle
 */
export function Toggle({
  pressed,
  defaultPressed,
  pressedChangeAction,
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: ToggleProps) {
  const toolbar = useToolbarContext();
  const { optimistic, pending, dispatch } = useControllableAction<
    boolean,
    TogglePressedChangeDetails
  >({
    controlled: pressed,
    defaultValue: defaultPressed,
    initialValue: false,
    action: pressedChangeAction,
    transitionTypes: (next) => transitionTypes("toggle", next ? "press" : "release"),
    warn: { component: "Toggle", prop: "pressed" },
    log: { component: "Toggle", state: "pressed" },
  });

  const avail = availability(rest, render, { disabled: disabledProp });
  const { disabled } = avail;
  const state: ToggleState = { pressed: optimistic, pending, disabled };

  const element = useButtonRender<ComponentPropsWithRef<"button">, ToggleState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    // Pass-through layer: a `render` element's own props win over these (its `type` included).
    // `type="button"` only on a real button; an `<a>` or a component element does not get it.
    props: rendersButton(render) ? { ...rest, type: "button" } : rest,
    // Library-controlled layer: wins over a `render` element's props.
    libraryProps: {
      // Owned so that native disabledness, `data-disabled` and the refused click always agree: a
      // `render` element cannot re-enable (`disabled={false}`) the button; its `disabled` joins
      // the prop (conventions 3.6.2). Inside a Toolbar a disabled Toggle stays focusable and in
      // the arrow sequence (3.6).
      ...disabledButton(render, avail, { alwaysFocusable: toolbar !== null }).props,
      "aria-pressed": optimistic,
      "data-pressed": dataAttr(optimistic),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
      // Once for a held Enter (conventions 3.9.20).
      onKeyDown: cancelKeyRepeat,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        dispatch(!optimistic, createActionDetails(event.nativeEvent, { reason: "activate" }));
      },
    },
    unavailable: avail.unavailable,
  });

  return element;
}

Toggle.displayName = "Toggle";
