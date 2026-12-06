// Hover intent of submenus. No "use client" directive: no hooks (conventions 7.1).
import type { MenuContextValue } from "./menu-context.js";

function hovered(element: Element | null): boolean {
  if (element === null) return false;
  try {
    return element.matches(":hover");
  } catch {
    return false;
  }
}

/**
 * Starts the submenu's `closeDelay` (design/components/menu.md 7): on expiry the submenu closes
 * with `"dismiss"` unless the pointer is back over its SubmenuTrigger or Popup, or keyboard focus
 * is inside it (a user who arrowed in and nudged the mouse keeps the submenu).
 */
export function scheduleHoverClose(menu: MenuContextValue, event: Event): void {
  const { popover, timers, closeDelay } = menu;
  timers.close(closeDelay, () => {
    const popup = popover.popupRef.current;
    if (hovered(popover.triggerRef.current) || hovered(popup)) return;
    const active = popup?.ownerDocument.activeElement ?? null;
    if (popup !== null && active !== null && popup.contains(active)) return;
    popover.requestClose(event, "dismiss");
  });
}

/**
 * Native `pointerenter` / `pointerleave` listeners on `element` for the submenu hover intent
 * (design/components/menu.md 7), touch excluded. Native, not React's `onPointerEnter` /
 * `onPointerLeave`: React builds those from `pointerover` / `pointerout`, so the event an action
 * received as `details.event` would not be the `pointerenter` / `pointerleave` the design names
 * (#286). Returns the cleanup.
 */
export function listenHover(
  element: HTMLElement,
  enter: (event: PointerEvent) => void,
  leave: (event: PointerEvent) => void,
): () => void {
  const onEnter = (event: PointerEvent) => {
    if (event.pointerType !== "touch") enter(event);
  };
  const onLeave = (event: PointerEvent) => {
    if (event.pointerType !== "touch") leave(event);
  };
  element.addEventListener("pointerenter", onEnter);
  element.addEventListener("pointerleave", onLeave);
  return () => {
    element.removeEventListener("pointerenter", onEnter);
    element.removeEventListener("pointerleave", onLeave);
  };
}
