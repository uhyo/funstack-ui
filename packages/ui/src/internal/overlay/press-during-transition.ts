// A press on an open popup while a view transition runs (conventions 3.9.19, #333). No
// directive: DOM listeners only (conventions 7.1).
import { flatTreeContains } from "./flat-tree.js";
import { capturePointer } from "../pointer-capture.js";
import { isPopoverOpen } from "./popover-open.js";

/** The shown popups per document, in the order they were shown. */
const shownPopups = new WeakMap<Document, Set<HTMLElement>>();
/** The presses already looked at. */
const seen = new WeakSet<Event>();
/** What lies under a press that ended a view transition. */
const uncovered = new WeakMap<Event, Element>();
/** Stops waiting for the `mousedown` of the last such press. */
let forgetPress: (() => void) | undefined;

function isShown(popup: HTMLElement): boolean {
  return isPopoverOpen(popup) || (popup instanceof HTMLDialogElement && popup.open);
}

function isModalDialog(element: Element): boolean {
  try {
    return element.matches("dialog:modal");
  } catch {
    return false;
  }
}

function boxContains(popup: HTMLElement, { clientX, clientY }: PointerEvent): boolean {
  const { left, right, top, bottom } = popup.getBoundingClientRect();
  return left <= clientX && clientX <= right && top <= clientY && clientY <= bottom;
}

/** Whether the snapshots are painted: from then on `ready` is settled. */
function isPainted(root: Element): boolean {
  return root
    .getAnimations({ subtree: true })
    .some((animation) =>
      (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith("::view-transition"),
    );
}

/**
 * Whether a hit test at the press leaves `popup` out although its box is there: it is painted as a
 * snapshot. One at rest under something else (a toast) is in the list.
 */
function isCovered(popup: HTMLElement, { clientX, clientY }: PointerEvent): boolean {
  const tree = popup.getRootNode() as Document | ShadowRoot;
  return !tree.elementsFromPoint(clientX, clientY).some((hit) => flatTreeContains(popup, hit));
}

interface Hit {
  readonly popup: HTMLElement;
  readonly element: Element;
}

/** What of `popups` is under the press, hit-tested in the popup's own tree (a shadow root). */
function hitTest(
  popups: readonly HTMLElement[],
  { clientX, clientY }: PointerEvent,
): Hit | undefined {
  for (const popup of popups.toReversed()) {
    const tree = popup.getRootNode() as Document | ShadowRoot;
    const element = tree.elementFromPoint(clientX, clientY);
    if (element !== null && flatTreeContains(popup, element)) return { popup, element };
  }
  return undefined;
}

/**
 * Keeps focus where it is: the `mousedown` of the press goes to the same wrong target and would
 * move focus to the page, which closes a popup that closes on focus leaving. Touch sends its
 * `mousedown` after the release, to the real element: that one is left alone.
 */
function keepFocus(doc: Document, target: EventTarget, behind: boolean): void {
  const onMouseDown = (event: MouseEvent): void => {
    if (event.composedPath()[0] === target) {
      event.preventDefault();
      if (behind) event.stopPropagation();
    }
    forgetPress?.();
  };
  doc.addEventListener("mousedown", onMouseDown, true);
  forgetPress = () => {
    doc.removeEventListener("mousedown", onMouseDown, true);
    forgetPress = undefined;
  };
}

function onPointerDown(event: Event): void {
  if (seen.has(event)) return;
  seen.add(event);
  forgetPress?.();
  const press = event as PointerEvent;
  const target = event.composedPath()[0];
  if (!press.isPrimary || !(target instanceof Element)) return;
  const doc = target.ownerDocument;
  const transition = doc.activeViewTransition;
  if (!transition) return;
  const under = [...(shownPopups.get(doc) ?? [])].filter(
    (popup) => isShown(popup) && boxContains(popup, press),
  );
  if (under.length === 0) return;
  // While a modal dialog is open the rest is inert, `<html>` included: the press lands on it.
  // Any other target: a page with `::view-transition { pointer-events: none }`, where the press
  // falls through the snapshot to what is behind the popup.
  const behind = target !== doc.documentElement && !isModalDialog(target);
  if (
    behind &&
    !(
      isPainted(doc.documentElement) &&
      under.some((popup) => !flatTreeContains(popup, target) && isCovered(popup, press))
    )
  ) {
    return;
  }
  let hit: Hit | undefined;
  if (isPainted(doc.documentElement)) {
    transition.skipTransition();
    // None: a rounded corner, or something the page put on top. A press outside, as at rest.
    hit = hitTest(under, press);
  } else {
    // React reports a transition skipped before it is `ready` as an error.
    transition.ready.then(
      () => transition.skipTransition(),
      () => {},
    );
    const popup = under.at(-1)!;
    hit = { popup, element: popup };
  }
  if (hit === undefined || hit.element === target) return;
  uncovered.set(event, hit.element);
  // The release then targets the popup, whatever is painted by then: a transition whose callback
  // still runs, or the next one, which React starts as soon as this one has ended. The browser
  // ends the capture at the release, and a script's press has none. A Drawer around the popup does
  // not start a swipe for a pointer that something else has captured.
  capturePointer(hit.popup, press.pointerId);
  // What is behind must not act on the press (a Slider does, at the `pointerdown`). The other
  // listeners of the document still run, and so does light dismiss. Its touch events still come.
  if (behind) event.stopPropagation();
  keepFocus(doc, target, behind);
}

/**
 * The element of an open popup that `event` was meant for, when it is a `pointerdown` that landed
 * on `<html>` (or on the modal dialog around, or on what is behind the popup) because a view
 * transition paints the popup as a snapshot. `undefined` for every other event: its own target is
 * right. Ends the transition if the document listener has not run yet, so a caller does not depend
 * on the order of listeners.
 */
export function uncoveredTarget(event: Event): Element | undefined {
  if (event.type === "pointerdown") onPointerDown(event);
  return uncovered.get(event);
}

/**
 * While `popup` is shown (its native `toggle`), a press on it ends the document's running view
 * transition: the browser does not hit-test an element it paints as a snapshot, so the press
 * would land on `<html>`, and light dismiss would close the popup. The press also captures its
 * pointer to the popup: the platform's light dismiss compares the press with the release, which
 * is then on the popup, and leaves it open. One document listener serves every popup. Returns the cleanup.
 */
export function endTransitionOnPress(popup: HTMLElement): () => void {
  const doc = popup.ownerDocument;
  let popups = shownPopups.get(doc);
  if (popups === undefined) {
    popups = new Set();
    shownPopups.set(doc, popups);
  }
  const set = popups;
  const leave = (): void => {
    if (!set.delete(popup) || set.size > 0) return;
    doc.removeEventListener("pointerdown", onPointerDown, true);
    forgetPress?.();
  };
  const sync = (): void => {
    if (!isShown(popup)) {
      leave();
    } else if (!set.has(popup)) {
      if (set.size === 0) doc.addEventListener("pointerdown", onPointerDown, true);
      set.add(popup);
    }
  };
  popup.addEventListener("toggle", sync);
  sync();
  return () => {
    popup.removeEventListener("toggle", sync);
    leave();
  };
}
