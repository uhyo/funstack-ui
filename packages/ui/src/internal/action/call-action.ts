import { attachReject } from "./action-details.js";
import { trackBusy } from "./proto-mode.js";
import type { ActionDetails, DraftKeepable, Rejectable } from "../types.js";

/**
 * What `callAction` throws for an action that called `details.reject()` (conventions 2.4.1). A
 * frozen object, not an `Error`: it never leaves the library, because every catch that sees an
 * action's outcome (`useControllableAction`, `useActionTrigger`, and the library wrappers that
 * roll something back on a rejection) either rethrows it to one of those two hooks or takes the
 * rejection path itself, and the two hooks swallow it instead of rethrowing or reporting it.
 */
/** #329 prototype: a refusal. `cause` is set when a draft control's action really rejected. */
class Refusal {
  constructor(
    readonly keptDraft: boolean,
    readonly cause: { readonly error: unknown } | undefined,
  ) {}
}
const HANDLED_REJECTION = new Refusal(false, undefined);
const KEPT_DRAFT = new Refusal(true, undefined);

/**
 * `error` is the sentinel of an action that called `details.reject()` or `details.keepDraft()`,
 * or (#329) of a draft control's action that rejected: the text is kept by default.
 */
export function isHandledRejection(error: unknown): boolean {
  return error instanceof Refusal;
}

/** `error` is the sentinel of a kept draft (conventions 2.4.2; #329: also a real rejection). */
export function isKeptDraft(error: unknown): boolean {
  return error instanceof Refusal && error.keptDraft;
}

/** #329: the real error behind a refusal (a draft control's rejected action), to be reported. */
export function refusalCause(error: unknown): { readonly error: unknown } | undefined {
  return error instanceof Refusal ? error.cause : undefined;
}

/** #329: a thenable, as `callAction` judges it. */
export function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/**
 * #329: `then` after `run()`, synchronously when `run()` returned no thenable, so a wrapper
 * around a consumer's action stays synchronous when the action is. `caught` may rethrow.
 */
export function chainAction(
  run: () => unknown,
  then: () => void,
  caught?: (error: unknown) => void,
): Promise<void> | undefined {
  let result: unknown;
  try {
    result = run();
  } catch (error) {
    if (caught === undefined) throw error;
    caught(error);
    return undefined;
  }
  if (!isThenable(result)) {
    then();
    return undefined;
  }
  return Promise.resolve(result).then(then, caught);
}

/**
 * The caller's opt-in to `details.keepDraft()` for one dispatch (conventions 2.4.2): only the
 * commit action of a draft control passes one. `callAction` writes `message` when the action
 * settled with `keepDraft()` called: the message of the last call, `undefined` for none or an
 * empty string.
 */
export interface KeepDraftRecord {
  message: string | undefined;
}

/**
 * Calls a consumer's action with `details` given a `reject` (conventions 2.4.1), and turns a
 * `reject()` the action made before it settled into a throw of the internal sentinel
 * (`isHandledRejection`), so the caller's existing rejection path runs: optimistic state reverts,
 * uncontrolled state is not written, a continuation does not run. The two hooks that own an
 * action's transition recognise the sentinel and neither rethrow it (no Error Boundary) nor
 * report it (no `reportError`).
 *
 * With `keepDraft` (a draft control's commit, conventions 2.4.2), `details` also gets a
 * `keepDraft`, read at the same moment: called, the action throws the second sentinel
 * (`isKeptDraft`, also a handled rejection) and the record holds the message. It wins over
 * `reject()` in either order, with one development warning.
 *
 * - **Read once, when the action settles**: at its synchronous return, or when the thenable it
 *   returned resolved. Until then nothing changes (pending does not end early).
 * - A synchronous throw, or a rejection of the returned thenable, propagates as is, even after
 *   `reject()` or `keepDraft()`: the throw wins.
 * - Calling either twice is calling it once (`keepDraft`: with the last message). Calling one
 *   after the action settled does nothing, and warns in development (once per dispatch and
 *   function), with `part` as the prefix.
 *
 * Returns `undefined` for a synchronous action (or throws the sentinel synchronously), else a
 * promise to await. Callers call it where they called the action, so the action's synchronous
 * prefix still runs in the caller's transition scope. Directive-free: no client-only API.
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
  let result: unknown;
  // #329: a draft control's action that really rejects keeps the text (the default); the error
  // travels in the sentinel and is reported by the hook that owns the dispatch.
  const real = (error: unknown): unknown =>
    keepDraft !== undefined && !(error instanceof Refusal) ? new Refusal(true, { error }) : error;
  try {
    result = call(target);
  } catch (error) {
    settled = true;
    throw real(error);
  }
  if (!isThenable(result)) {
    outcome();
    return undefined;
  }
  const awaited = Promise.resolve(result).then(outcome, (error: unknown) => {
    settled = true;
    throw real(error);
  });
  // Option (d): an awaited action is what holds other transitions.
  trackBusy(awaited);
  return awaited;
}
