"use client";
import { use, useEffect, useLayoutEffect, useRef } from "react";
import { supportsUserInvalid } from "../internal/form/validity.js";
import { holdInvalid } from "../internal/form/submit-gate.js";
import { onRevealRequest, requestReveal } from "../internal/reveal.js";
import { ConcealedContext } from "../internal/unseen-content.js";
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

/** The first control of its form, in document order, that blocks the submission. */
function isFirstInvalid(control: Element): boolean {
  const { form } = control as HTMLInputElement;
  if (form == null) return true;
  for (const element of form.elements) {
    const { willValidate, validity } = element as HTMLInputElement;
    if (willValidate && !validity.valid) return element === control;
  }
  return false;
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
  const concealed = use(ConcealedContext);
  const request = useRef<RevealInProgress | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    // A Root in a concealed Panel acts as in a hidden one.
    if (root === null || concealed) return;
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
      const first = isFirstInvalid(control);
      // The panel may be behind (design 5.9 point 4).
      if (holdInvalid(control, first)) {
        // Also for the browser, which logs an error for a control that it cannot focus.
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!first) return;
      // Reported again where it can be seen: focus, and the bubble or the Field's message.
      claim(event, (shown) => void (shown && control.reportValidity()), event);
    };
    const stop = onRevealRequest(root, claim);
    root.addEventListener("invalid", onInvalid, true);
    return () => {
      stop();
      root.removeEventListener("invalid", onInvalid, true);
      request.current = null;
    };
  }, [rootRef, latest, concealed]);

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
