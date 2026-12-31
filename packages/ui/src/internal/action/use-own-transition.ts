"use client";
import { useCallback, useState, useTransition } from "react";
import { takesEventPath } from "./action-scope.js";
import { useRevealHold } from "./reveal-hold.js";
import { usePatches } from "./use-patches.js";

/** A run of the function. `over`: it has settled, and React holds its transition for another action. */
interface Run {
  over?: boolean;
}

/**
 * `useTransition` for an async function whose pending state is about its own work (conventions 2.3
 * item 5). It lasts until the commit of what the function wrote, never a commit less (`usePatches`),
 * and not until another pending action ends, for which React would hold that commit.
 */
export function useOwnTransition(): readonly [
  pending: boolean,
  start: (run: () => Promise<void>) => void,
] {
  const [, startOwn] = useTransition();
  const { patches: runs, hold, release } = usePatches<Run>();
  const [, render] = useState(0);
  const holdReveal = useRevealHold();
  const start = useCallback(
    (run: () => Promise<void>): void => {
      startOwn(async () => {
        const own: Run = {};
        hold(own);
        try {
          await run();
        } finally {
          if (takesEventPath()) {
            own.over = true;
            render((count) => count + 1);
          }
          release(own);
        }
      });
      holdReveal();
    },
    [startOwn, hold, release, holdReveal],
  );
  return [runs.some((run) => run.over !== true), start];
}
