"use client";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { RefObject } from "react";
import { gateCommitted, registerGateOwner } from "../internal/form/submit-gate.js";
import type { GateOwner, GateScope } from "../internal/form/submit-gate.js";
import { useSyncLaneState } from "../internal/use-sync-lane-state.js";

/** A kept Panel of a Root, or of a Root inside it. */
interface PanelRecord {
  readonly hidden: boolean;
  /** The Panel's element, while it is in the document. */
  readonly element: () => Element | null;
  /** The request that the Panel's own render has seen, outside its `<Activity>`. */
  readonly asked: number;
  /** And that its content has answered, inside it. */
  readonly done: number;
}

/** The Panels of one Root (design 5.9 points 2 and 3). */
class PanelScope implements GateScope {
  private readonly panels = new Map<object, PanelRecord>();
  write(key: object, part: Partial<PanelRecord>): void {
    const before = this.panels.get(key) ?? {
      hidden: false,
      element: () => null,
      asked: -1,
      done: -1,
    };
    this.panels.set(key, { ...before, ...part });
  }
  remove(key: object): void {
    this.panels.delete(key);
  }
  hides(content?: Element): boolean {
    return [...this.panels.values()].some(
      ({ hidden, element }) =>
        hidden && (content === undefined || element()?.contains(content) === true),
    );
  }
  caughtUp(tick: number): boolean {
    return [...this.panels.values()].every(({ asked, done }) => asked >= tick && done >= tick);
  }
  toReveal(form: HTMLFormElement): readonly object[] {
    const controls = [...form.elements];
    return [...this.panels]
      .filter(([, { hidden, element }]) => {
        const panel = element();
        return hidden && panel !== null && controls.some((control) => panel.contains(control));
      })
      .map(([key]) => key);
  }
}

interface Gate {
  readonly owner: GateOwner;
  /** This Root's, and those of the Roots around it. */
  readonly scopes: readonly PanelScope[];
  /** The newest request of this Root or of one around it. */
  readonly tick: number;
  /** The Panels that it renders as shown content, concealed. */
  readonly revealed: ReadonlySet<object>;
}

const GateContext = createContext<Gate | null>(null);
export const TabsGateProvider = GateContext.Provider;

const NO_REQUEST = { tick: 0, revealed: new Set<object>() };

/**
 * Makes the Root an owner of the submit gate: `gate` is for `TabsGateProvider`, and `held` is
 * `true` while a submission waits for its hidden Panels.
 */
export function useSubmitGate(rootRef: RefObject<HTMLElement | null>): {
  readonly gate: Gate;
  readonly held: boolean;
} {
  const outer = use(GateContext);
  const [own, setOwn] = useSyncLaneState<Pick<Gate, "tick" | "revealed">>(NO_REQUEST);
  const [held, setHeld] = useState(false);
  const [scope] = useState(() => new PanelScope());
  const parent = outer?.owner ?? null;
  const owner = useMemo<GateOwner>(
    () => ({
      scope,
      element: () => rootRef.current,
      parent,
      request: (tick, revealed) => setOwn({ tick, revealed }),
      setHeld,
      name: "Tabs.Root",
    }),
    [scope, rootRef, parent, setOwn],
  );
  const outerScopes = outer?.scopes;
  const scopes = useMemo(() => [scope, ...(outerScopes ?? [])], [scope, outerScopes]);
  const { tick, revealed } = outer !== null && outer.tick > own.tick ? outer : own;
  useLayoutEffect(() => registerGateOwner(owner), [owner]);
  const gate = useMemo(() => ({ owner, scopes, tick, revealed }), [owner, scopes, tick, revealed]);
  return { gate, held };
}

/**
 * Registers a Panel that keeps its content in an `<Activity>` (`kept`). Insertion effects, which
 * run in hidden content too, where this Panel is if its Root is in a hidden Panel. Returns the key
 * for the `GateMark` inside, and whether the content is to be rendered as shown and concealed.
 */
export function useGatedPanel(
  kept: boolean,
  hidden: boolean,
  id: string,
): { readonly key: object; readonly concealed: boolean } {
  const { owner, scopes, tick, revealed } = use(GateContext)!;
  const [key] = useState(() => ({}));
  useInsertionEffect(() => {
    if (!kept) return;
    const element = (): Element | null => {
      const root = owner.element()?.getRootNode() as Document | ShadowRoot | undefined;
      return (root ?? document).getElementById(id);
    };
    for (const scope of scopes) scope.write(key, { hidden, element, asked: tick });
    gateCommitted();
  }, [owner, scopes, key, id, kept, hidden, tick]);
  useInsertionEffect(() => {
    if (!kept) return;
    return () => {
      for (const scope of scopes) scope.remove(key);
      gateCommitted();
    };
  }, [scopes, key, kept]);
  return { key, concealed: hidden && revealed.has(key) };
}

/** Inside the `<Activity>`: its content has committed. */
export function GateMark({ panel, concealed }: { panel: object; concealed: boolean }): null {
  const { scopes, tick } = use(GateContext)!;
  const answer = useCallback(() => {
    for (const scope of scopes) scope.write(panel, { done: tick });
    gateCommitted();
  }, [scopes, panel, tick]);
  useInsertionEffect(() => {
    if (!concealed) answer();
  }, [concealed, answer]);
  // Shown content that has a store to subscribe to again compares its value in a passive effect,
  // and React renders the new one before the gate looks.
  useEffect(() => {
    if (concealed) answer();
  }, [concealed, answer]);
  return null;
}
