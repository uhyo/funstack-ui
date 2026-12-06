"use client";
import { use, useMemo } from "react";
import type { ReactNode } from "react";
import { EventLogContext } from "../internal/action/event-log.js";
import type { EventLogNode } from "../internal/action/event-log.js";
import type { EventLogEntry } from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";

/** Props of `EventLogProvider` (conventions 16.1). Both are optional. */
export interface EventLogProviderProps {
  /**
   * Called with every entry from a state owner below this provider: a request where the owner's
   * action is or would be called, a fact where its fact handler is (conventions 16). Called
   * synchronously, outside any Transition, and not awaited: it never delays or changes a
   * component. Nested providers are all called, innermost first, with the same entry. A throw
   * or a rejected promise goes to `reportError`.
   */
  onEvent?: (entry: EventLogEntry) => void;
  /**
   * A label: the entries from below carry it in `scope`, after the ids of the providers above.
   * Key the provider with the instance it labels (a row), so that the `id` never changes.
   */
  id?: string;
  children?: ReactNode;
}

const EMPTY: readonly string[] = Object.freeze([]);

/**
 * The app-level event log (conventions 16): logging and analytics observe what the components
 * below do, without a prop on any part. No DOM; with only `id` it labels, with only `onEvent` it
 * listens. Re-renders nothing below it when it re-renders with a new `onEvent`; only a changed
 * `id` does.
 *
 * @see https://ui.funstack.work/concepts/event-log
 */
export function EventLogProvider({ onEvent, id, children }: EventLogProviderProps) {
  const parent = use(EventLogContext);
  const handler = useLatest(onEvent);
  const parentScope = parent?.scope ?? EMPTY;
  const node = useMemo<EventLogNode>(
    () => ({
      parent,
      scope: id === undefined ? parentScope : Object.freeze([...parentScope, id]),
      handler,
    }),
    [parent, parentScope, id, handler],
  );
  return <EventLogContext value={node}>{children}</EventLogContext>;
}

EventLogProvider.displayName = "EventLogProvider";
