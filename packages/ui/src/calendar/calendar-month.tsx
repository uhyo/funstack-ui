"use client";
import { Fragment, Suspense, use, useLayoutEffect, useMemo } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  ReactElement,
  ReactNode,
  ViewTransitionClass,
} from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { weeksOfMonth } from "../internal/date/calendar-date.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import {
  CalendarBusyContext,
  CalendarMonthScopeContext,
  CalendarShownMonthContext,
  useCalendarContext,
  useCalendarState,
} from "./calendar-context.js";
import { CalendarDay } from "./calendar-day.js";

// --- Days ----------------------------------------------------------------------------------------

/**
 * Props of `Calendar.Days`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarDaysProps {
  /**
   * Called for each day of the month; returns its `Calendar.Day`.
   *
   * @defaultValue `(date) => <Calendar.Day date={date} />`
   */
  children?: (date: Temporal.PlainDate) => ReactElement;
  /**
   * Every day is busy: shown and focusable, not picked (`aria-disabled`, `data-busy`), and the
   * Grid is `aria-busy`. For a `fallback` of `Calendar.Month`.
   *
   * @defaultValue `false`
   */
  busy?: boolean;
}

const plainDay = (date: Temporal.PlainDate): ReactElement => <CalendarDay date={date} />;

/**
 * The weeks of the month it is in: one `<tr>` per week, with a `Calendar.Day` for each day and an
 * empty `<td>` for the days of the neighbouring months (design/components/calendar.md 1).
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarDays({ children = plainDay, busy = false }: CalendarDaysProps) {
  const ctx = useCalendarContext("Calendar.Days");
  const month = use(CalendarMonthScopeContext);
  if (month === null) {
    throw new Error("Calendar.Days must be rendered inside a Calendar.Month.");
  }
  const { focus, objects, registerBusy } = ctx;
  const weekStartsOn = useCalendarState(ctx, (s) => s.weekStartsOn);
  const weeks = useMemo(() => weeksOfMonth(month, weekStartsOn), [month, weekStartsOn]);
  useLayoutEffect(() => (busy ? registerBusy() : undefined), [busy, registerBusy]);
  // Its days are registered by now.
  useLayoutEffect(() => focus.settle());
  return (
    <CalendarBusyContext value={busy}>
      {weeks.map((week) => (
        <tr key={week.find((date) => date !== null)}>
          {week.map((date, i) =>
            date === null ? (
              <td key={i} />
            ) : (
              <Fragment key={date}>{children(objects.date(date))}</Fragment>
            ),
          )}
        </tr>
      ))}
    </CalendarBusyContext>
  );
}

CalendarDays.displayName = "CalendarDays";

// --- Month ---------------------------------------------------------------------------------------

/** State of `Calendar.Month`. */
export interface CalendarMonthState {
  /** The month whose days the element shows. */
  readonly month: Temporal.PlainYearMonth;
}

/**
 * Props of `Calendar.Month`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarMonthProps extends Omit<
  ComponentPropsWithRef<"tbody">,
  "hidden" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CalendarMonthState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CalendarMonthState>;
  /**
   * The `Calendar.Days`, or a function of the month that renders them. A component in it that loads
   * the month's data suspends (`use`), with no `<Suspense>` of yours: busy days show meanwhile.
   *
   * @defaultValue `<Calendar.Days />`
   */
  children?: StateValue<ReactNode, CalendarMonthState>;
  /**
   * What shows while the month's data loads, for days that have content of their own.
   *
   * @defaultValue `<Calendar.Days busy />`
   */
  fallback?: ReactNode;
  /**
   * View Transition of the month change: `"auto"`, `"none"`, a class, or a map from transition type
   * to class. Types: `fsui-calendar`, `fsui-calendar-next`, `fsui-calendar-prev`. Static for the
   * part's lifetime. With it, each month of a repeated PageDown waits for the animation before it.
   */
  transition?: ViewTransitionClass;
  /** Replace the default `<tbody>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"tbody">, CalendarMonthState>;
}

const PLAIN_DAYS = <CalendarDays />;
const BUSY_DAYS = <CalendarDays busy />;

/** The function form, called inside the boundary. */
function MonthContent({
  month,
  children,
}: {
  readonly month: Temporal.PlainYearMonth;
  readonly children: StateValue<ReactNode, CalendarMonthState>;
}): ReactNode {
  return typeof children === "function" ? children({ month }) : children;
}

/**
 * The region of one month, `<tbody>`, and a Suspense boundary (design/components/calendar.md 3).
 * Its content renders from the deferred month. While that loads, a second `<tbody>` next to it
 * shows the days of the month that was asked for, busy, and this one is `hidden`; the commit that
 * brings the loaded days swaps them back.
 *
 * Owned key (conventions 1.2): `hidden`. `ref` and `id` are the loaded days' element's.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarMonth(props: CalendarMonthProps) {
  const ctx = useCalendarContext("Calendar.Month");
  const shown = use(CalendarShownMonthContext);
  const asked = useCollectionStore(ctx.store, (s) => (s.covering ? s.month : null));
  const covered = asked !== null && asked !== shown;
  const { focus } = ctx;
  // After the days' own effects: the month on screen changed, also without a new day.
  useLayoutEffect(() => focus.settle(), [focus, shown, asked, covered]);
  const { children = PLAIN_DAYS, fallback = BUSY_DAYS, transition, ref, id, ...rest } = props;

  // The same element while nothing changed: a boundary that is still dehydrated is not reached
  // when the store renders this part again (collection.md 17.11).
  const content = useMemo(
    () =>
      shown === null ? null : (
        <Suspense
          fallback={<CalendarMonthScopeContext value={shown}>{fallback}</CalendarMonthScopeContext>}
        >
          <CalendarMonthScopeContext value={shown}>
            <MonthContent month={ctx.objects.month(shown)}>{children}</MonthContent>
          </CalendarMonthScopeContext>
        </Suspense>
      ),
    [ctx.objects, shown, children, fallback],
  );
  const node =
    shown === null ? null : (
      <>
        <MonthBody {...rest} ref={ref} id={id} month={ctx.objects.month(shown)} covered={covered}>
          {content}
        </MonthBody>
        {covered && (
          <MonthBody key={asked} {...rest} month={ctx.objects.month(asked)} covered={false}>
            <CalendarMonthScopeContext value={asked}>{fallback}</CalendarMonthScopeContext>
          </MonthBody>
        )}
      </>
    );
  return useTransitionBoundary("Calendar.Month", transition, ctx.instanceType, node, shown);
}

CalendarMonth.displayName = "CalendarMonth";

interface MonthBodyProps extends Omit<CalendarMonthProps, "children" | "fallback" | "transition"> {
  readonly month: Temporal.PlainYearMonth;
  readonly covered: boolean;
  readonly children: ReactNode;
}

function MonthBody({
  month,
  covered,
  className,
  style,
  children,
  render,
  ...rest
}: MonthBodyProps): ReactNode {
  return useRender<ComponentPropsWithRef<"tbody">, CalendarMonthState>({
    defaultElement: "tbody",
    render,
    state: { month },
    className,
    // Author CSS can show a `hidden` element. Never in the server HTML: nothing is covered there.
    style: covered ? HIDDEN : style,
    children,
    props: rest,
    libraryProps: { hidden: covered || undefined },
  });
}

const HIDDEN: CSSProperties = { display: "none" };
