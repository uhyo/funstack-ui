"use client";
import { useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callAction, chainAction } from "../internal/action/call-action.js";
import { dataAttr } from "../internal/data-attr.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import { availability, rendersButton, useRender } from "../internal/use-render.js";
import { closeStackLater, useMenuContext } from "./menu-context.js";
import type { MenuItemProps } from "./menu-item.js";
import { useMenuItem } from "./use-menu-item.js";

/**
 * State of `Menu.CheckboxItem`, passed to the function forms of `className`, `style`, `children`
 * and `render`.
 */
export interface MenuCheckboxItemState {
  /** Optimistic checked state (`aria-checked`). */
  readonly checked: boolean;
  /** `checkedChangeAction` is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop. */
  readonly disabled: boolean;
}

/** Details passed as the second argument of `Menu.CheckboxItem`'s `checkedChangeAction`. */
export interface MenuCheckboxItemCheckedChangeDetails extends ActionDetails {
  /**
   * Always `"activate"`: the user toggled the item (click, Enter or Space); `event` is the native
   * `click` or `keydown` event.
   */
  readonly reason: ChangeReason;
}

/**
 * Props of `Menu.CheckboxItem`.
 *
 * @see https://ui.funstack.work/components/menu
 */
export interface MenuCheckboxItemProps extends Omit<
  MenuItemProps,
  "action" | "closeOnActivate" | "whilePending" | "className" | "style" | "children" | "render"
> {
  /** Controlled checked state. `undefined` means uncontrolled. */
  checked?: boolean;
  /**
   * Initial checked state when uncontrolled.
   *
   * @defaultValue `false`
   */
  defaultChecked?: boolean;
  /**
   * Awaited inside the item's transition; `aria-checked` flips at once and rolls back on rejection,
   * which is reported to the nearest `ActionErrorProvider`. May be a Server Function.
   */
  checkedChangeAction?: ChangeAction<boolean, MenuCheckboxItemCheckedChangeDetails>;
  /**
   * Close the whole menu once the change settles. When `false` the menu stays open.
   *
   * @defaultValue `false`
   */
  closeOnActivate?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, MenuCheckboxItemState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, MenuCheckboxItemState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, MenuCheckboxItemState>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, MenuCheckboxItemState>;
}

/**
 * A checkable menu item: `<button type="button" role="menuitemcheckbox" aria-checked>`. Click,
 * Enter or Space toggles it through its own transition with optimistic `aria-checked` /
 * `data-checked` and `data-pending`; the menu stays open unless `closeOnActivate`.
 *
 * Owned keys (conventions 1.2): those of `Menu.Item`, plus `aria-checked` and `data-checked`.
 *
 * @see https://ui.funstack.work/components/menu
 */
export function MenuCheckboxItem({
  checked,
  defaultChecked,
  checkedChangeAction,
  closeOnActivate = false,
  disabled: disabledProp = false,
  label,
  className,
  style,
  children,
  render,
  ...rest
}: MenuCheckboxItemProps) {
  const menu = useMenuContext("Menu.CheckboxItem");
  // The close to run after a dispatch's action resolved, keyed by the dispatch's details.
  const after = useRef(new WeakMap<object, () => void>());
  // Conventions 2.3, "Action prop means the consumer's": the wrapper that adds the close is the
  // library's. Uncontrolled with no `checkedChangeAction` the hook gets none (the urgent path)
  // and the close is requested in the activation itself (menu.md 2.2).
  const wraps = checked !== undefined || checkedChangeAction !== undefined;
  const { optimistic, pending, dispatch } = useControllableAction<
    boolean,
    MenuCheckboxItemCheckedChangeDetails
  >({
    controlled: checked,
    defaultValue: defaultChecked,
    initialValue: false,
    action: wraps
      ? (next, details) =>
          chainAction(
            // Through `callAction`: a `details.reject()` must skip the close too (conventions
            // 2.4.1).
            () =>
              checkedChangeAction === undefined
                ? undefined
                : callAction("Menu.CheckboxItem", details, (d) => checkedChangeAction(next, d)),
            () => after.current.get(details)?.(),
          )
      : undefined,
    consumer: { prop: "checkedChangeAction", action: checkedChangeAction },
    transitionTypes: (next) => transitionTypes("menu", next ? "check" : "uncheck"),
    warn: { component: "Menu.CheckboxItem", prop: "checked" },
    log: { component: "Menu", state: "checked" },
  });

  // Its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: disabledProp });
  const { disabled } = avail;

  const { libraryProps } = useMenuItem({
    part: "Menu.CheckboxItem",
    role: "menuitemcheckbox",
    disabled,
    unavailable: avail.unavailable,
    label,
    activate: (event) => {
      const details = createActionDetails(event, { reason: "activate" as const });
      const close = closeOnActivate ? closeStackLater(menu, event) : undefined;
      if (close !== undefined && wraps) after.current.set(details, close);
      dispatch(!optimistic, details);
      // The urgent path: nothing to wait for, so the close follows the dispatch in the event.
      if (!wraps) close?.();
    },
  });

  const state: MenuCheckboxItemState = { checked: optimistic, pending, disabled };

  return useRender<ComponentPropsWithRef<"button">, MenuCheckboxItemState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      ...(rendersButton(render) && { type: "button" as const }),
      ...libraryProps,
      "aria-checked": optimistic,
      "data-checked": dataAttr(optimistic),
      "data-pending": dataAttr(pending),
    },
    unavailable: avail.unavailable,
  });
}

MenuCheckboxItem.displayName = "MenuCheckboxItem";
