"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { supportsUserInvalid } from "../internal/form/validity.js";
import { isRendered } from "../internal/is-rendered.js";
import { onRevealRequest, requestReveal } from "../internal/reveal.js";
import { useLatest } from "../internal/use-latest.js";
import type { TabsContextValue } from "./tabs-context.js";
import { panelValue } from "./tabs-ids.js";

interface RevealInProgress {
  readonly control: Element;
  /** The value of the panel around it. */
  readonly value: string;
  readonly done: (shown: boolean) => void;
  /** The selection has been on its way to `value`: from now on, elsewhere means refused. */
  started: boolean;
}

/** The controls of `form` that block the submission, in document order. */
function* invalidControls(form: HTMLFormElement): Generator<HTMLInputElement> {
  for (const element of form.elements) {
    const { willValidate, validity } = element as HTMLInputElement;
    if (willValidate && !validity.valid) yield element as HTMLInputElement;
  }
}

function isFirstInvalid(control: HTMLInputElement): boolean {
  const { form } = control;
  return form == null || invalidControls(form).next().value === control;
}

/** The panel was refused: the first invalid control that can be seen, so that Save answers. */
function reportOnScreen({ form }: HTMLInputElement): void {
  if (form == null) return;
  for (const control of invalidControls(form)) {
    if (isRendered(control)) return void control.reportValidity();
  }
}

/**
 * Selects the tab of an unselected Panel when something inside must be seen (design 5.5): the
 * first invalid control of a submission attempt, which the browser cannot focus while it is
 * hidden, and the control of a server error (`requestReveal`). Once the Panel is the committed
 * selection the request goes on to a Tabs inside it, and is answered when none is left.
 *
 * The Root listens, not the Panel: the effects of a Panel hidden by `<Activity>` are stopped, and
 * so are those of a Root inside one, which therefore does not take part before it is shown.
 */
export function useRevealPanel(ctx: TabsContextValue): void {
  const { rootRef, deferred, optimistic, pending } = ctx;
  const latest = useLatest(ctx);
  const request = useRef<RevealInProgress | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (root === null) return;
    const claim = (event: Event, done: (shown: boolean) => void, cause?: Event): boolean => {
      const { rootId, deferred, optimistic, select } = latest.current;
      const path = event.composedPath();
      let value: string | null = null;
      for (const node of path) {
        if (node === root) break;
        // This Root's own Panel, not the nearest one: that may belong to a Tabs inside.
        if (node instanceof Element) value ??= panelValue(rootId, node.id);
      }
      if (value === null || value === deferred) return false;
      const control = path[0] as Element;
      request.current = { control, value, done, started: optimistic === value };
      select(value, cause, "platform");
      return true;
    };
    const onInvalid = (event: Event): void => {
      const control = event.composedPath()[0] as HTMLInputElement;
      // A submission attempt sets user validity before it validates; a script's `checkValidity()`
      // does not (field-form.md 2.5).
      if (supportsUserInvalid() && !control.matches(":user-invalid")) return;
      if (!isFirstInvalid(control)) return;
      // Reported again where it can be seen: focus, and the bubble or the Field's message.
      const focused = control.ownerDocument.activeElement;
      const answered = (shown: boolean): void => {
        if (shown) control.reportValidity();
        // Not when the user has moved on meanwhile: the answer can take as long as the action.
        else if (control.ownerDocument.activeElement === focused) reportOnScreen(control);
      };
      claim(event, answered, event);
    };
    const stop = onRevealRequest(root, claim);
    root.addEventListener("invalid", onInvalid, true);
    return () => {
      stop();
      root.removeEventListener("invalid", onInvalid, true);
      request.current = null;
    };
  }, [rootRef, latest]);

  useEffect(() => {
    const wanted = request.current;
    if (wanted === null) return;
    const { control, value, done } = wanted;
    if (deferred === value) {
      request.current = null;
      // After the renders that this commit's effects scheduled: a Field in the Panel listens to
      // its control again only then.
      queueMicrotask(() => {
        if (control.isConnected) requestReveal(control, done);
      });
    } else if (optimistic === value) {
      wanted.started = true;
    } else if (wanted.started && !pending) {
      request.current = null;
      done(false);
    }
  }, [deferred, optimistic, pending]);
}
