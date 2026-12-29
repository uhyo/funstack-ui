"use client";
import { useState } from "react";
import { isThenable } from "./is-thenable.js";
import { countPending } from "./pending-actions.js";

const isDev = process.env.NODE_ENV !== "production";

/** How long an act waits before the development warning (conventions 2.5 rule 11). */
const LONG_WAIT = 10_000;

/** An act that waits for its turn. */
interface Waiting {
  /** Ends the wait: `true` for its turn, `false` when it was replaced or dropped. */
  readonly end: (called: boolean) => void;
  /** Ends its transition, not its wait: it is called outside one, at its turn (`lost`). */
  readonly leave: () => void;
  readonly timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * The turns of one action prop of one owner (conventions 2.5): while a call is unsettled the prop
 * is not called again, and the acts made meanwhile wait. Events and promise reactions only.
 */
export interface Turns {
  /** A call is running, or a turn has just been given: an act made now waits. */
  readonly taken: () => boolean;
  /**
   * Runs `call`, which calls the action. The turn is taken until the promise it returned has settled
   * and the owner calls `pass`; when it returned none, or threw, the turn is passed here.
   */
  readonly during: <R>(call: () => R) => R;
  /** The call that returned a promise is over, its report included: the next act gets its turn. */
  readonly pass: () => void;
  /**
   * Waits for a turn. `newest`: the acts that wait already are replaced. Resolves to `null` when
   * this act was replaced or dropped, else to a function to call right before the action: the act
   * counts as pending until then (conventions 2.3.1). `dropped` runs at once when it was replaced
   * or dropped. An owner that is `lost`: `null` now, and `alone` gets that function at the turn.
   */
  readonly wait: (
    newest: boolean,
    dropped: () => void,
    alone: (begin: () => void) => void,
  ) => Promise<(() => void) | null>;
  /** Drops every act that waits: a fact is newer (conventions 2.5 rule 9). */
  readonly drop: () => void;
  /**
   * The owner throws from its next render (an `onError` that throws, a redirect). The acts that wait
   * leave their transitions: React shows no Error Boundary, and so does not navigate, while one is
   * open, and theirs would be open until the last call has settled.
   */
  readonly lost: () => void;
}

function createTurns(part: string, prop: string): Turns {
  const waiting: Waiting[] = [];
  let taken = false;
  let lost = false;
  let warned = false;
  const warn = (): void => {
    if (warned) return;
    warned = true;
    console.warn(
      `${part}: a call of \`${prop}\` has waited 10 seconds for its turn, because the promise ` +
        "that an earlier call returned has not settled. One call runs at a time: until it " +
        "settles, what the user does later is not passed to the action. If it never settles, " +
        "it is never saved: give the request a timeout.",
    );
  };
  const end = (act: Waiting, called: boolean): void => {
    clearTimeout(act.timer);
    act.end(called);
  };
  const drop = (): void => {
    for (const act of waiting.splice(0)) end(act, false);
  };
  const pass = (): void => {
    const next = waiting.shift();
    taken = next !== undefined;
    if (next !== undefined) end(next, true);
  };
  return {
    taken: () => taken,
    during: (call) => {
      let holds = false;
      taken = true;
      try {
        const result = call();
        holds = isThenable(result);
        return result;
      } finally {
        // A synchronous action makes nothing wait, not even in the same task. Only an act that it
        // made itself waits, until this call's own write or report is done.
        if (!holds) {
          if (waiting.length > 0) queueMicrotask(pass);
          else taken = false;
        }
      }
    },
    pass,
    wait: (newest, dropped, alone) => {
      const release = countPending();
      if (newest) drop();
      return new Promise((resolve) => {
        let left = lost;
        const leave = (): void => {
          left = true;
          resolve(null);
        };
        if (left) leave();
        waiting.push({
          end: (called) => {
            if (!called) {
              release();
              dropped();
            }
            if (called && left) alone(release);
            else resolve(called ? release : null);
          },
          leave,
          timer: isDev ? setTimeout(warn, LONG_WAIT) : undefined,
        });
      });
    },
    drop,
    lost: () => {
      lost = true;
      for (const act of waiting) act.leave();
    },
  };
}

/** The turns of an action prop. `part` and `prop` name the action in the development warning. */
export function useTurns(part: string, prop: string): Turns {
  return useState(() => createTurns(part, prop))[0];
}
