"use client";
import { useCallback } from "react";
import type { ComponentPropsWithRef, CSSProperties, KeyboardEvent, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import { weekdayDates } from "../internal/date/calendar-date.js";
import { formatDate } from "../internal/date/format-date.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useNameWarning } from "../internal/use-name-warning.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useCalendarContext, useCalendarState } from "./calendar-context.js";
import { CalendarMonth } from "./calendar-month.js";
import { listenOver } from "./calendar-range.js";

const isDev = process.env.NODE_ENV !== "production";

// --- Grid ----------------------------------------------------------------------------------------

/** State of `Calendar.Grid`. */
export interface CalendarGridState {
  /** Days that are loading show, or the month is not known yet (`aria-busy`). */
  readonly busy: boolean;
  /** A `valueChangeAction` is in flight. */
  readonly pending: boolean;
  /** The Root's `disabled`. */
  readonly disabled: boolean;
  /** The Root's `readOnly`. */
  readonly readOnly: boolean;
}

/**
 * Props of `Calendar.Grid`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarGridProps extends Omit<
  ComponentPropsWithRef<"table">,
  | "role"
  | "tabIndex"
  | "aria-busy"
  | "aria-disabled"
  | "aria-readonly"
  | "onKeyDown"
  | "className"
  | "style"
  | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CalendarGridState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CalendarGridState>;
  /**
   * The `Weekdays` and the `Month`, or a function of the part's state.
   *
   * @defaultValue `<Calendar.Weekdays />` and `<Calendar.Month />`
   */
  children?: StateValue<ReactNode, CalendarGridState>;
  /** Replace the default `<table>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"table">, CalendarGridState>;
}

/**
 * The days of the month: `<table role="grid" tabindex="0">`, the one Tab stop of the days and the
 * owner of the date grid's keys (design/components/calendar.md 5). Focus that arrives on it goes
 * on to a day: the one that last had it, else the chosen day, else today, else the first that can
 * be picked.
 *
 * Owned keys (conventions 1.2): `role`, `tabIndex`, `aria-labelledby` (token-merged, while a
 * Heading is mounted), `aria-multiselectable` (ranges), `aria-busy`, `aria-disabled`, `aria-readonly`, `onKeyDown`, `data-pending`,
 * `data-disabled`, `data-readonly`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarGrid({ className, style, children, render, ...rest }: CalendarGridProps) {
  const ctx = useCalendarContext("Calendar.Grid");
  const { store, focus, headingId, keyDown } = ctx;
  const busy = useCollectionStore(store, (s) => s.busy);
  const hasHeading = useCollectionStore(store, (s) => s.hasHeading);
  const pending = useCalendarState(ctx, (s) => s.pending);
  const disabled = useCalendarState(ctx, (s) => s.disabled);
  const readOnly = useCalendarState(ctx, (s) => s.readOnly);
  const checkName = useNameWarning(
    isDev &&
      "Calendar.Grid: the days have no accessible name. Render a Calendar.Heading, or give the " +
        "Grid an `aria-label` / `aria-labelledby`.",
    { resolveIds: true },
  );
  const { attach } = focus;
  const { isRange, moveOver, enterGrid } = ctx;
  const ref = useCallback(
    (element: HTMLElement) => {
      checkName?.(element);
      const detach = attach(element);
      const stop = isRange ? listenOver(element, focus, moveOver, enterGrid) : undefined;
      return () => {
        detach();
        stop?.();
      };
    },
    [attach, checkName, focus, isRange, moveOver, enterGrid],
  );
  const state: CalendarGridState = { busy, pending, disabled, readOnly };
  return useRender<ComponentPropsWithRef<"table">, CalendarGridState>({
    defaultElement: "table",
    render,
    state,
    className,
    style,
    children: children ?? DEFAULT_CHILDREN,
    props: rest,
    libraryProps: {
      role: "grid",
      // A constant: the library writes `-1` through the DOM while a day has focus (17.4).
      tabIndex: 0,
      ...(hasHeading && { "aria-labelledby": headingId }),
      "aria-multiselectable": isRange ? true : undefined,
      "aria-busy": busy ? true : undefined,
      "aria-disabled": disabled ? true : undefined,
      "aria-readonly": readOnly ? true : undefined,
      onKeyDown: (event: KeyboardEvent<HTMLTableElement>) => keyDown(event.nativeEvent),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-readonly": dataAttr(readOnly),
    } satisfies ComponentPropsWithRef<"table"> & DataAttributes,
    ref,
  });
}

CalendarGrid.displayName = "CalendarGrid";

// --- Weekdays ------------------------------------------------------------------------------------

/** State of `Calendar.Weekdays` (none of its own). */
export type CalendarWeekdaysState = Record<string, never>;
const NO_STATE: CalendarWeekdaysState = {};

/**
 * Props of `Calendar.Weekdays`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarWeekdaysProps extends Omit<
  ComponentPropsWithRef<"thead">,
  "className" | "style" | "children"
> {
  /**
   * The length of the names. The whole name is in `abbr` in any case.
   *
   * @defaultValue `"short"`
   */
  format?: "narrow" | "short" | "long";
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CalendarWeekdaysState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CalendarWeekdaysState>;
  /** Replace the default `<thead>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"thead">, CalendarWeekdaysState>;
}

/**
 * The names of the weekdays: `<thead>` with a row of `<th scope="col" abbr>`
 * (design/components/calendar.md 1), in the Root's `locale`, from its first day of the week.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarWeekdays({
  format = "short",
  className,
  style,
  render,
  ...rest
}: CalendarWeekdaysProps) {
  const ctx = useCalendarContext("Calendar.Weekdays");
  const locale = useCalendarState(ctx, (s) => s.locale);
  const weekStartsOn = useCalendarState(ctx, (s) => s.weekStartsOn);
  return useRender<ComponentPropsWithRef<"thead">, CalendarWeekdaysState>({
    defaultElement: "thead",
    render,
    state: NO_STATE,
    className,
    style,
    children: (
      <tr>
        {weekdayDates(weekStartsOn).map((date) => (
          <th key={date} scope="col" abbr={formatDate(date, locale, { weekday: "long" })}>
            {formatDate(date, locale, { weekday: format })}
          </th>
        ))}
      </tr>
    ),
    props: rest,
  });
}

CalendarWeekdays.displayName = "CalendarWeekdays";

const DEFAULT_CHILDREN = (
  <>
    <CalendarWeekdays />
    <CalendarMonth />
  </>
);
