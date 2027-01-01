// No directive: a DOM helper with no React (conventions 7.1).

/** The internal event of a reveal request (design/components/tabs.md 5.5). */
const REVEAL_EVENT = "fsui-reveal";

interface RevealDetail {
  /** Set by the part that hides the control and will show it. */
  claimed: boolean;
  readonly done: RevealAnswer;
}

/** `refusedAt`: on a refusal, the element on screen that is nearest to what stayed hidden. */
export type RevealAnswer = (shown: boolean, refusedAt?: HTMLElement | null) => void;

/**
 * Asks whatever hides `control` to show it: an unselected `Tabs.Panel`, through its Root. One
 * hider answers at a time and passes the request on once its content is on screen, so nested
 * Tabs open from the outside in. `done(true)` when no hider is left, synchronously if there was
 * none; `done(false)` when a hider could not show it (the parent or the action refused the change).
 * A request that a newer one replaced, or whose hider went away, is never answered.
 */
export function requestReveal(control: Element, done: RevealAnswer): void {
  if (!claimReveal(control, done)) done(true);
}

/** `requestReveal` that returns `false`, with no answer, when no hider is around `control`. */
export function claimReveal(control: Element, done: RevealAnswer): boolean {
  const detail: RevealDetail = { claimed: false, done };
  control.dispatchEvent(
    new CustomEvent<RevealDetail>(REVEAL_EVENT, { bubbles: true, composed: true, detail }),
  );
  return detail.claimed;
}

/**
 * Listens on `element` for the reveal requests of the controls inside. `claim` returns whether it
 * takes the request: then it shows the control and calls `requestReveal` again, or `done(false)`.
 */
export function onRevealRequest(
  element: Element,
  claim: (event: Event, done: RevealAnswer) => boolean,
): () => void {
  const listener = (event: Event): void => {
    const { detail } = event as CustomEvent<RevealDetail>;
    if (!detail.claimed && claim(event, detail.done)) detail.claimed = true;
  };
  element.addEventListener(REVEAL_EVENT, listener);
  return () => element.removeEventListener(REVEAL_EVENT, listener);
}
