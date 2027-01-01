"use client";
import { isValidElement, useCallback, useLayoutEffect, useRef } from "react";
import type {
  ChangeEvent,
  ComponentPropsWithRef,
  CSSProperties,
  FocusEvent,
  KeyboardEvent,
  Ref,
} from "react";
import { dataAttr } from "../internal/data-attr.js";
import { resolvedLocale } from "../internal/date/format-date.js";
import { mergeTokenLists } from "../internal/merge-props.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevAdvice, useDevWarning } from "../internal/use-dev-warning.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useFieldControl } from "../internal/form/use-field-control.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { CONTROL_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { VISUALLY_HIDDEN } from "../internal/inline-style-recipes.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import { useInlineStyle } from "../internal/use-inline-style.js";
import { resolveRender, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import type { DateFieldState } from "./date-field-root.js";
import { LOCALE_ATTRIBUTE, useDateFieldContext } from "./date-field-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Props of `DateField.Input`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export interface DateFieldInputProps extends Omit<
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
  | "pattern"
  | "aria-invalid"
  | "className"
  | "style"
  | "children"
> {
  /** The hidden native `<input type="date">` rendered after the visible input. */
  hiddenInputRef?: Ref<HTMLInputElement>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DateFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DateFieldState>;
  /** Must render an `<input>` of type `text`, `search` or `tel`; the hidden input is rendered after it regardless. */
  render?: RenderProp<ComponentPropsWithRef<"input">, DateFieldState>;
}

/** Visually hidden, unfocusable, out of the accessibility tree: the form's control (date-field.md 7). */
const HIDDEN_RECIPE: readonly StyleRecipe[] = [VISUALLY_HIDDEN];

const TEXT_TYPES = ["text", "search", "tel"];

/**
 * The visible text field (`input[type=text]`, the user's surface) **followed by** the visually
 * hidden native `input[type=date]` that carries `name`, `form`, `min`, `max`,
 * `required` and the ISO date (design/components/date-field.md 7). `ref` goes to the
 * visible input, `hiddenInputRef` to the hidden one.
 *
 * Owned keys on the visible input: `id`, `type`, `value`, `disabled`, `readOnly`, `onChange`,
 * `onKeyDown`, `onBlur`, `aria-invalid` (Field) and `aria-describedby` (the Format's id and the
 * Field's, token-merged), `data-locale`, `data-pending`, `data-unsaved`, `data-disabled`, `data-invalid`. Defaults the consumer's own
 * prop replaces: `autoComplete="off"`, `autoCorrect="off"`, `spellCheck={false}`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export function DateFieldInput({
  hiddenInputRef,
  className,
  style,
  render,
  ...rest
}: DateFieldInputProps) {
  const ctx = useDateFieldContext("DateField.Input");
  const { state, visibleRef, hiddenRef, typed, refuse, syncHidden, onItemMounted } = ctx;
  const { ownMessage, isUnfinished } = ctx;

  // --- The Field contract (field-form.md 7.1): the visible input registers, the hidden one validates.
  const validityElement = useCallback(() => hiddenRef.current, [hiddenRef]);
  const field = useFieldControl({
    labelable: true,
    name: ctx.name,
    disabled: state.disabled,
    required: state.required,
    readOnly: state.readOnly,
    component: "DateField.Input",
    validityElement,
    ownMessage,
    isUnfinished,
  });

  const restName = (rest as { name?: unknown }).name;
  useDevWarning(
    restName !== undefined,
    isDev &&
      "DateField.Input: `name` belongs on DateField.Root (it goes to the hidden date input); " +
        "on the visible input it would post the formatted text.",
  );

  const checkElement = useElementCheck(
    isDev &&
      ((element) => {
        const type = element.tagName === "INPUT" ? (element as HTMLInputElement).type : "";
        return !TEXT_TYPES.includes(type)
          ? `DateField.Input: rendered <${element.tagName.toLowerCase()}` +
              `${type === "" ? "" : ` type="${type}"`}>. Render an <input> of type "text", ` +
              '"search" or "tel": a date input shows a format of the browser.'
          : null;
      }),
  );
  const libraryRef = useCallback(
    (element: HTMLElement) => {
      checkElement?.(element);
      const visible = element as HTMLInputElement;
      visibleRef.current = visible;
      // Before every listener of the form, and React's: one that submits must find the hidden input
      // right (field-form.md 7.6).
      const onInput = () => typed(visible.value);
      visible.addEventListener("input", onInput, true);
      visible.addEventListener("invalid", refuse, true);
      return () => {
        visible.removeEventListener("input", onInput, true);
        visible.removeEventListener("invalid", refuse, true);
        if (visibleRef.current === element) visibleRef.current = null;
      };
    },
    [checkElement, refuse, typed, visibleRef],
  );
  // Development check (conventions 9.5): without a `DateField.Label` the input needs a name,
  // from a `<label for>`, a wrapping `<label>` (a `Field.Label` included), `aria-label` or
  // `aria-labelledby`.
  const checkName = useNameWarning(
    isDev &&
      "DateField.Input: the input has no accessible name. Render a DateField.Label (or a " +
        "Field.Label), associate a <label for>, or give it aria-label / aria-labelledby.",
    CONTROL_NAME,
  );
  const mergedRef = useMergedRefs<HTMLElement>(libraryRef, field.ref, checkName);

  const hiddenMergedRef = useMergedRefs<HTMLInputElement | null>(hiddenRef, hiddenInputRef);

  // After every commit: the hidden input holds the shown value (a rollback, a controlled change,
  // a reset), or a kept draft's day (conventions 3.3.1), and the visible input mirrors its
  // validity (a changed `min` / `max` / `required`).
  const { hiddenValue } = ctx;
  useLayoutEffect(() => {
    syncHidden(hiddenValue);
  });

  // The hidden input is never the one the browser reports on; the visible input is
  // invalid in the same cases and gets the report (or the Field handles it).
  useLayoutEffect(() => {
    const hidden = hiddenRef.current;
    if (hidden === null) return;
    const onInvalid = (event: Event) => event.preventDefault();
    hidden.addEventListener("invalid", onInvalid);
    return () => hidden.removeEventListener("invalid", onInvalid);
  }, [hiddenRef]);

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
      `DateField.Input: \`render\` has type="${renderType ?? ""}"; the visible input is ` +
        'rendered as type "text". A date input shows the browser\'s own.',
  );

  const dataInvalid =
    ctx.fieldInvalid === undefined ? {} : { "data-invalid": dataAttr(ctx.fieldInvalid) };
  // The Format first: what to type, then the Field's description and error.
  const describedBy = mergeTokenLists(
    ctx.formatPresent ? ctx.formatId : undefined,
    field.attributes["aria-describedby"],
  );
  const libraryProps: ComponentPropsWithRef<"input"> & DataAttributes = {
    ...field.attributes,
    ...(describedBy === "" ? {} : { "aria-describedby": describedBy }),
    id: ctx.inputId,
    type,
    [LOCALE_ATTRIBUTE]: resolvedLocale(ctx.locale),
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

  const visible = useRender<ComponentPropsWithRef<"input">, DateFieldState>({
    defaultElement: "input",
    render,
    state,
    className,
    style,
    children: undefined,
    props: {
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

  const hidden = useInlineStyle(HIDDEN_RECIPE);
  return (
    <>
      {visible}
      <input
        ref={hiddenMergedRef}
        type="date"
        name={field.name}
        form={ctx.form}
        min={ctx.min}
        max={ctx.max}
        required={field.required}
        disabled={field.disabled}
        readOnly={state.readOnly}
        defaultValue={ctx.resetTargetValue}
        autoComplete="off"
        aria-hidden="true"
        tabIndex={-1}
        {...hidden.props}
      />
    </>
  );
}

DateFieldInput.displayName = "DateFieldInput";
