"use client";
import {
  addTransitionType,
  startTransition,
  use,
  useCallback,
  useDeferredValue,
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
import { callAction, isHandledRejection, isKeptDraft, refusalCause } from "./call-action.js";
import { openActionScope } from "./action-scope.js";
import { isHandler, runsInTransition, useTransitionBusy } from "./proto-mode.js";
import { isThenable } from "./call-action.js";
import { useActionErrorReport } from "./action-error.js";
import type { KeepDraftRecord } from "./call-action.js";
import { useConnected } from "./use-connected.js";
import { useModeWarnings } from "../use-dev-warning.js";

export interface UseControllableActionOptions<T, Details extends ActionDetails> {
  /** The controlled prop (`x`). `undefined` means uncontrolled. */
  controlled: T | undefined;
  /** The `defaultX` prop as the consumer passed it; `undefined` when omitted. */
  defaultValue: T | undefined;
  /** Initial uncontrolled value when neither `x` nor `defaultX` is given. */
  initialValue: T;
  /**
   * The `xChangeAction` prop. Called and awaited inside this hook's transition (conventions 2.3:
   * the awaited path). `undefined` on an uncontrolled owner puts every dispatch on the urgent
   * path, so a wrapper must pass `undefined` when the consumer passed no action.
   */
  action: ChangeAction<T, Details> | undefined;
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
   * Runs a dispatch on the path of conventions 2.3, decided per call: controlled, or with an
   * action prop, in the hook's transition with optimistic feedback (the awaited path);
   * uncontrolled with no action prop, an urgent write (the urgent path). `options.whole`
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
   * of them commits uncontrolled state; a later rejection is reported, not thrown), makes `next`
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
}

/** Per-dispatch options of `ControllableAction.dispatch`. Internal. */
export interface DispatchOptions {
  /** Adopt `next` whole instead of applying `reducer` (see `dispatch`). Default `false`. */
  readonly whole?: boolean | undefined;
  /**
   * Run the action and write no state (conventions 3.3.1, an invalid typed draft): no transition
   * types, no optimistic value, no uncontrolled commit, not the in-flight intent
   * (`latestInFlight`), no burst entry. It counts for `pending` and, as the latest dispatch, for
   * the error routing of 2.4, but it does not advance the guard of the uncontrolled write: a
   * writing dispatch still in flight commits when it resolves. Default `false`.
   */
  readonly stateless?: boolean | undefined;
  /**
   * The action's `details` gets `keepDraft` (conventions 2.4.2): the commit of a draft control
   * (TextField, NumberField), writing or stateless. A `keepDraft()` call is a handled rejection
   * (`onReject` with `keptDraft: true`). Default `false`: every other action's `details.keepDraft`
   * is `undefined`.
   */
  readonly keepDraft?: boolean | undefined;
  /**
   * Called when the action rejects (a throw, `details.reject()` or `details.keepDraft()`),
   * whatever route the rejection then takes, before it is rethrown. The caller drops what it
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
  /** The action called `details.keepDraft()` (and threw nothing after it). */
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

/** One uncontrolled reducer-mode dispatch of a burst; `resolved` once its action resolved. */
interface BurstEntry<T, Details> {
  readonly next: T;
  readonly details: Details;
  readonly reducer: (prev: T, next: T, details: Details) => T;
  /** `next` is adopted whole (`DispatchOptions.whole`), not reduced. */
  readonly whole: boolean;
  resolved: boolean;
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
 * and optimistic state (`useOptimistic`, reducer form), the component's own transition, the two
 * paths of a dispatch (conventions 2.3: awaited and urgent), the post-`await` write of
 * uncontrolled state, the latest-dispatch guard, and the reporting of the rejections React would
 * drop: superseded ones, and the latest one once the owner left (conventions 2.4).
 */
export function useControllableAction<T, Details extends ActionDetails = ActionDetails>(
  options: UseControllableActionOptions<T, Details>,
): ControllableAction<T, Details> {
  const { controlled, defaultValue, initialValue, action, transitionTypes, reducer, warn, log } =
    options;
  // Read once per state owner, never per item (conventions 16.4); `null` outside a provider.
  const eventLog = use(EventLogContext);

  const [internal, setInternal] = useState<T>(
    defaultValue === undefined ? initialValue : defaultValue,
  );
  const isControlled = controlled !== undefined;
  const committed = isControlled ? controlled : internal;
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
  const [optimistic, setOptimistic] = useOptimistic(
    committed,
    (prev: T, patch: { next: T; details: Details; epoch: number; whole: boolean }) =>
      patch.epoch < dropEpoch
        ? prev
        : reducer && !patch.whole
          ? reducer(prev, patch.next, patch.details)
          : patch.next,
  );
  const [transitionPending, startOwnTransition] = useTransition();
  const markTransitionBusy = useTransitionBusy(transitionPending);
  const pending = transitionPending || !Object.is(committed, deferred);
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
  /** The latest dispatch, for the error routing of 2.4 (stateless ones included). */
  const latest = useRef(0);
  /** The latest writing dispatch, for the uncontrolled write (stateless ones excluded). */
  const latestWrite = useRef(0);
  const inFlight = useRef<{ count: number; next: T | undefined }>({ count: 0, next: undefined });
  /** The uncontrolled reducer-mode dispatches of the current burst (overlapping), in order. */
  const burst = useRef<BurstEntry<T, Details>[]>([]);
  const connected = useConnected();
  // #329: where a rejection goes (the app-level handler, else `reportError`).
  const report = useActionErrorReport(warn.component);

  useModeWarnings(isControlled, defaultValue !== undefined, warn);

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
    eventLog,
    log,
  });

  /**
   * Marks a dispatch settled. When it was the last one in flight, the uncontrolled reducer-mode
   * dispatches of the burst that resolved are committed, in dispatch order (see `reducer`).
   */
  const settle = useCallback((): void => {
    inFlight.current.count -= 1;
    if (inFlight.current.count > 0) return;
    inFlight.current.next = undefined;
    const resolved = burst.current.filter((entry) => entry.resolved);
    burst.current = [];
    if (resolved.length === 0) return;
    startTransition(() =>
      setInternal((prev) =>
        resolved.reduce(
          (value, entry) =>
            entry.whole ? entry.next : entry.reducer(value, entry.next, entry.details),
          prev,
        ),
      ),
    );
  }, []);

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
        eventLog,
        log,
      } = props.current;

      // Conventions 16.4: every dispatch is where the action is or would be called, so this one
      // emit covers the urgent path, the awaited path and a stateless dispatch. Before the path
      // is taken: the entry comes before the action, outside its transition.
      if (eventLog !== null && log !== undefined) emitRequest(eventLog, log, next, details);

      // The urgent write (conventions 2.3, 3.3). #329: also what a dispatch whose action
      // returned no promise does, in both modes: nothing to await, so nothing waits.
      const writeUrgently = (): void => {
        // Supersede every dispatch in flight as a later awaited dispatch would: none of them
        // commits, and a later rejection of one is reported (2.4). Their settles still count.
        latest.current += 1;
        latestWrite.current += 1;
        if (inFlight.current.count > 0) inFlight.current.next = next;
        urgentSerial.current += 1;
        urgentIntent.current = { next, serial: urgentSerial.current };
        setWritten(urgentSerial.current);
        if (reducer && !whole) {
          setInternal((value) => reducer(value, next, details));
        } else {
          if (reducer) burst.current = [];
          dropEpochRef.current += 1;
          setDropEpoch(dropEpochRef.current);
          setInternal(next);
        }
        const types = transitionTypes?.(next, prev, details) ?? [];
        if (types.length > 0) {
          startTransition(() => {
            for (const type of types) addTransitionType(type);
            setTypeTick((tick) => tick + 1);
          });
        }
      };
      /** #329: a rejection never reaches a boundary by itself: told to the caller, then reported. */
      const rejected = (error: unknown, isLatest: boolean): void => {
        const keptDraft = isKeptDraft(error);
        onReject?.({
          keptDraft,
          message: keptDraft ? keepDraft?.message : undefined,
          latest: isLatest,
          connected: connected.current,
        });
        const cause = refusalCause(error);
        if (cause !== undefined) report(cause.error);
        else if (!isHandledRejection(error)) report(error);
      };

      if (!isControlled && !stateless && action === undefined) {
        writeUrgently();
        return;
      }

      // A stateless dispatch with no action (conventions 3.3.1 rule 10): nothing to run.
      if (stateless && action === undefined) return;

      // #329 (b): the action is called here, in the event, outside any transition, so its own
      // `setState` calls are ordinary updates that no pending action holds. The scope is opened
      // first so that its `useOptimistic` and `addTransitionType` still work (action-scope.ts).
      let result: Promise<void> | undefined;
      // Option (a) of the prototype: the action is called inside the transition, as in beta.26.
      let inTransition = false;
      if (action !== undefined && isHandler(action)) {
        // Option (a): an `onXChange` handler. Called in the event, urgent, not awaited.
        try {
          const returned = action(next, details as never);
          if (isThenable(returned)) returned.then(undefined, report);
        } catch (error) {
          report(error);
        }
        if (!stateless) writeUrgently();
        return;
      }
      if (action !== undefined && runsInTransition()) {
        inTransition = true;
        markTransitionBusy();
      } else if (action !== undefined) {
        const release = openActionScope();
        try {
          result = callAction(component, details, (d) => action(next, d), keepDraft);
        } catch (error) {
          release();
          rejected(error, true);
          return;
        }
        if (result === undefined) {
          // No promise: nothing to await. The value is written now, in both modes (a controlled
          // parent has adopted it or not, in the same batch).
          release();
          onResolve?.();
          if (!stateless) writeUrgently();
          return;
        }
        result.then(release, release);
      }

      const id = ++latest.current;
      const writeId = stateless ? null : ++latestWrite.current;
      const dispatchEpoch = dropEpochRef.current;
      if (!stateless) {
        inFlight.current.count += 1;
        inFlight.current.next = next;
      }
      // Uncontrolled with a reducer: committed from the burst once every dispatch settled.
      const entry: BurstEntry<T, Details> | null =
        !stateless && !isControlled && reducer
          ? { next, details, reducer, whole, resolved: false }
          : null;
      if (entry) burst.current.push(entry);
      // The awaited path: the action returned a promise (or a controlled owner has no action).
      startOwnTransition(async () => {
        if (!stateless) {
          for (const type of transitionTypes?.(next, prev, details) ?? []) addTransitionType(type);
          setOptimistic({ next, details, epoch: dispatchEpoch, whole });
        }
        try {
          await (inTransition && action !== undefined
            ? callAction(component, details, (d) => action(next, d), keepDraft)
            : result);
        } catch (error) {
          if (!stateless) settle();
          rejected(error, id === latest.current);
          return;
        }
        onResolve?.();
        if (stateless) return;
        if (entry) entry.resolved = true;
        settle();
        if (!isControlled && !entry && writeId === latestWrite.current) {
          startTransition(() => setInternal(next));
        }
      });
    },
    [props, settle, setOptimistic, connected, report, markTransitionBusy],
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
      if (!props.current.isControlled) setInternal(next);
    },
    [props],
  );

  const adoptFact = useCallback(
    (next: T): void => {
      // Supersede: no dispatch in flight is the latest any more, so none commits and a later
      // rejection is reported (2.4). Their settles still count down `inFlight`.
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
      if (!props.current.isControlled) setInternal(next);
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
    }),
    [committed, deferred, optimistic, pending, dispatch, latestInFlight, adopt, adoptFact, epoch],
  );
}
