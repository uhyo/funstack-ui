"use client";
import { use } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { dataAttr } from "../internal/data-attr.js";
import { FormContext } from "../internal/form/field-context.js";
import { pendingAriaDisabled } from "../internal/render-element.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { availability, disabledButton, rendersButton, useRender } from "../internal/use-render.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Form.Submit`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface FormSubmitState {
  /** The enclosing form's submission is in flight (`useFormStatus().pending`). */
  readonly pending: boolean;
  /** The `disabled` prop (never set by the library while pending). */
  readonly disabled: boolean;
}

/**
 * Props of `Form.Submit`.
 *
 * @see https://ui.funstack.work/components/field
 */
export interface FormSubmitProps extends Omit<
  ComponentPropsWithRef<"button">,
  "type" | "onClick" | "aria-disabled" | "className" | "style" | "children"
> {
  /**
   * Native `disabled` (owned; a `render` element cannot re-enable it) and `data-disabled`. Never
   * set by the library (conventions 3.6). Native also with a component `render`, assumed to
   * render a submit button: only native `disabled` stops a submitter before hydration. With a
   * host element of another tag (`render={<a />}`), `aria-disabled="true"` instead and the click
   * is cancelled.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FormSubmitState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FormSubmitState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, FormSubmitState>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, FormSubmitState>;
}

/**
 * The form's submit button: `<button type="submit">` with `data-pending` while the enclosing
 * form's submission is in flight (`useFormStatus`). Works in any React-rendered form
 * (`Form.Root`, `Dialog.Form`, a plain `<form action>`). Never natively disabled while pending, so
 * it keeps focus: a `Form.Root` ignores a second submit by itself (`whilePending`), and the button
 * is `aria-disabled` meanwhile.
 *
 * Owned keys (conventions 1.5), omitted from the props type: `type` (on a `<button>`),
 * `aria-disabled` (while its `Form.Root` ignores submits; while disabled on a host element other
 * than `<button>` / `<input>`), `onClick` (while disabled). Also owned: `disabled`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/field
 */
export function FormSubmit({
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: FormSubmitProps) {
  const { pending } = useFormStatus();
  // The press would do nothing: unavailable, as an ignoring Button (conventions 2.5.1, 3.6). Both
  // conditions, because a plain form in a portal has the outer Form's context but its own status.
  // A submitter with its own `formAction` is not the Form's.
  const ignored = (use(FormContext)?.ignoring ?? false) && pending && rest.formAction === undefined;
  const ref = useElementCheck(
    isDev &&
      ((el) => {
        const submitter =
          el.tagName === "BUTTON" ||
          (el.tagName === "INPUT" && ["submit", "image"].includes((el as HTMLInputElement).type));
        return submitter
          ? null
          : `Form.Submit: expected to render a <button> (or <input type="submit">) but got ` +
              `<${el.tagName.toLowerCase()}>. Only a submit button submits the form natively.`;
      }),
  );
  // Its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: disabledProp });
  const { disabled } = avail;
  const state: FormSubmitState = { pending, disabled };
  // The browser submits (`handlesClick: false`): native `disabled` wherever the element may be a
  // submitter (no `render`, a host `<button>` or `<input>`, a component), the only thing that
  // stops it before hydration and blocks implicit submission; `aria-disabled` and the cancelled
  // click on a host element of another tag (`<a>`, `<div>`; conventions 1.2).
  const disabledProps = disabledButton(render, avail, { handlesClick: false }).props;
  return useRender<ComponentPropsWithRef<"button">, FormSubmitState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      ...(rendersButton(render) && { type: "submit" as const }),
      ...disabledProps,
      "aria-disabled": pendingAriaDisabled(disabledProps, ignored),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
    },
    ref,
    // No `onClick` of its own: an enabled submitter's click is the browser's (and React's).
    // While unavailable the merge installs `cancelClick`, which cancels the submission and a
    // link's navigation (conventions 3.6.2).
    unavailable: avail.unavailable,
  });
}

FormSubmit.displayName = "FormSubmit";
