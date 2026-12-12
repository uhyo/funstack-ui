"use client";
import { useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { fieldDataAttributes, useFieldContext } from "../internal/form/field-context.js";
import type { FieldState } from "../internal/form/field-context.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useRender } from "../internal/use-render.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Props of `Field.Label`.
 *
 * @see https://ui.funstack.work/components/field
 */
export interface FieldLabelProps extends Omit<
  ComponentPropsWithRef<"label">,
  "htmlFor" | "id" | "onClick" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FieldState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, FieldState>;
  /** Must render a `<label>`. */
  render?: RenderProp<ComponentPropsWithRef<"label">, FieldState>;
}

/**
 * The field's visible name: `<label for>` pointing at the control. For a group control (a
 * RadioGroup or CheckboxGroup `<fieldset>`) it renders no `for` once the group registered, and
 * the group names itself with `aria-labelledby` → this id (design 4.2). It registers with the
 * Field from a layout effect, so a control references its id only while it is mounted
 * (field-form.md 4.2).
 *
 * A `<label for>` on a `<button>` forwards a click to it. For a button control (MultiSelect's
 * Trigger, multi-select.md B.10) the click is cancelled and the button is focused instead, as a
 * label focuses a `<select>` without opening it. A Listbox's List has no `for` (it is not
 * labelable): the click focuses it (listbox.md 7).
 *
 * Owned keys (conventions 1.5), omitted from the props type: `id`, `htmlFor`, `onClick` (a
 * `render` element's own handler runs first; the label checks `defaultPrevented`). Also owned:
 * `data-invalid`, `data-disabled`, `data-required`, `data-pending`.
 *
 * @see https://ui.funstack.work/components/field
 */
/**
 * A registered control that is neither labelable nor a group `<fieldset>` and is focusable: the
 * container of a collection (`role="listbox"`).
 */
function isCompositeControl(control: HTMLElement): boolean {
  return !(control instanceof HTMLFieldSetElement) && control.getAttribute("role") === "listbox";
}

export function FieldLabel({ className, style, children, render, ...rest }: FieldLabelProps) {
  const ctx = useFieldContext("Field.Label");
  const { registerLabel } = ctx;
  useLayoutEffect(registerLabel, [registerLabel]);
  const ref = useElementCheck(
    isDev &&
      ((el) =>
        el.tagName !== "LABEL"
          ? `Field.Label: expected to render a <label> element but got <${el.tagName.toLowerCase()}>. ` +
            "Label activation and the control's accessible name need a real <label>."
          : null),
  );
  return useRender<ComponentPropsWithRef<"label">, FieldState>({
    defaultElement: "label",
    render,
    state: ctx.state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      id: ctx.ids.label,
      htmlFor: ctx.labelable ? ctx.ids.control : undefined,
      onClick: (event: MouseEvent<HTMLLabelElement>) => {
        const control = ctx.controlElement();
        if (control === null || event.defaultPrevented) return;
        if (control instanceof HTMLButtonElement) {
          event.preventDefault();
          if (!control.disabled) control.focus();
          return;
        }
        // A collection's container (Listbox.List, design/collection.md 17.4): not labelable, so
        // the label has no `for`; its click focuses the container, which hands focus on.
        if (isCompositeControl(control)) control.focus();
      },
      ...fieldDataAttributes(ctx.state),
    },
    ref,
  });
}

FieldLabel.displayName = "FieldLabel";
