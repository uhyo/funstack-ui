import { attachReject } from "./action-details.js";
import { afterScope } from "./action-scope.js";
import { isThenable } from "./is-thenable.js";
import { countPending } from "./pending-actions.js";
import type { ActionDetails, DraftKeepable, Rejectable } from "../types.js";

/**
 * What `callAction` throws for an action that refused the request without an error to report
 * (`details.reject()`, `details.keepDraft()`; conventions 2.4.1, 2.4.2), and for a draft control's
 * commit that really failed, which keeps the text in the same way (2.4.2): then `cause` holds the
 * error. Not an `Error`: it never leaves the library. Every catch that sees an action's outcome
 * (the owners of a transition, and the library wrappers that roll something back) either
 * rethrows it to its owner or takes the rejection path itself; the owner reports
 * `failureOf(error)` and nothing else.
 */
class ActionRefusal {
  readonly keptDraft: boolean;
  readonly cause: { readonly error: unknown } | null;
  constructor(keptDraft: boolean, cause: { readonly error: unknown } | null) {
    this.keptDraft = keptDraft;
    this.cause = cause;
  }
}

/** For `details.reject()`. */
const HANDLED_REJECTION = new ActionRefusal(false, null);
/** For `details.keepDraft()`; the message is in the caller's `KeepDraftRecord`. */
const KEPT_DRAFT = new ActionRefusal(true, null);

/**
 * What to report of an outcome `callAction` threw (conventions 2.4): the error of an action that
 * threw or rejected, boxed (an action may throw anything, `undefined` included), or `null` for
 * one that called `details.reject()` or `details.keepDraft()`, which handled its failure.
 */
export function failureOf(error: unknown): { readonly error: unknown } | null {
  return error instanceof ActionRefusal ? error.cause : { error };
}

/**
 * The refusal keeps the text (conventions 2.4.2): the action called `details.keepDraft()`, or it
 * threw or rejected and its caller opted in with a `KeepDraftRecord`.
 */
export function isKeptDraft(error: unknown): boolean {
  return error instanceof ActionRefusal && error.keptDraft;
}

/**
 * The caller's opt-in to `details.keepDraft()` for one dispatch (conventions 2.4.2): only the
 * commit action of a draft control passes one. With it, an action that throws or rejects keeps the
 * text too. `callAction` writes `message` when the action settled: the message of the last
 * `keepDraft()` call, `undefined` for none or an empty string.
 */
export interface KeepDraftRecord {
  message: string | undefined;
  /** A throw or a rejection is an ordinary failure: only a `keepDraft()` call keeps the text. */
  readonly onlyAsked?: boolean;
  /**
   * The promise is awaited outside every transition and holds nothing, so it is not "something
   * pending" (conventions 2.3.1): an upload (file-upload.md 6).
   */
  readonly uncounted?: boolean;
}

/**
 * The promises `chainAction` returned: their action is counted already, by the call inside. A
 * wrapper of the library around the consumer's action is itself called through `callAction`;
 * counting its promise too would keep the count up while the wrapper goes on with a request of its
 * own.
 */
const counted = new WeakSet<object>();

/**
 * Calls a consumer's action with `details` given a `reject` (conventions 2.4.1), and turns a
 * `reject()` the action made before it settled into a throw of the internal sentinel
 * (`ActionRefusal`), so the caller's existing rejection path runs: optimistic state reverts,
 * uncontrolled state is not written, a continuation does not run. The owner of the action's
 * transition reports a failure (`failureOf`), and there is none in it.
 *
 * With `keepDraft` (a draft control's commit, conventions 2.4.2), `details` also gets a
 * `keepDraft`, read at the same moment: called, the action throws the second sentinel
 * (`isKeptDraft`) and the record holds the message. It wins over `reject()` in either order, with
 * one development warning. An action that throws or rejects keeps the text as well: the sentinel
 * then carries the error, for the owner to report.
 *
 * - **Read once, when the action settles**: at its synchronous return, or when the thenable it
 *   returned resolved. Until then nothing changes (pending does not end early).
 * - A synchronous throw, or a rejection of the returned thenable, propagates as is (with
 *   `keepDraft`: inside the sentinel), even after `reject()` or `keepDraft()`: the throw wins.
 * - Calling either twice is calling it once (`keepDraft`: with the last message). Calling one
 *   after the action settled does nothing, and warns in development (once per dispatch and
 *   function), with `part` as the prefix.
 *
 * A returned promise counts as pending until it settles (conventions 2.3.1): the count drops in the
 * first reaction, before anything the caller does with the outcome.
 *
 * Returns `undefined` for a synchronous action (or throws the sentinel synchronously), else a
 * promise to await. Callers call it where they called the action, so the action's synchronous
 * prefix still runs in the caller's transition scope.
 */
export function callAction<D extends ActionDetails>(
  part: string,
  details: D,
  call: (details: D & Rejectable & Partial<DraftKeepable>) => unknown,
  keepDraft?: KeepDraftRecord,
): Promise<void> | undefined {
  let rejected = false;
  let kept = false;
  let message: string | undefined;
  let settled = false;
  const warned = new Set<string>();
  const late = (name: string, example: string): void => {
    if (process.env.NODE_ENV === "production" || warned.has(name)) return;
    warned.add(name);
    console.error(
      `${part}: \`details.${name}()\` was called after the action settled, so it has no effect. ` +
        "Call it before the action returns or its promise resolves: return or await the " +
        "promise the call depends on (`return save().catch(...)`, not " +
        `\`void save().catch(() => details.${example})\`).`,
    );
  };
  const target = attachReject(
    details,
    () => {
      if (!settled) rejected = true;
      else late("reject", "reject()");
    },
    keepDraft === undefined
      ? undefined
      : (text?: string) => {
          if (settled) {
            late("keepDraft", "keepDraft()");
            return;
          }
          kept = true;
          message = typeof text === "string" && text !== "" ? text : undefined;
        },
  );
  const outcome = (): void => {
    settled = true;
    if (kept) {
      if (rejected && process.env.NODE_ENV !== "production") {
        console.error(
          `${part}: the action called both \`details.keepDraft()\` and \`details.reject()\`. ` +
            "The text is kept (`keepDraft()` wins, it loses nothing). Call one: `keepDraft()` " +
            "to keep what the user typed, `reject()` to show the saved value again.",
        );
      }
      if (keepDraft !== undefined) keepDraft.message = message;
      throw KEPT_DRAFT;
    }
    if (rejected) throw HANDLED_REJECTION;
  };
  /** What to throw for an action that threw or rejected with `error`. */
  const failure = (error: unknown): unknown => {
    settled = true;
    if (keepDraft === undefined || keepDraft.onlyAsked === true) return error;
    if (error instanceof ActionRefusal) return error;
    keepDraft.message = kept ? message : undefined;
    return new ActionRefusal(true, { error });
  };
  let result: unknown;
  try {
    result = call(target);
  } catch (error) {
    throw failure(error);
  }
  if (!isThenable(result)) {
    outcome();
    return undefined;
  }
  // First: it can throw (a promise with a throwing `constructor`), and nothing would release a count.
  const promise = Promise.resolve(result);
  const release = counted.has(result) || keepDraft?.uncounted === true ? () => {} : countPending();
  return promise.then(
    () => {
      release();
      outcome();
    },
    (error: unknown) => {
      release();
      throw failure(error);
    },
  );
}

/**
 * For a library wrapper around a consumer's action: `run` (which calls it through `callAction`),
 * then `then` when it resolved or `failed` when it did not, whose error always goes on to the
 * caller. Synchronous when the action is: a wrapper that returned a promise for a synchronous
 * action would make every action one to wait for (conventions 2.3).
 *
 * `then` and `failed` run outside the transition scope (`afterScope`): they make requests of their
 * own and write urgent state.
 */
export function chainAction(
  run: () => Promise<void> | undefined,
  then: () => void,
  failed?: (error: unknown) => void,
): Promise<void> | undefined {
  let result: Promise<void> | undefined;
  try {
    result = run();
  } catch (error) {
    if (failed !== undefined) afterScope(() => failed(error));
    throw error;
  }
  if (result === undefined) {
    afterScope(then);
    return undefined;
  }
  const chained = result.then(then, (error: unknown) => {
    failed?.(error);
    throw error;
  });
  counted.add(chained);
  return chained;
}
