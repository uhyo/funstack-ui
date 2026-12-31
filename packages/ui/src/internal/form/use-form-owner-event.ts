"use client";
import { useEffectEvent, useInsertionEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

/** A form-associated element whose form owner the hook follows. */
export type FormAssociatedElement =
  | HTMLInputElement
  | HTMLFieldSetElement
  | HTMLSelectElement
  | HTMLTextAreaElement;

/** The last `reset` of a form whose subscriber is hidden. */
interface Missed {
  readonly form: HTMLFormElement;
  event: Event | null;
  readonly stop: () => void;
}

function watchReset(form: HTMLFormElement): Missed {
  const listener = (event: Event): void => {
    missed.event = event;
  };
  form.addEventListener("reset", listener);
  const missed: Missed = {
    form,
    event: null,
    stop: () => form.removeEventListener("reset", listener),
  };
  return missed;
}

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
 * - While the caller is hidden (`<Activity>`, a Suspense fallback) the subscription is off. A
 *   `reset` of that form meanwhile is handled when the caller is shown again (internal-hooks.md
 *   3.8 rule 11); the other types tell of an edit or a submission that is over by then.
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
  const missed = useRef<Missed | null>(null);
  // An insertion effect's cleanup runs at the unmount only, before the layout effects' there.
  const gone = useRef(false);
  useInsertionEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      missed.current?.stop();
      missed.current = null;
    };
  }, []);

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
    const hidden = missed.current;
    missed.current = null;
    hidden?.stop();
    if (hidden !== null && hidden.event !== null && hidden.form === form) {
      handle(hidden.event, form);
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

  // The only place the subscription is torn down: unmount, a hide, and StrictMode's simulated
  // unmount (after the last two the effect above subscribes again).
  useLayoutEffect(
    () => () => {
      const current = subscription.current;
      subscription.current = null;
      if (current === null) return;
      current.form.removeEventListener(type, current.listener);
      if (type === "reset" && !gone.current) missed.current = watchReset(current.form);
    },
    [type],
  );
}
