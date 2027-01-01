"use client";
import { use, useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { dayOfWeek, isOutside, parseDate } from "../internal/date/calendar-date.js";
import type { DateLike } from "../internal/date/date-like.js";
import { formatDate, formatDayNumber, weekInfoOf } from "../internal/date/format-date.js";
import { isOnInteractive } from "../internal/interactive-content.js";
import { cancelItemClick, isFromPopup } from "../internal/popup-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { availability, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { CalendarBusyContext, useCalendarContext, useCalendarState } from "./calendar-context.js";
import type { CalendarSnapshot } from "./calendar-context.js";
import type { CalendarDayEntry } from "./calendar-focus.js";

/** State of `Calendar.Day`. */
export interface CalendarDayState {
  /** The day. */
  readonly date: Temporal.PlainDate;
  /** It is the chosen day, optimistic. */
  readonly selected: boolean;
  /** The value action is in flight and this day is being chosen, or replaced. */
  readonly pending: boolean;
  /** Its `disabled` prop, the Root's, or outside `min` and `max`. */
  readonly disabled: boolean;
  /** Its data is loading: shown and focusable, not picked. */
  readonly busy: boolean;
  /** It is today. */
  readonly today: boolean;
}

/**
 * Props of `Calendar.Day`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarDayProps extends Omit<
  ComponentPropsWithRef<"td">,
  | "tabIndex"
  | "aria-selected"
  | "aria-current"
  | "aria-disabled"
  | "onClick"
  | "className"
  | "style"
  | "children"
> {
  /** The day this cell stands for: what `Calendar.Days` calls its function with. */
  date: DateLike;
  /**
   * Shown and focusable, never picked (`aria-disabled`).
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * As `disabled`, because the day's data is loading (`data-busy`).
   *
   * @defaultValue that of the enclosing `Calendar.Days`
   */
  busy?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CalendarDayState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CalendarDayState>;
  /**
   * Content, or a function of the part's state.
   *
   * @defaultValue the day's number
   */
  children?: StateValue<ReactNode, CalendarDayState>;
  /** Replace the default `<td>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"td">, CalendarDayState>;
}

const SELECTED = 1;
const PENDING = 2;
const ROOT_DISABLED = 4;
const OUTSIDE = 8;
const TODAY = 16;

/** A day's state, packed into one primitive (collection.md 17.11 rule 4). */
function dayState(s: CalendarSnapshot, date: string): number {
  const selected = s.value === date;
  return (
    (selected ? SELECTED : 0) |
    (s.pending && selected !== (s.committed === date) ? PENDING : 0) |
    (s.disabled ? ROOT_DISABLED : 0) |
    (isOutside(date, s.min, s.max) ? OUTSIDE : 0) |
    (s.today === date ? TODAY : 0)
  );
}

/**
 * One day: `<td tabindex="-1">`, a `gridcell` (design/components/calendar.md 1, 8). It takes real
 * focus; a click (not on a link, a button or an input in it), Enter or Space picks it. Its name is the full date. The chosen day has
 * `aria-selected="true"`, today `aria-current="date"`; a disabled or busy day is `aria-disabled`
 * and still takes focus.
 *
 * Owned keys (conventions 1.2): `tabIndex`, `aria-selected`, `aria-current`, `aria-disabled`,
 * `onClick`, `data-selected`, `data-today`, `data-weekend`, `data-pending`, `data-disabled`,
 * `data-busy`. Default the consumer's replaces: `aria-label`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarDay({
  date: dateProp,
  disabled: disabledProp = false,
  busy: busyProp,
  className,
  style,
  children,
  render,
  ...rest
}: CalendarDayProps) {
  const ctx = useCalendarContext("Calendar.Day");
  const date = parseDate(dateProp, "Calendar.Day date");
  const daysBusy = use(CalendarBusyContext);
  const busy = busyProp ?? daysBusy;
  const bits = useCalendarState(ctx, dayState, date);
  const locale = useCalendarState(ctx, (s) => s.locale);
  const selected = (bits & SELECTED) !== 0;
  const pending = (bits & PENDING) !== 0;
  const today = (bits & TODAY) !== 0;
  const avail = availability(rest, render, {
    disabled: disabledProp || (bits & (ROOT_DISABLED | OUTSIDE)) !== 0,
  });
  const { disabled } = avail;
  const unavailable = avail.unavailable || busy;

  const elementRef = useRef<HTMLElement | null>(null);
  const ref = useCallback((element: HTMLElement) => {
    elementRef.current = element;
    return () => {
      if (elementRef.current === element) elementRef.current = null;
    };
  }, []);
  const { register } = ctx.focus;
  const entryRef = useRef<CalendarDayEntry | null>(null);
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    const entry: CalendarDayEntry = { element, unavailable: false };
    entryRef.current = entry;
    return register(date, entry);
  }, [register, date]);
  // Written without a new registration, which would move focus (17.5).
  useLayoutEffect(() => {
    if (entryRef.current !== null) entryRef.current.unavailable = unavailable;
  });

  const state: CalendarDayState = {
    date: ctx.objects.date(date),
    selected,
    pending,
    disabled,
    busy,
    today,
  };
  return useRender<ComponentPropsWithRef<"td">, CalendarDayState>({
    defaultElement: "td",
    render,
    state,
    className,
    style,
    children: children ?? formatDayNumber(date, locale),
    props: { "aria-label": formatDate(date, locale, { dateStyle: "full" }), ...rest },
    libraryProps: {
      tabIndex: -1,
      "aria-selected": selected ? true : undefined,
      "aria-current": today ? "date" : undefined,
      "aria-disabled": unavailable ? true : undefined,
      onClick: (event: MouseEvent<HTMLTableCellElement>) => {
        const { currentTarget: element, nativeEvent } = event;
        if (event.defaultPrevented || isFromPopup(element, nativeEvent)) return;
        if (isOnInteractive(element, nativeEvent)) return;
        ctx.pick(date, event.nativeEvent);
      },
      "data-selected": dataAttr(selected),
      "data-today": dataAttr(today),
      "data-weekend": dataAttr(weekInfoOf(locale).weekend.includes(dayOfWeek(date))),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-busy": dataAttr(busy),
    } satisfies ComponentPropsWithRef<"td"> & DataAttributes,
    ref,
    unavailable: unavailable && cancelItemClick,
  });
}

CalendarDay.displayName = "CalendarDay";
