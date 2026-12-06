"use client";
import { useCallback } from "react";
import { isPopoverOpen } from "./popover-open.js";

const isDev = process.env.NODE_ENV !== "production";

/** The callback ref `useClosedDisplayCheck` returns: call it with the element, call its result at detach. */
export type ClosedDisplayCheck = (element: HTMLElement) => () => void;

/**
 * The development check of a closed popup made visible by an author `display` (conventions 9.5,
 * #284): the browser hides a popover that is not `:popover-open` and a `<dialog>` that is not
 * open with a UA `display: none`, and any author `display` (a `style`, a class) overrides it.
 * Checked when the element attaches and after each close (the `toggle` of a popover, the `close`
 * of a `<dialog>` that is not one), once the element's own exit animations have finished (a
 * `transition-behavior: allow-discrete` exit keeps `display` until it ends). Logs one
 * `console.error` per element.
 *
 * The result is a callback ref (merge it with the part's own) or a function to call from the
 * part's own ref; its result removes the listeners. In production the hook is a no-op that
 * returns `undefined`.
 */
export const useClosedDisplayCheck: (part: string) => ClosedDisplayCheck | undefined = isDev
  ? useClosedDisplayCheckDev
  : noop;

function noop(): undefined {
  return undefined;
}

function useClosedDisplayCheckDev(part: string): ClosedDisplayCheck {
  return useCallback(
    (element: HTMLElement) => {
      // An element that attaches outside the document (Toast.Viewport's region, rendered into
      // its portal host before the host is placed) is checked once the commit is done.
      let detached = false;
      if (element.isConnected) checkClosedDisplay(element, part);
      else {
        queueMicrotask(() => {
          if (!detached) checkClosedDisplay(element, part);
        });
      }
      // A popover reports its close with `toggle`; a `<dialog>` that is not a popover with
      // `close` (its `toggle`, where the engine fires one, is not listened to: one check a close).
      const type = element.hasAttribute("popover")
        ? "toggle"
        : element.tagName === "DIALOG"
          ? "close"
          : null;
      const onClose = (event: Event): void => {
        if (event.target !== element) return;
        if (type === "toggle" && (event as ToggleEvent).newState !== "closed") return;
        checkClosedDisplay(element, part);
      };
      if (type !== null) element.addEventListener(type, onClose);
      return () => {
        detached = true;
        if (type !== null) element.removeEventListener(type, onClose);
      };
    },
    [part],
  );
}

// Elements already warned about: one message per element.
const warned = new WeakSet<Element>();

// How many times a check waits for exit animations before giving up (an exit restarted over and
// over would otherwise keep a chain of waits alive).
const MAX_WAITS = 3;

/**
 * Whether the browser hides `element` now with its UA `display: none`: a popover that is not
 * shown (where the Popover API exists: elsewhere nothing hides it), a `<dialog>` that is not open.
 */
function hiddenByPlatform(element: HTMLElement): boolean {
  const dialogOpen = element.tagName === "DIALOG" && (element as HTMLDialogElement).open;
  if (element.hasAttribute("popover")) {
    return typeof element.showPopover === "function" && !isPopoverOpen(element) && !dialogOpen;
  }
  return element.tagName === "DIALOG" && !dialogOpen;
}

/** The element's own running animations that end (a CSS exit transition, a WAAPI exit). */
function runningExits(element: HTMLElement): Animation[] {
  if (typeof element.getAnimations !== "function") return [];
  return element.getAnimations().filter((animation) => {
    const end = animation.effect?.getComputedTiming().endTime;
    return typeof end === "number" && Number.isFinite(end) && animation.playState !== "finished";
  });
}

function checkClosedDisplay(element: HTMLElement, part: string, waits = 0): void {
  if (warned.has(element) || !element.isConnected || !hiddenByPlatform(element)) return;
  // `getAnimations()` flushes style, so an exit the close just started is in the list.
  const exits = runningExits(element);
  if (exits.length > 0) {
    if (waits < MAX_WAITS) {
      void Promise.allSettled(exits.map((animation) => animation.finished)).then(() =>
        checkClosedDisplay(element, part, waits + 1),
      );
    }
    return;
  }
  // The element's own window (an iframe's, a React root on another document); none, no check.
  const view = element.ownerDocument.defaultView;
  if (view === null) return;
  const display = view.getComputedStyle(element).display;
  // `""`: an engine (or jsdom on a document without a window) that computes nothing.
  if (display === "none" || display === "") return;
  warned.add(element);
  console.error(closedDisplayMessage(part, element, display));
}

function closedDisplayMessage(part: string, element: HTMLElement, display: string): string {
  const from =
    element.style.display !== ""
      ? `\`style\` (display: ${element.style.display})`
      : `a stylesheet rule (display: ${display}; a class?)`;
  const open = element.hasAttribute("popover") ? ":popover-open" : ":open";
  return (
    `${part}: the element is closed but still displayed, because ${from} overrides the ` +
    `browser's \`display: none\` for a closed ${element.hasAttribute("popover") ? "popover" : "<dialog>"}. ` +
    `Users see it while it is closed. Set \`display\` on the open state only, ` +
    `for example \`.popup${open} { display: ${display}; }\`.`
  );
}
