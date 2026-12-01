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
   * Steps a popup out of the top layer for its container's show: a popup still shown inside an
   * enclosing layer that is hidden (a `keepMounted` container that closed and opens again) would
   * be hidden by that show, a dismissal. The library's own hide with the echo marked and no close
   * to wait for, so the show queued right after it runs (#247, design 2.5). Popover parts only:
   * no container's show hides a dialog.
   */
  readonly stepOut?: (element: Popup) => void;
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
 * A layout effect without deps runs in call order among the component's layout effects: call it
 * right after the Popup's mount reconciliation, whose dispatch makes this wait for it.
 */
export function useApplyOpenState<Popup extends HTMLElement>(
  ctx: ApplyOpenStateContext<Popup>,
  { flags, exit, probe, isShown, show, hide, stepOut }: ApplyOpenStateOptions<Popup>,
): LayerGate | null {
  const outer = use(LayerGateContext);
  const { popupRef } = ctx;
  // The gate outlives renders: it reads the latest committed driver, not the first render's.
  const isShownRef = useLatest(isShown);
  const [gate] = useState(() => createLayerGate(popupRef, isShownRef));
  // The library's show, then whatever nested Popup waited for it.
  const showNow = (element: Popup): void => {
    show(element);
    gate.flush();
  };
  useLayoutEffect(() => {
    if (ctx.mode !== "library") return;
    const element = ctx.popupRef.current;
    if (element === null || !element.isConnected) return;
    gate.see(element);
    let cancel: (() => void) | undefined;
    // The fact was adopted (or anything else closed the popup in state): a later show is a new
    // open, with initial focus.
    if (!ctx.deferred) flags.factAdopted();
    // Conventions 3.9.15: when nothing is in flight, or when the value rendered is what the
    // latest request or fact asked for, even while that request is still held (an urgent
    // controlled value wins over a held request). Not keyed on `latestInFlight()`: a synchronous
    // `openChangeAction` has settled while React still holds its transition.
    if ((!ctx.pending && ctx.latestInFlight() === null) || ctx.latestIntent() === ctx.deferred) {
      let shown = isShown(element);
      if (
        ctx.deferred &&
        shown &&
        stepOut !== undefined &&
        outer !== null &&
        !outer.isShown() &&
        !flags.awaitingClose()
      ) {
        // Still shown from before inside a layer that is hidden (a `keepMounted` container that
        // closed and is opening again): its show would hide this popup and the `toggle` would be
        // a dismissal. Step out (the library's hide) and come back right after it, as below.
        stepOut(element);
        shown = false;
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
    return cancel;
  });
  return ctx.mode === "library" ? gate : null;
}
