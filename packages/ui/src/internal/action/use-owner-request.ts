"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useLatest } from "../use-latest.js";

export interface OwnerRequest {
  /** This part made a request of its owner and the owner is still pending for it. */
  readonly pending: boolean;
  /** Call next to the request: this part made it. */
  readonly requested: () => void;
  /**
   * `pending`, also between the request and its render: for the click guard of a part that must
   * not run its action again while the close that followed it waits (conventions 2.5.1).
   */
  readonly isPending: () => boolean;
}

/**
 * The pending state of a part that makes a request of its owner (conventions 4.3: a Close part, a
 * closing `Menu.Item`), directly in the event without an `action` of its own, else after it. Such
 * a request is outside any transition of the part (`internal-hooks.md` 3.4), so an owner on the
 * urgent path writes urgently. The part shows the owner's `pending` from the request until the
 * owner's `pending` ends, however it ends: closed, refused, failed or superseded.
 *
 * The owner is pending in the request's own render whichever path the request took (the own
 * transition's `isPending`, or `committed` ahead of `deferred`), and both updates are in that
 * render, so a request that changed nothing (already intended) is forgotten in it.
 *
 * `hold`, from the part's trigger: the request holds the `ExclusiveActions` around the part for as
 * long (conventions 2.5.2), or until the part has gone with what it closed.
 */
export function useOwnerRequest(
  ownerPending: boolean,
  hold?: (() => () => void) | undefined,
): OwnerRequest {
  // Counters, not a flag: a request that ends in its own render still changes the state, so the
  // render commits and the effect below sees it.
  const [request, setRequest] = useState(0);
  const [ended, setEnded] = useState(0);
  // Adjusted during render (React's "storing information from previous renders").
  if (request !== ended && !ownerPending) setEnded(request);
  const newest = useRef(0);
  const newestEnded = useRef(0);
  const latestHold = useLatest(hold);
  const release = useRef<(() => void) | undefined>(undefined);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      release.current?.();
    };
  }, []);
  useLayoutEffect(() => {
    newestEnded.current = ended;
    if (newest.current === ended) release.current?.();
  }, [ended]);
  const requested = useCallback(() => {
    release.current?.();
    // A part that has gone (its action ran on) would never release it.
    if (mounted.current) release.current = latestHold.current?.();
    setRequest(++newest.current);
  }, [latestHold]);
  const isPending = useCallback(() => newest.current !== newestEnded.current, []);
  return { pending: request !== ended && ownerPending, requested, isPending };
}
