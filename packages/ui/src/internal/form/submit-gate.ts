// No directive: DOM and bookkeeping with no React (conventions 7.1).
//
// A submission waits until the content that `<Activity>` hides in its form has rendered what the
// page shows (design/components/tabs.md 5.9): React renders hidden content last, and begins again
// at every update, so the form would post what an earlier render left there.
//
// The owners are the Tabs Roots. This module holds the submissions; `GateScope` is all it knows of
// how the content catches up.

import { afterDispatch } from "../after-dispatch.js";

/** Follows the hidden content of one owner. */
export interface GateScope {
  /** Something is hidden now, so a submission has to wait. */
  readonly hides: (element?: Element) => boolean;
  /** Everything kept has committed what was asked for at `tick`, or later. */
  readonly caughtUp: (tick: number) => boolean;
  /**
   * What is hidden and has a control of `form`: it is to be rendered as shown content, so that its
   * store subscriptions start again.
   */
  readonly toReveal: (form: HTMLFormElement) => readonly object[];
}

export interface GateOwner {
  readonly scope: GateScope;
  /** The owner's element. */
  readonly element: () => Element | null;
  /** The owner around this one, whose request reaches this one's content too. */
  readonly parent: GateOwner | null;
  /**
   * Renders the owner again with `tick`, which `scope` then follows, and with `revealed` rendered
   * as shown content that is concealed. In React's sync lane, as the updates that external
   * stores cause: a render in another lane would commit without the ones that suspend.
   */
  readonly request: (tick: number, revealed: ReadonlySet<object>) => void;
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
  tick: number;
  revealed: ReadonlySet<object>;
  /** The last round revealed something. */
  revealing: boolean;
  /** The event that was stopped is over: `requestSubmit()` does nothing during it. */
  over: boolean;
  readonly owners: readonly GateOwner[];
  readonly timer: ReturnType<typeof setTimeout> | undefined;
}

/** The longest hold without a development warning. */
const LONG_HOLD = 10_000;

const isDev = process.env.NODE_ENV !== "production";
const owners = new Set<GateOwner>();
const held = new Map<HTMLFormElement, Held>();
const NONE: ReadonlySet<object> = new Set();
/** Where the listeners are, and for how many owners. */
const listening = new Map<EventTarget, number>();
let passing: HTMLFormElement | null = null;
let tick = 0;
let checking = false;

/** Counts as a submission of `form`: not one of a form that is portalled out of the owner's. */
const formOf = (owner: GateOwner): HTMLFormElement | null =>
  owner.element()?.closest("form") ?? null;

/** `after` calls its argument when the event that is held is over. */
function hold(
  form: HTMLFormElement,
  submitter: HTMLElement | null,
  found: readonly GateOwner[],
  after: (over: () => void) => void,
): void {
  tick += 1;
  const entry: Held = {
    submitter,
    tick,
    revealed: NONE,
    revealing: false,
    over: false,
    owners: found,
    timer: isDev ? setTimeout(() => warnLongHold(found), LONG_HOLD) : undefined,
  };
  held.set(form, entry);
  form.dispatchEvent(new CustomEvent(HOLD_EVENT, { detail: true }));
  for (const owner of found) {
    owner.setHeld(true);
    owner.request(tick, NONE);
  }
  after(() => {
    entry.over = true;
    check();
  });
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
  const found = ownersIn(form);
  if (!found.some(({ scope }) => scope.hides())) return;
  stop(event);
  const { submitter } = event as SubmitEvent;
  hold(form, submitter, found, (over) => void afterDispatch(event, over));
}

/** The outermost owners in `form`. */
function ownersIn(form: HTMLFormElement): readonly GateOwner[] {
  const inForm = [...owners].filter((owner) => formOf(owner) === form);
  return inForm.filter((owner) => !hasAncestorIn(owner, inForm));
}

/** The last click on a submit button. Its activation, which submits, follows its dispatch. */
let clicked: { readonly event: Event; readonly button: HTMLButtonElement } | null = null;

function onClick(event: Event): void {
  const target = event.composedPath()[0];
  if (!(target instanceof Element)) return;
  const button = target.closest<HTMLButtonElement>("button, input");
  if (button === null || !/^(submit|image)$/.test(button.type)) return;
  const click = { event, button };
  clicked = click;
  setTimeout(() => {
    if (clicked === click) clicked = null;
  }, 0);
}

/**
 * An `invalid` event of a submission attempt, on a control that this owner's page does not show.
 * The browser validates before it fires `submit`, so what blocks may be a value that is already
 * gone. Returns `true` when the event belongs to an attempt that is held: nobody is to hear it.
 * The attempt is made again, and its events are the real ones.
 *
 * `first`: this control is the one that the attempt fails for. Only the activation of a submit
 * button's click is held: a script's `checkValidity()` looks like `requestSubmit()`, and holding it
 * would submit a form that nobody submitted.
 */
export function holdInvalid(control: Element, first: boolean): boolean {
  const { form } = control as HTMLInputElement;
  if (form == null || form === passing) return false;
  const found = ownersIn(form);
  if (!found.some(({ scope }) => scope.hides(control))) return false;
  if (held.has(form)) return true;
  if (!first || clicked === null || clicked.button.form !== form) return false;
  const { event, button } = clicked;
  if (event.eventPhase !== Event.NONE || event.defaultPrevented) return false;
  clicked = null;
  // In a task: the attempt is still validating.
  hold(form, button, found, (over) => void setTimeout(over, 0));
  return true;
}

function hasAncestorIn({ parent }: GateOwner, list: readonly GateOwner[]): boolean {
  for (let owner = parent; owner !== null; owner = owner.parent) {
    if (list.includes(owner)) return true;
  }
  return false;
}

function check(): void {
  checking = false;
  for (const [form, entry] of [...held]) {
    const { submitter, owners, timer } = entry;
    if (!entry.over || !owners.every(({ scope }) => scope.caughtUp(entry.tick))) continue;
    if (form.isConnected && revealMore(form, entry)) continue;
    held.delete(form);
    clearTimeout(timer);
    try {
      if (form.isConnected) submit(form, submitter);
    } finally {
      // After the submission: a Form is pending by its own then, with no gap.
      form.dispatchEvent(new CustomEvent(HOLD_EVENT, { detail: false }));
      for (const owner of owners) {
        owner.setHeld(false);
        owner.request(entry.tick, NONE);
      }
    }
  }
}

/**
 * After the hidden content has caught up as far as hidden content does: what has a control is
 * rendered as shown content. Again for what gets one by that, and once more after the last: a store
 * that is read again can make the content suspend, which then does not answer before it is ready.
 * Returns whether there is more to do.
 */
function revealMore(form: HTMLFormElement, entry: Held): boolean {
  const wanted = entry.owners.flatMap(({ scope }) => scope.toReveal(form));
  const more = wanted.some((key) => !entry.revealed.has(key));
  if (!more && !entry.revealing) return false;
  entry.revealing = more;
  entry.revealed = new Set([...entry.revealed, ...wanted]);
  entry.tick = tick += 1;
  for (const owner of entry.owners) owner.request(entry.tick, entry.revealed);
  return true;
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
  if (count === 0) {
    target.addEventListener("submit", onSubmit, true);
    target.addEventListener("click", onClick, true);
  }
  listening.set(target, count + 1);
  return () => {
    owners.delete(owner);
    const left = listening.get(target)! - 1;
    if (left > 0) return void listening.set(target, left);
    listening.delete(target);
    target.removeEventListener("submit", onSubmit, true);
    target.removeEventListener("click", onClick, true);
  };
}
