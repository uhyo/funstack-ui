"use client";
import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { resolveStateValue } from "../render-element.js";
import type { StateValue } from "../types.js";

/**
 * The state of one collection Root that its parts read by subscription (design/collection.md
 * 17.11): a mirror of what the Root rendered, written in the Root's layout effect. A flat object
 * of fields compared with `Object.is`.
 */
export interface CollectionStore<S extends object> {
  /** The current value. */
  readonly get: () => S;
  /**
   * The value of the Root's first render: the server snapshot of every subscriber, so the server
   * render, the hydration and a boundary that hydrates late all start from it (17.11 rule 4).
   */
  readonly initial: S;
  readonly subscribe: (listener: () => void) => () => void;
  /** Replaces the value when a field changed, and notifies every listener. */
  readonly set: (next: S) => void;
}

function sameFields<S extends object>(a: S, b: S): boolean {
  for (const key in a) {
    if (!Object.is(a[key], b[key])) return false;
  }
  return true;
}

export function createCollectionStore<S extends object>(initial: S): CollectionStore<S> {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    initial,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (next) => {
      if (sameFields(current, next)) return;
      current = next;
      for (const listener of listeners) listener();
    },
  };
}

/**
 * The Root's side (17.11 rule 3): a store whose first value is `state` as the first render saw
 * it, and a layout effect that publishes `state` after every commit of the Root. The store is
 * never written during render; nothing becomes urgent that was not (the Root's state is still its
 * `useOptimistic` / `useTransition` / committed values, and a rejected action rolls back through
 * its next commit). Stable for the Root's lifetime.
 */
export function useCollectionStoreMirror<S extends object>(state: S): CollectionStore<S> {
  const [store] = useState(() => createCollectionStore(state));
  // Every commit: `set` compares the fields, and notifies only when one changed.
  useLayoutEffect(() => {
    store.set(state);
  });
  return store;
}

/**
 * A part's side (17.11 rule 4): the part's own value from the store, as a primitive, so a change
 * renders the parts whose answer changed and no other. A subscriber shows a change one
 * synchronous render after the Root's commit, before paint (rule 5).
 */
export function useCollectionStore<S extends object, T>(
  store: CollectionStore<S>,
  selector: (state: S) => T,
): T {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.get()),
    () => selector(store.initial),
  );
}

/**
 * Rule 6: a part's function `children`, called again only when the part's state changed (its
 * fields compared with `Object.is`) or the function did. A part the store renders again for
 * something outside its state (`aria-busy`, a Label's presence) then gives React the same
 * elements, so a `<Suspense>` the consumer created there keeps its identity and a boundary that
 * is still dehydrated is not reached. Element `children` pass through. `state` has the same keys
 * on every render of a part.
 */
export function useStateChildren<State extends object>(
  children: StateValue<ReactNode, State> | undefined,
  state: State,
): ReactNode {
  // The state's fields, not the object (a fresh one every render); the keys are the part's.
  const deps = [children, ...Object.values(state)];
  // oxlint-disable-next-line react/use-memo, react-hooks/exhaustive-deps
  return useMemo(() => resolveStateValue(children, state), deps);
}
