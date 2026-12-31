"use client";
import { createContext, use, useInsertionEffect, useLayoutEffect, useMemo, useState } from "react";
import type { RefObject } from "react";
import { gateCommitted, registerGateOwner } from "../internal/form/submit-gate.js";
import type { GateOwner, GateScope } from "../internal/form/submit-gate.js";

/** A kept Panel of a Root, or of a Root inside it. */
interface PanelRecord {
  readonly hidden: boolean;
  /** Of the Panel's own render, outside its `<Activity>`. */
  readonly asked: number;
  /** Of the content's, inside it. */
  readonly done: number;
}

/** The Panels of one Root (design 5.9 point 2). */
class PanelScope implements GateScope {
  private readonly panels = new Map<object, PanelRecord>();
  write(key: object, part: Partial<PanelRecord>): void {
    const before = this.panels.get(key) ?? { hidden: false, asked: -1, done: -1 };
    this.panels.set(key, { ...before, ...part });
  }
  remove(key: object): void {
    this.panels.delete(key);
  }
  hides(): boolean {
    return [...this.panels.values()].some(({ hidden }) => hidden);
  }
  caughtUp(tick: number): boolean {
    return [...this.panels.values()].every(({ asked, done }) => asked >= tick && done >= tick);
  }
}

interface Gate {
  readonly owner: GateOwner;
  /** This Root's, and those of the Roots around it. */
  readonly scopes: readonly PanelScope[];
  /** The newest request of this Root or of one around it. */
  readonly tick: number;
}

const GateContext = createContext<Gate | null>(null);
export const TabsGateProvider = GateContext.Provider;

/**
 * Makes the Root an owner of the submit gate: `gate` is for `TabsGateProvider`, and `held` is
 * `true` while a submission waits for its hidden Panels.
 */
export function useSubmitGate(rootRef: RefObject<HTMLElement | null>): {
  readonly gate: Gate;
  readonly held: boolean;
} {
  const outer = use(GateContext);
  const [requested, request] = useState(0);
  const [held, setHeld] = useState(false);
  const [scope] = useState(() => new PanelScope());
  const parent = outer?.owner ?? null;
  const owner = useMemo<GateOwner>(
    () => ({ scope, element: () => rootRef.current, parent, request, setHeld, name: "Tabs.Root" }),
    [scope, rootRef, parent],
  );
  const outerScopes = outer?.scopes;
  const scopes = useMemo(() => [scope, ...(outerScopes ?? [])], [scope, outerScopes]);
  const tick = Math.max(requested, outer?.tick ?? 0);
  useLayoutEffect(() => registerGateOwner(owner), [owner]);
  const gate = useMemo(() => ({ owner, scopes, tick }), [owner, scopes, tick]);
  return { gate, held };
}

/**
 * Registers a Panel that keeps its content in an `<Activity>` (`kept`). Insertion effects, which
 * run in hidden content too, where this Panel is if its Root is in a hidden Panel. Returns the key
 * for the `GateMark` inside.
 */
export function useGatedPanel(kept: boolean, hidden: boolean): object {
  const { scopes, tick } = use(GateContext)!;
  const [key] = useState(() => ({}));
  useInsertionEffect(() => {
    if (!kept) return;
    for (const scope of scopes) scope.write(key, { hidden, asked: tick });
    gateCommitted();
  }, [scopes, key, kept, hidden, tick]);
  useInsertionEffect(() => {
    if (!kept) return;
    return () => {
      for (const scope of scopes) scope.remove(key);
      gateCommitted();
    };
  }, [scopes, key, kept]);
  return key;
}

/** Inside the `<Activity>`: its content has committed. */
export function GateMark({ panel }: { panel: object }): null {
  const { scopes, tick } = use(GateContext)!;
  useInsertionEffect(() => {
    for (const scope of scopes) scope.write(panel, { done: tick });
    gateCommitted();
  }, [scopes, panel, tick]);
  return null;
}
