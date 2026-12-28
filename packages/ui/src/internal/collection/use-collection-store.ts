"use client";
import {
  startTransition,
  useCallback,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { endedInEvent } from "../action/action-scope.js";
import { isThenable } from "../action/is-thenable.js";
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
 * The item state snapshot as of the last settled action (17.11 rule 1): the context value. It
 * changes only in the transition that ends an action, never in an urgent render.
 */
export interface SettledSnapshot<T> {
  readonly snapshot: T;
}

/** A store whose state carries the item state snapshot and its base (17.11 rules 2, 3). */
export interface SnapshotFields<T> {
  /** The item state snapshot the Root rendered. */
  readonly snapshot: T;
  /** The settled snapshot the Root provided in that same render (the context's value then). */
  readonly base: SettledSnapshot<T>;
}

/** The Root's side of the settled snapshot: `useSettling` before its actions, `useSettled` after. */
export interface Settling {
  /** How many of the Root's actions have ended; moves only in their transitions. */
  readonly epoch: number;
  /**
   * Wraps the consumer's action so that its end (resolved, rejected, thrown) moves `epoch` inside
   * the action's own transition: everything that settles there (a rollback, `data-pending`
   * clearing, a tag that comes back) is rendered in that commit, inside its view transition. (An
   * action that ended in the event itself, conventions 2.3, has no transition and moves nothing.)
   * With no action, `controlled` decides (the paths of conventions 2.3): a controlled owner's
   * dispatch is still awaited in a transition, so it gets an action that does nothing and moves
   * the epoch (the optimistic value reverting to the parent's, `data-pending` clearing); an
   * uncontrolled owner's stays `undefined`, the urgent path. Stable.
   */
  readonly settleAfter: <F extends (...args: never[]) => unknown>(
    action: F | undefined,
    controlled: boolean,
  ) => F | undefined;
}

/** The epoch of the Root's settled actions (17.11 rule 1); see `Settling`. */
export function useSettling(): Settling {
  const [epoch, setEpoch] = useState(0);
  const settleAfter = useCallback(
    <F extends (...args: never[]) => unknown>(
      given: F | undefined,
      controlled: boolean,
    ): F | undefined => {
      if (given === undefined && !controlled) return undefined;
      const action = given ?? (() => undefined);
      // Inside the action's transition: after an `await`, a `startTransition` joins it. An action
      // that was called in the event and returned no promise has none and held nothing: what it
      // changed is the Root's urgent render, and `facts` move the snapshot after it (`useSettled`).
      const settle = () => {
        if (!endedInEvent()) startTransition(() => setEpoch((e) => e + 1));
      };
      return ((...args: never[]) => {
        let result: unknown;
        try {
          result = action(...args);
        } catch (error) {
          settle();
          throw error;
        }
        if (isThenable(result)) return Promise.resolve(result).finally(settle);
        settle();
        return result;
      }) as F;
    },
    [],
  );
  return { epoch, settleAfter };
}

/**
 * The settled snapshot the Root provides in context and publishes as the store's `base` (17.11
 * rules 1 to 3). It holds the snapshot of the last render in which `epoch` (an action ended) or
 * `facts` moved in a transition or deferred render. `facts` is a memoized object of what the
 * Root renders from its props or its committed state rather than from an action: the committed
 * value (a controlled value the parent replaced, an uncontrolled commit), `disabled`,
 * `readOnly`, `required`. It goes through `useDeferredValue`: a transition render sees its new
 * value at once, an urgent change only in the deferred render that follows, so no urgent render
 * changes the context.
 *
 * In that deferred catch-up render the snapshot is the one the urgent commit already published
 * (its fields are `Object.is`-equal to the last committed snapshot's): the settled snapshot is
 * kept, so the context does not change, no item renders and no view transition starts for a
 * change that is already on screen. A change made in a transition has not been published, so it
 * moves the settled snapshot in that transition's commit. `snapshot` is memoized on its fields
 * by the caller.
 */
export function useSettled<T extends object>(
  snapshot: T,
  epoch: number,
  facts: object,
): SettledSnapshot<T> {
  const shownFacts = useDeferredValue(facts);
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const fresh = useMemo(() => ({ snapshot }), [epoch, shownFacts]);
  // What the last commit rendered (written in a layout effect, read as a committed value).
  const last = useRef<{
    readonly epoch: number;
    readonly shownFacts: object;
    readonly snapshot: T;
    readonly settled: SettledSnapshot<T>;
  } | null>(null);
  // A committed value: the last commit's render, never this render's own work.
  /* oxlint-disable react/refs */
  const previous = last.current;
  const settled =
    previous !== null &&
    epoch === previous.epoch &&
    (shownFacts === previous.shownFacts || sameFields<T>(snapshot, previous.snapshot))
      ? previous.settled
      : fresh;
  useLayoutEffect(() => {
    last.current = { epoch, shownFacts, snapshot, settled };
  });
  return settled;
  /* oxlint-enable react/refs */
}

/**
 * A part's view of the item state (17.11 rule 4): the store's snapshot while the context's
 * settled snapshot is the store's base, else the context's (the transition that ended an action,
 * newer than the last publish). `select` returns a primitive, so an urgent change renders the
 * parts whose answer changed. The server snapshot is the Root's first snapshot whatever the
 * context holds, so a boundary that hydrates late matches its server HTML and then takes the
 * current value.
 *
 * An item passes a module-level `select` and its own `key` (its value) and packs what it reads
 * into one primitive: one subscription per item instead of one per field. `getSnapshot` keeps
 * its identity while the settled snapshot does; it changes in the render in which the settled
 * snapshot moves (the transition that ends an action), which runs every item anyway through the
 * context. That render's cost is the context propagation and the item renders, measured at
 * 3,000 items (design/CHANGELOG.md, #320).
 */
export function useItemState<T, S extends SnapshotFields<T>, K, R>(
  store: CollectionStore<S>,
  settled: SettledSnapshot<T>,
  select: (snapshot: T, key: K) => R,
  key: K,
): R {
  const getSnapshot = useCallback(() => {
    const s = store.get();
    return select(s.base === settled ? s.snapshot : settled.snapshot, key);
  }, [store, settled, select, key]);
  const getServerSnapshot = useCallback(
    () => select(store.initial.snapshot, key),
    [store, select, key],
  );
  return useSyncExternalStore(store.subscribe, getSnapshot, getServerSnapshot);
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
