// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import { CalendarDay } from "./calendar-day.js";
import { CalendarGrid, CalendarWeekdays } from "./calendar-grid.js";
import { CalendarHeading } from "./calendar-heading.js";
import { CalendarNext, CalendarPrevious } from "./calendar-month-button.js";
import { CalendarDays, CalendarMonth } from "./calendar-month.js";
import { CalendarRoot } from "./calendar-root.js";

/**
 * One month of days from which the user picks one, or a range (`selectionMode="range"`): `Root` (`div[role=group]`) > `Previous`,
 * `Heading` (a live region), `Next`, `Grid` (`table[role=grid][tabindex=0]`, the one Tab stop) >
 * `Weekdays` (`thead`), `Month` (`tbody`, a Suspense boundary) > `Days` (`tr`s) > `Day`
 * (`td[tabindex=-1]`, real focus). Dates are `Temporal.PlainDate` values, or ISO strings in props.
 * A pick is a transition with an optimistic choice; the shown month is urgent, and days whose data
 * loads show busy meanwhile.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export const Calendar = {
  Root: CalendarRoot,
  Heading: CalendarHeading,
  Previous: CalendarPrevious,
  Next: CalendarNext,
  Grid: CalendarGrid,
  Weekdays: CalendarWeekdays,
  Month: CalendarMonth,
  Days: CalendarDays,
  Day: CalendarDay,
} as const;

export type {
  CalendarRangeValueChangeDetails,
  CalendarRootProps,
  CalendarRootRangeProps,
  CalendarRootRangeState,
  CalendarRootSingleProps,
  CalendarRootState,
  CalendarValueChangeDetails,
  CalendarMonthChangeDetails,
} from "./calendar-root.js";
export type { CalendarHeadingProps, CalendarHeadingState } from "./calendar-heading.js";
export type {
  CalendarPreviousProps,
  CalendarPreviousState,
  CalendarNextProps,
  CalendarNextState,
} from "./calendar-month-button.js";
export type {
  CalendarGridProps,
  CalendarGridState,
  CalendarWeekdaysProps,
  CalendarWeekdaysState,
} from "./calendar-grid.js";
export type {
  CalendarDaysProps,
  CalendarMonthProps,
  CalendarMonthState,
} from "./calendar-month.js";
export type { CalendarDayProps, CalendarDayState } from "./calendar-day.js";
