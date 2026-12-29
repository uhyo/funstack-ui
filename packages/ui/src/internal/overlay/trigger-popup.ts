// No directive: DOM reads and a registry (conventions 7.1).
import { isPopoverOpen } from "./popover-open.js";

/** The popups the library last showed from an element (the `source` of the show). */
const shownFrom = new WeakMap<Element, readonly WeakRef<HTMLElement>[]>();

/** Records that the library shows `popup` from `trigger`. */
export function notePopupOf(trigger: Element, popup: HTMLElement): void {
  const others = (shownFrom.get(trigger) ?? []).filter((ref) => {
    const other = ref.deref();
    return other !== undefined && other !== popup && isPopoverOpen(other);
  });
  shownFrom.set(trigger, [...others, new WeakRef(popup)]);
}

/**
 * Whether a popup of `trigger` other than `hint` is open: one the library showed from it (Menu,
 * Popover, MultiSelect, Combobox, HoverCard, ...), one it names with `popovertarget` or
 * `commandfor` (JS-free mode, a consumer's popover), or the picker of the `<select>` it is or is
 * in. A Tooltip or HoverCard on `trigger` does not open then: it would lie over the popup and take
 * the next Escape (tooltip.md 2.2). A Dialog is not a popup here: a modal one makes the page
 * inert, a non-modal one lives beside it.
 */
export function hasOpenPopup(trigger: HTMLElement, hint: HTMLElement): boolean {
  const { popoverTargetElement, commandForElement } = trigger as Partial<HTMLButtonElement>;
  const popups = [
    popoverTargetElement,
    commandForElement,
    ...(shownFrom.get(trigger) ?? []).map((ref) => ref.deref()),
  ];
  return (
    popups.some((popup) => popup != null && popup !== hint && isPopoverOpen(popup)) ||
    isPickerOpen(trigger.closest("select"))
  );
}

function isPickerOpen(select: HTMLSelectElement | null): boolean {
  if (select === null) return false;
  try {
    return select.matches(":open");
  } catch {
    // An engine without `:open`.
    return false;
  }
}

/**
 * Calls `onOpen` when a popup of `trigger` other than `hint` opens (`toggle` in capture at the
 * document: it does not bubble). Returns the cleanup.
 */
export function watchOpenPopup(
  trigger: HTMLElement,
  hint: HTMLElement,
  onOpen: () => void,
): () => void {
  const doc = trigger.ownerDocument;
  const onToggle = (event: Event): void => {
    if (event.target !== hint && hasOpenPopup(trigger, hint)) onOpen();
  };
  doc.addEventListener("toggle", onToggle, true);
  return () => doc.removeEventListener("toggle", onToggle, true);
}
