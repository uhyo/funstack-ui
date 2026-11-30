"use client";
import { useCallback, useState } from "react";

export interface OwnerRequest {
  /** This part made a request of its owner and the owner is still pending for it. */
  readonly pending: boolean;
  /** Call in the event, next to the request: this part made it. */
  readonly requested: () => void;
}

/**
 * The pending state of a part without an `action` of its own that makes a request of its
 * owner (conventions 4.3: a Close part, a closing `Menu.Item`). Such a part opens no transition
 * (`internal-hooks.md` 3.4): the request is made directly in the event, so an owner on the
 * urgent path writes urgently. The part shows the owner's `pending` from its activation until
 * the owner's `pending` ends.
 *
 * The owner is pending in the event's own render whichever path the request took (the own
 * transition's `isPending`, or `committed` ahead of `deferred`), and both updates are in that
 * render, so a request that changed nothing (already intended) is forgotten in it.
 */
export function useOwnerRequest(ownerPending: boolean): OwnerRequest {
  const [requested, setRequested] = useState(false);
  // Adjusted during render (React's "storing information from previous renders"): the owner's
  // pending ended, so the request has committed or was superseded.
  if (requested && !ownerPending) setRequested(false);
  const mark = useCallback(() => setRequested(true), []);
  return { pending: requested && ownerPending, requested: mark };
}
