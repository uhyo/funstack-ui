"use client";
import { createContext } from "react";
import type { RefObject } from "react";
import type { ActionDetails, ChangeReason, EventLogEntry } from "../types.js";
import { callUrgentHandler } from "./call-urgent-handler.js";

/**
 * One `EventLogProvider` (conventions 16.1): its parent, its `scope` (one frozen array per
 * provider, its parent's when it has no `id`, 16.3), whether the typed states below carry their
 * value (its `typedValues`, else its parent's, 16.7) and its `onEvent`, read through a ref so that
 * a new function changes no context value.
 */
export interface EventLogNode {
  readonly parent: EventLogNode | null;
  readonly scope: readonly string[];
  readonly typedValues: boolean;
  readonly handler: RefObject<((entry: EventLogEntry) => void) | undefined>;
}

/** The innermost provider above a state owner; `null` outside every provider (16.4). */
export const EventLogContext = createContext<EventLogNode | null>(null);

/**
 * How a state owner names its request entries (the `log` option of `useControllableAction`,
 * `internal-hooks.md` 3.4). `T` is the value as the hook holds it.
 */
export interface EventLogOptions<T> {
  /** The component as imported (16.2): `"Listbox"`, not the part. */
  readonly component: string;
  /** The state, named as its controlled prop: `"value"`, `"open"`. */
  readonly state: string;
  /**
   * The value as the state's action receives it, for a state the hook holds in another shape (a
   * `ValueSet`). Called only when a provider listens and the value is not withheld. Default: the
   * value itself.
   */
  readonly value?: ((next: T) => unknown) | undefined;
  /**
   * Set for a **typed** state (16.7): the user typed the value, or may have. Its entries carry no
   * `value`, `added` or `removed`, except under a provider with `typedValues`, and there only
   * when `isSecretInput` is false for this element at the dispatch: the control's input, `null`
   * when there is none. Omitted for a chosen state.
   */
  readonly typed?: (() => Element | null) | undefined;
}

/** The `autocomplete` tokens of a password, a one-time code and a payment-card field (16.7). */
const SECRET_TOKENS = new Set([
  "current-password",
  "new-password",
  "one-time-code",
  "cc-number",
  "cc-csc",
]);

/**
 * Whether the log must never carry the text of this input (16.7 item 4), with or without
 * `typedValues`. No input to look at counts as secret: what cannot be checked is withheld.
 */
export function isSecretInput(input: Element | null): boolean {
  if (input === null) return true;
  if ((input as HTMLInputElement).type === "password") return true;
  const autocomplete = input.getAttribute("autocomplete");
  if (autocomplete === null) return false;
  return autocomplete
    .toLowerCase()
    .split(/\s+/)
    .some((token) => SECRET_TOKENS.has(token));
}

/**
 * Emits one entry (conventions 16.4): calls every `onEvent` from `node` upwards, innermost
 * first, each with the same entry object, under the handler rule of 2.1 (`callUrgentHandler`: a
 * throw or a rejected promise goes to `reportError`, and the next provider is still called).
 * `build` runs once, for the first provider that listens, so no entry (and no array in it) is
 * built while none does.
 */
export function emitEntry(node: EventLogNode, build: () => EventLogEntry): void {
  let entry: EventLogEntry | undefined;
  for (let current: EventLogNode | null = node; current !== null; current = current.parent) {
    const handler = current.handler.current;
    if (handler === undefined) continue;
    entry ??= build();
    callUrgentHandler(handler, entry);
  }
}

/**
 * Emits one entry of a state that is never withheld (an overlay's or a JS-free Collapsible's
 * `open`), for an owner that logs by itself. Outside every provider it returns at once.
 */
export function emitEventLog(
  node: EventLogNode | null,
  kind: EventLogEntry["kind"],
  component: string,
  state: string,
  value: unknown,
  reason: ChangeReason,
): void {
  if (node === null) return;
  emitEntry(node, () => ({ kind, component, state, value, reason, scope: node.scope }));
}

/**
 * Emits the `"request"` entry of a dispatch of `useControllableAction` (conventions 16.5):
 * `reason`, `added` and `removed` are the dispatch's `details`', `next` its value. This is the
 * one place a value is withheld (16.7): a withheld one is an absent key, never `undefined`.
 */
export function emitRequest<T>(
  node: EventLogNode,
  log: EventLogOptions<T>,
  next: T,
  details: ActionDetails,
): void {
  emitEntry(node, () => {
    const { component, state, value, typed } = log;
    const { reason, added, removed } = details as ActionDetails &
      Partial<Pick<EventLogEntry, "added" | "removed">> & { readonly reason: ChangeReason };
    const carried = typed === undefined || (node.typedValues && !isSecretInput(typed()));
    return {
      kind: "request",
      component,
      state,
      ...(carried && {
        value: value === undefined ? next : value(next),
        ...(added !== undefined && { added }),
        ...(removed !== undefined && { removed }),
      }),
      reason,
      scope: node.scope,
    };
  });
}
