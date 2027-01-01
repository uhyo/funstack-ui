"use client";
import {
  createContext,
  use,
  useEffect,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
 * 3.2), in a plain `<form>` React's form status.
 *
 * A plain form that is portalled out of a `Form.Root` has another status object while one of the two
 * is pending for React. That is remembered: all idle forms share one object, and the Form can be
 * pending for a moment longer than React's status (`usePatches`).
 */
export function useFormPending(): boolean {
  const status = useFormStatus();
  const form = use(FormPendingContext);
  const [apart, setApart] = useState(false);
  const isOther = apart || (form !== null && form.status !== status);
  if (isOther && !apart) setApart(true);
  return form === null || isOther ? status.pending : form.pending;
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
  /** In the commit that ends the pending, before any code of the app can submit again. */
  readonly onEnd: () => void;
  /** After that commit, maybe some milliseconds: what the submission brought is on screen. */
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
  onEnd,
  onSettled,
  children,
}: FormPendingProviderProps) {
  const status = useFormStatus();
  const pending = own || (reacts && status.pending);
  const { data } = status;
  const wasPending = useRef(false);
  useInsertionEffect(() => {
    if (wasPending.current && !pending) onEnd();
    wasPending.current = pending;
  }, [pending, onEnd]);
  usePendingEdge(status.pending, (next) => onStatusChange(next, data));
  usePendingEdge(pending, (next) => {
    if (!next) onSettled();
  });
  const value = useMemo(() => ({ status, pending }), [status, pending]);
  return <FormPendingContext value={value}>{children}</FormPendingContext>;
}
