"use client";
// The apply effect (design/components/popover.md 2.5, dialog.md 2.5) that usePopoverPopup
// (Popover, Menu, Combobox) and Dialog.Popup share: the same algorithm over a three-member
// platform driver (`isShown`, `show`, `hide`). The platform listeners and mount reconciliation
// stay in each Popup; they differ in order and content.
import { use, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ContentFocusProbeHook } from "./content-focus-probe.js";
import { useLatest } from "../use-latest.js";
import { decideApply } from "./apply-decision.js";
import type { ApplyDecision, ApplyFacts } from "./apply-decision.js";
import { createLayerGate, LayerGateContext } from "./layer-gate.js";
import type { NestedLayer, OwnLayerGate, WhenHidden } from "./layer-gate.js";
import type { CloseHold } from "./overlay-popup.js";
import type { PopupFlags } from "./overlay-show.js";
import type { OverlayRootValue } from "./use-overlay-root.js";

/** The focused element, or `null` when nothing has focus (the platform then says `<body>`). */
function focusedElement(doc: Document): Element | null {
  const active = doc.activeElement;
  return active === doc.body ? null : active;
}

/** What the apply effect reads from the Root (both Popups' contexts have it). */
export type ApplyOpenStateContext<Popup extends HTMLElement> = Pick<
  OverlayRootValue<Popup, never[]>,
  | "mode"
  | "deferred"
  | "pending"
  | "factUnanswered"
  | "latestInFlight"
  | "latestIntent"
  | "recordCloseIntent"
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
   * a dismissal (#247, nested-popups.md 2, 7).
   */
  readonly stepOut: (element: Popup) => void;
  /**
   * Whether an enclosing layer's show hides this popup (HTML "hide all popovers until"): `true`
   * for the popover parts, `false` for a dialog.
   */
  readonly hiddenByLayerShow: boolean;
  /**
   * The library's own show: initial focus, the refused re-open, the platform call. `false`: the
   * platform blocked the show (conventions 3.9.2.3); the driver commits the Popup again a task
   * later, and nothing waiting for this show runs.
   */
  readonly show: (element: Popup) => boolean | void;
  /**
   * The library's own hide, after the echo was marked: the platform call (with its CSS
   * transition cut), then the focus-return fallback for a close commit that unmounted the
   * focused content (design 6.2 rule 2).
   */
  readonly hide: (element: Popup) => void;
  /**
   * What the popup does when what is around it hides (`WhenHidden`, read when the hide is
   * asked), and how it closes when it closes: `hide` is the library's hide with the echo marked;
   * `report` tells the Root the fact (`onOpenChange(false, { reason: "dismiss" })`, no event).
   * Without it, the popup returns, like any nested popup.
   *
   * - `"closes"`: every step out asked of it closes it instead, when it is shown, with the echo
   *   marked and the fact reported here, its listeners attached or not (a panel, a boundary or a
   *   dialog container hides nothing inside); the closing walk of its layer does the same
   *   (nested-popups.md 6).
   * - `"closes-with-layer"`: as `"closes"`, except that a closing walk of a layer that is not
   *   closing directly leaves it, shown with its listeners attached, to the layer's own
   *   `hidePopover()`, whose closing `beforetoggle` reports it (nested-popups.md 5).
   *
   * Either way, one unmounted by the close of the layer around it is reported by its own
   * unmount check.
   */
  readonly closes?:
    | {
        readonly hide: (element: Popup) => void;
        readonly report: () => void;
        readonly whenHidden: () => WhenHidden;
      }
    | undefined;
  /**
   * JS-free mode (#259, nested-popups.md 9.1): the hide that closes the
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
 * (once the fact counts as answered and the requests it superseded settled: conventions 3.9.4), and
 * the close after a refused or failed pre-hydration open. The Root's value is memoised, so an
 * unrelated Root render does not re-render the Popup and does not run this; every path that makes
 * the DOM diverge from state goes through a dispatch, whose `pending` flips do, or a fact, whose
 * `epoch` does. Do not rely on an unrelated render to re-apply state.
 *
 * Also forgets content that unmounted while the popup stays open, and releases a `held` no exit
 * animation is going to release (4.4).
 *
 * A show waits for the enclosing library Popup's layer (#247, nested-popups.md 1): inside a layer
 * that is
 * not shown yet it is queued on that layer's gate and runs right after the layer's own show, so
 * the container's `showModal()` / `show()` / `showPopover()` cannot hide it ("hide all popovers
 * until"). A popup still shown inside a hidden layer steps out first (`stepOut`). Every run
 * ends by flushing this Popup's own gate. Returns that gate, for its content (`null` in JS-free
 * mode).
 *
 * The layer keeps its nested popups in step with it (#258, nested-popups.md 2, 7): every run
 * registers this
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
  // "Closes with its layer" (#259): a closing walk of the enclosing layer closes a popup that is
  // part of it as a fact. Shown with its listeners attached, it is left to the enclosing layer's
  // `hidePopover()`, which hides it with its own `beforetoggle` (the fact, with that event); otherwise
  // (an `<Activity>` detached them: the close commit hid the content first) the library hides it
  // with the echo marked and reports it here, once, unless a close of its own is on its way.
  // A direct close (#263: a step out turned into a close, a popup that is not part of its layer,
  // or a part of a layer that closed directly): only while shown, hidden and reported here.
  // Hidden, it is closed already or open only because a controlled parent refused that close (its
  // next show is the parent's decision), and nothing is reported twice.
  const close =
    closes === undefined
      ? undefined
      : (element: Popup, shown: boolean, direct: boolean): void => {
          if (!direct) {
            if (shown && popupRef.current === element) return;
          } else if (!shown) {
            return;
          }
          if (shown) closes.hide(element);
          if (gate.stillOpen() && !flags.awaitingClose()) {
            gate.reportClosed();
            closes.report();
          }
        };
  // The gate outlives renders: it reads the latest committed driver, not the first render's.
  const driver = useLatest({
    isShown,
    stepOut,
    hiddenByLayerShow,
    close,
    whenHidden: closes?.whenHidden,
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
  // The last element that took focus anywhere in the document while the popup is open in state.
  const lastFocused = useRef<Element | null>(null);
  const tracksFocus = ctx.mode === "library" && ctx.deferred;
  // Before the apply effect below, whose show may move focus.
  useLayoutEffect(() => {
    const doc = popupRef.current?.ownerDocument;
    if (!tracksFocus || doc === undefined) return;
    lastFocused.current = focusedElement(doc);
    const record = (event: FocusEvent): void => {
      lastFocused.current = event.target as Element;
    };
    doc.addEventListener("focusin", record, true);
    return () => {
      doc.removeEventListener("focusin", record, true);
      lastFocused.current = null;
    };
  }, [tracksFocus, popupRef]);
  // After the re-open of a refused fact: focus goes back into the popup if it was in there and has
  // gone nowhere since (a press on the empty page, conventions 3.9.4). An element inside a nested
  // popup that is still hidden cannot take it; that popup's own return tries again.
  // `activeElement` is read as well: in a window without focus it moves with no `focusin`.
  const refocus = (element: Popup): void => {
    const last = lastFocused.current;
    if (last === null || !element.contains(last) || focusedElement(element.ownerDocument) !== null)
      return;
    (last as HTMLElement).focus({ preventScroll: true });
  };
  // The library's show: the popover parts still shown inside step out first (the show would hide
  // them, a dismissal), then whatever nested Popup waited for it, then every nested popup still
  // open comes back, also one that did not re-render in this commit (#258). `quiet`: the popup
  // comes back with no container being shown (after a boundary, or a panel that opens, #259,
  // conventions 3.9.16.3): a quiet show (`quietNextShow`: no initial focus, `inert` for the
  // call; a modal dialog still takes focus), and the popups it brings back come back the same
  // way. So does the re-open of a refused fact, whose flag is set already (3.9.4).
  const showNow = (element: Popup, returns: boolean): void => {
    const refused = flags.nextShowIsQuiet();
    const quiet = returns || refused;
    gate.stepOutNested(true);
    if (quiet) flags.markQuiet();
    // A blocked show (3.9.2.3) did not happen for the layer gate either: nothing queued on the
    // popup runs and nothing inside re-joins before the show that succeeds. The popups stepped
    // out above are returning, and come back with that show.
    if (show(element) === false) return;
    gate.shown();
    gate.quietly(quiet, () => {
      gate.flush();
      gate.rejoinNested();
    });
    if (refused) refocus(element);
  };
  // The check the apply effect's cleanup schedules: its effects stayed disconnected through the
  // commit.
  const afterDisconnect = (): void => {
    if (gate.effectsConnected()) return;
    if (ctx.mode !== "library") {
      // A boundary hid a JS-free popup (or it unmounted): hidden with it, which closes it.
      closeJsFree(false);
      return;
    }
    if (gate.connected()) {
      // A boundary hid the Popup's effects with its element still in the document (an
      // `<Activity>` that hides, a Suspense fallback shown again; nested-popups.md 3): the platform
      // leaves the popup in the top layer under `display: none`.
      // Step out (the popups inside first); its listeners are already detached, the echo rules
      // of the step out cover that. Committed open, it comes back when the effects reconnect,
      // without moving focus, unless it was never shown (`markReturning`).
      gate.stepOut(false);
      gate.markReturning();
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
      closes.whenHidden() !== "returns" &&
      gate.stillOpen() &&
      outer !== null &&
      outer.closedOrRemoved() &&
      !flags.awaitingClose()
    ) {
      gate.reportClosed();
      closes.report();
    }
  };
  useLayoutEffect(() => {
    const element = ctx.popupRef.current;
    if (element === null || !element.isConnected) return;
    gate.setEffectsConnected(true);
    if (ctx.mode !== "library") {
      jsFreeElement.current = element;
      outer?.adopt(jsFreeLayer);
      return () => {
        gate.setEffectsConnected(false);
        queueMicrotask(afterDisconnect);
      };
    }
    gate.see(element);
    outer?.adopt(gate);
    gate.setOuter(outer);
    // Closed in state (the fact was adopted, or anything else closed it, also while it was out):
    // nothing returns, it is no longer stepped out, and a later show is a new open, with initial
    // focus.
    gate.commit(ctx.deferred);
    // Or opened again by a request while a fact is unanswered (conventions 3.9.4).
    if (!ctx.deferred || ctx.latestIntent() === true) flags.clearQuiet();
    let cancel: (() => void) | undefined;
    // Conventions 3.9.15: when nothing is in flight, or when the value rendered is what the
    // latest request or fact asked for, even while that request is still held (an urgent
    // controlled value wins over a held request). Not keyed on `latestInFlight()`: a synchronous
    // `openChangeAction` has settled while React still holds its transition. A fact the parent has
    // not answered yet waits like a request (3.9.4).
    const settled = (): boolean =>
      (!ctx.pending && !ctx.factUnanswered && ctx.latestInFlight() === null) ||
      ctx.latestIntent() === ctx.deferred;
    // What the popup needs now, from this run's committed `open` and the state read at the call.
    const decide = (now: Pick<ApplyFacts, "settled" | "layerShown">): ApplyDecision =>
      decideApply({
        open: ctx.deferred,
        stillOpen: gate.stillOpen(),
        shown: isShown(element),
        awaitingClose: flags.awaitingClose(),
        hiddenByLayerShow,
        ...now,
      });
    const settledNow = settled();
    const layerShown = (): boolean => outer === null || outer.isShown();
    let decision = decide({ settled: settledNow, layerShown: layerShown() });
    if (decision === "step-out") {
      // The library's hide, the popups inside first; then it comes back right after the layer's
      // show (`"queue"`). A popup that closes when hidden was closed by that step out, not stepped
      // out (#263, review N1): reported, no longer `stillOpen()`, so neither shown nor queued here,
      // and the container's show cannot bring it back with initial focus first. The commit of
      // that report decides again (a controlled parent that refuses it re-runs this with the
      // popup hidden).
      gate.stepOut(true);
      decision = decide({ settled: settledNow, layerShown: layerShown() });
    }
    if (decision === "show") {
      // Shown with no container being shown: a return (after a boundary or a panel that hid it)
      // moves no focus (conventions 3.9.16); otherwise an open, with initial focus.
      showNow(element, gate.returning());
    } else if (decision === "queue" && outer !== null) {
      // Cancelled by the next run of this effect, which decides again.
      cancel = outer.afterShow(() => {
        // The layer is shown now. Settled as this run found it: a dispatch since then commits,
        // and the run of that commit cancels this. Not shown once its close was reported since
        // this run (as the `rejoin` below, #277).
        if (element.isConnected && decide({ settled: true, layerShown: true }) === "show") {
          // Shown with its container: as the container is shown; a panel that opens brings
          // back what returns quietly (#259).
          showNow(element, outer.showingQuietly() || (outer.returnsQuietly() && gate.returning()));
        }
      });
    } else if (decision === "hide") {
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
        outer !== null && (outer.showingQuietly() || (outer.returnsQuietly() && gate.returning()));
      // Decided again, its layer shown: a step out or a closing walk since this run may have
      // closed the popup and reported it (closes when hidden, #263). Until the report's commit
      // decides, it is not shown again (#277).
      if (decide({ settled: settled(), layerShown: true }) === "show") {
        showNow(element, quiet);
      } else if (isShown(element)) {
        gate.quietly(quiet, () => gate.rejoinNested());
      }
    });
    return () => {
      cancel?.();
      gate.setRejoin(null);
      gate.setEffectsConnected(false);
      // The cleanup runs for an ordinary re-run, StrictMode's simulated unmount, an unmount and
      // a boundary that hides the Popup's effects; it cannot tell them apart. So it only
      // schedules a check for the end of the commit (a microtask: before the browser paints or
      // handles input), when the effects have either run again or not.
      queueMicrotask(afterDisconnect);
    };
  });
  return ctx.mode === "library" ? gate : null;
}
