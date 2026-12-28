"use client";
import { useRef, useState, useTransition } from "react";
import { useActionErrorReport } from "./action-error.js";
import {
  afterScope,
  noteEventPath,
  openActionScope,
  runOnEventPath,
  startInScope,
  takesEventPath,
} from "./action-scope.js";
import { failureOf } from "./call-action.js";
import { isThenable } from "./is-thenable.js";
import { useConnected } from "./use-connected.js";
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
}

export interface ActionTrigger {
  /** A run started through this hook is in flight (the part's own transition). */
  readonly pending: boolean;
  /**
   * A promise that `work` returned is unsettled: the rendered form of the guard, for
   * `aria-disabled` (conventions 2.5.1). An urgent state, so it does not wait for a held commit.
   */
  readonly awaiting: boolean;
  /**
   * Runs `work` inside the part's own transition, or, while another action is pending, in the event
   * (conventions 2.3, 2.3.1), and, once it resolves, `then` (a Close part's close, a menu item's
   * close). On the event path a `work` that returns no promise starts no transition and `then` runs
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
  const { part, consumer, openGeneration, ignoreWhilePending = false } = options;

  const [pending, startOwnTransition] = useTransition();
  const latest = useRef(0);
  // Runs whose work has not settled yet, a synchronous one's included (it settles a microtask
  // later): the burst that `resolvedThen` waits for.
  const inFlight = useRef(0);
  // The guard: promises returned by `work` that are unsettled. Updated synchronously, so a second
  // activation in the same task (every rendered value is still stale) is seen (conventions 2.5.1).
  const unsettled = useRef(0);
  const [awaiting, setAwaiting] = useState(false);
  const report = useActionErrorReport(part, useConnected());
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
  const ignoresNow = () => ignoreWhilePending && unsettled.current > 0;

  const run = (work: () => unknown, then?: () => void, own?: () => void): boolean => {
    if (ignoresNow()) return false;
    inFlight.current++;
    const id = ++latest.current;
    // The open this run belongs to (design/components/popover.md 3.4): if the
    // user dismisses and re-opens while the action runs, its close must not close the new open.
    const generation = openGeneration?.();
    resolvedThen.current = null;
    const failed = (error: unknown): void => {
      // `then` does not run; `details.reject()` is no failure to report (2.4, 2.4.1).
      const failure = failureOf(error);
      if (failure !== null) afterScope(() => report(failure.error));
      settled();
    };
    const resolved = (): void => {
      if (id === latest.current && then !== undefined) {
        resolvedThen.current = () => {
          if (openGeneration !== undefined && openGeneration() !== generation) return;
          then();
        };
      }
      settled();
    };

    // The event path (conventions 2.3): something is pending that would hold a transition.
    let called: { readonly result: PromiseLike<unknown> } | null = null;
    if ((consumer === undefined || consumer.action !== undefined) && takesEventPath()) {
      noteEventPath(part, prop);
      const close = openActionScope();
      const result = runOnEventPath((): PromiseLike<unknown> | undefined => {
        let result: unknown;
        try {
          result = work();
        } catch (error) {
          close();
          failed(error);
          return undefined;
        }
        if (isThenable(result)) return result;
        close();
        resolved();
        return undefined;
      });
      if (result === undefined) return true;
      void result.then(close, close);
      called = { result };
    }

    const attempt = async (): Promise<void> => {
      own?.();
      try {
        const result = called === null ? work() : called.result;
        if (isThenable(result)) {
          unsettled.current++;
          afterScope(() => setAwaiting(true));
          try {
            await result;
          } finally {
            // After an `await`, so outside the transition scope: an ordinary update.
            if (--unsettled.current === 0) setAwaiting(false);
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
    startInScope(() => startOwnTransition(attempt));
    return true;
  };

  return { pending, awaiting, run, ignoresNow };
}
