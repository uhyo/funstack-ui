"use client";
import { useEffect, useLayoutEffect, useState } from "react";
import type { RefObject } from "react";
import { useLatest } from "../use-latest.js";
import { isThenable } from "./is-thenable.js";
import { countPending } from "./pending-actions.js";

const isDev = process.env.NODE_ENV !== "production";

/** How long an act waits before the development warning (conventions 2.5 rule 11). */
const LONG_WAIT = 10_000;

/** How long a turn waits for the commit after the settle (conventions 2.5 rule 4). */
const LATE_COMMIT = 1_000;

/** Development only: the turns that came by `LATE_COMMIT`. */
let lateTurns = 0;

/**
 * Tests only: how many turns came by `LATE_COMMIT` since the last call. The teardown of every test
 * fails if there is one, so a row that provokes the fallback asserts its count with this.
 */
export function takeLateTurns(): number {
  const count = lateTurns;
  lateTurns = 0;
  return count;
}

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
  /** A call is running, or a turn is about to be given: an act made now waits. */
  readonly taken: () => boolean;
  /**
   * Runs `call`, which calls the action. The turn is taken until the promise it returned has settled
   * and the owner calls `pass`; when it returned none, or threw, the turn is passed here.
   */
  readonly during: <R>(call: () => R) => R;
  /**
   * The call that returned a promise is over. The next act gets its turn after the commit of an ordinary update made here,
   * so that its action is one of a render that has what this call set; at once when the owner's
   * effects are not connected, and after `LATE_COMMIT` when that commit does not come.
   */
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
   * The owner throws from its next render (an `onError` that throws, a redirect): it never commits
   * again. The acts that wait are still called, without waiting for a commit, and outside their
   * transitions: React shows no Error Boundary, and so does not navigate, while one is open.
   */
  readonly lost: () => void;
}

interface TurnsInternal extends Turns {
  /** The commit of the update `serial` is done. */
  readonly committed: (serial: number) => void;
  /** The owner's effects were disconnected: no commit will give the turn, and nobody is warned. */
  readonly disconnected: () => void;
}

function createTurns(
  connected: RefObject<boolean>,
  commit: (serial: number) => void,
  warn: () => void,
): TurnsInternal {
  const waiting: Waiting[] = [];
  let taken = false;
  /** The update whose commit gives the next turn; 0 for none. */
  let due = 0;
  let serial = 0;
  let lost = false;
  let late: ReturnType<typeof setTimeout> | undefined;
  const end = (act: Waiting, called: boolean): void => {
    clearTimeout(act.timer);
    act.end(called);
  };
  const give = (): void => {
    due = 0;
    clearTimeout(late);
    // `drop` clears `due` with the acts, so there is one.
    end(waiting.shift()!, true);
  };
  // React shows a render error only when no async action is pending, and the act that waits is one:
  // if a component throws in the commit that the turn waits for, neither would ever come. A render
  // that is only slow costs the act the newest closure, no more: its commit finds nothing due.
  const giveLate = (): void => {
    late = setTimeout(() => {
      // React holds commits back while a view transition runs.
      if (document.activeViewTransition) {
        giveLate();
        return;
      }
      if (isDev) lateTurns += 1;
      give();
    }, LATE_COMMIT);
  };
  const drop = (): void => {
    for (const act of waiting.splice(0)) end(act, false);
    if (due === 0) return;
    due = 0;
    clearTimeout(late);
    taken = false;
  };
  const pass = (): void => {
    if (waiting.length === 0) {
      taken = false;
      return;
    }
    if (lost || !connected.current) {
      give();
      return;
    }
    due = ++serial;
    commit(due);
    giveLate();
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
        // made itself waits: the update that brings its turn must not be made in the transition on
        // the stack, which that act would hold.
        if (!holds) {
          if (waiting.length > 0) queueMicrotask(pass);
          else taken = false;
        }
      }
    },
    pass,
    wait: (newest, dropped, alone) => {
      const release = countPending();
      if (newest) for (const act of waiting.splice(0)) end(act, false);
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
    committed: (at) => {
      if (due !== 0 && at >= due) give();
    },
    disconnected: () => {
      for (const act of waiting) clearTimeout(act.timer);
      // After the commit that disconnected them. StrictMode's re-run and a reveal connect them
      // again: the turn is given all the same, once.
      if (due !== 0) queueMicrotask(() => due !== 0 && give());
    },
  };
}

/**
 * The turns of an action prop. `connected`: `useConnected()` of the owner. `part` and `prop` name
 * the action in the development warning.
 */
export function useTurns(connected: RefObject<boolean>, part: string, prop: string): Turns {
  const [serial, setSerial] = useState(0);
  const names = useLatest({ part, prop });
  const [turns] = useState(() => {
    let warned = false;
    return createTurns(connected, setSerial, () => {
      if (!isDev || warned) return;
      warned = true;
      const { part, prop } = names.current;
      console.warn(
        `${part}: a call of \`${prop}\` has waited 10 seconds for its turn, because the promise ` +
          "that an earlier call returned has not settled. One call runs at a time: until it " +
          "settles, what the user does later is not passed to the action. If it never settles, " +
          "it is never saved: give the request a timeout.",
      );
    });
  });
  // A passive effect: the effects of the whole commit have run when the act continues (in a
  // microtask), the app's own "latest value" refs included.
  useEffect(() => turns.committed(serial), [turns, serial]);
  useLayoutEffect(() => turns.disconnected, [turns]);
  return turns;
}
