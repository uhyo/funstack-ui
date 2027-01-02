"use client";
import { use, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, RefObject } from "react";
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
  parseDate,
  requireTemporal,
  systemToday,
} from "../internal/date/calendar-date.js";
import { dateInputValue } from "../internal/date/date-input-value.js";
import type { DateLike } from "../internal/date/date-like.js";
import {
  formatDate,
  formatDateInput,
  formatPattern,
  resolvedLocale,
} from "../internal/date/format-date.js";
import { isReadable, NUMERIC_DATE, readDate } from "../internal/date/read-date.js";
import { consumeEscape, isComposingKey, isEscapeRequest } from "../internal/escape-key.js";
import {
  formatMismatchMessage,
  hasLeft,
  isKnownLocale,
  LOCALE_ATTRIBUTE,
  syncValidity,
} from "../internal/form/draft-input.js";
import type { Typing } from "../internal/form/draft-input.js";
import { FieldContext } from "../internal/form/field-context.js";
import { syncValueTracker } from "../internal/form/sync-value-tracker.js";
import { resolveFieldDefaults, useFieldValueChange } from "../internal/form/use-field-control.js";
import { useResetTarget } from "../internal/form/use-form-reset.js";
import { isAttempt } from "../internal/form/submission-attempt.js";
import { useFormOwnerEvent } from "../internal/form/use-form-owner-event.js";
import type { FormAssociatedElement } from "../internal/form/use-form-owner-event.js";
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
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useLatest } from "../internal/use-latest.js";
import { useLocaleWarning } from "../internal/use-locale-warning.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { DateFieldContext } from "./date-field-context.js";
import type { DateFieldContextValue } from "./date-field-context.js";

const isDev = process.env.NODE_ENV !== "production";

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

/**
 * Props of `DateField.Root`.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export interface DateFieldRootProps extends Omit<
  ComponentPropsWithRef<"div">,
  "defaultValue" | "className" | "style" | "children"
> {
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
   * text that is not a date, nor for an invalid day (`min`, `max`, `required`, a Field's
   * `validate`): both stay in the field, unsaved. A rejection keeps the text as an unsaved draft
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
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DateFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DateFieldState>;
  /** The parts, or a function of the state. */
  children?: StateValue<ReactNode, DateFieldState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, DateFieldState>;
}

const IN_WORDS: Intl.DateTimeFormatOptions = { dateStyle: "full" };

/**
 * A draft that a commit left in the field (conventions 3.3.1, 2.4.2). `"unread"`: not a date.
 * `"invalid"`: a day that was invalid at its commit. `"refused"`: a day whose action failed or called
 * `details.keepDraft()`; Enter tries again, a blur does not.
 */
interface KeptDraft {
  readonly kind: "unread" | "invalid" | "refused";
  /** The day the text means; `null` for no day, and for a text that is not one. */
  readonly value: string | null;
  /** The reason of the commit that left it. */
  readonly reason: ChangeReason;
  /** `"unread"`: the locale it was typed in is not known, so no commit reads it; an edit ends this. */
  readonly isLost?: boolean;
}

function parseLimit(value: DateLike | undefined, name: string): string | null {
  return value === undefined ? null : parseDate(value, name);
}

/** `undefined` (the prop is not given) stays itself: it decides controlled or not. */
function parseValue(value: DateLike | null | undefined, name: string): string | null | undefined {
  return value === undefined || value === null ? value : parseDate(value, name);
}

/** The browser's own message for a text in the wrong format, in its language, and the format. */
function formatMessage(doc: Document, format: string): string {
  // Firefox's own form for a `title`.
  const message = formatMismatchMessage(doc);
  return message === "" ? format : `${message}: ${format}`;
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
export function DateFieldRoot(props: DateFieldRootProps) {
  const { context, element } = useDateFieldRoot(props, "DateField");
  return <DateFieldContext value={context}>{element}</DateFieldContext>;
}

DateFieldRoot.displayName = "DateFieldRoot";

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

const NAMESPACES = { DateField: "date-field", DatePicker: "date-picker" } as const;

/** `DateField.Root` and `DatePicker.Root`. `component` is the name in messages and in the event log. */
export function useDateFieldRoot(
  props: DateFieldRootProps,
  component: keyof typeof NAMESPACES,
): DateFieldRootHook {
  const {
    value: valueProp,
    defaultValue: defaultValueProp,
    valueChangeAction,
    min: minProp,
    max: maxProp,
    today: todayProp,
    locale: localeProp,
    format: formatProp = NUMERIC_DATE,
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
  const min = parseLimit(minProp, `${part} min`);
  const max = parseLimit(maxProp, `${part} max`);
  const today = parseLimit(todayProp, `${part} today`);
  // Memoised on their content: an inline object or array is a new one at every render.
  const localeKey = JSON.stringify(localeProp);
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const locale = useMemo(() => localeProp, [localeKey]);
  const formatKey = JSON.stringify(formatProp);
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const format = useMemo(() => formatProp, [formatKey]);
  const textOf = useCallback(
    (date: string | null) => (date === null ? "" : formatDateInput(date, locale, format)),
    [locale, format],
  );

  const field = use(FieldContext);
  const { disabled, required, readOnly, name } = resolveFieldDefaults(field, {
    name: nameProp,
    disabled: disabledProp,
    required: requiredProp,
    readOnly: readOnlyProp,
  });
  const fieldInvalid = field === null ? undefined : field.state.invalid;
  const reportRefusal = field?.reportRefusal;
  const showCommitError = field?.showCommitError;
  const id = useId();
  const inputId = field?.ids.control ?? `${id}-input`;

  // --- State (design 2) -----------------------------------------------------------------------

  const visibleRef = useRef<HTMLInputElement | null>(null);
  const hiddenRef = useRef<HTMLInputElement | null>(null);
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

  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const [kept, setKept] = useState<KeptDraft | null>(null);
  const keptRef = useRef<KeptDraft | null>(null);
  /** A commit left the draft unsaved (conventions 3.3.1 rule 9); survives an edit. */
  const [unsavedMark, setUnsavedMark] = useState(false);
  const unsavedRef = useRef(false);
  /** The refusal message handed to the Field (field-form.md 2.2), `undefined` for none. */
  const refusalRef = useRef<string | undefined>(undefined);

  const shownText = textOf(optimistic);
  const text = draft ?? shownText;
  // Never on a draft that is the shown day's text: a parent that adopted the day has nothing unsaved.
  const unsaved = unsavedMark && draft !== null && draft !== shownText;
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

  /** What an uncommitted draft says so far: the form posts it, or is refused (field-form.md 7.6). */
  const [typing, setTyping] = useState<Typing<string> | null>(null);
  const typingRef = useRef<Typing<string> | null>(null);
  /** The locale the open draft was begun in, when the server wrote the field in another one. */
  const draftLocale = useRef<string | null>(null);

  const latest = useLatest({
    optimistic,
    committed,
    disabled,
    readOnly,
    locale,
    format,
    textOf,
    today,
    min,
    max,
    announce,
    state,
  });

  // --- The two inputs ---------------------------------------------------------------------------

  /** The text of the mounted `DateField.Format`, which the message of a text that is no date names. */
  const formatText = useRef<string | null>(null);
  const { present: formatPresent, register: registerFormatPart } = usePartPresence();
  const registerFormat = useCallback(
    (shown: string) => {
      formatText.current = shown;
      const unregister = registerFormatPart();
      return () => {
        formatText.current = null;
        unregister();
      };
    },
    [registerFormatPart],
  );

  const ownMessage = useCallback((): string => {
    const visible = visibleRef.current;
    const { readOnly: ro, locale: l, format: f } = latest.current;
    const isUnread = keptRef.current?.kind === "unread" || typingRef.current?.isRead === false;
    if (!isUnread || ro || visible === null) return "";
    return formatMessage(visible.ownerDocument, formatText.current ?? formatPattern(l, f));
  }, [latest]);

  const isUnfinished = useCallback(() => typingRef.current?.isUnfinished === true, []);
  /** A submission was refused: from now on the error of an unfinished text shows, until an edit. */
  const inField = field !== null;
  const refuse = useCallback(() => {
    const typing = typingRef.current;
    const visible = visibleRef.current;
    if (!inField || typing?.isUnfinished !== true || visible === null) return;
    // Not for a script's check, which can come while the user types (field-form.md 2.5).
    if (isAttempt(visible)) typingRef.current = { ...typing, isUnfinished: false };
  }, [inField]);

  /** What this field wrote into the hidden input's custom validity (the Field owns the rest). */
  const writtenMessage = useRef("");
  const syncHidden = useCallback(
    (date: string | null) => {
      const hidden = hiddenRef.current;
      if (hidden === null) return;
      const next = dateInputValue(date);
      if (hidden.value !== next) hidden.value = next;
      syncValidity(hidden, visibleRef.current, ownMessage(), writtenMessage);
    },
    [ownMessage],
  );

  // --- The draft --------------------------------------------------------------------------------

  /** Hands the Field the refusal message, or withdraws it; in the caller's batch (same commit). */
  const showRefusal = useCallback(
    (message: string | undefined) => {
      if (refusalRef.current === message) return;
      refusalRef.current = message;
      reportRefusal?.(message);
    },
    [reportRefusal],
  );
  const markUnsaved = useCallback((on: boolean) => {
    if (unsavedRef.current === on) return;
    unsavedRef.current = on;
    setUnsavedMark(on);
  }, []);
  const setKeptDraft = useCallback((next: KeptDraft | null) => {
    keptRef.current = next;
    setKept(next);
  }, []);

  const setTypingDay = useCallback((next: Typing<string> | null) => {
    typingRef.current = next;
    setTyping(next);
  }, []);
  const clearDraft = useCallback(() => {
    draftLocale.current = null;
    setTypingDay(null);
    markUnsaved(false);
    showRefusal(undefined);
    setKeptDraft(null);
    draftRef.current = null;
    setDraft(null);
  }, [markUnsaved, setKeptDraft, setTypingDay, showRefusal]);

  /** Counts the drafts that ended on the saved day: the Field hears of no change of the value. */
  const [reverts, setReverts] = useState(0);
  const revertDraft = useCallback(
    (day: string | null) => {
      clearDraft();
      syncHidden(day);
      setReverts((n) => n + 1);
    },
    [clearDraft, syncHidden],
  );

  /** The text stays as it is, and its day is requested. */
  const leave = useCallback(
    (day: string | null) => {
      setTypingDay({ value: day, isRead: true, isUnfinished: false, isCommitted: true });
      setKeptDraft(null);
      showRefusal(undefined);
      markUnsaved(false);
    },
    [markUnsaved, setKeptDraft, setTypingDay, showRefusal],
  );

  /** The text stays as it is and nothing is requested. */
  const keep = useCallback(
    (open: string, token: KeptDraft) => {
      draftRef.current = open;
      setDraft(open);
      setTypingDay(null);
      setKeptDraft(token);
      showRefusal(undefined);
      markUnsaved(true);
      syncHidden(token.value);
    },
    [markUnsaved, setKeptDraft, setTypingDay, showRefusal, syncHidden],
  );

  /**
   * `undefined` also for a day that the hidden input cannot hold, so it would not be posted.
   * `whole`: nothing is completed by a guess (a two-digit year).
   */
  const read = useCallback(
    (open: string, whole = false): string | null | undefined => {
      const { locale: l, format: f, min: lo, max: hi, today: day } = latest.current;
      const next = readDate(open, {
        locale: draftLocale.current ?? l,
        format: f,
        today: day ?? systemToday(),
        min: lo,
        max: hi,
        whole,
      });
      return typeof next === "string" && dateInputValue(next) === "" ? undefined : next;
    },
    [latest],
  );

  /**
   * An edit, in the `input` event itself: the hidden input has the day of the text when the event
   * reaches a form that submits from it. A kept draft is an ordinary one again, and stays unsaved
   * (conventions 3.3.1).
   */
  const typed = useCallback(
    (next: string) => {
      const { optimistic: shown, disabled: off, readOnly: ro, textOf: toText } = latest.current;
      if (off || ro || draftRef.current === next) return;
      const day = draftLocale.current === null && next === toText(shown) ? shown : read(next, true);
      draftRef.current = next;
      setDraft(next);
      setKeptDraft(null);
      const isRead = day !== undefined;
      setTypingDay({
        value: day ?? null,
        isRead,
        isUnfinished: !isRead && read(next) !== undefined,
      });
      showRefusal(undefined);
      syncHidden(day ?? null);
    },
    [latest, read, setKeptDraft, setTypingDay, showRefusal, syncHidden],
  );

  // --- The commit (design 3) --------------------------------------------------------------------

  const nextValidity = useNextValidity();
  const adviseRefusal = useRefusalAdvice(part);
  const rendersState = typeof children === "function" || typeof render === "function";

  /**
   * The one way to the action: `next` is valid. `picked`: there is no text of the user's to keep, so a
   * failure shows the saved day.
   */
  const save = useCallback(
    (next: string | null, event: Event | undefined, reason: ChangeReason, picked = false) => {
      const previous = latest.current.committed;
      // `keepDraft` is virtual: `callAction` attaches it for the action (conventions 2.4.2).
      const details = createActionDetails(event, {
        reason,
        previous: previous === null ? null : objects.date(previous),
      }) as DateFieldValueChangeDetails & DraftKeepable;
      dispatch(next, details, {
        keepDraft: picked ? "when-asked" : true,
        onReject: ({ keptDraft, latest: isLatest, mounted, message }: Refusal) => {
          // A submission's own text, not edited since (see `isCommitted`).
          const left = typingRef.current?.isCommitted === true ? draftRef.current : null;
          // Not when the user has opened a draft meanwhile (conventions 2.4.2 item 5).
          if (!isLatest || !mounted || (draftRef.current !== null && left === null)) return;
          if (!keptDraft) {
            if (left !== null) commitWithAction(clearDraft);
            return;
          }
          // The text that the commit showed while it was pending: nothing on screen changes.
          const shown = left ?? latest.current.textOf(next);
          const token: KeptDraft = { kind: "refused", value: next, reason };
          draftRef.current = shown;
          keptRef.current = token;
          typingRef.current = null;
          unsavedRef.current = true;
          refusalRef.current = message;
          // One commit with the end of the action's transition; a keystroke meanwhile is urgent and
          // wins.
          commitWithAction(() => {
            setDraft(shown);
            setKept(token);
            setTyping(null);
            setUnsavedMark(true);
            reportRefusal?.(message);
          });
        },
      });
    },
    [clearDraft, dispatch, latest, objects, reportRefusal],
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
      const open = draftRef.current;
      if (open === null) return;
      const { optimistic: shown, disabled: off, readOnly: ro, textOf: toText } = latest.current;
      // While pending, a refused day is still the shown one: the rollback has not committed.
      if (keptRef.current?.kind === "refused" && !byKey && latest.current.state.pending) return;
      // An autosave or Ctrl+S does not touch the text under the caret.
      const stays = event.type === "submit" && !hasLeft(visibleRef.current);
      const isCommitted = typingRef.current?.isCommitted === true;
      if (isCommitted && stays) return;
      if (
        off ||
        ro ||
        (isCommitted && !byKey) ||
        (draftLocale.current === null && open === toText(shown))
      ) {
        revertDraft(shown);
        return;
      }
      const finish = (day: string | null) => {
        if (stays) leave(day);
        else clearDraft();
      };
      // Refused by the action and unchanged since: a blur leaves it, Enter tries again with the same
      // day (conventions 2.4.2 item 7).
      const refused = keptRef.current?.kind === "refused" ? keptRef.current : null;
      if (refused !== null && !byKey) return;
      const isLost = keptRef.current?.kind === "unread" && keptRef.current.isLost === true;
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
        keptRef.current = null;
        typingRef.current = null;
        syncHidden(next);
      }
      if (next === undefined || !nextValidity.native(hiddenRef.current)) {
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
      adviseRefusal,
      clearDraft,
      keep,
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

  const pick = useCallback(
    (date: string, event: Event, close: () => void) => {
      const { optimistic: shown, textOf: toText } = latest.current;
      if (date === shown) {
        if (draftRef.current !== null) revertDraft(shown);
        close();
        return;
      }
      clearDraft();
      syncHidden(date);
      if (!nextValidity.native(hiddenRef.current)) {
        keep(toText(date), { kind: "invalid", value: date, reason: "activate" });
        close();
        showCommitError?.(true);
        adviseRefusal(visibleRef.current, rendersState);
        return;
      }
      save(date, event, "activate", true);
      close();
      say(date);
    },
    [
      adviseRefusal,
      clearDraft,
      keep,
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
    if (keptRef.current === null) commitDraft(event, false);
  });

  // A kept invalid day that became valid with no edit (conventions 3.3.1 rule 6). The day, not the
  // text: a new `locale` would read another one in it.
  useLateCommit({
    element: hiddenRef,
    owns: (node) => node === visibleRef.current || node === hiddenRef.current,
    isOpen: () => draftRef.current !== null,
    isKept: () => keptRef.current?.kind === "invalid",
    isValid: () => {
      syncHidden(keptRef.current?.value ?? null);
      return nextValidity.native(hiddenRef.current);
    },
    commit: () => {
      const draftKept = keptRef.current;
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
  );
  useFieldValueChange(reverts);

  // The refusal message lives only while the control is unsaved (conventions 2.4.2, "The message").
  useLayoutEffect(() => {
    if (unsavedMark && !unsaved && refusalRef.current !== undefined) showRefusal(undefined);
  }, [unsavedMark, unsaved, showRefusal]);

  // A controlled parent adopted the kept day.
  const adopted = kept !== null && kept.kind !== "unread" && kept.value === optimistic && !pending;
  // `disabled` or `readOnly` turning on ends a kept or unsaved draft (conventions 3.3.1 rule 5).
  const locked = (disabled || readOnly) && (kept !== null || unsavedMark);
  useLayoutEffect(() => {
    if (adopted || locked) clearDraft();
  }, [adopted, locked, clearDraft]);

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
      const open = draftRef.current;
      if (open === null || open === toText(shown)) return;
      const { isCommitted = false, value } = typingRef.current ?? {};
      if (isCommitted && value === shown) return;
      revertDraft(shown);
      consumeEscape(event);
    },
    [commitDraft, latest, revertDraft],
  );

  // --- Text typed before hydration, form reset (design 8) ---------------------------------------

  const resetTarget = useResetTarget(controlled, defaultValue) ?? null;
  const resetTargetValue = dateInputValue(resetTarget);

  const { onItemMounted } = useNativeGroupReconciliation<string | null>({
    element: hiddenRef as RefObject<FormAssociatedElement | null>,
    readCurrent: () => {
      const visible = visibleRef.current;
      const current = latest.current.optimistic;
      if (visible === null) return current;
      const open = visible.value;
      // The user saw, and typed, the format of the locale that the server wrote.
      const own = resolvedLocale(locale);
      const written = visible.getAttribute(LOCALE_ATTRIBUTE);
      visible.setAttribute(LOCALE_ATTRIBUTE, own);
      if (open === textOf(current)) return current;
      const isKnown = isKnownLocale(written);
      if (isKnown && written !== own) draftLocale.current = written;
      if (!isKnown && !readOnly && !disabled) {
        keep(open, { kind: "unread", value: null, reason: "platform", isLost: true });
        return current;
      }
      // Still being typed: the user's blur or Enter commits it.
      if (!hasLeft(visible) && !readOnly) {
        typed(open);
        return current;
      }
      const next = read(open);
      draftLocale.current = null;
      if (next === undefined && !readOnly && !disabled) {
        keep(open, { kind: "unread", value: null, reason: "platform" });
        return current;
      }
      if (next === undefined || next === current) {
        visible.value = textOf(current);
        return current;
      }
      return next;
    },
    readDefault: () => {
      // The reset algorithm wrote the text past react-dom's value tracker.
      syncValueTracker(visibleRef.current);
      clearDraft();
      return resetTarget;
    },
    base: () => intendedValue(latestInFlight, latest.current.optimistic),
    onPlatformChange: (next, event) => {
      // No attempt of the user's, so the Field shows no error for it (field-form.md 3.6).
      syncHidden(next);
      if (nextValidity.native(hiddenRef.current)) save(next, event, "platform");
      else keep(textOf(next), { kind: "invalid", value: next, reason: "platform" });
    },
    readOnly,
    restore: () => {
      clearDraft();
      const visible = visibleRef.current;
      const want = textOf(latest.current.optimistic);
      if (visible !== null && visible.value !== want) visible.value = want;
    },
    onResetEvent: () => {
      // react-dom keeps a controlled input's `defaultValue` equal to its value: the reset targets
      // are written right before the reset algorithm reads them.
      if (visibleRef.current !== null) visibleRef.current.defaultValue = textOf(resetTarget);
      if (hiddenRef.current !== null) hiddenRef.current.defaultValue = resetTargetValue;
    },
  });

  // --- Development warnings ---------------------------------------------------------------------

  useDevWarning(
    min !== null && max !== null && compareDates(min, max) > 0,
    isDev && `${part}: \`min\` (${min}) is after \`max\` (${max}); no day is valid.`,
  );
  const readable = useMemo(
    () => !isDev || isReadable(locale, format, (date) => formatDate(date, locale, format)),
    [locale, format],
  );
  useDevWarning(
    !readable,
    isDev &&
      `${part}: the field cannot read its own text in this \`format\` ` +
        `("${formatDate("2026-09-05", locale, format)}"). Show the day, the month and the whole ` +
        'year, in numbers or names: `{ dateStyle: "long" }`, for example. A two-digit year ' +
        "is the same text for 1926 and 2026.",
  );
  useLocaleWarning(component, locale, resolvedLocale(locale));

  // --- Render -------------------------------------------------------------------------------------

  const minValue = min === null ? undefined : dateInputValue(min);
  const maxValue = max === null ? undefined : dateInputValue(max);
  const formatId = `${id}-format`;
  const textValue = kept !== null ? kept.value : typing !== null ? typing.value : optimistic;
  const context = useMemo<DateFieldContextValue>(
    () => ({
      state,
      textValue,
      objects,
      locale,
      format,
      inputId,
      formatId,
      formatPresent,
      name,
      form,
      min: minValue,
      max: maxValue,
      resetTargetValue,
      fieldInvalid,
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
      registerFormat,
      onItemMounted,
    }),
    [
      state,
      textValue,
      objects,
      locale,
      format,
      inputId,
      formatId,
      formatPresent,
      name,
      form,
      minValue,
      maxValue,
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
      registerFormat,
      onItemMounted,
    ],
  );

  const libraryProps: Partial<ComponentPropsWithRef<"div">> & DataAttributes = {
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
  });
  return { context, element, optimistic, committed, pending, min, max, today, pick };
}
