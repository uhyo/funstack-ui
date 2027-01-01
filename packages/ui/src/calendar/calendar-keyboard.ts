// The keys of a date grid (design/components/calendar.md 5). Date arithmetic, not the mounted days:
// a move reaches days that are not on screen. No directive: pure functions (conventions 7.1).
import {
  addToDate,
  addToMonth,
  dayInMonth,
  isInWholeMonth,
  monthOf,
  weekOf,
} from "../internal/date/calendar-date.js";

export interface CalendarMoveOptions {
  readonly shiftKey: boolean;
  readonly rtl: boolean;
  readonly weekStartsOn: number;
  /** The day of the month to come back to after a shorter month (31 January, 28 February, 31 March). */
  readonly dayToKeep: number;
}

export interface CalendarMove {
  /** `null`: there is no such day (the end of Temporal's range). */
  readonly date: string | null;
  /** A move by months: the next one starts from the same day of the month. */
  readonly byMonth: boolean;
}

/** The day `key` moves to from `date`, or `null` for a key that is no move. */
export function calendarMove(
  key: string,
  date: string,
  { shiftKey, rtl, weekStartsOn, dayToKeep }: CalendarMoveOptions,
): CalendarMove | null {
  const byDays = (to: string | null): CalendarMove => ({
    date: to !== null && isInWholeMonth(to) ? to : null,
    byMonth: false,
  });
  const byMonths = (step: 1 | -1): CalendarMove => {
    const month = addToMonth(monthOf(date), shiftKey ? { years: step } : { months: step });
    return { date: month === null ? null : dayInMonth(month, dayToKeep), byMonth: true };
  };
  switch (key) {
    case "ArrowLeft":
      return byDays(addToDate(date, { days: rtl ? 1 : -1 }));
    case "ArrowRight":
      return byDays(addToDate(date, { days: rtl ? -1 : 1 }));
    case "ArrowUp":
      return byDays(addToDate(date, { weeks: -1 }));
    case "ArrowDown":
      return byDays(addToDate(date, { weeks: 1 }));
    case "Home":
      return byDays(weekOf(date, weekStartsOn).first);
    case "End":
      return byDays(weekOf(date, weekStartsOn).last);
    case "PageUp":
      return byMonths(-1);
    case "PageDown":
      return byMonths(1);
    default:
      return null;
  }
}
