"use client";
import { useEffect } from "react";
import { useLatest } from "../use-latest.js";
import { useMounted } from "./use-mounted.js";

/**
 * Runs `onHide` when an `<Activity>` hides the calling component, not at its unmount: for a
 * gesture that can no longer end, because the listeners for its end are gone (internal-hooks.md
 * 3.8 rule 12). A Suspense fallback does not call it: the passive effects stay connected there,
 * and the gesture goes on.
 */
export function useHideEffect(onHide: () => void): void {
  const mounted = useMounted();
  const latest = useLatest(onHide);
  useEffect(
    () => () => {
      if (mounted.current) latest.current();
    },
    [mounted, latest],
  );
}
