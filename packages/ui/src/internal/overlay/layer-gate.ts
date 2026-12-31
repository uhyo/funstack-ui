"use client";
// The show order of nested popups (#247; design/nested-popups.md 1). A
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
// fact instead. A menu goes further (#263, "closes when hidden"): it never steps out, every step
// out asked of it closes it as a fact.
import { createContext, createElement, use, useCallback, useLayoutEffect, useState } from "react";
import type { ReactNode, RefObject } from "react";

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
   * Whether the layer is closed (committed closed and hidden), or was removed together with the
   * layers around it up to one that is in the document and closed (#259: a submenu unmounted by
   * its menu's close). A layer that only stepped out (hidden, still open in state) is not: a
   * submenu removed then is a removal, which is never reported (conventions 3.9.2).
   */
  readonly closedOrRemoved: () => boolean;
  /**
   * Whether the layer is bringing back the popups inside it without moving focus (#259,
   * conventions 3.9.16.3): true while its queue and `rejoin`s run after a show that
   * moved no focus (the return after a boundary that hid it). A popup shown from there is shown
   * the same way: no initial focus, the popup `inert` for the call (a modal dialog still takes
   * focus).
   */
  readonly showingQuietly: () => boolean;
  /**
   * Whether the layer is a panel that opens and is bringing back what is inside it (#259): a
   * popup that returns (stepped out while open) is shown without moving focus; one shown there
   * for the first time (open on mount inside the closed panel) is an open, with initial focus.
   */
  readonly returnsQuietly: () => boolean;
}

/**
 * What a popup does when what is around it hides (conventions 3.9.16.1, "Which popups come
 * back"; nested-popups.md 5, 6), read when the hide is asked:
 *
 * - `"returns"`: it steps out, open in state, and comes back with what hid it (a Popover opened
 *   by its Trigger, a Dialog).
 * - `"closes"`: focus or interest holds it open, so it closes as a fact instead, hidden and
 *   reported directly (a top-level Menu, the Combobox and MultiSelect listboxes, a NavigationMenu
 *   panel, a HoverCard, a Popover during an interest open; nested-popups.md 6).
 * - `"closes-with-layer"`: as `"closes"`, and it is a part of its layer (a submenu): when the
 *   library hides that layer as a close and the popup's listeners will hear the layer's own
 *   `hidePopover()`, it is left to that hide and its closing `beforetoggle` reports it
 *   (nested-popups.md 5).
 */
export type WhenHidden = "returns" | "closes" | "closes-with-layer";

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
   * performs, a run that finds it committed closed): `stepOut(false)` for a popup that returns,
   * a close as a fact for one that closes (its `WhenHidden`; nested-popups.md 5, 6). `direct`:
   * the layer closed directly (its hide is not one the popup's listeners will hear, #263), so the
   * popup must be hidden and reported by the walk. Optional: a layer without it (a panel's gate,
   * a JS-free Popup's registration) is stepped out.
   */
  readonly layerCloses?: (direct: boolean) => void;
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
   * What the popup does when what is around it hides, read when the hide is asked (a Popover
   * closes only during an interest open). Without it, or without `close`, it returns.
   */
  readonly whenHidden?: (() => WhenHidden) | undefined;
  /**
   * The close of a popup that closes, called once the popups inside it were handled, with
   * whether it is shown and whether it closes directly (`direct`: hidden and reported here, not
   * left to the layer's own `hidePopover()`).
   */
  readonly close?: ((element: Popup, shown: boolean, direct: boolean) => void) | undefined;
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
  /** Records the enclosing layer (its apply effect, every run), for `closedOrRemoved`. */
  readonly setOuter: (outer: LayerGate | null) => void;
  /**
   * Records the owner's committed `open` (its apply effect, every run): for `closedOrRemoved`,
   * and as `stillOpen()` until a report clears it. Committed closed, nothing returns and the
   * popup is no longer stepped out (an open asked for later is pending, not a return: review of
   * #259, S1).
   */
  readonly commit: (open: boolean) => void;
  /**
   * The committed `open` of the owner's last run, unless the popup reported its close since (a
   * closing walk or the unmount check; nested-popups.md 6.2, 2.8): a popup whose close was
   * reported is neither reported again nor shown again until the report's commit decides.
   */
  readonly stillOpen: () => boolean;
  /** The popup reported its close (`stillOpen()` is false until the next `commit`). */
  readonly reportClosed: () => void;
  /**
   * Whether the popup was stepped out while open and not shown since (#259; nested-popups.md 4.1,
   * 8.2): unless it comes back with its container's show, its next show moves no focus.
   */
  readonly returning: () => boolean;
  /**
   * A boundary hid the popup while open (nested-popups.md 3): it returns, as after a step out,
   * also when something else had hidden it already (a refused fact). Not one that was never shown
   * since it was committed open (it waits in a closed panel): its first show is an open (4.1).
   */
  readonly markReturning: () => void;
  /**
   * Whether the owner's apply effect is connected (set by each run, cleared by its cleanup), for
   * the end-of-commit check after a cleanup: the effects stayed disconnected through the commit.
   */
  readonly effectsConnected: () => boolean;
  readonly setEffectsConnected: (connected: boolean) => void;
  /** Sets this popup's `rejoin` (its apply effect, every run); `null` from the effect's cleanup. */
  readonly setRejoin: (rejoin: (() => void) | null) => void;
  /** `stepOut` of every popup registered inside this layer. */
  readonly stepOutNested: (popoversOnly: boolean) => void;
  /**
   * The closing walk (#259): `layerCloses` of every popup registered inside this layer, the
   * deepest first. Run right before every hide the library makes of this layer as a close.
   * `direct` (#263): this layer closes directly (no hide its nested popups' listeners will hear).
   */
  readonly closeNested: (direct?: boolean) => void;
  /**
   * Whether the popup was last hidden by a step out, or by a direct close (nested-popups.md 2.7),
   * and has not been shown again or found committed closed since. Its callers ask only about a
   * popup that is not shown (`isSteppedOut`).
   */
  readonly steppedOut: () => boolean;
  /** The popup was shown again: it is no longer stepped out, and nothing returns. */
  readonly shown: () => void;
  /** Runs `run` with `showingQuietly()` as `quiet` (the owner's show: its flush and rejoins). */
  readonly quietly: (quiet: boolean, run: () => void) => void;
  /** `rejoin` of every popup registered inside this layer, in registration order. */
  readonly rejoinNested: () => void;
}

/** The registration count at which `adopt` first prunes the gates of removed elements. */
const PRUNE_MIN = 16;

/**
 * The nested-popup registry a layer keeps for the popups inside it, shared by the popup gate
 * (`createLayerGate`) and the panel gate (`createPanelGate`): the show queue (`afterShow`,
 * `flush`) and the registered gates of the popups inside (`adopt` and the walks), each dropped
 * once its element left the document. `isShown` is the layer's own: `flush` runs nothing while
 * the layer is hidden.
 */
interface NestedRegistry {
  readonly afterShow: LayerGate["afterShow"];
  /** Runs (and dequeues) what waited for the show; nothing while the layer is still hidden. */
  readonly flush: () => void;
  readonly adopt: LayerGate["adopt"];
  /** Whether nothing is queued and no popup is registered (the panel's read before its walk). */
  readonly isEmpty: () => boolean;
  /** `stepOut` of every popup registered inside the layer. */
  readonly stepOutNested: (popoversOnly: boolean) => void;
  /**
   * The closing walk: `layerCloses` of every popup registered inside the layer (a layer
   * without it steps out). Each handles the popups inside it first, so the deepest go first.
   */
  readonly closeNested: (direct?: boolean) => void;
  /** `rejoin` of every popup registered inside the layer, in registration order. */
  readonly rejoinNested: () => void;
}

function createNestedRegistry(isShown: () => boolean): NestedRegistry {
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
  return {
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
    isEmpty: () => queue.size === 0 && nested.size === 0,
    stepOutNested: (popoversOnly) => {
      for (const layer of live()) layer.stepOut(popoversOnly);
    },
    closeNested: (direct = false) => {
      for (const layer of live()) {
        if (layer.layerCloses !== undefined) layer.layerCloses(direct);
        else layer.stepOut(false);
      }
    },
    rejoinNested: () => {
      for (const layer of live()) layer.rejoin();
    },
  };
}

/** The gate of each popup element its apply effect ran on (`see`), for `hideLayer`. */
const gates = new WeakMap<Element, OwnLayerGate>();

/**
 * The one helper for a fact hide the library performs on a shown layer (#259; nested-popups.md
 * 2.4): Menu's Tab-out, right-click, scroll and drag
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
  // The committed `open` of the owner's last run (`closedOrRemoved`), and the same unless the
  // popup reported its close since (`stillOpen`).
  let committed = false;
  let open = false;
  let returning = false;
  // Shown at some point since it was last committed closed (`markReturning`): by the library's
  // show, or found shown by a run (a popup opened natively before hydration).
  let wasShown = false;
  let effectsConnected = false;
  const element = (): Popup | null => {
    const current = popupRef.current ?? seen;
    return current !== null && current.isConnected ? current : null;
  };
  const isShown = (): boolean => {
    const current = element();
    return current !== null && driver.current.isShown(current);
  };
  const registry = createNestedRegistry(isShown);
  const { stepOutNested, closeNested } = registry;
  let rejoin: (() => void) | null = null;
  const whenHidden = (): WhenHidden =>
    driver.current.close === undefined ? "returns" : (driver.current.whenHidden?.() ?? "returns");
  // A popup that closes (nested-popups.md 5, 6): what is inside it is handled as inside a
  // closing layer, then the popup itself closes (one unmounted by the close reports from its own
  // cleanup). `"closes"` always closes directly (hidden and reported here). `"closes-with-layer"`
  // closes directly only when its layer does (`direct`, #263); otherwise it is left to the
  // layer's own `hidePopover()`, which its listeners hear. Closed directly, its parts inside
  // close directly too: its close commit may unmount them before the `toggle` of its hide would
  // reach them.
  // A direct close of a shown popup leaves it "stepped out" for `isSteppedOut` until it is shown
  // again or found closed: a controlled parent that refuses the close keeps it open and hidden
  // with its surroundings, and the closes a component has for a pending open must not act on it
  // (nested-popups.md 2.7, 6.3).
  const closeWith = (direct: boolean): void => {
    const close = driver.current.close;
    if (close === undefined) return;
    const self = direct || whenHidden() !== "closes-with-layer";
    closeNested(self);
    const current = element();
    if (current === null) return;
    const shown = driver.current.isShown(current);
    stepped = self && shown;
    close(current, shown, self);
  };
  const stepOut = (popoversOnly: boolean): void => {
    // A step out asked of a popup that closes is a direct close.
    if (whenHidden() !== "returns") {
      closeWith(true);
      return;
    }
    stepOutNested(popoversOnly);
    const current = element();
    if (current === null || !driver.current.isShown(current)) return;
    if (popoversOnly && !driver.current.hiddenByLayerShow) return;
    // A popover part whose own hide is under way (a fact, its `toggle` still to come) is left to
    // the browser by its driver (#304), yet counts as stepped out here, and as returning when
    // still committed open: `isSteppedOut` reads `true` for it until its `toggle` (or the
    // end-of-hide check, `PopupFlags.watchClose`) commits and the next run shows it or finds it
    // closed. Harmless: it is no open still pending either (nested-popups.md 2.7), and a refused
    // re-open is quiet anyway.
    driver.current.stepOut(current);
    stepped = true;
    if (open) returning = true;
  };
  const gate: OwnLayerGate = {
    isShown,
    see: (current) => {
      seen = current as Popup;
      gates.set(current, gate);
    },
    afterShow: registry.afterShow,
    flush: registry.flush,
    adopt: registry.adopt,
    connected: () => element() !== null,
    closedOrRemoved: () =>
      element() !== null ? !committed && !isShown() : (outer?.closedOrRemoved() ?? false),
    setOuter: (next) => {
      outer = next;
    },
    commit: (next) => {
      committed = next;
      open = next;
      if (!next) {
        stepped = false;
        returning = false;
        wasShown = false;
      } else if (isShown()) {
        wasShown = true;
      }
    },
    stillOpen: () => open,
    reportClosed: () => {
      open = false;
    },
    returning: () => returning,
    markReturning: () => {
      if (open && wasShown) returning = true;
    },
    effectsConnected: () => effectsConnected,
    setEffectsConnected: (next) => {
      effectsConnected = next;
    },
    stepOut,
    // A part of its layer closes as the walk says (`direct` or left to the layer's own hide);
    // every other popup is asked to step out, which a popup that closes turns into a direct close.
    layerCloses: (direct) => {
      if (whenHidden() === "closes-with-layer") closeWith(direct);
      else stepOut(false);
    },
    steppedOut: () => stepped,
    shown: () => {
      stepped = false;
      returning = false;
      wasShown = true;
    },
    showingQuietly: () => quiet,
    returnsQuietly: () => false,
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
    rejoinNested: registry.rejoinNested,
  };
  return gate;
}

/**
 * The gate of the nearest enclosing library Popup, `null` outside one (or inside a JS-free
 * Popup, whose show is the browser's and has no layout effect to wait for).
 */
export const LayerGateContext = createContext<LayerGate | null>(null);

/** A panel layer's gate (#259): `LayerGate` for the popups inside, `NestedLayer` for its own layer. */
export interface PanelGate extends LayerGate, NestedLayer {
  /**
   * The walk after a commit or a platform event: closed, the popups shown inside step out;
   * open, what waited for the panel runs, and when it was closed before, the popups inside
   * re-join (both under `returnsQuietly()`).
   */
  readonly sync: () => void;
  /** The panel element (its last one: kept while an `<Activity>` detaches the ref). */
  readonly setElement: (element: HTMLElement) => void;
  /** The enclosing layer (the panel's layout effect, every commit). */
  readonly setOuter: (outer: LayerGate | null) => void;
}

/**
 * The gate of a panel that hides content it keeps mounted with its effects running (#259;
 * nested-popups.md 4): `Accordion.Panel`, `Collapsible.Panel` (a closed
 * `<details>`), a `Tabs.Panel` with `keepMounted="until-found"`. It has no popup of its own: it
 * is shown while `isOpen(element)` and its enclosing layer is shown. A step out or a `rejoin`
 * asked of it is passed on to the popups inside.
 */
export function createPanelGate(isOpen: (element: HTMLElement) => boolean): PanelGate {
  let element: HTMLElement | null = null;
  let outer: LayerGate | null = null;
  let wasShown = false;
  let returning = false;
  const connected = (): boolean => element !== null && element.isConnected;
  const isShown = (): boolean =>
    element !== null && element.isConnected && isOpen(element) && (outer?.isShown() ?? true);
  const registry = createNestedRegistry(isShown);
  const { flush, rejoinNested, stepOutNested } = registry;
  return {
    isShown,
    connected,
    // A panel closes nothing of its own: a popup removed inside a connected panel is a removal.
    closedOrRemoved: () => (connected() ? false : (outer?.closedOrRemoved() ?? false)),
    // Asked through the panel by its enclosing layer's show: as that layer shows.
    showingQuietly: () => outer?.showingQuietly() ?? false,
    returnsQuietly: () => returning || (outer?.returnsQuietly() ?? false),
    afterShow: registry.afterShow,
    adopt: registry.adopt,
    stepOut: (popoversOnly) => stepOutNested(popoversOnly),
    rejoin: () => {
      if (!isShown()) return;
      wasShown = true;
      flush();
      rejoinNested();
    },
    sync: () => {
      const shown = isShown();
      if (!shown) {
        stepOutNested(false);
      } else if (wasShown) {
        flush();
      } else {
        // The panel opened (or its layer was shown and it did not hear the `rejoin`): what
        // returns comes back without moving focus (conventions 3.9.16.3).
        // Chromium keeps the content of a `<details>` or `hidden="until-found"` that just opened
        // locked (`content-visibility`) until its style is updated, and a modal dialog shown
        // inside before that finds nothing to focus: read the panel's box first.
        if (!registry.isEmpty()) element?.getBoundingClientRect();
        returning = true;
        try {
          flush();
          rejoinNested();
        } finally {
          returning = false;
        }
      }
      wasShown = shown;
    },
    setElement: (next) => {
      element = next;
    },
    setOuter: (next) => {
      outer = next;
    },
  };
}

/**
 * What tells a panel layer whether it shows its content, and how it hears the changes made
 * without a commit of the panel (the browser's own): `watch` calls `changed` after each and
 * returns its cleanup.
 */
export interface PanelKind {
  readonly isOpen: (element: HTMLElement) => boolean;
  readonly watch: (element: HTMLElement, changed: () => void) => () => void;
}

/**
 * `Accordion.Panel`, `Collapsible.Panel`: open while the closest `<details>` is. Its `toggle`
 * (the browser's toggle in JS-free mode, find-in-page, a script) is queued after the change.
 */
export const DETAILS_PANEL: PanelKind = {
  isOpen: (element) => element.closest("details")?.open ?? true,
  watch: (element, changed) => {
    const details = element.closest("details");
    if (details === null) return () => {};
    details.addEventListener("toggle", changed);
    return () => details.removeEventListener("toggle", changed);
  },
};

/**
 * A `Tabs.Panel` that is hidden by the `hidden` attribute (`keepMounted="until-found"`, or in a
 * form: tabs.md 5.4): open while it does not have it.
 * Watched on the attribute itself: find-in-page fires `beforematch` and removes `hidden` after
 * the listeners returned (HTML's ancestor revealing algorithm), so a walk from the event would
 * still see it (review of #259, N1). The mutation record comes after the removal, whatever
 * commit Tabs makes for the reveal.
 */
export const HIDDEN_ATTRIBUTE_PANEL: PanelKind = {
  isOpen: (element) => !element.hasAttribute("hidden"),
  watch: (element, changed) => {
    const view = element.ownerDocument.defaultView;
    if (view === null || !("MutationObserver" in view)) return () => {};
    const observer = new view.MutationObserver(changed);
    observer.observe(element, { attributes: true, attributeFilter: ["hidden"] });
    return () => observer.disconnect();
  },
};

/** What a panel part gets from `usePanelLayer`. */
export interface PanelLayer {
  /** The callback ref for the panel element. */
  readonly ref: (element: HTMLElement | null) => (() => void) | undefined;
  /** Wraps the panel's children: they see its gate (the enclosing layer's when not `enabled`). */
  readonly provide: (children: ReactNode) => ReactNode;
}

/**
 * The panel layer of a panel part (#259; nested-popups.md 4), in both modes:
 * a gate for its content, registered on the enclosing layer, walking after every commit of the
 * panel (a layout effect: after the popups inside, whose effects run first) and on the changes
 * `kind` watches (the browser's own). `enabled: false` (a `Tabs.Panel` that is hidden by an
 * `<Activity>` or unmounted): the popups inside are the enclosing layer's. It can change (tabs.md
 * 5.4 points 2 and 4): the wrapper is there either way, so the content is not mounted again.
 */
export function usePanelLayer(kind: PanelKind, enabled = true): PanelLayer {
  const outer = use(LayerGateContext);
  const [gate] = useState(() => createPanelGate(kind.isOpen));
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (!enabled || element === null) return undefined;
      gate.setElement(element);
      return kind.watch(element, () => gate.sync());
    },
    [gate, kind, enabled],
  );
  useLayoutEffect(() => {
    if (!enabled) return;
    gate.setOuter(outer);
    outer?.adopt(gate);
    gate.sync();
  });
  const provide = (children: ReactNode): ReactNode =>
    createElement(LayerGateContext.Provider, { value: enabled ? gate : outer }, children);
  return { ref, provide };
}
