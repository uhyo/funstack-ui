"use client";
import {
  addTransitionType,
  startTransition,
  use,
  useCallback,
  useDeferredValue,
  useInsertionEffect,
  useMemo,
  useOptimistic,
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
  noteEventPath,
  openActionScope,
  runOnEventPath,
  startInScope,
  takesEventPath,
} from "./action-scope.js";
import { callAction, failureOf, isKeptDraft } from "./call-action.js";
import type { KeepDraftRecord } from "./call-action.js";
import { useConnected } from "./use-connected.js";
import { useDispatchCheck } from "./use-dispatch-check.js";
import { useModeWarnings } from "../use-dev-warning.js";
import { arraysEqual, setsEqual } from "../value-set.js";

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
   * With a reducer, uncontrolled state is also committed through it: once every overlapping
   * dispatch has settled, the dispatches that resolved are folded onto the committed value in
   * dispatch order, and a rejected one leaves no trace (conventions 3.3). Without one, the latest
   * dispatch's `next` is committed when it resolves (the latest-dispatch guard). A dispatch made
   * with `{ whole: true }` bypasses the reducer: its `next` replaces the value in both places.
   *
   * It is the library's own function, never a consumer's: it must be pure, and it runs again
   * against another base. It need not be idempotent: each change is applied once per value.
   */
  reducer?: (prev: T, next: T, details: Details) => T;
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
   * An awaited dispatch is in flight (the hook's own transition), or the content regions have not
   * caught up with the value (`committed` and `deferred` differ; conventions 4.3).
   */
  readonly pending: boolean;
  /**
   * Runs a dispatch on the path of conventions 2.3, decided per call. Controlled, or with an action
   * prop: in the hook's transition with optimistic feedback (the transition path), or, while
   * another action is pending, with the action called in the event (the event path). Uncontrolled
   * with no action prop: an urgent write (the urgent path). `options.whole`
   * (internal, never part of a public details type): `next` replaces the value instead of going
   * through `reducer`, in the optimistic step and in the uncontrolled replay of the burst. For a
   * dispatch whose `next` is absolute rather than a per-item step (CheckboxGroup's form reset,
   * Accordion's mount reconciliation). Without a `reducer` every dispatch is already whole.
   */
  readonly dispatch: (next: T, details: Details, options?: DispatchOptions) => void;
  /**
   * The `next` of the most recent dispatch while any dispatch's action is still unsettled, else
   * `null`. Lets a component with a browser-owned path (Accordion's find-in-page reveal) build on
   * what the user already intends instead of on the DOM. Read it from handlers and effects only.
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
   * (the browser hid a popup the library did not hide). Supersedes every dispatch in flight (none
   * of them commits uncontrolled state), makes `next`
   * the in-flight intent, drops the optimistic patches of those dispatches, and in uncontrolled
   * mode writes the committed value. Never calls the action. Every write is urgent: call it from
   * the platform event's listener, outside any transition, so the change commits in that event's
   * own (discrete) commit. Advances `epoch`.
   */
  readonly adoptFact: (next: T) => void;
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
   * Run the action and write no state (conventions 3.3.1, an invalid typed draft): no transition
   * types, no optimistic value, no uncontrolled commit, not the in-flight intent
   * (`latestInFlight`), no burst entry. It counts for `pending`, but it does not advance the guard
   * of the uncontrolled write: a writing dispatch still in flight commits when it resolves. Default `false`.
   */
  readonly stateless?: boolean | undefined;
  /**
   * The action's `details` gets `keepDraft` (conventions 2.4.2): the commit of a draft control
   * (TextField, NumberField), writing or stateless. A `keepDraft()` call, a throw and a rejection
   * all keep the text (`onReject` with `keptDraft: true`). Default `false`: every other action's `details.keepDraft`
   * is `undefined`.
   */
  readonly keepDraft?: boolean | undefined;
  /**
   * Called when the action rejects (a throw, `details.reject()` or `details.keepDraft()`),
   * before the error is reported. The caller drops what it
   * kept for the dispatch (a stateless dispatch's kept draft, conventions 3.3.1 rule 6), or puts
   * the dispatched text back as a kept draft (`refusal.keptDraft`, 2.4.2). `refusal.latest`:
   * this dispatch is still the latest one (2.5: only the latest one's `keepDraft()` acts).
   */
  readonly onReject?: ((refusal: Refusal) => void) | undefined;
  /**
   * Called when the action resolves (no throw, no `reject()`, no `keepDraft()`), before the
   * uncontrolled write. The caller marks what the dispatch kept (a stateless dispatch's kept
   * draft is `unsaved` from its settle, conventions 3.3.1 rule 11).
   */
  readonly onResolve?: (() => void) | undefined;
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
   * The owner's effects are connected at the settle: not unmounted, not hidden by an
   * `<Activity>`. A `keepDraft()` that settles after the owner left has no effect (conventions
   * 2.4.2 items 2 and 12): its message must not reach a Field the control is no longer in.
   */
  readonly connected: boolean;
}

/** One dispatch's effect on the value. */
interface Change<T, Details> {
  /** The dispatch's number: changes apply in dispatch order, whenever they were written. */
  readonly id: number;
  readonly next: T;
  readonly details: Details;
  /** `next` is adopted whole (`DispatchOptions.whole`), not reduced. */
  readonly whole: boolean;
}

/** One uncontrolled reducer-mode dispatch of a burst; `resolved` once its action resolved. */
interface BurstEntry<T, Details> extends Change<T, Details> {
  resolved: boolean;
}

/**
 * The uncontrolled value. With a reducer, a change may be written at once (the urgent path, or an
 * action that returned no promise on the event path) while older dispatches are in flight. Their
 * changes come first when they resolve, so the written ones are kept with the value they started
 * from: `value` is `changes` applied to `base`.
 */
interface Internal<T, Details> {
  readonly value: T;
  readonly base: T;
  readonly changes: readonly Change<T, Details>[];
}

/** The optimistic step of a dispatch, with the drop epoch it was made in. */
interface Patch<T, Details> extends Change<T, Details> {
  readonly epoch: number;
  /** A controlled owner's action was called in the event and returned no promise. */
  readonly request?: Request<T> | undefined;
}

/**
 * What a controlled owner asked for on the event path without getting a promise. The parent has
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
 * older patches re-base. `waiting`: a request is unanswered. `answered`: the requests this render found
 * answered.
 */
function showControlled<T, Details>(
  controlled: T,
  patches: readonly Patch<T, Details>[],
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
  for (const patch of [...patches].sort((a, b) => a.id - b.id)) {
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
  return { value, waiting, answered };
}

const NOTHING: readonly never[] = [];

/** proto/329b: a dispatch that waits for its owner's pending action. */
interface Waiter {
  /** `true`: its turn. `false`: a newer dispatch replaced it, the action is not called. */
  readonly begin: (go: boolean) => void;
  readonly writes: boolean;
}

/** A value with nothing in flight before it. */
const settled = <T>(value: T): Internal<T, never> => ({ value, base: value, changes: NOTHING });

/** Applies `changes` to `base` in dispatch order. */
function applyChanges<T, Details>(
  base: T,
  changes: readonly Change<T, Details>[],
  reducer: ((prev: T, next: T, details: Details) => T) | undefined,
): T {
  return [...changes]
    .sort((a, b) => a.id - b.id)
    .reduce(
      (value, { next, details, whole }) =>
        whole || reducer === undefined ? next : reducer(value, next, details),
      base,
    );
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
 * paths of a dispatch (conventions 2.3: transition, event and urgent), the post-`await` write of
 * uncontrolled state, the latest-dispatch guard, and the report of every failed action
 * (conventions 2.4): nothing is rethrown in the transition.
 */
export function useControllableAction<T, Details extends ActionDetails = ActionDetails>(
  options: UseControllableActionOptions<T, Details>,
): ControllableAction<T, Details> {
  const { controlled, defaultValue, initialValue, action, transitionTypes, reducer, warn, log } =
    options;
  const consumer = options.consumer ?? { prop: `${warn.prop}ChangeAction`, action };
  // Read once per state owner, never per item (conventions 16.4); `null` outside a provider.
  const eventLog = use(EventLogContext);

  const [internal, setInternal] = useState<Internal<T, Details>>(() =>
    settled(defaultValue === undefined ? initialValue : defaultValue),
  );
  const isControlled = controlled !== undefined;
  const committed = isControlled ? controlled : internal.value;
  // The drop epoch: urgent state. A patch carries the epoch of its dispatch and the reducer of
  // the render ignores it once the render's epoch is newer: React re-applies pending optimistic
  // updates on every render with that render's reducer, so one urgent `setDropEpoch` drops every
  // patch of a superseded dispatch in that urgent commit (probed, issue-148 memo). Advanced by a
  // fact and by a single-valued urgent-path write (conventions 3.3). The passthrough stays the
  // plain committed value: an object passthrough (`{ value, epoch }`, the design's sketch)
  // defeats React's bailout of a render whose state did not change, which an inline ref re-run
  // on every render turns into an update loop.
  const [dropEpoch, setDropEpoch] = useState(0);
  const dropEpochRef = useRef(0);
  // How many facts were adopted (`epoch`, returned). Kept apart from the drop epoch: an
  // urgent-path write must not make `deferred` jump to `committed`, a fact must (below).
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
  // The patches of the dispatches in flight, collected rather than reduced one by one: a change
  // written at once has its place between them (`Internal`), or an older patch of the same item
  // would undo it on screen.
  const [patches, addPatch] = useOptimistic(
    NOTHING as readonly Patch<T, Details>[],
    (prev, patch: Patch<T, Details>) => [...prev, patch],
  );
  const shown = patches.filter((patch) => patch.epoch >= dropEpoch);
  const requests =
    isControlled && shown.length > 0 ? showControlled(committed, shown, reducer) : null;
  const optimistic =
    requests !== null
      ? requests.value
      : shown.length === 0
        ? committed
        : applyChanges(internal.base, [...shown, ...internal.changes], reducer);
  useInsertionEffect(() => {
    if (requests === null) return;
    for (const { request } of shown) {
      if (request === undefined || request.state === "answered") continue;
      request.state = requests.answered.includes(request) ? "answered" : "open";
      request.from = committed;
    }
  });
  const [transitionPending, startOwnTransition] = useTransition();
  const pending =
    transitionPending || requests?.waiting === true || !Object.is(committed, deferred);
  // The companion transition's state update (`internal-hooks.md` 3.4): no visible effect, it
  // gives the transition types of an urgent-path dispatch a transition to ride on.
  const [, setTypeTick] = useState(0);
  // Urgent-path writes, counted, so `latestInFlight` reports one until a commit contains it: a
  // second dispatch in the same task (StrictMode's re-run of a mount reconciliation, a
  // pre-hydration reconciliation followed by a click) must see the first one as the intent,
  // as it sees an awaited dispatch in flight.
  const [written, setWritten] = useState(0);
  const committedWritten = useLatest(written);
  const urgentIntent = useRef<{ readonly next: T; readonly serial: number } | null>(null);
  const urgentSerial = useRef(0);
  /** The latest dispatch, stateless ones included: only its refusal acts (`Refusal.latest`). */
  const latest = useRef(0);
  /** The latest writing dispatch, for the uncontrolled write (stateless ones excluded). */
  const latestWrite = useRef(0);
  const inFlight = useRef<{ count: number; next: T | undefined }>({ count: 0, next: undefined });
  /** The uncontrolled reducer-mode dispatches of the current burst (overlapping), in order. */
  const burst = useRef<BurstEntry<T, Details>[]>([]);
  const connected = useConnected();
  const report = useActionErrorReport(warn.component, connected);
  // proto/329b item 1: one action of an owner at a time. `busy`: actions of this owner whose
  // promise is unsettled (or that were given their turn). `waiting`: dispatches made meanwhile.
  const turns = useRef<{ busy: number; waiting: Waiter[] }>({ busy: 0, waiting: [] });
  const endTurn = useCallback((): void => {
    const lane = turns.current;
    lane.busy -= 1;
    if (lane.busy > 0) return;
    const waiter = lane.waiting.shift();
    if (waiter === undefined) return;
    lane.busy += 1;
    waiter.begin(true);
  }, []);

  useModeWarnings(isControlled, defaultValue !== undefined, warn);
  useDispatchCheck(warn.component, consumer.prop, consumer.action);

  // The functions below keep one identity for the hook's lifetime, so the returned object changes
  // only with its state, and the components' memoised context values are reused across renders
  // that change none of it. They read the props of the last committed render through `props`;
  // they run from handlers, actions and effects, never render.
  const props = useLatest({
    committed,
    isControlled,
    action,
    transitionTypes,
    reducer,
    component: warn.component,
    consumerProp: consumer.prop,
    asks: consumer.action !== undefined,
    transitionPending,
    eventLog,
    log,
  });

  /** One dispatch less in flight. Returns whether it was the last one. */
  const leave = useCallback((): boolean => {
    inFlight.current.count -= 1;
    if (inFlight.current.count > 0) return false;
    inFlight.current.next = undefined;
    return true;
  }, []);

  /**
   * Marks a dispatch settled. When it was the last one in flight, the uncontrolled reducer-mode
   * dispatches of the burst that resolved are committed, in dispatch order (see `reducer`).
   */
  const settle = useCallback((): void => {
    if (!leave()) return;
    const resolved = burst.current.filter((entry) => entry.resolved);
    burst.current = [];
    if (resolved.length === 0) return;
    const { reducer } = props.current;
    startTransition(() =>
      setInternal(({ base, changes }) =>
        settled(applyChanges(base, [...resolved, ...changes], reducer)),
      ),
    );
  }, [leave, props]);

  const dispatch = useCallback(
    (next: T, details: Details, options?: DispatchOptions): void => {
      const whole = options?.whole ?? false;
      const stateless = options?.stateless ?? false;
      const onReject = options?.onReject;
      const onResolve = options?.onResolve;
      const keepDraft: KeepDraftRecord | undefined = options?.keepDraft
        ? { message: undefined }
        : undefined;
      // Read once, at the call, as the per-render closure did: the action, the mode and the
      // previous value belong to the UI the user acted on, even after the `await`.
      const {
        committed: prev,
        isControlled,
        action,
        transitionTypes,
        reducer,
        component,
        consumerProp,
        asks,
        eventLog,
        log,
      } = props.current;

      // Conventions 16.4: every dispatch is where the action is or would be called, so this one
      // emit covers the urgent path, the awaited path and a stateless dispatch. Before the path
      // is taken: the entry comes before the action, outside its transition.
      if (eventLog !== null && log !== undefined) emitRequest(eventLog, log, next, details);

      // A stateless dispatch with no action (conventions 3.3.1 rule 10): nothing to run, nothing
      // to write, nothing to show pending. A transition with nothing in it would only be held by
      // any action pending elsewhere.
      if (stateless && action === undefined) return;

      const id = ++latest.current;
      const writeId = stateless ? null : ++latestWrite.current;
      const dispatchEpoch = dropEpochRef.current;

      /**
       * Writes the value now, outside any transition: the urgent path, and an action that returned
       * no promise on the event path. Single-valued state then belongs to this dispatch alone;
       * set-valued state keeps the dispatches in flight. Controlled, the value is the parent's and
       * the request is kept until it is answered (`Request`).
       */
      const writeNow = (): void => {
        urgentSerial.current += 1;
        urgentIntent.current = { next, serial: urgentSerial.current };
        setWritten(urgentSerial.current);
        const types = transitionTypes?.(next, prev, details) ?? [];
        if (isControlled) {
          startTransition(() => {
            for (const type of types) addTransitionType(type);
            if (types.length > 0) setTypeTick((tick) => tick + 1);
            const request: Request<T> = { from: prev, state: "new" };
            addPatch({ id, next, details, epoch: dropEpochRef.current, whole, request });
          });
          return;
        }
        // Set, when the action dispatched on this owner itself: that dispatch is the newer one.
        const superseded = writeId !== latestWrite.current;
        if (reducer && (!whole || superseded)) {
          const change = { id, next, details, whole };
          const idle =
            !superseded && inFlight.current.count === 0 && !props.current.transitionPending;
          setInternal(({ value, base, changes }) => {
            if (idle) return settled(applyChanges(value, [change], reducer));
            const all = [...changes, change];
            return { value: applyChanges(base, all, reducer), base, changes: all };
          });
        } else {
          // Single-valued, or a whole dispatch: the optimistic values of the dispatches in
          // flight are dropped in this write's own commit, so the trigger shows `next`.
          burst.current = [];
          dropEpochRef.current += 1;
          setDropEpoch(dropEpochRef.current);
          setInternal(settled(next));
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

      // The urgent path (conventions 2.3, 3.3): uncontrolled with no action prop, nothing to
      // call. It supersedes every dispatch in flight as a later one with an action would: none of
      // them commits. Their settles still count.
      if (!isControlled && action === undefined) {
        if (inFlight.current.count > 0) inFlight.current.next = next;
        writeNow();
        return;
      }

      if (!stateless) {
        inFlight.current.count += 1;
        inFlight.current.next = next;
      }
      /** Uncontrolled with a reducer: committed from the burst once every dispatch settled. */
      let entry: BurstEntry<T, Details> | null = null;
      const joinBurst = (): void => {
        if (stateless || isControlled || !reducer) return;
        entry = { id, next, details, whole, resolved: false };
        burst.current.push(entry);
      };
      /** One route for every failure (2.4): latest, superseded, or owner gone. */
      const rejected = (error: unknown): void => {
        const keptDraft = isKeptDraft(error);
        onReject?.({
          keptDraft,
          message: keptDraft ? keepDraft?.message : undefined,
          latest: id === latest.current,
          connected: connected.current,
        });
        const failure = failureOf(error);
        if (failure !== null) afterScope(() => report(failure.error));
      };
      /** Calls the action; its promise holds this owner's turn. `taken`: the turn was given. */
      const call = (taken = false): Promise<void> | undefined => {
        if (action === undefined) return undefined;
        // A dispatch that waited calls the action of the render that is current now.
        const current = taken ? (props.current.action ?? action) : action;
        let result: Promise<void> | undefined;
        try {
          result = callAction(component, details, (d) => current(next, d), keepDraft);
        } catch (error) {
          if (taken) endTurn();
          throw error;
        }
        if (result === undefined) {
          if (taken) endTurn();
          return undefined;
        }
        if (!taken) turns.current.busy += 1;
        void result.then(endTurn, endTurn);
        return result;
      };

      // proto/329b item 1: this owner's action is pending, so the dispatch waits its turn. The
      // value shows at once (the optimistic patch); a newer single value replaces a waiting one.
      let turn: Promise<boolean> | null = null;
      if (action !== undefined && turns.current.busy > 0) {
        let begin!: (go: boolean) => void;
        turn = new Promise<boolean>((resolve) => {
          begin = resolve;
        });
        const lane = turns.current;
        if (!reducer && !stateless) {
          lane.waiting = lane.waiting.filter((waiter) => {
            if (waiter.writes) waiter.begin(false);
            return !waiter.writes;
          });
        }
        lane.waiting.push({ begin, writes: !stateless });
      }

      // The event path (conventions 2.3): something is pending that would hold a transition, so
      // the action is called here, in the event. A controlled owner whose consumer passed no
      // action has nobody to ask and shows its optimistic value on the transition path.
      let called: { readonly result: Promise<void> } | null = null;
      if (turn === null && asks && takesEventPath()) {
        noteEventPath(component, consumerProp);
        const close = openActionScope();
        const result = runOnEventPath((): Promise<void> | undefined => {
          let result: Promise<void> | undefined;
          try {
            result = call();
          } catch (error) {
            close();
            if (!stateless) leave();
            rejected(error);
            return undefined;
          }
          if (result !== undefined) return result;
          // No promise: nothing to await, so nothing is pending and the value is written now.
          close();
          onResolve?.();
          if (stateless) return undefined;
          leave();
          // Single-valued: not over the value of a dispatch that the action made on this owner.
          if (reducer || writeId === latestWrite.current) writeNow();
          return undefined;
        });
        if (result === undefined) return;
        void result.then(close, close);
        called = { result };
      }
      joinBurst();

      // The transition path, and the event path once the action returned a promise.
      const run = async (): Promise<void> => {
        if (!stateless) {
          for (const type of transitionTypes?.(next, prev, details) ?? []) addTransitionType(type);
          // Not over the newer value of a dispatch that the action made on this owner.
          if (reducer || writeId === latestWrite.current) {
            addPatch({ id, next, details, epoch: dispatchEpoch, whole });
          }
        }
        try {
          if (turn !== null) {
            if (!(await turn)) {
              // Replaced before its turn: the action is not called, nothing is committed.
              if (!stateless) settle();
              return;
            }
            // After an `await`: outside the transition, as on the event path.
            const close = openActionScope();
            let result: Promise<void> | undefined;
            try {
              result = runOnEventPath(() => call(true));
            } finally {
              if (result === undefined) close();
              else void result.then(close, close);
            }
            await result;
          } else await (called === null ? call() : called.result);
        } catch (error) {
          if (!stateless) settle();
          // The transition itself resolves, so React rolls the optimistic value back and no
          // boundary shows.
          rejected(error);
          return;
        }
        onResolve?.();
        if (stateless) return;
        if (entry) entry.resolved = true;
        settle();
        if (!isControlled && !entry && writeId === latestWrite.current) {
          startTransition(() => setInternal(settled(next)));
        }
      };
      startInScope(() => startOwnTransition(run));
    },
    [props, leave, settle, addPatch, connected, report, endTurn],
  );

  const latestInFlight = useCallback((): { readonly next: T } | null => {
    const { count, next } = inFlight.current;
    if (count > 0) return { next: next as T };
    // An urgent write that no commit contains yet (`committedWritten` is updated in the
    // insertion effect of the commit that rendered it).
    const urgent = urgentIntent.current;
    if (urgent !== null && urgent.serial > committedWritten.current) return { next: urgent.next };
    return null;
  }, [committedWritten]);

  const adopt = useCallback(
    (next: T): void => {
      if (!props.current.isControlled) setInternal(settled(next));
    },
    [props],
  );

  const adoptFact = useCallback(
    (next: T): void => {
      // Supersede: no dispatch in flight is the latest any more, so none commits.
      // Their settles still count down `inFlight`.
      latest.current += 1;
      latestWrite.current += 1;
      if (inFlight.current.count > 0) inFlight.current.next = next;
      // An urgent write no commit contains yet stops being the intent: the fact is the intent
      // now. Same serial, so it is dropped with that write's commit.
      const urgent = urgentIntent.current;
      if (urgent !== null) urgentIntent.current = { next, serial: urgent.serial };
      burst.current = [];
      dropEpochRef.current += 1;
      setDropEpoch(dropEpochRef.current);
      epochRef.current += 1;
      setEpoch(epochRef.current);
      setFactNext({ value: next });
      if (!props.current.isControlled) setInternal(settled(next));
    },
    [props],
  );

  return useMemo(
    () => ({
      committed,
      deferred,
      optimistic,
      pending,
      dispatch,
      latestInFlight,
      adopt,
      adoptFact,
      epoch,
      writes: written,
      report,
    }),
    [
      committed,
      deferred,
      optimistic,
      pending,
      dispatch,
      latestInFlight,
      adopt,
      adoptFact,
      epoch,
      written,
      report,
    ],
  );
}
