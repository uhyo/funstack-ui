// The second press of a double click that closed a popup (conventions 3.9.21, #371). No directive:
// DOM listeners only (conventions 7.1).
import { flatTreeContains } from "./flat-tree.js";
import { isShown } from "./press-during-transition.js";

/** How long after the `click`, and how far from it, a press is its second one. */
const TIME = 500;
const DISTANCE = 6;

const PRESS_EVENTS = [
  "mousedown",
  "pointerup",
  "pointercancel",
  "mouseup",
  "click",
  "dblclick",
] as const;

/** The `click` whose second press is waited for, per window: only the last one has a wait. */
const waiting = new WeakMap<Window, { readonly clickedAt: number; readonly stop: () => void }>();

/** Ends the wait for a second press, for the last `click` in `view`. */
export function forgetSecondPress(view: Window): void {
  waiting.get(view)?.stop();
}

/**
 * A user's click with a pointer. Not a key's or a script's (`detail` 0), and not one that a test
 * dispatches (user-event in jsdom has every element at the same place).
 */
function isPointerClick(event: Event): event is MouseEvent {
  return event.type === "click" && event.isTrusted && (event as MouseEvent).detail > 0;
}

/** The last `click` of a pointer inside a popup. */
const lastClicks = new WeakMap<Element, MouseEvent>();
/**
 * The popups that each `click` of a pointer was in, as it happened. By the time of a late close the
 * clicked element may have left: a spinner in place of the label, a nested popup that has unmounted.
 */
const clickedPopups = new WeakMap<Event, Set<Element>>();
/** The `click` that submitted a form, by the `submit` event: the popup closes when the action is done. */
const submittedBy = new WeakMap<Event, MouseEvent>();

/** The `click` in `popup` that made the browser send `event` (a `submit`, a `command`, a `beforetoggle`). */
function clickBehind(popup: Element, event: Event): MouseEvent | undefined {
  const button = (event as SubmitEvent).submitter ?? (event as ToggleEvent).source;
  const click = lastClicks.get(popup);
  return button instanceof Element &&
    click?.target instanceof Node &&
    flatTreeContains(button, click.target)
    ? click
    : undefined;
}

/**
 * Remembers the clicks in `popup`, for a close whose event is not the `click` itself. Attached with
 * the popup's element; returns the cleanup.
 */
export function rememberClicks(popup: HTMLElement): () => void {
  const onClick = (event: Event): void => {
    // A key's `click` takes the place of an older one.
    if (!isPointerClick(event)) {
      lastClicks.delete(popup);
      return;
    }
    lastClicks.set(popup, event);
    const popups = clickedPopups.get(event) ?? new Set();
    clickedPopups.set(event, popups.add(popup));
  };
  const onSubmit = (event: Event): void => {
    const click = clickBehind(popup, event);
    if (click !== undefined) submittedBy.set(event, click);
  };
  popup.addEventListener("click", onClick, true);
  popup.addEventListener("submit", onSubmit, true);
  return () => {
    popup.removeEventListener("click", onClick, true);
    popup.removeEventListener("submit", onSubmit, true);
  };
}

/**
 * Stops every event of the press that has just begun, up to its `click`. Without one, up to the next
 * press or 500 ms after the release: not after the `pointerdown`, or a press that is held longer
 * would click what is under it.
 */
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
    // A `dblclick` comes in the same task.
    else if (event.type === "click") endIn(0);
    // A tap's `mousedown` and `click` come after the release; a drag has no `click`.
    else if (event.type === "pointerup") endIn(TIME);
  };
  // A release that was never heard (outside the window).
  view.addEventListener("pointerdown", end, true);
  for (const type of PRESS_EVENTS) view.addEventListener(type, onEvent, true);
}

/**
 * Call when a part, or a button of the browser's own (`commandfor`, a form), closes `popup` for
 * `event`. If a pointer's `click` inside the popup is behind it, and the popup is hidden by the time
 * of the next press, a press at the same place within 500 ms of the `click` reaches nothing: it is
 * the second one of a double click, and was not meant for what lies under the popup. `isOpen`: for a
 * Toast, which is no popup of its own and is closing for certain when this is called.
 */
export function swallowSecondPress(
  popup: Element | null,
  event: Event | undefined,
  isOpen: () => boolean = () => popup instanceof HTMLElement && isShown(popup),
): void {
  if (popup === null || event === undefined) return;
  const click =
    event.type === "click" ? event : (submittedBy.get(event) ?? clickBehind(popup, event));
  if (click === undefined || !isPointerClick(click)) return;
  const view = popup.ownerDocument.defaultView;
  // Empty for a close that comes later than the click (a `Close` with an async action).
  const target = click.composedPath()[0] ?? click.target;
  const inside =
    clickedPopups.get(click)?.has(popup) === true ||
    (target instanceof Node && flatTreeContains(popup, target));
  if (view === null || !inside) return;
  const left = TIME - (performance.now() - click.timeStamp);
  if (left <= 0) return;
  const { clientX, clientY, timeStamp } = click;
  const { pointerType } = click as PointerEvent;
  // A close that comes late, after a click that closed something else.
  if ((waiting.get(view)?.clickedAt ?? 0) > timeStamp) return;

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
      isOpen()
    ) {
      return;
    }
    press.stopImmediatePropagation();
    swallowPress(view);
  };
  const stop = (): void => {
    clearTimeout(timer);
    view.removeEventListener("pointerdown", onPointerDown, true);
    if (waiting.get(view)?.stop === stop) waiting.delete(view);
  };
  // The time itself is read from the events; the timer only removes the listener, later than a
  // press that waits behind a slow render.
  const timer = setTimeout(stop, left + TIME);
  forgetSecondPress(view);
  waiting.set(view, { clickedAt: timeStamp, stop });
  view.addEventListener("pointerdown", onPointerDown, true);
}
