// The decision of the apply effect (`use-apply-open-state.ts`; popover.md 2.5, dialog.md 2.5),
// pure: what to do with a popup so that the DOM follows the committed open state. The effect asks
// it on every run, and so do the two shows it leaves behind for the enclosing layer's show (the
// queued one and the `rejoin`), each with what is true at that moment. How a show moves focus is
// not decided here: it depends on who shows the popup (nested-popups.md 8).

/** What the decision reads: the state of one popup at the moment it is made. */
export interface ApplyFacts {
  /** The committed (deferred) open state of the effect's run. */
  readonly open: boolean;
  /**
   * `open`, unless the popup reported its close since that run (`OwnLayerGate.stillOpen`): the
   * commit of the report decides whether it is shown again (nested-popups.md 6.5, 7).
   */
  readonly stillOpen: boolean;
  /**
   * Nothing is in flight, or the rendered value is what the latest request or fact asked for
   * (conventions 3.9.15). Otherwise a later commit decides.
   */
  readonly settled: boolean;
  /** The popup is in the top layer (`:popover-open`, or the dialog's `open`). */
  readonly shown: boolean;
  /**
   * A hide is not over: its closing `beforetoggle` was heard, its `toggle` / `close` event has
   * not come. The popup is neither shown nor hidden until then: a show would run before the
   * close was handled, and a `hidePopover()` inside a hide the library did not start (the commit
   * of a fact told at its `beforetoggle`, the popup still reading as shown) would end that hide
   * with no `toggle` at all (conventions 3.9.3).
   */
  readonly awaitingClose: boolean;
  /** The enclosing layer is shown, or there is none. */
  readonly layerShown: boolean;
  /** An enclosing layer's show hides this popup: a popover part, not a dialog. */
  readonly hiddenByLayerShow: boolean;
}

/**
 * - `"show"`: show it now.
 * - `"queue"`: show it right after the enclosing layer, which is not shown yet (it opens in this
 *   commit, its layout effect runs after this one, or later): shown now, the layer's show would
 *   hide it.
 * - `"step-out"`: still shown from before, inside a layer that is hidden (a `keepMounted`
 *   container that closed and is opening again), whose show would hide it as a dismissal. Take it
 *   out of the top layer, then decide again.
 * - `"hide"`: the library's own hide.
 * - `"nothing"`: the DOM is as it should be, or something still to come decides.
 */
export type ApplyDecision = "show" | "queue" | "step-out" | "hide" | "nothing";

export function decideApply(facts: ApplyFacts): ApplyDecision {
  if (!facts.settled || facts.awaitingClose) return "nothing";
  if (!facts.open) return facts.shown ? "hide" : "nothing";
  if (facts.shown) return !facts.layerShown && facts.hiddenByLayerShow ? "step-out" : "nothing";
  if (!facts.stillOpen) return "nothing";
  return facts.layerShown ? "show" : "queue";
}
