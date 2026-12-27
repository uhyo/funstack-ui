"use client";
import { use, useCallback, useRef } from "react";
import { EventLogContext } from "./event-log.js";
import type { EventLogNode } from "./event-log.js";
import { isOwnSummaryClick } from "../details-summary.js";
import type { ChangeReason } from "../types.js";
import { useLatest } from "../use-latest.js";

/**
 * The event log of a JS-free `<details>` (conventions 16.8), shared by `Collapsible.Root` and
 * `Accordion.Item`: one call of `emit` per change of `details.open`, at its `toggle`, and one for
 * an element found toggled when it attaches (before hydration). `rendered` is the `open` React
 * rendered.
 *
 * Returns what to call from the part's own callback ref, whose cleanup is returned. `undefined`
 * while disabled or outside every provider: no listener exists there, and nothing runs on a
 * toggle. No React state is written, so nothing re-renders.
 */
export function useDetailsLog(
  enabled: boolean,
  rendered: boolean,
  emit: (node: EventLogNode, open: boolean, reason: ChangeReason) => void,
): ((element: HTMLDetailsElement) => () => void) | undefined {
  // Conditional: a library-mode Item owns no state and does not read the log (16.4).
  const node = enabled ? use(EventLogContext) : null;
  const latest = useLatest({ node, rendered, emit });
  /** The `open` last logged, per element: kept while an `<Activity>` hides the part. */
  const logged = useRef(new WeakMap<HTMLDetailsElement, boolean>());

  const attach = useCallback(
    (element: HTMLDetailsElement) => {
      /** The latest click the browser may turn into a toggle; used up by the next `toggle`. */
      let press: Event | null = null;
      const note = (reason: ChangeReason): void => {
        const { node, rendered, emit } = latest.current;
        const { open } = element;
        if (open === (logged.current.get(element) ?? rendered)) return;
        logged.current.set(element, open);
        if (node !== null) emit(node, open, reason);
      };
      const onClick = (event: Event): void => {
        if (isOwnSummaryClick(event, element)) press = event;
      };
      const onToggle = (): void => {
        // Read here and not at the click: React's handlers run after this listener, a disabled
        // Trigger's `preventDefault()` included.
        const pressed = press !== null && !press.defaultPrevented;
        press = null;
        note(pressed ? "activate" : "platform");
      };
      element.addEventListener("click", onClick);
      element.addEventListener("toggle", onToggle);
      note("platform");
      return () => {
        element.removeEventListener("click", onClick);
        element.removeEventListener("toggle", onToggle);
      };
    },
    [latest],
  );
  return node === null ? undefined : attach;
}
