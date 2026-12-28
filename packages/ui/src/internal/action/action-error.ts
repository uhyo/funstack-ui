"use client";
import { createContext, use, useCallback, useState } from "react";
import type { RefObject } from "react";
import { adviseOnce } from "../dev-warn.js";
import { useLatest } from "../use-latest.js";
import { EventLogContext } from "./event-log.js";
import { isThenable } from "./is-thenable.js";
import { reportDropped } from "./report-dropped.js";

const isDev = process.env.NODE_ENV !== "production";

/** What `ActionErrorProvider`'s `onError` is told about the action that failed. */
export interface ActionErrorInfo {
  /**
   * The component whose action failed, as imported and without the part: `"Menu"` for a
   * `Menu.Item`, `"Form"` for a `Form.Root`.
   */
  readonly component: string;
  /** The `id`s of the `EventLogProvider`s above it, outermost first; empty without one. */
  readonly scope: readonly string[];
}

/** The type of `ActionErrorProvider`'s `onError`. */
export type ActionErrorHandler = (error: unknown, info: ActionErrorInfo) => void;

/**
 * One `ActionErrorProvider` (conventions 2.4.3). Its `onError` is read through a ref, so that a
 * new function changes no context value and the latest one gets an error that arrives late.
 */
export interface ActionErrorNode {
  readonly handler: RefObject<ActionErrorHandler>;
}

/** The nearest provider above an action's owner; `null` outside every provider. */
export const ActionErrorContext = createContext<ActionErrorNode | null>(null);

const NO_SCOPE: readonly string[] = Object.freeze([]);

/**
 * The one route of a failed action (conventions 2.4), for the owners of a transition:
 * `useControllableAction`, `useActionTrigger`, `Form.Root`. The returned function (stable) passes
 * the error to the nearest provider's `onError`, or to `reportError` without a provider. An
 * `onError` that throws opts in to the Error Boundary: the throw is rethrown from this hook, so
 * from the owner's render, while the owner is `connected` (`useConnected`), and goes to
 * `reportError` otherwise.
 *
 * Call it outside any transition scope (`outsideScope`), and never for `details.reject()` or
 * `details.keepDraft()`. `part` is the public part name (`"Menu.Item"`).
 */
export function useActionErrorReport(
  part: string,
  connected: RefObject<boolean>,
): (error: unknown) => void {
  const latest = useLatest({
    node: use(ActionErrorContext),
    scope: use(EventLogContext)?.scope ?? NO_SCOPE,
    part,
  });
  // Boxed: `onError` may throw anything, `null` included.
  const [thrown, setThrown] = useState<{ readonly error: unknown } | null>(null);
  if (thrown !== null) throw thrown.error;

  return useCallback(
    (error: unknown): void => {
      const { node, scope, part } = latest.current;
      if (node === null) {
        if (isDev) {
          adviseOnce(
            "action-error:no-provider",
            `${part}: an action failed and no \`ActionErrorProvider\` is rendered above it. The ` +
              "change was rolled back and the error was passed to `reportError`, but the user saw " +
              "no message. Render `<ActionErrorProvider onError={...}>` around the app and show " +
              "one there, or catch the error in the action and call `details.reject()`.",
          );
        }
        reportDropped(error);
        return;
      }
      let result: unknown;
      try {
        result = node.handler.current(error, { component: part.split(".")[0]!, scope });
      } catch (rethrown) {
        if (connected.current) setThrown({ error: rethrown });
        else reportDropped(rethrown);
        return;
      }
      if (isThenable(result)) result.then(undefined, reportDropped);
    },
    [latest, connected],
  );
}

/**
 * Runs `start`, which starts a transition with an async callback, and hands it a `later`: in the
 * callback's synchronous part it queues a function until `start` has returned, afterwards it
 * calls it at once. An action that throws synchronously is reported through it, so that `onError`
 * runs outside the transition scope, where a plain `setState` is urgent (conventions 2.4.3).
 */
export function outsideScope(start: (later: (run: () => void) => void) => void): void {
  let inScope = true;
  const queue: (() => void)[] = [];
  start((run) => {
    if (inScope) queue.push(run);
    else run();
  });
  inScope = false;
  for (const run of queue) run();
}
