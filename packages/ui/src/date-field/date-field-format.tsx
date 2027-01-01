"use client";
import { useLayoutEffect, useMemo } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { parseDate } from "../internal/date/calendar-date.js";
import type { DateLike } from "../internal/date/date-like.js";
import { formatDate, formatPattern } from "../internal/date/format-date.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import { useDateFieldContext } from "./date-field-context.js";
import type { DateFieldState } from "./date-field-root.js";

/**
 * Props of `DateField.Format`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export interface DateFieldFormatProps extends Omit<
  ComponentPropsWithRef<"span">,
  "id" | "className" | "style" | "children"
> {
  /**
   * Show this day in the field's format (`31/12/2026`) instead of the names of its parts
   * (`day/month/year`). A day after the 12th shows the order without a word.
   */
  example?: DateLike;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DateFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DateFieldState>;
  /**
   * Content, or a function of the text.
   *
   * @defaultValue the format as text
   */
  children?: ReactNode | ((format: { readonly text: string }) => ReactNode);
  /** Replace the default `<span>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"span">, DateFieldState>;
}

/**
 * The expected format as text, in the locale's words (`day/month/year`, `Tag.Monat.Jahr`), and the
 * input's description while it is mounted (design/components/date-field.md 6).
 *
 * Owned key (conventions 1.2): `id`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export function DateFieldFormat({
  example: exampleProp,
  className,
  style,
  children,
  render,
  ...rest
}: DateFieldFormatProps) {
  const { state, locale, format, formatId, registerFormat } =
    useDateFieldContext("DateField.Format");
  const example =
    exampleProp === undefined ? null : parseDate(exampleProp, "DateField.Format example");
  const text = useMemo(
    () => (example === null ? formatPattern(locale, format) : formatDate(example, locale, format)),
    [example, locale, format],
  );
  useLayoutEffect(() => registerFormat(text), [registerFormat, text]);

  return useRender<ComponentPropsWithRef<"span">, DateFieldState>({
    defaultElement: "span",
    render,
    state,
    className,
    style,
    children: typeof children === "function" ? children({ text }) : (children ?? text),
    props: rest,
    libraryProps: { id: formatId },
  });
}

DateFieldFormat.displayName = "DateFieldFormat";
