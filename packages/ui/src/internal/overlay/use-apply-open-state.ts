"use client";
// The apply effect (design/components/popover.md 2.5, dialog.md 2.5) that usePopoverPopup
// (Popover, Menu, Combobox) and Dialog.Popup share: the same algorithm over a three-member
// platform driver (`isShown`, `show`, `hide`). The platform listeners and mount reconciliation
// stay in each Popup; they differ in order and content.
import { use, useLayoutEffect, useState } from "react";
import type { RefObject } from "react";
import type { ContentFocusProbeHook } from "./content-focus-probe.js";
import { useLatest } from "../use-latest.js";
import { createLayerGate, LayerGateContext } from "./layer-gate.js";
import type { LayerGate } from "./layer-gate.js";
import type { CloseHold } from "./overlay-popup.js";
import type { PopupFlags } from "./overlay-show.js";
import type { OverlayRootValue } from "./use-overlay-root.js";

/** What the apply effect reads from the Root (both Popups' contexts have it). */
export type ApplyOpenStateContext<Popup extends HTMLElement> = Pick<
  OverlayRootValue<Popup, never[]>,
  "mode" | "deferred" | "pending" | "latestInFlight" | "latestIntent" | "recordCloseIntent"
> & { readonly popupRef: RefObject<Popup | null> };

export interface ApplyOpenStateOptions<Popup extends HTMLElement> {
  readonly flags: PopupFlags;
  readonly exit: Pick<CloseHold, "releaseIfIdle">;
  readonly probe: Pick<ContentFocusProbeHook, "forget">;
  /**
   * Whether the popup is in the top layer (`:popover-open`, or the dialog's `open`). The Popup's
   * layer gate reads the latest committed one.
   */
  readonly isShown: (element: Popup) => boolean;
  /**
   * Steps the popup out of the top layer: the library's own hide, reported to nobody (the echo
   * marked where a listener will hear it), with no close to wait for, so a show right after it
   * runs. For a popup still shown inside an enclosing layer that is hidden: the layer hides it
   * when it hides (a `keepMounted` container that closed keeps nothing shown in its hidden
   * content, #258), and a popover part steps out before the layer's show, which would hide it as
   * a dismissal (#247, design 2.5).
   */
  readonly stepOut: (element: Popup) => void;
  /**
   * Whether an enclosing layer's show hides this popup (HTML "hide all popovers until"): `true`
   * for the popover parts, `false` for a dialog.
   */
  readonly hiddenByLayerShow: boolean;
  /** The library's own show: initial focus, the refused re-open, the platform call. */
  readonly show: (element: Popup) => void;
  /**
   * The library's own hide, after the echo was marked: the platform call (with its CSS
   * transition cut), then the focus-return fallback for a close commit that unmounted the
   * focused content (design 6.2 rule 2).
   */
  readonly hide: (element: Popup) => void;
}

/**
 * The apply effect (design 2.5): a dependency-free layout effect that, after every commit that
 * re-renders the Popup, once nothing is in flight or when the rendered value is the latest
 * intent (conventions 3.9.15), makes the DOM follow the deferred committed state (conventions
 * 3.2). One effect covers the normal open, `defaultOpen`, a controlled open or
 * close, a library-driven close after `openChangeAction(false)` settled, the re-open of a dismissal a controlled parent refused
 * (in the fact's own commit, or once the requests it superseded settled: conventions 3.9.4), and
 * the close after a refused or failed pre-hydration open. The Root's value is memoised, so an
 * unrelated Root render does not re-render the Popup and does not run this; every path that makes
 * the DOM diverge from state goes through a dispatch, whose `pending` flips do, or a fact, whose
 * `epoch` does. Do not rely on an unrelated render to re-apply state.
 *
 * Also forgets content that unmounted while the popup stays open, and releases a `held` no exit
 * animation is going to release (4.4).
 *
 * A show waits for the enclosing library Popup's layer (#247, design 2.5): inside a layer that is
 * not shown yet it is queued on that layer's gate and runs right after the layer's own show, so
 * the container's `showModal()` / `show()` / `showPopover()` cannot hide it ("hide all popovers
 * until"). A popup still shown inside a hidden layer steps out first (`stepOut`). Every run
 * ends by flushing this Popup's own gate. Returns that gate, for its content (`null` in JS-free
 * mode).
 *
 * The layer keeps its nested popups in step with it (#258, design 2.5): every run registers this
 * Popup's gate on the enclosing one and leaves it a `rejoin` (this run's show decision, for the
 * enclosing layer's next show: the popup may not re-render in that commit). A run that finds this
 * popup hidden steps the popups inside it out of the top layer, their open state unchanged; this
 * popup's own show steps out the popover parts still shown inside it, then runs its queue, then
 * the `rejoin` of every popup inside it.
 *
 * A layout effect without deps runs in call order among the component's layout effects: call it
 * right after the Popup's mount reconciliation, whose dispatch makes this wait for it.
 */
export function useApplyOpenState<Popup extends HTMLElement>(
  ctx: ApplyOpenStateContext<Popup>,
  {
    flags,
    exit,
    probe,
    isShown,
    show,
    hide,
    stepOut,
    hiddenByLayerShow,
  }: ApplyOpenStateOptions<Popup>,
): LayerGate | null {
  const outer = use(LayerGateContext);
  const { popupRef } = ctx;
  // The gate outlives renders: it reads the latest committed driver, not the first render's.
  const driver = useLatest({ isShown, stepOut, hiddenByLayerShow });
  const [gate] = useState(() => createLayerGate(popupRef, driver));
  // The library's show: the popover parts still shown inside step out first (the show would hide
  // them, a dismissal), then whatever nested Popup waited for it, then every nested popup still
  // open comes back, also one that did not re-render in this commit (#258).
  const showNow = (element: Popup): void => {
    gate.stepOutNested(true);
    show(element);
    gate.flush();
    gate.rejoinNested();
  };
  useLayoutEffect(() => {
    if (ctx.mode !== "library") return;
    const element = ctx.popupRef.current;
    if (element === null || !element.isConnected) return;
    gate.see(element);
    outer?.adopt(gate);
    let cancel: (() => void) | undefined;
    // The fact was adopted (or anything else closed the popup in state): a later show is a new
    // open, with initial focus.
    if (!ctx.deferred) flags.factAdopted();
    // Conventions 3.9.15: when nothing is in flight, or when the value rendered is what the
    // latest request or fact asked for, even while that request is still held (an urgent
    // controlled value wins over a held request). Not keyed on `latestInFlight()`: a synchronous
    // `openChangeAction` has settled while React still holds its transition.
    const settled = (): boolean =>
      (!ctx.pending && ctx.latestInFlight() === null) || ctx.latestIntent() === ctx.deferred;
    if (settled()) {
      let shown = isShown(element);
      if (
        ctx.deferred &&
        shown &&
        hiddenByLayerShow &&
        outer !== null &&
        !outer.isShown() &&
        !flags.awaitingClose()
      ) {
        // Still shown from before inside a layer that is hidden (a `keepMounted` container that
        // closed and is opening again): its show would hide this popup and the `toggle` would be
        // a dismissal. Step out (the library's hide, the popups inside first) and come back right
        // after it, as below.
        gate.stepOut(true);
        shown = isShown(element);
      }
      if (ctx.deferred && !shown) {
        // Hidden, but its `toggle` / `close` event has not arrived yet: wait for it.
        if (!flags.awaitingClose()) {
          if (outer === null || outer.isShown()) {
            showNow(element);
          } else {
            // Inside a layer that is not shown yet (it opens in this commit, its layout effect
            // runs after this one): show right after it, or its show would hide this popup.
            // Cancelled by the next run of this effect, which decides again.
            cancel = outer.afterShow(() => {
              if (element.isConnected && !isShown(element) && !flags.awaitingClose()) {
                showNow(element);
              }
            });
          }
        }
      } else if (!ctx.deferred && shown) {
        // The library's own hide: the `toggle` / `close` listener recognises it by the echo
        // marker and reports nothing.
        ctx.recordCloseIntent(undefined);
        // A dialog steps what is shown inside it out before its own `close()` (#258): a nested
        // modal dialog closed after it would restore focus to an element inside the closed
        // container (focus on `<body>`); closed first, focus goes back into the container, and
        // the container's `close()` returns it to the container's opener. A popover keeps the
        // platform's order: its `hidePopover()` hides the popovers inside it (2.6).
        if (!hiddenByLayerShow) gate.stepOutNested(false);
        flags.markLibraryClose();
        hide(element);
      }
    }
    // Content that unmounted while the popup stays open (not a close): forget it.
    if (ctx.deferred && isShown(element)) probe.forget();
    // A hold the close commit set (or a fact's commit) that no exit animation is going to
    // release: the popup is hidden and its close event has been handled.
    exit.releaseIfIdle(ctx.deferred, flags.awaitingClose(), isShown(element));
    // Every run ends by running what waited for this layer, whether or not this run showed it
    // (a no-op while the layer is hidden): a nested Popup can queue while this layer is shown
    // but its ref is detached (a Suspense reveal re-attaches the ref after the children's layout
    // effects), and nothing else would run that show (review of #247, S1).
    gate.flush();
    // A hidden layer keeps nothing shown inside it (#258): `close()` hides no popover and no
    // dialog, a dialog's `hidePopover()` no `manual` one, and a `keepMounted` container's content
    // (a hidden `<Activity>` from this commit or a later one) would keep them in the top layer,
    // invisible, taking the next Escape or outside click. They step out, open in state; this
    // layer's next show brings them back. Here, not in the nested Popups: the `<Activity>` that
    // hides the content has already disconnected their effects.
    if (!isShown(element)) gate.stepOutNested(false);
    // For the enclosing layer's next show (its `rejoinNested`): this popup may not re-render in
    // that commit (content held for an exit animation, or memoised), so its apply effect would not
    // run and decide again. Cleared with this run: a disconnected effect leaves it to the next run.
    // What it reads: `ctx.deferred` and `ctx.pending` are this run's (committed) values, which
    // stay current because any change of them re-renders the Popup and replaces the closure;
    // `latestInFlight()`, `latestIntent()`, `awaitingClose()` and the element's shown state are
    // read live at the call.
    gate.setRejoin(() => {
      if (!element.isConnected) return;
      if (ctx.deferred && settled() && !isShown(element) && !flags.awaitingClose()) {
        showNow(element);
      } else if (isShown(element)) {
        gate.rejoinNested();
      }
    });
    return () => {
      cancel?.();
      gate.setRejoin(null);
    };
  });
  return ctx.mode === "library" ? gate : null;
}
