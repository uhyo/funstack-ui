"use client";
import { createContext, use } from "react";
import type { DelayedPair } from "../internal/use-delayed-pair.js";
import type { GroupLabelContextValue } from "../internal/use-group-label.js";
import type { PopoverRootValue } from "../internal/overlay/use-overlay-root.js";

/**
 * Where focus goes when the menu opens (design/components/menu.md 6.1): the first enabled item,
 * the last one (ArrowUp on the Trigger), or nowhere (a hover-opened submenu keeps focus on its
 * SubmenuTrigger).
 */
export type MenuOpenCause = "first" | "last" | "none";

/** How the open being shown should place focus (design 6.1). */
export interface MenuOpenFocus {
  readonly cause: MenuOpenCause;
  /**
   * The open came from a pointer click (`detail > 0`): the item is focused without the focus
   * ring where the engine supports `focus({ focusVisible: false })`.
   */
  readonly pointer: boolean;
}

/**
 * How the current open is placed (design/components/context-menu.md 3.1): against the Trigger
 * (`anchor`: a Menu.Trigger, a foreign invoker, a controlled or platform open), or at a point
 * (`point`: a Menu.ContextTrigger). `generation` grows with every point open or move, so a second
 * right-click at a new point is a state change while the menu is open (4.3).
 */
export type MenuPlacement =
  | { readonly kind: "anchor" }
  | {
      readonly kind: "point";
      readonly x: number;
      readonly y: number;
      readonly generation: number;
      /** The region that opened: the `source` of `showPopover({ source })` (nesting). */
      readonly source: HTMLElement;
      /** The pointer held down at the open, re-captured after a move's re-show (2.1). */
      readonly pointerId: number | undefined;
      /**
       * The popup's computed `direction` at this open or move (4.6): which edge of the menu
       * sits at the point. Read once by `openAt`, never during render.
       */
      readonly direction: "ltr" | "rtl";
      /**
       * A touch or pen open (4.7): the menu is placed above the point with
       * `--menu-point-gap`, so it does not open under the finger.
       */
      readonly offset: boolean;
    };

export const ANCHOR_PLACEMENT: MenuPlacement = { kind: "anchor" };

/** What a ContextTrigger passes to `openAt`. */
export interface MenuOpenAtOptions {
  readonly source: HTMLElement;
  /** The `contextmenu` event, or the long-press `pointerdown` (`details.event`). */
  readonly event: Event;
  /** A pointer opened (quiet focus); `false` for the keyboard (focus ring). */
  readonly pointer: boolean;
  readonly pointerId: number | undefined;
  /** A touch or pen open: placed above the point (4.7). */
  readonly offset: boolean;
}

/** One menu level: what its Root provides to its Trigger, Popup and items. */
export interface MenuContextValue {
  /** The shared popover machinery (`usePopoverRoot`). */
  readonly popover: PopoverRootValue;
  /** This Root is nested in a `Menu.Popup`. */
  readonly submenu: boolean;
  /** The top-level menu: item activation closes the whole stack through it (design 2.2). */
  readonly root: MenuContextValue;
  /** The enclosing menu of a submenu; `null` at the top level. */
  readonly parent: MenuContextValue | null;
  readonly loop: boolean;
  readonly delay: number;
  readonly closeDelay: number;
  /** The Trigger's id (Menu.Trigger or Menu.SubmenuTrigger renders it). */
  readonly triggerId: string;
  /**
   * The Popup's `aria-labelledby`: `triggerId` while a Trigger or SubmenuTrigger is mounted,
   * else `undefined` (a context-only menu, conventions 1.1.1). Assumed mounted until the Root's
   * first commit.
   */
  readonly labelledById: string | undefined;
  /** Stable. A Trigger or SubmenuTrigger calls it from a layout effect; returns the unregistration. */
  readonly registerTrigger: () => () => void;
  /** Record the focus target of the next open (and whether a pointer asked for it). */
  readonly setOpenCause: (cause: MenuOpenCause, pointer?: boolean) => void;
  /** Read and clear the focus target of the open being shown (default `"first"`, keyboard). */
  readonly takeOpenCause: () => MenuOpenFocus;
  /** Submenu hover-intent timers, shared by the SubmenuTrigger and the Popup. */
  readonly timers: DelayedPair;
  /** An action of an item in this menu or a submenu of it is unsettled (design 2.3 rule 3). */
  readonly itemsPending: boolean;
  /**
   * Stable. An item passes what its action returned: a promise makes this menu and those around it
   * `itemsPending` until it settles, and `itemsKept` with `keep`. Returns the promise to await, or a
   * synchronous result as is. Items call `trackItemAction`.
   */
  readonly trackAction: (result: unknown, keep: boolean) => unknown;
  /** One of those actions belongs to content that the Trigger can show again (rule 4). */
  readonly itemsKept: boolean;
  /** Placement of the current (or last) open (context-menu.md 3.1). */
  readonly placement: MenuPlacement;
  /**
   * A ContextTrigger opens the menu at `point`, or moves it there when it is already open (no
   * dispatch, 4.3).
   */
  readonly openAt: (
    point: { readonly x: number; readonly y: number },
    options: MenuOpenAtOptions,
  ) => void;
  /**
   * Back to the anchored placement once a point open has been shown and hidden (the popup is no
   * longer visible): the next open that is not a ContextTrigger's (controlled, platform, foreign
   * invoker) places against the Trigger. Ignored when a newer point was recorded meanwhile.
   */
  readonly resetPlacement: (generation: number) => void;
}

export const MenuContext = createContext<MenuContextValue | null>(null);

/**
 * `true` inside a `Menu.ContextTrigger`: a `Menu.Root` there is a nested context region's own
 * top-level menu (context-menu.md 2.4), not a misplaced submenu.
 */
export const MenuRegionContext = createContext(false);

/**
 * `contextmenu` events a ContextTrigger handled (opened or moved its menu), with the top-level
 * menu they belong to: that menu's document listener leaves its menu open for them
 * (context-menu.md 5 and 14).
 */
const handledEvents = new WeakMap<Event, object>();

/**
 * `pointerdown` events that are not a long-press of an enclosing region: claimed by the innermost
 * region that started its timer for them (nested regions), and by every `Menu.Popup` for the
 * presses inside it (a menu inside a region). As `contextmenu`'s `defaultPrevented`
 * rule (context-menu.md 2.4).
 */
const claimedPresses = new WeakSet<Event>();

export function claimPress(event: Event): void {
  claimedPresses.add(event);
}

export function isPressClaimed(event: Event): boolean {
  return claimedPresses.has(event);
}

/**
 * What a hit on a `Menu.SubmenuTrigger` during a press-drag-release gesture does (context-menu.md
 * 2.6): the hover intent a real `pointerenter` / `pointerleave` would start. Registered by the
 * SubmenuTrigger on its element; the gesture runs under pointer capture, so the element never
 * receives boundary events itself.
 */
export interface SubmenuHover {
  readonly enter: (event: Event) => void;
  readonly leave: (event: Event) => void;
  /**
   * The submenu's popup, for the gesture's "still over the submenu" test (not `popovertarget`: a
   * non-button SubmenuTrigger has none).
   */
  readonly popup: () => HTMLElement | null;
}

const submenuHovers = new WeakMap<Element, SubmenuHover>();

export function registerSubmenuHover(element: Element, hover: SubmenuHover): () => void {
  submenuHovers.set(element, hover);
  return () => {
    if (submenuHovers.get(element) === hover) submenuHovers.delete(element);
  };
}

export function submenuHover(element: Element): SubmenuHover | undefined {
  return submenuHovers.get(element);
}

/** The top-level menu's identity: its popup ref object, stable for the Root's lifetime. */
const menuKey = (menu: MenuContextValue): object => menu.root.popover.popupRef;

export function markHandled(event: Event, menu: MenuContextValue): void {
  handledEvents.set(event, menuKey(menu));
}

export function isHandledBy(event: Event, menu: MenuContextValue): boolean {
  return handledEvents.get(event) === menuKey(menu);
}

/**
 * The close of an activated item: the whole stack, through the top-level Root (design 2.2). Called
 * in the activation's event, after the item's action and outside its transition (2.3 rule 1).
 */
export function closeStack(menu: MenuContextValue, event: Event): void {
  menu.root.popover.requestClose(event, "activate");
}

/**
 * Which content the menu shows (design 2.3 rule 5), as a `key`: every open and move by a
 * ContextTrigger is about another place, so it starts with fresh items. An open by the Trigger keeps
 * them, unless a ContextTrigger opened the menu in between.
 */
export function contentKey(menu: MenuContextValue): string {
  const { placement } = menu;
  return placement.kind === "point" ? `point-${placement.generation}` : "anchor";
}

/** What an item passes the result of its action to: `trackAction`, with whether it is kept. */
export function trackItemAction(menu: MenuContextValue, result: unknown): unknown {
  // Opened by a ContextTrigger, the content is not shown again: nothing to keep.
  return menu.trackAction(result, menu.root.placement.kind !== "point");
}

export function useMenuContext(part: string): MenuContextValue {
  const context = use(MenuContext);
  if (context === null) {
    throw new Error(`${part} must be rendered inside a Menu.Root.`);
  }
  return context;
}

/** What a `Menu.Popup` tells the items rendered in it. */
export interface MenuListContextValue {
  /** The menu this popup belongs to. */
  readonly menu: MenuContextValue;
  /**
   * `experimental_focusGroup` is on and the engine implements it: items render no `tabindex`
   * (Chromium leaves `tabindex="-1"` elements out of a focusgroup) and the JS arrow keys step
   * aside.
   */
  readonly nativeFocusgroup: boolean;
  /** A typeahead buffer is active: Space is a character, not an activation (design 5.1). */
  readonly typingAhead: () => boolean;
}

export const MenuListContext = createContext<MenuListContextValue | null>(null);

/**
 * `Menu.Group` / `Menu.RadioGroup`: the id their `Menu.GroupLabel` renders, and its
 * registration (the group references it only while it is mounted, conventions 1.1.1).
 */
export type MenuGroupContextValue = GroupLabelContextValue;

export const MenuGroupContext = createContext<MenuGroupContextValue | null>(null);

/** `Menu.RadioGroup`'s state for its `Menu.RadioItem`s. */
export interface MenuRadioGroupContextValue {
  /** Optimistic value. */
  readonly value: string | null;
  readonly pending: boolean;
  /** Dispatch `value` through the group's transition. */
  readonly select: (value: string, event: Event) => void;
}

export const MenuRadioGroupContext = createContext<MenuRadioGroupContextValue | null>(null);
