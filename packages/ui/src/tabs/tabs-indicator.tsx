"use client";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import { useTabsContext } from "./tabs-context.js";
import type { TabsOrientation } from "./tabs-context.js";
import { anchorName } from "./tabs-ids.js";
import { useIndicatorCheck } from "./use-indicator-check.js";

/**
 * State of `Tabs.Indicator`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface TabsIndicatorState {
  /** Optimistic selected value, or `null` (the indicator is then `hidden`). */
  readonly value: string | null;
  /** A tab is selected (`value !== null`): `data-selected`. */
  readonly selected: boolean;
  /** The Root is pending. */
  readonly pending: boolean;
  /** The Root's `orientation` (`data-orientation`). */
  readonly orientation: TabsOrientation;
}

/**
 * Props of `Tabs.Indicator`.
 *
 * @see https://ui.funstack.work/components/tabs
 */
export interface TabsIndicatorProps extends Omit<
  ComponentPropsWithRef<"span">,
  "hidden" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TabsIndicatorState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TabsIndicatorState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TabsIndicatorState>;
  /** Replace the default `<span>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"span">, TabsIndicatorState>;
}

/**
 * A decorative marker that follows the optimistic selection. Positioned by CSS Anchor
 * Positioning: it sets `position-anchor` to the selected Tab's `anchor-name`; the consumer's CSS
 * gives it `position: absolute` and `anchor()` insets, and a CSS `transition` on those insets
 * slides it. It must come after the Tabs inside `Tabs.List` (an anchor must precede the
 * positioned element in tree order). No `<ViewTransition>`: it changes only in optimistic (sync)
 * commits, which never start a view transition (design 10.1).
 *
 * Owned keys (conventions 1.5): `aria-hidden`, `hidden`, `data-selected`, `data-pending`,
 * `data-orientation`.
 *
 * @see https://ui.funstack.work/components/tabs
 */
export function TabsIndicator({ className, style, children, render, ...rest }: TabsIndicatorProps) {
  const ctx = useTabsContext("Tabs.Indicator");
  const value = ctx.optimistic;
  const state: TabsIndicatorState = {
    value,
    selected: value !== null,
    pending: ctx.pending,
    orientation: ctx.orientation,
  };
  const anchor = value === null ? undefined : anchorName(ctx.rootId, value);
  // Development hint: an Indicator positioned without anchor sizing draws nothing (#298).
  const check = useIndicatorCheck(value !== null);

  return useRender<ComponentPropsWithRef<"span">, TabsIndicatorState>({
    defaultElement: "span",
    render,
    state,
    className,
    // `position-anchor` sits under the consumer's style: the consumer wins.
    style,
    libraryStyle: anchor === undefined ? undefined : ({ positionAnchor: anchor } as CSSProperties),
    styleId: `${ctx.rootId}-indicator`,
    ref: check,
    children,
    props: rest,
    libraryProps: {
      "aria-hidden": true,
      hidden: value === null,
      "data-selected": dataAttr(value !== null),
      "data-pending": dataAttr(ctx.pending),
      "data-orientation": ctx.orientation,
    },
  });
}

TabsIndicator.displayName = "TabsIndicator";
