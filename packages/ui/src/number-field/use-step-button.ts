"use client";
import { useEffect, useId, useRef } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { dataAttr } from "../internal/data-attr.js";
import { isRendered } from "../internal/is-rendered.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useButtonRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { isAtBound } from "./number-field-arithmetic.js";
import { useNumberFieldContext } from "./number-field-context.js";
import type { NumberFieldContextValue, StepDirection } from "./number-field-context.js";

const isDev = process.env.NODE_ENV !== "production";

/** First repeat after the press, then the interval between repeats (Base UI, React Aria). */
const HOLD_DELAY = 400;
const HOLD_INTERVAL = 60;

interface ActiveHold {
  readonly pointerId: number;
  readonly detach: () => void;
}

export interface StepButtonHandlers {
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onClick: (event: ReactMouseEvent<HTMLElement>) => void;
  readonly onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
}

/**
 * Disabled by the platform rather than by a prop: an ancestor `<fieldset disabled>` disables the
 * button and the visible input, which then match `:disabled` while the part's state does not see
 * it. Pointer events still reach a natively disabled button (Chromium and Firefox, #180), so the
 * press handler reads this at the press (conventions 3.6).
 */
function inheritsDisabled(ctx: NumberFieldContextValue, element: HTMLElement): boolean {
  return element.matches(":disabled") || (ctx.visibleRef.current?.matches(":disabled") ?? false);
}

/**
 * The press-and-hold of `NumberField.Increment` / `Decrement` (design 4.3): one step at
 * `pointerdown`, a repeat after 400 ms then every 60 ms, one commit at the release
 * (`pointerup`, `pointercancel`, `lostpointercapture`, or `blur` on the window). The press is
 * `preventDefault()`ed so focus stays where it is. A `click` with no pointer gesture before it
 * (assistive technology: `detail === 0`) is a one-step gesture.
 */
function useStepButton(
  ctx: NumberFieldContextValue,
  direction: StepDirection,
  /** `availability`'s `unavailable` (conventions 3.6.2 rule 2): the press refuses too. */
  disabled: boolean,
): StepButtonHandlers {
  const active = useRef<ActiveHold | null>(null);
  /** A pointer gesture started on this button; the click that follows it is not an activation. */
  const pointerSeen = useRef(false);
  const latest = useRef({ ctx, disabled });
  useEffect(() => {
    latest.current = { ctx, disabled };
  });

  // An unmount mid-hold leaves no timer or listener behind.
  useEffect(
    () => () => {
      active.current?.detach();
      active.current = null;
    },
    [],
  );

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.button !== 0 || !event.isPrimary) return;
    if (disabled || inheritsDisabled(ctx, event.currentTarget)) {
      // A focusable disabled render (`aria-disabled`) must not take focus from the input
      // either; native `disabled` focused nothing.
      event.preventDefault();
      return;
    }
    if (active.current !== null) return;
    const element = event.currentTarget;
    const native = event.nativeEvent;
    // No focus move off the input, no touch keyboard, no text selection.
    event.preventDefault();
    pointerSeen.current = true;
    const pointerId = native.pointerId;
    try {
      element.setPointerCapture(pointerId);
    } catch {
      // An inactive pointer id (a synthetic event): the hold still follows the element.
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const view = element.ownerDocument.defaultView;
    const detach = (): void => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      element.removeEventListener("pointerup", onEnd);
      element.removeEventListener("pointercancel", onEnd);
      element.removeEventListener("lostpointercapture", onEnd);
      view?.removeEventListener("blur", onBlur);
      if (active.current?.pointerId === pointerId) active.current = null;
      // A click that follows this release (same task, or a touch tap later) is ignored; an
      // activation without a pointer afterwards is not.
      setTimeout(() => {
        pointerSeen.current = false;
      }, 0);
    };
    function onEnd(endEvent: Event): void {
      if ((endEvent as PointerEvent).pointerId !== pointerId) return;
      detach();
      latest.current.ctx.endHold(direction, endEvent);
    }
    function onBlur(blurEvent: Event): void {
      detach();
      latest.current.ctx.endHold(direction, blurEvent);
    }
    const tick = (delay: number): void => {
      timer = setTimeout(() => {
        timer = undefined;
        if (!isRendered(element)) {
          // Hidden with its effects running: the hold ends (internal-hooks.md 3.8 rule 13).
          detach();
          latest.current.ctx.endHold(direction, undefined);
        } else if (latest.current.ctx.tickHold(direction, undefined)) tick(HOLD_INTERVAL);
        else detach();
      }, delay);
    };

    if (!ctx.beginHold(direction, native)) {
      // The first step reached the bound: the hold already committed.
      detach();
      return;
    }
    element.addEventListener("pointerup", onEnd);
    element.addEventListener("pointercancel", onEnd);
    element.addEventListener("lostpointercapture", onEnd);
    view?.addEventListener("blur", onBlur);
    active.current = { pointerId, detach };
    tick(HOLD_DELAY);
  };

  // Replaced by `cancelClick` while unavailable (conventions 3.6.2); the inherited `disabled` of
  // a `<fieldset>` is the platform's and is checked here.
  const onClick = (event: ReactMouseEvent<HTMLElement>): void => {
    if (pointerSeen.current || active.current !== null || event.detail !== 0) {
      pointerSeen.current = false;
      return;
    }
    if (disabled || inheritsDisabled(ctx, event.currentTarget)) return;
    ctx.activate(direction, event.nativeEvent);
  };

  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    // A touch long-press would open the context menu mid-hold.
    if (active.current !== null) event.preventDefault();
  };

  return { onPointerDown, onClick, onContextMenu };
}

/**
 * State of `NumberField.Increment`, `NumberField.Decrement`, passed to the function forms of
 * `className`, `style`, `children` and `render`.
 */
export interface NumberFieldButtonState {
  /** The Root is pending and the latest step or commit came from this button. */
  readonly pending: boolean;
  /** The prop, the Root's `disabled` or `readOnly`, or the next step would change nothing. */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or its Field's): `data-readonly`. The button is disabled too. */
  readonly readOnly: boolean;
}

/**
 * Props of `NumberField.Increment` (`NumberField.Decrement` takes the same props).
 *
 * @see https://ui.funstack.work/components/number-field
 */
export interface NumberFieldIncrementProps extends Omit<
  ComponentPropsWithRef<"button">,
  | "type"
  | "tabIndex"
  | "disabled"
  | "onPointerDown"
  | "onClick"
  | "onContextMenu"
  | "aria-controls"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Never steps. Native `disabled` on a `<button>` (also at the bound and under `readOnly`); with
   * a link or component `render`, `aria-disabled="true"` instead.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, NumberFieldButtonState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, NumberFieldButtonState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, NumberFieldButtonState>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, NumberFieldButtonState>;
}

/**
 * Props of `NumberField.Decrement`: the same as `NumberFieldIncrementProps`.
 *
 * @see https://ui.funstack.work/components/number-field
 */
export type NumberFieldDecrementProps = NumberFieldIncrementProps;

const LABELS: Record<StepDirection, string> = { increment: "Increase", decrement: "Decrease" };

/** Shared by `NumberField.Increment` and `NumberField.Decrement` (design 3.3, 4.3). */
export function useStepButtonElement(
  direction: StepDirection,
  part: string,
  props: NumberFieldIncrementProps,
): ReactNode {
  const { disabled: disabledProp = false, className, style, children, render, ...rest } = props;
  const ctx = useNumberFieldContext(part);
  const { state } = ctx;
  const atBound = isAtBound(ctx.stepBase, direction === "increment" ? 1 : -1, ctx.bounds);
  // Also its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, {
    disabled: disabledProp || state.disabled || state.readOnly || atBound,
  });
  const { disabled } = avail;
  const pending = ctx.pendingSource === direction;
  const buttonState: NumberFieldButtonState = { pending, disabled, readOnly: state.readOnly };
  const handlers = useStepButton(ctx, direction, avail.unavailable);

  useDevWarning(
    rest["aria-label"] === "",
    isDev &&
      `${part}: \`aria-label=""\` leaves the button without a name. Pass the label text instead ` +
        `(the default is "${LABELS[direction]}").`,
  );

  // Design 8.4: the name is the button's own `aria-label` (a default the consumer's replaces)
  // followed by the field's label, through `aria-labelledby="<own id> <label ids>"` ("Increase
  // Quantity"). A consumer `aria-labelledby` replaces the library's whole and drops the default
  // `aria-label`; a consumer `id` is used in the self-reference.
  const { id: idProp, "aria-label": ariaLabelProp, "aria-labelledby": labelledByProp } = rest;
  // Each button's own `useId`, so two Increments in one Root never share an id.
  const defaultId = useId();
  const id = idProp ?? `${defaultId}-${direction}`;
  const naming =
    labelledByProp !== undefined
      ? { id }
      : {
          id,
          "aria-label": ariaLabelProp ?? LABELS[direction],
          ...(ctx.buttonLabelIds !== ""
            ? { "aria-labelledby": `${id} ${ctx.buttonLabelIds}` }
            : {}),
        };
  const props$ = { ...rest, ...naming };

  return useButtonRender<ComponentPropsWithRef<"button">, NumberFieldButtonState>({
    defaultElement: "button",
    render,
    state: buttonState,
    className,
    style,
    children,
    props: props$,
    libraryProps: {
      ...(rendersButton(render) ? { type: "button" as const } : {}),
      tabIndex: -1,
      "aria-controls": ctx.inputId,
      // A link or component render: native `disabled` would mean nothing on a link; the press and
      // click handlers refuse, so `aria-disabled`. The at-bound case follows the same branch.
      ...disabledButton(render, avail).props,
      onPointerDown: handlers.onPointerDown,
      onClick: handlers.onClick,
      onContextMenu: handlers.onContextMenu,
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-readonly": dataAttr(state.readOnly),
    } as Partial<ComponentPropsWithRef<"button">> & DataAttributes,
    unavailable: avail.unavailable,
  });
}
