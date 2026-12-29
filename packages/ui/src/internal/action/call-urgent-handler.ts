import { isThenable } from "./is-thenable.js";
import { reportDropped } from "./report-dropped.js";

/**
 * Calls an `on*` handler under the rule every handler the library defines follows (conventions
 * 2.1): synchronously, in the caller's event, not awaited and with no pending state. A
 * synchronous throw is caught and passed to `reportError`, so the library's own bookkeeping after
 * the call still runs; a returned thenable gets a rejection handler that passes the reason to
 * `reportError`. Nothing reaches an Error Boundary, and a returned promise is never a warning.
 * Used by `onOpenChange` (the overlay Roots), a toast's `onClose` and Combobox's
 * `onInputValueChange`. A missing handler is a no-op.
 *
 * Returns a promise that resolves when the returned thenable has settled (a rejection is reported
 * by then), else `undefined`. Only the overlay Roots read it: a controlled popup is not shown again
 * before its parent has answered a dismissal (conventions 3.9.4).
 *
 * Directive-free: no client-only API (`report-dropped.ts` is directive-free too).
 */
export function callUrgentHandler<Args extends readonly unknown[]>(
  handler: ((...args: Args) => unknown) | undefined,
  ...args: Args
): Promise<unknown> | undefined {
  if (handler === undefined) return undefined;
  let result: unknown;
  try {
    result = handler(...args);
  } catch (error) {
    reportDropped(error);
    return undefined;
  }
  return isThenable(result) ? Promise.resolve(result).then(undefined, reportDropped) : undefined;
}
