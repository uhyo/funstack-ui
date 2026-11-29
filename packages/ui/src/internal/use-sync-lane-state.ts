"use client";
import { useInsertionEffect, useReducer, useState, useSyncExternalStore } from "react";
import { flushSyncOutsideViewTransition } from "./flush-sync.js";

/**
 * Writes the state. `outsideReact`: the document of the native callback (an observer, a native
 * listener) the write is made from; `undefined` from a React effect or event handler.
 */
export type SyncLaneSetter<T> = (next: T, outsideReact?: Document) => void;

interface Store<T> {
  value: T;
  readonly listeners: Set<() => void>;
  /** The owner's re-render, for a write while nothing is subscribed yet. */
  rerender: () => void;
  readonly attach: (rerender: () => void) => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly get: () => T;
  readonly set: SyncLaneSetter<T>;
}

function createStore<T>(initial: T): Store<T> {
  const store: Store<T> = {
    value: initial,
    listeners: new Set(),
    rerender: () => {},
    attach: (rerender) => {
      store.rerender = rerender;
    },
    subscribe: (listener) => {
      store.listeners.add(listener);
      return () => {
        store.listeners.delete(listener);
      };
    },
    get: () => store.value,
    set: (next, outsideReact) => {
      if (Object.is(store.value, next)) return;
      store.value = next;
      if (store.listeners.size > 0) {
        for (const listener of store.listeners) listener();
      } else if (outsideReact !== undefined) {
        flushSyncOutsideViewTransition(store.rerender, outsideReact);
      } else {
        store.rerender();
      }
    },
  };
  return store;
}

/**
 * State whose writes render in React's sync lane from any context (design/placement.md 13.2,
 * "Write"; #227). React renders an external store's change in the sync lane
 * (`useSyncExternalStore`) and schedules that render in a microtask, so a write in a
 * `ResizeObserver` or `toggle` callback commits before the frame paints, as `flushSync` did. Unlike
 * `flushSync` it never makes React skip a view transition that is preparing: React holds sync
 * work while a transition's commit is pending and runs it right after.
 *
 * The one gap is a fresh mount: the store is subscribed in the owner's passive effects, which a
 * transition's commit runs after a paint. A write before that re-renders the owner instead: as is
 * from a React effect (sync there), with `flushSyncOutsideViewTransition` from a native callback
 * (`outsideReact`). The setter is stable and skips a value that is `Object.is` the current one;
 * the server snapshot is the initial value.
 */
export function useSyncLaneState<T>(initial: T): readonly [T, SyncLaneSetter<T>] {
  const [store] = useState(() => createStore(initial));
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  // Before any layout effect or observer callback of the commit can write.
  useInsertionEffect(() => {
    store.attach(rerender);
  }, [store, rerender]);
  const value = useSyncExternalStore(store.subscribe, store.get, store.get);
  return [value, store.set];
}
