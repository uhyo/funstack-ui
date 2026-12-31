"use client";
import { startTransition } from "react";
import { noteOnce } from "../dev-warn.js";
import { isActionPending } from "./pending-actions.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * The functions to run when the library's current transition callback has returned; `null` outside
 * the synchronous part of one. Module state, because it mirrors React's own: the transition scope
 * is what is on the stack, whichever component put it there.
 */
let queue: (() => void)[] | null = null;

/** The synchronous part of an event-path dispatch is on the stack. */
let eventPath = false;

/**
 * Runs `start`, which starts a transition with an async callback. While that callback's synchronous
 * part runs, `afterScope` queues; the queue runs when `start` has returned, in the same event. In a
 * dispatch that an action makes synchronously (it clicks another component) the queue moves to the
 * outer dispatch, whose scope is still React's.
 */
export function startInScope(start: () => void): void {
  const outer = queue;
  const own: (() => void)[] = [];
  queue = own;
  try {
    start();
  } finally {
    queue = outer;
    for (const run of own) afterScope(run);
  }
}

/**
 * Runs `run` outside the library's transition scope, where a plain `setState` is an ordinary
 * update: now, or, in the synchronous part of a transition callback, once that has returned.
 */
export function afterScope(run: () => void): void {
  if (queue !== null) queue.push(run);
  else run();
}

/**
 * Whether a dispatch made now takes the event path (conventions 2.3): something the library awaits
 * is pending, so a transition would be held. Not for a dispatch made inside another one's
 * transition callback: there is no event to call the action in, every update it makes is a
 * transition update, and only the optimistic value would still show at once.
 */
export function takesEventPath(): boolean {
  return queue === null && isActionPending();
}

/**
 * Runs the synchronous part of an event-path dispatch: the action's call and, when it returned no
 * promise, what follows it. Its library writes are then ordinary updates (`commitWithAction`).
 */
export function runOnEventPath<R>(run: () => R): R {
  const outer = eventPath;
  eventPath = true;
  try {
    return run();
  } finally {
    eventPath = outer;
  }
}

/**
 * Calls an action whose turn has come (conventions 2.5) in a transition of its own: after an
 * `await`, React does not know any more that the caller is in one. Returns what `call` returns, and
 * throws what it throws.
 */
export function callInTransition<R>(call: () => R): R {
  let outcome!: () => R;
  startInScope(() =>
    startTransition(() => {
      try {
        const result = call();
        outcome = () => result;
      } catch (error) {
        outcome = () => {
          throw error;
        };
      }
    }),
  );
  return outcome();
}

/** The action that has just ended was called in the event and returned no promise. */
export function endedInEvent(): boolean {
  return eventPath && queue === null;
}

/**
 * A write that belongs to the end of an action: with an awaited action it is a transition update,
 * which joins the action's transition and commits with its end; when the action was called in the
 * event and returned no promise there is no such transition, so it is an ordinary update of the event.
 * It is one too while another action is pending, for which React would hold the transition.
 */
export function commitWithAction(update: () => void): void {
  if (endedInEvent() || takesEventPath()) update();
  else startTransition(update);
}

/**
 * Opens React's async action scope and returns the function that closes it (conventions 2.3, the
 * event path). While it is open, the consumer's action, called in the event outside any
 * transition, may set its own `useOptimistic` state: without a scope React logs "An optimistic
 * state update occurred outside a transition or action". The standalone `startTransition`
 * schedules no update, so nothing renders for it. Not documented by React; pinned by
 * `react-event-path.browser.test.tsx`.
 */
export function openActionScope(): () => void {
  let close!: () => void;
  const gate = new Promise<void>((resolve) => {
    close = resolve;
  });
  startTransition(async () => {
    await gate;
  });
  return close;
}

/** The development note of the event path (conventions 2.3.1), once per page. */
export function noteEventPath(part: string, prop: string): void {
  if (!isDev) return;
  noteOnce(
    "event-path",
    `@funstack/ui: ${part} called ${prop} while another action or form submission was pending, ` +
      "so the state it set was applied at once and not in a transition (a transition could have " +
      "waited for it). Content that loads from that state may have shown its Suspense fallback. To see " +
      "this again, start a slow save and use the page meanwhile.",
  );
}
