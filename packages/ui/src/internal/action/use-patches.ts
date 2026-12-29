"use client";
import { startTransition, useCallback, useMemo, useOptimistic, useState } from "react";

const NOTHING: readonly never[] = [];
const append = <P>(prev: readonly P[], patch: P): readonly P[] => [...prev, patch];

export interface Patches<P> {
  /** The optimistic patches that show, oldest first, each once. A constant while there are none. */
  readonly patches: readonly P[];
  /** `hold` holds a patch whose optimistic update React has dropped already: still pending. */
  readonly held: boolean;
  /** Shows a patch until the current transition ends, as `useOptimistic` does. Stable. */
  readonly add: (patch: P) => void;
  /** `add`, and the patch shows until the commit of `release`, which has to follow. Stable. */
  readonly hold: (patch: P) => void;
  /**
   * The action of a held patch has settled. Called in the task of the write that takes its place, and
   * before the transition's own promise resolves: they commit together. Stable.
   */
  readonly release: (patch: P) => void;
}

/**
 * `useOptimistic` for a list of patches, without a commit that shows neither the patch nor what
 * the action wrote (internal-hooks.md 3.4, "Patches").
 *
 * A render of React can be under way when an action settles: that of an earlier transition whose
 * data has just loaded, which React renders together with the action's own. Such a render drops the
 * optimistic update, since no action is pending any more, but has not got the updates that the action
 * made at its end. The old value then shows until the next commit, which waits for whatever that
 * transition loads. So the patch is kept in a state of the same transition as well: a render that
 * does not have the write does not have the `release` either.
 */
export function usePatches<P>(): Patches<P> {
  const [optimistic, add] = useOptimistic(NOTHING as readonly P[], append<P>);
  const [kept, setKept] = useState<readonly P[]>(NOTHING);
  const hold = useCallback(
    (patch: P): void => {
      add(patch);
      setKept((prev) => append(prev, patch));
    },
    [add],
  );
  const release = useCallback((patch: P): void => {
    startTransition(() =>
      setKept((prev) => {
        const rest = prev.filter((other) => other !== patch);
        return rest.length === 0 ? NOTHING : rest;
      }),
    );
  }, []);
  const patches = useMemo(
    () => (kept.length === 0 ? optimistic : [...new Set([...kept, ...optimistic])]),
    [kept, optimistic],
  );
  return { patches, held: kept.length > 0, add, hold, release };
}
