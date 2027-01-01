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
 * holds that for another action.
 */
export type EndRun = () => boolean;

/**
 * `useTransition` for an async function whose pending state is about its own work (conventions 2.3
 * item 5). It lasts until the commit of what the function wrote, never a commit less (`usePatches`),
 * and not until another pending action ends, for which React would hold that commit.
 *
 * `start` returns a function that ends the pending state of a run whose `EndRun` returned `false`,
 * if React holds its transition for another action: the run has lost its meaning.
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
        if (!takesEventPath()) return;
        own.over = true;
        render((count) => count + 1);
      };
      startOwn(async () => {
        hold(own);
        let waits = false;
        try {
          const end = await run();
          waits = end?.() === false;
        } finally {
          if (!waits) endNow();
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
