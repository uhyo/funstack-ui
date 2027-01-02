"use client";
import {
  addTransitionType,
  startTransition,
  use,
  useCallback,
  useDeferredValue,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import type { ActionDetails, ChangeAction } from "../types.js";
import { useLatest } from "../use-latest.js";
import { emitRequest, EventLogContext } from "./event-log.js";
import type { EventLogOptions } from "./event-log.js";
import { useActionErrorReport } from "./action-error.js";
import {
  afterScope,
  callInTransition,
  noteEventPath,
  openActionScope,
  runOnEventPath,
  startInScope,
  takesEventPath,
} from "./action-scope.js";
import { callAction, failureOf, isKeptDraft } from "./call-action.js";
import type { KeepDraftRecord } from "./call-action.js";
import { isThenable } from "./is-thenable.js";
import { isActionPending } from "./pending-actions.js";
import { useConnected } from "./use-connected.js";
import { useMounted } from "./use-mounted.js";
import { useRevealHold } from "./reveal-hold.js";
import { useDispatchCheck } from "./use-dispatch-check.js";
import { usePatches } from "./use-patches.js";
import { useUndoRender } from "./use-undo-render.js";
import { useTurns } from "./use-turns.js";
import { useModeWarnings } from "../use-dev-warning.js";
import { arraysEqual, setsEqual } from "../value-set.js";
import { writeUrgently } from "./write-urgently.js";

export interface UseControllableActionOptions<T, Details extends ActionDetails> {
  /** The controlled prop (`x`). `undefined` means uncontrolled. */
  controlled: T | undefined;
  /** The `defaultX` prop as the consumer passed it; `undefined` when omitted. */
  defaultValue: T | undefined;
  /** Initial uncontrolled value when neither `x` nor `defaultX` is given. */
  initialValue: T;
  /**
   * The `xChangeAction` prop (conventions 2.3). Called inside this hook's transition, or in the
   * event while another action is pending; a promise it returns is awaited. `undefined` on an
   * uncontrolled owner puts every dispatch on the urgent path, so a wrapper must pass `undefined`
   * when the consumer passed no action. A wrapper is synchronous when the consumer's action is
   * (`chainAction`).
   */
  action: ChangeAction<T, Details> | undefined;
  /**
   * The consumer's own prop, when `action` is a function of the library around it or the prop is
   * not called `<prop>ChangeAction` (`warn.prop`): its name for the development messages, and what
   * was passed. With `action: undefined` here, a controlled owner has nobody to call and its
   * dispatches stay on the transition path (conventions 2.3, the table). Default:
   * `{ prop: "<prop>ChangeAction", action }`.
   */
  consumer?: { readonly prop: string; readonly action: unknown } | undefined;
  /**
   * View Transition types to attach to the commit that ends a dispatch. Receives the previous
   * committed value and the details object (Tabs derives next/prev direction from them).
   */
  transitionTypes?: (next: T, prev: T, details: Details) => readonly string[];
  /**
   * Optimistic reducer (conventions 3.4). Default: replace the value with `next`. Multi-item
   * states (Accordion's open set) pass a reducer keyed by item, reading the item from `details`,
   * so stacked optimistic patches re-base onto a changed committed value.
   *
   * With a reducer, a change that resolved is also applied to uncontrolled state through it, and
   * every dispatch made while the action is pending gets its turn, with a `next` built by the
   * reducer then (conventions 2.5, 3.3). Without one, a dispatch replaces the one that waits. A
   * dispatch made with `{ whole: true }` bypasses the reducer: its `next` replaces the value
   * everywhere.
   *
   * It is the library's own function, never a consumer's: it must be pure, and idempotent, because
   * a change is applied again to a controlled value that may have it already.
   */
  reducer?: (prev: T, next: T, details: Details) => T;
  /**
   * `details.valid` for an owner with a `reducer` whose details have it. Called at the act that has to
   * wait; the function it returns is called at the turn, if `next` was rebuilt there (conventions
   * 2.2): with the constraints, the Field's `validate` and the form's data of the act.
   */
  validity?: (() => (next: T) => boolean) | undefined;
  /**
   * Names used in development warnings: `component` is the public part name the messages start
   * with (`"Select.Root"`, conventions 7.2), `prop` the controlled prop (`"value"`, `"open"`).
   */
  warn: { readonly component: string; readonly prop: string };
  /**
   * How `dispatch` names the state's `"request"` entry in the event log (conventions 16.5), and
   * whether its value is withheld (16.7). Read from the last committed render. A required key,
   * so that a new owner decides: `undefined` only for one that logs by itself
   * (`useOverlayRoot`).
   */
  log: EventLogOptions<T> | undefined;
  /**
   * A dispatch that waited, for the value that the call before it has just brought about, does not
   * call the action again (an overlay opened, closed and opened again while its first open was
   * loading, conventions 3.9.1). Default `false`: the action hears the user's last change.
   */
  skipRepeat?: boolean;
}

export interface ControllableAction<T, Details extends ActionDetails> {
  /**
   * Committed value (`x` when it is not `undefined`, else internal state). No content region
   * renders it: a reader needs a reason that it shows nothing that may suspend (a no-op check,
   * an id lookup).
   */
  readonly committed: T;
  /**
   * `useDeferredValue(committed)` (conventions 3.2): what every content region, and every DOM
   * write that reveals one, reads. In a transition render it is `committed`; after an urgent
   * write it follows in a deferred render, which keeps old content while new content suspends.
   * Equal to `committed` in the commit that adopts a fact (`adoptFact`).
   */
  readonly deferred: T;
  /** Optimistic value; trigger parts render this. */
  readonly optimistic: T;
  /**
   * An awaited dispatch is in flight or waits, its value is not there yet, or the content regions
   * have not caught up with the value (`committed` and `deferred` differ; conventions 4.3). Another
   * owner's action does not make it longer (2.3 item 5).
   */
  readonly pending: boolean;
  /**
   * `optimistic` is the value of a dispatch that had to wait for its turn, and no commit has had it
   * since its call: `from` is the committed value when the user made it. `null` otherwise. An
   * overlay does not show what the call before it makes of the value (conventions 3.9.1).
   */
  readonly waited: { readonly from: T } | null;
  /**
   * Runs a dispatch on the path of conventions 2.3, decided per call. Controlled, or with an action
   * prop: in the hook's transition with optimistic feedback (the transition path), or, while
   * another action is pending, with the action called in the event (the event path). Uncontrolled
   * with no action prop: an urgent write (the urgent path). `options.whole`
   * (internal, never part of a public details type): `next` replaces the value instead of going
   * through `reducer`, in the optimistic step and in the uncontrolled write. For a
   * dispatch whose `next` is absolute rather than a per-item step (CheckboxGroup's form reset,
   * Accordion's mount reconciliation). Without a `reducer` every dispatch is already whole.
   *
   * While a promise the action returned is unsettled, a dispatch shows its value and waits for its
   * turn (conventions 2.5, `useTurns`); the path is then chosen at the turn.
   */
  readonly dispatch: (next: T, details: Details, options?: DispatchOptions) => void;
  /**
   * The uncontrolled value with every change that resolved, also one that no commit has yet, since
   * another pending action holds it; controlled, the committed value. Handlers only. Stable.
   */
  readonly resolvedValue: () => T;
  /**
   * A function that takes the latest dispatch off the screen, as its failure would: for an owner
   * whose value can be refused by another call than the dispatch's own (a step of a continuous
   * control). Stable.
   */
  readonly undoLatest: () => () => void;
  /**
   * The value of the most recent dispatch while any dispatch's action is unsettled or waits for its
   * turn, else `null`; with a `reducer`, without the changes that failed meanwhile. Lets a
   * component with a browser-owned path (Accordion's find-in-page reveal) build on what the user
   * already intends instead of on the DOM. Read it from handlers and effects only.
   */
  readonly latestInFlight: () => { readonly next: T } | null;
  /**
   * Uncontrolled mode only (a no-op when controlled): writes the committed value without calling
   * the action, without an optimistic step and without a transition. For a component that adopts
   * a default the browser chose (Select with neither `value` nor `defaultValue` takes the first
   * enabled option, design/components/select.md 5). Call it from a layout effect so the write is
   * flushed before paint.
   */
  readonly adopt: (next: T) => void;
  /**
   * A fact (conventions 3.9.5): `next` is already true in the DOM
   * (the browser hid a popup the library did not hide). Supersedes the dispatch in flight (it does
   * not commit uncontrolled state) and drops those that wait for a turn, makes `next`
   * the in-flight intent, drops the optimistic patches of those dispatches, and in uncontrolled
   * mode writes the committed value. Never calls the action. Every write is urgent: call it from
   * the platform event's listener, outside any transition, so the change commits in that event's
   * own (discrete) commit. Advances `epoch`.
   */
  readonly adoptFact: (next: T) => void;
  /**
   * Calls the action prop for a fact that `adoptFact` has adopted (an overlay with
   * `openChangeAction` alone, conventions 3.9.1): now, in the fact's event, or at the action's turn
   * while a call is unsettled (2.5 rule 9); a request made meanwhile replaces it. `call` does not
   * throw and returns what the action returned: a promise takes the turn until it has settled, and
   * nothing is pending for it. `repeats`: the call before it has brought about the same value (a
   * close that ran already), so the action is not to be called (`skipRepeat`). `accepted`, read
   * when the promise has resolved: whether the parent took the fact.
   */
  readonly tell: (next: T, call: (repeats: boolean) => unknown, accepted: () => boolean) => void;
  /**
   * How many facts were adopted (`adoptFact`). It changes in the fact's commit even when nothing
   * else does (a controlled parent that keeps its value), so a memoised context that includes it
   * re-renders its consumers, and their effects can re-apply the value to the DOM.
   */
  readonly epoch: number;
  /**
   * How many dispatches were written at once (the urgent path, and an action that returned no
   * promise on the event path). It changes even when a controlled parent refused the request, where
   * no `pending` flip re-renders the parts: a memoised context whose consumers put the value back
   * into native inputs includes it (as with `epoch`).
   */
  readonly writes: number;
  /**
   * The route of a failed action (conventions 2.4, `useActionErrorReport`), for an owner that calls
   * its action outside a dispatch (an overlay Root that tells it a fact). Stable.
   */
  readonly report: (error: unknown) => void;
}

/** Per-dispatch options of `ControllableAction.dispatch`. Internal. */
export interface DispatchOptions {
  /** Adopt `next` whole instead of applying `reducer` (see `dispatch`). Default `false`. */
  readonly whole?: boolean | undefined;
  /**
   * The action's `details` gets `keepDraft` (conventions 2.4.2): the commit of a draft control
   * (TextField, NumberField, DateField). A `keepDraft()` call, a throw and a rejection
   * all keep the text (`onReject` with `keptDraft: true`). Default `false`: every other action's `details.keepDraft`
   * is `undefined`. `"when-asked"`: only the call keeps the text, a throw or a rejection undoes the change (a day
   * picked in a DatePicker's calendar).
   */
  readonly keepDraft?: boolean | "when-asked" | undefined;
  /**
   * Called when the action rejects (a throw, `details.reject()` or `details.keepDraft()`),
   * before the error is reported. The caller puts the dispatched text
   * back as a kept draft (`refusal.keptDraft`, conventions 2.4.2). `refusal.latest`:
   * this dispatch is still the latest one (2.5: only the latest one's `keepDraft()` acts).
   */
  readonly onReject?: ((refusal: Refusal) => void) | undefined;
}

/** What `DispatchOptions.onReject` is told about the rejection. Internal. */
export interface Refusal {
  /** The text is kept: `details.keepDraft()`, or a failure of a `keepDraft` dispatch. */
  readonly keptDraft: boolean;
  /** `keepDraft(message)`'s message; `undefined` for none, an empty one, or no `keepDraft()`. */
  readonly message: string | undefined;
  /** No later dispatch (or fact) has superseded this one. */
  readonly latest: boolean;
  /**
   * The owner is still mounted at the settle; also `true` while an `<Activity>` hides it (a panel
   * of Tabs the user left during the save). A `keepDraft()` that settles after the unmount has
   * no effect (conventions 2.4.2 items 2, 5 and 12): its message must not reach a Field the
   * control is no longer in.
   */
  readonly mounted: boolean;
}

/**
 * One dispatch's effect on the value, and its optimistic patch. Changes apply in dispatch order.
 */
interface Change<T, Details> {
  readonly id: number;
  /** As dispatched; for one that waited, as built at its turn (conventions 2.5 rule 6). */
  next: T;
  readonly details: Details;
  /** `next` is adopted whole (`DispatchOptions.whole`), not reduced. */
  readonly whole: boolean;
  /**
   * Of one that had to wait for its turn (conventions 2.5): `turn` while it waits, then `answer`
   * until a commit has its value (written there, as `Request.state`). `from`: the committed value
   * when the user made it.
   */
  wait?: { readonly from: T; readonly for: "turn" | "answer" } | undefined;
  /**
   * Its action failed (unless the text is kept, conventions 2.4.2), or it was replaced or dropped
   * before its turn: the patch is out now, not when React drops it. Written once,
   * before an urgent update; read by the renders after it.
   */
  out?: boolean;
  /**
   * Of a controlled set, while it waits: the parent's value that the user acted on, and the changes
   * that were shown on top of it. `next` is built from these, less those that have failed, and not
   * from a later value, which can be that of another record.
   */
  onto?: { readonly value: T; readonly changes: readonly Change<T, Details>[] } | undefined;
  /**
   * A controlled owner's action is over, and React holds the transition for another one: it was called
   * in the event and returned no promise, or its promise has settled.
   */
  request?: Request<T>;
  /** Its call has settled, or is not made any more. */
  settled?: boolean;
}

/** The uncontrolled value, and what the optimistic value need not apply any more. */
interface Internal<T> {
  readonly value: T;
  /** Every change up to this id is over: in `value`, failed, or superseded (a fact). */
  readonly through: number;
  /** The `wait` of the change that wrote `value`. */
  readonly waited?: { readonly from: T } | undefined;
}

/**
 * What a controlled owner asked for when its action is over and another is pending. The parent has
 * adopted it already (an ordinary `setState`), or its update is a transition (a router), which
 * React holds for the pending action. The two look alike in the event, so the request is kept in a
 * transition of the owner, which React holds as long, and ends early in the commit that answers it.
 */
interface Request<T> {
  /** The controlled value the user acted on, then that of the last commit that did not answer. */
  from: T;
  /**
   * `new` until a commit contains the request, then `open`, and `answered` for good. Written in
   * the commit (an insertion effect), read by later renders.
   */
  state: "new" | "open" | "answered";
}

/** The same value by content: `next` is built by the component, the prop by the parent. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Set && b instanceof Set) return setsEqual(a, b);
  return Array.isArray(a) && Array.isArray(b) && arraysEqual(a, b);
}

/**
 * What a controlled owner shows: the parent's value with the patches that are not in it. A request
 * is answered by a commit that changes the value: the first one that contains it, or, for a single
 * value, any. Of several requests made in one task, it answers those the value contains, or all if
 * it contains none. The answer replaces a single value; in a set it is that change only, and the
 * older patches re-base. `waiting`: a request is unanswered, and shows. `answered`: the requests this render found
 * answered.
 */
function showControlled<T, Details>(
  controlled: T,
  patches: readonly Change<T, Details>[],
  reducer: ((prev: T, next: T, details: Details) => T) | undefined,
): { readonly value: T; readonly waiting: boolean; readonly answered: readonly Request<T>[] } {
  let value = controlled;
  let waiting = false;
  let rebased = false;
  const answered: Request<T>[] = [];
  const contained = patches.filter(
    (patch) =>
      patch.request?.state === "new" &&
      sameValue(applyChanges(controlled, [patch], reducer), controlled),
  );
  for (const patch of patches) {
    const { request } = patch;
    if (
      request !== undefined &&
      (request.state === "answered" ||
        ((request.state === "new"
          ? contained.length === 0 || contained.includes(patch)
          : reducer === undefined) &&
          !sameValue(request.from, controlled)))
    ) {
      answered.push(request);
      if (reducer === undefined) {
        value = controlled;
        waiting = false;
      }
      // In a set the answer is in the value; over an older patch it is applied again.
      if (!rebased) continue;
    }
    const next = applyChanges(value, [patch], reducer);
    if (
      request !== undefined &&
      !answered.includes(request) &&
      sameValue(applyChanges(controlled, [patch], reducer), controlled)
    ) {
      // The parent has the value (it adopted a slider's steps, or another update brought it).
      // Compared with the parent's value: an older patch with the same value is no answer, it goes
      // away when its action fails. The value still comes after the older patches.
      answered.push(request);
      if (reducer !== undefined && !rebased) continue;
    }
    if (request !== undefined && !answered.includes(request)) waiting = true;
    value = next;
    if (reducer !== undefined) rebased = true;
  }
  // Changes that cancel each other out leave nothing to wait for.
  return { value, waiting: waiting && !sameValue(value, controlled), answered };
}

/** Applies `changes`, which are in dispatch order, to `base`. */
function applyChanges<T, Details>(
  base: T,
  changes: readonly Change<T, Details>[],
  reducer: ((prev: T, next: T, details: Details) => T) | undefined,
): T {
  return changes.reduce(
    (value, { next, details, whole }) =>
      whole || reducer === undefined ? next : reducer(value, next, details),
    base,
  );
}

/** The changes that still show, once each, in dispatch order. */
function live<T, Details>(
  changes: readonly Change<T, Details>[],
  through: number,
): Change<T, Details>[] {
  return [...new Set(changes)]
    .filter((change) => change.id > through && !change.out)
    .sort((a, b) => a.id - b.id);
}

/**
 * What the user intends (conventions 3.8 rule 1): the latest in-flight dispatch's `next`, else
 * `optimistic`. An explicit null check, not `?.next ?? optimistic`, which would drop an in-flight
 * dispatch of a nullish value (a pending reset to "nothing checked"). Handlers and effects only.
 * An absent `latestInFlight` (a hook option the caller may leave out) means nothing in flight.
 */
export function intendedValue<T>(
  latestInFlight: (() => { readonly next: T } | null) | undefined,
  optimistic: T,
): T {
  const inFlight = latestInFlight === undefined ? null : latestInFlight();
  return inFlight === null ? optimistic : inFlight.next;
}

/**
 * The one place the state model of conventions section 3 is implemented: committed, deferred
 * and optimistic state (`useOptimistic`, reducer form), the component's own transition, the three
 * paths of a dispatch (conventions 2.3: transition, event and urgent), one call of the action at a
 * time (2.5), the post-`await` write of uncontrolled state, and the report of every failed action
 * (conventions 2.4): nothing is rethrown in the transition.
 */
export function useControllableAction<T, Details extends ActionDetails = ActionDetails>(
  options: UseControllableActionOptions<T, Details>,
): ControllableAction<T, Details> {
  const { controlled, defaultValue, initialValue, action, transitionTypes, reducer, warn, log } =
    options;
  const { skipRepeat = false } = options;
  const consumer = options.consumer ?? { prop: `${warn.prop}ChangeAction`, action };
  // Read once per state owner, never per item (conventions 16.4); `null` outside a provider.
  const eventLog = use(EventLogContext);

  const [internal, setInternal] = useState<Internal<T>>(() => ({
    value: defaultValue === undefined ? initialValue : defaultValue,
    through: 0,
  }));
  // The uncontrolled value with every change that resolved, ahead of the commits. The calls of an
  // owner do not overlap, so the writes are made in the user's order and each is absolute: one that
  // React holds in a transition is contained in a later one that it does not hold.
  const settledValue = useRef(internal.value);
  /** The latest change in `settledValue`: its write may be held (`failed`). */
  const lastWritten = useRef<Change<T, Details> | null>(null);
  const isControlled = controlled !== undefined;
  const committed = isControlled ? controlled : internal.value;
  // How many facts were adopted (`epoch`, returned). Kept apart from `through`: an urgent-path
  // write must not make `deferred` jump to `committed`, a fact must (below).
  const [epoch, setEpoch] = useState(0);
  const epochRef = useRef(0);
  /** The value the latest fact adopted. */
  const [factNext, setFactNext] = useState<{ readonly value: T } | null>(null);
  // Conventions 3.2: content regions read the deferred value. In the commit of a fact the
  // deferred epoch lags behind `epoch` and `committed` stands in for it ("a fact is not
  // deferred"): hiding cannot suspend, and the apply effects compare the DOM with the fact's
  // value in that commit. Only while `committed` is still the fact's value: an urgent-path
  // write that lands before the fact's deferred commit must be deferred itself, or content
  // that suspends would mount urgently and show a fallback. On the first
  // render both return their argument (hydration).
  const deferredCommitted = useDeferredValue(committed);
  const deferredEpoch = useDeferredValue(epoch);
  const deferred =
    deferredEpoch !== epoch && factNext !== null && Object.is(committed, factNext.value)
      ? committed
      : deferredCommitted;
  // The patches of the dispatches in flight, collected rather than reduced one by one: a patch
  // whose change is over (`through`, `out`) must be left out although React still holds it.
  const { patches, add: addPatch, hold, release } = usePatches<Change<T, Details>>();
  const shown = patches.length === 0 ? patches : live(patches, internal.through);
  const requests =
    isControlled && shown.length > 0 ? showControlled(committed, shown, reducer) : null;
  const optimistic = requests === null ? applyChanges(committed, shown, reducer) : requests.value;
  useInsertionEffect(() => {
    if (requests === null) return;
    for (const change of shown) {
      const { request, next } = change;
      if (
        change.wait?.for === "answer" &&
        sameValue(committed, next) &&
        sameValue(deferred, next)
      ) {
        change.wait = undefined;
      }
      if (request === undefined || request.state === "answered") continue;
      request.state = requests.answered.includes(request) ? "answered" : "open";
      request.from = committed;
    }
  });
  // Its own pending state is not read: it lasts as long as any action that is pending with it.
  const [, startOwnTransition] = useTransition();
  // Written, an act that waited still counts until the deferred value has it, or what it has hidden
  // already would come back for that render.
  const last = shown.at(-1);
  const waited =
    (last === undefined && !Object.is(committed, deferred) ? internal.waited : last?.wait) ?? null;
  // This owner's own work (conventions 2.3 item 5): a call that runs or waits, a value that is not
  // written or answered yet, content that has not caught up.
  const pending =
    patches.some((change) => change.settled !== true) ||
    shown.some((change) => change.request === undefined) ||
    requests?.waiting === true ||
    !Object.is(committed, deferred);
  // The companion transition's state update (`internal-hooks.md` 3.4): no visible effect, it
  // gives the transition types of an urgent-path dispatch a transition to ride on.
  const [, setTypeTick] = useState(0);
  // Urgent-path writes, counted, so `latestInFlight` reports one until a commit contains it: a
  // second dispatch in the same task (StrictMode's re-run of a mount reconciliation, a
  // pre-hydration reconciliation followed by a click) must see the first one as the intent,
  // as it sees an awaited dispatch in flight.
  const [written, setWritten] = useState(0);
  const committedWritten = useLatest(written);
  const urgentIntent = useRef<{
    readonly id: number;
    readonly next: T;
    readonly serial: number;
  } | null>(null);
  const urgentSerial = useRef(0);
  /** The latest dispatch, for `undoLatest`. */
  const lastChange = useRef<Change<T, Details> | null>(null);
  /** The id of the latest dispatch or fact: only the latest one's refusal acts (`Refusal`). */
  const latest = useRef(0);
  /** The id of the latest fact (or urgent write over a call): no older dispatch writes a value. */
  const superseded = useRef(0);
  /** The value of that fact or write; `null` when a request replaced its telling (`tell`). */
  const newer = useRef<{ readonly value: T } | null>(null);
  /** The dispatches whose call runs or waits, in order. */
  const inFlight = useRef<readonly Change<T, Details>[]>([]);
  /**
   * The value the last call brought about, or left as it was when it failed (`skipRepeat`). `null`: not
   * known, after a fact of another value, or when the telling of one failed (uncontrolled). `undefined`: no call yet.
   */
  const reached = useRef<{ readonly value: T } | null | undefined>(undefined);
  /** The committed value before the current one, if it changed since the last call began. */
  const left = useRef<{ readonly value: T } | null>(null);
  useInsertionEffect(
    () => () => {
      left.current = { value: committed };
    },
    [committed],
  );
  const connected = useConnected();
  const mounted = useMounted();
  const holdReveal = useRevealHold();
  const reportError = useActionErrorReport(warn.component, connected);
  const turns = useTurns(warn.component, consumer.prop);
  const report = useCallback(
    (error: unknown): void => {
      if (reportError(error)) turns.lost();
    },
    [reportError, turns],
  );

  useModeWarnings(isControlled, defaultValue !== undefined, warn);
  useDispatchCheck(warn.component, consumer.prop, consumer.action);

  // The functions below keep one identity for the hook's lifetime, so the returned object changes
  // only with its state, and the components' memoised context values are reused across renders
  // that change none of it. They read the props of the last committed render through `props`;
  // they run from handlers, actions and effects, never render.
  const props = useLatest({
    committed,
    through: internal.through,
    isControlled,
    action,
    transitionTypes,
    reducer,
    validity: options.validity,
    component: warn.component,
    consumerProp: consumer.prop,
    asks: consumer.action !== undefined,
    shown,
    optimistic,
    skipRepeat,
    eventLog,
    log,
  });

  /** `changes` (in flight, in order) on top of what is settled. */
  const intentOf = useCallback(
    (changes: readonly Change<T, Details>[]): T => {
      const { reducer, isControlled, committed, shown } = props.current;
      const last = changes.at(-1)!;
      if (reducer === undefined) return last.next;
      if (!isControlled) return applyChanges(settledValue.current, changes, reducer);
      // What the screen shows, up to `last`: the parent's value with the changes it may not have
      // adopted yet. One that has resolved is still shown: React keeps the patches while one waits.
      const all = live([...shown, ...changes], superseded.current);
      return showControlled(
        committed,
        all.filter((change) => change.id <= last.id),
        reducer,
      ).value;
    },
    [props],
  );

  /** What a controlled set shows now, as the ground of a change that has to wait. */
  const ground = useCallback((): Change<T, Details>["onto"] => {
    const { committed, shown } = props.current;
    // Answered: the parent's value has it, except that it is applied again over an older one.
    let older = false;
    const changes = live([...shown, ...inFlight.current], superseded.current).filter(
      ({ request }) => (older ||= request?.state !== "answered"),
    );
    return { value: committed, changes };
  }, [props]);

  /** The `next` of a change whose turn has come (conventions 2.5 rule 6). */
  const nextAtTurn = useCallback(
    (change: Change<T, Details>): T => {
      const { onto } = change;
      if (onto === undefined) return intentOf([change]);
      change.onto = undefined;
      const changes = live([...onto.changes, change], superseded.current);
      return applyChanges(onto.value, changes, props.current.reducer);
    },
    [props, intentOf],
  );

  /** `next` is newer than the call in flight and than everything that waits. */
  const supersede = useCallback(
    (next: T): void => {
      superseded.current = ++latest.current;
      turns.drop();
      newer.current = { value: next };
      // The call goes on; until it settles, `next` is what is intended.
      inFlight.current = inFlight.current.map((change) => ({ ...change, next, whole: true }));
    },
    [turns],
  );

  /**
   * What the last call has left, unless a fact or the parent has taken that back since (the
   * parent's update may still be held in a transition): then, and before any call, the committed
   * value. `null`: not known.
   */
  const inEffect = useCallback((): { readonly value: T } | null => {
    const last = reached.current;
    if (last === null) return null;
    const { committed } = props.current;
    const holds =
      last !== undefined &&
      (Object.is(committed, last.value) || !Object.is(left.current?.value, last.value));
    return holds ? last : { value: committed };
  }, [props]);

  /** At the turn of an act that waited: there is nothing left to ask for, `next` is so already. */
  const repeatsLast = useCallback(
    (next: T): boolean => {
      const last = reached.current;
      return (
        props.current.skipRepeat &&
        last != null &&
        inEffect() === last &&
        Object.is(last.value, next)
      );
    },
    [props, inEffect],
  );

  const renderUndo = useUndoRender();
  /**
   * The change leaves the screen before the next task, so no press can be built on it. Rendered
   * always: an async transition of the app holds the end of the owner's, and cannot be seen.
   */
  const takeOut = useCallback(
    (change: Change<T, Details>): void => {
      change.out = true;
      afterScope(renderUndo);
    },
    [renderUndo],
  );
  const resolvedValue = useCallback(
    (): T => (props.current.isControlled ? props.current.committed : settledValue.current),
    [props],
  );
  const undoLatest = useCallback(() => {
    const change = lastChange.current;
    return (): void => {
      if (change !== null) takeOut(change);
    };
  }, [takeOut]);

  const dispatch = useCallback(
    (next: T, details: Details, options?: DispatchOptions): void => {
      const { whole = false, onReject } = options ?? {};
      const keepDraft: KeepDraftRecord | undefined = options?.keepDraft
        ? { message: undefined, onlyAsked: options.keepDraft === "when-asked" }
        : undefined;
      // Read once, at the call, as the per-render closure did: the mode and the previous value
      // belong to the UI the user acted on, even after the `await`.
      const made = props.current;
      const { committed: prev, isControlled, transitionTypes, reducer, component } = made;

      // Conventions 16.4: every dispatch is where the action is or would be called, so this one
      // emit covers every path. Before the path is taken: the entry comes before the action,
      // outside its transition, and an act that waits is logged when the user makes it.
      if (made.eventLog !== null && made.log !== undefined) {
        emitRequest(made.eventLog, made.log, next, details);
      }

      const waits = turns.taken() && (isControlled || made.action !== undefined || !!reducer);
      // The urgent path over a call in flight (the action prop was removed meanwhile): the write is
      // newer than the call, as a fact is. A set keeps both changes: this one waits.
      if (!waits && !isControlled && made.action === undefined && inFlight.current.length > 0) {
        supersede(next);
      }
      const change: Change<T, Details> = {
        id: ++latest.current,
        next,
        details,
        whole,
        wait: waits ? { from: prev, for: "turn" } : undefined,
        onto: waits && isControlled && reducer !== undefined ? ground() : undefined,
      };
      lastChange.current = change;
      const types = transitionTypes?.(next, prev, details) ?? [];

      const writeValue = (): void => {
        settledValue.current = applyChanges(settledValue.current, [change], reducer);
        lastWritten.current = change;
        setInternal({ value: settledValue.current, through: change.id, waited: change.wait });
      };
      /**
       * Writes the value now, outside any transition: the urgent path, and an action that returned
       * no promise on the event path. Controlled, the value is the parent's and the request is kept
       * until it is answered (`Request`).
       */
      const writeNow = (): void => {
        urgentSerial.current += 1;
        urgentIntent.current = { ...change, serial: urgentSerial.current };
        setWritten(urgentSerial.current);
        if (isControlled) {
          change.request = { from: props.current.committed, state: "new" };
          startTransition(() => addPatch(change));
        } else {
          writeValue();
        }
        // The companion transition (conventions 5.1): the dispatch's types on the deferred
        // commit. Started whenever there are types: it starts no view transition of its own,
        // idle or held, a consumer's boundary nearby included (internal-hooks.md 3.4).
        if (types.length > 0) {
          startTransition(() => {
            for (const type of types) addTransitionType(type);
            setTypeTick((tick) => tick + 1);
          });
        }
      };

      // The urgent path (conventions 2.3, 3.3): uncontrolled with no action prop, nothing to call.
      if (!waits && !isControlled && made.action === undefined) {
        writeNow();
        return;
      }

      let holding = false;
      const leave = (): void => {
        inFlight.current = inFlight.current.filter(({ id }) => id !== change.id);
        change.settled = true;
        // Ordinary, so that the end of `pending` does not wait for the other action.
        if (isActionPending()) afterScope(() => setTypeTick((tick) => tick + 1));
        if (holding) release(change);
      };
      inFlight.current = [...inFlight.current, change];

      /** The call has returned a promise: the turn is passed when that has settled. */
      let holds = false;
      /** What was so before the call, and still is when it fails. */
      let before: { readonly value: T } | null = null;
      /** Calls the action; until the promise it returns has settled, the owner's turn is taken. */
      const call = (): Promise<void> | undefined => {
        // Also at its turn the action of the act: a later one can be about another record.
        const { action } = made;
        const repeats = waits && repeatsLast(change.next);
        before = inEffect();
        left.current = null;
        const result = turns.during(() =>
          action === undefined || repeats
            ? undefined
            : callAction(component, details, (d) => action(change.next, d), keepDraft),
        );
        holds = result !== undefined;
        return result;
      };
      /** The call is over: the next act gets its turn, after this one's write or report. */
      const over = (outcome: { readonly value: T } | null): void => {
        reached.current =
          change.id > superseded.current ||
          newer.current === null ||
          Object.is(outcome?.value, newer.current.value)
            ? outcome
            : null;
        if (holds) turns.pass();
      };
      /** One route for every failure (2.4): latest, superseded, or owner gone. */
      const failed = (error: unknown): void => {
        leave();
        const keptDraft = isKeptDraft(error);
        onReject?.({
          keptDraft,
          message: keptDraft ? keepDraft?.message : undefined,
          latest: change.id === latest.current,
          mounted: mounted.current,
        });
        // A failed change leaves the screen now (conventions 2.5 rule 7), not when React ends the
        // transition, which any other pending action holds: the next change is made on top of what
        // is shown. One that waits stays. The exception is a text that is kept: the field puts it
        // back as its draft when the transition ends, and the characters must not change between
        // (2.4.2 item 4); while another action is pending, it has just done so (`commitWithAction`).
        if (!keptDraft || takesEventPath()) takeOut(change);
        // What the acts before this one wrote has waited for its answer, and now only for another action.
        const written = lastWritten.current;
        if (
          written !== null &&
          written.id > Math.max(superseded.current, props.current.through) &&
          !writesInTransition()
        ) {
          setInternal({ value: settledValue.current, through: written.id, waited: written.wait });
        }
        // After the undo: a message that `onError` renders is not on screen before it.
        const failure = failureOf(error);
        if (failure !== null) afterScope(() => report(failure.error));
        over(before);
      };
      /** The action resolved; nothing is written over a fact. */
      const accept = (write: () => void): void => {
        if (change.id <= superseded.current) return;
        write();
      };
      /**
       * Of the write after the action has settled: the test of the dispatch, made now (conventions
       * 2.3). It is ordinary while another action is pending, for which React would hold a transition.
       * Not while a newer act of this owner waits: the user has asked for something else by then, so
       * this answer comes with the one to that act.
       */
      const writesInTransition = (): boolean =>
        inFlight.current.some(({ id }) => id !== change.id) || !takesEventPath();
      const writeLater = (): void => {
        if (isControlled) {
          // The parent has set its state after its `await`, or in a transition that React holds. Not
          // `takesEventPath()`: with no action to ask (a Slider without `valueCommitAction`) this
          // runs in the scope of the dispatch, whose transition is held all the same.
          if (isActionPending()) {
            change.request = { from: props.current.committed, state: "open" };
          }
          return;
        }
        // Ordinary, the deferred commit has the dispatch's types all the same: React keeps those of
        // its transition while the other action holds that.
        if (writesInTransition()) startTransition(writeValue);
        else writeValue();
      };
      const succeeded = (): void => {
        leave();
        over({ value: change.next });
      };
      /**
       * The event path (conventions 2.3): something is pending that would hold a transition, so the
       * action is called outside any. Returns the promise to wait for; `undefined`: all is done.
       */
      const callInEvent = (): Promise<void> | undefined => {
        noteEventPath(component, props.current.consumerProp);
        return runOnEventPath(() => {
          let result: Promise<void> | undefined;
          try {
            result = call();
          } catch (error) {
            failed(error);
            return undefined;
          }
          // No promise: nothing to await, so nothing is pending and the value is written now.
          if (result === undefined) {
            accept(writeNow);
            succeeded();
          }
          return result;
        });
      };
      // A controlled owner whose consumer passed no action has nobody to ask and shows its
      // optimistic value on the transition path.
      let called: Promise<void> | undefined;
      if (!waits && made.asks && takesEventPath()) {
        const close = openActionScope();
        called = callInEvent();
        if (called === undefined) {
          close();
          return;
        }
        void called.then(close, close);
      }
      const validAt = waits && reducer !== undefined ? made.validity?.() : undefined;
      const turn = waits
        ? turns.wait(
            reducer === undefined,
            () => {
              change.out = true;
              leave();
            },
            (begin) => void act(begin),
          )
        : undefined;

      /** The call and what follows it. `begin`: it is the turn of an act that waited. */
      const act = async (begin?: () => void): Promise<void> => {
        try {
          if (begin !== undefined) {
            const next = nextAtTurn(change);
            // `details.valid` is about the `next` it is passed with (conventions 2.2). The object
            // stays the one of the act: the library's maps are keyed by it.
            if (validAt !== undefined && !sameValue(next, change.next)) {
              Object.assign(details, { valid: validAt(next) });
            }
            change.next = next;
            change.wait = { from: prev, for: "answer" };
            begin();
            if (props.current.asks && takesEventPath()) {
              called = callInEvent();
              if (called === undefined) return;
            } else {
              called = callInTransition(call);
            }
          } else if (called === undefined) {
            called = call();
          }
          // Written before the `await`: a later dispatch of this task may write at once.
          if (called === undefined) accept(writeLater);
          await called;
          if (called !== undefined) accept(writeLater);
        } catch (error) {
          // The transition itself resolves, so React rolls the optimistic value back and no
          // boundary shows.
          failed(error);
          return;
        }
        succeeded();
      };
      // The transition path, the event path once the action returned a promise, and the wait.
      const run = async (): Promise<void> => {
        for (const type of types) addTransitionType(type);
        hold(change);
        holding = true;
        if (turn === undefined) return act();
        const begin = await turn;
        // `null`: replaced by a newer dispatch, dropped by a fact, or called without this
        // transition.
        if (begin !== null) await act(begin);
      };
      startInScope(() => startOwnTransition(run));
      holdReveal();
    },
    [
      props,
      turns,
      supersede,
      takeOut,
      ground,
      nextAtTurn,
      inEffect,
      repeatsLast,
      addPatch,
      hold,
      release,
      mounted,
      report,
      holdReveal,
    ],
  );

  const latestInFlight = useCallback((): { readonly next: T } | null => {
    const last = inFlight.current.at(-1);
    // An urgent write that no commit contains yet (`committedWritten` is updated in the
    // insertion effect of the commit that rendered it).
    const urgent = urgentIntent.current;
    if (
      urgent !== null &&
      urgent.serial > committedWritten.current &&
      (last === undefined || urgent.id > last.id)
    ) {
      return { next: urgent.next };
    }
    return last === undefined ? null : { next: intentOf(inFlight.current) };
  }, [committedWritten, intentOf]);

  const adopt = useCallback(
    (next: T): void => {
      if (props.current.isControlled) return;
      settledValue.current = next;
      setInternal(({ through }) => ({ value: next, through }));
    },
    [props],
  );

  const adoptFact = useCallback(
    (next: T): void => {
      supersede(next);
      // An urgent write no commit contains yet stops being the intent: the fact is the intent
      // now. Same serial, so it is dropped with that write's commit.
      const urgent = urgentIntent.current;
      if (urgent !== null) urgentIntent.current = { ...urgent, next };
      epochRef.current += 1;
      const epoch = epochRef.current;
      const fact = { value: next };
      if (!props.current.isControlled) settledValue.current = next;
      const id = latest.current;
      const internal = { value: settledValue.current, through: id };
      let again = false;
      writeUrgently(
        () => {
          setEpoch(epoch);
          setFactNext(fact);
          setInternal(internal);
          // The app's action made the hide (#380): rendered before the next task, its `toggle`.
          if (again) renderUndo();
          again = true;
        },
        () => latest.current !== id || props.current.through >= id,
      );
    },
    [props, supersede, renderUndo],
  );

  const tell = useCallback(
    (next: T, call: (repeats: boolean) => unknown, accepted: () => boolean): void => {
      const run = (repeats: boolean): void => {
        // Uncontrolled, the committed value is the fact's already, whatever the consumer has.
        const before = props.current.isControlled ? inEffect() : null;
        left.current = null;
        const result = turns.during(() => call(repeats));
        if (!isThenable(result)) return;
        const over = (outcome: { readonly value: T } | null): void => {
          reached.current = outcome;
          turns.pass();
        };
        result.then(
          () => over(accepted() ? { value: next } : null),
          () => over(before),
        );
      };
      if (!turns.taken()) {
        // Settled, but another action holds the commit: the screen still shows what was asked for.
        // A parent that refused has its value back there, and is told.
        run(Object.is(props.current.optimistic, next) && repeatsLast(next));
        return;
      }
      const told = (begin: (() => void) | null): void => {
        if (begin === null) return;
        begin();
        run(repeatsLast(next));
      };
      // Replaced by a request: nobody hears of the fact, so the call that runs is the last word.
      const dropped = (): void => {
        newer.current = null;
      };
      void turns.wait(true, dropped, told).then(told);
    },
    [props, turns, inEffect, repeatsLast],
  );

  return useMemo(
    () => ({
      committed,
      deferred,
      optimistic,
      pending,
      waited,
      dispatch,
      undoLatest,
      resolvedValue,
      latestInFlight,
      adopt,
      adoptFact,
      tell,
      epoch,
      writes: written,
      report,
    }),
    [
      committed,
      deferred,
      optimistic,
      pending,
      waited,
      dispatch,
      undoLatest,
      resolvedValue,
      latestInFlight,
      adopt,
      adoptFact,
      tell,
      epoch,
      written,
      report,
    ],
  );
}
