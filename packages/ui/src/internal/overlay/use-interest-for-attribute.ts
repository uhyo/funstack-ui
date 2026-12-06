"use client";
import { useCallback, useLayoutEffect, useRef } from "react";
import { useLatest } from "../use-latest.js";

/**
 * The library's `interestfor` on a part's element (HoverCard.Trigger with
 * `experimental_interestFor`, `Popover.experimental_InterestTrigger`): written through the ref
 * after hydration, never rendered (a hover before hydration would otherwise open an empty popup,
 * hover-card.md 2.3). Returns the part's attach function: call it from the part's callback ref
 * with the element, and call what it returns from the ref's cleanup.
 *
 * The attribute stays through a detach of the element that carries it (#274): an inline consumer
 * `ref` detaches and re-attaches it at every render, an `<Activity>` hides it, and in Chromium any
 * write of `interestfor` while the element has interest ends that interest without
 * `loseinterest` (a popup open by interest stays open after the pointer leaves), and a removal
 * also leaves the element unable to gain interest again (#273). It goes only when `on` turns
 * false or when a different element attaches; an element that unmounts leaves the document with
 * it. Only the library's own attribute is ever removed: a consumer's `interestfor` on an element
 * whose `on` is false is left alone.
 */
export function useInterestForAttribute(
  on: boolean,
  popupId: string,
): (target: HTMLElement) => () => void {
  const element = useRef<HTMLElement | null>(null);
  // The element that carries the library's `interestfor`.
  const attributed = useRef<HTMLElement | null>(null);
  const writes = useLatest({ on, popupId });

  const write = useCallback(
    (target: HTMLElement): void => {
      const { on: enabled, popupId: id } = writes.current;
      const previous = attributed.current;
      if (previous !== null && (!enabled || previous !== target)) {
        previous.removeAttribute("interestfor");
        attributed.current = null;
      }
      if (enabled) {
        // Not re-set to the same value: in Chromium a write, even of the same value, while the
        // element has interest ends that interest without `loseinterest` (#273).
        if (target.getAttribute("interestfor") !== id) target.setAttribute("interestfor", id);
        attributed.current = target;
      }
    },
    [writes],
  );

  useLayoutEffect(() => {
    if (element.current !== null) write(element.current);
  }, [on, popupId, write]);

  return useCallback(
    (target: HTMLElement) => {
      element.current = target;
      // Writes the attribute; or removes it from an element that still carries the library's
      // although `on` turned false while it was detached.
      write(target);
      return () => {
        if (element.current === target) element.current = null;
      };
    },
    [write],
  );
}
