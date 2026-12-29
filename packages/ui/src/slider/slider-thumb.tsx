"use client";
import { useEffectEvent, useId, useLayoutEffect, useRef } from "react";
import type {
  ChangeEvent,
  ComponentPropsWithRef,
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  Ref,
} from "react";
import { dataAttr } from "../internal/data-attr.js";
import { mergeTokenLists } from "../internal/merge-props.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import type { ElementCheck } from "../internal/use-element-check.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { CONTROL_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { COVER, COVER_VERTICAL, PAN_X, PAN_Y } from "../internal/inline-style-recipes.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import { useInlineStyle } from "../internal/use-inline-style.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { percent, thumbBounds } from "./slider-arithmetic.js";
import { useSliderContext } from "./slider-context.js";
import type { SliderOrientation } from "./slider-root.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Slider.Thumb`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface SliderThumbState {
  /** The Thumb's `index` prop: which entry of the value it edits. */
  readonly index: number;
  /** The value this thumb shows. */
  readonly value: number;
  /** The Root is pending and this thumb is the one the latest step or commit moved. */
  readonly pending: boolean;
  /** A pointer is captured on this thumb. */
  readonly dragging: boolean;
  /** The Root's `orientation`. */
  readonly orientation: SliderOrientation;
  /** The Root's `disabled` (or the Field's). */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's): `data-readonly`, `aria-readonly` on the input. */
  readonly readOnly: boolean;
  /** Inside a `Field.Root`: an error is shown for the field (`data-invalid`). `false` outside. */
  readonly invalid: boolean;
}

/**
 * Props of `Slider.Thumb`.
 *
 * @see https://ui.funstack.work/components/slider
 */
export interface SliderThumbProps extends Omit<
  ComponentPropsWithRef<"span">,
  | "onPointerDown"
  | "aria-label"
  | "aria-labelledby"
  | "aria-describedby"
  // The value attributes are the native input's (design 8): never authored.
  | "aria-valuemin"
  | "aria-valuemax"
  | "aria-valuenow"
  | "aria-valuetext"
  | "aria-orientation"
  | "aria-readonly"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Which value this thumb edits.
   *
   * @defaultValue `0`
   */
  index?: number;
  /**
   * Form field name of this thumb's input; overrides the Root's `name`.
   *
   * @defaultValue the Root's `name`
   */
  name?: string;
  /**
   * The `form` attribute of this thumb's input; overrides the Root's.
   *
   * @defaultValue the Root's `form`
   */
  form?: string;
  /**
   * Forwarded to the input (the element with role `slider`), not the styled element. Required
   * for every thumb of a multi-thumb slider unless `aria-labelledby` is given (dev warning).
   */
  "aria-label"?: string;
  /** Forwarded to the input. */
  "aria-labelledby"?: string;
  /** Forwarded to the input. */
  "aria-describedby"?: string;
  /** The native `<input type="range">` inside the thumb. */
  inputRef?: Ref<HTMLInputElement>;
  /** Forwarded to the input. */
  autoFocus?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, SliderThumbState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, SliderThumbState>;
  /** Rendered inside the styled element, next to the input (an icon, a value bubble). */
  children?: StateValue<ReactNode, SliderThumbState>;
  /** Replace the default `<span>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"span">, SliderThumbState>;
}

/**
 * The input: visually hidden, sized to the thumb so an assistive-technology focus ring lands on
 * it; vertical: `writing-mode` (Chromium derives the accessibility orientation from it) and
 * `rtl`, which puts `min` at the bottom (placement.md 12.1 recipes `cover`, `cover-vertical`).
 */
const COVER_RECIPE: readonly StyleRecipe[] = [COVER];
const COVER_VERTICAL_RECIPE: readonly StyleRecipe[] = [COVER_VERTICAL];
/** The thumb's `touch-action` by orientation (recipes `pan-x`, `pan-y`). */
const PAN_X_RECIPE: readonly StyleRecipe[] = [PAN_X];
const PAN_Y_RECIPE: readonly StyleRecipe[] = [PAN_Y];

/**
 * One value handle: a styled element (`span`) **containing** a visually hidden native
 * `<input type="range">`, which is the focusable, labelled, form-participating `slider` with the
 * native keyboard (conventions 1.1 exception). `ref` goes to the styled element, `inputRef` to the
 * input. The input's native `min` / `max` are the neighbours' values, so thumbs cannot cross.
 *
 * Owned keys on the styled element: `onPointerDown`, `data-index`, `data-orientation`,
 * `data-dragging`, `data-pending`, `data-disabled`, `data-readonly`, and `--slider-value` /
 * `touch-action` in
 * `style` (the consumer's entries win). `aria-label`, `aria-labelledby`, `aria-describedby`,
 * `name`, `form` and `autoFocus` go to the input; every other input attribute is the library's.
 *
 * @see https://ui.funstack.work/components/slider
 */
export function SliderThumb({
  index = 0,
  name,
  form,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  inputRef: consumerInputRef,
  autoFocus,
  className,
  style,
  children,
  render,
  ...rest
}: SliderThumbProps) {
  const ctx = useSliderContext("Slider.Thumb");
  const value = ctx.shown[index];
  const inRange = value !== undefined;
  const shownValue = value ?? ctx.min;

  const inputRef = useRef<HTMLInputElement | null>(null);
  // Inside a Field with one thumb, Thumb 0's input is the Field's control (design 9.4.1).
  const fieldInputRef = index === 0 ? ctx.field?.inputRef : undefined;
  // Development check (conventions 9.5): the only thumb's input needs a name, from the
  // `Slider.Label` (`for`), a `Field.Label`, `aria-label` or `aria-labelledby`. Several thumbs
  // have their own warning below (each needs its own name).
  const checkName: ElementCheck<HTMLInputElement> | undefined = useNameWarning(
    isDev &&
      ctx.shown.length === 1 &&
      "Slider.Thumb: the slider has no accessible name. Render a Slider.Label (or a Field.Label), " +
        "or give the Thumb an `aria-label` / `aria-labelledby`.",
    CONTROL_NAME,
  );
  const mergedInputRef = useMergedRefs<HTMLInputElement | null>(
    inputRef,
    consumerInputRef,
    fieldInputRef,
    checkName,
  );

  // Registration with the Root (pointer focus, reconciliation, reset), from a layout effect so
  // the Root's mount reconciliation, which runs after its children's, sees every input.
  const { registerThumb, onItemMounted } = ctx;
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (input === null) return;
    const unregister = registerThumb(index, input);
    onItemMounted();
    return unregister;
  }, [index, registerThumb, onItemMounted]);

  // React surfaces no `onChange` for the native `change` (design 4.2), and the vertical
  // ArrowLeft / ArrowRight normalisation needs the `keydown` before the browser acts on it.
  // `keyup` and `blur` too: Firefox fires no `change` for a value equal to that of its last one,
  // also when the input was written since (a failed save, a value the parent did not take). They
  // find no open gesture when `change` was fired.
  const onGestureEnd = useEffectEvent((event: Event) => {
    ctx.inputCommit(index, event);
  });
  const onNativeKeyDown = useEffectEvent((event: KeyboardEvent) => {
    ctx.inputKeyDown(index, event);
  });
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (input === null) return;
    input.addEventListener("change", onGestureEnd);
    input.addEventListener("keydown", onNativeKeyDown);
    input.addEventListener("keyup", onGestureEnd);
    input.addEventListener("blur", onGestureEnd);
    return () => {
      input.removeEventListener("change", onGestureEnd);
      input.removeEventListener("keydown", onNativeKeyDown);
      input.removeEventListener("keyup", onGestureEnd);
      input.removeEventListener("blur", onGestureEnd);
    };
  }, [inRange]);

  useDevWarning(
    !inRange,
    isDev &&
      `Slider.Thumb: \`index={${index}}\` is outside the value (${ctx.shown.length} ` +
        `${ctx.shown.length === 1 ? "value" : "values"}). The Thumb renders nothing.`,
  );
  useDevWarning(
    inRange && ctx.shown.length > 1 && ariaLabel === undefined && ariaLabelledBy === undefined,
    isDev &&
      `Slider.Thumb: each thumb of a multi-thumb slider needs its own name (\`aria-label\` or ` +
        `\`aria-labelledby\`), e.g. "Minimum price"; the thumb at index ${index} has none.`,
  );

  const fieldName = ctx.field?.name;
  useDevWarning(
    inRange && name !== undefined && fieldName !== undefined && name !== fieldName,
    isDev &&
      `Slider.Thumb: its \`name\` ("${name}") differs from the Field.Root's ("${fieldName}"). ` +
        "The Field reads server errors and `validate`'s value by the Field's name.",
  );

  const pending = ctx.pending && ctx.pendingThumb === index;
  const dragging = ctx.draggingThumb === index;
  const state: SliderThumbState = {
    index,
    value: shownValue,
    pending,
    dragging,
    orientation: ctx.orientation,
    disabled: ctx.disabled,
    readOnly: ctx.readOnly,
    invalid: ctx.field?.invalid === "true",
  };

  const { lower, upper } = thumbBounds(ctx.shown, index, ctx.min, ctx.max, ctx.gap);
  // Constant, so no value rule (placement.md 12.1 recipes `cover`, `cover-vertical`).
  const inputStyle = useInlineStyle(
    ctx.orientation === "vertical" ? COVER_VERTICAL_RECIPE : COVER_RECIPE,
    inRange,
  );
  const styleId = useId();
  const input = inRange ? (
    <input
      ref={mergedInputRef}
      type="range"
      id={ctx.thumbId(index)}
      name={name ?? ctx.name}
      form={form ?? ctx.form}
      min={lower}
      max={upper}
      step={ctx.step}
      value={shownValue}
      disabled={ctx.disabled}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={
        mergeTokenLists(ariaDescribedBy, index === 0 ? ctx.field?.describedBy : undefined) ||
        undefined
      }
      aria-invalid={ctx.field?.invalid}
      // The `slider` role has the read-only state (conventions 3.6.1 rule 9).
      aria-readonly={ctx.readOnly ? "true" : undefined}
      aria-valuetext={ctx.getAriaValueText?.(shownValue, index)}
      {...inputStyle.props}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        // Read-only (conventions 3.6.1 rule 6, the fallback): a native `input` that no cancelled
        // key preceded (an assistive technology's increment) steps nothing; react-dom writes the
        // shown value back when the event ends, as for any controlled input.
        if (ctx.readOnly) return;
        ctx.inputStep(index, Number(event.target.value), event.nativeEvent);
      }}
    />
  ) : null;

  const vertical = ctx.orientation === "vertical";
  const element = useRender<ComponentPropsWithRef<"span">, SliderThumbState>({
    defaultElement: "span",
    render,
    state,
    className,
    // The library's entries lose to the consumer's own (design 3.2).
    style,
    styleRecipe: vertical ? PAN_X_RECIPE : PAN_Y_RECIPE,
    libraryStyle: {
      "--slider-value": `${percent(shownValue, ctx.min, ctx.max)}%`,
    } as CSSProperties,
    styleId,
    children: undefined,
    props: rest,
    libraryProps: {
      "data-index": String(index),
      "data-orientation": ctx.orientation,
      "data-dragging": dataAttr(dragging),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(ctx.disabled),
      "data-readonly": dataAttr(ctx.readOnly),
      ...(ctx.field !== null ? { "data-invalid": ctx.field.dataInvalid } : {}),
      onPointerDown: (event: ReactPointerEvent<HTMLSpanElement>) => {
        ctx.beginGesture(index, event.nativeEvent, event.currentTarget);
      },
      // Owned, so a `render` element's own children can never drop the input.
      children: (
        <>
          {input}
          {resolveStateValue(children, state)}
        </>
      ),
      // `children` is not in the library layer's type (useRender resolves it), but an owned
      // key wins over a `render` element's own children, which is what keeps the input.
    } as Partial<ComponentPropsWithRef<"span">> & DataAttributes,
  });

  return inRange ? element : null;
}

SliderThumb.displayName = "SliderThumb";
