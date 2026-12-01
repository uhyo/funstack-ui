"use client";
// The show order of nested popups (#247; design/components/popover.md 2.5, dialog.md 2.5). A
// library Popup shows itself in a layout effect, and layout effects run children first, so a
// popup rendered open inside a layer that opens in the same commit (a Combobox with `defaultOpen`
// in a Dialog's content) would be shown before its container. The container's `showModal()`,
// `show()` or `showPopover()` then runs HTML's "hide all popovers until" and hides it: the
// declared open state lost, and reported as a dismissal. Each library Popup therefore provides a
// gate to its content, and a nested Popup's show waits for the gate's layer to be shown.
//
// The gate also keeps the layer's nested popups in step with it (#258): a layer that is hidden
// keeps nothing shown inside it (its nested popups step out, their open state unchanged), and its
// next show brings back the ones still open, whether or not they re-render in that commit.
import { createContext } from "react";
import type { RefObject } from "react";

/** What a library Popup offers the popups rendered inside it. */
export interface LayerGate {
  /** Whether the layer is in the top layer now (`:popover-open`, or the dialog's `open`). */
  readonly isShown: () => boolean;
  /**
   * Queues `run` for right after the layer is next shown (in the layer's apply effect, the
   * show's or a later run's), and returns its cancel. A nested Popup calls it from its apply
   * effect instead of showing, and cancels it in the effect's cleanup, so at most one entry per
   * nested Popup is queued and it is always the latest commit's.
   */
  readonly afterShow: (run: () => void) => () => void;
  /**
   * Registers the gate of a Popup rendered inside this layer; its apply effect calls it on every
   * run. Not undone by the effect's cleanup: the layer needs it most when an `<Activity>` (a
   * `keepMounted` container that closes) has disconnected the nested Popup's effects (#258). Kept
   * while the nested popup element is connected.
   */
  readonly adopt: (nested: NestedLayer) => void;
}

/** What a layer can ask of a popup inside it (#258). */
export interface NestedLayer {
  /** Whether the popup element is still in the document; a gone one is dropped. */
  readonly connected: () => boolean;
  /**
   * Takes the popup out of the top layer when it is shown, the popups inside it first (the hide
   * of an outer popover would hide them as a fact): the library's hide, reported to nobody, its
   * open state unchanged. `popoversOnly`: only those an enclosing layer's show would hide (a
   * popover; a dialog is passed through to the popups inside it).
   */
  readonly stepOut: (popoversOnly: boolean) => void;
  /**
   * What the popup's apply effect would do right after its layer's show, with the values of its
   * last run: show it when it is committed open and hidden (then the popups inside it in turn),
   * or, when it is shown, re-join the popups inside it. Nothing while its effects are
   * disconnected (a hidden `<Activity>` or Suspense boundary inside the layer): its apply effect
   * runs when they reconnect.
   */
  readonly rejoin: () => void;
}

/** The platform driver a gate reads, the latest committed one. */
export interface LayerDriver<Popup extends HTMLElement> {
  /** Whether the popup is in the top layer (`:popover-open`, or the dialog's `open`). */
  readonly isShown: (element: Popup) => boolean;
  /** The library's hide for `NestedLayer.stepOut`: no report, no close to wait for. */
  readonly stepOut: (element: Popup) => void;
  /**
   * Whether an enclosing layer's show hides this popup (HTML "hide all popovers until"): a
   * popover part, not a dialog.
   */
  readonly hiddenByLayerShow: boolean;
}

export interface OwnLayerGate extends LayerGate, NestedLayer {
  /** Runs (and dequeues) what waited for the show; nothing while the layer is still hidden. */
  readonly flush: () => void;
  /**
   * Records the popup element the owner's apply effect ran on. `isShown()` falls back to it
   * while `popupRef` is empty: a Suspense reveal re-attaches the owner's ref after its children's
   * layout effects, and a shown layer must not read as hidden to them then (review of #247, S1).
   * `stepOut` reaches the element through it after an `<Activity>` detached the ref (#258).
   */
  readonly see: (element: HTMLElement) => void;
  /** Sets this popup's `rejoin` (its apply effect, every run); `null` from the effect's cleanup. */
  readonly setRejoin: (rejoin: (() => void) | null) => void;
  /** `stepOut` of every popup registered inside this layer. */
  readonly stepOutNested: (popoversOnly: boolean) => void;
  /** `rejoin` of every popup registered inside this layer, in registration order. */
  readonly rejoinNested: () => void;
}

/** The registration count at which `adopt` first prunes the gates of removed elements. */
const PRUNE_MIN = 16;

/**
 * A gate over the popup element `popupRef` holds (else the last one `see` recorded) and the
 * Popup's driver, read through a ref at each call (the latest committed driver); keep one per
 * Popup instance. No element, or a disconnected one, is not shown.
 */
export function createLayerGate<Popup extends HTMLElement>(
  popupRef: RefObject<Popup | null>,
  driver: RefObject<LayerDriver<Popup>>,
): OwnLayerGate {
  let seen: Popup | null = null;
  const element = (): Popup | null => {
    const current = popupRef.current ?? seen;
    return current !== null && current.isConnected ? current : null;
  };
  const isShown = (): boolean => {
    const current = element();
    return current !== null && driver.current.isShown(current);
  };
  const queue = new Set<() => void>();
  // The gates of the popups inside, while their elements are connected.
  const nested = new Set<NestedLayer>();
  const live = (): NestedLayer[] => {
    for (const layer of nested) if (!layer.connected()) nested.delete(layer);
    return [...nested];
  };
  // `adopt` prunes too, amortised (whenever the set doubles from its last pruned size), so the
  // gates of nested Popups that mount and unmount while this layer stays shown (a Menu per row
  // of a list in an open Drawer) do not pile up until its next hide or show.
  let pruneAt = PRUNE_MIN;
  let rejoin: (() => void) | null = null;
  const stepOutNested = (popoversOnly: boolean): void => {
    for (const layer of live()) layer.stepOut(popoversOnly);
  };
  return {
    isShown,
    see: (current) => {
      seen = current as Popup;
    },
    afterShow: (run) => {
      // A fresh wrapper per call: the same function queued twice stays two entries.
      const entry = () => run();
      queue.add(entry);
      return () => {
        queue.delete(entry);
      };
    },
    flush: () => {
      if (queue.size === 0 || !isShown()) return;
      const pending = [...queue];
      queue.clear();
      // In tree order of registration: the nested Popups' effects ran children first, so an
      // inner-inner popup queued on the inner gate, not here.
      for (const run of pending) run();
    },
    adopt: (layer) => {
      nested.add(layer);
      if (nested.size >= pruneAt) {
        live();
        pruneAt = Math.max(PRUNE_MIN, nested.size * 2);
      }
    },
    connected: () => element() !== null,
    stepOut: (popoversOnly) => {
      stepOutNested(popoversOnly);
      const current = element();
      if (current === null || !driver.current.isShown(current)) return;
      if (popoversOnly && !driver.current.hiddenByLayerShow) return;
      driver.current.stepOut(current);
    },
    rejoin: () => rejoin?.(),
    setRejoin: (next) => {
      rejoin = next;
    },
    stepOutNested,
    rejoinNested: () => {
      for (const layer of live()) layer.rejoin();
    },
  };
}

/**
 * The gate of the nearest enclosing library Popup, `null` outside one (or inside a JS-free
 * Popup, whose show is the browser's and has no layout effect to wait for).
 */
export const LayerGateContext = createContext<LayerGate | null>(null);
