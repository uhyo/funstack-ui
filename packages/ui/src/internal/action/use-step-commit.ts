"use client";
import { addTransitionType, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { createActionDetails } from "./action-details.js";
import type { EventLogOptions } from "./event-log.js";
import { afterScope, commitWithAction, endedInEvent } from "./action-scope.js";
import { callAction, chainAction, isKeptDraft } from "./call-action.js";
import type { KeepDraftRecord } from "./call-action.js";
import type { ActionDetails, ChangeAction, ChangeReason, Rejectable } from "../types.js";
import { useActionTrigger } from "./use-action-trigger.js";
import { useMounted } from "./use-mounted.js";
import { useTurns } from "./use-turns.js";
import { useControllableAction } from "./use-controllable-action.js";
import { useLatest } from "../use-latest.js";

const addTypes = (types: readonly string[]): void => {
  for (const type of types) addTransitionType(type);
};

/** A value in a box: `null` is a value for some controls, so "none" is the box's absence. */
interface Boxed<V> {
  readonly value: V;
}

/** A step that was told to the step action, for a parent that takes the steps and no commit. */
interface ToldStep {
  /** `"open"` until its call has settled; one that a newer step replaced stays so. */
  state: "open" | "failed" | "done";
  /** Takes the commit of its gesture, whose value it is, off the screen. */
  undo?: () => void;
}

/** Whether the value is valid (conventions 2.2). Of an invalid one, only a form reset makes a commit. */
type WithValid<F> = F & { readonly valid: boolean };

export interface StepCommitOptions<T, V, S, F extends object> {
  /** The controlled value (`undefined`: uncontrolled). */
  readonly controlled: T | undefined;
  readonly defaultValue: T | undefined;
  readonly initialValue: T;
  /** `valueChangeAction`: run in the step transition on every step. */
  readonly stepAction: ChangeAction<T, WithValid<F> & ActionDetails> | undefined;
  /** `valueCommitAction`: the action of `useControllableAction`, once per gesture. */
  readonly commitAction: ChangeAction<T, WithValid<F> & ActionDetails> | undefined;
  /** What the consumer passed, when the two above are functions around it (Slider). */
  readonly consumerActions?: { readonly step: unknown; readonly commit: unknown } | undefined;
  /** The step transition's types (`transitionTypes(component, "change")`). */
  readonly stepTypes: readonly string[];
  /** The commit transition's types (`transitionTypes(component, "commit")`). */
  readonly commitTypes: readonly string[];
  /** `useControllableAction`'s mode-switch warning. */
  readonly warn: { readonly component: string; readonly prop: string };
  /** The commit's event log entry (conventions 16.5). The steps have none. */
  readonly log: EventLogOptions<T>;
  /** The value as the control works with it internally. Stable (a module-level function). */
  readonly toShown: (value: T) => V;
  /** Back to the prop's shape, for the actions. */
  readonly fromShown: (shown: V) => T;
  /** The no-op test of a step and of a commit (conventions 2.3 item 8). */
  readonly equals: (a: V, b: V) => boolean;
  /**
   * The component's `details` fields for a step or a commit from `source`. This adds `valid`.
   */
  readonly details: (reason: ChangeReason, source: S | null) => F;
  /**
   * Whether the control would be valid holding `next` (field-form.md 7.5): `details.valid` of a
   * step, and what decides a commit. Called in the event that dispatches, after `onStep` (so a
   * control that writes its form value there can read it back).
   */
  readonly isValid: (next: V) => boolean;
  /**
   * A gesture ended on an invalid value: no commit action is called (conventions 3.3.1 rule 7)
   * and the control keeps what the user reached on screen.
   */
  readonly onInvalid: (next: V, source: S | null, reason: ChangeReason) => void;
  /**
   * The kept invalid value stays `live` in this hook (Slider) until `endKept`, the next commit, or
   * a parent that adopts it. Otherwise `onInvalid` takes it over (NumberField's draft) and `shown`
   * is the saved value.
   */
  readonly keepsLive: boolean;
  /** A pointer is captured (a drag, a held button): holds `live` on screen by itself. */
  readonly captured: boolean;
  /** Applied to every step's value before the no-op test (NumberField's rounding). */
  readonly normalize?: ((next: V) => V) | undefined;
  /** Called by a step that changed the value, before its action runs. */
  readonly onStep?: ((next: V, reason: ChangeReason) => void) | undefined;
  /** Called by a commit that dispatched, after the dispatch. */
  readonly onCommit?: ((next: V, source: S | null, reason: ChangeReason) => void) | undefined;
  /**
   * The commit action's `details` has `keepDraft` (conventions 2.4.2: NumberField's
   * `valueCommitAction`; Slider's has none). Called when the latest writing commit's action called
   * it, threw or rejected, in both modes, instead of the `"dismiss"` step of a rollback: the control puts back what
   * the gesture reached as a kept draft. `message` is `keepDraft(message)`'s. Called after the
   * action's `await`, before the commit transition ends: a `startTransition` there is entangled
   * with it and commits with the revert.
   */
  readonly onKeptDraft?:
    | ((next: V, source: S | null, message: string | undefined) => void)
    | undefined;
  /**
   * Controlled: a failed value has given way to the parent's, `shown`. There is no `"dismiss"` step
   * then.
   */
  readonly onDropped?: ((shown: V) => void) | undefined;
}

export interface StepCommit<T, V, S> {
  /** What the control shows: `live` while held, else the optimistic value. */
  readonly shown: V;
  /** `shown` for handlers; also written by `step` ahead of the render. */
  readonly shownRef: RefObject<V>;
  /** The optimistic value, in the prop's shape. */
  readonly optimistic: T;
  /** The optimistic value, through `toShown`. */
  readonly optimisticShown: V;
  /** `keepsLive`: what is shown is an invalid value that a commit left unsaved. */
  readonly unsaved: boolean;
  /** A step or a commit is in flight. */
  readonly pending: boolean;
  /** The source of the latest step or commit (raw: not cleared when nothing is pending). */
  readonly pendingSource: S | null;
  /**
   * One step: a pointer move, a key press, a tick, a platform change, the `"dismiss"` revert.
   * Returns `false` when `next` equals what is shown (nothing happened).
   */
  readonly step: (
    next: V,
    source: S | null,
    reason: ChangeReason,
    event: Event | undefined,
  ) => boolean;
  /**
   * Ends the open gesture: dispatches the commit of the value its steps reached, unless no
   * gesture is open, the value is back where the gesture began (from a kept value: at the saved
   * one), or it is invalid (`onInvalid`). Returns whether it dispatched.
   */
  readonly commit: (source: S | null, reason: ChangeReason, event: Event | undefined) => boolean;
  /**
   * One `"dismiss"` step of the shown value for the preview channel, with no `live` step (the
   * control already shows it): a kept draft whose number `stepAction` heard has ended without a
   * step of its own (number-field.md 4.1). The caller has put the form value back first, so the
   * details read it.
   */
  readonly notifyDismiss: () => void;
  /**
   * `keepsLive`: ends a kept value with no step of its own. The saved value is shown again and the
   * preview channel hears one `"dismiss"`, unless `silent`. Returns whether there was one.
   */
  readonly endKept: (silent?: boolean) => boolean;
  /** `keepsLive`: a kept value that no open gesture is moving. */
  readonly isKept: () => boolean;
  /**
   * `keepsLive`: commits the kept value, which has become valid, with the source and the reason of
   * its refused commit (conventions 3.3.1 rule 6). The preview channel has heard it.
   */
  readonly commitKept: () => void;
  /** Opens a gesture at the shown value. */
  readonly openGesture: () => void;
  /** Opens a gesture at the shown value and shows it as `live` (a pointer capture begins). */
  readonly captureGesture: () => void;
  /**
   * Opens a gesture that began at `start`, unless one is open; the value it reached is left as
   * the step that calls this wrote it (Slider's native `input`, whose `change` commits later).
   */
  readonly markGestureStart: (start: V) => void;
  /**
   * For `useFieldValueChange`: whether the latest change was the user's (`"activate"`); consumes
   * it, so a later change from elsewhere is not taken for an edit.
   */
  readonly takeEdit: () => boolean;
}

/**
 * The step and commit core of a continuous control (conventions 2.3 corollary; slider.md 2.2 to
 * 2.4, number-field.md 2.2 to 2.4), shared by Slider and NumberField. Two channels: every step
 * calls `stepAction` in its own transition (`useActionTrigger`; one call at a time, the newest
 * step waits), once per gesture `commitAction` is the action of `useControllableAction`. The value a gesture has
 * reached is urgent state (`live`), shown while a pointer is captured, a step waits for its
 * commit (`stepHeld`) or anything is in flight. A rejected commit in uncontrolled mode, for the
 * latest commit only, leaves the transition and reports the revert as a `"dismiss"` step. A
 * gesture that ends on an invalid value commits nothing (conventions 3.3.1 rule 7).
 *
 * `T` is the prop's value, `V` the value the control works with (Slider: an array per thumb),
 * `S` the source of a gesture (Slider: the thumb index; NumberField: the button, key, wheel or
 * input), `F` the component's `details` fields.
 */
export function useStepCommit<T, V, S, F extends object>(
  options: StepCommitOptions<T, V, S, F>,
): StepCommit<T, V, S> {
  const { controlled, defaultValue, initialValue, commitAction, commitTypes, warn, toShown } =
    options;

  /** The value the open gesture has reached, for rendering. */
  const [live, setLive] = useState<Boxed<V> | null>(null);
  /**
   * A step was taken and its gesture's commit has not been dispatched yet. Holds `live` on
   * screen between a step and its commit when no step transition runs (no `stepAction`):
   * otherwise react-dom restores a controlled input to the old value after its `input`, and
   * Firefox then fires no `change` (slider.md 2.2).
   */
  const [stepHeld, setStepHeld] = useState(false);
  const [pendingSource, setPendingSource] = useState<S | null>(null);
  /** `live` is an invalid value a commit left on screen (`keepsLive`), also while a gesture moves it. */
  const [kept, setKept] = useState(false);
  /** The commit that was refused, while `kept`. */
  const keptRef = useRef<{ readonly source: S | null; readonly reason: ChangeReason } | null>(null);

  /** The value of the latest step, read by the commit in the same or a later event. */
  const liveRef = useRef<Boxed<V> | null>(null);
  /** The shown value when the open gesture began; `null` when no gesture is open. */
  const gestureStart = useRef<Boxed<V> | null>(null);
  /** The value the open gesture began at has been undone since: its end is compared with what is saved. */
  const startUndone = useRef(false);
  /** Counts the commits when they are made: only the latest one's failure acts. */
  const commitSeq = useRef(0);
  /**
   * The reason of the latest change the user or the platform made, consumed by `takeEdit`:
   * `"activate"` dismisses a shown server error, a rollback does not.
   */
  const lastReason = useRef<ChangeReason | null>(null);
  /** The latest step told, and with it those before it that are open. */
  const lastTold = useRef<ToldStep | null>(null);
  const openSteps = useRef<readonly ToldStep[]>([]);
  /** The source of the latest commit, read by `runCommit` when it starts. */
  const dispatchSource = useRef<S | null>(null);
  /** Whether the owner is mounted, hidden or not: a kept draft settling later has no effect. */
  const mounted = useMounted();

  /** The library's wrapper around the consumer's `commitAction`; synchronous when that is. */
  const runCommit = (next: T, details: WithValid<F> & ActionDetails): Promise<void> | undefined => {
    // Nobody to ask about the commit: the step was the request, and it has failed already.
    if (asksSteps && lastTold.current?.state === "failed") {
      (details as Partial<Rejectable>).reject?.();
      afterScope(dropFailed);
      return undefined;
    }
    // `keepDraft` (conventions 2.4.2) is offered by this wrapper's own call: the consumer's
    // details are the ones it attaches last.
    const keep: KeepDraftRecord | undefined =
      options.onKeptDraft === undefined ? undefined : { message: undefined };
    // Through `callAction` here, not only in `useControllableAction`: a `details.reject()`
    // (conventions 2.4.1) must take the reverts below too.
    const call = (): Promise<void> | undefined =>
      commitAction === undefined
        ? undefined
        : callAction(warn.component, details, (d) => commitAction(next, d), keep);
    // This commit is the latest one here: a commit made while another runs replaces the one that
    // waits (conventions 2.5), so the refs are about the commit being called.
    const seq = commitSeq.current;
    const source = dispatchSource.current;
    return chainAction(
      call,
      () => {},
      (error) => {
        // `keepDraft()` or a failure (2.4.2): the latest commit's text is put back, in both modes,
        // and the preview channel stays on its number (no `"dismiss"`). A superseded one changes
        // nothing.
        if (isKeptDraft(error)) {
          if (seq === commitSeq.current && mounted.current) {
            // The value the gesture reached is the control's draft now, not `live`: a later
            // pending step (the `"dismiss"` notice at the draft's end) must show the saved value.
            liveRef.current = null;
            commitWithAction(() => setLive(null));
            options.onKeptDraft?.(toShown(next), source, keep?.message);
          }
          return;
        }
        // In uncontrolled mode, tell the preview channel about the rollback, for the latest commit
        // only, after the event that committed; when the commit ended in that event itself (2.3),
        // before React shows the saved value again, or the step would find nothing to change.
        // `step` and `resolvedValue` are declared below; this runs long after the render.
        if (controlled === undefined && seq === commitSeq.current) {
          // A kept value stays on screen, and the preview channel on its number. So does what a
          // newer gesture holds, until it ends (`commit`).
          const revert = (): void => {
            if (gestureStart.current !== null) startUndone.current = true;
            else if (keptRef.current === null) {
              // The saved value can be on screen already: the undo is rendered at the end of the event.
              if (liveRef.current !== null) shownRef.current = liveRef.current.value;
              step(toShown(resolvedValue()), null, "dismiss", undefined);
            }
          };
          if (endedInEvent()) revert();
          else queueMicrotask(revert);
        }
        // Controlled, there is no step: the parent's value shows again now, as every failed change
        // (conventions 2.5 rule 7), and not when nothing is pending any more.
        if (controlled !== undefined && seq === commitSeq.current) dropFailed();
      },
    );
  };

  /** The parent takes the steps and no commit: a failed step undoes what its gesture ended on. */
  const asksSteps = controlled !== undefined && commitAction === undefined;

  // Conventions 2.3, "Action prop means the consumer's": `runCommit` is the library's wrapper (the
  // `"dismiss"` step of a rollback). Uncontrolled with no `commitAction` the hook gets none and
  // the commit is written on the urgent path, in the commit's own event (slider.md 2.3,
  // number-field.md 2.3): nothing can reject, nothing is pending for a save elsewhere. The hand-
  // over from `live` is in one batch: `setStepHeld(false)` and the urgent write land together.
  const wraps = controlled !== undefined || commitAction !== undefined;
  const commitState = useControllableAction<T, WithValid<F> & ActionDetails>({
    controlled,
    defaultValue,
    initialValue,
    action: wraps ? runCommit : undefined,
    consumer: {
      prop: "valueCommitAction",
      action: options.consumerActions?.commit ?? commitAction,
    },
    transitionTypes: () => commitTypes,
    warn,
    log: options.log,
  });
  const { optimistic, committed, dispatch, undoLatest, resolvedValue } = commitState;
  const committedRef = useLatest(committed);

  // Steps take turns apart from the commits (conventions 2.5 rule 2): while the promise of one is
  // unsettled the newest waits. A synchronous action hears every step.
  const stepTurns = useTurns(warn.component, "valueChangeAction");
  const { pending: stepPending, run: runStep } = useActionTrigger({
    part: warn.component,
    consumer: {
      prop: "valueChangeAction",
      action: options.consumerActions?.step ?? options.stepAction,
    },
    turns: { of: stepTurns, keep: "newest" },
  });

  const optimisticShown = useMemo(() => toShown(optimistic), [optimistic, toShown]);
  const held = options.captured || stepHeld || stepPending || commitState.pending || kept;
  const shown = held && live !== null ? live.value : optimisticShown;
  const pending = stepPending || commitState.pending;
  // Never the optimistic value: a parent that adopted the number has nothing unsaved.
  const unsaved = kept && !options.equals(shown, optimisticShown);

  const shownRef = useLatest(shown);

  const latest = useLatest({
    stepAction: options.stepAction,
    asksSteps,
    /** Uncontrolled: the preview channel hears of a rollback. */
    reverts: controlled === undefined,
    stepTypes: options.stepTypes,
    fromShown: options.fromShown,
    equals: options.equals,
    details: options.details,
    isValid: options.isValid,
    onInvalid: options.onInvalid,
    keepsLive: options.keepsLive,
    normalize: options.normalize,
    onStep: options.onStep,
    onCommit: options.onCommit,
    onDropped: options.onDropped,
    optimisticShown,
    toShown,
    runStep,
    warnName: warn.component,
  });

  /**
   * A failed value gives way to the parent's (`live` covers the optimistic value while anything is
   * pending). Not while a newer gesture moves it: that one may end on the failed value again, which
   * is a change then. Nor when it is kept.
   */
  const dropFailed = useCallback((): void => {
    if (gestureStart.current !== null) startUndone.current = true;
    if (gestureStart.current !== null || keptRef.current !== null) return;
    liveRef.current = null;
    setLive(null);
    setStepHeld(false);
    shownRef.current = latest.current.toShown(committedRef.current);
    latest.current.onDropped?.(shownRef.current);
  }, [latest, shownRef, committedRef]);

  /** Calls the step action, or lets the step wait for its turn. Built in the event. */
  const tellStep = useCallback(
    (next: V, source: S | null, reason: ChangeReason, event: Event | undefined): void => {
      const { stepAction, stepTypes, fromShown, details, isValid } = latest.current;
      // Without a step action there is nothing to run and no consumer update to keep
      // interruptible: no transition, so `data-pending` does not blink on every pointer move.
      if (stepAction === undefined) return;
      // In the event, not in the transition callback: `details.valid` reads the DOM.
      const fields = { ...details(reason, source), valid: isValid(next) };
      const { runStep, warnName } = latest.current;
      const told: ToldStep = { state: "open" };
      lastTold.current = told;
      openSteps.current = [...openSteps.current, told];
      const settled = (state: "done" | "failed"): void => {
        told.state = state;
        openSteps.current = openSteps.current.filter((step) => step !== told);
        if (state === "done") return;
        // Its gesture has ended: the parent has refused what its commit shows.
        if (told.undo === undefined) return;
        told.undo();
        if (told === lastTold.current || gestureStart.current !== null) dropFailed();
      };
      runStep(
        () => {
          // One call at a time: a step before this one that is still open was replaced by it, and
          // must not come back when this one fails.
          const replaced = openSteps.current.slice(0, openSteps.current.indexOf(told));
          for (const step of replaced) step.undo?.();
          openSteps.current = openSteps.current.slice(replaced.length);
          return chainAction(
            () =>
              callAction(warnName, createActionDetails(event, fields), (d) =>
                stepAction(fromShown(next), d),
              ),
            () => settled("done"),
            () => settled("failed"),
          );
        },
        undefined,
        () => addTypes(stepTypes),
      );
    },
    [latest, dropFailed],
  );

  const step = useCallback(
    (next: V, source: S | null, reason: ChangeReason, event: Event | undefined): boolean => {
      const { normalize, equals, onStep } = latest.current;
      if (normalize !== undefined) next = normalize(next);
      // No-op against what the user sees (conventions 2.3 item 8).
      if (equals(next, shownRef.current)) return false;
      const reached = { value: next };
      liveRef.current = reached;
      shownRef.current = next;
      // A controlled parent that adopts steps changes the optimistic value per step.
      lastReason.current = reason;
      setLive(reached);
      setPendingSource(source);
      onStep?.(next, reason);
      // A revert has no commit after it: the optimistic value already shows the committed one.
      if (reason !== "dismiss") setStepHeld(true);
      tellStep(next, source, reason, event);
      return true;
    },
    [latest, shownRef, tellStep],
  );

  /** `live` is given up: the optimistic value is shown again, also to the handlers of this event. */
  const dropLive = useCallback(() => {
    liveRef.current = null;
    setLive(null);
    shownRef.current = latest.current.optimisticShown;
  }, [latest, shownRef]);

  const markKept = useCallback((refused: typeof keptRef.current) => {
    keptRef.current = refused;
    setKept(refused !== null);
  }, []);

  const commit = useCallback(
    (source: S | null, reason: ChangeReason, event: Event | undefined): boolean => {
      const start = gestureStart.current;
      const undone = startUndone.current;
      gestureStart.current = null;
      startUndone.current = false;
      // The commit's own pending state holds `live` from here (set in this same batch).
      setStepHeld(false);
      const reached = liveRef.current;
      const { equals, fromShown, details, isValid, onInvalid, onCommit } = latest.current;
      if (start === null || reached === null) return false;
      // A press that moved nothing asks for nothing: the failed value it held goes back now.
      if (undone && reached === start && keptRef.current === null) {
        if (latest.current.reverts) {
          step(latest.current.optimisticShown, null, "dismiss", undefined);
        } else dropLive();
        return false;
      }
      // Nothing changed since the gesture began (a drag out and back, a trailing `change`). A kept
      // value, or one whose save failed since, is not saved: a gesture from it is compared with the
      // saved one.
      const saved =
        undone || keptRef.current !== null ? latest.current.optimisticShown : start.value;
      if (equals(reached.value, saved)) {
        markKept(null);
        return false;
      }
      const next = reached.value;
      // Conventions 3.3.1 rule 7: an invalid value is not committed, whatever the way to it. Except by a
      // form reset (rule 10): that is not the user's entry.
      const valid = isValid(next);
      const isReset = reason === "platform" && event !== undefined;
      if (!valid && !isReset) {
        lastReason.current = reason;
        if (latest.current.keepsLive) markKept({ source, reason });
        else dropLive();
        onInvalid(next, source, reason);
        return false;
      }
      markKept(null);
      lastReason.current = reason;
      setPendingSource(source);
      dispatchSource.current = source;
      commitSeq.current += 1;
      dispatch(fromShown(next), createActionDetails(event, { ...details(reason, source), valid }));
      if (latest.current.asksSteps && lastTold.current?.state === "open") {
        lastTold.current.undo = undoLatest();
      }
      onCommit?.(next, source, reason);
      return true;
    },
    [dispatch, undoLatest, dropLive, latest, markKept, step],
  );

  /** The `"dismiss"` notice of a kept draft's end: the shown value, no `live` step. */
  const notifyDismiss = useCallback((): void => {
    lastReason.current = "dismiss";
    tellStep(shownRef.current, null, "dismiss", undefined);
  }, [shownRef, tellStep]);

  const endKept = useCallback(
    (silent = false): boolean => {
      if (keptRef.current === null) return false;
      markKept(null);
      setStepHeld(false);
      gestureStart.current = null;
      const equal = latest.current.equals(shownRef.current, latest.current.optimisticShown);
      dropLive();
      if (!equal && !silent) notifyDismiss();
      return true;
    },
    [dropLive, latest, markKept, notifyDismiss, shownRef],
  );

  // A controlled parent adopted the kept value (it takes every step): the value is the parent's
  // from here, and must follow it.
  const adopted = kept && !unsaved && !options.captured && !stepHeld;
  useLayoutEffect(() => {
    if (adopted) markKept(null);
  }, [adopted, markKept]);

  /** A gesture moves the kept value: its own commit decides. */
  const isKept = useCallback(
    (): boolean => keptRef.current !== null && gestureStart.current === null,
    [],
  );
  const commitKept = useCallback((): void => {
    const refused = keptRef.current;
    const reached = liveRef.current;
    if (refused === null || reached === null || !isKept()) return;
    const { source, reason } = refused;
    const { equals, fromShown, details, optimisticShown } = latest.current;
    markKept(null);
    if (equals(reached.value, optimisticShown)) return;
    setPendingSource(source);
    dispatchSource.current = source;
    commitSeq.current += 1;
    dispatch(
      fromShown(reached.value),
      createActionDetails(undefined, { ...details(reason, source), valid: true }),
    );
  }, [dispatch, isKept, latest, markKept]);

  const openGesture = useCallback(() => {
    const start = { value: shownRef.current };
    gestureStart.current = start;
    startUndone.current = false;
    liveRef.current = start;
  }, [shownRef]);

  const captureGesture = useCallback(() => {
    openGesture();
    // A capture alone holds `live` on screen: start it from what is shown, not from the value
    // an earlier gesture left behind (a press that steps nothing).
    setLive({ value: shownRef.current });
  }, [openGesture, shownRef]);

  const markGestureStart = useCallback((start: V) => {
    if (gestureStart.current !== null) return;
    gestureStart.current = { value: start };
    startUndone.current = false;
  }, []);

  const takeEdit = useCallback(() => {
    const edit = lastReason.current === "activate";
    lastReason.current = null;
    return edit;
  }, []);

  return {
    shown,
    shownRef,
    optimistic,
    optimisticShown,
    unsaved,
    pending,
    pendingSource,
    step,
    commit,
    notifyDismiss,
    endKept,
    isKept,
    commitKept,
    openGesture,
    captureGesture,
    markGestureStart,
    takeEdit,
  };
}
