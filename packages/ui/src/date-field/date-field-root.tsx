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
import { createDateObjects, parseDate, requireTemporal } from "../internal/date/calendar-date.js";
import { dateInputValue } from "../internal/date/date-input-value.js";
import type { DateLike } from "../internal/date/date-like.js";
import { formatDate, formatPattern } from "../internal/date/format-date.js";
import { consumeEscape, isComposingKey, isEscapeRequest } from "../internal/escape-key.js";
import { hasLeft } from "../internal/form/draft-input.js";
import { FieldContext } from "../internal/form/field-context.js";
import { resolveFieldDefaults, useFieldValueChange } from "../internal/form/use-field-control.js";
import { useResetTarget } from "../internal/form/use-form-reset.js";
import { useFormOwnerEvent } from "../internal/form/use-form-owner-event.js";
import type { FormAssociatedElement } from "../internal/form/use-form-owner-event.js";
import { focusStaysIn, hasFocusIn, useLeftDraft } from "../internal/form/use-left-draft.js";
import { useLateCommit, useRefusalAdvice } from "../internal/form/use-late-commit.js";
import { useNativeGroupReconciliation } from "../internal/form/use-native-group-reconciliation.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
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
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { DateFieldContext } from "./date-field-context.js";
import type { DateFieldContextValue, DateInputBinding } from "./date-field-context.js";
import { limitValue, useDateFieldContextValue } from "./use-date-field-context-value.js";
import { useDateRangeRoot } from "./use-date-range-root.js";
import type { DateFieldRootRangeProps } from "./use-date-range-root.js";
import { NAMESPACES, useDateSettings } from "./use-date-settings.js";
import type { DateComponent } from "./use-date-settings.js";
import { useDateDraft } from "./use-date-draft.js";

/** Details passed as the second argument of `DateField.Root`'s `valueChangeAction`. */
export interface DateFieldValueChangeDetails extends ActionDetails {
  /**
   * `"activate"`: the user committed a typed text (`details.event` is the `focusout` or the Enter
   * `keydown`). `"platform"`: a form reset (the `reset` event), or a text typed before hydration
   * (`undefined`).
   */
  readonly reason: ChangeReason;
  /** The saved day before this change. */
  readonly previous: Temporal.PlainDate | null;
  /**
   * The field is valid with this day: `min`, `max`, `required` and, inside a Field, `validate`. `false`
   * only for a form reset to an invalid day (an empty `required` field).
   */
  readonly valid: boolean;
}

/** The state every DateField part's function props receive. */
export interface DateFieldState {
  /** The shown day, optimistic; not the draft's. Content rendered from it must not suspend. */
  readonly value: Temporal.PlainDate | null;
  /** The shown text: the draft while the user is editing, else `value` formatted. */
  readonly text: string;
  /**
   * `text` is a draft that a commit left unsaved (`data-unsaved` on the Root and the Input): it is
   * not a date, the date was invalid, or `valueChangeAction` failed or called
   * `details.keepDraft()`. Stays while the user types on; `false` once the draft is cleared, while a
   * new commit is pending, and whenever the text is the shown day's.
   */
  readonly unsaved: boolean;
  /** A `valueChangeAction` is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or the enclosing Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop, or the enclosing Field's. */
  readonly readOnly: boolean;
  /** The `required` prop, or the enclosing Field's. */
  readonly required: boolean;
  /** Inside a `Field.Root`: an error is shown for the field (`data-invalid`). `false` outside. */
  readonly invalid: boolean;
}

/** State of `DateField.Root` (conventions 9.4). */
export type DateFieldRootState = DateFieldState;
/** State of `DateField.Label`. */
export type DateFieldLabelState = DateFieldState;
/** State of `DateField.Input`. */
export type DateFieldInputState = DateFieldState;
/** State of `DateField.Format`. */
export type DateFieldFormatState = DateFieldState;
/** State of `DateField.Value`. */
export type DateFieldValueState = DateFieldState;

/** What both modes of `DateField.Root` have. */
export interface DateFieldRootCommonProps extends Omit<
  ComponentPropsWithRef<"div">,
  "defaultValue" | "className" | "style" | "children"
> {
  /**
   * The first valid day (native `min` on the hidden input). The user can type a year before 1000 only
   * when this is in such a year.
   */
  min?: DateLike;
  /** The last valid day (native `max` on the hidden input). */
  max?: DateLike;
  /**
   * Today. Only decides which century a two-digit year is in.
   *
   * @defaultValue the browser's
   */
  today?: DateLike;
  /**
   * The locale of every text, and of the order of day and month that is read. Pass it in a
   * server-rendered page.
   *
   * @defaultValue the runtime's locale
   */
  locale?: string | readonly string[];
  /**
   * `Intl.DateTimeFormat` options of the text in the input. Must show the whole year: the field
   * reads its own text.
   *
   * @defaultValue `{ year: "numeric", month: "2-digit", day: "2-digit" }`
   */
  format?: Intl.DateTimeFormatOptions;
  /** The `form` attribute of the hidden input. */
  form?: string;
  /**
   * Native `required` on the hidden input; also `true` when the enclosing Field is required.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /**
   * Native `disabled` on both inputs; also `true` when the enclosing Field is disabled.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * The day is focusable and submitted, and cannot be edited; also `true` when the enclosing Field
   * is read-only.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
}

/**
 * Props of `DateField.Root` for one day (the default).
 *
 * @see https://ui.funstack.work/components/date-field
 */
export interface DateFieldRootSingleProps extends DateFieldRootCommonProps {
  /**
   * One day (the default). `"range"`: two inputs, for the first and the last day of a range (see
   * `DateFieldRootRangeProps`). Fixed at mount.
   *
   * @defaultValue `"single"`
   */
  selectionMode?: "single";
  /** Controlled day: a `Temporal.PlainDate` or its ISO string. `null`: none. */
  value?: DateLike | null;
  /**
   * Initial day in uncontrolled mode; also the form-reset target (the latest value).
   *
   * @defaultValue `null`
   */
  defaultValue?: DateLike | null;
  /**
   * Runs inside the Root's transition when the user has typed another day and leaves the input or
   * presses Enter, and for a form reset. `next` is `null` for an emptied input. Never called for a
   * text that is not a date, nor for an invalid day of the user's (`min`, `max`, `required`, a Field's
   * `validate`): both stay in the field, unsaved. A form reset is the one call with `details.valid`
   * `false`, when its target is invalid. A rejection keeps the text as an unsaved draft
   * (Enter tries again) and is reported to the nearest `ActionErrorProvider`.
   * `details.keepDraft(message?)` keeps it the same way and reports nothing; inside a Field the
   * message is its error. `details.reject()` shows the saved day again. A Server Function receives a
   * string: wrap it, `(date) => save(date?.toString() ?? null)`.
   */
  valueChangeAction?: ChangeAction<
    Temporal.PlainDate | null,
    DateFieldValueChangeDetails & DraftKeepable
  >;
  /**
   * What is announced (`ariaNotify()`) after a typed day (in a DatePicker also a picked one) was requested. Return `null` to announce
   * nothing.
   *
   * @defaultValue the day in words (`{ dateStyle: "full" }`)
   */
  announce?: (date: Temporal.PlainDate, state: DateFieldState) => string | null;
  /**
   * Form participation: the day's ISO string is posted under it, `""` without a day.
   *
   * @defaultValue the Field's `name` inside a `Field.Root`
   */
  name?: string;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DateFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DateFieldState>;
  /** The parts, or a function of the state. */
  children?: StateValue<ReactNode, DateFieldState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, DateFieldState>;
}

/**
 * Props of `DateField.Root`, discriminated on `selectionMode`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export type DateFieldRootProps = DateFieldRootSingleProps | DateFieldRootRangeProps;

/** A single day's Label names its input with `for`. */
const noLabel = () => () => {};

const IN_WORDS: Intl.DateTimeFormatOptions = { dateStyle: "full" };

/** `undefined` (the prop is not given) stays itself: it decides controlled or not. */
function parseValue(value: DateLike | null | undefined, name: string): string | null | undefined {
  return value === undefined || value === null ? value : parseDate(value, name);
}

/**
 * A text field for a date (design/components/date-field.md). The typed text is an urgent internal
 * draft; a blur or Enter reads it (`internal/date/read-date.ts`) and requests the day through
 * `valueChangeAction`. A text that is not a date, or an invalid day, stays as an unsaved draft.
 *
 * Owned keys (conventions 1.2): `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`,
 * `data-invalid` (inside a Field).
 *
 * @see https://ui.funstack.work/components/date-field
 */
export function DateFieldRoot(props: DateFieldRootRangeProps): ReactNode;
export function DateFieldRoot(props: DateFieldRootSingleProps): ReactNode;
export function DateFieldRoot(props: DateFieldRootProps): ReactNode;
export function DateFieldRoot(props: DateFieldRootProps): ReactNode {
  return props.selectionMode === "range" ? <RangeRoot {...props} /> : <SingleRoot {...props} />;
}

function SingleRoot(props: DateFieldRootSingleProps) {
  const { context, element } = useDateFieldRoot(props, "DateField");
  return <DateFieldContext value={context}>{element}</DateFieldContext>;
}

function RangeRoot(props: DateFieldRootRangeProps) {
  const { context, element } = useDateRangeRoot(props, "DateField");
  return <DateFieldContext value={context}>{element}</DateFieldContext>;
}

DateFieldRoot.displayName = "DateFieldRoot";

/** How a day or a range is requested. */
export interface SaveOptions {
  /** From a calendar. */
  readonly picked?: boolean;
  readonly valid?: boolean;
}

export interface DateFieldRootHook {
  /** For a `DateFieldContext` around `element`. */
  readonly context: DateFieldContextValue;
  readonly element: ReactNode;
  /** The day as its ISO string. */
  readonly optimistic: string | null;
  readonly committed: string | null;
  readonly pending: boolean;
  readonly min: string | null;
  readonly max: string | null;
  readonly today: string | null;
  /** A day that the user chose outside the input. Ends a draft; requests the day if it is another one. `close` runs
   * after the action was called, and before anything is announced: a move of focus would cut it off.
   */
  readonly pick: (date: string, event: Event, close: () => void) => void;
}

/** `DateField.Root` and `DatePicker.Root` for one day. `component` is the name in messages and in the event log. */
export function useDateFieldRoot(
  props: DateFieldRootSingleProps,
  component: DateComponent,
  isPopupOpen?: () => boolean,
): DateFieldRootHook {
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
    name: nameProp,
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
  const controlled = parseValue(valueProp, `${part} value`);
  const defaultValue = parseValue(defaultValueProp, `${part} defaultValue`);
  const settings = useDateSettings(props, component);
  const { min, max, today, locale, format, textOf } = settings;

  const field = use(FieldContext);
  const { disabled, required, readOnly, name } = resolveFieldDefaults(field, {
    name: nameProp,
    disabled: disabledProp,
    required: requiredProp,
    readOnly: readOnlyProp,
  });
  const fieldInvalid = field === null ? undefined : field.state.invalid;
  const showCommitError = field?.showCommitError;
  const reportRefusal = field?.reportRefusal;
  const id = useId();
  const inputId = field?.ids.control ?? `${id}-input`;

  // --- State (design 2) -----------------------------------------------------------------------

  const visibleRef = useRef<HTMLInputElement | null>(null);
  const [objects] = useState(createDateObjects);
  const { optimistic, committed, pending, dispatch, latestInFlight } = useControllableAction<
    string | null,
    DateFieldValueChangeDetails & DraftKeepable
  >({
    controlled,
    defaultValue,
    initialValue: null,
    action:
      valueChangeAction &&
      (((next, details) =>
        valueChangeAction(next === null ? null : objects.date(next), details)) as ChangeAction<
        string | null,
        DateFieldValueChangeDetails & DraftKeepable
      >),
    consumer: { prop: "valueChangeAction", action: valueChangeAction },
    transitionTypes: () => transitionTypes(NAMESPACES[component]),
    warn: { component: part, prop: "value" },
    // Typed: a date of birth (conventions 16.7).
    log: { component, state: "value", typed: () => visibleRef.current },
  });

  const draft = useDateDraft({
    visibleRef,
    shown: optimistic,
    textOf,
    locale,
    format,
    today,
    min,
    max,
    disabled,
    readOnly,
    formatText: settings.formatText,
    reportRefusal,
    inField: field !== null,
  });
  const { text, textValue, unsaved, kept, reverts } = draft;
  const {
    hiddenRef,
    now,
    ownMessage,
    isUnfinished,
    refuse,
    syncHidden,
    clearDraft,
    revertDraft,
    leave,
    keep,
    read,
    typed,
    takeBack,
    tryDay,
    readMounted,
    resetText,
    restoreText,
    writeResetTarget,
  } = draft.api;
  const rootRef = useRef<HTMLElement | null>(null);
  const { keptNow, leaveField } = useLeftDraft({
    value: controlled,
    pending,
    isHeld: () => now().kept !== null || now().isUnsaved,
    isInside: () => isPopupOpen?.() === true || hasFocusIn(rootRef.current ?? visibleRef.current),
    end: () => revertDraft(optimistic),
  });
  const invalid = fieldInvalid === true;
  const state = useMemo<DateFieldState>(
    () => ({
      value: optimistic === null ? null : objects.date(optimistic),
      text,
      unsaved,
      pending,
      disabled,
      readOnly,
      required,
      invalid,
    }),
    [objects, optimistic, text, unsaved, pending, disabled, readOnly, required, invalid],
  );
  const latest = useLatest({
    optimistic,
    committed,
    disabled,
    readOnly,
    locale,
    textOf,
    announce,
    state,
  });

  const nextValidity = useNextValidity();
  const adviseRefusal = useRefusalAdvice(part);
  const rendersState = typeof children === "function" || typeof render === "function";

  /**
   * The one way to the action. `next` is valid, unless a form reset brings it (conventions 3.3.1).
   * `picked`: there is no text of the user's to keep, so a failure shows the saved day.
   */
  const save = useCallback(
    (
      next: string | null,
      event: Event | undefined,
      reason: ChangeReason,
      { picked = false, valid = true }: SaveOptions = {},
    ) => {
      const previous = latest.current.committed;
      // `keepDraft` is virtual: `callAction` attaches it for the action (conventions 2.4.2).
      const details = createActionDetails(event, {
        reason,
        previous: previous === null ? null : objects.date(previous),
        valid,
      }) as DateFieldValueChangeDetails & DraftKeepable;
      dispatch(next, details, {
        keepDraft: picked ? "when-asked" : true,
        onReject: ({ keptDraft, latest: isLatest, mounted, message }: Refusal) => {
          // A submission's own text, not edited since (see `isCommitted`).
          const { text: open, typing } = now();
          const left = typing?.isCommitted === true ? open : null;
          // Not when the user has opened a draft meanwhile (conventions 2.4.2 item 5).
          if (!isLatest || !mounted || (open !== null && left === null)) return;
          if (!keptDraft) {
            if (left !== null) commitWithAction(clearDraft);
            return;
          }
          // The text that the commit showed while it was pending: nothing on screen changes.
          const shown = left ?? latest.current.textOf(next);
          keptNow(true);
          commitWithAction(takeBack(shown, { kind: "refused", value: next, reason }, message));
        },
      });
    },
    [clearDraft, dispatch, keptNow, latest, now, objects, takeBack],
  );

  const say = useCallback(
    (next: string) => {
      const visible = visibleRef.current;
      if (visible === null) return;
      const { announce: compose, locale: l, textOf: toText, state: current } = latest.current;
      if (compose === undefined) {
        speak(visible, formatDate(next, l, IN_WORDS));
        return;
      }
      const date = objects.date(next);
      const message = compose(date, {
        ...current,
        value: date,
        text: toText(next),
        unsaved: false,
      });
      if (message !== null) speak(visible, message);
    },
    [latest, objects],
  );

  const commitDraft = useCallback(
    (event: Event, byKey: boolean) => {
      const { text: open, kept: draftKept, typing, isForeign } = now();
      if (open === null) return;
      const { optimistic: shown, disabled: off, readOnly: ro, textOf: toText } = latest.current;
      // While pending, a refused day is still the shown one: the rollback has not committed.
      if (draftKept?.kind === "refused" && !byKey && latest.current.state.pending) return;
      // An autosave or Ctrl+S does not touch the text under the caret.
      const stays = event.type === "submit" && !hasLeft(visibleRef.current);
      const isCommitted = typing?.isCommitted === true;
      if (isCommitted && stays) return;
      if (off || ro || (isCommitted && !byKey) || (!isForeign && open === toText(shown))) {
        revertDraft(shown);
        return;
      }
      const finish = (day: string | null) => {
        if (stays) leave(day);
        else clearDraft();
      };
      // Refused by the action and unchanged since: a blur leaves it, Enter tries again with the same
      // day (conventions 2.4.2 item 7).
      const refused = draftKept?.kind === "refused" ? draftKept : null;
      if (refused !== null && !byKey) return;
      const isLost = draftKept?.kind === "unread" && draftKept.isLost === true;
      const next = refused !== null ? refused.value : isLost ? undefined : read(open);
      if (next === shown) {
        if (!stays) {
          revertDraft(shown);
          return;
        }
        leave(shown);
        syncHidden(shown);
        return;
      }
      if (next !== undefined) {
        // The hidden input is written first: its validity is the field's (field-form.md 7.5).
        tryDay(next);
      }
      if (next === undefined || !nextValidity.native(hiddenRef.current)) {
        // Not one that the user did not touch since.
        if (draftKept === null) keptNow();
        keep(open, {
          kind: next === undefined ? "unread" : "invalid",
          value: next ?? null,
          reason: "activate",
          isLost,
        });
        showCommitError?.(byKey && (event as KeyboardEvent));
        adviseRefusal(visibleRef.current, rendersState);
        return;
      }
      finish(next);
      save(next, event, "activate");
      // Autofill and scripts fill a field that the user is not in.
      if (next !== null && event.type !== "input") say(next);
    },
    [
      now,
      hiddenRef,
      tryDay,
      adviseRefusal,
      clearDraft,
      keep,
      keptNow,
      latest,
      leave,
      nextValidity,
      read,
      rendersState,
      revertDraft,
      save,
      say,
      showCommitError,
      syncHidden,
    ],
  );

  /** The next change of the value is a pick, of which the Field hears no `input` event. */
  const isPicked = useRef(false);
  const pick = useCallback(
    (date: string, event: Event, close: () => void) => {
      const { optimistic: shown, textOf: toText } = latest.current;
      if (date === shown) {
        if (now().text !== null) revertDraft(shown);
        close();
        return;
      }
      isPicked.current = true;
      clearDraft();
      syncHidden(date);
      if (!nextValidity.native(hiddenRef.current)) {
        keptNow();
        keep(toText(date), { kind: "invalid", value: date, reason: "activate" });
        close();
        showCommitError?.(true);
        adviseRefusal(visibleRef.current, rendersState);
        return;
      }
      save(date, event, "activate", { picked: true });
      close();
      say(date);
    },
    [
      now,
      hiddenRef,
      adviseRefusal,
      clearDraft,
      keep,
      keptNow,
      latest,
      nextValidity,
      rendersState,
      revertDraft,
      save,
      say,
      showCommitError,
      syncHidden,
    ],
  );

  /** Text that arrives without the focus (autofill, a script): no blur will follow. */
  const commitUnfocused = useCallback(
    (event: Event) => {
      if (hasLeft(visibleRef.current)) commitDraft(event, false);
    },
    [commitDraft],
  );

  // A submission is a commit. Only of a draft that no commit has seen: a kept one is as it was.
  useFormOwnerEvent(hiddenRef, "submit", (event) => {
    if (now().kept === null) commitDraft(event, false);
  });

  // A kept invalid day that became valid with no edit (conventions 3.3.1 rule 6). The day, not the
  // text: a new `locale` would read another one in it.
  useLateCommit({
    element: hiddenRef,
    owns: (node) => node === visibleRef.current || node === hiddenRef.current,
    isOpen: () => now().text !== null,
    isKept: () => now().kept?.kind === "invalid",
    isValid: () => {
      syncHidden(now().kept?.value ?? null);
      return nextValidity.native(hiddenRef.current);
    },
    commit: () => {
      const draftKept = now().kept;
      clearDraft();
      if (draftKept !== null && draftKept.value !== latest.current.optimistic) {
        save(draftKept.value, undefined, draftKept.reason);
      }
    },
  });

  // The Field hears the visible input's own events; not a rollback, a controlled change, a commit
  // (which writes the hidden input by script) or a message in another language.
  useFieldValueChange(
    kept?.kind === "unread" ? `unread ${formatPattern(locale, format)}` : (kept ?? optimistic),
    () => {
      const wasPicked = isPicked.current;
      isPicked.current = false;
      return wasPicked;
    },
    { name },
  );
  useFieldValueChange(reverts);

  // A controlled parent adopted the kept day.
  const adopted = kept !== null && kept.kind !== "unread" && kept.value === optimistic && !pending;
  useLayoutEffect(() => {
    if (adopted) clearDraft();
  }, [adopted, clearDraft]);

  const keyDown = useCallback(
    (event: KeyboardEvent) => {
      const { disabled: off, readOnly: ro, optimistic: shown, textOf: toText } = latest.current;
      if (off || ro || isComposingKey(event)) return;
      if (event.key === "Enter") {
        // Not prevented: a form's implicit submission follows, with the new day.
        commitDraft(event, true);
        return;
      }
      if (!isEscapeRequest(event)) return;
      const { text: open, typing } = now();
      if (open === null || open === toText(shown)) return;
      const { isCommitted = false, value } = typing ?? {};
      if (isCommitted && value === shown) return;
      revertDraft(shown);
      consumeEscape(event);
    },
    [commitDraft, latest, now, revertDraft],
  );
  // --- Text typed before hydration, form reset (design 8) ---------------------------------------

  const resetTarget = useResetTarget(controlled, defaultValue) ?? null;
  const resetTargetValue = dateInputValue(resetTarget);

  const { onItemMounted } = useNativeGroupReconciliation<string | null>({
    element: hiddenRef as RefObject<FormAssociatedElement | null>,
    readCurrent: readMounted,
    readDefault: () => {
      resetText();
      return resetTarget;
    },
    base: () => intendedValue(latestInFlight, latest.current.optimistic),
    onPlatformChange: (next, event) => {
      syncHidden(next);
      const valid = nextValidity.native(hiddenRef.current);
      // A reset is not the user's entry: no draft, valid or not (conventions 3.3.1 rule 10).
      if (valid || event !== undefined) save(next, event, "platform", { valid });
      else keep(textOf(next), { kind: "invalid", value: next, reason: "platform" });
    },
    readOnly,
    restore: restoreText,
    onResetEvent: () => writeResetTarget(resetTarget),
  });

  // --- Render -------------------------------------------------------------------------------------

  const start = useMemo<DateInputBinding>(
    () => ({
      state,
      textValue,
      inputId,
      name,
      min: limitValue(min),
      max: limitValue(max),
      required,
      resetTargetValue,
      invalid: fieldInvalid,
      visibleRef,
      hiddenRef,
      typed,
      commitUnfocused,
      commitDraft,
      keyDown,
      syncHidden,
      ownMessage,
      isUnfinished,
      refuse,
    }),
    [
      hiddenRef,
      state,
      textValue,
      inputId,
      name,
      min,
      max,
      required,
      resetTargetValue,
      fieldInvalid,
      typed,
      commitUnfocused,
      commitDraft,
      keyDown,
      syncHidden,
      ownMessage,
      isUnfinished,
      refuse,
    ],
  );
  const context = useDateFieldContextValue({
    state,
    start,
    end: null,
    objects,
    form,
    settings,
    id,
    registerLabel: noLabel,
    onItemMounted,
  });

  const libraryProps: Partial<ComponentPropsWithRef<"div">> & DataAttributes = {
    onBlur: (event: FocusEvent<HTMLDivElement>) => {
      if (isPopupOpen?.() !== true && !focusStaysIn(event.currentTarget, event.nativeEvent))
        leaveField();
    },
    ...(field !== null ? { "data-invalid": dataAttr(invalid) } : {}),
    "data-pending": dataAttr(pending),
    "data-unsaved": dataAttr(unsaved),
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
  };
  const element = useRender<ComponentPropsWithRef<"div">, DateFieldState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref: rootRef,
  });
  return { context, element, optimistic, committed, pending, min, max, today, pick };
}
