"use client";
import { Fragment, use, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  FocusEvent,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  ViewTransitionClass,
} from "react";
import { onFocusLeftDocument } from "../internal/focus-leave.js";
import { FLIP_INLINE } from "../internal/overlay/anchor-position.js";
import type { AnchorAlign, AnchorSide } from "../internal/overlay/anchor-position.js";
import { CSPContext } from "../internal/csp-context.js";
import { dataAttr } from "../internal/data-attr.js";
import { MenubarContext, useMenubarContext } from "../internal/menubar-context.js";
import { listenInvokerPresses } from "../internal/overlay/invokers.js";
import { useTwoStepMount } from "../internal/overlay/overlay-popup.js";
import { dismissShown } from "../internal/overlay/fact-hide.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import { capturePointer } from "../internal/pointer-capture.js";
import { FSUI_PRECEDENCE } from "../internal/shipped-styles.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useLatest } from "../internal/use-latest.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { useNativeFocusgroup } from "../internal/use-native-focusgroup.js";
import { usePopoverPopup } from "../internal/overlay/use-popover-popup.js";
import { useAnchoredPlacement } from "../internal/overlay/use-resolved-placement.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { claimPress, contentKey, MenuListContext, useMenuContext } from "./menu-context.js";
import type { MenuListContextValue } from "./menu-context.js";
import { edgeItem, hasModifier, ITEM_SELECTOR } from "./menu-dom.js";
import { listenHover, scheduleHoverClose } from "./menu-hover.js";
import { listenOutside } from "./menu-outside.js";
import { MENU_POINT_HREF, MENU_POINT_RULES, pointStyle } from "./menu-point.js";
import { useMenuKeyboard } from "./use-menu-keyboard.js";

const isDev = process.env.NODE_ENV !== "production";

/** `inline-start` / `inline-end` follow the popup's `direction` (conventions 13.1). */
export type MenuSide = AnchorSide;
/**
 * Alignment of the Popup along its side: inline-relative on a top / bottom side, the top / bottom
 * edges on the others.
 */
export type MenuAlign = AnchorAlign;

/**
 * State of `Menu.Popup`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface MenuPopupState {
  /** Committed open state. Read `:popover-open` for the DOM truth. */
  readonly open: boolean;
  /**
   * While shown: the physical side the browser placed the popup on (after any fallback flip;
   * conventions 13.2). Otherwise the `side` prop. `null` with `side={null}`, and while the menu
   * is placed at a point (`context`).
   */
  readonly side: MenuSide | null;
  /** While shown: the resolved alignment; otherwise the `align` prop. */
  readonly align: MenuAlign;
  /** This popup belongs to a submenu, rendered as `data-submenu`. */
  readonly submenu: boolean;
  /**
   * The current open came from a `Menu.ContextTrigger`: the popup is placed at the pointer, with
   * `--menu-point-x` / `--menu-point-y` set inline (`data-context`).
   */
  readonly context: boolean;
}

/**
 * Props of `Menu.Popup`.
 *
 * @see https://ui.funstack.work/components/menu
 */
export interface MenuPopupProps extends Omit<
  ComponentPropsWithRef<"div">,
  | "id"
  | "popover"
  | "role"
  | "tabIndex"
  | "focusgroup"
  | "onKeyDown"
  | "onFocus"
  | "onBlur"
  | "onMouseDown"
  | "onContextMenu"
  | "onToggle"
  | "onBeforeToggle"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Placement against the Trigger through inline `position-area`, with `position-try-fallbacks`
   * flipping it when it does not fit. A submenu's `"inline-end"` is the right of the item in LTR,
   * its left in RTL; its fallback is `flip-inline` only. `"left"` / `"right"` stay physical.
   * `null` emits no inline positioning (and no `data-side` / `data-align`): the stylesheet owns
   * placement. Ignored for an open from a
   * `Menu.ContextTrigger`, which is placed at the pointer; there `null` also opts out of the
   * inline point placement and the library's `@position-try` rules, leaving only
   * `--menu-point-x` / `--menu-point-y`.
   *
   * @defaultValue `"bottom"` for a top-level menu, `"inline-end"` for a submenu
   */
  side?: MenuSide | null;
  /**
   * Alignment along the side: inline-relative on a top / bottom side (mirrored under
   * `direction: rtl`), the top edges on the others. Ignored when `side` is `null`.
   *
   * @defaultValue `"start"` (both levels)
   */
  align?: MenuAlign;
  /**
   * `false` (default): the items are not rendered while the menu is closed; mounting them is part
   * of the opening transition, so items that suspend hold the open (and the Trigger pending)
   * until they are ready. `true`: they stay mounted inside `<Activity mode="hidden">`.
   *
   * @defaultValue `false`
   */
  keepMounted?: boolean;
  /**
   * Experimental (Chromium 150+). Renders `focusgroup="menu wrap|nowrap"` and, where the engine
   * implements `focusGroup`, lets the browser handle ArrowUp / ArrowDown / Home / End: items then
   * render no `tabindex` and the library's arrow-key handling steps aside. Typeahead, activation,
   * submenu keys and Tab stay in JS. No effect in other engines.
   *
   * @defaultValue `false`
   */
  experimental_focusGroup?: boolean;
  /**
   * The class of the `<ViewTransition>` around the popup element. A string animates this menu's
   * own opens and closes that the library dispatched, in all engines, and its own mount and
   * unmount: it is keyed on the Root's internal instance type, so another menu, an unrelated
   * commit and a content change inside the open popup start no view transition through it. A
   * submenu's Root is its own owner, so a submenu's open does not name the parent Popup; a map
   * keyed on `fsui-menu-open` does, and the parent plays its class then. A controlled `open` the
   * parent changes in its own transition needs a map keyed on `fsui-menu-open` / `-close` plus
   * `addTransitionType("fsui-menu-open")` (or `-close`) in that transition; the string alone does
   * not answer it. A type map is React's, passed as `default` unchanged: it names every menu that
   * has it and that a commit with its types reaches (conventions 5.1), and each of them plays the
   * class, so end it with `default: "none"` and use a class with motion only on a menu no other
   * commit of its kind reaches. Dismissals (Escape, a click outside, Tab) animate with CSS only.
   * Without it the part renders no `<ViewTransition>`.
   *
   * Static: setting or unsetting it remounts the element. Any value, `"none"` included, makes a
   * mount or `<Activity>` reveal of the Popup inside a transition start a document view
   * transition (a ~250 ms page cross-fade that the next transition waits for); a plain open
   * starts none, as the content mounts under the already-mounted popup element. While a view
   * transition runs, the popup's CSS transitions are cut for the moment of the library's own
   * show or hide (an inline `transition: none !important`, restored right after), so only the
   * view transition animates it; a `@keyframes` animation is not cut, and a dismissal, which
   * runs no view transition, keeps its CSS exit.
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, MenuPopupState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, MenuPopupState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, MenuPopupState>;
  /** Should render a `<div>`; a `<dialog>` would run the dialog focusing steps. */
  render?: RenderProp<ComponentPropsWithRef<"div">, MenuPopupState>;
}

/**
 * What a press may focus inside a popup: items, the popup itself, the consumer's controls.
 * Differs from the roving and Tooltip selectors on purpose: it asks "does a press focus
 * something", so any `input` counts (a hidden one is never pressed).
 */
const FOCUSABLE_SELECTOR =
  'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';

/**
 * The menu itself: `<div popover="auto" role="menu" aria-labelledby={trigger} tabindex="-1">`,
 * placed against its Trigger with CSS Anchor Positioning. Owns the keyboard model (design 5):
 * ArrowUp / ArrowDown / Home / End move focus between items (or the browser does, with
 * `experimental_focusGroup` where supported), printable characters run typeahead, ArrowLeft
 * closes a submenu. The top-level popup closes the whole menu at once when focus leaves it (Tab);
 * a press on a button of the consumer's that names it (`popovertarget`, `commandfor`) moves no
 * focus, so that button's click closes the menu as `"activate"`.
 * Style it with `:popover-open`; it emits `data-side` / `data-align` but no `data-open`. While
 * shown, those are where the browser placed it (conventions 13.2), otherwise the requested
 * values.
 *
 * Owned keys (conventions 1.5): `id`, `popover`, `role`, `tabIndex`, `focusgroup` (the token
 * list with the flag, removed otherwise), `onKeyDown`, `onBlur`, `onMouseDown` (a press on
 * non-item space keeps focus on the current item), `onContextMenu` (no native menu over this
 * one), `data-side` / `data-align` unless `side` is `null`
 * or the menu is placed at a point, `data-context` for an open from a `Menu.ContextTrigger`,
 * and `data-submenu` on a submenu's popup. `aria-labelledby` (the Trigger's id) is token-merged
 * with yours, so it stays in the props type. A submenu's hover intent listens with
 * `addEventListener`, so your `onPointerEnter` / `onPointerLeave` pass through and run.
 * Such an open is placed at the pointer: `--menu-point-x` / `--menu-point-y` inline and, unless
 * `side` is `null`, `top` and `left` (`right` for an RTL popup) at the point with the library's
 * `@position-try` fallbacks, whose rules it renders as a hoisted `<style>`. A top-level menu
 * closes at once on a right- or middle-click outside it.
 *
 * @see https://ui.funstack.work/components/menu
 */
export function MenuPopup({
  side: sideProp,
  align = "start",
  keepMounted,
  experimental_focusGroup = false,
  transition,
  className,
  style,
  children,
  render,
  ...rest
}: MenuPopupProps) {
  const menu = useMenuContext("Menu.Popup");
  const { popover, submenu, loop } = menu;
  const csp = use(CSPContext);
  // The listeners installed at the open read the placement of the latest commit (4.8).
  const latestPlacement = useLatest(menu.placement);
  // A submenu opens on the inline-end side of its item: the side ArrowRight (ArrowLeft in RTL)
  // points to.
  const sideOption = sideProp === undefined ? (submenu ? "inline-end" : "bottom") : sideProp;
  // A ContextTrigger's open is placed at the point; nothing is anchored (context-menu.md 3.3).
  const point = menu.placement.kind === "point" ? menu.placement : null;
  const requestedSide = point !== null ? null : sideOption;
  // Resolved while shown (conventions 13.2); idle for a point open, which has no side.
  const placement = useAnchoredPlacement({
    side: requestedSide,
    align,
    fallbacks: submenu ? FLIP_INLINE : undefined,
  });
  const { side, align: resolvedAlign, ref: placementRef } = placement;

  const nativeFocusgroup = useNativeFocusgroup(experimental_focusGroup);
  const { onKeyDown: onMenuKeyDown, typingAhead } = useMenuKeyboard(menu, nativeFocusgroup);
  // A menu of a Menubar (design/components/menubar.md 2.3). `null` in a submenu: this Popup ends
  // the bar's context for its content.
  const bar = useMenubarContext();
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    onMenuKeyDown(event);
    if (bar === null || event.defaultPrevented || hasModifier(event)) return;
    const popup = event.currentTarget;
    const target = event.target as Element;
    // An item at any depth: submenus are DOM descendants of this popup. A SubmenuTrigger keeps
    // its forward arrow (it opens the submenu; a disabled one does nothing).
    if (!target.matches(ITEM_SELECTOR) || !popup.contains(target)) return;
    const rtl = bar.rtl();
    let delta: 1 | -1;
    if (event.key === (rtl ? "ArrowLeft" : "ArrowRight")) {
      if (target.hasAttribute("aria-haspopup")) return;
      delta = 1;
    } else if (event.key === (rtl ? "ArrowRight" : "ArrowLeft")) {
      // Only from the top level: in a submenu the backward arrow closes the submenu.
      if (target.closest('[role="menu"]') !== popup) return;
      delta = -1;
    } else {
      return;
    }
    const trigger = popover.triggerRef.current;
    if (trigger === null) return;
    if (bar.step(trigger, delta, event.nativeEvent)) event.preventDefault();
  };

  const rendered = useTwoStepMount(popover, true, transition);
  const { setElement, visible, renderContent, reshow } = usePopoverPopup(popover, {
    part: "Menu.Popup",
    // Design 6.1: the first (or last) enabled item by open cause, nothing for a hover open, the
    // popup itself when there are no items.
    // A pointer open focuses without the focus ring where the engine can be told so.
    initialFocus: (popup) => {
      const { cause, pointer } = menu.takeOpenCause();
      if (cause === "none") return null;
      const element = edgeItem(popup, cause) ?? popup;
      return pointer ? { element, focusVisible: false } : element;
    },
    keepMounted,
    // The items whose action is unsettled stay, unless a ContextTrigger opened the menu: its next
    // open replaces them (design 2.3 rules 4 and 5).
    keepContent: menu.itemsKept,
    transition,
    // Focus in the menu tree holds a menu open (a Trigger's, a ContextTrigger's, a Menubar's, a
    // submenu), and a hide of what is around it takes focus away: it closes rather than step out
    // (conventions 3.9.16.1, 3.9.16.5). A submenu is also a part of its menu (design 7, "A menu
    // closes its submenus"): a library hide of the parent menu as a close closes it too.
    whenHidden: () => (submenu ? "closes-with-layer" : "closes"),
    // A point open nests through the region that opened it (context-menu.md 3.1).
    source: () => (point !== null ? point.source : popover.triggerRef.current),
    // The outside right- / middle-click listeners and the foreign invoker press guard of a
    // top-level menu.
    whileShown: submenu
      ? undefined
      : (element, shown) => {
          const stopListening = listenOutside(
            element,
            menu,
            () => latestPlacement.current,
            shown.source,
          );
          const stopPresses = listenInvokerPresses(element);
          return () => {
            stopListening();
            stopPresses();
          };
        },
  });

  // A move (context-menu.md 4.3): the popup is shown and the placement changed since it was
  // shown (a new point, or a right-click in the region while a Trigger open is shown). Re-show
  // it so the respelled fallbacks place it afresh, the source is the region and the first item
  // is focused again; then capture the still-pressed pointer again, against the Firefox / WebKit
  // `pointerup` light dismiss. Runs after the hook's apply effect (declared after it).
  // Once the popup is not visible (hidden, exit animation over) and no open is intended or in
  // flight, a point placement goes back to anchored for the next open that is not a
  // ContextTrigger's: after a point open that was shown and closed, and after one that was
  // rejected or refused.
  const shownKey = useRef<number | "anchor" | null>(null);
  useLayoutEffect(() => {
    const element = popover.popupRef.current;
    if (element === null) return;
    const key = point !== null ? point.generation : "anchor";
    if (isPopoverOpen(element)) {
      if (shownKey.current !== null && shownKey.current !== key && reshow()) {
        capturePointer(element, point?.pointerId);
      }
      shownKey.current = key;
    } else {
      shownKey.current = null;
      if (!visible && point !== null && !popover.pending && !popover.intended()) {
        menu.resetPlacement(point.generation);
      }
    }
  });

  const checkElement = useElementCheck(
    isDev &&
      ((element) =>
        element.tagName === "DIALOG"
          ? "Menu.Popup: rendered a <dialog>. Render a <div>: a <dialog popover> runs the dialog " +
            "focusing steps, which fight the menu's item focus."
          : null),
  );
  // The submenu's hover intent (design/components/menu.md 7): entering the Popup cancels the
  // close delay, leaving it starts it again. Native listeners, so `details.event` is the
  // `pointerleave` itself (`listenHover`).
  const latestMenu = useLatest(menu);
  const pressRef = useCallback(
    (element: HTMLElement) => {
      checkElement?.(element);
      // A press inside a menu is never a long-press of a Menu.ContextTrigger around it.
      // Native, so it runs before React's root listener dispatches to the region.
      const onPointerDown = (event: Event) => claimPress(event);
      element.addEventListener("pointerdown", onPointerDown);
      const unlistenHover = submenu
        ? listenHover(
            element,
            () => latestMenu.current.timers.cancelClose(),
            (event) => scheduleHoverClose(latestMenu.current, event),
          )
        : undefined;
      return () => {
        element.removeEventListener("pointerdown", onPointerDown);
        unlistenHover?.();
      };
    },
    [checkElement, submenu, latestMenu],
  );
  const ref = useMergedRefs(setElement, pressRef, placementRef);

  const listContext = useMemo<MenuListContextValue>(
    () => ({ menu, nativeFocusgroup, typingAhead }),
    [menu, nativeFocusgroup, typingAhead],
  );

  const state: MenuPopupState = {
    open: popover.deferred,
    side,
    align: resolvedAlign,
    submenu,
    context: point !== null,
  };

  // Tab / Shift+Tab or any focus move out of the tree closes the whole stack at once (design
  // 2.2): submenus are DOM descendants of the top-level popup, the Trigger is outside on purpose.
  // No `relatedTarget`: only when the focus left the document (Tab to the browser's UI), not for a
  // window switch or a removed element.
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (submenu) return;
    const popup = event.currentTarget;
    const { nativeEvent, relatedTarget: next } = event;
    // The `focusout` is the close's cause: `details.event` of the fact (conventions 3.9.6).
    const left = () => dismissShown(popup, popover, nativeEvent);
    if (!(next instanceof Node)) onFocusLeftDocument(popup, (node) => popup.contains(node), left);
    else if (!popup.contains(next)) left();
  };

  // A press on non-item space (padding, a Separator, a GroupLabel) would focus the popup itself
  // (`tabindex="-1"`) and take focus off the current item; keep it where it is (the
  // pointer-focus model of design 6.2). Focusable content of the consumer's (a text field) still
  // takes focus.
  const onMouseDown = (event: MouseEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const target = event.target as Element;
    const focusable = target.closest(FOCUSABLE_SELECTOR);
    if (focusable === null || focusable.getAttribute("role") === "menu") event.preventDefault();
  };

  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: popover.ids.popup,
    popover: "auto",
    role: "menu",
    // Only while a Trigger is mounted (conventions 1.1.1); the key is omitted otherwise.
    ...(menu.labelledById !== undefined && { "aria-labelledby": menu.labelledById }),
    // The popup itself takes focus as the last resort when a menu has no items.
    tabIndex: -1,
    // Owned in both modes (conventions 1.5): without the flag a `render` element's own
    // `focusgroup` would put a native arrow-key handler beside the JS one.
    focusgroup: experimental_focusGroup ? `menu ${loop ? "wrap" : "nowrap"}` : undefined,
    onKeyDown,
    onBlur,
    onMouseDown,
    // No native menu over the custom one. The popup is a sibling of any ContextTrigger, so this
    // event never reaches a region as a move; an outer region sees it prevented and stays quiet.
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      event.preventDefault();
    },
    ...placement.dataAttributes,
    "data-context": point !== null ? "" : undefined,
    "data-submenu": dataAttr(submenu),
  };

  // The shipped `@position-try` rules (conventions 12): hoisted into <head> and deduplicated by
  // React, rendered only by a point open that does not opt out with `side={null}`, with the
  // `<CSPProvider>` nonce for a nonce-based `style-src`.
  const pointRules =
    point !== null && sideOption !== null ? (
      <style href={MENU_POINT_HREF} precedence={FSUI_PRECEDENCE} nonce={csp?.nonce}>
        {MENU_POINT_RULES}
      </style>
    ) : null;

  const content = (s: MenuPopupState): ReactNode => {
    const list = (
      <MenuListContext value={listContext}>
        {pointRules}
        {renderContent(() => (
          <Fragment key={contentKey(menu)}>{resolveStateValue(children, s)}</Fragment>
        ))}
      </MenuListContext>
    );
    // The bar's context ends here: a Root inside is a submenu, not a menu of the bar.
    return bar === null ? list : <MenubarContext value={null}>{list}</MenubarContext>;
  };

  const element = useRender<ComponentPropsWithRef<"div">, MenuPopupState>({
    defaultElement: "div",
    render,
    state,
    className,
    // The inline placement sits under the consumer's style: the consumer wins.
    style,
    // A point open is client-only (no point before hydration), so its entries are never withheld.
    styleRecipe: placement.styleRecipe,
    libraryStyle: point !== null ? pointStyle(point, sideOption === null) : undefined,
    children: content,
    props: rest,
    libraryProps,
    ref,
  });

  const boundary = useTransitionBoundary(
    "Menu.Popup",
    transition,
    popover.instanceType,
    element,
    popover.deferred,
  );
  // Step one of a closed Popup's two-step mount renders nothing (conventions 5.1).
  return rendered ? boundary : null;
}

MenuPopup.displayName = "MenuPopup";
