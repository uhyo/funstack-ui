// The outside right- and middle-click close of an open `auto` popup, and of an open
// `lightDismiss` dialog (conventions 3.9.17). No directive: DOM listeners only (conventions 7.1).
import { dismissShown } from "./fact-hide.js";
import type { CauseRecorder } from "./fact-hide.js";
import { isInterestInvoker, isPopoverInvoker } from "./invokers.js";
import { isPopoverOpen } from "./popover-open.js";

/** One shown popup that closes on a right- or middle-click outside it. */
export interface OutsidePressPopup {
  /** The Root the close is recorded on; `undefined` in JS-free mode (nothing to record). */
  readonly root?: CauseRecorder | undefined;
  /**
   * The element the popup was shown with (`ShownPopup.source` of `use-popover-popup.ts`: what
   * the show actually used): a popup shown inside another through its source counts as nested
   * in it, as for the platform's popover stack.
   */
  readonly source: () => Element | null;
  /**
   * Whether a press on an element that invokes the popup (a `popovertarget` button, a
   * `commandfor` one with a popover command, a `<button>` / `<a href>` / `<area href>` whose
   * `interestfor` names it) is inside it, as for light dismiss (Popover, NavigationMenu). Menu closes
   * on a right-click on its Trigger, as native menus do.
   */
  readonly sparesInvokers: boolean;
  /** An event the popup has handled itself (Menu: a ContextTrigger's move); it stays open. */
  readonly handled?: ((event: Event) => boolean) | undefined;
  /**
   * Whether the popup is shown. Default: `:popover-open`. A `<dialog>` (Dialog, Drawer with
   * `lightDismiss`) is not a popover: `dialog.open`.
   */
  readonly shown?: (() => boolean) | undefined;
  /**
   * Whether the press is outside the popup, in place of the default notion (not in it, nor in a
   * popup nested in it, nor, with `sparesInvokers`, on an invoker): a dialog's, the `click`'s
   * notion (a modal dialog's `::backdrop`, a non-modal one's composed path). The nesting order
   * does not read it.
   */
  readonly outside?: ((event: Event) => boolean) | undefined;
  /**
   * Closes the popup for the press. Default: `dismissShown` with `root` (the cause recorded, then
   * `hideLayer`). A dialog records its cause and calls `requestClose()`.
   */
  readonly dismiss?: ((event: Event) => void) | undefined;
}

interface Entry extends OutsidePressPopup {
  readonly popup: HTMLElement;
}

/** The shown popups listening, per document, in the order they were shown. */
const registries = new WeakMap<Document, Entry[]>();

/**
 * The parent in the flat tree: the slot an element is assigned to, a shadow root's host. Also
 * the ancestry of a library dialog's walk (`dialog-show-hides.ts`).
 */
export function flatTreeParent(node: Node): Node | null {
  const slot = (node as Element | Text).assignedSlot;
  if (slot != null) return slot;
  const parent = node.parentNode;
  return parent instanceof ShadowRoot ? parent.host : parent;
}

/**
 * Whether `node` is inside `entry`'s popup in the sense of the platform's popover ancestry: in
 * it, a button that invokes it (when it spares invokers), or inside another listening popup
 * shown with a `source` inside it (a nested popup that is not its DOM descendant).
 */
function isWithin(node: Node | null, entry: Entry, entries: readonly Entry[], depth = 0): boolean {
  if (depth > entries.length) return false;
  for (let current = node; current !== null; current = flatTreeParent(current)) {
    if (current === entry.popup) return true;
    if (!(current instanceof Element)) continue;
    if (
      entry.sparesInvokers &&
      (isPopoverInvoker(current, entry.popup) || isInterestInvoker(current, entry.popup))
    ) {
      return true;
    }
    // `entries` holds shown popups only (the caller's snapshot).
    const nested = entries.find((other) => other.popup === current && other !== entry);
    if (nested !== undefined) {
      const source = nested.source();
      if (source !== null && isWithin(source, entry, entries, depth + 1)) return true;
    }
  }
  return false;
}

/** How many other listening popups `entry` is nested in. */
function nestingDepth(entry: Entry, entries: readonly Entry[]): number {
  let count = 0;
  for (const other of entries) {
    // From the popup itself: a popup reached through its source counts too.
    if (other !== entry && isWithin(entry.popup, other, entries)) count++;
  }
  return count;
}

function onOutsidePress(event: Event): void {
  const doc = (event.currentTarget as Document | null) ?? null;
  const entries = doc === null ? undefined : registries.get(doc);
  if (entries === undefined) return;
  const snapshot = entries.filter((entry) =>
    entry.shown === undefined ? isPopoverOpen(entry.popup) : entry.shown(),
  );
  if (snapshot.length === 0) return;
  // The real target: at the document an event from a shadow tree is retargeted to its host.
  const target = event.composedPath()[0] ?? event.target;
  const node = target instanceof Node ? target : null;
  // A popup that handled the event (a context menu's move) keeps it, and so does every popup
  // nested in it: the move re-shows the menu, which steps them out and brings them back.
  const handlers = snapshot.filter((entry) => entry.handled?.(event) ?? false);
  const closing = snapshot.filter(
    (entry) =>
      !handlers.some((handler) => handler === entry || isWithin(entry.popup, handler, snapshot)) &&
      (entry.outside === undefined ? !isWithin(node, entry, snapshot) : entry.outside(event)),
  );
  // Innermost first, so that each popup records the press as its own cause before the hide of
  // what is around it would close it (a step out records nothing; conventions 3.9.16.5). Dialogs
  // and popover parts alike: a Dialog in a Popover is dismissed before the Popover's hide, a
  // Popover in a Dialog before the Dialog's close.
  const depths = new Map(closing.map((entry) => [entry, nestingDepth(entry, snapshot)]));
  closing.sort((a, b) => depths.get(b)! - depths.get(a)!);
  for (const entry of closing) {
    if (entry.dismiss === undefined) dismissShown(entry.popup, entry.root, event);
    else entry.dismiss(event);
  }
}

function onPointerDown(event: Event): void {
  // The middle button; the right button closes at its `contextmenu`.
  if ((event as PointerEvent).button === 1) onOutsidePress(event);
}

/**
 * While `popup` is shown: a `contextmenu` (a right-click, the keyboard's context-menu key) or a
 * middle-button `pointerdown` outside it hides it at once, a fact recorded with that event as
 * its cause (`"dismiss"`; conventions 3.9.6, 3.9.17). Chromium's click-based light dismiss
 * ignores those buttons; Firefox's and WebKit's do not, but the middle `pointerdown`, and the `contextmenu`
 * where it fires at the press (Linux, macOS), come before the `pointerup` that would run it, so
 * the press is reported once. Where the `contextmenu` follows the release (Windows), Firefox's
 * light dismiss hides the popup first and its closing `beforetoggle` reports it; the `contextmenu` then finds
 * nothing shown. One pair of document listeners serves every popup, innermost first: the
 * `contextmenu` one in the bubble phase (a region's own handler runs first and can mark the event
 * as handled), the `pointerdown` one in the capture phase. A `<dialog>` joins with `shown`,
 * `outside` and `dismiss` of its own (`listenDialogOutsidePress`), so the innermost-first order
 * covers dialogs and popover parts together. Returns the cleanup.
 */
export function listenOutsidePress(popup: HTMLElement, options: OutsidePressPopup): () => void {
  const doc = popup.ownerDocument;
  let entries = registries.get(doc);
  if (entries === undefined) {
    entries = [];
    registries.set(doc, entries);
  }
  if (entries.length === 0) {
    doc.addEventListener("contextmenu", onOutsidePress);
    doc.addEventListener("pointerdown", onPointerDown, true);
  }
  const entry: Entry = { ...options, popup };
  entries.push(entry);
  const list = entries;
  return () => {
    const index = list.indexOf(entry);
    if (index === -1) return;
    list.splice(index, 1);
    if (list.length === 0) {
      doc.removeEventListener("contextmenu", onOutsidePress);
      doc.removeEventListener("pointerdown", onPointerDown, true);
    }
  };
}
