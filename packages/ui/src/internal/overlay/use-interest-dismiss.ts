"use client";
import { useCallback, useRef } from "react";
import { eventSource } from "./invokers.js";
import { dismissShown, isOpenStillPending } from "./fact-hide.js";
import { isPopoverOpen } from "./popover-open.js";
import type { PopoverRootValue } from "./use-overlay-root.js";

export interface InterestDismiss {
  /** `interest` at the popup: remembers the button that has interest in it. */
  onInterest(event: Event): void;
  /** `loseinterest` at the popup: the lost-interest hide (see `useInterestDismiss`). */
  onLoseInterest(event: Event): void;
  /** The opening `beforetoggle` the Root routes: whether it is the interest invoker's open. */
  noteOpen(event: ToggleEvent): void;
  /** The interest open is over: a fact hid the popup, or its close committed (#269). */
  noteClosed(): void;
  /** Whether the hide whose `toggle` arrived was the lost-interest hide; clears it. */
  takeLostInterest(): boolean;
  /**
   * An element attached as the popup. A different element from the one the interest state is
   * about (a remount) cancels a pending hide and forgets the invoker and the hide mark; the same
   * element re-attached (a callback ref whose identity changed, an `<Activity>` reveal) keeps
   * them (#271). Stable.
   */
  attach(element: HTMLElement): void;
  /**
   * Whether the popup's current open is the interest invoker's interest open (until its hide):
   * such a Popover closes rather than step out when what is around it hides (#263).
   */
  isInterestOpen(): boolean;
  /**
   * The element with interest whose interest open is the popup's current open, or `null`: the
   * `source` the library shows the popup with, so it is anchored to that element as the
   * platform's own interest show would anchor it (popover.md 2.9).
   */
  interestSource(): HTMLElement | null;
}

/**
 * Lost interest of an `interestfor` button naming the popup (library mode; Chromium; popover.md
 * lost-interest amendment), for `usePopoverPopup`. The platform hides only a popover its own
 * interest show opened (`invokedVia == kInterest`), and the library cancels that show and
 * re-shows with `showPopover({ source })`, so the platform never hides: the library does, as a
 * dismissal. Chromium also fires `loseinterest` from inside every hide of the popup while the
 * button has interest (Escape, script, the library's own close), before the state flips, and a
 * `hidePopover()` called from there re-enters the hide and loses its `toggle`: the hide waits one
 * task and runs only if the popup is still shown and still meant to be open, and returns no focus
 * to the Trigger. A pending interest open is cancelled instead.
 */
export function useInterestDismiss(
  ctx: PopoverRootValue,
  options: {
    /**
     * Called right before the lost-interest `hidePopover()` (HoverCard: blur focus inside the
     * popup, so a `hint` popover cannot restore it to the Trigger; hover-card.md 6.2).
     */
    readonly beforeHide?: ((popup: HTMLElement) => void) | undefined;
  } = {},
): InterestDismiss {
  const isLibrary = ctx.mode === "library";
  const { popupRef } = ctx;
  // The button that has interest in the popup (`InterestEvent.source`), whether the current open
  // was that button's interest open, the task that hides the popup on its lost interest, and
  // whether the hide in flight is that one.
  const interestInvoker = useRef<Element | null>(null);
  const interestOpen = useRef(false);
  // The element of the current interest open (its `beforetoggle` `source`), while it lasts.
  const openSource = useRef<HTMLElement | null>(null);
  const interestHideTask = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const interestHide = useRef(false);

  const onInterest = (event: Event): void => {
    const element = popupRef.current;
    if (!isLibrary || element === null || event.target !== element) return;
    interestInvoker.current = eventSource(event);
  };

  const onLoseInterest = (event: Event): void => {
    const element = popupRef.current;
    if (!isLibrary || element === null || event.target !== element) return;
    const source = eventSource(event);
    if (source === null || source !== interestInvoker.current) return;
    interestInvoker.current = null;
    if (!interestOpen.current) return;
    if (isPopoverOpen(element)) {
      clearTimeout(interestHideTask.current);
      interestHideTask.current = setTimeout(() => {
        interestHideTask.current = undefined;
        if (!isPopoverOpen(element) || !ctx.intended()) return;
        // Interest regained meanwhile (the pointer came back): the popup stays.
        if (interestInvoker.current !== null) return;
        interestHide.current = true;
        options.beforeHide?.(element);
        dismissShown(element, ctx, event);
      }, 0);
    } else if (isOpenStillPending(element, ctx, { hiddenBeforeToggle: false })) {
      // An open still pending (not one that stepped out with a container that hid, #259).
      interestOpen.current = false;
      openSource.current = null;
      ctx.requestClose(event, "dismiss");
    }
  };

  const noteOpen = (event: ToggleEvent): void => {
    // Chromium dispatches `interest` and then the interest show in one step, so a show whose
    // `source` is the remembered interest invoker is that button's interest open.
    const source = eventSource(event);
    interestOpen.current = source !== null && source === interestInvoker.current;
    openSource.current = interestOpen.current && source instanceof HTMLElement ? source : null;
  };

  const noteClosed = (): void => {
    interestOpen.current = false;
    openSource.current = null;
  };

  const takeLostInterest = (): boolean => {
    const lostInterest = interestHide.current;
    interestHide.current = false;
    return lostInterest;
  };

  // The element the state above is about: the last one attached.
  const attachedElement = useRef<HTMLElement | null>(null);
  const attach = useCallback((element: HTMLElement): void => {
    // The same element re-attached keeps everything: a detach is not a goodbye (a callback ref
    // whose identity changed detaches and re-attaches it in one commit, and its button keeps
    // interest, #271). A pending hide task captured the element and checks it is still shown.
    if (attachedElement.current === element) return;
    attachedElement.current = element;
    clearTimeout(interestHideTask.current);
    interestHideTask.current = undefined;
    interestHide.current = false;
    interestInvoker.current = null;
    // `interestOpen` is kept: it describes the current open until its close (`noteClosed`) or the
    // next open (`noteOpen`), whatever element shows it.
  }, []);

  const isInterestOpen = (): boolean => interestOpen.current;
  const interestSource = (): HTMLElement | null =>
    interestOpen.current ? openSource.current : null;

  return {
    onInterest,
    onLoseInterest,
    noteOpen,
    noteClosed,
    takeLostInterest,
    attach,
    isInterestOpen,
    interestSource,
  };
}
