import { useCallback, useEffect, useRef } from "react";

/**
 * #329 prototype only: lets one build be judged as option (a) or option (b).
 *
 * - `"b"` (default): one adaptive prop. Every action is called in the event, outside any
 *   transition; a returned promise is awaited.
 * - `"a"`: actions run as in beta.26 (inside the owner's transition, so their own `setState`
 *   calls are transition updates), and a function wrapped in `handler()` stands for the
 *   `onXChange` prop of option (a): called in the event, urgent, not awaited.
 *
 * - `"d"`: as `"a"` (without handlers) while nothing the library knows of is pending, as `"b"`
 *   while something is.
 *
 * - `"d2"`: as `"d"`, and a library transition that has not committed yet (a synchronous
 *   action whose content is still loading) counts as pending too.
 *
 * Set `globalThis.__FSUI_329__ = "a"` (or `"d"`, `"d2"`) before the first interaction.
 */
export function protoMode(): "a" | "b" | "d" | "d2" {
  const mode = (globalThis as { __FSUI_329__?: unknown }).__FSUI_329__;
  return mode === "a" ? "a" : mode === "d" ? "d" : mode === "d2" ? "d2" : "b";
}

/**
 * Option (d): "a transition unless something would hold it". The number of things the library
 * knows to be pending: its own awaited actions and `Form.Root` submissions.
 */
let busyCount = 0;

/** Counts one pending thing until the returned function is called (idempotent). */
export function markBusy(): () => void {
  busyCount++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    busyCount--;
  };
}

/** Counts `promise` as pending until it settles. */
export function trackBusy(promise: PromiseLike<unknown>): void {
  const release = markBusy();
  promise.then(release, release);
}

/**
 * Whether a transition started now would be held: a library action is pending, or a Navigation
 * API navigation is in flight (FUNSTACK Router keeps `navigation.transition` set for its async
 * navigations). An app's own `startTransition(async …)` and a plain `<form action>` are not
 * seen: React exposes no way to ask.
 */
export function wouldBeHeld(): boolean {
  if (busyCount > 0) return true;
  const nav = (globalThis as { navigation?: { transition?: unknown } }).navigation;
  return nav?.transition != null;
}

/** Whether this dispatch calls the action inside the component's transition (as in beta.26). */
export function runsInTransition(): boolean {
  const mode = protoMode();
  return mode === "a" || ((mode === "d" || mode === "d2") && !wouldBeHeld());
}

const HANDLER = Symbol.for("fsui.329.handler");

/** Marks `fn` as an `onXChange` handler of option (a), whatever prop it is passed to. */
export function handler<F extends (...args: never[]) => unknown>(fn: F): F {
  const wrapped = ((...args: never[]) => fn(...args)) as F;
  (wrapped as unknown as Record<symbol, boolean>)[HANDLER] = true;
  return wrapped;
}

export function isHandler(fn: unknown): boolean {
  return typeof fn === "function" && (fn as unknown as Record<symbol, boolean>)[HANDLER] === true;
}

/** `fn` wraps `source`: it is a handler when `source` is. */
export function keepHandler<F extends (...args: never[]) => unknown>(source: unknown, fn: F): F {
  return isHandler(source) ? handler(fn) : fn;
}

/**
 * Option (d2): the owner's transition counts as pending from the dispatch until `pending` is
 * false again in a commit. Returns the function to call at a dispatch that runs in a transition.
 */
export function useTransitionBusy(pending: boolean): () => void {
  const release = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (pending) return;
    release.current?.();
    release.current = null;
  }, [pending]);
  useEffect(
    () => () => {
      release.current?.();
      release.current = null;
    },
    [],
  );
  return useCallback(() => {
    if (protoMode() === "d2") release.current ??= markBusy();
  }, []);
}
