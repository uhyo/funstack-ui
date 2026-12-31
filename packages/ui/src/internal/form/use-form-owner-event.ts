"use client";
import { useEffectEvent, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

/** A form-associated element whose form owner the hook follows. */
export type FormAssociatedElement =
  | HTMLInputElement
  | HTMLFieldSetElement
  | HTMLSelectElement
  | HTMLTextAreaElement;

// proto dev/gaps: events a form dispatched, counted for the subscribers whose effects were
// disconnected then (hidden by an `<Activity>`): they get the latest one when shown again.
const counts = new WeakMap<HTMLFormElement, Map<string, { n: number; event: Event }>>();
const counted = new Set<string>();
function countEvents(type: string): void {
  if (counted.has(type) || typeof document === "undefined") return;
  counted.add(type);
  document.addEventListener(
    type,
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      let byType = counts.get(form);
      if (byType === undefined) counts.set(form, (byType = new Map()));
      byType.set(type, { n: (byType.get(type)?.n ?? 0) + 1, event });
    },
    true,
  );
}
const countOf = (form: HTMLFormElement, type: string) => counts.get(form)?.get(type);

interface Subscription {
  readonly form: HTMLFormElement;
  readonly listener: (event: Event) => void;
}

/**
 * Stable subscription to `type` on the form owner of `ref.current` (conventions 3.8 rule 4,
 * generalised for Field, design/components/field-form.md 14).
 *
 * - The owner (`element.form`, which honours the `form` attribute) is re-read after every commit,
 *   but the listener is moved only when the owner changed. It is never removed and re-added on an
 *   ordinary re-render: React's automatic reset after a successful `<form action>` runs in the
 *   commit's mutation phase, between an effect's cleanup and its next run, so a subscription that
 *   followed every commit would miss it.
 * - `handler` always sees the latest committed render's values (`useEffectEvent`).
 * - `ref.current` may be any element: one without a `form` property (a Listbox's List, which
 *   is a Field's control and the reset target of a Listbox without `name` and `required`) has
 *   its nearest `<form>` ancestor as its owner.
 */
export function useFormOwnerEvent(
  ref: RefObject<Element | null>,
  type: string,
  handler: (event: Event, form: HTMLFormElement) => void,
): void {
  const handle = useEffectEvent((event: Event, form: HTMLFormElement) => {
    handler(event, form);
  });
  const subscription = useRef<Subscription | null>(null);
  const missed = useRef<{ form: HTMLFormElement; n: number } | null>(null);

  // No deps on purpose: follows the form owner after every commit (a changed `form` attribute, the
  // element moved to another form), but re-subscribes only when the owner actually changed.
  useLayoutEffect(() => {
    const element = ref.current;
    const form =
      element === null
        ? null
        : "form" in element
          ? ((element as FormAssociatedElement).form ?? null)
          : element.closest("form");
    countEvents(type);
    const hiddenAt = missed.current;
    missed.current = null;
    if (hiddenAt !== null && form !== null && hiddenAt.form === form) {
      const now = countOf(form, type);
      if (now !== undefined && now.n !== hiddenAt.n) handle(now.event, form);
    }
    const current = subscription.current;
    if (current !== null && current.form === form) return;
    if (current !== null) current.form.removeEventListener(type, current.listener);
    subscription.current = null;
    if (form === null) return;
    const listener = (event: Event) => handle(event, form);
    form.addEventListener(type, listener);
    subscription.current = { form, listener };
  });

  // The only place the subscription is torn down: unmount (and StrictMode's simulated unmount,
  // after which the effect above subscribes again).
  useLayoutEffect(
    () => () => {
      const current = subscription.current;
      if (current !== null) {
        current.form.removeEventListener(type, current.listener);
        missed.current = { form: current.form, n: countOf(current.form, type)?.n ?? 0 };
      }
      subscription.current = null;
    },
    [type],
  );
}
