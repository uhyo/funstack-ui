"use client";
import { useState, useSyncExternalStore } from "react";

interface Counter {
  readonly subscribe: (listener: () => void) => () => void;
  readonly get: () => number;
  readonly bump: () => void;
}

function createCounter(): Counter {
  const listeners = new Set<() => void>();
  let count = 0;
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => count,
    bump: () => {
      count += 1;
      for (const listener of listeners) listener();
    },
  };
}

/**
 * Returns a stable function that renders the owner again before the next task. A `setState` made when
 * a promise settles is rendered in a task of React's own, and a press that comes before it would act
 * on what has just been undone. React renders the update of an external store in a microtask, and
 * with it every urgent update made by then.
 */
export function useUndoRender(): () => void {
  const [counter] = useState(createCounter);
  useSyncExternalStore(counter.subscribe, counter.get, counter.get);
  return counter.bump;
}
