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
 * The change has happened, so `details.reject()` is not a refusal: it calls `onReject`, at once.
 *
 * React's action scope is open for the synchronous part (`openActionScope`), so an action that sets
 * its own `useOptimistic` state is not an error here, as it is none for a request.
 */
export function tellAction<D extends ActionDetails>(
  details: D,
  onReject: () => void,
  call: (details: D & Rejectable) => unknown,
): unknown {
  const target = attachReject(details, onReject);
  const close = openActionScope();
  try {
    return call(target);
  } finally {
    close();
  }
}
