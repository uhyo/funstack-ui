"use client";
import { use, useCallback, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { useLatest } from "../use-latest.js";
import { watchUserActivity } from "../user-activity.js";
import type { UserActivity } from "../user-activity.js";
import { FieldContext } from "./field-context.js";
import type { FieldContextValue } from "./field-context.js";

const isDev = process.env.NODE_ENV !== "production";

export interface LateCommitOptions {
  /** An element of the control, for its document. */
  readonly element: RefObject<Element | null>;
  /** Whether `node` is one of the control's own elements. */
  readonly owns: (node: Element) => boolean;
  /**
   * The control may come to hold a refused value: it has a draft. The user is watched from here on,
   * since the press whose blur commits the draft begins before the refusal.
   */
  readonly isOpen: () => boolean;
  /**
   * The control holds a value whose commit was refused as invalid and that the user has not
   * touched since (no edit, no open gesture).
   */
  readonly isKept: () => boolean;
  /** That value is valid now. Reads only. */
  readonly isValid: () => boolean;
  /** Commits it, with the reason of the refused attempt; it is not kept any more afterwards. */
  readonly commit: () => void;
}

/**
 * Commits a refused value when it becomes valid without another edit (conventions 3.3.1 rule 6):
 * another field was changed, or a constraint prop or `validate` was. Checked after every commit
 * of the control (a Field re-renders it when its validity changes) and whenever the user finishes
 * something, in the DOM as it is then. A check that finds the value invalid writes nothing, so a
 * `validate` that is a new function at every render causes no loop, and a commit ends the kept
 * value, so there is one.
 *
 * Waits while the user is in the middle of something else in the document (`user-activity.ts`): `1`
 * on the way to `12`, or a slider on its way through, may make this value valid for one moment.
 */
export function useLateCommit(options: LateCommitOptions): void {
  const latest = useLatest(options);
  const refresh = use(FieldContext)?.refresh;
  const activity = useRef<UserActivity | null>(null);
  const queued = useRef(false);

  const check = useCallback(
    (rendered: boolean) => {
      const { element, owns, isKept, isValid, commit } = latest.current;
      if (element.current === null || !isKept()) return;
      const busy = activity.current?.isBusy(owns) === true;
      if (busy && !rendered) return;
      // The message too: a changed `max` has another one, and none if the value fits now.
      refresh?.();
      if (!busy && isValid()) commit();
    },
    [latest, refresh],
  );
  const latestCheck = useLatest(check);

  useLayoutEffect(() => {
    const kept = options.isKept();
    const doc = options.element.current?.ownerDocument;
    if (!kept && !options.isOpen()) {
      activity.current?.release();
      activity.current = null;
    } else if (activity.current === null && doc !== undefined) {
      activity.current = watchUserActivity(doc, () => latestCheck.current(false));
    }
    if (queued.current || !kept) return;
    queued.current = true;
    // After the effects of this commit: a Field writes the validity of a new `validate` in one.
    queueMicrotask(() => {
      queued.current = false;
      check(true);
    });
  });
  useLayoutEffect(
    () => () => {
      activity.current?.release();
      activity.current = null;
    },
    [],
  );
}

/**
 * Development advice (conventions 9.5), once per control, for a commit that was refused as invalid
 * where nobody can see why: no Field, or a Field without a `Field.Error`. Returns a function for
 * the refusal: `element` may have a description of the consumer's own, and `rendersState` says that a
 * function of theirs receives the control's state. Either may explain it, so nothing is logged.
 */
export function useRefusalAdvice(
  component: string,
): (element: Element | null, rendersState: boolean) => void {
  const field = useLatest(use(FieldContext));
  const warned = useRef(false);
  return useCallback(
    (element: Element | null, rendersState: boolean) => {
      if (!isDev || warned.current || rendersState || element === null) return;
      const { current } = field;
      if (current?.showsError() === true || hasOwnDescription(element, current)) return;
      warned.current = true;
      console.warn(
        `${component}: a value was not saved because it is invalid, and the page does not say ` +
          "why. The commit action is not called for an invalid value. " +
          (current !== null
            ? "Render a Field.Error in the Field.Root."
            : "Put the control in a Field.Root with a Field.Error, or show a message for " +
              "[data-unsaved] and name it in aria-describedby."),
      );
    },
    [component, field],
  );
}

/** The consumer describes `element` with text of their own, not only with the Field's parts. */
function hasOwnDescription(element: Element, field: FieldContextValue | null): boolean {
  if (element.hasAttribute("aria-errormessage")) return true;
  const ids = (element.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
  const own: readonly string[] = field === null ? [] : Object.values(field.ids);
  return ids.some((id) => !own.includes(id));
}
