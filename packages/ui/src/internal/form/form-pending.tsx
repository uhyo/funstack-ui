"use client";
import { createContext, use, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormStatus } from "react-dom";

interface FormPending {
  /** What `useFormStatus` returns in the `Form.Root`'s own form. */
  readonly status: FormStatus;
  /** A submission of the Form is not over (design/components/field-form.md 3.2). */
  readonly pending: boolean;
}

const FormPendingContext = createContext<FormPending | null>(null);

/**
 * Whether a submission of the enclosing form is not over: the `Form.Root`'s own pending (design
 * 3.2), in a plain `<form>` React's form status. A plain form that is portalled out of a
 * `Form.Root` has another status object, so it is never taken for that one.
 */
export function useFormPending(): boolean {
  const status = useFormStatus();
  const form = use(FormPendingContext);
  return form !== null && form.status === status ? form.pending : status.pending;
}

/** Calls `onChange` after each commit in which `pending` is another value than before. */
export function usePendingEdge(pending: boolean, onChange: (pending: boolean) => void): void {
  const previous = useRef(false);
  useEffect(() => {
    if (previous.current === pending) return;
    previous.current = pending;
    onChange(pending);
  }, [pending, onChange]);
}

export interface FormPendingProviderProps {
  /** A submission that the Form runs itself is not over. */
  readonly own: boolean;
  /** React runs a submission (a `formAction` submitter, a replay): its form status counts. */
  readonly reacts: boolean;
  readonly onStatusChange: (pending: boolean, data: FormData | null) => void;
  /** The pending has ended, and what the submission brought is on screen. */
  readonly onSettled: () => void;
  readonly children: ReactNode;
}

/**
 * Around the children of a `Form.Root`, inside its `<form>`: only there `useFormStatus` reads it.
 * The pending is computed in the render that sees the status, so a result that React commits with
 * the end of the status is on screen together with the end of the pending.
 */
export function FormPendingProvider({
  own,
  reacts,
  onStatusChange,
  onSettled,
  children,
}: FormPendingProviderProps) {
  const status = useFormStatus();
  const pending = own || (reacts && status.pending);
  const { data } = status;
  usePendingEdge(status.pending, (next) => onStatusChange(next, data));
  usePendingEdge(pending, (next) => {
    if (!next) onSettled();
  });
  const value = useMemo(() => ({ status, pending }), [status, pending]);
  return <FormPendingContext value={value}>{children}</FormPendingContext>;
}
