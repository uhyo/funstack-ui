"use client";
import { use, useMemo } from "react";
import type { ReactNode } from "react";
import { EventLogContext } from "../internal/action/event-log.js";
import type { EventLogNode } from "../internal/action/event-log.js";
import type { EventLogEntry } from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";

/** Props of `EventLogProvider` (conventions 16.1). All are optional. */
export interface EventLogProviderProps {
  /**
   * Called with every entry from a state owner below this provider: a request where the owner's
   * action is or would be asked, a fact where it is or would be told (conventions 16). Called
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
  /**
   * Whether the entries of the controls below carry the text the user typed: the `value` of a
   * `TextField`, a `NumberField`, a `DateField`, a `DatePicker` and a `Combobox` with `allowCustomValue`. Without it their
   * entries have no `value`. Put it on a provider around the one control whose text you have
   * decided to log (a search box), not on the provider at the root. `false` turns it off again
   * below a provider that set it.
   *
   * A `TextField`, `NumberField`, `DateField` or `DatePicker` never carries its value when its input has `type="password"`
   * or one of these `autocomplete` tokens: `current-password`, `new-password`, `one-time-code`,
   * or any that starts with `cc-`. Nothing else is recognised: a password shown as text without
   * its token is logged. The rule does not protect a `Combobox`: never put `typedValues` around
   * one that takes a secret.
   *
   * @defaultValue the provider's above; `false` at the top
   */
  typedValues?: boolean;
  children?: ReactNode;
}

const EMPTY: readonly string[] = Object.freeze([]);

/**
 * The app-level event log (conventions 16): logging and analytics observe what the components
 * below do, without a prop on any part. No DOM; with only `id` it labels, with only `onEvent` it
 * listens, with only `typedValues` it marks the controls whose typed text may be logged.
 * Re-renders nothing below it when it re-renders with a new `onEvent`; only a changed `id` or
 * `typedValues` does.
 *
 * @see https://ui.funstack.work/concepts/event-log
 */
export function EventLogProvider({ onEvent, id, typedValues, children }: EventLogProviderProps) {
  const parent = use(EventLogContext);
  const handler = useLatest(onEvent);
  const parentScope = parent?.scope ?? EMPTY;
  const typed = typedValues ?? parent?.typedValues ?? false;
  const node = useMemo<EventLogNode>(
    () => ({
      parent,
      scope: id === undefined ? parentScope : Object.freeze([...parentScope, id]),
      typedValues: typed,
      handler,
    }),
    [parent, parentScope, id, typed, handler],
  );
  return <EventLogContext value={node}>{children}</EventLogContext>;
}

EventLogProvider.displayName = "EventLogProvider";
