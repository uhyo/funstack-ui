"use client";
import { isValidElement, useCallback, useEffectEvent, useLayoutEffect, useRef } from "react";
import type {
  ChangeEvent,
  ComponentPropsWithRef,
  CSSProperties,
  FocusEvent,
  KeyboardEvent,
  Ref,
} from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevAdvice, useDevWarning } from "../internal/use-dev-warning.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { LOCALE_ATTRIBUTE, listenToDraft } from "../internal/form/draft-input.js";
import { useFieldControl } from "../internal/form/use-field-control.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { CONTROL_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { VISUALLY_HIDDEN } from "../internal/inline-style-recipes.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import { useInlineStyle } from "../internal/use-inline-style.js";
import { resolveRender, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import type { NumberFieldState } from "./number-field-root.js";
import { useNumberFieldContext } from "./number-field-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Props of `NumberField.Input`.
 *
 * @see https://ui.funstack.work/components/number-field
 */
export interface NumberFieldInputProps extends Omit<
  ComponentPropsWithRef<"input">,
  | "value"
  | "defaultValue"
  | "type"
  | "onChange"
  | "onKeyDown"
  | "onBlur"
  | "disabled"
  | "readOnly"
  | "required"
  | "name"
  | "form"
  | "min"
  | "max"
  | "step"
  | "pattern"
  | "aria-invalid"
  | "className"
  | "style"
  | "children"
> {
  /** The hidden native `<input type="number">` rendered after the visible input. */
  hiddenInputRef?: Ref<HTMLInputElement>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, NumberFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, NumberFieldState>;
  /** Must render an `<input>` of type `text`, `search` or `tel`; the hidden input is rendered after it regardless. */
  render?: RenderProp<ComponentPropsWithRef<"input">, NumberFieldState>;
}

/** Visually hidden, unfocusable, out of the accessibility tree: the form's control (6.1). */
const HIDDEN_RECIPE: readonly StyleRecipe[] = [VISUALLY_HIDDEN];

const TEXT_TYPES = ["text", "search", "tel"];

/**
 * The visible text field (`input[type=text]`, the user's surface) **followed by** the visually
 * hidden native `input[type=number]` that carries `name`, `form`, `min`, `max`, `step`,
 * `required` and the canonical value (design/components/number-field.md 6). `ref` goes to the
 * visible input, `hiddenInputRef` to the hidden one.
 *
 * Owned keys on the visible input: `id`, `type`, `value`, `disabled`, `readOnly`, `onChange`,
 * `onKeyDown`, `onBlur`, `aria-invalid` and `aria-describedby` (Field, token-merged),
 * `data-pending`, `data-unsaved`, `data-disabled`, `data-invalid`, `data-locale`. Defaults the consumer's own
 * prop replaces: `inputMode`, `autoComplete="off"`, `autoCorrect="off"`, `spellCheck={false}`.
 *
 * @see https://ui.funstack.work/components/number-field
 */
export function NumberFieldInput({
  hiddenInputRef,
  className,
  style,
  render,
  ...rest
}: NumberFieldInputProps) {
  const ctx = useNumberFieldContext("NumberField.Input");
  const { state, visibleRef, hiddenRef, typed, refuse, syncHidden, onItemMounted } = ctx;
  const { ownMessage, isUnfinished } = ctx;

  // --- The Field contract (design 7.1): the visible input registers, the hidden one validates.
  const validityElement = useCallback(() => hiddenRef.current, [hiddenRef]);
  const field = useFieldControl({
    labelable: true,
    name: ctx.name,
    disabled: state.disabled,
    required: state.required,
    readOnly: state.readOnly,
    component: "NumberField.Input",
    validityElement,
    ownMessage,
    isUnfinished,
  });

  const restName = (rest as { name?: unknown }).name;
  useDevWarning(
    restName !== undefined,
    isDev &&
      "NumberField.Input: `name` belongs on NumberField.Root (it goes to the hidden number input); " +
        "on the visible input it would post the formatted text.",
  );

  const checkElement = useElementCheck(
    isDev &&
      ((element) => {
        const type = element.tagName === "INPUT" ? (element as HTMLInputElement).type : "";
        return !TEXT_TYPES.includes(type)
          ? `NumberField.Input: rendered <${element.tagName.toLowerCase()}` +
              `${type === "" ? "" : ` type="${type}"`}>. Render an <input> of type "text", ` +
              '"search" or "tel": a number input would re-introduce the native parser.'
          : null;
      }),
  );
  const libraryRef = useCallback(
    (element: HTMLElement) => {
      checkElement?.(element);
      const visible = element as HTMLInputElement;
      visibleRef.current = visible;
      const removeListeners = listenToDraft(visible, typed, refuse, {
        hidden: () => hiddenRef.current,
        ownMessage,
      });
      return () => {
        removeListeners();
        if (visibleRef.current === element) visibleRef.current = null;
      };
    },
    [checkElement, hiddenRef, ownMessage, refuse, typed, visibleRef],
  );
  // Development check (conventions 9.5): without a `NumberField.Label` the input needs a name,
  // from a `<label for>`, a wrapping `<label>` (a `Field.Label` included), `aria-label` or
  // `aria-labelledby`.
  const checkName = useNameWarning(
    isDev &&
      "NumberField.Input: the input has no accessible name. Render a NumberField.Label (or a " +
        "Field.Label), associate a <label for>, or give it aria-label / aria-labelledby.",
    CONTROL_NAME,
  );
  const mergedRef = useMergedRefs<HTMLElement>(libraryRef, field.ref, checkName);

  const hiddenMergedRef = useMergedRefs<HTMLInputElement | null>(hiddenRef, hiddenInputRef);

  // After every commit: the hidden input holds the shown value (a rollback, a controlled change,
  // a reset), or a draft's number (field-form.md 7.6), and the visible input mirrors its
  // validity (a changed `min` / `max` / `required`).
  const { hiddenValue } = ctx;
  useLayoutEffect(() => {
    syncHidden(hiddenValue);
  });

  // The hidden input is never the one the browser reports on (6.3); the visible input is
  // invalid in the same cases and gets the report (or the Field handles it).
  useLayoutEffect(() => {
    const hidden = hiddenRef.current;
    if (hidden === null) return;
    const onInvalid = (event: Event) => event.preventDefault();
    hidden.addEventListener("invalid", onInvalid);
    return () => hidden.removeEventListener("invalid", onInvalid);
  }, [hiddenRef]);

  // React's `onWheel` is passive: a native, non-passive listener can stop the page scroll (4.4).
  const onWheel = useEffectEvent((event: WheelEvent) => {
    ctx.wheel(event);
  });
  const { stepOnWheel } = ctx;
  useLayoutEffect(() => {
    const visible = visibleRef.current;
    if (!stepOnWheel || visible === null) return;
    visible.addEventListener("wheel", onWheel, { passive: false });
    return () => visible.removeEventListener("wheel", onWheel);
  }, [stepOnWheel, visibleRef]);

  // A late mount (inside a Suspense boundary that hydrates after the Root) reconciles again.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    onItemMounted();
  }, [onItemMounted]);

  const resolvedRender = resolveRender(render);
  const renderType =
    isValidElement<{ type?: unknown }>(resolvedRender) &&
    typeof resolvedRender.props.type === "string"
      ? resolvedRender.props.type
      : undefined;
  const type = renderType !== undefined && TEXT_TYPES.includes(renderType) ? renderType : "text";
  useDevAdvice(
    renderType !== undefined && !TEXT_TYPES.includes(renderType),
    isDev &&
      `NumberField.Input: \`render\` has type="${renderType ?? ""}"; the visible input is ` +
        'rendered as type "text". A number input would re-introduce the native parser the ' +
        "NumberField exists to avoid.",
  );

  const dataInvalid =
    ctx.fieldInvalid === undefined ? {} : { "data-invalid": dataAttr(ctx.fieldInvalid) };
  const libraryProps: ComponentPropsWithRef<"input"> & DataAttributes = {
    ...field.attributes,
    id: ctx.inputId,
    type,
    [LOCALE_ATTRIBUTE]: ctx.textLocale,
    suppressHydrationWarning: true,
    value: state.text,
    disabled: state.disabled,
    readOnly: state.readOnly,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      typed(event.currentTarget.value);
      ctx.commitUnfocused(event.nativeEvent);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      ctx.keyDown(event.nativeEvent);
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      ctx.commitDraft(event.nativeEvent, false);
    },
    "data-pending": dataAttr(state.pending),
    "data-unsaved": dataAttr(state.unsaved),
    "data-disabled": dataAttr(state.disabled),
    "data-readonly": dataAttr(state.readOnly),
    ...dataInvalid,
  };

  const visible = useRender<ComponentPropsWithRef<"input">, NumberFieldState>({
    defaultElement: "input",
    render,
    state,
    className,
    style,
    children: undefined,
    props: {
      inputMode: ctx.allowsFractions ? "decimal" : "numeric",
      autoComplete: "off",
      autoCorrect: "off",
      spellCheck: false,
      // The `required` of the hidden input is not in the accessibility tree.
      "aria-required": state.required || undefined,
      ...rest,
    },
    libraryProps,
    ref: mergedRef,
  });

  const { min, max } = ctx.bounds;
  const hidden = useInlineStyle(HIDDEN_RECIPE);
  return (
    <>
      {visible}
      <input
        ref={hiddenMergedRef}
        type="number"
        name={field.name}
        form={ctx.form}
        min={min}
        max={max}
        step={ctx.stepConstraint}
        required={field.required}
        disabled={field.disabled}
        readOnly={state.readOnly}
        // Removed after hydration when it would be the step base (`countStepsFromZero`).
        defaultValue={ctx.resetTargetText}
        autoComplete="off"
        aria-hidden="true"
        tabIndex={-1}
        {...hidden.props}
      />
    </>
  );
}

NumberFieldInput.displayName = "NumberFieldInput";
