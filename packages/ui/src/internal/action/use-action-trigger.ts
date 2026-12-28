"use client";
import { useRef, useTransition } from "react";
import { isHandledRejection, isThenable, refusalCause } from "./call-action.js";
import { openActionScope } from "./action-scope.js";
import { runsInTransition, useTransitionBusy } from "./proto-mode.js";
import { useActionErrorReport } from "./action-error.js";
import { useConnected } from "./use-connected.js";

export interface ActionTriggerOptions {
  /**
   * Open generation of the overlay a `then` belongs to: `then` is skipped when a newer open of
   * the overlay started after the run began.
   */
  readonly openGeneration?: (() => number) | undefined;
  /**
   * Ignore `run` while a run is in flight (conventions 2.5.1): `run` returns `false` and starts
   * nothing. In flight means the hook's synchronous in-flight counter is non-zero (it also sees
   * two activations in one task, before React re-rendered); the last render's `pending` is not
   * consulted, so a click in a settled-but-held commit window runs. Default `false`: runs
   * overlap, as with React's own `useTransition`. A pure trigger passes
   * `(whilePending ?? <its default>) === "ignore"`, read per render (#146), through
   * `usePureTrigger`.
   */
  readonly ignoreWhilePending?: boolean | undefined;
  /** #329: the part's name, for the error report. */
  readonly part?: string | undefined;
  /** #329: runs inside the transition of a run whose work returned a promise (transition types). */
  readonly onAwait?: (() => void) | undefined;
}

export interface ActionTrigger {
  /** A run started through this hook is in flight (the part's own transition). */
  readonly pending: boolean;
  /**
   * Runs `work` inside the part's own transition and, once it resolves, `then` (still inside the
   * transition: a Close part's close, a menu item's close). `work` calls a consumer's action
   * through `callAction`, so an action that called `details.reject()` counts as rejected: `then`
   * is skipped and nothing reaches a boundary or `reportError` (conventions 2.4.1). With overlapping runs, `then` runs
   * once, when the last run in flight settles, and only if the latest run resolved: it is the
   * latest run's `then` (conventions 2.5.1). A rejection skips `then` and reaches
   * the nearest Error Boundary above the part; a run that a later run superseded, or any run
   * once the part unmounted or was hidden by `<Activity>`, passes its rejection to `reportError`
   * instead (conventions 2.4). With
   * `openGeneration`, `then` is skipped when a newer open of the overlay started after the run
   * began. Returns `false` when the run was ignored (a run is in flight and `ignoreWhilePending`
   * is on), so the part can
   * `preventDefault()` the activation, and `true` otherwise.
   */
  readonly run: (work: () => unknown, then?: () => void) => boolean;
  /**
   * Whether `run` would ignore a run now: `ignoreWhilePending` and a run in flight. Read at the
   * click (the synchronous counter, not the rendered `pending`), it is the pure trigger's
   * `unavailable` while pending (conventions 2.5.1, 3.6.2).
   */
  readonly ignoresNow: () => boolean;
}

/**
 * The transition of a pure-trigger part: an `action` with no state of its own (`Button`,
 * `Dialog.Close`, `Popover.Close`, `Menu.Item`, `Toast.Action`; conventions 3.4), and the steps
 * of the continuous controls (`Slider`, `NumberField`). A second `run` while one is in flight is
 * ignored only with `ignoreWhilePending` (a part whose `whilePending` is `"ignore"`, conventions
 * 2.5.1).
 *
 * Without it (`whilePending="run"`, the steps) runs overlap, and the hook handles superseded
 * rejections as `useControllableAction` does: React keeps only the newest
 * thenable per `useTransition`, so the rejection of a run that a later run superseded reaches no
 * boundary. The hook passes it to `reportError` (`reportDropped`); the latest run's rejection
 * is rethrown inside the transition and reaches the boundary. In both modes, a latest rejection
 * that arrives after the part unmounted or was hidden by `<Activity>` is reported too (conventions
 * 2.4): React would route it only through a render of the part.
 */
export function useActionTrigger(options: ActionTriggerOptions = {}): ActionTrigger {
  const { openGeneration, ignoreWhilePending = false, onAwait } = options;
  const report = useActionErrorReport(options.part ?? "A part");

  const [pending, startOwnTransition] = useTransition();
  const markTransitionBusy = useTransitionBusy(pending);
  const latest = useRef(0);
  // Runs whose work has not settled yet. Updated synchronously, so a second activation in the
  // same task (React's `pending` is still the stale render value) is seen (conventions 2.5).
  const inFlight = useRef(0);
  const connected = useConnected();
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

  const run = (work: () => unknown, then?: () => void): boolean => {
    // The own counter only, not the rendered `pending` (design/components/button.md 5.2): after
    // the work settled, a commit held by entanglement must not drop a new activation.
    if (ignoreWhilePending && inFlight.current > 0) return false;
    const generation = openGeneration?.();
    const guarded =
      then === undefined
        ? undefined
        : () => {
            if (openGeneration !== undefined && openGeneration() !== generation) return;
            then();
          };
    const failed = (error: unknown): void => {
      const cause = refusalCause(error);
      if (cause !== undefined) report(cause.error);
      else if (!isHandledRejection(error)) report(error);
    };
    if (runsInTransition()) {
      markTransitionBusy();
      // Option (a) of the prototype: the work runs inside the transition, as in beta.26.
      inFlight.current++;
      const id = ++latest.current;
      resolvedThen.current = null;
      startOwnTransition(async () => {
        onAwait?.();
        try {
          await work();
        } catch (error) {
          failed(error);
          settled();
          return;
        }
        if (id === latest.current && guarded !== undefined) resolvedThen.current = guarded;
        settled();
      });
      return true;
    }
    // #329 (b): the work (the consumer's action) is called here, in the event, outside any
    // transition, inside an open scope (action-scope.ts).
    const release = openActionScope();
    let result: unknown;
    try {
      result = work();
    } catch (error) {
      release();
      failed(error);
      return true;
    }
    if (!isThenable(result)) {
      // No promise: nothing to await, nothing pending. The continuation runs in the event.
      release();
      latest.current++;
      resolvedThen.current = null;
      guarded?.();
      return true;
    }
    const promise = Promise.resolve(result);
    promise.then(release, release);
    inFlight.current++;
    const id = ++latest.current;
    resolvedThen.current = null;
    startOwnTransition(async () => {
      onAwait?.();
      try {
        await promise;
      } catch (error) {
        // #329: rolled back (no continuation) and reported; never a boundary by itself.
        failed(error);
        settled();
        return;
      }
      if (id === latest.current && guarded !== undefined) resolvedThen.current = guarded;
      settled();
    });
    return true;
  };

  const ignoresNow = () => ignoreWhilePending && inFlight.current > 0;

  return { pending, run, ignoresNow };
}
