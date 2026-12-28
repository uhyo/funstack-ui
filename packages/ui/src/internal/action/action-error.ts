"use client";
import { createContext, use, useCallback, useState } from "react";
import { reportDropped } from "./report-dropped.js";
import { useLatest } from "../use-latest.js";

/** #329 prototype: what the app-level handler is told about a failed action. */
export interface ActionErrorInfo {
  /** The part whose action failed, as imported: `"Toggle"`, `"Menu.Item"`, `"Form.Root"`. */
  readonly component: string;
}

/** #329 prototype: the app-level handler of failed actions. Throw from it to reach an Error Boundary. */
export type ActionErrorHandler = (error: unknown, info: ActionErrorInfo) => void;

export const ActionErrorContext = createContext<ActionErrorHandler | null>(null);

let hinted = false;

/**
 * #329 prototype: where a rejected action goes. The nearest `ActionErrorProvider`'s `onError`;
 * without one the global `reportError`. An error the handler throws is rethrown from the
 * component's render, so it reaches the nearest Error Boundary: that is the opt-in.
 */
export function useActionErrorReport(component: string): (error: unknown) => void {
  const handler = use(ActionErrorContext);
  const latest = useLatest({ handler, component });
  const [crash, setCrash] = useState<{ readonly error: unknown } | null>(null);
  if (crash !== null) throw crash.error;
  return useCallback(
    (error: unknown): void => {
      const { handler, component } = latest.current;
      if (handler === null) {
        if (process.env.NODE_ENV !== "production" && !hinted) {
          hinted = true;
          console.warn(
            `${component}: an action failed. The change was rolled back and the error was ` +
              "passed to `reportError`. To tell the user, wrap the app in " +
              "`<ActionErrorProvider onError={(error) => toast(...)}>`.",
          );
        }
        reportDropped(error);
        return;
      }
      try {
        handler(error, { component });
      } catch (thrown) {
        setCrash({ error: thrown });
      }
    },
    [latest],
  );
}
