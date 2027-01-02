"use client";
import { Activity, startTransition, use, useCallback, useInsertionEffect, useReducer } from "react";
import type { ReactNode, RefObject } from "react";
import { RevealHoldContext } from "./reveal-hold.js";

/**
 * Content that stays mounted while it is hidden (`keepMounted`): an `<Activity>` that is shown
 * again at once, also while an action of a library part inside is pending (conventions 5.5, #372).
 */
export function KeptContent({
  visible,
  holdRef,
  children,
}: {
  readonly visible: boolean;
  /**
   * Gets the hold of this content alone, for an owner that hides it in an event with no transition
   * of its own. It covers the app's own actions inside too.
   */
  readonly holdRef?: RefObject<(() => void) | null>;
  readonly children: ReactNode;
}) {
  const holdOuter = use(RevealHoldContext);
  const [, update] = useReducer((count: number) => count + 1, 0);
  useInsertionEffect(() => {
    if (holdRef === undefined) return;
    holdRef.current = () => startTransition(update);
    return () => {
      holdRef.current = null;
    };
  }, [holdRef]);
  const hold = useCallback(() => {
    startTransition(update);
    holdOuter();
  }, [holdOuter]);
  return (
    <RevealHoldContext value={hold}>
      <Activity mode={visible ? "visible" : "hidden"}>{children}</Activity>
    </RevealHoldContext>
  );
}
