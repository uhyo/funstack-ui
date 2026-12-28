"use client";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { ActionErrorContext } from "../internal/action/action-error.js";
import type { ActionErrorHandler, ActionErrorNode } from "../internal/action/action-error.js";
import { useLatest } from "../internal/use-latest.js";

/** Props of `ActionErrorProvider` (conventions 2.4.3). */
export interface ActionErrorProviderProps {
  /**
   * Called once for every action below this provider that threw or rejected, with what was thrown
   * and which component it was. The component has rolled the change back and stays on screen;
   * show the user a message here (a toast). Called outside any Transition, so a plain `setState`
   * works. Not called for `details.reject()` and `details.keepDraft()` (the action handled its
   * failure), for an `AbortError` (the action was cancelled), for `redirect()` and `notFound()` of
   * Next.js, nor for an `on*` handler.
   *
   * Throw from it (`throw error`) to show the nearest Error Boundary above the component instead.
   * A returned promise is not awaited; its rejection goes to `reportError`. The function need
   * not be stable.
   */
  onError: ActionErrorHandler;
  children?: ReactNode;
}

/**
 * Where a failed action goes (conventions 2.4.3): render one around the app. Only the nearest
 * provider above a component is called, so an inner one replaces the outer one for its part of the
 * page. Without any, the error goes to `reportError` and the user sees no message. No DOM.
 *
 * @see https://ui.funstack.work/concepts/action-errors
 */
export function ActionErrorProvider({ onError, children }: ActionErrorProviderProps) {
  const handler = useLatest(onError);
  const node = useMemo<ActionErrorNode>(() => ({ handler }), [handler]);
  return <ActionErrorContext value={node}>{children}</ActionErrorContext>;
}

ActionErrorProvider.displayName = "ActionErrorProvider";
