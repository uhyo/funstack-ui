// No directive: a DOM helper (conventions 7.1).
import { flatTreeParent } from "./outside-press.js";
import { isPopoverOpen } from "./popover-open.js";

// The library popover parts (the shared popup hook's elements, both modes), each with the
// `source` of its current show (`ShownPopup.source`). Conventions 3.9.2.4: a library dialog's
// show hides the parts that are not around it, with events, before the platform's own hide
// (silent in WebKit, #311).
const parts = new Map<Element, () => Element | null>();

/**
 * Registers a library popover part's popup element and the `source` of its current show.
 * Returns the unregistration.
 */
export function registerPopoverPart(element: Element, source: () => Element | null): () => void {
  parts.set(element, source);
  return () => {
    if (parts.get(element) === source) parts.delete(element);
  };
}

/**
 * Whether a dialog's show would hide `element`: a shown `auto` or `hint` popover. The IDL value,
 * so a `hint` an engine does not support reads `"manual"`, which a dialog never hides.
 */
function listed(element: Node): element is Element {
  if (!(element instanceof Element) || !isPopoverOpen(element)) return false;
  const type = (element as HTMLElement).popover;
  return type === "auto" || type === "hint";
}

/**
 * Hides, with a plain `hidePopover()` (the platform's hide done by hand: events, focus return,
 * no library marker), every registered library popover part that `dialog`'s `showModal()` /
 * `show()` would hide: shown as `auto` or `hint` and not around the dialog (conventions
 * 3.9.2.4). Around: the popup element contains the dialog, or contains the popup element or
 * the `source` of a part around it, in the flat tree (a dialog in a shadow root is inside the
 * popover around its host, as for the platform). A shown `auto` / `hint` popover that is not a
 * library part, met on that walk, stops it: nothing is hidden, the platform's hide runs as
 * before.
 */
export function hidePopoversForDialogShow(dialog: HTMLDialogElement): void {
  if (parts.size === 0) return;
  const kept = new Set<Element>();
  const queue: Node[] = [];
  const enqueue = (node: Node | null): void => {
    if (node !== null) queue.push(node);
  };
  enqueue(flatTreeParent(dialog));
  for (let start = queue.shift(); start !== undefined; start = queue.shift()) {
    // The nearest inclusive ancestor a dialog's show would hide (a shown `manual` one is passed).
    let node: Node | null = start;
    while (node !== null && !listed(node)) node = flatTreeParent(node);
    if (node === null || !listed(node) || kept.has(node)) continue;
    const source = parts.get(node);
    // A popover the library does not know: what it is nested in is unknown.
    if (source === undefined) return;
    kept.add(node);
    enqueue(flatTreeParent(node));
    const shownWith = source();
    if (shownWith !== null && shownWith.isConnected) queue.push(shownWith);
  }
  // A copy: each hide runs the part's handlers, which may mount or unmount parts. Read at each
  // step: an earlier call may have hidden it (a popover nested in a part is hidden with it).
  for (const element of [...parts.keys()]) {
    if (kept.has(element) || !element.isConnected || !listed(element)) continue;
    (element as HTMLElement).hidePopover();
  }
}
