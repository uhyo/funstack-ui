"use client";
import { use, useInsertionEffect, useLayoutEffect, useRef, useState } from "react";
import { afterDispatch } from "../internal/after-dispatch.js";
import type { FormContextValue } from "../internal/form/field-context.js";
import { RECHECK_EVENT } from "../internal/form/submit-gate.js";
import { ConcealedContext, UnseenContentContext } from "../internal/unseen-content.js";
import { useLatest } from "../internal/use-latest.js";

export interface UseHiddenSlotOptions<C extends { readonly element: HTMLElement }> {
  /** The Field's `useId`. */
  readonly id: string;
  /** The Field's control, read as the Field is being hidden. */
  readonly control: () => C | null;
  /** The control inside the Field's element, for a Field that was never shown. */
  readonly controlWithin: (root: HTMLElement) => C | null;
  /** Writes the custom validity of that control from the DOM, and nothing else. */
  readonly write: (control: C) => void;
  /** An edit of the form, or a submission: no server error blocks any more. */
  readonly release: () => void;
  readonly form: Pick<FormContextValue, "watchFields"> | null;
  /** The rule: the slot is written again after a commit that changed one of these. */
  readonly rule: readonly unknown[];
}

/**
 * Keeps the custom validity of a Field's control up to date while an `<Activity>` hides the Field
 * (field-form.md 2.6): its control is still in the form, which would otherwise post what `validate`
 * refuses, or be blocked by an error that was corrected elsewhere. The Field's own effects are
 * cleaned up then, so this listens to the form from the hide to the next show or the unmount, which
 * an insertion effect's cleanup tells apart (`<Activity>` does not run it; pinned by
 * `use-hidden-slot.test.tsx`). No state is written, nothing is shown or spoken.
 *
 * Returns the attribute that lets it find the element of a Field that was never shown, which has
 * no refs yet: only under a hider that says so (`UnseenContentContext`).
 */
export function useHiddenSlot<C extends { readonly element: HTMLElement }>(
  options: UseHiddenSlotOptions<C>,
): { readonly "data-fsui-unseen"?: string } {
  const unseen = use(UnseenContentContext);
  /** Not shown since it mounted. */
  const [neverShown, setNeverShown] = useState(unseen !== null);
  if (neverShown && unseen === null) setNeverShown(false);
  const latest = useLatest({ ...options, unseen });
  const stop = useRef<(() => void) | null>(null);
  const write = useRef<(() => void) | null>(null);
  const mounted = useRef(false);

  const leave = useRef((): void => {
    stop.current?.();
    stop.current = null;
    write.current = null;
  }).current;

  const enter = useRef((control: C): void => {
    leave();
    const { element } = control;
    const update = (): void => {
      // Taken out of the page without an unmount of the Field: not ours any more.
      if (element.isConnected) latest.current.write(control);
      else leave();
    };
    write.current = update;
    update();
    const unwatch = latest.current.form?.watchFields((edit) => {
      if (edit) latest.current.release();
      update();
    });
    const form = ownerForm(element);
    const onEdit = (event: Event): void => {
      if (event.type === "input") latest.current.release();
      update();
      // Again from the value React settles on, as for a Field on screen (field-form.md 2.4).
      afterDispatch(event, () => write.current?.());
    };
    const onSubmit = (): void => latest.current.release();
    const onReset = (event: Event): void =>
      void afterDispatch(event, () => {
        if (event.defaultPrevented) return;
        latest.current.release();
        write.current?.();
      });
    form?.addEventListener("input", onEdit);
    form?.addEventListener("change", onEdit);
    form?.addEventListener(RECHECK_EVENT, update);
    form?.addEventListener("submit", onSubmit);
    form?.addEventListener("reset", onReset);
    stop.current = () => {
      unwatch?.();
      form?.removeEventListener("input", onEdit);
      form?.removeEventListener("change", onEdit);
      form?.removeEventListener(RECHECK_EVENT, update);
      form?.removeEventListener("submit", onSubmit);
      form?.removeEventListener("reset", onReset);
    };
  }).current;

  useInsertionEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      leave();
    };
  }, [leave]);

  const hide = useRef((): void => {
    const control = mounted.current ? latest.current.control() : null;
    if (control !== null) enter(control);
  }).current;
  const concealed = use(ConcealedContext);
  useLayoutEffect(() => {
    if (concealed) return;
    leave();
    return hide;
  }, [hide, leave, concealed]);

  // In a microtask: the whole commit is in the DOM then. Nothing to do for a Field on screen, which
  // has no `write` and no `unseen`.
  useInsertionEffect(() => {
    queueMicrotask(() => {
      if (!mounted.current) return;
      const { id, unseen, controlWithin } = latest.current;
      if (write.current !== null) write.current();
      else if (unseen !== null) {
        const root = unseen.current?.querySelector<HTMLElement>(`[data-fsui-unseen="${id}"]`);
        const control = root == null ? null : controlWithin(root);
        if (control !== null) enter(control);
      }
    });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, options.rule);

  return !neverShown || unseen === null ? {} : { "data-fsui-unseen": options.id };
}

function ownerForm(element: HTMLElement): HTMLFormElement | null {
  return "form" in element ? ((element as HTMLInputElement).form ?? null) : element.closest("form");
}
