"use client";
import { createContext } from "react";
import type { RefObject } from "react";
import type { ChangeReason, EventLogEntry } from "../types.js";
import { callUrgentHandler } from "./call-urgent-handler.js";

/**
 * One `EventLogProvider` (conventions 16.1): its parent, its `scope` (one frozen array per
 * provider, its parent's when it has no `id`, 16.3) and its `onEvent`, read through a ref so that
 * a new function changes no context value.
 */
export interface EventLogNode {
  readonly parent: EventLogNode | null;
  readonly scope: readonly string[];
  readonly handler: RefObject<((entry: EventLogEntry) => void) | undefined>;
}

/** The innermost provider above a state owner; `null` outside every provider (16.4). */
export const EventLogContext = createContext<EventLogNode | null>(null);

/**
 * Emits one entry (conventions 16.2, 16.4): calls every `onEvent` from `node` upwards, innermost
 * first, each with the same entry object, under the handler rule of 2.1 (`callUrgentHandler`: a
 * throw or a rejected promise goes to `reportError`, and the next provider is still called).
 * Outside every provider it returns at once, and no entry is built while no provider listens.
 */
export function emitEventLog(
  node: EventLogNode | null,
  kind: EventLogEntry["kind"],
  component: string,
  state: string,
  value: unknown,
  reason: ChangeReason,
): void {
  let entry: EventLogEntry | undefined;
  for (let current = node; current !== null; current = current.parent) {
    const handler = current.handler.current;
    if (handler === undefined) continue;
    entry ??= { kind, component, state, value, reason, scope: node!.scope };
    callUrgentHandler(handler, entry);
  }
}
