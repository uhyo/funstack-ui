"use client";
import { use, useCallback, useLayoutEffect, useRef, useState } from "react";
import type { FormSubmission } from "../internal/form/field-context.js";
import { ConcealedContext } from "../internal/unseen-content.js";
import { useLatest } from "../internal/use-latest.js";

export interface ServerErrorVisibility {
  /** The server's messages for this field are shown. */
  readonly serverShown: boolean;
  /** Results that this Field has rendered: each one re-arms its errors. */
  readonly settles: number;
  /**
   * Stable. The user edited the control: hide the server error until the next settle. The
   * synchronous form of `recordEdit()()`, for a caller that is already past the edit's event
   * (a FUNSTACK control's `notifyChange(true)` after its commit).
   */
  readonly dismiss: () => void;
  /**
   * Stable. Records an edit now and returns the state write that applies it, for a caller that
   * must not write state yet (an event still being dispatched, design 2.4). Applied after the next
   * settle, an edit recorded before it dismisses nothing: the settle re-armed the errors.
   */
  readonly recordEdit: () => () => void;
  /**
   * Stable. Whether the value differs from the one the submission in flight sent: if so, that
   * submission's errors stay hidden when it settles (design 3.2 item 2).
   */
  readonly setSuppressNext: (differs: boolean) => void;
}

/**
 * When `Field.Root` shows the server error for its field (design 3.4): shown, dismissed by an
 * edit, re-armed at the enclosing form's settle, and suppressed when it answers a value the user
 * had already changed during the flight.
 *
 * The settle edge is seen in the render that commits the result (the action's result and
 * `useFormStatus`'s NotPending land together), so the next submission's errors are shown in that
 * same commit, before the Form's settle effect focuses them. A submission whose action threw
 * (`failed`) brought no result: `errors` is still the previous one, so what the user dismissed
 * stays dismissed (design 3.6).
 *
 * React renders a Field that an `<Activity>` hides at low priority, so a fast submission can begin
 * and end between two of its renders. When the Field is shown again it compares the Form's newest
 * submission with the one it knew, and counts the settle that it has not seen.
 */
export function useServerErrorVisibility(
  formPending: boolean,
  serverMessages: readonly string[],
  failed: boolean,
  newestSubmission: (() => FormSubmission | null) | undefined,
): ServerErrorVisibility {
  /** Settles seen so far: an edit dismisses the errors of the settle it was made after. */
  const [settles, setSettles] = useState(0);
  /**
   * The `settles` count at the user's last edit (`-1`: none). Dismissed while it equals `settles`.
   * A count, not a flag: an edit applied late (after its event's dispatch) and React's rebase of
   * that update over a settle's render-phase reset both leave a stale count, never a stale flag.
   */
  const [editedAt, setEditedAt] = useState(-1);
  /**
   * The errors shown now answer a value the user had already changed during their flight
   * (intercepted path). Fixed from one settle to the next, so a hidden stale error stays hidden
   * while the next submission is in flight (the `errors` prop still holds that result).
   */
  const [suppressed, setSuppressed] = useState(false);
  /** The user changed the value during the flight in progress: becomes `suppressed` at its settle. */
  const [suppressNext, setSuppressNext] = useState(false);
  const [previousFormPending, setPreviousFormPending] = useState(formPending);
  if (previousFormPending !== formPending) {
    setPreviousFormPending(formPending);
    if (formPending) {
      setSuppressNext(false);
    } else if (!failed) {
      setSettles(settles + 1);
      setSuppressed(suppressNext);
      setSuppressNext(false);
    }
  }
  // The committed count, read when an edit is recorded.
  const committedSettles = useRef(settles);
  useLayoutEffect(() => {
    committedSettles.current = settles;
  });
  const latest = useLatest({ formPending, failed, suppressNext, newestSubmission });
  const hiddenAt = useRef<{
    readonly settles: number;
    readonly submission: FormSubmission | null | undefined;
  } | null>(null);
  // Concealed for a submission (tabs.md 5.9 point 3): still hidden, and what was known at the hide
  // stays, so that the settle of that submission is counted when the Field is shown.
  const concealed = use(ConcealedContext);
  useLayoutEffect(() => {
    if (concealed) return;
    const hidden = hiddenAt.current;
    const { formPending, failed, suppressNext, newestSubmission } = latest.current;
    if (
      hidden !== null &&
      hidden.settles === committedSettles.current &&
      hidden.submission !== newestSubmission?.() &&
      !formPending &&
      !failed
    ) {
      setSettles(hidden.settles + 1);
      setSuppressed(suppressNext);
      setSuppressNext(false);
    }
    const now = () => ({
      settles: committedSettles.current,
      submission: latest.current.newestSubmission?.(),
    });
    return () => {
      hiddenAt.current = now();
    };
  }, [latest, concealed]);
  const recordEdit = useCallback(() => {
    const at = committedSettles.current;
    return () => setEditedAt(at);
  }, []);
  const dismiss = useCallback(() => recordEdit()(), [recordEdit]);
  return {
    serverShown: serverMessages.length > 0 && editedAt !== settles && !suppressed,
    settles,
    dismiss,
    recordEdit,
    setSuppressNext,
  };
}
