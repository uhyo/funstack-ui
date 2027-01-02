"use client";
import {
  addTransitionType,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callUrgentHandler } from "../internal/action/call-urgent-handler.js";
import {
  intendedValue,
  useControllableAction,
} from "../internal/action/use-controllable-action.js";
import {
  useCollectionStoreMirror,
  useSettled,
  useSettling,
} from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import {
  addToMonth,
  clampDate,
  compareDates,
  createDateObjects,
  dayInMonth,
  dayOfMonth,
  monthOf,
  parseDate,
  parseMonth,
  requireTemporal,
} from "../internal/date/calendar-date.js";
import type { DateLike, MonthLike } from "../internal/date/date-like.js";
import { resolvedLocale, weekInfoOf } from "../internal/date/format-date.js";
import { useToday } from "../internal/date/use-today.js";
import { adviseOnce } from "../internal/dev-warn.js";
import { isPlainKey } from "../internal/arrow-keys.js";
import { isComposingKey } from "../internal/escape-key.js";
import { HiddenValues } from "../internal/form/hidden-values.js";
import { useFormReset, useResetTarget } from "../internal/form/use-form-reset.js";
import { isFromPopup } from "../internal/popup-boundary.js";
import { instanceTransitionType, transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  RenderProp,
  StateValue,
  UrgentChangeHandler,
} from "../internal/types.js";
import { useDevWarning, useModeWarnings } from "../internal/use-dev-warning.js";
import { useLatest } from "../internal/use-latest.js";
import { useLocaleWarning } from "../internal/use-locale-warning.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { useRegisterCount } from "../internal/use-register-count.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  CalendarContext,
  CalendarShownMonthContext,
  CalendarSnapshotContext,
} from "./calendar-context.js";
import type {
  CalendarContextValue,
  CalendarSnapshot,
  CalendarStoreState,
} from "./calendar-context.js";
import { createCalendarFocus } from "./calendar-focus.js";
import { calendarMove } from "./calendar-keyboard.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * How long the old month may stay while the new one renders (calendar.md 3.1): without it the busy
 * days of a month whose data is there would show for one frame, and focus would move twice.
 */
const BUSY_DELAY = 50;

/** Details passed as the second argument of `Calendar.Root`'s `valueChangeAction`. */
export interface CalendarValueChangeDetails extends ActionDetails {
  /** `"activate"`: the user picked a day. `"platform"`: a form reset. */
  readonly reason: ChangeReason;
  /** The saved day before this change. */
  readonly previous: Temporal.PlainDate | null;
}

/** Details passed as the second argument of `Calendar.Root`'s `onMonthChange`. */
export interface CalendarMonthChangeDetails extends ActionDetails {
  /**
   * `"activate"`: a key, or `Calendar.Previous` / `Calendar.Next`. `"platform"`: the month followed
   * a value that changed from outside.
   */
  readonly reason: ChangeReason;
}

/** State of `Calendar.Root`. */
export interface CalendarRootState {
  /** The chosen day, optimistic. Content rendered from it must not suspend. */
  readonly value: Temporal.PlainDate | null;
  /** A `valueChangeAction` is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop. */
  readonly disabled: boolean;
  /** The `readOnly` prop. */
  readonly readOnly: boolean;
}

/**
 * Props of `Calendar.Root`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarRootProps extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "defaultValue" | "className" | "style" | "children"
> {
  /** Controlled chosen day: a `Temporal.PlainDate` or its ISO string. `null`: none. */
  value?: DateLike | null;
  /**
   * Initial day in uncontrolled mode; also the form-reset target (the latest value).
   *
   * @defaultValue `null`
   */
  defaultValue?: DateLike | null;
  /**
   * Runs inside the Root's transition when the user picks a day that is not chosen, or the form
   * resets (the only time `next` can be `null`). Awaited; a rejection rolls the choice back. A
   * Server Function receives a string: wrap it, `(date) => date && save(date.toString())`.
   */
  valueChangeAction?: ChangeAction<Temporal.PlainDate | null, CalendarValueChangeDetails>;
  /** Controlled shown month: a `Temporal.PlainYearMonth` or its ISO string (`"2027-01"`). */
  month?: MonthLike;
  /**
   * The month shown first in uncontrolled mode.
   *
   * @defaultValue the month of the value, else of `today`
   */
  defaultMonth?: MonthLike;
  /**
   * The shown month changes. Called in the event and not awaited: set the state with a plain
   * `setState`. The days of the new month may load afterwards (`Calendar.Month`).
   */
  onMonthChange?: UrgentChangeHandler<Temporal.PlainYearMonth, CalendarMonthChangeDetails>;
  /** The first day that can be picked. The days before it are disabled. */
  min?: DateLike;
  /** The last day that can be picked. The days after it are disabled. */
  max?: DateLike;
  /**
   * Today: the mark on the day, the first month when nothing else says it, and the day that takes
   * focus then. Pass it in a server-rendered page, in the user's time zone.
   *
   * @defaultValue the browser's, not known in the server render
   */
  today?: DateLike;
  /**
   * The locale of every text. Pass it in a server-rendered page.
   *
   * @defaultValue the runtime's locale
   */
  locale?: string | readonly string[];
  /**
   * The first day of the week, `1` (Monday) to `7` (Sunday).
   *
   * @defaultValue the locale's
   */
  weekStartsOn?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /**
   * No day can be picked, and the value is not submitted. The keys and the month buttons still
   * work.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * No day can be picked; the value is submitted.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /** Form participation: a hidden input with the day's ISO string; nothing posted without a day. */
  name?: string;
  /** The `form` attribute of the hidden input. */
  form?: string;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CalendarRootState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CalendarRootState>;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, CalendarRootState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, CalendarRootState>;
}

const NONE: readonly string[] = [];

function parseOptional(value: DateLike | undefined, name: string): string | null {
  return value === undefined ? null : parseDate(value, name);
}

/** `undefined` (the prop is not given) stays itself: it decides controlled or not. */
function parseValue(value: DateLike | null | undefined, name: string): string | null | undefined {
  return value === undefined || value === null ? value : parseDate(value, name);
}

/**
 * One month of days from which the user picks one (design/components/calendar.md): `<div
 * role="group">`, named by the `Calendar.Heading`. Owns the chosen day (a transition, optimistic),
 * the shown month (urgent), the keys and the focus of the Grid, and the hidden input with `name`.
 *
 * Owned keys (conventions 1.2): `role`, `aria-labelledby` (token-merged, while a Heading is
 * mounted), `data-pending`, `data-disabled`, `data-readonly`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarRoot(props: CalendarRootProps) {
  return useCalendarRoot(props, "Calendar.Root");
}

CalendarRoot.displayName = "CalendarRoot";

/** A component around the calendar that has the value and makes the request (`DatePicker.Calendar`). */
export interface CalendarOwner {
  readonly optimistic: string | null;
  readonly committed: string | null;
  readonly pending: boolean;
  /** Whether the popup that the calendar is in is open. */
  readonly isOpen: boolean;
  /** Every pick, also of the day that is the value. */
  readonly pick: (date: string, event: Event) => void;
}

/** What an owned calendar last showed, for its next opening. */
interface Away {
  readonly isOpen: boolean;
  /** The day at the last render while it was open. */
  readonly seen: string | null;
  /** The last opening. `to`: the month of a day that is new; `null`: none is. */
  readonly opening: { readonly from: string | null; readonly to: string | null } | null;
}

/** `Calendar.Root` and `DatePicker.Calendar`. `part` is the name in messages. */
export function useCalendarRoot(props: CalendarRootProps, part: string, owner?: CalendarOwner) {
  const {
    value: valueProp,
    defaultValue: defaultValueProp,
    valueChangeAction,
    month: monthProp,
    defaultMonth,
    onMonthChange,
    min: minProp,
    max: maxProp,
    today: todayProp,
    locale: localeProp,
    weekStartsOn: weekStartsOnProp,
    disabled = false,
    readOnly = false,
    name,
    form,
    className,
    style,
    children,
    render,
    ...rest
  } = props;
  requireTemporal(part);
  const controlled = owner === undefined ? parseValue(valueProp, `${part} value`) : owner.committed;
  const defaultValue = parseValue(defaultValueProp, `${part} defaultValue`);
  const controlledMonth =
    monthProp === undefined ? undefined : parseMonth(monthProp, `${part} month`);
  const min = parseOptional(minProp, `${part} min`);
  const max = parseOptional(maxProp, `${part} max`);
  const today = useToday(
    todayProp === undefined ? undefined : parseDate(todayProp, `${part} today`),
  );
  // An array of locales is often a new one at every render.
  const localeKey = JSON.stringify(localeProp);
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const locale = useMemo(() => localeProp, [localeKey]);
  const weekStartsOn = weekStartsOnProp ?? weekInfoOf(locale).firstDay;

  useDevWarning(
    min !== null && max !== null && compareDates(min, max) > 0,
    isDev && `${part}: \`min\` (${min}) is after \`max\` (${max}); every day is disabled.`,
  );
  // An owner has warned for both.
  useLocaleWarning("Calendar", owner === undefined ? locale : null, resolvedLocale(locale));

  const id = useId();
  const headingId = `${id}-heading`;
  const instanceType = instanceTransitionType(id);
  const [objects] = useState(createDateObjects);

  // --- The chosen day (calendar.md 4) --------------------------------------------------------

  const { epoch, settleAfter } = useSettling();
  const value = useControllableAction<string | null, CalendarValueChangeDetails>({
    controlled,
    defaultValue,
    initialValue: null,
    action: settleAfter(
      valueChangeAction &&
        ((next, details) => valueChangeAction(next === null ? null : objects.date(next), details)),
      controlled !== undefined,
    ) as ChangeAction<string | null, CalendarValueChangeDetails> | undefined,
    consumer: { prop: "valueChangeAction", action: valueChangeAction },
    transitionTypes: () => transitionTypes("calendar"),
    warn: { component: part, prop: "value" },
    log: { component: "Calendar", state: "value" },
  });
  const { committed, optimistic, pending } = owner ?? value;

  const detailsOf = (event: Event, reason: ChangeReason): CalendarValueChangeDetails =>
    createActionDetails(event, {
      reason,
      previous: committed === null ? null : objects.date(committed),
    });

  // --- The shown month (calendar.md 2, 3) ----------------------------------------------------

  const [ownMonth, setOwnMonth] = useState<string | null>(() => {
    if (defaultMonth !== undefined) return parseMonth(defaultMonth, `${part} defaultMonth`);
    const first = owner?.optimistic ?? controlled ?? defaultValue ?? today;
    return first === null ? null : monthOf(first);
  });
  // A day that an owner got while the calendar was away (typed, and still being saved): the calendar opens
  // on it. In the render that opens, so that the other month is never on screen nor gets the focus.
  const [away, setAway] = useState<Away>({ isOpen: false, seen: committed, opening: null });
  if (
    owner !== undefined &&
    (away.isOpen !== owner.isOpen || (owner.isOpen && away.seen !== optimistic))
  ) {
    const opens = owner.isOpen && !away.isOpen;
    const to =
      opens && optimistic !== null && optimistic !== away.seen ? monthOf(optimistic) : null;
    setAway({
      isOpen: owner.isOpen,
      seen: owner.isOpen ? optimistic : away.seen,
      opening: opens ? { from: controlledMonth ?? ownMonth, to } : away.opening,
    });
    if (to !== null) setOwnMonth(to);
  }
  const { opening } = away;
  useModeWarnings(controlledMonth !== undefined, defaultMonth !== undefined, {
    component: part,
    prop: "month",
  });
  // Today is known right after the hydration. Kept from then on: midnight moves no month.
  if (ownMonth === null && today !== null) setOwnMonth(monthOf(today));
  const month = controlledMonth ?? ownMonth;
  if (isDev && month === null) {
    adviseOnce(
      `${part}:month`,
      `${part}: the server does not know which month to show, so its HTML has no days. ` +
        "Pass `today` (in the user's time zone) or `defaultMonth`.",
    );
  }
  // The content of a month renders deferred: the one before it stays until its data is there, and
  // no pending action holds it. Before the first month is known there is none to keep.
  const shownMonth = useDeferredValue(month) ?? month;
  const loading = month !== shownMonth;
  const [covering, setCovering] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setCovering(true), BUSY_DELAY);
    return () => {
      clearTimeout(timer);
      setCovering(false);
    };
  }, [loading]);

  /** Where focus goes when it enters the Grid, after the day that last had it (calendar.md 5). */
  const preferred = useLatest([optimistic, today]);
  const [focus] = useState(() => createCalendarFocus(() => preferred.current));

  /** Gives the deferred commit its transition types (internal-hooks.md 3.4, "companion"). */
  const [, setTypeTick] = useState(0);
  /** Counts the requests, so that a parent that refuses one is seen in a commit. */
  const [request, setRequest] = useState(0);

  const changeMonth = (next: string, event: Event | undefined, reason: ChangeReason): void => {
    if (month === null || next === month) return;
    const forward = compareDates(dayInMonth(next, 1), dayInMonth(month, 1)) > 0;
    setOwnMonth(next);
    setRequest((count) => count + 1);
    startTransition(() => {
      for (const type of transitionTypes("calendar", forward ? "next" : "prev")) {
        addTransitionType(type);
      }
      addTransitionType(instanceType);
      setTypeTick((tick) => tick + 1);
    });
    callUrgentHandler(
      onMonthChange,
      objects.month(next),
      createActionDetails(event, { reason }) as CalendarMonthChangeDetails,
    );
  };

  // The day a key moved to is not coming when the parent kept its month.
  useLayoutEffect(() => {
    const wanted = focus.wanted();
    if (wanted !== null && month !== null && monthOf(wanted) !== month) focus.drop();
  }, [focus, request, month]);

  // The month follows a value that changed from outside (a typed date, a form reset). Not while an
  // action is pending: a controlled value then goes through what the saves of older picks gave.
  // When nothing is pending, the value's month shows, unless the user has gone to another one
  // since the first pending pick. (Since the newest: if its save fails after an older one
  // succeeded, the month would go back to the older day.)
  /** The value the month has followed; `undefined`: whatever comes (a form reset). */
  const followed = useRef<string | null | undefined>(committed);
  const monthBefore = useRef(month);
  const userMoved = useRef(false);
  const opened = useRef<Away["opening"]>(null);
  useLayoutEffect(() => {
    if (opening === null || opened.current === opening) return;
    opened.current = opening;
    const { from, to } = opening;
    if (optimistic !== null && (to !== null || monthOf(optimistic) === month)) focus.forget();
    if (to === null || to === from) return;
    callUrgentHandler(
      onMonthChange,
      objects.month(to),
      createActionDetails(undefined, { reason: "platform" }) as CalendarMonthChangeDetails,
    );
  });
  useLayoutEffect(() => {
    if (pending) {
      if (month !== monthBefore.current) userMoved.current = true;
    } else {
      const stay = userMoved.current || followed.current === committed;
      userMoved.current = false;
      followed.current = committed;
      // oxlint-disable-next-line react/set-state-in-effect -- the new value is the event
      if (!stay && committed !== null) changeMonth(monthOf(committed), undefined, "platform");
    }
    monthBefore.current = month;
  });

  // --- Picks and keys (calendar.md 4, 5) -----------------------------------------------------

  const editable = !disabled && !readOnly;
  const pick = (date: string, event: Event): void => {
    if (!editable) return;
    if (owner !== undefined) {
      owner.pick(date, event);
      return;
    }
    if (optimistic === date) return;
    value.dispatch(date, detailsOf(event, "activate"));
  };

  /**
   * Where the keys count from while no day is there to have focus: the month failed to load, or is
   * not hydrated yet. The number of the last focused day, else the entry day.
   */
  const dayOff = (shown: string): string => {
    const last = focus.last();
    if (last !== null) return dayInMonth(shown, dayOfMonth(last));
    const entry = [optimistic, today].find((date) => date !== null && monthOf(date) === shown);
    return entry ?? dayInMonth(shown, 1);
  };

  /** The last move by months: the day it began from, for the next one (31 January and on). */
  const monthMove = useRef<{ readonly date: string; readonly day: number } | null>(null);

  const keyDown = (event: KeyboardEvent): void => {
    const grid = focus.container();
    if (grid === null || month === null || !isPlainKey(event) || isComposingKey(event)) return;
    if (isFromPopup(grid, event)) return;
    const wanted = focus.wanted();
    const date = focus.current() ?? dayOff(month);
    if (event.key === " " || event.key === "Enter") {
      // A button in a day, and a day that is not on screen yet.
      if (event.target !== grid && event.target !== focus.entry(date)?.element) {
        if (wanted !== null) event.preventDefault();
        return;
      }
      event.preventDefault();
      // A held key acts once (collection.md 17.6 rule 4): it can have begun on a Retry, which gave
      // focus to the days.
      if (event.repeat) return;
      if (wanted === null && focus.entry(date)?.unavailable === false) pick(date, event);
      return;
    }
    const kept = monthMove.current?.date === date ? monthMove.current.day : dayOfMonth(date);
    const move = calendarMove(event.key, date, {
      shiftKey: event.shiftKey,
      rtl: getComputedStyle(grid).direction === "rtl",
      weekStartsOn,
      dayToKeep: kept,
    });
    if (move === null) return;
    event.preventDefault();
    if (move.date === null) return;
    const target = clampDate(move.date, min, max);
    // From a day outside the limits, the limit can be the other way: no move then.
    if (compareDates(target, date) * compareDates(move.date, date) <= 0) return;
    monthMove.current = move.byMonth ? { date: target, day: kept } : null;
    changeMonth(monthOf(target), event, "activate");
    focus.goTo(target);
  };

  const stepMonth = (step: 1 | -1, event: Event): void => {
    const next = month === null ? null : addToMonth(month, { months: step });
    if (next !== null) changeMonth(next, event, "activate");
  };

  // --- Form (design/dates.md 18.3) -----------------------------------------------------------

  const hiddenRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  const resetTarget = useResetTarget(controlled, defaultValue) ?? null;
  const formElement = useMemo(
    () => ({
      get current(): Element | null {
        return hiddenRef.current ?? rootRef.current;
      },
      set current(_ignored) {},
    }),
    [],
  );
  useFormReset(formElement, (event) => {
    if (owner !== undefined) {
      // The owner resets the value. During a save the day that comes back can be the one the month has
      // followed already; without one, a day that changes is followed anyway.
      if (pending) followed.current = undefined;
      userMoved.current = false;
      return;
    }
    const from = intendedValue(value.latestInFlight, optimistic);
    if (resetTarget === from && value.latestInFlight() === null) return;
    // The user asked for it after the moves: its month shows.
    followed.current = undefined;
    userMoved.current = false;
    value.dispatch(resetTarget, detailsOf(event, "platform"));
  });

  // --- What the parts read (calendar.md 10, collection.md 17.11) -----------------------------

  const { present: hasHeading, register: registerHeading } = usePartPresence();
  const { count: busyCount, register: registerBusy } = useRegisterCount();
  const snapshot = useMemo<CalendarSnapshot>(
    () => ({
      value: optimistic,
      committed,
      pending,
      disabled,
      readOnly,
      min,
      max,
      today,
      locale,
      weekStartsOn,
    }),
    [optimistic, committed, pending, disabled, readOnly, min, max, today, locale, weekStartsOn],
  );
  const facts = useMemo(
    () => ({ committed, disabled, readOnly, min, max, today, locale, weekStartsOn }),
    [committed, disabled, readOnly, min, max, today, locale, weekStartsOn],
  );
  const settled = useSettled(snapshot, epoch, facts);
  const store = useCollectionStoreMirror<CalendarStoreState>({
    snapshot,
    base: settled,
    month,
    covering: covering && loading,
    busy: month === null || busyCount > 0,
    hasHeading,
  });

  const latestHandlers = useLatest({ stepMonth, pick, keyDown });
  const context = useMemo<CalendarContextValue>(
    () => ({
      headingId,
      instanceType,
      store,
      objects,
      focus,
      registerHeading,
      registerBusy,
      stepMonth: (step, event) => latestHandlers.current.stepMonth(step, event),
      pick: (date, event) => latestHandlers.current.pick(date, event),
      keyDown: (event) => latestHandlers.current.keyDown(event),
    }),
    [headingId, instanceType, store, objects, focus, registerHeading, registerBusy, latestHandlers],
  );

  const state: CalendarRootState = {
    value: optimistic === null ? null : objects.date(optimistic),
    pending,
    disabled,
    readOnly,
  };
  const attachRoot = useCallback((element: HTMLElement) => {
    rootRef.current = element;
    return () => {
      if (rootRef.current === element) rootRef.current = null;
    };
  }, []);
  const root = useRender<ComponentPropsWithRef<"div">, CalendarRootState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      role: "group",
      ...(hasHeading && { "aria-labelledby": headingId }),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-readonly": dataAttr(readOnly),
    } satisfies ComponentPropsWithRef<"div"> & DataAttributes,
    ref: attachRoot,
  });
  const values = useMemo(() => (optimistic === null ? NONE : [optimistic]), [optimistic]);
  return (
    <CalendarContext value={context}>
      <CalendarSnapshotContext value={settled}>
        <CalendarShownMonthContext value={shownMonth}>
          <HiddenValues
            name={name}
            form={form}
            values={values}
            inputRef={hiddenRef}
            disabled={disabled}
          />
          {root}
        </CalendarShownMonthContext>
      </CalendarSnapshotContext>
    </CalendarContext>
  );
}
