import { startTransition } from "react";

/**
 * #329 prototype. Opens React's async action scope and returns the function that closes it.
 *
 * While the scope is open, code that runs outside any transition (the consumer's action, called
 * in the event) may still set its own `useOptimistic` state and call `addTransitionType`: React
 * accepts both without a warning, and the optimistic value lasts until the scope closes (probed
 * on React 19.3.1, memo/architect/329-notes.md). Its `setState` calls are ordinary urgent
 * updates. The standalone `startTransition` schedules no update of its own, so nothing renders
 * for it.
 */
export function openActionScope(): () => void {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  startTransition(async () => {
    await gate;
  });
  return release;
}
