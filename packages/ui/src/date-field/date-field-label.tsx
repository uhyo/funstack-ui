"use client";
import { useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useRender } from "../internal/use-render.js";
import { useDateFieldContext } from "./date-field-context.js";
import type { DateFieldState } from "./date-field-root.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Props of `DateField.Label`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export interface DateFieldLabelProps extends Omit<
  ComponentPropsWithRef<"label">,
  "htmlFor" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DateFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DateFieldState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, DateFieldState>;
  /** Must render a `<label>`. */
  render?: RenderProp<ComponentPropsWithRef<"label">, DateFieldState>;
}

/**
 * The visible name of the field: a `<label for>` the visible input. Inside a `Field.Root`,
 * `Field.Label` does the same. In a range it names the group of the two inputs.
 *
 * Owned keys: `htmlFor` (in a range `id`), `data-pending`, `data-disabled`, `data-invalid` (the Root's state,
 * conventions 4.1 rule 2).
 *
 * @see https://ui.funstack.work/components/date-field
 */
export function DateFieldLabel({
  className,
  style,
  children,
  render,
  ...rest
}: DateFieldLabelProps) {
  const ctx = useDateFieldContext("DateField.Label");
  const isRange = ctx.end !== null;
  const { registerLabel } = ctx;
  useLayoutEffect(registerLabel, [registerLabel]);

  const libraryRef = useElementCheck(
    isDev &&
      ((element) =>
        element.tagName !== "LABEL"
          ? `DateField.Label: expected a <label> element but got <${element.tagName.toLowerCase()}>. ` +
            "The Label names the input through `for`, which only a <label> has."
          : null),
  );

  return useRender<ComponentPropsWithRef<"label">, DateFieldState>({
    defaultElement: "label",
    render,
    state: ctx.state,
    className,
    style,
    children,
    props: rest,
    ref: libraryRef,
    libraryProps: {
      ...(isRange ? { id: ctx.labelId } : { htmlFor: ctx.start.inputId }),
      "data-pending": dataAttr(ctx.state.pending),
      "data-disabled": dataAttr(ctx.state.disabled),
      "data-readonly": dataAttr(ctx.state.readOnly),
      "data-invalid": dataAttr(ctx.state.invalid),
    },
  });
}

DateFieldLabel.displayName = "DateFieldLabel";
