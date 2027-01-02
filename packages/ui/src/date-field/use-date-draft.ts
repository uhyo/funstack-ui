"use client";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { systemToday } from "../internal/date/calendar-date.js";
import { dateInputValue } from "../internal/date/date-input-value.js";
import { formatPattern, resolvedLocale } from "../internal/date/format-date.js";
import { readDate } from "../internal/date/read-date.js";
import {
  formatMismatchMessage,
  hasLeft,
  isKnownLocale,
  LOCALE_ATTRIBUTE,
  syncValidity,
} from "../internal/form/draft-input.js";
import type { Typing } from "../internal/form/draft-input.js";
import { isAttempt } from "../internal/form/submission-attempt.js";
import { syncValueTracker } from "../internal/form/sync-value-tracker.js";
import type { ChangeReason } from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";

/**
 * A draft that a commit left in the field (conventions 3.3.1, 2.4.2). `"unread"`: not a date.
 * `"invalid"`: a day that was invalid at its commit. `"refused"`: a day whose action failed or called
 * `details.keepDraft()`; Enter tries again, a blur does not.
 */
export interface KeptDraft {
  readonly kind: "unread" | "invalid" | "refused";
  /** The day the text means; `null` for no day, and for a text that is not one. */
  readonly value: string | null;
  /** The reason of the commit that left it. */
  readonly reason: ChangeReason;
  /** `"unread"`: the locale it was typed in is not known, so no commit reads it; an edit ends this. */
  readonly isLost?: boolean;
}

/** The browser's own message for a text in the wrong format, in its language, and the format. */
function formatMessage(doc: Document, format: string): string {
  // Firefox's own form for a `title`.
  const message = formatMismatchMessage(doc);
  return message === "" ? format : `${message}: ${format}`;
}

export interface DateDraftOptions {
  /** For the visible input. */
  readonly visibleRef: RefObject<HTMLInputElement | null>;
  /** The day that the input shows without a draft, optimistic. */
  readonly shown: string | null;
  readonly textOf: (date: string | null) => string;
  readonly locale: string | readonly string[] | undefined;
  readonly format: Intl.DateTimeFormatOptions;
  readonly today: string | null;
  readonly min: string | null;
  readonly max: string | null;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  /** Hands the Field the message of a refusal. Not for one input of a range, where the pair does it. */
  readonly reportRefusal: ((message: string | undefined) => void) | undefined;
  readonly inField: boolean;
  /** The text of the mounted `DateField.Format`, which the message of a text that is no date names. */
  readonly formatText: RefObject<string | null>;
}

/**
 * The draft of one date input (design/components/date-field.md 2, 3): the typed text, what it says so far,
 * and what a commit left in the field. It requests nothing: its owner commits (one day, or a range of two inputs).
 */
export function useDateDraft(options: DateDraftOptions) {
  const { shown: shownDay, textOf: format, formatText, disabled, readOnly } = options;
  const { reportRefusal, inField } = options;
  const latest = useLatest(options);
  const { visibleRef } = options;
  const hiddenRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const [kept, setKept] = useState<KeptDraft | null>(null);
  const keptRef = useRef<KeptDraft | null>(null);
  /** A commit left the draft unsaved (conventions 3.3.1 rule 9); survives an edit. */
  const [unsavedMark, setUnsavedMark] = useState(false);
  const unsavedRef = useRef(false);
  /** The refusal message handed to the Field (field-form.md 2.2), `undefined` for none. */
  const refusalRef = useRef<string | undefined>(undefined);
  /** What an uncommitted draft says so far: the form posts it, or is refused (field-form.md 7.6). */
  const [typing, setTyping] = useState<Typing<string> | null>(null);
  const typingRef = useRef<Typing<string> | null>(null);
  /** The locale the open draft was begun in, when the server wrote the field in another one. */
  const draftLocale = useRef<string | null>(null);

  const ownMessage = useCallback((): string => {
    const visible = visibleRef.current;
    const { readOnly: ro, locale: l, format: f } = latest.current;
    const isUnread = keptRef.current?.kind === "unread" || typingRef.current?.isRead === false;
    if (!isUnread || ro || visible === null) return "";
    return formatMessage(visible.ownerDocument, formatText.current ?? formatPattern(l, f));
  }, [visibleRef, formatText, latest]);

  const isUnfinished = useCallback(() => typingRef.current?.isUnfinished === true, []);
  /** A submission was refused: from now on the error of an unfinished text shows, until an edit. */
  const refuse = useCallback(() => {
    const typing = typingRef.current;
    const visible = visibleRef.current;
    if (!inField || typing?.isUnfinished !== true || visible === null) return;
    // Not for a script's check, which can come while the user types (field-form.md 2.5).
    if (isAttempt(visible)) typingRef.current = { ...typing, isUnfinished: false };
  }, [visibleRef, inField]);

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
    [visibleRef, ownMessage],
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
      const { shown, disabled: off, readOnly: ro, textOf: toText } = latest.current;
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

  /** Before the check of a commit: the hidden input has `day`, and no message of the draft's. */
  const tryDay = useCallback(
    (day: string | null) => {
      keptRef.current = null;
      typingRef.current = null;
      syncHidden(day);
    },
    [syncHidden],
  );

  /**
   * The text of a request that was refused, as a draft again. Writes the refs, and returns what writes the
   * state: one commit with the end of the action's transition, while a keystroke meanwhile is urgent and
   * wins.
   */
  const takeBack = useCallback(
    (open: string, token: KeptDraft, message: string | undefined) => {
      draftRef.current = open;
      keptRef.current = token;
      typingRef.current = null;
      unsavedRef.current = true;
      refusalRef.current = message;
      return () => {
        setDraft(open);
        setKept(token);
        setTyping(null);
        setUnsavedMark(true);
        reportRefusal?.(message);
      };
    },
    [reportRefusal],
  );

  /**
   * Text typed before hydration: the day to request, or the shown one when there is none (the text then
   * stays as a draft, or is the shown day's).
   */
  const readMounted = useCallback((): string | null => {
    const visible = visibleRef.current;
    const {
      shown: current,
      textOf: toText,
      locale: l,
      readOnly: ro,
      disabled: off,
    } = latest.current;
    if (visible === null) return current;
    const open = visible.value;
    // The user saw, and typed, the format of the locale that the server wrote.
    const own = resolvedLocale(l);
    const written = visible.getAttribute(LOCALE_ATTRIBUTE);
    visible.setAttribute(LOCALE_ATTRIBUTE, own);
    if (open === toText(current)) return current;
    const isKnown = isKnownLocale(written);
    if (isKnown && written !== own) draftLocale.current = written;
    if (!isKnown && !ro && !off) {
      keep(open, { kind: "unread", value: null, reason: "platform", isLost: true });
      return current;
    }
    // Still being typed: the user's blur or Enter commits it.
    if (!hasLeft(visible) && !ro) {
      typed(open);
      return current;
    }
    const next = read(open);
    draftLocale.current = null;
    if (next === undefined && !ro && !off) {
      keep(open, { kind: "unread", value: null, reason: "platform" });
      return current;
    }
    if (next === undefined || next === current) {
      visible.value = toText(current);
      return current;
    }
    return next;
  }, [visibleRef, keep, latest, read, typed]);

  /** The reset algorithm wrote the text past react-dom's value tracker. */
  const resetText = useCallback(() => {
    syncValueTracker(visibleRef.current);
    clearDraft();
  }, [visibleRef, clearDraft]);
  /** A restored page: the text of the shown day again. */
  const restoreText = useCallback(() => {
    clearDraft();
    const visible = visibleRef.current;
    const want = latest.current.textOf(latest.current.shown);
    if (visible !== null && visible.value !== want) visible.value = want;
  }, [visibleRef, clearDraft, latest]);
  /**
   * react-dom keeps a controlled input's `defaultValue` equal to its value: the reset targets are written
   * right before the reset algorithm reads them.
   */
  const writeResetTarget = useCallback(
    (day: string | null) => {
      if (visibleRef.current !== null) visibleRef.current.defaultValue = latest.current.textOf(day);
      if (hiddenRef.current !== null) hiddenRef.current.defaultValue = dateInputValue(day);
    },
    [visibleRef, latest],
  );

  const shownText = format(shownDay);
  const text = draft ?? shownText;
  // Never on a draft that is the shown day's text: a parent that adopted the day has nothing unsaved.
  const unsaved = unsavedMark && draft !== null && draft !== shownText;

  // The refusal message lives only while the control is unsaved (conventions 2.4.2, "The message").
  useLayoutEffect(() => {
    if (unsavedMark && !unsaved && refusalRef.current !== undefined) showRefusal(undefined);
  }, [unsavedMark, unsaved, showRefusal]);

  // `disabled` or `readOnly` turning on ends a kept or unsaved draft (conventions 3.3.1 rule 5).
  const locked = (disabled || readOnly) && (kept !== null || unsavedMark);
  useLayoutEffect(() => {
    if (locked) clearDraft();
  }, [locked, clearDraft]);

  /** What the draft is at this moment, for the event handlers and actions of its owner. */
  const now = useCallback(
    () => ({
      text: draftRef.current,
      kept: keptRef.current,
      typing: typingRef.current,
      isUnsaved: unsavedRef.current,
      /** Begun in the locale that the server wrote, which is not the shown text's. */
      isForeign: draftLocale.current !== null,
    }),
    [],
  );

  /** Refs and functions: the same object for good. */
  const api = useMemo(
    () => ({
      visibleRef,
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
    }),
    [
      now,
      visibleRef,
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
    ],
  );
  /** The day that the text on screen says. */
  const textValue = kept !== null ? kept.value : typing !== null ? typing.value : shownDay;
  return { api, text, textValue, unsaved, kept, reverts };
}

export type DateDraft = ReturnType<typeof useDateDraft>;
export type DateDraftApi = DateDraft["api"];
