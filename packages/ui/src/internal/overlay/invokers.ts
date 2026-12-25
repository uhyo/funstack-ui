// No directive: DOM reads and listeners only (conventions 7.1). The platform's invoker
// relationship between an element and a popup, as the overlays read it.
import type { ChangeReason } from "../types.js";

/** An invoker's IDL; absent where the engine lacks the Popover API, Invoker Commands or interest. */
interface InvokerButton {
  readonly popoverTargetElement?: Element | null;
  readonly commandForElement?: Element | null;
  readonly command?: string;
  readonly interestForElement?: Element | null;
}

/**
 * The `source` of a `ToggleEvent` (Chromium 140, Firefox 145, Safari 26.5), a `CommandEvent` or
 * an `InterestEvent`: the invoker that caused it, `null` without one. Not in TypeScript's DOM lib
 * for all three.
 */
export function eventSource(event: Event): Element | null {
  return (event as Event & { readonly source?: Element | null }).source ?? null;
}

/**
 * Whether `source` (a `ToggleEvent.source`) is an element that names `popup`: through
 * `popovertarget`, `commandfor` or `interestfor`, whatever the action or command (conventions
 * 3.9.18). An invoker inside a shadow tree below the popup's tree is retargeted to its host and
 * names nothing.
 */
export function namesPopup(source: Element | null, popup: Element): boolean {
  if (source === null) return false;
  const invoker = source as InvokerButton;
  return (
    invoker.popoverTargetElement === popup ||
    invoker.commandForElement === popup ||
    invoker.interestForElement === popup
  );
}

// The popups whose next opening `beforetoggle` belongs to an invoker the event's `source` may not
// show (conventions 3.9.18 item 4).
const invokerOpens = new WeakSet<Element>();

/**
 * Marks the next opening `beforetoggle` of `popup` as an invoker's: called at the `command` event
 * of a show command, which fires before it in the same task (an invoker in a shadow tree, whose
 * `source` arrives as the host), and by the JS-free non-modal Dialog Trigger before its own
 * `show()` (no `source`). Consumed by `openReason`; dropped a timer task later (a command another
 * listener prevented).
 */
export function markInvokerOpen(popup: Element): void {
  invokerOpens.add(popup);
  setTimeout(() => invokerOpens.delete(popup), 0);
}

/**
 * The reason of an open the library did not start, at its opening `beforetoggle`: `"activate"`
 * when an element that names the popup is behind it, else `"platform"` (conventions 3.9.18 item
 * 3). Consumes the mark of `markInvokerOpen`.
 */
export function openReason(event: Event, popup: Element): ChangeReason {
  const marked = invokerOpens.delete(popup);
  return marked || namesPopup(eventSource(event), popup) ? "activate" : "platform";
}

/**
 * Whether the `ToggleEvent.source` of a close is a `popovertarget` invoker of `popup`. A
 * `commandfor` or `interestfor` invoker sets `source` too (Chromium's lost-interest hide, a
 * dismissal), and so names no `popovertarget` here.
 */
export function closedByPopoverTarget(event: ToggleEvent, popup: HTMLElement): boolean {
  return (eventSource(event) as InvokerButton | null)?.popoverTargetElement === popup;
}

/** The `<input>` types HTML counts as buttons: the ones `popovertarget` applies to. */
const INPUT_BUTTON_TYPES = new Set(["submit", "image", "reset", "button"]);

/**
 * Whether a press on `target` is a press on a foreign invoker of `popup`: its closest button (a
 * `<button>`, or an `<input>` of a button type) is outside the popup and names it through
 * `popovertarget`, or (a `<button>`) through `commandfor` with a popover command
 * (`toggle-popover`, `show-popover`, `hide-popover`). HTML's invoker relationship, the one light
 * dismiss exempts (conventions 3.5): a disabled button and a submit button with a form owner
 * invoke nothing. Read through the IDL, so an engine without it has no such invoker.
 */
export function isPopoverInvoker(target: EventTarget | null, popup: Element): boolean {
  if (!(target instanceof Element)) return false;
  const button = target.closest<HTMLButtonElement | HTMLInputElement>("button, input");
  if (button === null || popup.contains(button)) return false;
  const isInput = button.tagName === "INPUT";
  if (isInput && !INPUT_BUTTON_TYPES.has(button.type)) return false;
  if (button.disabled) return false;
  if (button.form !== null && (button.type === "submit" || button.type === "image")) return false;
  const invoker = button as InvokerButton;
  if (invoker.popoverTargetElement === popup) return true;
  return !isInput && invoker.commandForElement === popup && /-popover$/.test(invoker.command ?? "");
}

/**
 * Whether `element` is an interest invoker of `popup`: a `<button>`, an `<a href>` or an
 * `<area href>` (the elements HTML gives `interestfor`) whose `interestfor` names it. Read through
 * `interestForElement` where the engine has it (Chromium), else the attribute against the popup's
 * `id`, so a library rule that spares interest invokers holds in every engine. Light dismiss
 * counts such an element in the popover's ancestry, as a `popovertarget` button.
 */
export function isInterestInvoker(element: Element, popup: Element): boolean {
  const tag = element.tagName;
  if (tag !== "BUTTON" && !((tag === "A" || tag === "AREA") && element.hasAttribute("href"))) {
    return false;
  }
  if ("interestForElement" in element) {
    return (
      (element as { readonly interestForElement: Element | null }).interestForElement === popup
    );
  }
  const id = element.getAttribute("interestfor");
  return id !== null && id !== "" && id === popup.id;
}

/**
 * While a popup that closes on focus leaving is shown: a primary-button `mousedown` on a foreign
 * invoker of it moves no focus (conventions 3.5). Chromium and Firefox focus a button on
 * press, which would close the popup at the `focusout` before the click's own toggle (as
 * `"dismiss"`, and the toggle then re-showed it). Returns the cleanup.
 */
export function listenInvokerPresses(popup: HTMLElement): () => void {
  const doc = popup.ownerDocument;
  const onMouseDown = (event: MouseEvent) => {
    if (event.button === 0 && isPopoverInvoker(event.target, popup)) event.preventDefault();
  };
  doc.addEventListener("mousedown", onMouseDown, true);
  return () => doc.removeEventListener("mousedown", onMouseDown, true);
}
