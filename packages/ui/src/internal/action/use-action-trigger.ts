"use client";
import { useRef, useState } from "react";
import { useActionErrorReport } from "./action-error.js";
import {
  afterScope,
  callInTransition,
  noteEventPath,
  openActionScope,
  runOnEventPath,
  startInScope,
  takesEventPath,
} from "./action-scope.js";
import type { Turns } from "./use-turns.js";
import { failureOf } from "./call-action.js";
import { isThenable } from "./is-thenable.js";
import { useConnected } from "./use-connected.js";
import { useOwnTransition } from "./use-own-transition.js";
import { useDispatchCheck } from "./use-dispatch-check.js";

export interface ActionTriggerOptions {
  /** The public part name (`"Menu.Item"`), for the error report (conventions 2.4.3). */
  readonly part: string;
  /** The consumer's action prop, for the development messages: its name and what was passed. */
  readonly consumer?: { readonly prop: string; readonly action: unknown } | undefined;
  /**
   * Open generation of the overlay a `then` belongs to: `then` is skipped when a newer open of
   * the overlay started after the run began.
   */
  readonly openGeneration?: (() => number) | undefined;
  /**
   * Ignore `run` while a promise that an earlier run's `work` returned is unsettled (conventions
   * 2.5.1): `run` returns `false` and starts nothing. Judged by a synchronous counter of those
   * promises (it also sees two activations in one task, before React re-rendered), never by the
   * rendered `pending`: a synchronous `work` is never waited for, and a click after the promise
   * settled runs, also while the commit is held. Default `false`: runs overlap, as with React's
   * own `useTransition`. A pure trigger passes it through `usePureTrigger`.
   */
  readonly ignoreWhilePending?: boolean | undefined;
  /**
   * What the part acts on now, for a part that serves many targets (an item of a context menu,
   * design/components/menu.md 2.3 rule 5): only an unsettled run for the same target ignores.
   * `undefined`: every unsettled run does.
   */
  readonly target?: number | undefined;
  /**
   * One call at a time (conventions 2.5): the owner's `useTurns`. `"newest"`: a run replaces the one
   * that waits, whose `work` is never called (the steps). `"all"`: every run waits for its turn, in
   * order (TagGroup's removals). `work` is called at the turn, with the action of the act. Absent
   * for a pure trigger, which ignores or overlaps.
   */
  readonly turns?: { readonly of: Turns; readonly keep: "newest" | "all" } | undefined;
}

export interface ActionTrigger {
  /** A run started through this hook is in flight (the part's own transition). */
  readonly pending: boolean;
  /**
   * A promise that `work` returned (for this `target`) is unsettled: the rendered form of the
   * guard, for `aria-disabled` (conventions 2.5.1). An urgent state, so it does not wait for a held commit.
   */
  readonly awaiting: boolean;
  /**
   * Runs `work` inside the part's own transition, or, while another action is pending, in the event
   * (conventions 2.3, 2.3.1), and, once it resolves, `then` (a Close part's close). On the event path a `work` that returns no promise starts no transition and `then` runs
   * in the event. `own` runs inside the part's own transition whenever there is one: its transition
   * types and optimistic updates. `work` calls a consumer's action
   * through `callAction`, so an action that called `details.reject()` counts as rejected: `then`
   * is skipped and nothing is reported (conventions 2.4.1). With overlapping runs, `then` runs
   * once, when the last run in flight settles, and only if the latest run resolved: it is the
   * latest run's `then` (conventions 2.5.1). A rejection skips `then` and is reported, whichever
   * run it was and also once the part has gone (conventions 2.4). With `openGeneration`, `then` is skipped when a newer open of the overlay started after the run
   * began. Returns `false` when the run was ignored (`ignoreWhilePending`), so the part can
   * `preventDefault()` the activation, and `true` otherwise. `work` returns a promise only when
   * the consumer's action did: an `async` wrapper would make every action one to wait for.
   */
  readonly run: (work: () => unknown, then?: () => void, own?: () => void) => boolean;
  /**
   * Whether `run` would ignore a run now: `ignoreWhilePending` and an unsettled promise. Read at
   * the click (the synchronous counter, not a rendered state), it is the pure trigger's
   * `unavailable` while pending (conventions 2.5.1, 3.6.2).
   */
  readonly ignoresNow: () => boolean;
}

/** The `target` of each unsettled run. */
type Targets = readonly (number | undefined)[];
const NO_TARGETS: Targets = [];

/**
 * The transition of a pure-trigger part: an `action` with no state of its own (`Button`,
 * `Dialog.Close`, `Popover.Close`, `Menu.Item`, `Toast.Action`; conventions 3.4), and the steps
 * of the continuous controls (`Slider`, `NumberField`). A second `run` while the promise of one is
 * unsettled is ignored only with `ignoreWhilePending` (a part whose `whilePending` is `"ignore"`,
 * the default of every pure trigger, conventions 2.5.1).
 *
 * Without it (`whilePending="run"`, the steps) runs overlap. Every run that fails is reported
 * once, as it fails (`useActionErrorReport`, conventions 2.4), and the transition itself
 * resolves: no rejection reaches React.
 */
export function useActionTrigger(options: ActionTriggerOptions): ActionTrigger {
  const { part, consumer, openGeneration, ignoreWhilePending = false, target, turns } = options;

  const [pending, startOwnTransition] = useOwnTransition();
  const latest = useRef(0);
  // Runs whose work has not settled yet, a synchronous one's included (it settles a microtask
  // later): the burst that `resolvedThen` waits for.
  const inFlight = useRef(0);
  // The guard: the targets of the promises returned by `work` that are unsettled. Updated synchronously, so a second
  // activation in the same task (every rendered value is still stale) is seen (conventions 2.5.1).
  const unsettled = useRef<Targets>(NO_TARGETS);
  const [awaited, setAwaited] = useState<Targets>(NO_TARGETS);
  const holds = (targets: Targets): boolean =>
    target === undefined ? targets.length > 0 : targets.includes(target);
  const awaiting = holds(awaited);
  const reportError = useActionErrorReport(part, useConnected());
  const report = (error: unknown): void => {
    if (reportError(error)) turns?.of.lost();
  };
  const prop = consumer?.prop ?? "action";
  useDispatchCheck(part, prop, consumer?.action);
  // The latest run's continuation once it resolved, waiting for the other runs in flight to
  // settle. Cleared by every new run: only the latest run's outcome decides (conventions 2.5.1).
  const resolvedThen = useRef<(() => void) | null>(null);

  // A run settled. When it was the last in flight, the latest run's continuation runs if that
  // run resolved; a rejected latest run (or a newer run since) left nothing to run.
  const settled = () => {
    inFlight.current--;
    if (inFlight.current > 0) return;
    const continuation = resolvedThen.current;
    resolvedThen.current = null;
    continuation?.();
  };

  // The own counter only, not the rendered `pending` (design/components/button.md 5.2): after the
  // promise settled, a commit held by entanglement must not drop a new activation.
  const ignoresNow = () => ignoreWhilePending && holds(unsettled.current);

  const run = (work: () => unknown, then?: () => void, own?: () => void): boolean => {
    if (ignoresNow()) return false;
    inFlight.current++;
    const id = ++latest.current;
    // The open this run belongs to (design/components/popover.md 3.4): if the
    // user dismisses and re-opens while the action runs, its close must not close the new open.
    const generation = openGeneration?.();
    resolvedThen.current = null;
    /** The call returned a promise: the turn is passed when that has settled. */
    let takesTurn = false;
    /** The run is over: the next one gets its turn, after this one's report. */
    const over = (): void => {
      settled();
      if (takesTurn) turns?.of.pass();
    };
    const failed = (error: unknown): void => {
      // `then` does not run; `details.reject()` is no failure to report (2.4, 2.4.1).
      const failure = failureOf(error);
      if (failure !== null) afterScope(() => report(failure.error));
      over();
    };
    const resolved = (): void => {
      if (id === latest.current && then !== undefined) {
        resolvedThen.current = () => {
          if (openGeneration !== undefined && openGeneration() !== generation) return;
          then();
        };
      }
      over();
    };

    /** The action's call. With `turns`, the next one waits until its promise has settled. */
    const call = (): unknown => {
      if (turns === undefined) return work();
      const result = turns.of.during(work);
      takesTurn = isThenable(result);
      return result;
    };
    /**
     * The event path (conventions 2.3): something is pending that would hold a transition. Returns
     * the promise to wait for; `undefined`: all is done.
     */
    const callInEvent = (): PromiseLike<unknown> | undefined => {
      noteEventPath(part, prop);
      return runOnEventPath(() => {
        let result: unknown;
        try {
          result = call();
        } catch (error) {
          failed(error);
          return undefined;
        }
        if (isThenable(result)) return result;
        resolved();
        return undefined;
      });
    };

    const waits = turns?.of.taken() === true;
    let called: PromiseLike<unknown> | undefined;
    if (!waits && (consumer === undefined || consumer.action !== undefined) && takesEventPath()) {
      const close = openActionScope();
      called = callInEvent();
      if (called === undefined) {
        close();
        return true;
      }
      void called.then(close, close);
    }

    const turn = waits
      ? turns.of.wait(turns.keep === "newest", settled, (begin) => void act(begin))
      : undefined;

    /**
     * The call, unless it was made in the event, and what follows it. `begin`: it is the turn of a
     * run that waited.
     */
    const act = async (begin?: () => void): Promise<void> => {
      try {
        let result: unknown = called;
        if (begin !== undefined) {
          begin();
          if (takesEventPath()) {
            result = callInEvent();
            if (result === undefined) return;
          } else {
            result = callInTransition(call);
          }
        } else if (called === undefined) {
          result = call();
        }
        if (isThenable(result)) {
          unsettled.current = [...unsettled.current, target];
          afterScope(() => setAwaited(unsettled.current));
          try {
            await result;
          } finally {
            // After an `await`, so outside the transition scope: an ordinary update.
            const left = [...unsettled.current];
            left.splice(left.indexOf(target), 1);
            unsettled.current = left.length === 0 ? NO_TARGETS : left;
            setAwaited(unsettled.current);
          }
        } else {
          await undefined;
        }
      } catch (error) {
        failed(error);
        return;
      }
      resolved();
    };
    const attempt = async (): Promise<void> => {
      own?.();
      if (turn === undefined) return act();
      const begin = await turn;
      // `null`: replaced by a newer run, or called without this transition.
      if (begin !== null) await act(begin);
    };
    startInScope(() => startOwnTransition(attempt));
    return true;
  };

  return { pending, awaiting, run, ignoresNow };
}
