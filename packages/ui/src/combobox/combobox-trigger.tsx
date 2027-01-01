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
import {
  nonInvokerMessage,
  RESERVED_INVOKER_KEYS,
  toggleFromTrigger,
} from "../internal/overlay/use-popover-trigger.js";
import { BUTTON_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { useElementCheck } from "../internal/use-element-check.js";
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
 * State of `Combobox.Trigger`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ComboboxTriggerState {
  /** Optimistic open state. */
  readonly open: boolean;
  /** The open (or close) transition is in flight. */
  readonly pending: boolean;
  /** Disabled by its own prop or by the Root, or while the Root is read-only. */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's): the Trigger is disabled too. */
  readonly readOnly: boolean;
}

/**
 * Props of `Combobox.Trigger`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export interface ComboboxTriggerProps extends Omit<
  ComponentPropsWithRef<"button">,
  | "onClick"
  | "onPointerDown"
  | "onMouseDown"
  | "tabIndex"
  | "aria-expanded"
  | "commandfor"
  | "command"
  | "popoverTarget"
  | "popoverTargetAction"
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
  className?: StateValue<string | undefined, ComboboxTriggerState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ComboboxTriggerState>;
  /** Rendered from optimistic state; must not suspend. */
  children?: StateValue<ReactNode, ComboboxTriggerState>;
  /** Should render a `<button>`. */
  render?: RenderProp<ComponentPropsWithRef<"button">, ComboboxTriggerState>;
}

/**
 * The optional button that toggles the listbox: `<button type="button" tabindex="-1"
 * aria-controls>` (the APG keeps it out of the Tab sequence; the input is the one stop). A press
 * does not take focus from the input, and a click focuses the input. After hydration a `<button>`
 * also names the Popup as its invoker (`popovertarget`, written through the ref, never
 * server-rendered), so a press while the listbox is open is not a light dismiss and the click's
 * close is the only one (design 3.3), and the browser exposes the listbox's state on it: an
 * invoker renders no `aria-expanded`. A Trigger that is disabled and still focusable
 * (`aria-disabled` on a component `render`) is no invoker, like any other overlay Trigger: a press
 * on it while the listbox is shown is a light dismiss. A non-invoker renders `aria-expanded` from
 * the shown listbox. Every click is cancelled, so the toggle never runs: the listbox stays
 * anchored to the input (design 1).
 *
 * Owned keys: `type` (on a `<button>`), `tabIndex`, `disabled`, `aria-disabled` (link or
 * component `render`), `aria-expanded`, `aria-controls` (token-merged; the List's id only while the
 * List is mounted, conventions 1.1.1), `popovertarget` (while an
 * invoker), `onClick`, `onPointerDown`, `onMouseDown`, `data-open`, `data-pending`,
 * `data-disabled`; `popoverTarget`, `popoverTargetAction`, `commandfor` and `command` (never
 * written as props; omitted from the props type).
 *
 * @see https://ui.funstack.work/components/combobox
 */
export function ComboboxTrigger({
  disabled: ownDisabled = false,
  className,
  style,
  children,
  render,
  ...rest
}: ComboboxTriggerProps) {
  const part = "Combobox.Trigger";
  const ctx = useComboboxContext(part);
  const { popover } = ctx;
  // Read-only (conventions 3.6.1 rule 7): a part whose only job is to change the value.
  // Also its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, {
    disabled: ownDisabled || ctx.disabled || ctx.readOnly,
  });
  // A fresh primitive: React Compiler would otherwise treat `invoker` (below) as possibly mutated
  // through `availability`'s result and skip the ref's memo.
  const disabled = avail.disabled === true;
  const unavailable = avail.unavailable;
  // Development check (design 9): an icon-only Trigger needs a name from the consumer.
  const checkName = useNameWarning(
    isDev && "Combobox.Trigger: the button has no accessible name. Give it an `aria-label`.",
    BUTTON_NAME,
  );
  const checkElement = useElementCheck(
    isDev &&
      ((element) =>
        element.tagName === "BUTTON"
          ? null
          : nonInvokerMessage(part, element.tagName.toLowerCase(), "listbox", "listbox")),
  );
  const popupId = popover.ids.popup;
  // Not an invoker while disabled and focusable (`aria-disabled`), as the other overlay Triggers.
  // The boolean form: `popovertarget` is only ever written after hydration (below), and the merge
  // cancels the click of an unavailable Trigger, so an outer part's `aria-disabled` needs no
  // invoker rule here (and an object argument would make React Compiler skip the ref's memo).
  const { props: disabledProps, invoker } = disabledButton(render, disabled);
  // After hydration a `<button>` becomes the popup's invoker (design 3.3): the platform's
  // light dismiss exempts a press on an invoker of the open popover. Written here, not rendered,
  // so the server HTML has no `popovertarget` and a click before hydration opens nothing. A flip
  // of `invoker` re-runs the ref, which adds or removes the attribute.
  const { triggerRef } = popover;
  const ref = useCallback(
    (element: HTMLElement) => {
      checkName?.(element);
      checkElement?.(element);
      belongsToPopup(element, triggerRef);
      if (element.tagName !== "BUTTON" || !invoker) return () => {};
      element.setAttribute("popovertarget", popupId);
      return () => {
        element.removeAttribute("popovertarget");
      };
    },
    [checkName, checkElement, popupId, invoker, triggerRef],
  );

  const state: ComboboxTriggerState = {
    open: popover.optimistic,
    pending: popover.pending,
    disabled,
    readOnly: ctx.readOnly,
  };

  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    tabIndex: -1,
    ...disabledProps,
    // An invoker `<button>`: the browser exposes the listbox's state on it after hydration.
    // Otherwise: shown (the listbox is in the top layer); `data-open` is the optimistic one.
    "aria-expanded": invoker && rendersButton(render) ? undefined : popover.shown,
    // Only while the List is mounted (conventions 1.1.1). A `button` has no collapsed-state
    // exemption: a dangling id here is an invalid reference (axe `aria-valid-attr-value`).
    ...(ctx.listPresent && { "aria-controls": ctx.ids.list }),
    // Owned: the ref writes `popovertarget` after hydration; a render element sets none of these.
    popoverTarget: undefined,
    ...RESERVED_INVOKER_KEYS,
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
    },
    onMouseDown: (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
    },
    // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      // Cancelled first, whatever follows: the popover toggle must never run (the library opens the
      // listbox anchored to the input).
      event.preventDefault();
      toggleFromTrigger(popover, event.nativeEvent);
      ctx.inputRef.current?.focus();
    },
    "data-open": dataAttr(popover.optimistic),
    "data-pending": dataAttr(popover.pending),
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(ctx.readOnly),
  };

  return useButtonRender<ComponentPropsWithRef<"button">, ComboboxTriggerState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
    unavailable,
  });
}

ComboboxTrigger.displayName = "ComboboxTrigger";
