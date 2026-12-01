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
//
// #259 (conventions 3.9.16): every hide the library makes of a layer steps out what is shown
// inside it first, its apply effect's and the fact hides it performs (`hideLayer`), so "hide all
// popovers until" finds nothing to hide and no nested popup is reported as dismissed. The one
// exception is a popup that "closes with its layer" (a submenu): a closing walk closes it as a
// fact instead.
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
  /** Whether the layer's element is in the document. */
  readonly connected: () => boolean;
  /**
   * Whether the layer is hidden, or was removed together with the layers around it up to one
   * that is in the document and hidden (#259: a submenu unmounted by its menu's close).
   */
  readonly hiddenOrRemoved: () => boolean;
  /**
   * Whether the layer is bringing back the popups inside it without moving focus (#259,
   * conventions 3.9.16 "Coming back"): true while its queue and `rejoin`s run after a show that
   * moved no focus (the return after a boundary that hid it) or while a panel that opens
   * re-joins them. A popup shown from there is shown the same way: no initial focus, the popup
   * `inert` for the call (a modal dialog still takes focus).
   */
  readonly showingQuietly: () => boolean;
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
   * The enclosing layer is hidden as a close (its apply effect's hide, a fact hide the library
   * performs, a run that finds it committed closed): `stepOut(false)`, except for a popup that
   * closes with its layer (a submenu, #259), which is closed as a fact (popover.md 2.5, "Closes
   * with its layer"). Optional: a layer without it steps out.
   */
  readonly closeWithLayer?: () => void;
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
  /**
   * The popup closes with its layer instead of stepping out (a submenu, #259): called by a
   * closing walk once the popups inside it were handled, with whether it is shown. Without it,
   * the popup steps out.
   */
  readonly closeWithLayer?: ((element: Popup, shown: boolean) => void) | undefined;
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
  /** Records the enclosing layer (its apply effect, every run), for `hiddenOrRemoved`. */
  readonly setOuter: (outer: LayerGate | null) => void;
  /** Sets this popup's `rejoin` (its apply effect, every run); `null` from the effect's cleanup. */
  readonly setRejoin: (rejoin: (() => void) | null) => void;
  /** `stepOut` of every popup registered inside this layer. */
  readonly stepOutNested: (popoversOnly: boolean) => void;
  /**
   * The closing walk (#259): `closeWithLayer` of every popup registered inside this layer, the
   * deepest first. Run right before every hide the library makes of this layer as a close.
   */
  readonly closeNested: () => void;
  /** Whether the popup was last hidden by a step out and is not shown again (#259). */
  readonly steppedOut: () => boolean;
  /** The popup was shown again: it is no longer stepped out. */
  readonly shown: () => void;
  /** Runs `run` with `showingQuietly()` as `quiet` (the owner's show: its flush and rejoins). */
  readonly quietly: (quiet: boolean, run: () => void) => void;
  /** `rejoin` of every popup registered inside this layer, in registration order. */
  readonly rejoinNested: () => void;
}

/** The registration count at which `adopt` first prunes the gates of removed elements. */
const PRUNE_MIN = 16;

/** The gate of each popup element its apply effect ran on (`see`), for `hideLayer`. */
const gates = new WeakMap<Element, OwnLayerGate>();

/**
 * The one helper for a fact hide the library performs on a shown layer (#259; popover.md 2.5,
 * "Every hide, not only the apply effect's"): Menu's Tab-out, right-click, scroll and drag
 * closes, Combobox's and MultiSelect's focus-leaving close, the lost-interest hide, HoverCard's
 * Escape and press outside, NavigationMenu's focus-leaving close, a Menubar closing one of its
 * menus, the fact hide of conventions 3.9.14 and the hide half of Menu's move. The popups shown
 * inside step out first (a submenu is closed with it), then `hidePopover()`, whose `toggle` is
 * the fact as before. No library-mode code calls `hidePopover()` on a layer without it; the
 * apply effect's own hide walks the same way.
 */
export function hideLayer(element: HTMLElement): void {
  gates.get(element)?.closeNested();
  element.hidePopover();
}

/**
 * Whether `element`'s popup stepped out (#259): hidden because what is around it hid, still
 * intended open. Not an open still pending: the closes a component has for those
 * (NavigationMenu's focus-leave request, a Menubar's supersede) must not act on it.
 */
export function isSteppedOut(element: Element): boolean {
  return gates.get(element)?.steppedOut() ?? false;
}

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
  // Hidden by the last step out, not shown since.
  let stepped = false;
  let outer: LayerGate | null = null;
  let quiet = false;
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
  const closeNested = (): void => {
    for (const layer of live()) {
      if (layer.closeWithLayer !== undefined) layer.closeWithLayer();
      else layer.stepOut(false);
    }
  };
  const stepOut = (popoversOnly: boolean): void => {
    stepOutNested(popoversOnly);
    const current = element();
    if (current === null || !driver.current.isShown(current)) return;
    if (popoversOnly && !driver.current.hiddenByLayerShow) return;
    driver.current.stepOut(current);
    stepped = true;
  };
  const gate: OwnLayerGate = {
    isShown,
    see: (current) => {
      seen = current as Popup;
      gates.set(current, gate);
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
    hiddenOrRemoved: () => (element() !== null ? !isShown() : (outer?.hiddenOrRemoved() ?? false)),
    setOuter: (next) => {
      outer = next;
    },
    stepOut,
    closeWithLayer: () => {
      const close = driver.current.closeWithLayer;
      if (close === undefined) {
        stepOut(false);
        return;
      }
      // A part of its layer (a submenu): what is inside it is handled as inside a closing layer,
      // then the popup itself closes (one unmounted by the close reports from its own cleanup).
      closeNested();
      const current = element();
      if (current === null) return;
      stepped = false;
      close(current, driver.current.isShown(current));
    },
    steppedOut: () => stepped && !isShown(),
    shown: () => {
      stepped = false;
    },
    showingQuietly: () => quiet,
    quietly: (next, run) => {
      const was = quiet;
      quiet = next;
      try {
        run();
      } finally {
        quiet = was;
      }
    },
    rejoin: () => rejoin?.(),
    setRejoin: (next) => {
      rejoin = next;
    },
    stepOutNested,
    closeNested,
    rejoinNested: () => {
      for (const layer of live()) layer.rejoin();
    },
  };
  return gate;
}

/**
 * The gate of the nearest enclosing library Popup, `null` outside one (or inside a JS-free
 * Popup, whose show is the browser's and has no layout effect to wait for).
 */
export const LayerGateContext = createContext<LayerGate | null>(null);
