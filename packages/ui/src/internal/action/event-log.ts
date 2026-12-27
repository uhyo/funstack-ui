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
   * `ValueSet`). Called only when a provider listens and the value is not withheld. It returns a
   * new array, never one the state keeps (16.2 item 1). Default: the value, copied.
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

/** The `autocomplete` tokens of a password and a one-time code field (16.7). */
const SECRET_TOKENS = new Set(["current-password", "new-password", "one-time-code"]);

/** Every token of a payment card starts with this: `cc-number`, `cc-csc`, `cc-exp`, `cc-name`. */
const CARD_TOKEN = "cc-";

/**
 * Whether the log must never carry the text of this input (16.7 item 4), with or without
 * `typedValues`. No input to look at (`null`, or a wrapper a `render` put the ref on) counts as
 * secret: what cannot be checked is withheld.
 */
export function isSecretInput(input: Element | null): boolean {
  if (input === null || !(input.localName === "input" || input.localName === "textarea"))
    return true;
  if ((input as HTMLInputElement).type === "password") return true;
  const autocomplete = input.getAttribute("autocomplete");
  if (autocomplete === null) return false;
  return autocomplete
    .toLowerCase()
    .split(/\s+/)
    .some((token) => token.startsWith(CARD_TOKEN) || SECRET_TOKENS.has(token));
}

/** A copy of a value of plain data (16.2 item 1): an array, Grid's sort object, or a primitive. */
function copyOf(value: unknown): unknown {
  if (Array.isArray(value)) return [...value];
  return typeof value === "object" && value !== null ? { ...value } : value;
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
 * Arrays and objects are copies: the dispatch goes on to use its own, so an `onEvent` that edits
 * an entry changes nothing else (16.2 item 1).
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
        value: value === undefined ? copyOf(next) : value(next),
        ...(added !== undefined && { added: [...added] }),
        ...(removed !== undefined && { removed: [...removed] }),
      }),
      reason,
      scope: node.scope,
    };
  });
}
