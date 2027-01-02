"use client";
import { useCallback, useEffectEvent, useLayoutEffect, useReducer, useRef, useState } from "react";
import type { ReactNode, RefObject, ViewTransitionClass } from "react";
import { useContentFocusProbe } from "./content-focus-probe.js";
import { withCssTransitionCut } from "./css-transition-cut.js";
import { closedByPopoverTarget, eventSource, markInvokerOpen, openReason } from "./invokers.js";
import { supportsFocusVisibleOption } from "./focus-visible.js";
import type { QuietFocusTarget } from "./focus-visible.js";
import {
  commandOf,
  renderOverlayContent,
  resolveInitialFocus,
  returnFocusToTrigger,
  useCloseHold,
  useInitialFocusTarget,
  useMountedRef,
} from "./overlay-popup.js";
import { createPopupFlags, logShownIfChanged, reportFact, showWithFocus } from "./overlay-show.js";
import { useApplyOpenState } from "./use-apply-open-state.js";
import { hideLayer } from "./layer-gate.js";
import type { WhenHidden } from "./layer-gate.js";
import { isPopoverOpen } from "./popover-open.js";
import { noteClosing, noteOpening } from "./running-hides.js";
import { registerPopoverPart } from "./dialog-show-hides.js";
import { endTransitionOnPress } from "./press-during-transition.js";
import { cancelRepeatsAcross } from "./held-key.js";
import { rememberClicks } from "./second-press.js";
import { stopLabelClicks } from "./label-click.js";
import { createBlockedShowRetry, tryShowPopover } from "./popover-show.js";
import { notePopupOf } from "./trigger-popup.js";
import { writeUrgently } from "../action/write-urgently.js";
import { paragraphBreakMessage } from "../paragraph-break.js";
import { useElementCheck } from "../use-element-check.js";
import { useClosedDisplayCheck } from "./closed-display-check.js";
import { useInterestDismiss } from "./use-interest-dismiss.js";
import type { ChangeReason } from "../types.js";
import { useLatest } from "../use-latest.js";
import { useShownNameWarning } from "../use-name-warning.js";
import type { OverlayCloseIntent, PopoverRootValue } from "./use-overlay-root.js";

export interface UsePopoverPopupOptions {
  /** Public name of the part for development warnings (`"Popover.Popup"`). */
  readonly part: string;
  /**
   * Element to focus on open (design 6.1): a ref, or a selector resolved inside the popup (the
   * consumer's `initialFocus`, also written as `autofocus` in JS-free mode); or a function called
   * right before each library open (Menu: the first or last item by open cause; Combobox: none).
   * The function's `null` leaves the choice to the platform, and a `QuietFocusTarget` asks for
   * focus without the focus ring (a pointer-opened menu).
   */
  readonly initialFocus?:
    | RefObject<HTMLElement | null>
    | string
    | ((popup: HTMLElement) => HTMLElement | QuietFocusTarget | null)
    | undefined;
  /** The consumer's `keepMounted`: `renderContent` keeps the children in an `<Activity>`. */
  readonly keepMounted?: boolean | undefined;
  /**
   * Menu, while an item's action is unsettled (design/components/menu.md 2.3 rule 4): a closed
   * popup keeps its children as they are, `keepMounted` or not. Not in a hidden `<Activity>`: React
   * does not reveal a component whose async transition is pending until that has ended, so the
   * menu would not open again during the action.
   */
  readonly keepContent?: boolean | undefined;
  /** The consumer's `transition`; decides how a library-driven close keeps its content (4.4). */
  readonly transition: ViewTransitionClass | undefined;
  /**
   * Installs listeners that live while the popup is shown (Menu, Popover, NavigationMenu: the
   * outside right- and middle-click close, which reads `shown.source()`; Menu, Combobox and
   * NavigationMenu: the foreign invoker press guard) and returns their cleanup.
   * Called at the `toggle` that finds the popup shown, and again when the ref attaches to a
   * shown popup; the cleanup runs at the `toggle` of the close and when the element detaches.
   */
  readonly whileShown?: ((popup: HTMLElement, shown: ShownPopup) => () => void) | undefined;
  /**
   * The `source` of each library `showPopover({ source })`, read right before the call. Default:
   * the element with interest for an interest open (popover.md 2.9), else the registered
   * Trigger. Menu passes the ContextTrigger region for a point open
   * (design/components/context-menu.md 14).
   */
  readonly source?: () => HTMLElement | null;
  /**
   * Every library show is a no-focus show (HoverCard, design/components/hover-card.md 6.2): no
   * initial focus target, and the popup is `inert` for the `showPopover()` call, as for the
   * re-open of a refused fact, so no focusing step (a consumer's `autofocus`) can move focus.
   */
  readonly quietShow?: boolean | undefined;
  /**
   * Called for every open the library did not start (a foreign invoker, a script
   * `showPopover()`, an interest show) at its `beforetoggle`, before it is routed through the Root.
   * `false` cancels the open and dispatches nothing (HoverCard's "no open until fresh interest",
   * hover-card.md 2.4). Default: every open is routed.
   */
  readonly allowOpen?: ((event: ToggleEvent) => boolean) | undefined;
  /**
   * The tag names the popup element may have (the development element check). Default
   * `["DIALOG", "DIV"]`; HoverCard adds `"SPAN"` for a card inside running text.
   */
  readonly elements?: readonly string[] | undefined;
  /**
   * Called right before the lost-interest hide of an interest-opened popup
   * (`use-interest-dismiss.ts`). HoverCard blurs focus inside the card there, so neither the
   * focus-return fallback nor a `hint` popover's own restore moves focus to the Trigger
   * (hover-card.md 6.2).
   */
  readonly beforeInterestHide?: ((popup: HTMLElement) => void) | undefined;
  /**
   * Called when a routed foreign or interest open passed `allowOpen`, right before it is
   * dispatched (HoverCard attaches its document listeners there).
   */
  readonly onRoutedOpen?: ((event: ToggleEvent) => void) | undefined;
  /**
   * What the popup does when what is around it hides (`WhenHidden`, conventions 3.9.16.1),
   * read when the hide is asked, with whether its current open is an interest open (popover.md
   * 2.9). `"closes"`: Menu, the Combobox and MultiSelect listboxes, a NavigationMenu panel,
   * HoverCard, a Popover during an interest open. `"closes-with-layer"`: a submenu
   * (design/components/menu.md 7, "A menu closes its submenus"). Without it the popup returns
   * (`"returns"`).
   */
  readonly whenHidden?: ((popup: { readonly interestOpen: boolean }) => WhenHidden) | undefined;
}

/** What `whileShown` can read of the popup's current show. */
export interface ShownPopup {
  /**
   * The element the popup was shown with, read at each call: the `source` the library's last
   * `showPopover({ source })` passed (the Trigger, the element with interest for an interest
   * open, Menu's region), the `ToggleEvent.source` of a show the browser ran itself (JS-free
   * mode), the Trigger for a popup found shown at hydration (its pre-hydration invoker); `null`
   * when shown with none. The platform nests a popover in the one that holds this element.
   */
  readonly source: () => Element | null;
}

export interface PopoverPopupHook {
  /** Callback ref for the popup element; pass as `useRender`'s `ref`. */
  readonly setElement: (element: HTMLElement) => () => void;
  /**
   * Whether the children are shown: deferred committed open (conventions 3.2), or held while
   * the hide animates (4.4). Library mode only; JS-free mode always renders them.
   */
  readonly visible: boolean;
  /**
   * The popup's children by mode, `visible` and `keepMounted` (`renderOverlayContent`), inside
   * the focus probe: when a close commit unmounts the content while it holds focus (a
   * library-driven close with `transition`), the hide that follows returns focus to the Trigger
   * (design 6.2).
   */
  readonly renderContent: (children: () => ReactNode) => ReactNode;
  /**
   * Re-shows a shown popup in place (`hidePopover()` + `showPopover({ source })` under the
   * opening flag, initial focus resolved again): Menu's move to a new point
   * (design/components/context-menu.md 4.3). The platform coalesces the two toggles into one
   * `toggle` (`open` to `open`), so nothing is dispatched. No-op (`false`) when the popup is not
   * shown.
   */
  readonly reshow: () => boolean;
}

const isDev = process.env.NODE_ENV !== "production";

const DEFAULT_ELEMENTS: readonly string[] = ["DIALOG", "DIV"];

/** `["DIALOG", "DIV"]` as "a <dialog> or a <div>". */
function describeElements(elements: readonly string[]): string {
  const names = elements.map((tag) => `a <${tag.toLowerCase()}>`);
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} or ${names.at(-1) ?? ""}`;
}

/** The popup roles that require a name (a listbox's name is checked on the List). */
function needsName(element: Element): boolean {
  const role = element.getAttribute("role");
  return role === "dialog" || role === "alertdialog" || role === "menu";
}

/** Whether `element` sits inside a popover that is not shown (an outer popup that closed). */
function insideHiddenPopover(element: Element): boolean {
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    if (node.hasAttribute("popover") && !isPopoverOpen(node)) return true;
  }
  return false;
}

/**
 * Everything in a popover-like Popup except rendering (design/components/popover.md 14.2): mount
 * reconciliation, the apply effect, the native `beforetoggle` / `toggle` / `command` listeners
 * (and `interest` / `loseinterest`), close intents, the focus-return fallback, the JS-free
 * `data-open` sync, the deferred unmount while a hide animates, and `initialFocus`. Shared by
 * Popover, Menu and Combobox.
 */
export function usePopoverPopup(
  ctx: PopoverRootValue,
  options: UsePopoverPopupOptions,
): PopoverPopupHook {
  const { part, initialFocus, transition } = options;
  // The consumer's ref or selector; a resolver function is read at each open only.
  const staticFocus = typeof initialFocus === "function" ? undefined : initialFocus;
  const isLibrary = ctx.mode === "library";
  // The library's own shows and hides cut the popup's CSS transitions while a view transition
  // runs (conventions 5.1).
  const hasTransition = transition !== undefined;
  const { popupRef, triggerRef, setShown } = ctx;

  // The opening `beforetoggle` lets this one through: the library's own `showPopover()`.
  const opening = useRef(false);
  // JS-free mode: the reason of the current open, taken at its `beforetoggle` for the event log's
  // entry at the `toggle` (conventions 16.6 item 2).
  const openedBy = useRef<ChangeReason>("platform");
  // Set across `reshow()`: the show is not a new open.
  const reshowing = useRef(false);
  // `awaitingClose` (design 2.5), the library echo `libraryHide` (conventions 3.9.2) and
  // `quietNextShow` (3.9.4, 3.9.16.3; #155: otherwise Tab and Escape could never leave a menu
  // whose parent keeps `open={true}`), as Dialog's.
  const [flags] = useState(createPopupFlags);
  // Whether focus was inside the popup when its last close began (design 6.2 rule 1).
  const focusWasInside = useRef(false);
  const initialFocusTarget = useInitialFocusTarget(part, "popup");
  // `interestfor` (library mode, popover.md lost-interest amendment).
  // The latest render's callback, read at the hide (an insertion-effect ref).
  const beforeInterestHide = useLatest(options.beforeInterestHide);
  const interest = useInterestDismiss(ctx, {
    beforeHide: (element) => beforeInterestHide.current?.(element),
  });
  // The element the current show used as its `source` (`ShownPopup`).
  const shownSource = useRef<Element | null>(null);
  const [shown] = useState<ShownPopup>(() => ({ source: () => shownSource.current }));
  // The cleanup of `whileShown` while the popup is shown.
  const stopWhileShown = useRef<(() => void) | null>(null);
  const stopListeningWhileShown = (): void => {
    stopWhileShown.current?.();
    stopWhileShown.current = null;
  };

  // `held`: children stay mounted while the hide animates (design 4.4).
  const exit = useCloseHold(ctx.deferred, isLibrary, transition);
  const committedHeld = useLatest(exit.held);
  // The commit at the end of a fact's hide (conventions 3.9.3, 3.9.4): the fact was told at the
  // `beforetoggle`, and the apply effect must run again to re-open a refused one. Normally the
  // `toggle`'s `setShown(false)` (the mirror goes from `true` to `false`) or the release of the
  // hold provides that commit; this write is for the case with neither: a show and a dismissal in
  // one task (the mirror never became `true`) while a CSS exit holds the content. The row "a
  // refused fact on a popup hidden before the toggle of its show" in fact-order.browser.test.tsx
  // fails without it (Chromium); other rows pass without it.
  const [, commitHideEnd] = useReducer((n: number) => n + 1, 0);
  // Whether the Popup is mounted, for the #159 replay and the blocked show's commit.
  const mounted = useMountedRef();
  // A show the platform blocked (conventions 3.9.2.3: another popover's show or hide is running)
  // is made by a commit of the Popup a timer task later, which the apply effect decides from
  // what is committed then. One timer per Popup; the third blocked retry in a row is thrown.
  const [, commitBlockedShow] = useReducer((n: number) => n + 1, 0);
  const [blockedShow] = useState(() =>
    createBlockedShowRetry(() => {
      if (mounted.current) commitBlockedShow();
    }),
  );

  // Whether the content unmounted while holding focus since the popup was last shown.
  const contentProbe = useContentFocusProbe(popupRef);
  const { wrapContent } = contentProbe;

  const syncOpen = (element: HTMLElement): void => {
    // JS-free mode only (design 9): read the DOM, not `newState`, so a stale task cannot
    // lie.
    triggerRef.current?.toggleAttribute("data-open", isPopoverOpen(element));
  };

  // Design 6.2 rule 2, for a close that began with focus inside; not to a Trigger inside a
  // hidden popover.
  const returnFocus = (element: HTMLElement): void =>
    returnFocusToTrigger(element, triggerRef.current, (trigger) => !insideHiddenPopover(trigger));

  // --- Opening ------------------------------------------------------------------------------

  // The initial focus target inside the popup, and whether it is focused without the focus ring.
  const resolveFocusTarget = (
    element: HTMLElement,
  ): { readonly target: HTMLElement; readonly quiet: boolean } | null => {
    if (typeof initialFocus === "function") {
      const resolved = initialFocus(element);
      // `== null`: a resolver that returns `undefined` leaves the choice to the platform too.
      if (resolved == null) return null;
      const target = resolved instanceof HTMLElement ? resolved : resolved.element;
      if (!element.contains(target)) return null;
      // A pointer open asks for no focus ring: `focus({ focusVisible: false })` after the show,
      // where the engine reads that option (QuietFocusTarget).
      const quiet =
        !(resolved instanceof HTMLElement) && supportsFocusVisibleOption(element.ownerDocument);
      return { target, quiet };
    }
    const target = initialFocusTarget(element, staticFocus);
    return target === null ? null : { target, quiet: false };
  };

  // `false`: the platform blocked the show (conventions 3.9.2.3).
  const showPopup = (element: HTMLElement): boolean => {
    // A quiet show never moves focus (the re-open of a refused fact, #155, #156; a return,
    // conventions 3.9.16.3; HoverCard's every show): no initial focus target, and the popup is
    // `inert` for the call (showWithFocus), whether the focusing steps are the dialog focusing
    // steps of a `<dialog>` (Popover's default) or a consumer's own `autofocus` in any popup.
    const tookQuiet = flags.takeQuiet();
    const quiet = tookQuiet || options.quietShow === true;
    let blocked = false;
    const focus = quiet ? null : resolveFocusTarget(element);
    // Otherwise the popover focusing steps honour `autofocus` (and run the dialog focusing steps
    // for a <dialog>, in every engine). Never `.focus()` (6.1) except for the quiet target above.
    showWithFocus(element, {
      quiet,
      autofocus: focus !== null && !focus.quiet ? focus.target : null,
      show: () => {
        opening.current = true;
        try {
          // An interest open is anchored to the element with interest (popover.md 2.9).
          const source =
            options.source !== undefined
              ? options.source()
              : (interest.interestSource() ?? triggerRef.current);
          const used = source != null && source.isConnected ? source : null;
          shownSource.current = used;
          if (used !== null) notePopupOf(used, element);
          withCssTransitionCut(element, hasTransition, () => {
            blocked = !tryShowPopover(
              element,
              used !== null ? { source: used } : undefined,
              blockedShow,
            );
          });
        } finally {
          opening.current = false;
        }
      },
    });
    if (blocked) {
      // The show did not happen: what it consumed is put back, so that the show that succeeds
      // is quiet the same way (a return, the re-open of a refused fact).
      if (tookQuiet) flags.markQuiet();
      return false;
    }
    if (focus?.quiet === true && isPopoverOpen(element) && element.contains(focus.target)) {
      focus.target.focus({ focusVisible: false } as FocusOptions);
    }
    return true;
  };

  const reshow = (): boolean => {
    const element = popupRef.current;
    if (!isLibrary || element === null || !isPopoverOpen(element)) return false;
    // The hide half's `beforetoggle` records `awaitingClose` / `focusWasInside`; the coalesced
    // `toggle` finds the popup open again, so it clears `awaitingClose`, returns no focus and
    // notifies nothing. The show half runs under `showPopup`'s opening flag (conventions 3.5, the
    // move); the hide half needs none, only an opening `beforetoggle` reads it.
    reshowing.current = true;
    // The hide half is the library's own: its `beforetoggle` tells nothing (conventions 3.9.2.1).
    flags.markLibraryClose();
    try {
      // One cut around both halves (the show's own cut, nested, does nothing). The hide half is a
      // library hide of the layer: what is shown inside steps out first (a submenu closes), and
      // comes back right after the show half, as after any show of its container (#259).
      withCssTransitionCut(element, hasTransition, () => {
        hideLayer(element);
        showPopup(element);
      });
    } finally {
      reshowing.current = false;
    }
    // Quietly: the move focuses the menu's first item, not a popup coming back (review of #259,
    // N5). A submenu does not come back: it closed with the hide half.
    if (isPopoverOpen(element) && layer !== null) layer.quietly(true, () => layer.rejoinNested());
    // Whether or not the engine fires the coalesced `toggle`, the close bookkeeping of the hide
    // half is void: the popup is open again.
    flags.endClose();
    focusWasInside.current = false;
    return isPopoverOpen(element);
  };

  // Mount reconciliation (design 2.4): a click before hydration opened the popover natively.
  // Runs before the apply effect; the dispatch makes the apply effect wait for it.
  const reconcileOnMount = useEffectEvent(() => {
    const element = popupRef.current;
    if (element === null) return;
    if (!isLibrary) {
      syncOpen(element);
      return;
    }
    // Also run by an `<Activity>` reveal. A popup still shown inside its own hide (an `<Activity>`
    // hidden and revealed within that hide, #304) is closing, not opened natively.
    if (isPopoverOpen(element) && !flags.awaitingClose()) ctx.requestOpen(undefined, "platform");
  });
  useLayoutEffect(() => {
    reconcileOnMount();
  }, []);

  // The library's hide of a step out (#258) and of a close with the enclosing layer (#259).
  const stepOutPopup = (element: HTMLElement): void => {
    // A hide already under way (its closing `beforetoggle` was heard, its `toggle` has not come:
    // a fact whose commit hid an `<Activity>` around the Popup, conventions 3.9.2.1) is left
    // alone: the browser ends it, and its `toggle` (or the end-of-hide check armed at its
    // `beforetoggle`, `flags.watchClose`) ends the wait. Ending the wait here would let a reveal
    // committed inside that hide call `showPopover()` there, which throws (#304).
    if (flags.awaitingClose()) return;
    // The hide is the library's (the echo marker: its `beforetoggle` tells nothing; heard by no
    // listener while an `<Activity>` has detached the ref, the marker is dropped by the next
    // show's `beforetoggle`), and it
    // is not a close the apply effect must wait for: a show that follows right after the
    // container's coalesces with it, as in `reshow`. No focus return: the container's own
    // hide, or its show, decides where focus goes.
    flags.markLibraryClose();
    withCssTransitionCut(element, hasTransition, () => element.hidePopover());
    flags.endClose();
    focusWasInside.current = false;
  };

  // The apply effect (design 2.5). Keep this call right after mount reconciliation (as in
  // Dialog.Popup): layout effects run in call order, and at mount the reconciliation's dispatch
  // must come first, so that the first apply sees it in flight and waits.
  const layer = useApplyOpenState(ctx, {
    flags,
    exit,
    probe: contentProbe,
    isShown: isPopoverOpen,
    show: showPopup,
    // A container's show hides a popover ("hide all popovers until").
    hiddenByLayerShow: true,
    closes:
      options.whenHidden !== undefined
        ? {
            whenHidden: () => options.whenHidden!({ interestOpen: interest.isInterestOpen() }),
            // As `stepOut`'s hide: the echo marked, no wait, no focus return. An interest open
            // stays one until the close commits (below): a controlled parent may refuse it, and
            // the popup shown again is the same interest open (#269).
            hide: (element) => stepOutPopup(element),
            // The fact with no event heard (the close commit hid the content first): what the
            // `toggle` listener does for a fact, then the Root.
            report: () => reportFact(ctx, flags, ctx.takeCloseIntent(), undefined, true),
          }
        : undefined,
    stepOut: (element) => stepOutPopup(element),
    // JS-free mode: what a script would do; the `toggle` writes the Trigger's `data-open`. The
    // event log's `"dismiss"` (conventions 16.6) is written here: after a boundary hid the Popup,
    // the ref's cleanup already removed the `toggle` listener (the guard drops the second one when
    // it is still attached, as in a layer's step out).
    jsFreeHide: (element) => {
      element.hidePopover();
      if (!isPopoverOpen(element)) logShownIfChanged(ctx.logShown, element, false, "dismiss");
    },
    hide: (element) => {
      withCssTransitionCut(element, hasTransition, () => element.hidePopover());
      // The close commit may have unmounted the focused content before the hide: the platform
      // restores focus only from inside the popover, so do it now.
      if (focusWasInside.current) returnFocus(element);
    },
  });

  // An interest open ends when the popup is committed closed (#269): the library's own hides
  // (their echo) leave the flag, so that a close a controlled parent refuses, shown again, is
  // still the interest open (losing interest hides it, the next step out closes it), and the
  // commit that adopts a close clears it, so a later open by the Trigger is not one. A fact's
  // `toggle` clears it at once (`handleHidden`). Across a boundary too: the ref survives an
  // `<Activity>`, and the reveal's run sees a close committed while hidden.
  const committedOpen = useRef(false);
  useLayoutEffect(() => {
    if (committedOpen.current && !ctx.deferred) interest.noteClosed();
    committedOpen.current = ctx.deferred;
    // A commit that no longer wants the popup shown ends a row of blocked shows (3.9.2.3).
    if (!ctx.deferred) blockedShow.reset();
  });

  // --- Native listeners (conventions 7.4; filtered on target: React 19.3.1 emulates bubbling
  // of `toggle`, and a nested popover's events reach this element through the real DOM too) ---

  const onBeforeToggle = (event: Event): void => {
    const element = popupRef.current;
    if (element === null || event.target !== element) return;
    const toggle = event as ToggleEvent;
    if (toggle.newState === "open") {
      // An echo marker left by a hide no listener heard (an `<Activity>` had detached them) is
      // void: this is a show, and the next hide is not that one.
      flags.takeLibraryClose();
      // Its last hide is over (also for a routed open that is then cancelled): a Dialog no
      // longer waits for it (conventions 3.9.2.3).
      noteOpening(element);
      // Every open the library did not start itself is routed through the Root (design 2.2):
      // a foreign `show-popover` / `toggle-popover` invoker, a script `showPopover()`.
      if (isLibrary && !opening.current) {
        event.preventDefault();
        // Whether an element that names the popup asked (conventions 3.9.18 item 3).
        const reason = openReason(event, element);
        if (options.allowOpen !== undefined && !options.allowOpen(toggle)) {
          contentProbe.forget();
          return;
        }
        interest.noteOpen(toggle);
        options.onRoutedOpen?.(toggle);
        ctx.requestOpen(event, reason);
      } else {
        // A show the browser runs itself (JS-free mode): its invoker, if any, is the source.
        if (!opening.current) {
          shownSource.current = eventSource(toggle);
          openedBy.current = openReason(event, element);
        }
        // A Close action that resolves after this open must not close it (design 3.4). A re-show
        // (Menu's move) is the same open: an item action pending across it still closes.
        if (!reshowing.current) ctx.nextOpenGeneration();
      }
      contentProbe.forget();
    } else {
      // A foreign `popovertarget` invoker closing the popup (design 2.3): `source` is the
      // button, and `null` for Escape, light dismiss and script. The library's own parts never
      // get here with a source (their clicks are cancelled; their closes are `hidePopover()`). A
      // button with `commandfor` as well runs its command, whose intent comes first and stays.
      // Recorded in JS-free mode too: the event log's reason (conventions 16.6 item 2).
      if (closedByPopoverTarget(toggle, element)) {
        ctx.recordCloseIntent({ reason: "activate", event }, { unlessRecorded: true });
      }
      const echo = flags.noteBefore();
      ctx.noteHide(echo);
      flags.beginClose();
      // Inside this hide, a library Dialog waits (conventions 3.9.2.3).
      noteClosing(element);
      // The end of a hide that gets no `toggle` (conventions 3.9.2.1): a dialog shown or a
      // popover around it hidden inside this `beforetoggle` aborts it (HTML queues no `toggle`),
      // or an `<Activity>` detached the listeners before the `toggle`. JS-free mode too.
      flags.watchClose({
        hidden: () => !isPopoverOpen(element),
        end: (same, told, wasEcho) => {
          // `mounted` is false after an unmount, and also while an `<Activity>` hides the Popup
          // (`useMountedRef` is a passive effect): `flags` has ended the wait all the same, and
          // the reveal's apply effect shows a refused popup again or finds it closed (#308).
          if (mounted.current) handlers.current.endLostHide(same as HTMLElement, told, wasEcho);
        },
      });
      exit.recordBaseline(element);
      const active = element.ownerDocument.activeElement;
      focusWasInside.current =
        (active !== null && element.contains(active)) || contentProbe.hadFocus();
      contentProbe.forget();
      if (echo) return;
      // The fact is told here (conventions 3.9.2.1, 3.9.3): the hide can no longer be stopped,
      // and the closing `beforetoggle` events of one gesture fire innermost first in every
      // engine. The popup is still shown; its `toggle` ends the hide a task later.
      const intent = ctx.takeCloseIntent();
      if (isLibrary) {
        // The children stay mounted until the `toggle` reads the exit animations, also with
        // `transition` (the fact's commit is no view transition).
        writeUrgently(exit.holdDuringRender, () => committedHeld.current);
        interest.noteClosed();
        reportFact(ctx, flags, intent, event, true);
      } else {
        // `false`, not the DOM: the popup still reads as shown (conventions 16.6 item 3).
        logShownIfChanged(ctx.logShown, element, false, intent?.reason ?? "dismiss");
      }
    }
  };

  // The work of a `toggle` that finds the popup hidden; also replayed for an element that remounted
  // before its `toggle` (#159; `event` is `undefined` there: no event fired). `told`: the
  // `beforetoggle` of this hide was heard, and told the fact if it was one (conventions 3.9.2.1):
  // only the end of the hide is left. Otherwise this is the fallback that tells it.
  const handleHidden = (
    element: HTMLElement,
    event: Event | undefined,
    echo: boolean,
    lostInterest: boolean,
    told: boolean,
  ): OverlayCloseIntent | undefined => {
    // A fact ends an interest open; the library's own hide leaves it to the close commit (above).
    if (!echo && !told) interest.noteClosed();
    // Focus return for what the platform leaves out (design 6.2): a nested popover restores
    // nothing, and an opener that is gone leaves focus inside the hidden popup. Not after a
    // lost-interest hide: the platform never focuses the invoker there, and focusing a Trigger
    // with `interestfor` would give it interest again and re-open the popup.
    const wasInside = focusWasInside.current;
    focusWasInside.current = false;
    if (wasInside && !lostInterest) returnFocus(element);

    const intent = told ? undefined : ctx.takeCloseIntent();
    if (isLibrary) {
      exit.afterClose(element, echo);
      if (echo) return intent;
      if (told) {
        // The end of a fact's hide always commits: the apply effect re-opens a refused fact here
        // (conventions 3.9.4).
        commitHideEnd();
      } else {
        // Anything but the library's own hide is a fact: committed `false` now (urgent, this
        // event's commit), and `openChangeAction` is told (conventions 3.9.3). A recorded intent
        // names its event, `undefined` included (HoverCard's close when it becomes disabled,
        // hover-card.md 2.5); without one it is this `toggle`.
        reportFact(ctx, flags, intent, event, true);
      }
    }
    return intent;
  };

  // A fact whose element remounted before its `toggle` (#159), in a timer task: the work that
  // `toggle` would have done. The lost element is hidden; its shown mirror and `whileShown` listeners went at detach.
  const replayLostHide = (element: HTMLElement, told: boolean): void => {
    flags.endClose();
    // Echo `false`: only facts are replayed. `lostInterest` `false`: the new element's `interest.attach()`
    // dropped the mark, as `takeLostInterest()` would read now; a lost-interest hide never has
    // focus inside (interest is lost once focus left), so no focus return follows from it.
    handleHidden(element, undefined, false, false, told);
  };

  // A hide that got no `toggle`, or one that reached nobody (conventions 3.9.2.1: a dialog shown
  // or a popover around it hidden inside the closing `beforetoggle`; an `<Activity>` that hid the
  // Popup before the `toggle`): the work of that `toggle`, two timer tasks after the
  // `beforetoggle` (`flags.watchClose`). `flags` already ended the wait and consumed the record
  // of the `beforetoggle` (`told`, `echo`).
  const endLostHide = (element: HTMLElement, told: boolean, echo: boolean): void => {
    if (isLibrary) setShown(false);
    else syncOpen(element);
    stopListeningWhileShown();
    const intent = handleHidden(element, undefined, echo, interest.takeLostInterest(), told);
    if (!isLibrary && !echo) {
      logShownIfChanged(ctx.logShown, element, false, intent?.reason ?? "dismiss");
    }
  };

  const onToggle = (event: Event): void => {
    const element = popupRef.current;
    if (element === null || event.target !== element) return;
    flags.endClose();
    // The record of this hide's `beforetoggle`, else (not heard: the fallback) the echo marker.
    // Consumed by every `toggle`, whatever it reports: a hide the engine coalesced with a show
    // must not mark a later dismissal as the library's.
    const before = flags.takeBefore();
    // A hide the end-of-hide check already ended (`watchClose`, `endLostHide`): its late `toggle`
    // only mirrors.
    const replayed = flags.takeReplayed() && before === undefined;
    const echo = before !== undefined ? before.echo : flags.takeLibraryClose();
    const lostInterest = interest.takeLostInterest();
    // JS-free mode writes the Trigger's `data-open`; library mode mirrors into the Root, which
    // non-button Triggers and the Combobox Input render as `aria-expanded`.
    if (isLibrary) setShown(isPopoverOpen(element));
    else syncOpen(element);

    if (replayed && !isPopoverOpen(element)) {
      // Nothing left to end or tell.
    } else if (!isPopoverOpen(element)) {
      const intent = handleHidden(element, event, echo, lostInterest, before !== undefined);
      // JS-free mode: the event log's close (conventions 16.6), an invoker's or a dismissal.
      if (!isLibrary) logShownIfChanged(ctx.logShown, element, false, intent?.reason ?? "dismiss");
    } else if (!isLibrary) {
      logShownIfChanged(ctx.logShown, element, true, openedBy.current);
    }
    const { newState } = event as ToggleEvent;
    if (newState === "open" && isPopoverOpen(element)) {
      stopWhileShown.current ??= options.whileShown?.(element, shown) ?? null;
    } else if (newState === "closed") {
      stopListeningWhileShown();
    }
  };

  const onCommand = (event: Event): void => {
    const element = popupRef.current;
    if (element === null || event.target !== element || event.defaultPrevented) return;
    const command = commandOf(event);
    // The `command` event fires whatever the popover's state (HTML): a `hide-popover` at a
    // hidden popup closes nothing and must leave no intent for a later close, and a
    // `show-popover` at a shown one opens nothing.
    if (isPopoverOpen(element)) {
      // A foreign `commandfor` invoker closing the popup (design 2.3).
      if (command === "hide-popover" || command === "toggle-popover") {
        ctx.recordCloseIntent({ reason: "activate", event });
      }
    } else if (command === "show-popover" || command === "toggle-popover") {
      // One opening it: caught at the `beforetoggle` that follows, whose `source` does not name
      // the popup when the button is in a shadow tree (conventions 3.9.18 item 4).
      markInvokerOpen(element);
    }
  };

  // The listeners the callback ref attaches call the latest render's handlers. An insertion
  // effect publishes them before refs attach and before any layout effect (whose
  // `hidePopover()` dispatches `beforetoggle` synchronously).
  // JS-free mode: a popup open when its element attaches was opened before hydration (16.6
  // item 5). In the ref, not an effect: its queued `toggle` must find it logged.
  const logAtAttach = (element: HTMLElement): void => {
    if (!isLibrary && isPopoverOpen(element)) {
      logShownIfChanged(ctx.logShown, element, true, "platform");
    }
  };

  const handlers = useLatest({
    onBeforeToggle,
    onToggle,
    onCommand,
    logAtAttach,
    replayLostHide,
    endLostHide,
    onInterest: interest.onInterest,
    onLoseInterest: interest.onLoseInterest,
  });
  const latestWhileShown = useLatest(options.whileShown);

  // --- Element ------------------------------------------------------------------------------

  // The listeners attach in the callback ref, so they are in place from the commit that mounts
  // the element (no passive-effect window, no extra render). JS-free mode: there is no "right
  // before showPopover()" (the browser runs the command), so the `autofocus` attribute stays on
  // the `initialFocus` target while it is mounted (as Dialog).
  const elements = options.elements ?? DEFAULT_ELEMENTS;
  const checkElement = useElementCheck(
    isDev &&
      ((element) =>
        !elements.includes(element.tagName)
          ? `${part}: expected to render ${describeElements(elements)} but got ` +
            `<${element.tagName.toLowerCase()}>.`
          : // A <div> or <dialog> inside a <p> breaks the server HTML (conventions 9.5).
            paragraphBreakMessage(part, element, elements.includes("SPAN"))),
  );
  // A closed popup shown by an author `display` (conventions 9.5, #284).
  const checkDisplay = useClosedDisplayCheck(part);
  const attachInterest = interest.attach;
  const setElement = useCallback(
    (element: HTMLElement) => {
      checkElement?.(element);
      const stopDisplayCheck = checkDisplay?.(element);
      popupRef.current = element;
      // Interest state is forgotten only for a different element, not at every detach (#271).
      attachInterest(element);
      // A new element (a remount mid-hide): the old one's `toggle` never comes (#159). A lost
      // fact is replayed a timer task later, unless the Popup unmounted meanwhile; also while a
      // Suspense boundary hides it (the fact happened before the hide).
      flags.attach(element, (lost, told) => {
        if (mounted.current) handlers.current.replayLostHide(lost as HTMLElement, told);
      });
      const listeners: [string, EventListener][] = [
        ["beforetoggle", (event) => handlers.current.onBeforeToggle(event)],
        ["toggle", (event) => handlers.current.onToggle(event)],
        ["command", (event) => handlers.current.onCommand(event)],
        // Fired only where `interestfor` exists (Chromium).
        ["interest", (event) => handlers.current.onInterest(event)],
        ["loseinterest", (event) => handlers.current.onLoseInterest(event)],
      ];
      for (const [type, listener] of listeners) element.addEventListener(type, listener);
      handlers.current.logAtAttach(element);
      // A library dialog's show hides it first, with events (conventions 3.9.2.4).
      const unregister = registerPopoverPart(element, shown.source);
      const unlistenPress = endTransitionOnPress(element);
      const unlistenHeldKey = cancelRepeatsAcross(element);
      const unlistenLabel = stopLabelClicks(element, triggerRef);
      const unlistenClicks = rememberClicks(element);
      // A pre-hydration open is shown from the first commit; a popup removed while open fires no
      // `toggle`, so the detach clears the mirror.
      if (isLibrary) setShown(isPopoverOpen(element));
      // The ref re-runs whenever the merged ref changes (an inline consumer `ref`), and its detach
      // stopped the listeners: a popup that is still shown gets them back, as no `toggle` comes.
      if (isPopoverOpen(element)) {
        // Found shown with no show of ours: opened before hydration, by its Trigger.
        if (shownSource.current === null) shownSource.current = triggerRef.current;
        stopWhileShown.current ??= latestWhileShown.current?.(element, shown) ?? null;
      }

      let autofocused: HTMLElement | null = null;
      if (!isLibrary && staticFocus !== undefined) {
        const target = resolveInitialFocus(element, staticFocus);
        if (target !== null && element.contains(target) && !target.hasAttribute("autofocus")) {
          target.setAttribute("autofocus", "");
          autofocused = target;
        }
      }

      return () => {
        for (const [type, listener] of listeners) element.removeEventListener(type, listener);
        unregister();
        unlistenPress();
        unlistenHeldKey();
        unlistenLabel();
        unlistenClicks();
        stopDisplayCheck?.();
        stopListeningWhileShown();
        if (isLibrary) setShown(false);
        autofocused?.removeAttribute("autofocus");
        if (popupRef.current === element) popupRef.current = null;
      };
    },
    [
      checkElement,
      checkDisplay,
      popupRef,
      flags,
      setShown,
      handlers,
      latestWhileShown,
      shown,
      triggerRef,
      isLibrary,
      staticFocus,
      attachInterest,
      mounted,
    ],
  );

  // Development check (design 9): a `dialog`, `alertdialog` or `menu` role needs a name once the
  // popup is (or can be) shown.
  useShownNameWarning(
    popupRef,
    !isLibrary || ctx.deferred,
    isDev &&
      `${part}: the popup has no accessible name. Render a Title, or give the Popup an ` +
        "`aria-label`.",
    needsName,
  );

  const visible = ctx.deferred || exit.held;
  const renderContent = (children: () => ReactNode): ReactNode =>
    renderOverlayContent(
      {
        isLibrary,
        keepMounted: options.keepMounted,
        visible: visible || options.keepContent === true,
        wrapContent,
        holdRef: ctx.holdKept,
        layer,
      },
      children,
    );
  return { setElement, visible, renderContent, reshow };
}
