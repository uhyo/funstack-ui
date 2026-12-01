"use client";
// The show order of nested popups (#247; design/components/popover.md 2.5, dialog.md 2.5). A
// library Popup shows itself in a layout effect, and layout effects run children first, so a
// popup rendered open inside a layer that opens in the same commit (a Combobox with `defaultOpen`
// in a Dialog's content) would be shown before its container. The container's `showModal()`,
// `show()` or `showPopover()` then runs HTML's "hide all popovers until" and hides it: the
// declared open state lost, and reported as a dismissal. Each library Popup therefore provides a
// gate to its content, and a nested Popup's show waits for the gate's layer to be shown.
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
}

export interface OwnLayerGate extends LayerGate {
  /** Runs (and dequeues) what waited for the show; nothing while the layer is still hidden. */
  readonly flush: () => void;
  /**
   * Records the popup element the owner's apply effect ran on. `isShown()` falls back to it
   * while `popupRef` is empty: a Suspense reveal re-attaches the owner's ref after its children's
   * layout effects, and a shown layer must not read as hidden to them then (review of #247, S1).
   */
  readonly see: (element: HTMLElement) => void;
}

/**
 * A gate over the popup element `popupRef` holds (else the last one `see` recorded) and the
 * Popup's `isShown` driver, read through a ref at each call (the latest committed driver); keep
 * one per Popup instance. No element, or a disconnected one, is not shown.
 */
export function createLayerGate<Popup extends HTMLElement>(
  popupRef: RefObject<Popup | null>,
  isShownElement: RefObject<(element: Popup) => boolean>,
): OwnLayerGate {
  let seen: Popup | null = null;
  const isShown = (): boolean => {
    const element = popupRef.current ?? seen;
    return element !== null && element.isConnected && isShownElement.current(element);
  };
  const queue = new Set<() => void>();
  return {
    isShown,
    see: (element) => {
      seen = element as Popup;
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
  };
}

/**
 * The gate of the nearest enclosing library Popup, `null` outside one (or inside a JS-free
 * Popup, whose show is the browser's and has no layout effect to wait for).
 */
export const LayerGateContext = createContext<LayerGate | null>(null);
