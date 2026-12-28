"use client";
import type { ReactNode } from "react";
import { ActionErrorContext } from "../internal/action/action-error.js";
import type { ActionErrorHandler } from "../internal/action/action-error.js";

/** #329 prototype. Props of `ActionErrorProvider`. */
export interface ActionErrorProviderProps {
  /**
   * Called once for every action below that throws or rejects, after the component rolled back.
   * Throw from it (`throw error`) to send the error to the nearest Error Boundary instead.
   */
  onError: ActionErrorHandler;
  children?: ReactNode;
}

/**
 * #329 prototype. The one place failed actions are reported to. A failed action rolls back
 * (a menu or dialog stays open, a text field keeps its text) and never reaches an Error
 * Boundary by itself.
 */
export function ActionErrorProvider({ onError, children }: ActionErrorProviderProps) {
  return <ActionErrorContext value={onError}>{children}</ActionErrorContext>;
}
