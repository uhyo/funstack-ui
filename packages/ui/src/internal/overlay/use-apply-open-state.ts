"use client";
// The apply effect (design/components/popover.md 2.5, dialog.md 2.5) that usePopoverPopup
// (Popover, Menu, Combobox) and Dialog.Popup share: the same algorithm over a three-member
// platform driver (`isShown`, `show`, `hide`). The platform listeners and mount reconciliation
// stay in each Popup; they differ in order and content.
import { use, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ContentFocusProbeHook } from "./content-focus-probe.js";
import { useLatest } from "../use-latest.js";
import { createLayerGate, LayerGateContext } from "./layer-gate.js";
import type { NestedLayer, OwnLayerGate } from "./layer-gate.js";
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
  /**
   * The popup closes, as a fact, instead of stepping out. `hide` is the library's hide with the
   * echo marked; `report` tells the Root the fact (`onOpenChange(false, { reason: "dismiss" })`,
   * no event). Without it, the popup steps out like any nested popup.
   *
   * - `partOfLayer`: it closes with its layer (a submenu, popover.md 2.5 "Closes with its layer",
   *   #259): when the library hides the enclosing layer as a close, this popup is closed too.
   *   Shown with its listeners attached, the enclosing layer's own `hidePopover()` hides it and
   *   its `toggle` reports it; otherwise the library hides it and reports here.
   * - `whenHidden()`: whether it never steps out now (conventions 3.9.16, "Which popups come
   *   back": focus or interest holds it open; #263), read when a step out is asked: every step
   *   out asked of it closes it instead, when it is shown, with the echo marked and the fact
   *   reported here, its listeners attached or not (a panel, a boundary or a dialog container
   *   hides nothing inside). Unless it is `partOfLayer`, the closing walk of its layer does the
   *   same. False: it steps out like any nested popup.
   *
   * Either way, one unmounted by the close of the layer around it is reported by its own
   * unmount check.
   */
  readonly closes?:
    | {
        readonly hide: (element: Popup) => void;
        readonly report: () => void;
        readonly partOfLayer: boolean;
        readonly whenHidden: () => boolean;
      }
    | undefined;
  /**
   * JS-free mode (#259, popover.md 2.5 "A Popup in JS-free mode"): the hide that closes the
   * popup when what is around it hides, as a script's would (`hidePopover()`, `close()`). The
   * DOM is its state: the Trigger's `data-open` follows it, and nothing shows it again.
   */
  readonly jsFreeHide: (element: Popup) => void;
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
    closes,
    jsFreeHide,
  }: ApplyOpenStateOptions<Popup>,
): OwnLayerGate | null {
  const outer = use(LayerGateContext);
  const { popupRef } = ctx;
  // What the effects below share across commits: whether they are connected (`connected`, set by
  // the apply effect, cleared by its cleanup), the committed `open` of its last run (`open`;
  // cleared when a closing walk reported this popup closed), and whether it was stepped out while
  // open and not shown since (`returning`, #259: unless it comes back with its container's show,
  // its next show moves no focus).
  const link = useRef({ connected: false, open: false, returning: false });
  // "Closes with its layer" (#259): a closing walk of the enclosing layer closes a popup that is
  // part of it as a fact. Shown with its listeners attached, it is left to the enclosing layer's
  // `hidePopover()`, which hides it with its own `toggle` (the fact, with that event); otherwise
  // (an `<Activity>` detached them: the close commit hid the content first) the library hides it
  // with the echo marked and reports it here, once, unless a close of its own is on its way.
  // A direct close (#263: a step out turned into a close, a popup that is not part of its layer,
  // or a part of a layer that closed directly): only while shown, hidden and reported here.
  // Hidden, it is closed already or open only because a controlled parent refused that close (its
  // next show is the parent's decision), and nothing is reported twice.
  const closeWithLayer =
    closes === undefined
      ? undefined
      : (element: Popup, shown: boolean, direct: boolean): void => {
          if (!direct) {
            if (shown && popupRef.current === element) return;
          } else if (!shown) {
            return;
          }
          if (shown) closes.hide(element);
          if (link.current.open && !flags.awaitingClose()) {
            link.current.open = false;
            closes.report();
          }
        };
  // The gate outlives renders: it reads the latest committed driver, not the first render's.
  const driver = useLatest({
    isShown,
    stepOut: (element: Popup) => {
      stepOut(element);
      if (link.current.open) link.current.returning = true;
    },
    hiddenByLayerShow,
    closeWithLayer,
    partOfLayer: closes?.partOfLayer === true,
    closesWhenHidden: closes?.whenHidden,
  });
  const [gate] = useState(() => createLayerGate(popupRef, driver));
  // A Popup in JS-free mode (#259): no gate for its content (the browser shows it, nothing waits
  // for it), but a walk of the enclosing layer closes it, and so does a boundary that hides it.
  // Registered on the enclosing gate for those walks only: no `rejoin`, nothing queued.
  const jsFreeElement = useRef<Popup | null>(null);
  const latestJsFreeHide = useLatest({ isShown, jsFreeHide, hiddenByLayerShow });
  const closeJsFree = (popoversOnly: boolean): void => {
    const element = jsFreeElement.current;
    const latest = latestJsFreeHide.current;
    if (element === null || !element.isConnected || !latest.isShown(element)) return;
    if (popoversOnly && !latest.hiddenByLayerShow) return;
    latest.jsFreeHide(element);
  };
  const [jsFreeLayer] = useState<NestedLayer>(() => ({
    connected: () => jsFreeElement.current?.isConnected ?? false,
    stepOut: closeJsFree,
    rejoin: () => {},
  }));
  // The library's show: the popover parts still shown inside step out first (the show would hide
  // them, a dismissal), then whatever nested Popup waited for it, then every nested popup still
  // open comes back, also one that did not re-render in this commit (#258). `quiet`: the popup
  // comes back with no container being shown (after a boundary, or a panel that opens, #259,
  // conventions 3.9.16 "Coming back"): the refused re-open's show (no initial focus, `inert`
  // for the call; a modal dialog still takes focus), and the popups it brings back come back
  // the same way.
  const showNow = (element: Popup, quiet: boolean): void => {
    gate.stepOutNested(true);
    if (quiet) flags.markFact();
    link.current.returning = false;
    show(element);
    gate.shown();
    gate.quietly(quiet, () => {
      gate.flush();
      gate.rejoinNested();
    });
  };
  // The check the apply effect's cleanup schedules: its effects stayed disconnected through the
  // commit.
  const afterDisconnect = (): void => {
    if (link.current.connected) return;
    if (ctx.mode !== "library") {
      // A boundary hid a JS-free popup (or it unmounted): hidden with it, which closes it.
      closeJsFree(false);
      return;
    }
    if (gate.connected()) {
      // A boundary hid the Popup's effects with its element still in the document (an
      // `<Activity>` that hides, a Suspense fallback shown again; popover.md 2.5, "A boundary
      // that hides"): the platform leaves the popup in the top layer under `display: none`.
      // Step out (the popups inside first); its listeners are already detached, the echo rules
      // of the step out cover that. Committed open, it comes back when the effects reconnect,
      // without moving focus.
      gate.stepOut(false);
      if (link.current.open) link.current.returning = true;
      return;
    }
    // Unmounted. A popup that closes with its layer or when hidden (#263: a menu inside a
    // container without `keepMounted`), still open in state, unmounted by the close
    // of that layer (its content unmounts in the close commit when the layer has `transition`),
    // or removed with the layers around it up to one that closed (a second-level submenu): the
    // platform hid it silently with the element, so the close is reported here (#259). Not when
    // the whole tree left the page, nor when the layer around it only stepped out (a removal).
    if (
      closes !== undefined &&
      (closes.partOfLayer || closes.whenHidden()) &&
      link.current.open &&
      outer !== null &&
      outer.closedOrRemoved() &&
      !flags.awaitingClose()
    ) {
      link.current.open = false;
      closes.report();
    }
  };
  useLayoutEffect(() => {
    const element = ctx.popupRef.current;
    if (element === null || !element.isConnected) return;
    if (ctx.mode !== "library") {
      const shared = link.current;
      shared.connected = true;
      jsFreeElement.current = element;
      outer?.adopt(jsFreeLayer);
      return () => {
        shared.connected = false;
        queueMicrotask(afterDisconnect);
      };
    }
    // One object for the Popup's life (the ref is never reassigned).
    const shared = link.current;
    shared.connected = true;
    shared.open = ctx.deferred;
    gate.see(element);
    outer?.adopt(gate);
    gate.setOuter(outer);
    gate.setOpen(ctx.deferred);
    let cancel: (() => void) | undefined;
    // The fact was adopted (or anything else closed the popup in state): a later show is a new
    // open, with initial focus.
    if (!ctx.deferred) {
      flags.factAdopted();
      // Closed in state while it was out: nothing returns, and it is no longer stepped out (an
      // open asked for later is pending, not a return: review of #259, S1).
      shared.returning = false;
      gate.shown();
    }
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
      // A popup that closes when hidden was closed by that step out, not stepped out (#263,
      // review N1): reported, `open` cleared; the commit of that report decides again (a
      // controlled parent that refuses it re-runs this with the popup hidden). Neither shown
      // nor queued here, so the container's show cannot bring it back with initial focus first.
      const closedByStepOut = ctx.deferred && !shown && !shared.open;
      if (ctx.deferred && !shown && !closedByStepOut) {
        // Hidden, but its `toggle` / `close` event has not arrived yet: wait for it.
        if (!flags.awaitingClose()) {
          if (outer === null || outer.isShown()) {
            // Shown with no container being shown: a return (after a boundary or a panel that
            // hid it) moves no focus (conventions 3.9.16); otherwise an open, with initial focus.
            showNow(element, shared.returning);
          } else {
            // Inside a layer that is not shown yet (it opens in this commit, its layout effect
            // runs after this one): show right after it, or its show would hide this popup.
            // Cancelled by the next run of this effect, which decides again.
            cancel = outer.afterShow(() => {
              if (element.isConnected && !isShown(element) && !flags.awaitingClose()) {
                // Shown with its container: as the container is shown; a panel that opens brings
                // back what returns quietly (#259).
                showNow(
                  element,
                  outer.showingQuietly() || (outer.returnsQuietly() && shared.returning),
                );
              }
            });
          }
        }
      } else if (!ctx.deferred && shown) {
        // The library's own hide: the `toggle` / `close` listener recognises it by the echo
        // marker and reports nothing.
        ctx.recordCloseIntent(undefined);
        // What is shown inside steps out before the layer's own hide (#258, #259; conventions
        // 3.9.16): a popover's `hidePopover()` would hide the `auto` popovers inside it as
        // dismissals ("hide all popovers until"), and a nested modal dialog closed after a dialog
        // container would restore focus to an element inside the closed container (focus on
        // `<body>`); closed first, focus goes back into the container, and the container's own
        // hide returns it to the container's opener. A submenu is closed instead.
        gate.closeNested();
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
    // hides the content has already disconnected their effects. Committed closed (a fact closed
    // it, or it closed while stepped out), the walk is a closing one: a submenu still open in
    // state closes with it (#259).
    if (!isShown(element)) {
      if (ctx.deferred) gate.stepOutNested(false);
      else gate.closeNested();
    }
    // For the enclosing layer's next show (its `rejoinNested`): this popup may not re-render in
    // that commit (content held for an exit animation, or memoised), so its apply effect would not
    // run and decide again. Cleared with this run: a disconnected effect leaves it to the next run.
    // What it reads: `ctx.deferred` and `ctx.pending` are this run's (committed) values, which
    // stay current because any change of them re-renders the Popup and replaces the closure;
    // `latestInFlight()`, `latestIntent()`, `awaitingClose()` and the element's shown state are
    // read live at the call.
    gate.setRejoin(() => {
      if (!element.isConnected) return;
      // Asked by the enclosing layer's show, or by a panel that opens: as that layer shows.
      const quiet =
        outer !== null && (outer.showingQuietly() || (outer.returnsQuietly() && shared.returning));
      // `shared.open`, not only this run's committed `open`: a step out or a closing walk since
      // this run may have closed the popup and reported it (closes when hidden, #263). Until the
      // report's commit decides, it is not shown again (#277; `closedByStepOut` above).
      if (ctx.deferred && shared.open && settled() && !isShown(element) && !flags.awaitingClose()) {
        showNow(element, quiet);
      } else if (isShown(element)) {
        gate.quietly(quiet, () => gate.rejoinNested());
      }
    });
    return () => {
      cancel?.();
      gate.setRejoin(null);
      shared.connected = false;
      // The cleanup runs for an ordinary re-run, StrictMode's simulated unmount, an unmount and
      // a boundary that hides the Popup's effects; it cannot tell them apart. So it only
      // schedules a check for the end of the commit (a microtask: before the browser paints or
      // handles input), when the effects have either run again or not.
      queueMicrotask(afterDisconnect);
    };
  });
  return ctx.mode === "library" ? gate : null;
}
