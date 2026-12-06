"use client";
import { useCallback } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { useInterestForAttribute } from "../internal/overlay/use-interest-for-attribute.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { rendersButton, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { usePopoverContext } from "./popover-context.js";

/**
 * State of `Popover.experimental_InterestTrigger`, passed to the function forms of `className`,
 * `style`, `children` and `render`.
 */
export interface PopoverInterestTriggerState {
  /** Optimistic open state. A Popover in JS-free mode (the browser owns it) reports `false`. */
  readonly open: boolean;
  /** The Root's transition is pending: an open (by interest, or by anything else). */
  readonly pending: boolean;
}

/**
 * Props of `Popover.experimental_InterestTrigger`.
 *
 * @see https://ui.funstack.work/components/popover
 */
export interface PopoverInterestTriggerProps extends Omit<
  ComponentPropsWithRef<"button">,
  | "type"
  | "disabled"
  | "interestfor"
  | "popoverTarget"
  | "popoverTargetAction"
  | "commandfor"
  | "command"
  | "className"
  | "style"
  | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, PopoverInterestTriggerState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, PopoverInterestTriggerState>;
  /** Rendered from optimistic state; must not suspend. */
  children?: StateValue<ReactNode, PopoverInterestTriggerState>;
  /**
   * A `<button>` (default) or an `<a href>`: the elements `interestfor` applies to. Its click is
   * the consumer's; it opens nothing.
   */
  render?: RenderProp<ComponentPropsWithRef<"button">, PopoverInterestTriggerState>;
}

const isDev = process.env.NODE_ENV !== "production";

/** The elements HTML gives `interestfor`: a `<button>`, an `<a href>`, an `<area href>`. */
function takesInterestFor(element: HTMLElement): boolean {
  const tag = element.localName;
  if (tag === "button") return true;
  return (tag === "a" || tag === "area") && element.hasAttribute("href");
}

/**
 * Experimental (Chromium 142+): an element that opens the Popover **by interest only** (hover,
 * keyboard focus, long-press): `<button type="button" interestfor>` naming the Popup, the
 * attribute written through the ref after hydration. Interest opens the popup through the Root
 * (library mode: `openChangeAction(true)`, anchored to this element), and lost interest hides it
 * (`onOpenChange(false, { reason: "dismiss" })`); in JS-free mode the platform does both. The
 * click does nothing to the popup (design/components/popover.md 2.9: an element that opens the
 * popup on activation must not also carry `interestfor` for it; that is `Popover.Trigger`). Does
 * nothing in engines without `interestfor` (Firefox, WebKit): render a `Popover.Trigger` too, or
 * use a HoverCard, where the popup must be reachable everywhere. An interest open of a default
 * `<dialog>` Popup runs the dialog focusing steps, so a hover moves focus into the popup (out of
 * a field being typed in): give such a Popup `render={<div />}` (design 3.7).
 *
 * Owned keys (conventions 1.2), omitted from the props type: `type` (on a `<button>`),
 * `interestfor` (written through the ref; kept through a detach of the same element, #274),
 * `popoverTarget`, `popoverTargetAction`, `commandfor`, `command` (never written). Also owned:
 * `data-open`, `data-pending` (library mode). Any number may name one Popup; none is the Root's
 * Trigger (focus return and the default anchor stay `Popover.Trigger`'s). No `disabled`: it
 * opens nothing on activation, and in Chromium removing `interestfor` leaves the element unable
 * to gain interest again (#273); stop rendering the part instead.
 *
 * @see https://ui.funstack.work/components/popover
 */
export function PopoverInterestTrigger({
  className,
  style,
  children,
  render,
  ...rest
}: PopoverInterestTriggerProps) {
  const ctx = usePopoverContext("Popover.experimental_InterestTrigger");
  const attachInterestFor = useInterestForAttribute(true, ctx.ids.popup);

  const checkElement = useElementCheck(
    isDev &&
      ((element: HTMLElement) =>
        takesInterestFor(element)
          ? null
          : `Popover.experimental_InterestTrigger: rendered a <${element.localName}>` +
            `${element.localName === "a" ? " without href" : ""}. \`interestfor\` applies ` +
            "only to a <button>, an <a href> or an <area href>; this element will not open the " +
            "popover."),
  );

  const ref = useCallback(
    (element: HTMLElement) => {
      checkElement?.(element);
      return attachInterestFor(element);
    },
    [checkElement, attachInterestFor],
  );

  const state: PopoverInterestTriggerState = { open: ctx.optimistic, pending: ctx.pending };

  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    // The ref writes it; a `render` element's own is not rendered.
    interestfor: undefined,
    popoverTarget: undefined,
    popoverTargetAction: undefined,
    commandfor: undefined,
    command: undefined,
    "data-open": dataAttr(state.open),
    "data-pending": dataAttr(state.pending),
  };

  return useRender<ComponentPropsWithRef<"button">, PopoverInterestTriggerState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
  });
}

PopoverInterestTrigger.displayName = "PopoverInterestTrigger";
