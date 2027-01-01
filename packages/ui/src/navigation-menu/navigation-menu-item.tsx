"use client";
import { useCallback } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { onFocusLeftDocument } from "../internal/focus-leave.js";
import { dataAttr } from "../internal/data-attr.js";
import { dismissShown, isOpenStillPending } from "../internal/overlay/fact-hide.js";
import { popoverDetails, usePopoverRoot } from "../internal/overlay/use-overlay-root.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeKind,
  ChangeReason,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import { NavigationMenuItemContext } from "./navigation-menu-context.js";

/** Details passed as the second argument of `openChangeAction`. */
export interface NavigationMenuOpenChangeDetails extends ActionDetails {
  /**
   * `"request"`: asked, before the change. What the action returns is awaited, and
   * `details.reject()` refuses. `"fact"`: told, after the panel closed (a dismissal). Not
   * awaited; on a controlled Item, `details.reject()` shows it again. A call with `true` is
   * always a request.
   */
  readonly kind: ChangeKind;
  /**
   * `"activate"`: the Trigger, a followed `NavigationMenu.Link`, a foreign invoker.
   * `"dismiss"`: Escape, a press outside (a right- or middle-click too: `event` is its
   * `contextmenu` or `pointerdown`), another panel opening, focus leaving the Item, script.
   * `"platform"`: a script asked for the open with `showPopover()` (`event` is the cancelled
   * `beforetoggle`), or the panel was found open on mount (opened before hydration; `event` is
   * `undefined`).
   */
  readonly reason: ChangeReason;
}

/**
 * State of `NavigationMenu.Item`, passed to the function forms of `className`, `style`,
 * `children` and `render`.
 */
export interface NavigationMenuItemState {
  /**
   * Optimistic open state (library mode, `data-open`); `false` in JS-free mode (conventions 4.1
   * rule 3), where `:has(:popover-open)` styles the open Item.
   */
  readonly open: boolean;
  /**
   * An `openChangeAction` dispatched through this Item is in flight (library mode only,
   * `data-pending`).
   */
  readonly pending: boolean;
}

/**
 * Props of `NavigationMenu.Item`.
 *
 * @see https://ui.funstack.work/components/navigation-menu
 */
export interface NavigationMenuItemProps extends Omit<
  ComponentPropsWithRef<"li">,
  "className" | "style" | "children"
> {
  /**
   * Controlled open state of this Item's panel. `undefined` means uncontrolled (and, with
   * `defaultOpen` and `openChangeAction` also absent, JS-free mode). A controlled Item needs
   * `openChangeAction={setOpen}`, which hears every change, also when the browser closes the panel
   * without asking (development warns when it is missing).
   */
  open?: boolean;
  /** Initial open state in uncontrolled library mode. Opens after hydration, never in the HTML. */
  defaultOpen?: boolean;
  /**
   * The one callback of `open`.
   *
   * **Asked for a request** (`details.kind: "request"`), and awaited: the Trigger's toggle and a
   * followed Link's close. The panel opens when it resolves and the content has rendered, and
   * closes when a close resolves. May be a Server Function. A rejection leaves `open` as it was and
   * is reported to the nearest `ActionErrorProvider`.
   *
   * **Told a fact** (`details.kind: "fact"`, always `false`): the panel was dismissed (Escape, a
   * press outside, another panel opening, focus leaving the Item, script). Called synchronously in
   * the platform's closing `beforetoggle` event (the panel is still shown), outside any Transition,
   * and not awaited: nothing is pending and no view transition runs. Set your state here
   * (`openChangeAction={setOpen}`). On a controlled Item the panel stays closed until a returned
   * promise settles; `details.reject()`, or a parent that keeps `open={true}`, shows it again. It
   * may run inside a React commit: do not call `flushSync`.
   */
  openChangeAction?: ChangeAction<boolean, NavigationMenuOpenChangeDetails>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, NavigationMenuItemState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, NavigationMenuItemState>;
  /** A Trigger and its Popup, or a Link. The function form receives the optimistic state. */
  children?: StateValue<ReactNode, NavigationMenuItemState>;
  /** Replace the default `<li>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"li">, NavigationMenuItemState>;
}

/**
 * One top-level entry, an `<li>`, and the owner of one flyout: the id the Trigger and Popup share
 * and the open state, with Popover's two modes (design 2). Without `open`, `defaultOpen` and
 * `openChangeAction` the Item runs in **JS-free mode**: the browser toggles the panel (an
 * `EventLogProvider` above logs it as facts once hydrated). With any of them it runs in **library
 * mode**: opening and the closes a part asks for (Trigger, a followed Link) are requests through
 * `openChangeAction`; dismissals are facts told to it.
 *
 * Focus leaving the Item (to an element outside it) closes its panel (design 3.2): a shown panel
 * is hidden at once (a `"dismiss"` fact), an open still pending is superseded by a `"dismiss"`
 * request. The `focusout` listener is attached through the ref, so `onBlur` stays the
 * consumer's. An Item with only a Link in it is a plain `<li>`.
 *
 * Owned keys (conventions 1.5): `data-open` and `data-pending` (library mode), as the other
 * owners that are not a Root carry their state (conventions 4.3).
 *
 * @see https://ui.funstack.work/components/navigation-menu
 */
export function NavigationMenuItem(props: NavigationMenuItemProps) {
  const {
    open,
    defaultOpen,
    openChangeAction,
    className,
    style,
    children,
    render,
    // Not a prop: a JavaScript caller's gets a development message (conventions 3.9.13), and the
    // `<li>` does not get it.
    onOpenChange: _unsupported,
    ...rest
  } = props as NavigationMenuItemProps & { onOpenChange?: unknown };
  const context = usePopoverRoot<NavigationMenuOpenChangeDetails>({
    component: "navigation-menu",
    part: "NavigationMenu.Item",
    open,
    defaultOpen,
    openChangeAction,
    props,
    details: popoverDetails,
  });
  const { mode, popupRef, intended, hiddenBeforeToggle, requestClose, recordCloseIntent } = context;

  // The focus-leave close (design 3.2, Menu's Tab rule on the `li`). Without a
  // `relatedTarget` only when the focus left the document (Tab to the browser's UI), not for a
  // window switch, a removed element or a press on plain text of the panel.
  const ref = useCallback(
    (element: HTMLElement) => {
      const onFocusOut = (event: FocusEvent) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node)) {
          onFocusLeftDocument(
            element,
            (node) => element.contains(node),
            () => close(event),
          );
        } else if (!element.contains(next)) close(event);
      };
      const close = (event: FocusEvent) => {
        const popup = popupRef.current;
        const isLibrary = mode === "library";
        // A fact in library mode, named by this event; a DOM-level hide in JS-free mode.
        if (dismissShown(popup, isLibrary ? { recordCloseIntent } : undefined, event)) return;
        // Not a panel the browser just hid (an Escape whose focus return left the Item: its
        // `beforetoggle` told it, #276), nor one that stepped out with a container that hid (that
        // hide's focus move is not the user leaving it, conventions 3.9.16).
        if (isLibrary && isOpenStillPending(popup, { intended, hiddenBeforeToggle })) {
          requestClose(event, "dismiss");
        }
      };
      element.addEventListener("focusout", onFocusOut);
      return () => element.removeEventListener("focusout", onFocusOut);
    },
    [mode, popupRef, intended, hiddenBeforeToggle, requestClose, recordCloseIntent],
  );

  const state: NavigationMenuItemState = { open: context.optimistic, pending: context.pending };
  const library = mode === "library";

  const element = useRender<ComponentPropsWithRef<"li">, NavigationMenuItemState>({
    defaultElement: "li",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      "data-open": dataAttr(library && state.open),
      "data-pending": dataAttr(library && state.pending),
    },
    ref,
  });

  return <NavigationMenuItemContext value={context}>{element}</NavigationMenuItemContext>;
}

NavigationMenuItem.displayName = "NavigationMenuItem";
