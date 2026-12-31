"use client";
import { useMemo } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { dataAttr } from "../internal/data-attr.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  InferredValue,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import { useGroupLabel } from "../internal/use-group-label.js";
import { useRender } from "../internal/use-render.js";
import {
  MenuGroupContext,
  MenuRadioGroupContext,
  trackItemAction,
  useMenuContext,
} from "./menu-context.js";
import type { MenuRadioGroupContextValue } from "./menu-context.js";

/**
 * State of `Menu.RadioGroup`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface MenuRadioGroupState<V extends string = string> {
  /** Optimistic value; `null` when no item is selected. */
  readonly value: V | null;
  /** `valueChangeAction` is in flight. */
  readonly pending: boolean;
}

/** Details passed as the second argument of `Menu.RadioGroup`'s `valueChangeAction`. */
export interface MenuRadioGroupValueChangeDetails extends ActionDetails {
  /**
   * Always `"activate"`: a `Menu.RadioItem` was chosen (click, Enter or Space); `event` is the
   * native `click` or `keydown` event.
   */
  readonly reason: ChangeReason;
}

/**
 * Props of `Menu.RadioGroup`.
 *
 * @see https://ui.funstack.work/components/menu
 */
export interface MenuRadioGroupProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "defaultValue" | "className" | "style" | "children"
> {
  /** Controlled value; `null` selects nothing, `undefined` means uncontrolled. */
  value?: V | null;
  /**
   * Initial value when uncontrolled.
   *
   * @defaultValue `null`
   */
  defaultValue?: V | null;
  /**
   * Receives the chosen item's `value`, awaited inside the group's transition; the items'
   * `aria-checked` follow at once and roll back on rejection. Re-activating the selected item
   * dispatches nothing. May be a Server Function.
   */
  valueChangeAction?: ChangeAction<V, MenuRadioGroupValueChangeDetails>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, MenuRadioGroupState<InferredValue<V>>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, MenuRadioGroupState<InferredValue<V>>>;
  /** The RadioItems and a GroupLabel. May be a function of the part's state. */
  children?: StateValue<ReactNode, MenuRadioGroupState<InferredValue<V>>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, MenuRadioGroupState<InferredValue<V>>>;
}

/**
 * The state owner of a set of `Menu.RadioItem`s: `<div role="group" aria-labelledby>` (named by
 * a `Menu.GroupLabel` inside it, while one is mounted: conventions 1.1.1). Emits `data-pending`
 * while `valueChangeAction` runs.
 *
 * Owned keys (conventions 1.2): `role`, `aria-labelledby` (token-merged), `data-pending`.
 *
 * @see https://ui.funstack.work/components/menu
 */
export function MenuRadioGroup<V extends {} = string>(
  props: MenuRadioGroupProps<V & string>,
): ReactNode;
export function MenuRadioGroup({
  value,
  defaultValue,
  valueChangeAction,
  className,
  style,
  children,
  render,
  ...rest
}: MenuRadioGroupProps) {
  const { context: groupContext, labelledBy } = useGroupLabel();
  const menu = useMenuContext("Menu.RadioGroup");

  const { optimistic, pending, dispatch } = useControllableAction<
    string | null,
    MenuRadioGroupValueChangeDetails
  >({
    controlled: value,
    defaultValue,
    initialValue: null,
    // Conventions 2.3, "Action prop means the consumer's": none without `valueChangeAction`. An
    // item's `value` is never `null`.
    action:
      valueChangeAction &&
      ((next, details) =>
        trackItemAction(menu, valueChangeAction(next!, details)) as Promise<void>),
    consumer: { prop: "valueChangeAction", action: valueChangeAction },
    transitionTypes: () => transitionTypes("menu", "select"),
    warn: { component: "Menu.RadioGroup", prop: "value" },
    log: { component: "Menu", state: "value" },
  });

  // Memoised: `dispatch` is stable.
  const context = useMemo<MenuRadioGroupContextValue>(
    () => ({
      value: optimistic,
      pending,
      select: (next, event) =>
        dispatch(next, createActionDetails(event, { reason: "activate" as const })),
    }),
    [optimistic, pending, dispatch],
  );

  const state: MenuRadioGroupState = { value: optimistic, pending };

  const element = useRender<ComponentPropsWithRef<"div">, MenuRadioGroupState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      role: "group",
      ...labelledBy,
      "data-pending": dataAttr(pending),
    },
  });

  return (
    <MenuGroupContext value={groupContext}>
      <MenuRadioGroupContext value={context}>{element}</MenuRadioGroupContext>
    </MenuGroupContext>
  );
}

MenuRadioGroup.displayName = "MenuRadioGroup";
