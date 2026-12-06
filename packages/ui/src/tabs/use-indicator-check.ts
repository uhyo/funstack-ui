"use client";
import { useCallback, useLayoutEffect, useRef } from "react";
import { adviseOnce } from "../internal/dev-warn.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * The development hint of a `Tabs.Indicator` positioned without anchor sizing (conventions 9.5,
 * #298): an absolutely positioned, empty Indicator whose box has no width or no height draws
 * nothing. The usual cause is `position: absolute; bottom: 0; height: 2px` without
 * `left: anchor(left); width: anchor-size(width)` (an empty `<span>` sizes to zero). Returns a
 * stable callback ref (a consumer's callback ref is never re-attached for it); a layout effect on
 * `shown` checks at mount and when a selection appears, never at render. One `console.warn` per page (`adviseOnce`): the Tabs work,
 * only the decoration is missing. In production the hook returns `undefined`.
 */
export const useIndicatorCheck: (
  shown: boolean,
) => ((element: HTMLElement) => () => void) | undefined = isDev ? useIndicatorCheckDev : noop;

function noop(): undefined {
  return undefined;
}

function useIndicatorCheckDev(shown: boolean): (element: HTMLElement) => () => void {
  const elementRef = useRef<HTMLElement | null>(null);
  const ref = useCallback((element: HTMLElement) => {
    elementRef.current = element;
    return () => {
      if (elementRef.current === element) elementRef.current = null;
    };
  }, []);
  // After the refs attached; again when a selection appears (`shown`).
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!shown || element === null) return;
    let gone = false;
    checkIndicator(element, () => gone || elementRef.current !== element);
    return () => {
      gone = true;
    };
  }, [shown]);
  return ref;
}

// How many rounds a check waits for the Indicator's own animations (an entry from
// `@starting-style` may start at zero width).
const MAX_WAITS = 3;

/** Whether the engine has CSS anchor positioning: without it every anchored Indicator is unsized. */
function supportsAnchoring(element: Element): boolean {
  const css = element.ownerDocument.defaultView?.CSS;
  return typeof css?.supports === "function" && css.supports("anchor-name: --a");
}

/** Whether a `::before` / `::after` of `element` generates a box that could draw the marker. */
function hasPseudoContent(view: Window, element: Element): boolean {
  return ["::before", "::after"].some((pseudo) => {
    const content = view.getComputedStyle(element, pseudo).content;
    return content !== "none" && content !== "normal" && content !== "";
  });
}

function checkIndicator(element: HTMLElement, gone: () => boolean, waits = 0): void {
  const view = element.ownerDocument.defaultView;
  // A hidden Indicator (no selection) computes `display: none` below.
  if (gone() || view === null || !element.isConnected) return;
  if (!supportsAnchoring(element)) return;
  if (typeof element.getAnimations === "function") {
    // Running finite ones only: an infinite pulse (`[data-pending]`) never finishes.
    const running = element.getAnimations().filter((animation) => {
      const end = animation.effect?.getComputedTiming().endTime;
      return typeof end === "number" && Number.isFinite(end) && animation.playState === "running";
    });
    if (running.length > 0) {
      if (waits < MAX_WAITS) {
        void Promise.allSettled(running.map((animation) => animation.finished)).then(() =>
          checkIndicator(element, gone, waits + 1),
        );
      }
      return;
    }
  }
  const style = view.getComputedStyle(element);
  if (style.display === "none" || (style.position !== "absolute" && style.position !== "fixed")) {
    return;
  }
  // The list (or whatever holds the Indicator) is laid out: not inside a hidden subtree.
  const container = element.parentElement?.getBoundingClientRect();
  if (container === undefined || container.width === 0 || container.height === 0) return;
  // Content, a pseudo-element, a box-shadow or an outline may draw the marker around a zero-size
  // box (`height: 0; box-shadow: 0 0 0 1px`); a border makes the border box non-zero anyway.
  if (element.childNodes.length > 0 || hasPseudoContent(view, element)) return;
  if (style.boxShadow !== "none" && style.boxShadow !== "") return;
  if (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) return;
  const box = element.getBoundingClientRect();
  const missing = box.width === 0 ? "width" : box.height === 0 ? "height" : null;
  if (missing === null) return;
  adviseOnce("Tabs.Indicator:zero-size", indicatorMessage(missing));
}

function indicatorMessage(missing: "width" | "height"): string {
  return (
    `Tabs.Indicator: the indicator has no ${missing}, so it draws nothing. It is placed with CSS ` +
    "anchor positioning (`position-anchor` names the selected Tab): size and place it from the " +
    "Tab, for example `left: anchor(left); width: anchor-size(width)` for a horizontal list or " +
    "`top: anchor(top); height: anchor-size(height)` for a vertical one."
  );
}
