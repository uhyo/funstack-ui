"use client";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { focusHasLeft } from "../focus-leave.js";
import { useLatest } from "../use-latest.js";

export interface LeftDraftOptions<T> {
  /** The controlled value, as what `Object.is` compares by content; `undefined`: uncontrolled. */
  readonly value: T | undefined;
  /** An action of the control is in flight. */
  readonly pending: boolean;
  /** There is a kept draft, or an unsaved text that was typed on from one. */
  readonly isHeld: () => boolean;
  /** The user is in the field: every draft wins. */
  readonly isInside: () => boolean;
  /** Ends the draft; the control shows its value. Calls no action. */
  readonly end: () => void;
}

export interface LeftDraft {
  /**
   * A commit kept what the user edited: it is left on the value of now. `settles`: the commit's action
   * decides that value, so it is read once the action has settled.
   */
  readonly keptNow: (settles?: boolean) => void;
  /** The focus has left the field: a draft that the user did not touch ends, if the value changed meanwhile. */
  readonly leaveField: () => void;
}

/**
 * A kept draft belongs to the saved value it was left on (conventions 3.3.1 rule 11): when the value is
 * another one and the user is not in the field, the draft ends. Nothing is compared while an action of the
 * control is pending, since the value may be on its way to what that action sets.
 */
export function useLeftDraft<T extends string | number | null>(
  options: LeftDraftOptions<T>,
): LeftDraft {
  const latest = useLatest(options);
  /** The value the draft was left on; `null`: not known yet. */
  const base = useRef<{ readonly value: T } | null>(null);

  const check = useCallback(
    (isInside: () => boolean) => {
      const { value, pending, isHeld, end } = latest.current;
      if (!isHeld()) {
        base.current = null;
        return;
      }
      if (value === undefined || pending) return;
      if (base.current === null) base.current = { value };
      else if (!Object.is(base.current.value, value) && !isInside()) {
        base.current = null;
        end();
      }
    },
    [latest],
  );
  // After every commit: the value, `pending` or the focus can have changed.
  useLayoutEffect(() => check(latest.current.isInside));

  return useMemo(
    () => ({
      keptNow: (settles = false) => {
        const { value, pending } = latest.current;
        base.current = settles || pending || value === undefined ? null : { value };
      },
      leaveField: () => check(() => false),
    }),
    [check, latest],
  );
}

/** Whether the focus is in `root`. */
export const hasFocusIn = (root: Element | null): boolean =>
  root !== null && !focusHasLeft(root, (node) => root.contains(node));

/**
 * In a `focusout`: whether the focus stays in `root`. Also when only the window lost it, since the
 * element gets it back.
 */
export function focusStaysIn(root: Element | null, { relatedTarget: next }: FocusEvent): boolean {
  return next instanceof Node ? root?.contains(next) === true : hasFocusIn(root);
}
