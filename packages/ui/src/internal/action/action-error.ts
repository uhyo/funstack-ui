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

/** A string property of something an action threw; `undefined` if the read fails or finds none. */
function stringOf(thrown: unknown, key: "digest" | "name"): string | undefined {
  try {
    const value = (thrown as Partial<Record<typeof key, unknown>> | null | undefined)?.[key];
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined; // a throwing getter, a revoked proxy
  }
}

/**
 * Next.js navigates by throwing: `redirect()`, `notFound()`, `forbidden()`, `unauthorized()`, also
 * from a Server Function, whose promise then rejects. An Error Boundary of Next handles the error,
 * so it is no failure and must reach that boundary (conventions 2.4).
 *
 * The test is Next's internal format, not a public contract: these errors have a `digest` that
 * starts with `NEXT_` (`NEXT_REDIRECT;…`, `NEXT_HTTP_ERROR_FALLBACK;404`). `digest` alone says
 * nothing: React gives every redacted server error one. If Next changes the format, these errors
 * are reported as failures: a toast after a redirect, and no 404 page. An app can then rethrow
 * them in `onError` (`unstable_rethrow` of `next/navigation`) until this function is updated.
 *
 * vinext throws the same digests. In the client code of React Router and Waku, no action's promise
 * was found to reject for a navigation. TanStack Start's `notFound()` may, but it has no digest: the
 * app rethrows it in `onError`.
 */
function isNextControlFlow(error: unknown): boolean {
  return stringOf(error, "digest")?.startsWith("NEXT_") === true;
}

/**
 * The app cancelled the work (an aborted `fetch`, a navigation replaced by a newer one): rolled
 * back like a failure, and nothing to tell the user (conventions 2.4). A `TimeoutError` is a
 * failure.
 */
function isCancellation(error: unknown): boolean {
  return stringOf(error, "name") === "AbortError";
}

/**
 * The one route of a failed action (conventions 2.4), for the owners of a transition:
 * `useControllableAction`, `useActionTrigger`, `Form.Root`. The returned function (stable) passes
 * the error to the nearest provider's `onError`, or to `reportError` without a provider. An
 * `onError` that throws opts in to the Error Boundary: the throw is rethrown from this hook, so
 * from the owner's render, while the owner is `connected` (`useConnected`), and goes to
 * `reportError` otherwise. A navigation of Next.js takes that last route directly, and a
 * cancellation is not reported.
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
      const rethrow = (value: unknown): void => {
        if (connected.current) setThrown({ error: value });
        else reportDropped(value);
      };
      if (isNextControlFlow(error)) {
        rethrow(error);
        return;
      }
      if (isCancellation(error)) return;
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
      } catch (fromHandler) {
        rethrow(fromHandler);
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
