// The swipe tracker (design/components/drawer.md 4.1, 9): Pointer Events bookkeeping for a drag
// of an element toward one of its edges, for mouse, pen and touch alike. It knows nothing of
// dialogs: the caller says which presses are candidates, which way the edge is and how far it
// is, and gets `start`, `move(offset)` and `end` callbacks. Drawer uses it; Toast's reserved
// swipe (toast.md 9.2) is meant to. No directive: DOM listeners only (conventions 7.1).
import { capturePointer } from "./pointer-capture.js";
import {
  SWIPE_SLOP,
  classifyPress,
  releaseOutcome,
  releaseVelocity,
  swipeOffset,
  swipeProgress,
  towardEdge,
} from "./swipe-arithmetic.js";
import type { SwipeDirection, SwipeSample } from "./swipe-arithmetic.js";

/** How a gesture that started ended. */
export interface SwipeEnd {
  /**
   * `"dismiss"`: released past the threshold or with a flick toward the edge. `"return"`:
   * released short of it, or moving back. `"cancel"`: the browser took the pointer
   * (`pointercancel`), the capture was lost, or another primary press came.
   */
  readonly outcome: "dismiss" | "return" | "cancel";
  /** The `pointerup`, the `pointercancel` or `lostpointercapture`, or the new press. */
  readonly event: Event;
  /** The offset reached, px. */
  readonly offset: number;
  /** The extent measured at the start, px. */
  readonly extent: number;
}

export interface SwipeTrackerOptions {
  /**
   * Whether a primary-button press can become a swipe, at the `pointerdown` (capture phase on
   * the element). Return the direction of the edge, or `null` for a press that is not a
   * candidate.
   */
  readonly press: (event: PointerEvent) => SwipeDirection | null;
  /**
   * The distance (px) that takes the element fully off its edge, measured once when the drag
   * starts, before the first `move`.
   */
  readonly extent: () => number;
  /** The drag started (the pointer is captured); `move` follows at once with the first offset. */
  readonly start: (event: PointerEvent) => void;
  /** The offset toward the edge (px, never below 0) and its fraction of the extent. */
  readonly move: (offset: number, progress: number, event: PointerEvent) => void;
  /** The drag ended. Not called for `cancel()` or `dispose()`. */
  readonly end: (end: SwipeEnd) => void;
}

export interface SwipeTracker {
  /** Whether a drag is in progress (between `start` and `end`). */
  readonly dragging: () => boolean;
  /** Drop the press or the drag without calling `end` (the caller ends it its own way). */
  readonly cancel: () => void;
  /** Remove every listener. */
  readonly dispose: () => void;
}

interface Press {
  readonly event: PointerEvent;
  readonly direction: SwipeDirection;
  readonly selection: SelectionSnapshot | null;
  /** Another element took the pointer's capture after the press (a slider thumb, a map). */
  capturedElsewhere: boolean;
  dragging: boolean;
  extent: number;
  offset: number;
  samples: SwipeSample[];
}

interface SelectionSnapshot {
  readonly anchorNode: Node | null;
  readonly anchorOffset: number;
  readonly focusNode: Node | null;
  readonly focusOffset: number;
}

/** The document's selection when it is not collapsed, else `null`. */
function selectionOf(doc: Document): SelectionSnapshot | null {
  const selection = doc.getSelection();
  if (selection === null || selection.isCollapsed) return null;
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  return { anchorNode, anchorOffset, focusNode, focusOffset };
}

/** Whether the press made a text selection: one exists now and it is not the one it found. */
function selectedSincePress(doc: Document, before: SelectionSnapshot | null): boolean {
  const now = selectionOf(doc);
  if (now === null) return false;
  return (
    before === null ||
    now.anchorNode !== before.anchorNode ||
    now.anchorOffset !== before.anchorOffset ||
    now.focusNode !== before.focusNode ||
    now.focusOffset !== before.focusOffset
  );
}

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/**
 * Whether the engine drags `target` natively without the author asking: an HTML element whose
 * `draggable` is true by default (a link with an `href`, an image), an SVG `<a>` with an `href`
 * or an SVG `<image>`. `draggable="true"` is the author's drag-and-drop, `"false"` none at all.
 */
function draggableByDefault(target: EventTarget | null): target is Element {
  if (!(target instanceof Element)) return false;
  const attribute = target.getAttribute("draggable")?.trim().toLowerCase();
  if (attribute === "true" || attribute === "false") return false;
  if (target instanceof HTMLElement) return target.draggable;
  if (target.namespaceURI !== SVG_NS) return false;
  if (target.localName === "image") return true;
  return (
    target.localName === "a" &&
    (target.hasAttribute("href") || target.hasAttributeNS(XLINK_NS, "href"))
  );
}

/** The native-drag guard of one candidate press (`guardNativeDrag`). */
interface DragGuard {
  /** The press became a swipe. */
  swiped: boolean;
  readonly dispose: () => void;
}

/**
 * The native-drag guard of one candidate press, from its `pointerdown` to its release
 * (design/components/drawer.md 4.1, Press): the `dragstart` of an element draggable by default
 * is prevented, whether the press is still recorded, dragging or already dropped (Firefox fires
 * it before any `pointermove`, Chromium after the first one, so the direction is not known
 * yet). A press whose native drag it prevented, that moved `SWIPE_SLOP` px and did not swipe,
 * has its `click` on that element swallowed, as the native drag would have: a drag never
 * follows a link. Only a pointer click (`detail` above 0) in the release's task: a keyboard
 * activation, or a release elsewhere followed by Enter, is untouched. A shorter move still clicks, as it does on a button. Once a drag was prevented,
 * a text selection the press makes is removed: the native drag would not have selected.
 */
function guardNativeDrag(doc: Document, down: PointerEvent): DragGuard {
  let prevented: Element | null = null;
  let moved = false;
  const selection = selectionOf(doc);
  const note = (event: PointerEvent): void => {
    if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) >= SWIPE_SLOP) {
      moved = true;
    }
    // Chromium turns a mouse drag whose link drag was prevented into a text selection: the
    // drag would not have selected, and the next press on the selection would drag that.
    if (prevented !== null && selectedSincePress(doc, selection)) {
      doc.getSelection()?.removeAllRanges();
    }
  };
  const onDragStart = (event: DragEvent): void => {
    if (!draggableByDefault(event.target)) return;
    event.preventDefault();
    prevented = event.target;
  };
  const onMove = (event: PointerEvent): void => {
    if (event.pointerId === down.pointerId) note(event);
  };
  const detach = (): void => {
    doc.removeEventListener("dragstart", onDragStart, true);
    doc.removeEventListener("pointermove", onMove, true);
    doc.removeEventListener("pointerup", onEnd, true);
    doc.removeEventListener("pointercancel", onEnd, true);
  };
  let cleanup = detach;
  const onEnd = (event: PointerEvent): void => {
    if (event.pointerId !== down.pointerId) return;
    if (event.type === "pointerup") note(event);
    detach();
    const target = prevented;
    if (event.type !== "pointerup" || target === null || !moved || guard.swiped) return;
    // The `click` follows the `pointerup` in the same task.
    const onClick = (click: MouseEvent): void => {
      // `detail` 0: a keyboard or synthetic activation, not the pointer's click.
      if (click.detail === 0) return;
      if (!(click.target instanceof Node) || !target.contains(click.target)) return;
      click.preventDefault();
      click.stopImmediatePropagation();
      stop();
    };
    const stop = (): void => {
      clearTimeout(timer);
      doc.removeEventListener("click", onClick, true);
    };
    doc.addEventListener("click", onClick, true);
    const timer = setTimeout(stop, 0);
    cleanup = stop;
  };
  doc.addEventListener("dragstart", onDragStart, true);
  doc.addEventListener("pointermove", onMove, true);
  doc.addEventListener("pointerup", onEnd, true);
  doc.addEventListener("pointercancel", onEnd, true);
  const guard: DragGuard = { swiped: false, dispose: () => cleanup() };
  return guard;
}

/**
 * Tracks swipes on `element`. A primary press the caller accepts is only recorded: no capture,
 * no `preventDefault()`, so a tap, a click and a text selection are untouched. When it has
 * moved `SWIPE_SLOP` px, more along the axis than across and toward the edge, it becomes a drag
 * (the pointer is captured on `element`) unless the press's `pointerdown` was
 * `defaultPrevented` (read then, so a handler that ran after the capture-phase listener
 * counts), another element took the pointer's capture, or a mouse press made a text selection.
 * A first move in another direction drops the press. From a candidate press to its release, the
 * native drag of a link or an image is prevented (`guardNativeDrag`).
 */
export function trackSwipe(element: HTMLElement, options: SwipeTrackerOptions): SwipeTracker {
  const doc = element.ownerDocument;
  let press: Press | null = null;
  let guard: DragGuard | null = null;

  const detachPress = (): void => {
    doc.removeEventListener("pointermove", onMove, true);
    doc.removeEventListener("pointerup", onUp, true);
    doc.removeEventListener("pointercancel", onCancel, true);
    doc.removeEventListener("gotpointercapture", onGotCapture, true);
    element.removeEventListener("lostpointercapture", onLostCapture);
  };

  /** Forget the press; release the capture of a drag that did not end with the button. */
  const clear = (): void => {
    const current = press;
    press = null;
    detachPress();
    if (current?.dragging) {
      const id = current.event.pointerId;
      try {
        if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
      } catch {
        // Not an active pointer any more.
      }
    }
  };

  const finish = (outcome: SwipeEnd["outcome"], event: Event): void => {
    const current = press;
    if (current === null || !current.dragging) {
      clear();
      return;
    }
    const { offset, extent } = current;
    clear();
    options.end({ outcome, event, offset, extent });
  };

  const onDown = (event: PointerEvent): void => {
    if (press !== null) {
      // A second primary press (another pointer type) ends what the first one did.
      if (event.isPrimary && event.pointerId !== press.event.pointerId) finish("cancel", event);
      else return;
    }
    if (!event.isPrimary || event.button !== 0) return;
    const direction = options.press(event);
    if (direction === null) return;
    guard?.dispose();
    guard = guardNativeDrag(doc, event);
    press = {
      event,
      direction,
      selection: event.pointerType === "mouse" ? selectionOf(doc) : null,
      capturedElsewhere: false,
      dragging: false,
      extent: 0,
      offset: 0,
      // The motion starts at the press: an engine may coalesce a flick's moves into the one
      // `pointermove` that starts the drag, and the velocity must still see the whole flick.
      samples: [{ time: event.timeStamp, toward: 0 }],
    };
    doc.addEventListener("pointermove", onMove, true);
    doc.addEventListener("pointerup", onUp, true);
    doc.addEventListener("pointercancel", onCancel, true);
    doc.addEventListener("gotpointercapture", onGotCapture, true);
  };

  const onGotCapture = (event: Event): void => {
    const current = press;
    if (current === null || current.dragging) return;
    if ((event as PointerEvent).pointerId !== current.event.pointerId) return;
    const target = event.target;
    if (target === element) return;
    // Touch and pen capture the pointer to the pressed element implicitly (Pointer Events 3).
    if (current.event.pointerType !== "mouse" && target === current.event.target) return;
    current.capturedElsewhere = true;
  };

  /** The press becomes a drag, or is dropped (`false`). */
  const tryStart = (current: Press, event: PointerEvent): boolean => {
    if (current.event.defaultPrevented || current.capturedElsewhere) return false;
    if (current.event.pointerType === "mouse" && selectedSincePress(doc, current.selection)) {
      return false;
    }
    if (!capturePointer(element, current.event.pointerId)) return false;
    current.dragging = true;
    if (guard !== null) guard.swiped = true;
    current.extent = options.extent();
    element.addEventListener("lostpointercapture", onLostCapture);
    options.start(event);
    return true;
  };

  const follow = (current: Press, event: PointerEvent): void => {
    const toward = towardEdge(
      event.clientX - current.event.clientX,
      event.clientY - current.event.clientY,
      current.direction,
    );
    current.samples.push({ time: event.timeStamp, toward });
    current.offset = swipeOffset(toward);
    // Firefox keeps extending the text selection of the press under pointer capture: a drag
    // moves, it does not select (Chromium selects nothing once captured).
    if (current.event.pointerType === "mouse" && selectedSincePress(doc, current.selection)) {
      doc.getSelection()?.removeAllRanges();
    }
    options.move(current.offset, swipeProgress(current.offset, current.extent), event);
  };

  const onMove = (event: PointerEvent): void => {
    const current = press;
    if (current === null || event.pointerId !== current.event.pointerId) return;
    if (!current.dragging) {
      const verdict = classifyPress(
        event.clientX - current.event.clientX,
        event.clientY - current.event.clientY,
        current.direction,
      );
      if (verdict === "wait") return;
      if (verdict === "drop" || !tryStart(current, event)) {
        clear();
        return;
      }
    }
    follow(current, event);
  };

  const onUp = (event: PointerEvent): void => {
    const current = press;
    if (current === null || event.pointerId !== current.event.pointerId) return;
    if (!current.dragging) {
      clear();
      return;
    }
    // The release position is the gesture's last (an engine may coalesce the final move into
    // the `pointerup`).
    follow(current, event);
    const velocity = releaseVelocity(current.samples);
    finish(releaseOutcome(current.offset, current.extent, velocity), event);
  };

  const onCancel = (event: PointerEvent): void => {
    if (press === null || event.pointerId !== press.event.pointerId) return;
    finish("cancel", event);
  };

  const onLostCapture = (event: PointerEvent): void => {
    if (press === null || event.pointerId !== press.event.pointerId) return;
    // `lostpointercapture` bubbles: a touch press's implicit capture on the pressed descendant
    // is lost when the drag takes the pointer, and that one is not ours.
    if (event.target !== element) return;
    // The `pointerup` comes first (it releases the capture after its dispatch), so this is a
    // capture taken away mid-drag.
    finish("cancel", event);
  };

  element.addEventListener("pointerdown", onDown, true);

  return {
    dragging: () => press?.dragging ?? false,
    cancel: clear,
    dispose: () => {
      clear();
      guard?.dispose();
      guard = null;
      element.removeEventListener("pointerdown", onDown, true);
    },
  };
}
