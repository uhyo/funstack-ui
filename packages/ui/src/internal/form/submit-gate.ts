// No directive: DOM and bookkeeping with no React (conventions 7.1).
//
// A submission waits until the content that `<Activity>` hides in its form has rendered what the
// page shows (design/components/tabs.md 5.9): React renders hidden content last, and begins again
// at every update, so the form would post what an earlier render left there.
//
// The owners are the Tabs Roots. This module holds the submissions; `GateScope` is all it knows of
// how the content catches up.

/** Follows the hidden content of one owner. */
export interface GateScope {
  /** Something is hidden now, so a submission has to wait. */
  readonly hides: () => boolean;
  /** Everything kept has committed a render that was made at `tick` or later. */
  readonly caughtUp: (tick: number) => boolean;
}

export interface GateOwner {
  readonly scope: GateScope;
  /** The owner's element. */
  readonly element: () => Element | null;
  /** The owner around this one, whose request reaches this one's content too. */
  readonly parent: GateOwner | null;
  /** Renders the owner again with `tick`, which `scope` then follows. */
  readonly request: (tick: number) => void;
  /** The owner's submission is held: it is pending. */
  readonly setHeld: (held: boolean) => void;
  /** What a warning calls it. */
  readonly name: string;
}

/** Dispatched on the form, not bubbling, when a submission is held (`detail: true`) and when not. */
export const HOLD_EVENT = "fsui-hold";
/**
 * Dispatched on the form just before the held submission is made: the values may have changed with
 * no event, so whoever writes custom validity writes it again.
 */
export const RECHECK_EVENT = "fsui-recheck";

interface Held {
  readonly submitter: HTMLElement | null;
  readonly tick: number;
  readonly owners: readonly GateOwner[];
  readonly timer: ReturnType<typeof setTimeout> | undefined;
}

/** The longest hold without a development warning. */
const LONG_HOLD = 10_000;

const isDev = process.env.NODE_ENV !== "production";
const owners = new Set<GateOwner>();
const held = new Map<HTMLFormElement, Held>();
/** Where the listener is, and for how many owners. */
const listening = new Map<EventTarget, number>();
let passing: HTMLFormElement | null = null;
let tick = 0;
let checking = false;

/** Counts as a submission of `form`: not one of a form that is portalled out of the owner's. */
const formOf = (owner: GateOwner): HTMLFormElement | null =>
  owner.element()?.closest("form") ?? null;

function hold(event: Event, form: HTMLFormElement, found: readonly GateOwner[]): void {
  stop(event);
  tick += 1;
  held.set(form, {
    submitter: (event as SubmitEvent).submitter,
    tick,
    owners: found,
    timer: isDev ? setTimeout(() => warnLongHold(found), LONG_HOLD) : undefined,
  });
  form.dispatchEvent(new CustomEvent(HOLD_EVENT, { detail: true }));
  for (const owner of found) {
    owner.setHeld(true);
    owner.request(tick);
  }
}

function stop(event: Event): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}

function onSubmit(event: Event): void {
  const form = event.target as HTMLFormElement;
  if (form === passing) return;
  // One submission: the held one goes out with what the page shows by then.
  if (held.has(form)) return stop(event);
  const inForm = [...owners].filter((owner) => formOf(owner) === form);
  const found = inForm.filter((owner) => !hasAncestorIn(owner, inForm));
  if (found.some(({ scope }) => scope.hides())) hold(event, form, found);
}

function hasAncestorIn({ parent }: GateOwner, list: readonly GateOwner[]): boolean {
  for (let owner = parent; owner !== null; owner = owner.parent) {
    if (list.includes(owner)) return true;
  }
  return false;
}

function check(): void {
  checking = false;
  for (const [form, { submitter, tick, owners, timer }] of [...held]) {
    if (!owners.every(({ scope }) => scope.caughtUp(tick))) continue;
    held.delete(form);
    clearTimeout(timer);
    try {
      if (form.isConnected) submit(form, submitter);
    } finally {
      // After the submission: a Form is pending by its own then, with no gap.
      form.dispatchEvent(new CustomEvent(HOLD_EVENT, { detail: false }));
      for (const owner of owners) owner.setHeld(false);
    }
  }
}

function submit(form: HTMLFormElement, submitter: HTMLElement | null): void {
  form.dispatchEvent(new Event(RECHECK_EVENT));
  const outer = passing;
  passing = form;
  try {
    const own = submitter?.isConnected === true && (submitter as HTMLButtonElement).form === form;
    form.requestSubmit(own ? submitter : undefined);
  } finally {
    passing = outer;
  }
}

function warnLongHold(owners: readonly GateOwner[]): void {
  console.warn(
    `${owners.map(({ name }) => name).join(", ")}: a submission of the form around it has waited ` +
      "10 seconds for the hidden panels, whose fields it includes. Something in a hidden panel is " +
      "loading (wrap it in a `<Suspense>`) or runs an action that has not ended.",
  );
}

/** Called when a scope may have caught up, in the commit. */
export function gateCommitted(): void {
  if (checking || held.size === 0) return;
  checking = true;
  // After the whole commit, and after the microtasks its effects queue: a Field that mounted in
  // hidden content checks its value in one (`useHiddenSlot`).
  queueMicrotask(() => queueMicrotask(check));
}

/** Returns the function that takes the owner out. */
export function registerGateOwner(owner: GateOwner): () => void {
  const element = owner.element();
  if (element === null) return () => {};
  // A `submit` does not leave a shadow tree.
  const root = element.getRootNode();
  const target = "host" in root ? root : (element.ownerDocument.defaultView ?? window);
  owners.add(owner);
  const count = listening.get(target) ?? 0;
  if (count === 0) target.addEventListener("submit", onSubmit, true);
  listening.set(target, count + 1);
  return () => {
    owners.delete(owner);
    const left = listening.get(target)! - 1;
    if (left > 0) return void listening.set(target, left);
    listening.delete(target);
    target.removeEventListener("submit", onSubmit, true);
  };
}
