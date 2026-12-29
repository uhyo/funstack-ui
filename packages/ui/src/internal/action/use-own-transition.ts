"use client";
import { startTransition, useCallback, useState, useTransition } from "react";

/**
 * `useTransition` for an async function, whose pending state lasts until the commit of what the
 * function wrote. React's own can end one commit earlier, for the reason given at `usePatches`:
 * in a render that was under way when the function resolved (internal-hooks.md 3.4, "Patches").
 */
export function useOwnTransition(): readonly [
  pending: boolean,
  start: (run: () => Promise<void>) => void,
] {
  const [transitionPending, startOwn] = useTransition();
  /** The runs begun, less those over: both are updates of the transition, the second with its result. */
  const [running, setRunning] = useState(0);
  const start = useCallback(
    (run: () => Promise<void>): void =>
      startOwn(async () => {
        setRunning((count) => count + 1);
        try {
          await run();
        } finally {
          startTransition(() => setRunning((count) => count - 1));
        }
      }),
    [startOwn],
  );
  return [transitionPending || running > 0, start];
}
