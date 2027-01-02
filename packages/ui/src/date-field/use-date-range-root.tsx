"use client";
import { use, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties, FocusEvent, ReactNode, RefObject } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { commitWithAction } from "../internal/action/action-scope.js";
import {
  intendedValue,
  useControllableAction,
} from "../internal/action/use-controllable-action.js";
import type { Refusal } from "../internal/action/use-controllable-action.js";
import { announce as speak } from "../internal/announce.js";
import { dataAttr } from "../internal/data-attr.js";
import {
  compareDates,
  createDateObjects,
  requireTemporal,
} from "../internal/date/calendar-date.js";
import type { DateObjects } from "../internal/date/calendar-date.js";
import { dateInputValue } from "../internal/date/date-input-value.js";
import type { DateRange, DateRangeLike } from "../internal/date/date-like.js";
import { endsOf, parseRange } from "../internal/date/date-range.js";
import { formatDateRange, formatPattern } from "../internal/date/format-date.js";
import { consumeEscape, isComposingKey, isEscapeRequest } from "../internal/escape-key.js";
import { hasLeft } from "../internal/form/draft-input.js";
import { FieldContext } from "../internal/form/field-context.js";
import {
  resolveFieldDefaults,
  useFieldControl,
  useFieldValueChange,
} from "../internal/form/use-field-control.js";
import { useResetTarget } from "../internal/form/use-form-reset.js";
import { useFormOwnerEvent } from "../internal/form/use-form-owner-event.js";
import type { FormAssociatedElement } from "../internal/form/use-form-owner-event.js";
import { focusStaysIn, hasFocusIn, useLeftDraft } from "../internal/form/use-left-draft.js";
import { useLateCommit, useRefusalAdvice } from "../internal/form/use-late-commit.js";
import { useNativeGroupReconciliation } from "../internal/form/use-native-group-reconciliation.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import { isAttempt } from "../internal/form/submission-attempt.js";
import { nativeValid } from "../internal/form/validity.js";
import type { ValidatableElement } from "../internal/form/validity.js";
import { mergeTokenLists } from "../internal/merge-props.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  DraftKeepable,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { GROUP_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import type { DateFieldContextValue, DateInputBinding } from "./date-field-context.js";
import type { DateFieldRootCommonProps, DateFieldState, SaveOptions } from "./date-field-root.js";
import { useDateDraft } from "./use-date-draft.js";
import type { DateDraft, DateDraftApi, KeptDraft } from "./use-date-draft.js";
import { limitValue, useDateFieldContextValue } from "./use-date-field-context-value.js";
import { NAMESPACES, useDateSettings } from "./use-date-settings.js";
import type { DateComponent } from "./use-date-settings.js";

const isDev = process.env.NODE_ENV !== "production";

const NO_NAMES: readonly string[] = [];

/** Details passed as the second argument of `DateField.Root selectionMode="range"`'s `valueChangeAction`. */
export interface DateFieldRangeValueChangeDetails extends ActionDetails {
  /**
   * `"activate"`: the user committed a range. `"platform"`: a form reset, or texts typed before
   * hydration.
   */
  readonly reason: ChangeReason;
  /** The saved range before this change. */
  readonly previous: DateRange | null;
  /** As a single day's: `false` only for a form reset to an invalid range (an empty `required` one). */
  readonly valid: boolean;
}

/** State of `DateField.Root selectionMode="range"`. */
export interface DateFieldRootRangeState extends Omit<DateFieldState, "value" | "text"> {
  /** The shown range, optimistic; not the draft's. Content rendered from it must not suspend. */
  readonly value: DateRange | null;
}

/**
 * Props of `DateField.Root selectionMode="range"`: two inputs for the first and the last day, and one request
 * for both.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export interface DateFieldRootRangeProps extends DateFieldRootCommonProps {
  /** The value is a range of days. Fixed at mount. */
  selectionMode: "range";
  /** Controlled range: two days, each a `Temporal.PlainDate` or its ISO string. `null`: none. */
  value?: DateRangeLike | null;
  /**
   * Initial range in uncontrolled mode; also the form-reset target (the latest value).
   *
   * @defaultValue `null`
   */
  defaultValue?: DateRangeLike | null;
  /**
   * Runs inside the Root's transition when the user has changed the range and leaves an input or presses
   * Enter, and for a form reset. `next` is `null` when both inputs are empty. Not called for one date
   * alone, for an end before the start, nor for a text that is not a date: they stay in the field, unsaved.
   * A form reset is the one call with `details.valid` `false`, when its target is invalid.
   * A rejection and `details.keepDraft(message?)` keep the texts, `details.reject()` shows the saved
   * range again. A Server Function receives strings: wrap it.
   */
  valueChangeAction?: ChangeAction<
    DateRange | null,
    DateFieldRangeValueChangeDetails & DraftKeepable
  >;
  /**
   * What is announced (`ariaNotify()`) after a range was requested. Return `null` to announce nothing.
   *
   * @defaultValue the range in words
   */
  announce?: (range: DateRange, state: DateFieldRootRangeState) => string | null;
  /** Form participation: the ISO string of the first day is posted under it, `""` without a range. */
  startName?: string;
  /** Form participation: the ISO string of the last day. */
  endName?: string;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DateFieldRootRangeState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DateFieldRootRangeState>;
  /** The parts, or a function of the state. */
  children?: StateValue<ReactNode, DateFieldRootRangeState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, DateFieldRootRangeState>;
}

export interface DateRangeRootHook {
  /** For a `DateFieldContext` around `element`. */
  readonly context: DateFieldContextValue;
  readonly element: ReactNode;
  /** The range as its string. */
  readonly optimistic: string | null;
  readonly committed: string | null;
  readonly pending: boolean;
  readonly min: string | null;
  readonly max: string | null;
  readonly today: string | null;
  /** The start that is there alone: the first pick of a calendar, or a typed one. */
  readonly anchor: string | null;
  /** The first pick: the start, with no end yet. */
  readonly begin: (date: string) => void;
  /** The second pick. As `DateFieldRootHook.pick`. */
  readonly pick: (range: string, event: Event, close: () => void) => void;
  /** The saved range again. */
  readonly cancel: () => void;
}

/** Of the pair, `undefined` for a text that is not a date. */
type Day = string | null | undefined;

const startOf = (range: string | null): string | null => (range === null ? null : endsOf(range)[0]);
const endOf = (range: string | null): string | null => (range === null ? null : endsOf(range)[1]);

/** The day that the text on screen says, at this moment. */
function dayNow({ now }: DateDraftApi, shown: string | null): string | null {
  const { kept, typing } = now();
  return kept !== null ? kept.value : typing !== null ? typing.value : shown;
}

/**
 * The constraints of each input from the other, by the platform's own checks: an input is `required` while the
 * other one holds a date, and the end is not before the start. React renders the same; a commit asks in its event.
 */
function constrain(
  first: HTMLInputElement | null,
  last: HTMLInputElement | null,
  own: { readonly required: boolean; readonly min: string | null },
  from: string | null,
  to: string | null,
): void {
  if (first !== null) first.required = own.required || to !== null;
  if (last === null) return;
  last.required = own.required || from !== null;
  last.min = limitValue(laterOf(own.min, from)) ?? "";
}

/**
 * `DateField.Root` and `DatePicker.Root` for a range (design/components/date-picker.md 5): two inputs, each
 * with a draft of its own, and one value. **What is not a whole range is the field's draft**, of both inputs
 * together: a commit that finds one keeps both texts, and requests nothing.
 */
export function useDateRangeRoot(
  props: DateFieldRootRangeProps,
  component: DateComponent,
  isPopupOpen?: () => boolean,
): DateRangeRootHook {
  const {
    selectionMode: _mode,
    value: valueProp,
    defaultValue: defaultValueProp,
    valueChangeAction,
    min: _min,
    max: _max,
    today: _today,
    locale: _locale,
    format: _format,
    announce,
    startName,
    endName,
    form,
    required: requiredProp = false,
    disabled: disabledProp = false,
    readOnly: readOnlyProp = false,
    className,
    style,
    children,
    render,
    ...rest
  } = props;
  const part = `${component}.Root`;
  requireTemporal(part);
  const controlled = parseRange(valueProp, `${part} value`);
  const defaultValue = parseRange(defaultValueProp, `${part} defaultValue`);
  const settings = useDateSettings(props, component);
  const { min, max, today, locale, format, textOf } = settings;

  const field = use(FieldContext);
  const { disabled, required, readOnly } = resolveFieldDefaults(field, {
    name: undefined,
    disabled: disabledProp,
    required: requiredProp,
    readOnly: readOnlyProp,
  });
  const fieldInvalid = field === null ? undefined : field.state.invalid;
  const showCommitError = field?.showCommitError;
  const reportRefusal = field?.reportRefusal;
  const refreshField = field?.refresh;
  const inField = field !== null;
  const fieldState = field?.state;
  const errorNames = field?.errorNames ?? NO_NAMES;
  const id = useId();

  // --- State ----------------------------------------------------------------------------------

  const startVisible = useRef<HTMLInputElement | null>(null);
  const endVisible = useRef<HTMLInputElement | null>(null);
  const [objects] = useState(createDateObjects);
  const { optimistic, committed, pending, dispatch, latestInFlight } = useControllableAction<
    string | null,
    DateFieldRangeValueChangeDetails & DraftKeepable
  >({
    controlled,
    defaultValue,
    initialValue: null,
    action:
      valueChangeAction &&
      (((next, details) =>
        valueChangeAction(next === null ? null : objects.range(next), details)) as ChangeAction<
        string | null,
        DateFieldRangeValueChangeDetails & DraftKeepable
      >),
    consumer: { prop: "valueChangeAction", action: valueChangeAction },
    transitionTypes: () => transitionTypes(NAMESPACES[component]),
    warn: { component: part, prop: "value" },
    log: { component, state: "value", typed: () => startVisible.current },
  });

  const common = {
    textOf,
    locale,
    format,
    today,
    min,
    max,
    disabled,
    readOnly,
    formatText: settings.formatText,
    reportRefusal: undefined,
    inField,
  };
  const start = useDateDraft({
    ...common,
    visibleRef: startVisible,
    shown: startOf(optimistic),
  });
  const end = useDateDraft({ ...common, visibleRef: endVisible, shown: endOf(optimistic) });
  const { api: a } = start;
  const { api: b } = end;
  // The two are one draft: one with a date alone, or with an end before its start, is unsaved as a whole.
  const unsaved = start.unsaved || end.unsaved;
  const invalid = fieldInvalid === true;
  const state = useMemo<DateFieldRootRangeState>(
    () => ({
      value: optimistic === null ? null : objects.range(optimistic),
      unsaved,
      pending,
      disabled,
      readOnly,
      required,
      invalid,
    }),
    [objects, optimistic, unsaved, pending, disabled, readOnly, required, invalid],
  );
  const latest = useLatest({
    optimistic,
    committed,
    disabled,
    readOnly,
    required,
    min,
    locale,
    textOf,
    announce,
    state,
    errorNames,
  });

  // --- The two hidden inputs --------------------------------------------------------------------

  /** Both hidden inputs hold what their texts say, and the visible ones have their messages. */
  const syncPair = useCallback(() => {
    const { optimistic: shown } = latest.current;
    const from = dayNow(a, startOf(shown));
    const to = dayNow(b, endOf(shown));
    constrain(a.hiddenRef.current, b.hiddenRef.current, latest.current, from, to);
    a.syncHidden(from);
    b.syncHidden(to);
  }, [a, b, latest]);
  /** Before the check of a commit. */
  const tryPair = useCallback(
    (from: string | null, to: string | null) => {
      constrain(a.hiddenRef.current, b.hiddenRef.current, latest.current, from, to);
      a.tryDay(from);
      b.tryDay(to);
    },
    [a, b, latest],
  );
  /**
   * The input at fault, the start first: what a Field reads the validity of, and describes with its error. Not
   * by the custom message in the slot, which the Field puts where this says.
   */
  const atFault = useCallback((): DateDraftApi => {
    const first = a.hiddenRef.current;
    const isFirst =
      a.ownMessage() !== "" ||
      (first !== null && !nativeValid(first)) ||
      (startName !== undefined && latest.current.errorNames.includes(startName));
    return isFirst ? a : b;
  }, [a, b, latest, startName]);
  /** The range in the two hidden inputs, for a Field's `validate`: `null` if there is none to judge. */
  const readValue = useCallback((): string | null => {
    const from = a.hiddenRef.current?.value ?? "";
    const to = b.hiddenRef.current?.value ?? "";
    if (from === "" && to === "") {
      return a.ownMessage() === "" && b.ownMessage() === "" ? "" : null;
    }
    return from === "" || to === "" || compareDates(from, to) > 0 ? null : `${from}/${to}`;
  }, [a, b]);

  // --- The draft --------------------------------------------------------------------------------

  /**
   * An error of the pair may show: a commit left the Root with one, or a submission was refused. Until then the
   * user is on the way from one input to the other, and `:user-invalid` comes too early.
   */
  const mayShow = useRef(false);
  const refusalRef = useRef<string | undefined>(undefined);
  const showRefusal = useCallback(
    (message: string | undefined) => {
      if (refusalRef.current === message) return;
      refusalRef.current = message;
      reportRefusal?.(message);
    },
    [reportRefusal],
  );
  const clearPair = useCallback(() => {
    mayShow.current = false;
    showRefusal(undefined);
    a.clearDraft();
    b.clearDraft();
  }, [a, b, showRefusal]);
  const revertPair = useCallback(() => {
    const { optimistic: shown } = latest.current;
    mayShow.current = false;
    showRefusal(undefined);
    a.revertDraft(startOf(shown));
    b.revertDraft(endOf(shown));
    syncPair();
  }, [a, b, latest, showRefusal, syncPair]);
  const rootRef = useRef<HTMLElement | null>(null);
  const { keptNow, leaveField } = useLeftDraft({
    value: controlled,
    pending,
    isHeld: () => [a.now(), b.now()].some(({ kept, isUnsaved }) => kept !== null || isUnsaved),
    isInside: () => isPopupOpen?.() === true || hasFocusIn(rootRef.current),
    end: revertPair,
  });
  /** Both texts stay as they are, and nothing is requested. */
  const keepPair = useCallback(
    (from: Day, to: Day, reason: ChangeReason) => {
      const { textOf: toText } = latest.current;
      showRefusal(undefined);
      // One date alone shows as a saved one does, so that its year is clear. Not under the caret.
      const isHalf = from !== undefined && to !== undefined && (from === null) !== (to === null);
      const keep = (draft: DateDraftApi, day: Day): void => {
        const { text, kept } = draft.now();
        const isWritten = isHalf && hasLeft(draft.visibleRef.current);
        draft.keep(text === null || isWritten ? toText(day ?? null) : text, {
          kind: day === undefined ? "unread" : "invalid",
          value: day ?? null,
          reason,
          isLost: kept?.kind === "unread" && kept.isLost === true,
        });
      };
      keep(a, from);
      keep(b, to);
      syncPair();
    },
    [a, b, latest, showRefusal, syncPair],
  );

  const typedInto = useCallback(
    (draft: DateDraftApi, text: string) => {
      const before = draft.now().text;
      const isNew = a.now().text === null && b.now().text === null;
      draft.typed(text);
      if (draft.now().text === before) return;
      // A new draft, and no error shows: the user is on the way again.
      if (isNew && !latest.current.state.invalid) mayShow.current = false;
      showRefusal(undefined);
      syncPair();
    },
    [a, b, latest, showRefusal, syncPair],
  );

  // --- The commit -------------------------------------------------------------------------------

  const nextValidity = useNextValidity();
  const adviseRefusal = useRefusalAdvice(part);
  const rendersState = typeof children === "function" || typeof render === "function";
  const isPairValid = useCallback((): boolean => {
    const inputs = [a.hiddenRef.current, b.hiddenRef.current];
    return nextValidity(
      inputs.every((input) => input === null || nativeValid(input)),
      null,
    );
  }, [a, b, nextValidity]);

  /** The one way to the action, as in a single day's Root. */
  const save = useCallback(
    (
      next: string | null,
      event: Event | undefined,
      reason: ChangeReason,
      { picked = false, valid = true }: SaveOptions = {},
    ) => {
      const previous = latest.current.committed;
      const details = createActionDetails(event, {
        reason,
        previous: previous === null ? null : objects.range(previous),
        valid,
      }) as DateFieldRangeValueChangeDetails & DraftKeepable;
      dispatch(next, details, {
        keepDraft: picked ? "when-asked" : true,
        onReject: ({ keptDraft, latest: isLatest, mounted, message }: Refusal) => {
          if (!isLatest || !mounted) return;
          const { textOf: toText, committed: saved } = latest.current;
          const halves = (
            [
              [a, startOf(next), startOf(saved)],
              [b, endOf(next), endOf(saved)],
            ] as const
          ).map(([draft, value, before]) => {
            const { text, typing } = draft.now();
            // A submission's own text, not edited since (see `Typing.isCommitted`).
            const left = typing?.isCommitted === true ? text : null;
            return { draft, value, before, left, isOpen: text !== null && left === null };
          });
          const isEdited = halves.some(({ isOpen }) => isOpen);
          if (!keptDraft && !isEdited) {
            if (halves.some(({ left }) => left !== null)) commitWithAction(clearPair);
            return;
          }
          // While one input is edited, the other one keeps the date that was requested: the next commit takes
          // what both show (design/components/date-picker.md 5). The edited text is the user's (2.4.2 item 5).
          const writes = halves
            .filter(({ isOpen, value, before }) => !isOpen && !(isEdited && value === before))
            .map(({ draft, left, value }) =>
              draft.takeBack(left ?? toText(value), { kind: "refused", value, reason }, undefined),
            );
          if (writes.length === 0) return;
          refusalRef.current = message;
          keptNow(true);
          commitWithAction(() => {
            for (const write of writes) write();
            reportRefusal?.(message);
          });
        },
      });
    },
    [a, b, clearPair, dispatch, keptNow, latest, objects, reportRefusal],
  );

  const say = useCallback(
    (next: string) => {
      const visible = a.visibleRef.current;
      if (visible === null) return;
      const { announce: compose, locale: l, state: current } = latest.current;
      const range = objects.range(next);
      const message =
        compose === undefined
          ? formatDateRange(...endsOf(next), l, { dateStyle: "full" })
          : compose(range, { ...current, value: range, unsaved: false });
      if (message !== null) speak(visible, message);
    },
    [a, latest, objects],
  );

  /** `shows`: an error of the pair may show; not while the user is still in it. */
  const commit = useCallback(
    (event: Event, byKey: boolean, shows: boolean) => {
      const { optimistic: shown, disabled: off, readOnly: ro, textOf: toText } = latest.current;
      const drafts = [a, b].map((draft) => draft.now());
      if (drafts.every(({ text }) => text === null)) return;
      if (off || ro) {
        revertPair();
        return;
      }
      const hasRefused = drafts.some(({ kept }) => kept?.kind === "refused");
      const isEdited = drafts.some(({ text, kept }) => text !== null && kept === null);
      // Refused by the action and unchanged since: a blur leaves it, Enter tries again.
      if (hasRefused && !isEdited && !byKey) return;
      const staysIn = (draft: DateDraftApi) =>
        event.type === "submit" && !hasLeft(draft.visibleRef.current);
      const dayOf = (draft: DateDraftApi, saved: string | null): Day => {
        const { text, kept, typing, isForeign } = draft.now();
        if (text === null) return saved;
        if (kept?.kind === "refused") return kept.value;
        if (kept?.kind === "unread" && kept.isLost === true) return undefined;
        if (typing?.isCommitted === true && !byKey) return typing.value;
        return !isForeign && text === toText(saved) ? saved : draft.read(text);
      };
      const from = dayOf(a, startOf(shown));
      const to = dayOf(b, endOf(shown));
      const isRead = from !== undefined && to !== undefined;
      const isHalf = isRead && (from === null) !== (to === null);
      const next = !isRead || from === null || to === null ? null : `${from}/${to}`;
      const finish = (): void => {
        mayShow.current = false;
        showRefusal(undefined);
        for (const [draft, day] of [
          [a, startOf(next)],
          [b, endOf(next)],
        ] as const) {
          // An autosave or Ctrl+S does not touch the text under the caret.
          if (draft.now().text !== null && staysIn(draft)) draft.leave(day);
          else draft.clearDraft();
        }
      };
      if (isRead && !isHalf) {
        if (next === shown) {
          if (staysIn(a) || staysIn(b)) {
            finish();
            syncPair();
          } else revertPair();
          return;
        }
        // The hidden inputs are written first: their validity is the field's (field-form.md 7.5).
        tryPair(from, to);
        if (isPairValid()) {
          finish();
          save(next, event, "activate");
          // Autofill and scripts fill a field that the user is not in.
          if (next !== null && event.type !== "input") say(next);
          return;
        }
      }
      if (isEdited) keptNow();
      keepPair(from, to, "activate");
      if (!shows) return;
      mayShow.current = true;
      showCommitError?.(byKey && (event as KeyboardEvent));
      adviseRefusal(atFault().visibleRef.current, rendersState);
    },
    [
      tryPair,
      a,
      adviseRefusal,
      atFault,
      b,
      isPairValid,
      keepPair,
      keptNow,
      latest,
      rendersState,
      revertPair,
      save,
      say,
      showCommitError,
      showRefusal,
      syncPair,
    ],
  );

  // --- The calendar's two picks -------------------------------------------------------------------

  /** The next change is a pick, of which the Field hears no `input` event. */
  const isPicked = useRef(false);
  const begin = useCallback(
    (date: string) => {
      const { textOf: toText } = latest.current;
      isPicked.current = true;
      showRefusal(undefined);
      keptNow();
      const keep = (draft: DateDraftApi, value: string | null) =>
        draft.keep(toText(value), { kind: "invalid", value, reason: "activate" });
      keep(a, date);
      keep(b, null);
      syncPair();
    },
    [a, b, keptNow, latest, showRefusal, syncPair],
  );
  const pick = useCallback(
    (range: string, event: Event, close: () => void) => {
      if (range === latest.current.optimistic) {
        revertPair();
        close();
        return;
      }
      const [from, to] = endsOf(range);
      isPicked.current = true;
      clearPair();
      tryPair(from, to);
      if (!isPairValid()) {
        const { textOf: toText } = latest.current;
        keptNow();
        a.keep(toText(from), { kind: "invalid", value: from, reason: "activate" });
        b.keep(toText(to), { kind: "invalid", value: to, reason: "activate" });
        close();
        mayShow.current = true;
        showCommitError?.(true);
        adviseRefusal(atFault().visibleRef.current, rendersState);
        return;
      }
      save(range, event, "activate", { picked: true });
      close();
      say(range);
    },
    [
      tryPair,
      a,
      adviseRefusal,
      atFault,
      b,
      clearPair,
      isPairValid,
      keptNow,
      latest,
      rendersState,
      revertPair,
      save,
      say,
      showCommitError,
    ],
  );

  // --- What the browser and the page do -----------------------------------------------------------

  // A submission is a commit. Only of a draft that no commit has seen: a kept one is as it was.
  useFormOwnerEvent(a.hiddenRef, "submit", (event) => {
    const isOpen = [a, b].some((draft) => {
      const { text, kept } = draft.now();
      return text !== null && kept === null;
    });
    if (isOpen) commit(event, false, true);
  });

  useLateCommit({
    element: a.hiddenRef,
    owns: (node) =>
      [a, b].some((d) => node === d.visibleRef.current || node === d.hiddenRef.current),
    isOpen: () => a.now().text !== null || b.now().text !== null,
    isKept: () => [a, b].every((draft) => draft.now().kept?.kind === "invalid"),
    isValid: () => {
      syncPair();
      return isPairValid();
    },
    commit: () => {
      const from = a.now().kept;
      const to = b.now().kept;
      clearPair();
      if (from === null || to === null) return;
      const next = from.value === null || to.value === null ? null : `${from.value}/${to.value}`;
      if (next !== latest.current.optimistic) save(next, undefined, from.reason);
    },
  });

  const keptKey = (draft: DateDraft): string =>
    draft.kept === null ? "" : `${draft.kept.kind} ${draft.kept.value}`;
  useFieldValueChange(
    `${optimistic} ${keptKey(start)} ${keptKey(end)} ${formatPattern(locale, format)}`,
    () => {
      const wasPicked = isPicked.current;
      isPicked.current = false;
      return wasPicked;
    },
    { name: startName ?? endName },
  );
  useFieldValueChange(start.reverts);

  // The refusal message lives only while the control is unsaved (conventions 2.4.2, "The message").
  useLayoutEffect(() => {
    if (!unsaved) showRefusal(undefined);
  }, [unsaved, showRefusal]);

  // A controlled parent adopted the kept range.
  const keptRange =
    start.kept === null ||
    end.kept === null ||
    start.kept.kind === "unread" ||
    end.kept.kind === "unread"
      ? undefined
      : start.kept.value === null && end.kept.value === null
        ? null
        : `${start.kept.value}/${end.kept.value}`;
  const adopted = keptRange === optimistic && !pending;
  useLayoutEffect(() => {
    if (adopted) clearPair();
  }, [adopted, clearPair]);
  // Or the half that a failed save left beside an edit.
  const isSaved = (kept: KeptDraft | null, other: KeptDraft | null, day: string | null): boolean =>
    kept?.kind === "refused" && other === null && kept.value === day && !pending;
  const startSaved = isSaved(start.kept, end.kept, startOf(optimistic));
  const endSaved = isSaved(end.kept, start.kept, endOf(optimistic));
  useLayoutEffect(() => {
    if (startSaved) a.clearDraft();
    if (endSaved) b.clearDraft();
  }, [a, b, startSaved, endSaved]);

  const keyDown = useCallback(
    (event: KeyboardEvent) => {
      const { disabled: off, readOnly: ro, optimistic: shown, textOf: toText } = latest.current;
      if (off || ro || isComposingKey(event)) return;
      if (event.key === "Enter") {
        // Not prevented: a form's implicit submission follows, with the new range.
        commit(event, true, true);
        return;
      }
      if (!isEscapeRequest(event)) return;
      const isDirty = (draft: DateDraftApi, saved: string | null): boolean => {
        const { text, typing } = draft.now();
        if (text === null || text === toText(saved)) return false;
        return !(typing?.isCommitted === true && typing.value === saved);
      };
      const isStartDirty = isDirty(a, startOf(shown));
      const isEndDirty = isDirty(b, endOf(shown));
      if (!isStartDirty && !isEndDirty) return;
      const isEnd = event.target === b.visibleRef.current;
      const [own, other] = isEnd ? [b, a] : [a, b];
      if (
        (isEnd ? isEndDirty : isStartDirty) &&
        own.now().kept === null &&
        other.now().kept?.kind === "refused"
      ) {
        // The edit beside the half of a failed save goes first, and that half with the next Escape.
        own.revertDraft(isEnd ? endOf(shown) : startOf(shown));
        syncPair();
      } else revertPair();
      consumeEscape(event);
    },
    [a, b, commit, latest, revertPair, syncPair],
  );

  const resetTarget = useResetTarget(controlled, defaultValue) ?? null;
  const { onItemMounted } = useNativeGroupReconciliation<string | null>({
    element: a.hiddenRef as RefObject<FormAssociatedElement | null>,
    readCurrent: () => {
      const shown = latest.current.optimistic;
      const from = a.readMounted();
      const to = b.readMounted();
      syncPair();
      if (from === startOf(shown) && to === endOf(shown)) return shown;
      if (from !== null && to !== null) return `${from}/${to}`;
      if (from === null && to === null) return null;
      // One date alone is a draft, also when it was typed before hydration.
      keepPair(from, to, "platform");
      return shown;
    },
    readDefault: () => {
      a.resetText();
      b.resetText();
      mayShow.current = false;
      showRefusal(undefined);
      return resetTarget;
    },
    base: () => intendedValue(latestInFlight, latest.current.optimistic),
    onPlatformChange: (next, event) => {
      const from = startOf(next);
      const to = endOf(next);
      tryPair(from, to);
      const valid = isPairValid();
      // A reset is not the user's entry: no draft, valid or not (conventions 3.3.1 rule 10).
      if (valid || event !== undefined) {
        save(next, event, "platform", { valid });
        return;
      }
      a.keep(textOf(from), { kind: "invalid", value: from, reason: "platform" });
      b.keep(textOf(to), { kind: "invalid", value: to, reason: "platform" });
    },
    readOnly,
    restore: () => {
      a.restoreText();
      b.restoreText();
    },
    onResetEvent: () => {
      a.writeResetTarget(startOf(resetTarget));
      b.writeResetTarget(endOf(resetTarget));
    },
  });

  // --- The Field: the group is its control, and the input at fault has the validity -----------------

  const names = useMemo(
    () => [startName, endName].filter((name) => name !== undefined),
    [startName, endName],
  );
  const fieldControl = useFieldControl({
    names,
    readValue,
    labelable: false,
    disabled,
    required,
    readOnly,
    component: part,
    validityElement: useCallback(() => atFault().hiddenRef.current, [atFault]),
    surface: useCallback(() => atFault().visibleRef.current, [atFault]),
    ownMessage: useCallback(() => atFault().ownMessage(), [atFault]),
    isUnfinished: useCallback(() => !mayShow.current || atFault().isUnfinished(), [atFault]),
  });
  /** Which inputs the shown error is about. */
  const [faults, setFaults] = useState<"" | "start" | "end" | "both">("");
  useLayoutEffect(() => {
    const isBad = (draft: DateDraftApi, name: string | undefined) =>
      draft.hiddenRef.current?.validity.valid === false ||
      (name !== undefined && errorNames.includes(name));
    const [first, last] = [invalid && isBad(a, startName), invalid && isBad(b, endName)];
    const found = first && last ? "both" : first ? "start" : last ? "end" : "";
    // A refusal is about the pair: no input is at fault. An error that a press holds keeps its input.
    // oxlint-disable-next-line react/set-state-in-effect -- read from the DOM's validity
    setFaults((previous) => (found !== "" || !invalid ? found : previous || "end"));
  }, [
    a,
    b,
    invalid,
    fieldState,
    errorNames,
    startName,
    endName,
    start.kept,
    end.kept,
    start.textValue,
    end.textValue,
    min,
    max,
    required,
  ]);

  // --- Render -------------------------------------------------------------------------------------

  /** In a listener of the Root, React's: a blur of an input commits, and one that leaves the Root shows. */
  const blur = useCallback(
    (event: globalThis.FocusEvent) => {
      const isInside = focusStaysIn(rootRef.current, event);
      commit(event, false, !isInside);
      if (!isInside && isPopupOpen?.() !== true) leaveField();
      // Without a draft, what is there can be an error too: a `required` range, typed into and cleared again.
      if (isInside || a.now().text !== null || b.now().text !== null || isPairValid()) return;
      mayShow.current = true;
      refreshField?.();
    },
    [a, b, commit, isPairValid, isPopupOpen, leaveField, refreshField],
  );
  const shared = {
    state,
    objects,
    max,
    inField,
    typedInto,
    commit,
    blur,
    keyDown,
    syncPair,
  };
  const startBinding = useBinding(start, shared, {
    shown: startOf(optimistic),
    resetTarget: startOf(resetTarget),
    inputId: `${id}-start`,
    name: startName,
    min,
    required: required || end.textValue !== null,
    isAtFault: faults === "start" || faults === "both",
  });
  const endBinding = useBinding(end, shared, {
    shown: endOf(optimistic),
    resetTarget: endOf(resetTarget),
    inputId: `${id}-end`,
    name: endName,
    min: laterOf(min, start.textValue),
    required: required || start.textValue !== null,
    isAtFault: faults === "end" || faults === "both",
  });
  const { present: hasLabel, register: registerLabel } = usePartPresence();
  const partState = useMemo<DateFieldState>(
    () => ({ ...startBinding.state, invalid }),
    [startBinding.state, invalid],
  );
  const context = useDateFieldContextValue({
    state: partState,
    start: startBinding,
    end: endBinding,
    objects,
    form,
    settings,
    id,
    registerLabel,
    onItemMounted,
  });

  const checkName = useNameWarning(
    isDev &&
      `${part}: the group of the two inputs has no accessible name. Render a ${component}.Label or a ` +
        "Field.Label, or give the Root aria-label / aria-labelledby.",
    GROUP_NAME,
  );
  const attach = useCallback((element: HTMLElement) => {
    rootRef.current = element;
    // Before the Field's own listener, which reads the error.
    const onInvalid = (event: Event) => {
      if (isAttempt(event.target as ValidatableElement)) mayShow.current = true;
    };
    element.addEventListener("invalid", onInvalid, true);
    return () => {
      element.removeEventListener("invalid", onInvalid, true);
      if (rootRef.current === element) rootRef.current = null;
    };
  }, []);
  const ref = useMergedRefs<HTMLElement>(attach, fieldControl.ref, checkName);
  const describedBy = field?.referencedIds.description;
  const labelledBy = mergeTokenLists(
    hasLabel ? context.labelId : undefined,
    fieldControl.attributes["aria-labelledby"],
  );
  const libraryProps: Partial<ComponentPropsWithRef<"div">> & DataAttributes = {
    role: "group",
    ...(labelledBy !== "" && { "aria-labelledby": labelledBy }),
    ...(describedBy !== undefined && { "aria-describedby": describedBy }),
    onBlur: (event: FocusEvent<HTMLDivElement>) => {
      // An input's own blur has committed already.
      if (event.target === startVisible.current || event.target === endVisible.current) return;
      blur(event.nativeEvent);
    },
    ...(inField && { "data-invalid": dataAttr(invalid) }),
    "data-pending": dataAttr(pending),
    "data-unsaved": dataAttr(unsaved),
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
  };
  const element = useRender<ComponentPropsWithRef<"div">, DateFieldRootRangeState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
  });
  const anchor = end.textValue === null ? start.textValue : null;
  return {
    context,
    element,
    optimistic,
    committed,
    pending,
    min,
    max,
    today,
    anchor,
    begin,
    pick,
    cancel: revertPair,
  };
}

/** The later of a limit and a day. */
function laterOf(limit: string | null, date: string | null): string | null {
  if (limit === null || date === null) return limit ?? date;
  return compareDates(limit, date) < 0 ? date : limit;
}

interface SharedBinding {
  readonly state: DateFieldRootRangeState;
  readonly objects: DateObjects;
  readonly max: string | null;
  readonly inField: boolean;
  readonly typedInto: (draft: DateDraftApi, text: string) => void;
  readonly commit: (event: Event, byKey: boolean, shows: boolean) => void;
  readonly blur: (event: globalThis.FocusEvent) => void;
  readonly keyDown: (event: KeyboardEvent) => void;
  readonly syncPair: () => void;
}

interface OwnBinding {
  readonly shown: string | null;
  readonly resetTarget: string | null;
  readonly inputId: string;
  readonly name: string | undefined;
  readonly min: string | null;
  readonly required: boolean;
  /** The shown error is about this input. */
  readonly isAtFault: boolean;
}

/** One input of the pair, as `DateField.Input` takes it. */
function useBinding(draft: DateDraft, shared: SharedBinding, own: OwnBinding): DateInputBinding {
  const { api, text, textValue } = draft;
  const { state, objects, max, inField, typedInto, commit, blur, keyDown, syncPair } = shared;
  const { shown, resetTarget, inputId, name, min, required, isAtFault } = own;
  const events = useMemo(
    () => ({
      visibleRef: api.visibleRef,
      hiddenRef: api.hiddenRef,
      typed: (next: string) => typedInto(api, next),
      commitUnfocused: (event: Event) => {
        if (hasLeft(api.visibleRef.current)) commit(event, false, false);
      },
      commitDraft: (event: Event, byKey: boolean) => {
        if (byKey) commit(event, true, true);
        else if (event.type === "focusout" || event.type === "blur")
          blur(event as globalThis.FocusEvent);
        // The calendar opens: the user goes on with the pair in it.
        else commit(event, false, false);
      },
      keyDown,
      syncHidden: syncPair,
      ownMessage: api.ownMessage,
      isUnfinished: api.isUnfinished,
      refuse: api.refuse,
    }),
    [api, blur, commit, keyDown, syncPair, typedInto],
  );
  return useMemo(
    () => ({
      ...events,
      state: {
        ...state,
        value: shown === null ? null : objects.date(shown),
        text,
        invalid: isAtFault,
      },
      textValue,
      inputId,
      name,
      min: limitValue(min),
      max: limitValue(max),
      required,
      resetTargetValue: dateInputValue(resetTarget),
      invalid: inField ? isAtFault : undefined,
    }),
    [
      events,
      state,
      objects,
      shown,
      text,
      textValue,
      inputId,
      name,
      min,
      max,
      required,
      resetTarget,
      inField,
      isAtFault,
    ],
  );
}
