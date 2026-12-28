"use client";
import { attachReject } from "./action-details.js";
import { openActionScope } from "./action-scope.js";
import type { ActionDetails, Rejectable } from "../types.js";

/**
 * Tells an action prop a fact (conventions 3.9.1: an overlay's `openChangeAction` when the Root has
 * no `onOpenChange`): called synchronously, in the fact's event, outside any transition. Nothing is
 * pending for it and it is not counted (2.3.1). Returns what the action returned; a throw is the
 * caller's to report (2.4).
 *
 * `details.reject()` does nothing: the change has happened. It warns in development.
 *
 * React's action scope is open for the synchronous part (`openActionScope`), so an action that sets
 * its own `useOptimistic` state is not an error here, as it is none for a request.
 */
export function tellAction<D extends ActionDetails>(
  part: string,
  details: D,
  call: (details: D & Rejectable) => unknown,
): unknown {
  let warned = false;
  const target = attachReject(details, () => {
    if (process.env.NODE_ENV === "production" || warned) return;
    warned = true;
    console.error(
      `${part}: \`details.reject()\` was called for a dismissal (Escape, a click outside), so it ` +
        "has no effect: the popup is closed already, and `openChangeAction` is only told. To keep " +
        "a controlled popup open, leave `open` as it is: the popup is shown again.",
    );
  });
  const close = openActionScope();
  try {
    return call(target);
  } finally {
    close();
  }
}
