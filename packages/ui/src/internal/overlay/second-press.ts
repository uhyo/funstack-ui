// The second press of a double click that closed a popup (conventions 3.9.21, #371). No directive:
// DOM listeners only (conventions 7.1).
import { flatTreeContains } from "./flat-tree.js";
import { isShown } from "./press-during-transition.js";

/** How long after the `click`, and how far from it, a press is its second one. */
const TIME = 500;
const DISTANCE = 6;
/** How long a finger's `click` may take after its release (a mouse sends both in one task). */
const TAP_CLICK = 300;

const PRESS_EVENTS = [
  "mousedown",
  "pointerup",
  "pointercancel",
  "mouseup",
  "click",
  "dblclick",
] as const;

/** Stops waiting for a second press, per window: only the last `click` has one. */
const waiting = new WeakMap<Window, () => void>();

/** Ends the wait for a second press, for the last `click` in `view`. */
export function forgetSecondPress(view: Window): void {
  waiting.get(view)?.();
}

/**
 * A user's click with a pointer. Not a key's or a script's (`detail` 0), and not one that a test
 * dispatches (user-event in jsdom has every element at the same place).
 */
function isPointerClick(event: Event): event is MouseEvent {
  return event.type === "click" && event.isTrusted && (event as MouseEvent).detail > 0;
}

/** Stops every event of the press that has just begun, up to its `click`. */
function swallowPress(view: Window): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = (): void => {
    clearTimeout(timer);
    view.removeEventListener("pointerdown", end, true);
    for (const type of PRESS_EVENTS) view.removeEventListener(type, onEvent, true);
  };
  const endIn = (ms: number): void => {
    clearTimeout(timer);
    timer = setTimeout(end, ms);
  };
  const onEvent = (event: Event): void => {
    // A key's or a script's `click` is not of this press.
    if (!event.isTrusted || (event.type === "click" && !isPointerClick(event))) return;
    event.stopImmediatePropagation();
    if (event.type === "mousedown" || event.type === "click") event.preventDefault();
    if (event.type === "pointercancel") end();
    // The `click` of a mouse, and a `dblclick`, come in the same task.
    else if (event.type === "click") endIn(0);
    else if (event.type === "pointerup") {
      endIn((event as PointerEvent).pointerType === "mouse" ? 0 : TAP_CLICK);
    }
  };
  // A release that was never heard (outside the window).
  view.addEventListener("pointerdown", end, true);
  for (const type of PRESS_EVENTS) view.addEventListener(type, onEvent, true);
}

/**
 * Call when a part asks for the close of `popup` for `event`. If that is a pointer's `click` inside
 * the popup, and the popup is hidden by the time of the next press, a press at the same place within
 * 500 ms of the `click` reaches nothing: it is the second one of a double click, and was not meant
 * for what lies under the popup.
 */
export function swallowSecondPress(popup: HTMLElement | null, event: Event | undefined): void {
  if (popup === null || event === undefined || !isPointerClick(event)) return;
  const view = popup.ownerDocument.defaultView;
  // Empty for a close that comes later than the click (a `Close` with an async action).
  const target = event.composedPath()[0] ?? event.target;
  if (view === null || !(target instanceof Node) || !flatTreeContains(popup, target)) return;
  const left = TIME - (performance.now() - event.timeStamp);
  if (left <= 0) return;
  const { clientX, clientY, timeStamp } = event;
  const { pointerType } = event as PointerEvent;

  const onPointerDown = (press: PointerEvent): void => {
    if (!press.isTrusted) return;
    stop();
    if (
      press.button !== 0 ||
      !press.isPrimary ||
      (pointerType !== undefined && press.pointerType !== pointerType) ||
      press.timeStamp - timeStamp > TIME ||
      Math.hypot(press.clientX - clientX, press.clientY - clientY) > DISTANCE ||
      // Not closed yet, or kept open: the press is the popup's.
      isShown(popup)
    ) {
      return;
    }
    press.stopImmediatePropagation();
    swallowPress(view);
  };
  const stop = (): void => {
    clearTimeout(timer);
    view.removeEventListener("pointerdown", onPointerDown, true);
    if (waiting.get(view) === stop) waiting.delete(view);
  };
  // The time itself is read from the events; the timer only removes the listener, later than a
  // press that waits behind a slow render.
  const timer = setTimeout(stop, left + TIME);
  forgetSecondPress(view);
  waiting.set(view, stop);
  view.addEventListener("pointerdown", onPointerDown, true);
}
