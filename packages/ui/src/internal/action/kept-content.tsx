"use client";
import { Activity, startTransition, use, useCallback, useReducer } from "react";
import type { ReactNode } from "react";
import { RevealHoldContext } from "./reveal-hold.js";

/**
 * Content that stays mounted while it is hidden (`keepMounted`): an `<Activity>` that is shown
 * again at once, also while an action of a library part inside is pending (conventions 5.5, #372).
 */
export function KeptContent({
  visible,
  children,
}: {
  readonly visible: boolean;
  readonly children: ReactNode;
}) {
  const holdOuter = use(RevealHoldContext);
  const [, update] = useReducer((count: number) => count + 1, 0);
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
