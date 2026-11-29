"use client";
import { useCallback } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { PAN_X, PAN_Y } from "../internal/inline-style-recipes.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import { useRender } from "../internal/use-render.js";
import { useSliderContext } from "./slider-context.js";
import type { SliderOrientation } from "./slider-root.js";

/**
 * State of `Slider.Track`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface SliderTrackState {
  /** The Root's `orientation`. */
  readonly orientation: SliderOrientation;
  /** A pointer is captured on a thumb. */
  readonly dragging: boolean;
  /** The Root's `disabled` (or the Field's). */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's). */
  readonly readOnly: boolean;
}

/**
 * Props of `Slider.Track`.
 *
 * @see https://ui.funstack.work/components/slider
 */
export interface SliderTrackProps extends Omit<
  ComponentPropsWithRef<"div">,
  "onPointerDown" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, SliderTrackState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, SliderTrackState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, SliderTrackState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, SliderTrackState>;
}

/** `touch-action` by orientation (placement.md 12.1 recipes `pan-x`, `pan-y`). */
const PAN_X_RECIPE: readonly StyleRecipe[] = [PAN_X];
const PAN_Y_RECIPE: readonly StyleRecipe[] = [PAN_Y];

/**
 * The rail the thumbs move along. A press moves the nearest thumb, focuses its input and starts
 * its drag; its box is the geometry reference for the pointer math (its computed `direction`
 * mirrors a horizontal slider). Owned keys: `onPointerDown`, `data-orientation`,
 * `data-dragging`, `data-disabled`, `data-readonly`, and `touch-action` in `style` (`pan-y` horizontal, `pan-x` vertical; the
 * consumer's entry wins).
 *
 * @see https://ui.funstack.work/components/slider
 */
export function SliderTrack({ className, style, children, render, ...rest }: SliderTrackProps) {
  const ctx = useSliderContext("Slider.Track");
  const { trackRef } = ctx;
  const libraryRef = useCallback(
    (element: HTMLDivElement) => {
      trackRef.current = element;
      return () => {
        if (trackRef.current === element) trackRef.current = null;
      };
    },
    [trackRef],
  );

  const state: SliderTrackState = {
    orientation: ctx.orientation,
    dragging: ctx.draggingThumb !== null,
    disabled: ctx.disabled,
    readOnly: ctx.readOnly,
  };
  return useRender<ComponentPropsWithRef<"div">, SliderTrackState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    styleRecipe: ctx.orientation === "vertical" ? PAN_X_RECIPE : PAN_Y_RECIPE,
    children,
    props: rest,
    ref: libraryRef,
    libraryProps: {
      "data-orientation": ctx.orientation,
      "data-dragging": dataAttr(state.dragging),
      "data-disabled": dataAttr(ctx.disabled),
      "data-readonly": dataAttr(ctx.readOnly),
      onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
        // A press on a Thumb bubbles here after the Thumb began its gesture; the Root ignores it.
        ctx.beginGesture(null, event.nativeEvent, event.currentTarget);
      },
    },
  });
}

SliderTrack.displayName = "SliderTrack";
