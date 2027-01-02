"use client";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { formatDate } from "../internal/date/format-date.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { bindingOf, useDateFieldContext } from "./date-field-context.js";
import type { DateFieldState } from "./date-field-root.js";

/**
 * Props of `DateField.Value`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export interface DateFieldValueProps extends Omit<
  ComponentPropsWithRef<"span">,
  "className" | "style" | "children"
> {
  /**
   * In a range: the end to show.
   *
   * @defaultValue `"start"`
   */
  range?: "start" | "end";
  /**
   * `Intl.DateTimeFormat` options of the text.
   *
   * @defaultValue `{ dateStyle: "full" }`
   */
  format?: Intl.DateTimeFormatOptions;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DateFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DateFieldState>;
  /**
   * Content, or a function of the day and its text. Neither shows while the text is not a date.
   *
   * @defaultValue the day as text
   */
  children?:
    | ReactNode
    | ((value: { readonly date: Temporal.PlainDate; readonly text: string }) => ReactNode);
  /** Replace the default `<span>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"span">, DateFieldState>;
}

const IN_WORDS: Intl.DateTimeFormatOptions = { dateStyle: "full" };

/**
 * The day of the text on screen in another format, `Saturday 5 September 2026`: what the field
 * understands, also while the user types (design/components/date-field.md 6). Empty for a text that is
 * not a date (yet). Not a live region: the field announces a typed day itself.
 *
 * Owned keys (conventions 1.2): `data-pending`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export function DateFieldValue({
  range,
  format = IN_WORDS,
  className,
  style,
  children,
  render,
  ...rest
}: DateFieldValueProps) {
  const ctx = useDateFieldContext("DateField.Value");
  const { objects, locale } = ctx;
  const { state, textValue } = bindingOf(ctx, range);
  let content: ReactNode = null;
  if (textValue !== null) {
    const text = formatDate(textValue, locale, format);
    content =
      typeof children === "function"
        ? children({ date: objects.date(textValue), text })
        : (children ?? text);
  }
  const libraryProps: ComponentPropsWithRef<"span"> & DataAttributes = {
    "data-pending": dataAttr(state.pending),
  };
  return useRender<ComponentPropsWithRef<"span">, DateFieldState>({
    defaultElement: "span",
    render,
    state,
    className,
    style,
    children: content,
    props: rest,
    libraryProps,
  });
}

DateFieldValue.displayName = "DateFieldValue";
