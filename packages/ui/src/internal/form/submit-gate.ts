"use client";
// proto: a submission waits until the hidden Tabs panels in its form have rendered what the
// visible page was rendered from (design/components/tabs.md 5.9).
import { createContext } from "react";

/** One per outermost Tabs.Root: which kept panels there are, and what each has committed. */
export interface GateScope {
  /** Panel key to the tick its Panel (outside the `<Activity>`) committed. */
  readonly expected: Map<object, number>;
  /** Panel key to the tick its content (inside the `<Activity>`) committed. */
  readonly done: Map<object, number>;
}
export const newGateScope = (): GateScope => ({ expected: new Map(), done: new Map() });

export interface GateValue {
  readonly scope: GateScope;
  readonly tick: number;
  /** A submission is held: with `GATE_SHOW`, hidden panels are rendered visible and concealed. */
  readonly holding: boolean;
}
export const SubmitGateContext = createContext<GateValue | null>(null);

export interface GateOwner {
  readonly scope: GateScope;
  readonly form: () => HTMLFormElement | null;
  /** Renders `tick` into the scope's context. */
  readonly bump: (tick: number) => void;
  /** Tells the owner that a submission of its form is held (pending). */
  readonly holding: (held: boolean) => void;
}

interface Held {
  readonly form: HTMLFormElement;
  readonly submitter: HTMLElement | null;
  readonly tick: number;
  readonly owners: readonly GateOwner[];
}

const owners = new Set<GateOwner>();
const held = new Map<HTMLFormElement, Held>();
const passing = new WeakSet<HTMLFormElement>();
let tick = 0;
let listening = false;
let scheduled = false;

const caughtUp = (scope: GateScope, at: number): boolean => {
  for (const [key, expected] of scope.expected) {
    if (expected < at || (scope.done.get(key) ?? -1) < at) return false;
  }
  return true;
};

function check(): void {
  scheduled = false;
  for (const h of [...held.values()]) {
    if (!h.owners.every((owner) => caughtUp(owner.scope, h.tick))) continue;
    held.delete(h.form);
    for (const owner of h.owners) owner.holding(false);
    if (!h.form.isConnected) continue;
    passing.add(h.form);
    try {
      const submitter = h.submitter !== null && h.submitter.isConnected ? h.submitter : undefined;
      h.form.requestSubmit(submitter);
    } finally {
      passing.delete(h.form);
    }
  }
}

/** Called from the insertion effects of the Panels: something committed. */
export function gateCommitted(): void {
  if (scheduled || held.size === 0) return;
  scheduled = true;
  // After the commit's other insertion effects (a nested Panel's expectation).
  queueMicrotask(check);
}

function onSubmit(event: SubmitEvent): void {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || passing.has(form)) return;
  if (held.has(form)) {
    // A second press while one is held: one submission.
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  const mine = [...owners].filter((owner) => owner.form() === form);
  if (mine.length === 0) return;
  tick += 1;
  event.preventDefault();
  event.stopImmediatePropagation();
  held.set(form, { form, submitter: event.submitter, tick, owners: mine });
  for (const owner of mine) {
    owner.holding(true);
    owner.bump(tick);
  }
}

export function registerGateOwner(owner: GateOwner): () => void {
  owners.add(owner);
  if (!listening) {
    listening = true;
    window.addEventListener("submit", onSubmit, true);
  }
  return () => owners.delete(owner);
}
