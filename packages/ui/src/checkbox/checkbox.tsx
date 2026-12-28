"use client";
import type { ComponentPropsWithRef, CSSProperties } from "react";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useCheckableInput } from "../internal/form/use-checkable-input.js";
import type { ElementCheck } from "../internal/use-element-check.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { CONTROL_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { useRender } from "../internal/use-render.js";

const isDev = process.env.NODE_ENV !== "production";

/** State of `Checkbox`, passed to the function forms of `className`, `style` and `render`. */
export interface CheckboxState {
  /** Optimistic checked state: what the user sees, including an in-flight change. */
  readonly checked: boolean;
  /**
   * The `indeterminate` prop, suspended while an action is in flight: `false` whenever `pending`
   * is true, so that the attribute, the DOM property and `:indeterminate` always agree.
   */
  readonly indeterminate: boolean;
  /** An action dispatched by this Checkbox is in flight (including the resulting render). */
  readonly pending: boolean;
  /** The `disabled` prop (or the enclosing `Field.Root`'s). */
  readonly disabled: boolean;
  /** The `readOnly` prop (or the enclosing `Field.Root`'s): `data-readonly`. */
  readonly readOnly: boolean;
  /** Inside a `Field.Root`: an error is shown for the field (`data-invalid`). `false` outside. */
  readonly invalid: boolean;
}

/** Details passed as the second argument of `checkedChangeAction`. */
export interface CheckboxCheckedChangeDetails extends ActionDetails {
  /**
   * `"activate"`: the user toggled the box (click, Space, label click); `event` is the native
   * `click` event. `"platform"`: the value changed with no user event the library saw: a form
   * reset (`event` is the `reset` event), or a value found at mount (`event` is `undefined`),
   * which a click before hydration or the browser restoring the form may have caused.
   */
  readonly reason: ChangeReason;
  /**
   * The control would be valid holding this value: its native constraints (`required`) and,
   * inside a Field, `validate`. Not a server error. Information only: the change is dispatched
   * either way (conventions 2.2).
   */
  readonly valid: boolean;
}

/**
 * Props of `Checkbox`.
 *
 * @see https://ui.funstack.work/components/checkbox
 */
export interface CheckboxProps extends Omit<
  ComponentPropsWithRef<"input">,
  | "type"
  | "checked"
  | "defaultChecked"
  | "onChange"
  | "aria-checked"
  | "aria-readonly"
  | "readOnly"
  | "className"
  | "style"
  | "children"
> {
  /** Controlled checked state. `undefined` means uncontrolled. */
  checked?: boolean;
  /**
   * Initial checked state in uncontrolled mode. Also the value a form reset
   * returns to: the latest prop value is mirrored into the input's `defaultChecked`.
   *
   * @defaultValue `false`
   */
  defaultChecked?: boolean;
  /**
   * Controlled-only mixed state (APG tri-state checkbox), derived by the parent from other state;
   * there is no `defaultIndeterminate` and no action. Rendered as `el.indeterminate`,
   * `data-indeterminate` and `:indeterminate`, except while an action is pending. Clicking a
   * mixed box dispatches `checked: true` (for the usual unchecked + mixed representation). Does
   * not affect what the form submits.
   *
   * @defaultValue `false`
   */
  indeterminate?: boolean;
  /**
   * Called with the next checked state on every change. Runs inside the Checkbox's transition; may
   * be sync or async (also a Server Function). A rejection rolls the change back and is reported to
   * the nearest `ActionErrorProvider`. Also called with `details.reason === "platform"` for a form
   * reset or a pre-hydration click.
   *
   * A `setState` placed after your own `await` is not a Transition update; wrap it in
   * `startTransition` (React limitation). `details.event.preventDefault()` is not a veto and is
   * unsupported here; use controlled mode to veto a change.
   */
  checkedChangeAction?: ChangeAction<boolean, CheckboxCheckedChangeDetails>;
  /**
   * Renders a natively disabled input; never dispatches.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * The box keeps its state: focusable, submitted, never toggled by the user and never
   * dispatching (the click is cancelled, so no `input` or `change` fires). Rendered as
   * `aria-readonly="true"` and `data-readonly`, never as the HTML attribute, which does not
   * apply to a checkbox input; native `required` is withheld (a read-only control never blocks a
   * submission). Also `true` when the enclosing `Field.Root` is read-only.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /**
   * Submitted as the input's value when checked.
   *
   * @defaultValue `"on"` (platform)
   */
  value?: string;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CheckboxState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CheckboxState>;
  /**
   * Replace the rendered element (element form) or take over rendering (function form). Must keep
   * an `<input type="checkbox">`.
   */
  render?: RenderProp<ComponentPropsWithRef<"input">, CheckboxState>;
}

/**
 * A checkbox (WAI-ARIA "Checkbox" pattern, dual- and mixed-state). Renders
 * `<input type="checkbox">` whose DOM `checked` is the optimistic state; the input carries
 * `data-pending` while `checkedChangeAction` is in flight and takes part in forms natively.
 * Animate the check with CSS on `:checked`; there is no `transition` prop (a value control whose
 * attributes are all optimistic, conventions 5.1). Every dispatch carries the View Transition
 * types `fsui-checkbox` and `fsui-checkbox-check` / `fsui-checkbox-uncheck` for your own
 * `<ViewTransition>`. `readOnly` is the library's: the click is cancelled and the input carries
 * `aria-readonly` (HTML's attribute does not apply to a checkbox input).
 *
 * Owned keys (a `render` element's value is overridden): `type`, `checked`, `defaultChecked`,
 * `indeterminate` (stripped), `aria-checked` (always removed), `disabled`, `readOnly` (never the
 * HTML attribute), `aria-readonly`, `data-checked`, `data-indeterminate`, `data-pending`,
 * `data-disabled`, `data-readonly`; `required` while read-only (withheld); inside a `Field.Root` also `id`,
 * `name`, `required`, `aria-invalid`, `aria-describedby` (token-merged) and `data-invalid`, and
 * `disabled` / `name` / `required` default from the Field. `role` passes through. Event handlers
 * are merged rather than owned: a `render` element's own `onChange` (or `onClick`) runs first,
 * then the library's; an `onClick` that calls `preventDefault()` cancels the change (nothing is
 * dispatched).
 *
 * @see https://ui.funstack.work/components/checkbox
 */
export function Checkbox({
  checked,
  defaultChecked,
  indeterminate = false,
  checkedChangeAction,
  disabled,
  readOnly,
  className,
  style,
  render,
  ...rest
}: CheckboxProps) {
  const input = useCheckableInput({
    component: "Checkbox",
    checked,
    defaultChecked,
    checkedChangeAction,
    disabled,
    readOnly,
    own: rest,
    transitionTypes: (next) => transitionTypes("checkbox", next ? "check" : "uncheck"),
    indeterminate,
  });

  const state: CheckboxState = {
    checked: input.optimistic,
    indeterminate: input.shownIndeterminate,
    pending: input.pending,
    disabled: input.disabled,
    readOnly: input.readOnly,
    invalid: input.invalid,
  };

  // Development check (conventions 9.5): a checkbox needs a name, from a `<label for>`, a
  // wrapping `<label>` (a `Field.Label` included), `aria-label` or `aria-labelledby`.
  const checkName: ElementCheck<HTMLInputElement> | undefined = useNameWarning(
    isDev &&
      "Checkbox: the checkbox has no accessible name. Wrap it in a <label>, associate a " +
        "<label for>, use Field.Label, or give it aria-label / aria-labelledby.",
    CONTROL_NAME,
  );
  const ref = useMergedRefs<HTMLInputElement>(input.ref, checkName);

  return useRender<ComponentPropsWithRef<"input">, CheckboxState>({
    defaultElement: "input",
    render,
    state,
    className,
    style,
    children: undefined,
    ref,
    // Pass-through layer: a `render` element's own props win over these (`role` included).
    props: rest,
    libraryProps: input.libraryProps,
  });
}

Checkbox.displayName = "Checkbox";
