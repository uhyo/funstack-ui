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
 * Called when the function has settled, in the task that ends the pending state, so that what it
 * writes commits with that end. `false`: pending until React commits the transition, also if it
 * holds that for another action. `"now"`: over in an ordinary update, for a caller that knows that
 * the transition waits for data and has made its own write an ordinary update too.
 */
export type EndRun = () => boolean | "now";

/**
 * `useTransition` for an async function whose pending state is about its own work (conventions 2.3
 * item 5). It lasts until the commit of what the function wrote, never a commit less (`usePatches`),
 * and not until another pending action ends, for which React would hold that commit.
 *
 * `start` returns a function that ends the pending state of a run whose `EndRun` returned `false`, in
 * an ordinary update, whatever React waits for: the run has lost its meaning.
 */
export function useOwnTransition(): readonly [
  pending: boolean,
  start: (run: () => Promise<EndRun | void>) => () => void,
] {
  const [, startOwn] = useTransition();
  const { patches: runs, hold, release } = usePatches<Run>();
  const [, render] = useState(0);
  const holdReveal = useRevealHold();
  const start = useCallback(
    (run: () => Promise<EndRun | void>): (() => void) => {
      const own: Run = {};
      const endNow = (): void => {
        own.over = true;
        render((count) => count + 1);
      };
      startOwn(async () => {
        hold(own);
        let over: boolean | "now" = true;
        try {
          const end = await run();
          if (end) over = end();
        } finally {
          if (over === "now" || (over && takesEventPath())) endNow();
          release(own);
        }
      });
      holdReveal();
      return endNow;
    },
    [startOwn, hold, release, holdReveal],
  );
  return [runs.some((run) => run.over !== true), start];
}
