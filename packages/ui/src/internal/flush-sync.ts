import { flushSync } from "react-dom";

/**
 * `flushSync(update)`, except while a view transition runs in `doc`, where `update` runs as is
 * (conventions 5.5). A `flushSync` while React's view transition is still preparing makes React
 * skip the transition (it warns "A flushSync update cancelled a View Transition", #227); a page
 * inside a view transition shows the live new state behind the pseudo-elements, so the update
 * landing a task later costs at most one frame there. `document.activeViewTransition` covers
 * React's preparing window (set at `startViewTransition`, cleared at `finished`). Only for writes
 * whose sole reason for `flushSync` is the next paint; a write the platform reads synchronously
 * (a form submission the key starts) keeps a plain `flushSync`. Directive-free.
 */
export function flushSyncOutsideViewTransition(update: () => void, doc?: Document | null): void {
  const owner = doc ?? (typeof document === "undefined" ? undefined : document);
  if (owner?.activeViewTransition != null) update();
  else flushSync(update);
}
