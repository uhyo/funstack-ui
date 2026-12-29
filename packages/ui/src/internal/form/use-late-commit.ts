"use client";
import { use, useCallback, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { afterDispatch } from "../after-dispatch.js";
import { useLatest } from "../use-latest.js";
import { FieldContext } from "./field-context.js";
import { useFormOwnerEvent } from "./use-form-owner-event.js";

const isDev = process.env.NODE_ENV !== "production";

export interface LateCommitOptions {
  /** A form-associated element of the control, for the form's events. */
  readonly element: RefObject<Element | null>;
  /** Whether `node` is one of the control's own elements. */
  readonly owns: (node: EventTarget | null) => boolean;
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
 * of the control (a Field re-renders it when its validity changes) and after a `change` in the
 * form, in the DOM as it is then. A check that finds the value invalid writes nothing, so a
 * `validate` that is a new function at every render causes no loop, and a commit ends the kept
 * value, so there is one.
 *
 * Waits while the user is typing in another field of the form: `1` on the way to `12` may make
 * this value valid for one keystroke. That field's `change` or blur is the end of it.
 */
export function useLateCommit(options: LateCommitOptions): void {
  const latest = useLatest(options);
  const refresh = use(FieldContext)?.refresh;
  const { element } = options;
  /** The field of the form that got an `input` with no `change` or blur since. */
  const typing = useRef<EventTarget | null>(null);
  const queued = useRef(false);

  const check = useCallback(() => {
    const { element, isKept, isValid, commit } = latest.current;
    if (element.current === null || !isKept()) return;
    // The message too: a changed `max` has another one, and none if the value fits now.
    refresh?.();
    if (typing.current !== null && isActive(typing.current)) return;
    if (isValid()) commit();
  }, [latest, refresh]);

  useLayoutEffect(() => {
    if (queued.current || !options.isKept()) return;
    queued.current = true;
    // After the effects of this commit: a Field writes the validity of a new `validate` in one.
    queueMicrotask(() => {
      queued.current = false;
      check();
    });
  });

  useFormOwnerEvent(element, "input", (event) => {
    if (!options.owns(event.target)) typing.current = event.target;
  });
  const settled = (event: Event): void => {
    // After the other field's own commit, which a blur of the same task may make.
    afterDispatch(event, () => {
      if (typing.current === event.target) typing.current = null;
      check();
    });
  };
  useFormOwnerEvent(element, "change", settled);
  useFormOwnerEvent(element, "focusout", settled);
}

function isActive(target: EventTarget): boolean {
  if (!(target instanceof Element)) return false;
  return (target.getRootNode() as Document | ShadowRoot).activeElement === target;
}

/**
 * Development advice (conventions 9.5), once per control, for a commit that was refused as invalid
 * where nobody can see why: no Field, or a Field without a `Field.Error`. Returns a function for
 * the refusal; `explained` is what the control knows of an explanation of the consumer's own.
 */
export function useRefusalAdvice(component: string): (explained: boolean) => void {
  const field = use(FieldContext);
  const showsError = field?.showsError;
  const inField = field !== null;
  const warned = useRef(false);
  return useCallback(
    (explained: boolean) => {
      if (!isDev || warned.current || explained || showsError?.() === true) return;
      warned.current = true;
      console.warn(
        `${component}: a value was not saved because it is invalid, and the page does not say ` +
          "why. The commit action is not called for an invalid value. " +
          (inField
            ? "Render a Field.Error in the Field.Root."
            : "Put the control in a Field.Root with a Field.Error, or show a message for " +
              "[data-unsaved] and name it in aria-describedby."),
      );
    },
    [component, inField, showsError],
  );
}

/** The consumer describes `element` with text of their own. */
export function hasOwnDescription(element: Element | null, inField: boolean): boolean {
  if (element === null) return true;
  return (
    element.hasAttribute("aria-errormessage") ||
    // Inside a Field the attribute is the Field's too.
    (!inField && element.hasAttribute("aria-describedby"))
  );
}
