"use client";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callAction } from "../internal/action/call-action.js";
import type {
  Action,
  Rejectable,
  ActionDetails,
  RenderProp,
  StateValue,
  WhilePending,
} from "../internal/types.js";
import { usePureTrigger } from "../internal/action/use-pure-trigger.js";
import { useOwnerRequest } from "../internal/action/use-owner-request.js";
import { availability, rendersButton, useRender } from "../internal/use-render.js";
import { useMenuContext } from "./menu-context.js";
import { useMenuItem } from "./use-menu-item.js";

/** Details passed to `Menu.Item`'s `action`. */
export interface MenuItemActionDetails extends ActionDetails {}

/**
 * State of `Menu.Item`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface MenuItemState {
  /** This item's `action` is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * Props of `Menu.Item`.
 *
 * @see https://ui.funstack.work/components/menu
 */
export interface MenuItemProps extends Omit<
  ComponentPropsWithRef<"button">,
  | "onClick"
  | "onKeyDown"
  | "onPointerMove"
  | "disabled"
  | "type"
  | "role"
  | "tabIndex"
  | "aria-disabled"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Runs inside this item's own transition (`data-pending` on the item); the menu stays open until
   * it settles, then the whole menu closes (`closeOnActivate`). May be a Server Function
   * (`details.event` is virtual). A rejection leaves the menu open and is reported to the nearest
   * `ActionErrorProvider`; `details.reject()` leaves it open and reports nothing (conventions
   * 2.4.1). Without `action`, activation only closes.
   */
  action?: Action<[details: MenuItemActionDetails & Rejectable]>;
  /**
   * Close the whole menu once `action` settles.
   *
   * @defaultValue `true`
   */
  closeOnActivate?: boolean;
  /**
   * What a click, Enter or Space does while a promise this item's `action` returned is unsettled
   * (a synchronous action runs on every activation). `"ignore"`: nothing (the event is cancelled, `aria-disabled="true"` meanwhile). `"run"`: the action runs
   * again (`data-pending` until every run has settled); a closing item closes the menu once,
   * when the last run settles and only if the latest run resolved (a rejection keeps the menu
   * open, as in `"ignore"` mode). No effect without `action`: the item then shows
   * `data-pending` while the menu's close waits, without `aria-disabled`.
   *
   * @defaultValue `"ignore"`
   */
  whilePending?: WhilePending;
  /**
   * Renders `aria-disabled` and `data-disabled`: the item stays focusable and never activates.
   * It is an ordinary item for navigation; only the open focus skips items with `disabled`.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Text typeahead matches when the item's text content is not representative (an icon). */
  label?: string;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, MenuItemState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, MenuItemState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, MenuItemState>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, MenuItemState>;
}

/**
 * A menu command: `<button type="button" role="menuitem" tabindex="-1">`. Click, Enter or Space
 * runs `action` in the item's own transition (`data-pending` on the item; a second activation
 * meanwhile is ignored and the item `aria-disabled`, unless `whilePending` is `"run"`); once it resolves the whole menu stack closes
 * through the top-level Root (`openChangeAction(false, { reason: "activate" })` awaited, view
 * transition if set). Hovering the item focuses it.
 *
 * Owned keys (conventions 1.2), omitted from the props type: `type` (on a `<button>`), `role`,
 * `tabIndex` (roving), `aria-disabled`, `onClick`, `onKeyDown`, `onPointerMove`. Also owned:
 * `disabled` (always absent; the prop of the same name is the item's own), `data-pending`,
 * `data-disabled`, `data-fsui-typeahead`; while disabled, `commandfor`, `command` and
 * `popoverTarget` (removed: a disabled item composed with a Trigger is no invoker, conventions
 * 3.6.2 rule 5).
 *
 * @see https://ui.funstack.work/components/menu
 */
export function MenuItem({
  action,
  closeOnActivate = true,
  whilePending,
  disabled: disabledProp = false,
  label,
  className,
  style,
  children,
  render,
  ...rest
}: MenuItemProps) {
  const menu = useMenuContext("Menu.Item");
  // The close belongs to the top-level menu, so its open generation guards it.
  // Without `action` nothing of the item's own is in flight to ignore: `"run"`, so the item shows
  // `data-pending` while the close waits but no `aria-disabled` (conventions 2.5.1, 4.3).
  const trigger = usePureTrigger({
    part: "Menu.Item",
    action,
    whilePending: action === undefined ? "run" : whilePending,
    openGeneration: menu.root.popover.openGeneration,
  });
  // The close it requested, at once or after its `action`: the item shows the Root's `pending` for
  // it (conventions 4.3), and does not run its action again meanwhile (2.5.1).
  const request = useOwnerRequest(menu.root.popover.pending);
  const pending = trigger.pending || request.pending;
  // Disabled by its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: disabledProp });
  const { disabled } = avail;

  const { libraryProps } = useMenuItem({
    part: "Menu.Item",
    role: "menuitem",
    disabled,
    unavailable: avail.unavailable,
    label,
    activate: (event) => {
      const details: MenuItemActionDetails = createActionDetails(event, {});
      // When ignoring, a second activation while this item's own promise is unsettled starts
      // nothing and is cancelled (the hook's guard): a link does not navigate, a composed
      // command does not run. Enter / Space reach here through the element's click, their keydown is cancelled.
      if (action === undefined && closeOnActivate) {
        // As a Close part without `action` (use-overlay-close.ts): no transition of the item's
        // own; the request is made synchronously in the activation, outside any transition
        // scope, so the synchronous prefix of `openChangeAction(false)` runs during the event
        // dispatch and an urgent-path close is not held by an action pending elsewhere.
        request.requested();
        menu.root.popover.requestClose(event, "activate");
        return;
      }
      // proto dev/gaps, gap 2: the menu closes at the activation; the action runs on.
      if (closeOnActivate && (globalThis as { GAPS_MENU?: boolean }).GAPS_MENU !== false) {
        const started = trigger.run(() =>
          action === undefined ? undefined : callAction("Menu.Item", details, action),
        );
        if (!started) event.preventDefault();
        else {
          request.requested();
          menu.root.popover.requestClose(event, "activate");
        }
        return;
      }
      trigger.runActivation(
        event,
        () => (action === undefined ? undefined : callAction("Menu.Item", details, action)),
        closeOnActivate
          ? () => {
              request.requested();
              menu.root.popover.requestClose(event, "activate");
            }
          : undefined,
      );
    },
  });

  const state: MenuItemState = { pending, disabled };

  return useRender<ComponentPropsWithRef<"button">, MenuItemState>({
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
      // Also when ignoring, while its promise or the close after it is unsettled: an item that will
      // not act is unavailable to AT. The
      // item is never natively disabled (`useMenuItem`'s focusable branch). Navigation keys on
      // `data-disabled` (the `disabled` prop), so a pending item is still an enabled item.
      // `libraryProps` stands in for a `disabledButton` result: its `disabled` (always
      // `undefined`) and `aria-disabled` (the `disabled` prop) are the item's disabled branch.
      ...trigger.pendingProps(libraryProps, pending, trigger.awaiting || request.pending),
    },
    unavailable: avail.unavailable,
    // Ignoring while its own promise or the close after it is unsettled (conventions 2.5.1, 3.6.2).
    ignoresNow: trigger.ignoring ? () => trigger.ignoresNow() || request.isPending() : undefined,
  });
}

MenuItem.displayName = "MenuItem";
