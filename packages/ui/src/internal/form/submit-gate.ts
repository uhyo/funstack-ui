"use client";
// proto: a submission waits until the hidden Tabs panels in its form have rendered what the
// visible page was rendered from (design/components/tabs.md 5.9).
import { createContext } from "react";
import { afterDispatch } from "../after-dispatch.js";

/** One per outermost Tabs.Root: which kept panels there are, and what each has committed. */
export interface GateScope {
  /** Panel key to the tick its Panel (outside the `<Activity>`) committed. */
  readonly expected: Map<object, number>;
  /** Panel key to the tick its content (inside the `<Activity>`) committed. */
  readonly done: Map<object, number>;
  /** proto `GATE_NARROW`: panel key to its element, when it is in the document. */
  readonly element: Map<object, () => HTMLElement | null>;
}
export const newGateScope = (): GateScope => ({
  expected: new Map(),
  done: new Map(),
  element: new Map(),
});

export interface GateValue {
  readonly scope: GateScope;
  readonly tick: number;
  /** A submission is held: with `GATE_SHOW`, hidden panels are rendered visible and concealed. */
  readonly holding: boolean;
  /** proto `GATE_NARROW`: the panels to reveal while holding; `null` is all of them. */
  readonly reveal: ReadonlySet<object> | null;
}
export const SubmitGateContext = createContext<GateValue | null>(null);

export interface GateOwner {
  readonly scope: GateScope;
  readonly form: () => HTMLFormElement | null;
  /** Renders `tick` into the scope's context. */
  readonly bump: (tick: number) => void;
  /** Tells the owner that a submission of its form is held (pending). */
  readonly holding: (held: boolean, reveal?: ReadonlySet<object> | null) => void;
}

interface Held {
  readonly form: HTMLFormElement;
  readonly submitter: HTMLElement | null;
  readonly owners: readonly GateOwner[];
  /** The `submit` event that was stopped is fully dispatched: `requestSubmit()` works again. */
  dispatched: boolean;
  tick: number;
  /** proto `GATE_NARROW`: what was revealed for `tick`. */
  revealed: Set<object> | null;
  /** Held at an `invalid` event: the attempt is made again, validation included. */
  readonly recheck: boolean;
}

const owners = new Set<GateOwner>();
const held = new Map<HTMLFormElement, Held>();
const passing = new WeakSet<HTMLFormElement>();
const rechecking = new WeakSet<HTMLFormElement>();
let tick = 0;
let listening = false;
let scheduled = false;

const caughtUp = (scope: GateScope, at: number): boolean => {
  for (const [key, expected] of scope.expected) {
    if (expected < at || (scope.done.get(key) ?? -1) < at) return false;
  }
  return true;
};

const narrow = (): boolean => (globalThis as { GATE_NARROW?: boolean }).GATE_NARROW === true;

/**
 * proto `GATE_NARROW`: the panels of `owner` to reveal for `form`: those with a control of the
 * form inside, and those with no element yet (never committed: nothing is known about them).
 */
function toReveal(owner: GateOwner, form: HTMLFormElement): Set<object> {
  const controls = [...form.elements];
  const out = new Set<object>();
  for (const key of owner.scope.expected.keys()) {
    const el = owner.scope.element.get(key)?.() ?? null;
    if (el === null || controls.some((control) => el.contains(control))) out.add(key);
  }
  return out;
}

function check(): void {
  scheduled = false;
  for (const h of [...held.values()]) {
    // `requestSubmit()` does nothing while the form's own `submit` event is being dispatched.
    if (!h.dispatched) continue;
    if (!h.owners.every((owner) => caughtUp(owner.scope, h.tick))) continue;
    if (h.revealed !== null && h.form.isConnected) {
      // The commit of the tick may have brought a control into a panel that had none: one more
      // round with that panel revealed.
      const now = new Set<object>();
      for (const owner of h.owners) for (const key of toReveal(owner, h.form)) now.add(key);
      const added = [...now].filter((key) => !h.revealed!.has(key));
      if (added.length > 0) {
        tick += 1;
        h.tick = tick;
        for (const key of added) h.revealed.add(key);
        for (const owner of h.owners) {
          owner.holding(true, new Set(h.revealed));
          owner.bump(tick);
        }
        continue;
      }
    }
    held.delete(h.form);
    for (const owner of h.owners) owner.holding(false);
    if (!h.form.isConnected) continue;
    passing.add(h.form);
    if (h.recheck) rechecking.add(h.form);
    try {
      const submitter = h.submitter !== null && h.submitter.isConnected ? h.submitter : undefined;
      h.form.requestSubmit(submitter);
    } finally {
      rechecking.delete(h.form);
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

/** Holds `form` until its hidden panels have caught up; `after` says when it may be passed on. */
function hold(
  form: HTMLFormElement,
  submitter: HTMLElement | null,
  mine: readonly GateOwner[],
  after: (ready: () => void) => void,
  recheck: boolean,
): void {
  tick += 1;
  const revealed = narrow() ? new Set<object>() : null;
  if (revealed !== null) {
    for (const owner of mine) for (const key of toReveal(owner, form)) revealed.add(key);
  }
  const entry: Held = {
    form,
    submitter,
    tick,
    owners: mine,
    dispatched: false,
    revealed,
    recheck,
  };
  held.set(form, entry);
  after(() => {
    entry.dispatched = true;
    check();
  });
  for (const owner of mine) {
    owner.holding(true, revealed === null ? null : new Set(revealed));
    owner.bump(tick);
  }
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
  event.preventDefault();
  event.stopImmediatePropagation();
  hold(form, event.submitter, mine, (ready) => void afterDispatch(event, ready), false);
}

/** The submit button of the click being dispatched: an `invalid` event does not name it. */
let clicked: { readonly form: HTMLFormElement; readonly submitter: HTMLElement } | null = null;
function onClick(event: MouseEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  const button = target?.closest<HTMLButtonElement | HTMLInputElement>("button, input") ?? null;
  if (button === null || button.form === null) return;
  if (button.type !== "submit" && button.type !== "image") return;
  const mine = { form: button.form, submitter: button };
  clicked = mine;
  setTimeout(() => {
    if (clicked === mine) clicked = null;
  }, 0);
}

/**
 * The browser validates before it fires `submit`, so a hidden control that is behind may block
 * with a value that is already gone. Called at the `invalid` event of a hidden control that
 * blocks a submission attempt: when it returns true the attempt is held and made again once the
 * panels have caught up, and the caller does nothing. It returns false for that second attempt,
 * whose `invalid` events are the real ones.
 */
export function gateRecheck(form: HTMLFormElement | null): boolean {
  if (form === null || rechecking.has(form)) return false;
  if (held.has(form)) return true;
  const mine = [...owners].filter((owner) => owner.form() === form);
  if (mine.length === 0) return false;
  const submitter = clicked !== null && clicked.form === form ? clicked.submitter : null;
  // In a task: `requestSubmit()` does nothing while the attempt is still validating.
  hold(form, submitter, mine, (ready) => void setTimeout(ready, 0), true);
  return true;
}

/** A submission of `form` is held. */
export function gateHolds(form: HTMLFormElement | null): boolean {
  return form !== null && held.has(form);
}

export function registerGateOwner(owner: GateOwner): () => void {
  owners.add(owner);
  if (!listening) {
    listening = true;
    window.addEventListener("submit", onSubmit, true);
    window.addEventListener("click", onClick, true);
  }
  return () => owners.delete(owner);
}
