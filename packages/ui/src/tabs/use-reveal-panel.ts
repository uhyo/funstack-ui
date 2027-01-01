"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { announce } from "../internal/announce.js";
import { adviseOnce } from "../internal/dev-warn.js";
import { labelTextOf } from "../internal/form/field-label.js";
import {
  invalidControls,
  isSubmissionAttempt,
  reportAttempt,
  watchSubmissions,
} from "../internal/form/submission-attempt.js";
import { isRendered } from "../internal/is-rendered.js";
import { onRevealRequest, requestReveal } from "../internal/reveal.js";
import type { RevealAnswer } from "../internal/reveal.js";
import { useLatest } from "../internal/use-latest.js";
import { watchUserInput } from "../internal/user-input.js";
import type { TabsContextValue } from "./tabs-context.js";
import { panelValue, tabId } from "./tabs-ids.js";

const isDev = process.env.NODE_ENV !== "production";

interface RevealInProgress {
  readonly control: Element;
  /** The value of the panel around it. */
  readonly value: string;
  /** `null`: a Root further out has the request, and asks this one again once its panel shows. */
  readonly done: RevealAnswer | null;
  /** The selection has been on its way to `value`: from now on, elsewhere means refused. */
  started: boolean;
}

/**
 * Whether the focus is in a control that the user may be editing: a tab that opens now would take
 * what they type to another field.
 */
function isEditing(doc: Document): boolean {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return (
    active !== null &&
    (active.matches("input:not([type=submit], [type=button], [type=reset], [type=image])") ||
      active.matches("select, textarea") ||
      (active as HTMLElement).isContentEditable)
  );
}

/**
 * The `invalid` events that a Root answers. Every Root around the control selects its tab for the
 * event, but the control is reported once, by the outermost (design 5.5 point 4).
 */
const answeredEvents = new WeakSet<Event>();

/** Reports the first invalid control of the form that can be seen; `false` if there is none. */
function reportOnScreen({ form }: HTMLInputElement): boolean {
  if (form == null) return false;
  for (const control of invalidControls(form)) {
    if (!isRendered(control)) continue;
    reportAttempt(control);
    return true;
  }
  return false;
}

/**
 * The panel of `control` was refused, so that Save answers all the same (design 5.5 point 5).
 * `focused`: what had the focus at the attempt; `tab`: the selected one of the Root that refused.
 */
function answerRefusal(
  control: HTMLInputElement,
  focused: Element | null,
  tab: HTMLElement | null,
): void {
  const { body, activeElement: active } = control.ownerDocument;
  // The selection of an outer tab has hidden the button that was pressed.
  const lost =
    focused !== null && !isRendered(focused) && [null, body, focused].includes(active as never);
  // Not when the user has moved on meanwhile: the answer can take as long as the action.
  if ((active !== focused && !lost) || reportOnScreen(control)) return;
  if (lost) tab?.focus();
  const name = labelTextOf(control);
  const message = control.validationMessage;
  announce((lost ? tab : focused) ?? body, name === "" ? message : `${name}: ${message}`);
  if (isDev) {
    adviseOnce(
      `tabs-refused:${tab?.id}`,
      "Tabs.Root: a submission was refused because of a field in a hidden Panel, and the change to " +
        'its tab (`reason: "platform"`) was refused too. The user sees nothing of this. Let that ' +
        "change through, or show a message that says why the tab cannot open.",
    );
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
    const input = watchUserInput(root.ownerDocument.defaultView ?? window);
    const claim = (
      event: Event,
      done: RevealInProgress["done"],
      cause?: Event,
      wanted?: () => boolean,
    ): boolean => {
      const { rootId, deferred, optimistic, select } = latest.current;
      const path = event.composedPath();
      let value: string | null = null;
      for (const node of path) {
        if (node === root) break;
        // This Root's own Panel, not the nearest one: that may belong to a Tabs inside.
        if (node instanceof Element) value ??= panelValue(rootId, node.id);
      }
      if (value === null || value === deferred || wanted?.() === false) return false;
      const control = path[0] as Element;
      request.current = { control, value, done, started: optimistic === value };
      select(value, cause, "platform");
      return true;
    };
    const onInvalid = (event: Event): void => {
      const control = event.composedPath()[0] as HTMLInputElement;
      const { form } = control;
      // A tab changes only for a submission of the user's. Not for a script's check, however often
      // it runs, and not for a submission that a script makes while the user edits (an autosave):
      // the next press of Save shows the tab.
      const wanted = (): boolean =>
        form != null &&
        invalidControls(form).next().value === control &&
        (input.last() === "press" || !isEditing(control.ownerDocument)) &&
        isSubmissionAttempt(form);
      const focused = control.ownerDocument.activeElement;
      const edits = input.edits();
      // Reported again where it can be seen: focus, and the bubble or the Field's message.
      const answered: RevealAnswer = (shown, tab = null) => {
        // The user went on typing while the action ran or the panel loaded: the tab is enough.
        if (input.edits() !== edits) return;
        if (shown) reportAttempt(control);
        else answerRefusal(control, focused, tab);
      };
      const done = answeredEvents.has(event) ? null : answered;
      if (claim(event, done, event, wanted)) answeredEvents.add(event);
    };
    const stop = onRevealRequest(root, claim);
    root.addEventListener("invalid", onInvalid, true);
    const unwatch = watchSubmissions(root);
    return () => {
      stop();
      input.release();
      unwatch();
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
      if (done === null) return;
      // After the renders that this commit's effects scheduled: a Field in the Panel listens to
      // its control again only then.
      queueMicrotask(() => {
        if (control.isConnected) requestReveal(control, done);
      });
    } else if (optimistic === value) {
      wanted.started = true;
    } else if (wanted.started && !pending) {
      request.current = null;
      const { rootId } = latest.current;
      const doc = control.ownerDocument;
      done?.(false, optimistic === null ? null : doc.getElementById(tabId(rootId, optimistic)));
    }
  }, [deferred, optimistic, pending, latest]);
}
