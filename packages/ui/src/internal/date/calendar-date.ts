// The date arithmetic of the date components (design/dates.md 18.1, 18.2, 18.4): the only module
// that computes with `Temporal`. No directive: pure functions (conventions 7.1).
//
// Inside the library a day is its ISO string ("2027-01-15") and a month is "2027-01" (18.2 rule
// 4); these functions take and return those. Temporal objects exist at the edges only.
import type { DateLike, DateRange, MonthLike } from "./date-like.js";

/** The one calendar there is (18.4). The functions read its months and weeks, never `12` or `7`. */
const CALENDAR = "iso8601";

/**
 * The runtime's `Temporal`, read at each use and never at module scope (18.1 rule 3): importing the
 * library works without it, and a polyfill the app installed as the global is the one used.
 */
function temporal(): typeof Temporal {
  return (globalThis as { Temporal?: typeof Temporal }).Temporal!;
}

/** Throws, in production too, where the runtime has no `Temporal` (18.1 rule 4). */
export function requireTemporal(component: string): void {
  if (temporal() !== undefined) return;
  throw new Error(
    `${component} needs \`Temporal\`, which this runtime does not have. On a server, use ` +
      "Node.js 26 or later; anywhere else, or on an older server, install a global Temporal " +
      "polyfill before rendering.",
  );
}

/** What a prop that does not parse is told. */
const DATE = 'a date. Pass a Temporal.PlainDate or its ISO string ("2027-01-15")';
const MONTH = 'a month. Pass a Temporal.PlainYearMonth or its ISO string ("2027-01")';

/** An object goes through its string: right for another Temporal implementation's too (18.2 rule 2). */
function parse(value: unknown, prop: string, kind: string, from: (text: string) => string): string {
  try {
    return from(String(value));
  } catch (cause) {
    const shown = typeof value === "string" ? `"${value}"` : `This ${typeof value}`;
    throw new RangeError(`${prop}: ${shown} is not ${kind}.`, { cause });
  }
}

/** A date prop's day as its ISO string; `prop` (`"Calendar.Root value"`) is for the error. */
export function parseDate(value: DateLike, prop: string): string {
  return parse(value, prop, DATE, (text) =>
    temporal().PlainDate.from(text).withCalendar(CALENDAR).toString(),
  );
}

/**
 * A month prop's month as its ISO string. A day's string gives its month; a month of another
 * calendar gives the ISO month its first day is in.
 */
export function parseMonth(value: MonthLike, prop: string): string {
  return parse(value, prop, MONTH, (text) => {
    const month = temporal().PlainYearMonth.from(text);
    return month.calendarId === CALENDAR
      ? month.toString()
      : month.toPlainDate({ day: 1 }).withCalendar(CALENDAR).toPlainYearMonth().toString();
  });
}

export function toPlainDate(date: string): Temporal.PlainDate {
  return temporal().PlainDate.from(date);
}

export function toPlainYearMonth(month: string): Temporal.PlainYearMonth {
  return temporal().PlainYearMonth.from(month);
}

/** The month `date` is in. */
export function monthOf(date: string): string {
  return toPlainDate(date).toPlainYearMonth().toString();
}

/** Below zero, zero or above zero; not an order of strings (a year beyond 9999 has a sign). */
export function compareDates(a: string, b: string): number {
  // Years of four digits: the order of the strings. Every day on screen compares at each move of a range.
  if (a.length === 10 && b.length === 10) return a < b ? -1 : a > b ? 1 : 0;
  return a === b ? 0 : temporal().PlainDate.compare(toPlainDate(a), toPlainDate(b));
}

/** Temporal's range ends somewhere (the year 275760): a move beyond it is no move. */
function inRange<T>(compute: () => T): T | null {
  try {
    return compute();
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** `date` moved by days or weeks, `null` beyond the dates there are. */
export function addToDate(
  date: string,
  amount: { readonly days?: number; readonly weeks?: number },
): string | null {
  return inRange(() => toPlainDate(date).add(amount).toString());
}

/** `month` moved by months or years; `null` when not every day of it is a date. */
export function addToMonth(
  month: string,
  amount: { readonly months?: number; readonly years?: number },
): string | null {
  return inRange(() => {
    const target = toPlainYearMonth(month).add(amount);
    target.toPlainDate({ day: 1 }).toZonedDateTime("UTC");
    target.toPlainDate({ day: target.daysInMonth });
    return target.toString();
  });
}

/** Every day of `date`'s month is a date: not so at the two ends of Temporal's range. */
export function isInWholeMonth(date: string): boolean {
  return addToMonth(monthOf(date), { months: 0 }) !== null;
}

/** The day number of `date` in its month. */
export function dayOfMonth(date: string): number {
  return toPlainDate(date).day;
}

/** The day `day` of `month`, or the month's last day where it has no such day. */
export function dayInMonth(month: string, day: number): string {
  const target = toPlainYearMonth(month);
  return target.toPlainDate({ day: Math.min(day, target.daysInMonth) }).toString();
}

/** How many days `date` is after the first day of its week. */
function daysIntoWeek(date: Temporal.PlainDate, weekStartsOn: number): number {
  return (date.dayOfWeek - weekStartsOn + date.daysInWeek) % date.daysInWeek;
}

/** The first and the last day of the week `date` is in. */
export function weekOf(
  date: string,
  weekStartsOn: number,
): { readonly first: string | null; readonly last: string | null } {
  const day = toPlainDate(date);
  const into = daysIntoWeek(day, weekStartsOn);
  return {
    first: addToDate(date, { days: -into }),
    last: addToDate(date, { days: day.daysInWeek - 1 - into }),
  };
}

/** The weeks of `month`: rows of a whole week each, `null` for the days of its neighbours. */
export function weeksOfMonth(
  month: string,
  weekStartsOn: number,
): readonly (readonly (string | null)[])[] {
  const { daysInMonth } = toPlainYearMonth(month);
  const first = toPlainDate(dayInMonth(month, 1));
  const cells: (string | null)[] = Array.from(
    { length: daysIntoWeek(first, weekStartsOn) },
    () => null,
  );
  for (let day = 0; day < daysInMonth; day++) cells.push(first.add({ days: day }).toString());
  while (cells.length % first.daysInWeek !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += first.daysInWeek) {
    weeks.push(cells.slice(i, i + first.daysInWeek));
  }
  return weeks;
}

/** One day of each weekday, in the order of a week that starts on `weekStartsOn`. */
export function weekdayDates(weekStartsOn: number): readonly string[] {
  // Any week does; 2024-01-01 is a Monday (1).
  const monday = temporal().PlainDate.from({ year: 2024, month: 1, day: 1, calendar: CALENDAR });
  return Array.from({ length: monday.daysInWeek }, (_, i) =>
    monday.add({ days: weekStartsOn - 1 + i }).toString(),
  );
}

/** `1` (Monday) to `7` (Sunday). */
export function dayOfWeek(date: string): number {
  return toPlainDate(date).dayOfWeek;
}

/** `date` is before `min` or after `max` (`null`: no limit). */
export function isOutside(date: string, min: string | null, max: string | null): boolean {
  return (
    (min !== null && compareDates(date, min) < 0) || (max !== null && compareDates(date, max) > 0)
  );
}

/** No day of `month` is within `min` and `max`. */
export function isMonthOutside(month: string, min: string | null, max: string | null): boolean {
  const first = dayInMonth(month, 1);
  const last = dayInMonth(month, Number.POSITIVE_INFINITY);
  return (
    (min !== null && compareDates(last, min) < 0) || (max !== null && compareDates(first, max) > 0)
  );
}

/** `date`, or the limit it is beyond. */
export function clampDate(date: string, min: string | null, max: string | null): string {
  if (min !== null && compareDates(date, min) < 0) return min;
  if (max !== null && compareDates(date, max) > 0) return max;
  return date;
}

/** Today in the runtime's time zone. Never during a server render (18.6). */
export function systemToday(): string {
  return temporal().Now.plainDateISO().toString();
}

/**
 * The Temporal objects a Root gives out, one per ISO string (18.3 rule 2): the same day is the same
 * object, so a memoised child that receives one does not render again for an equal day.
 */
export interface DateObjects {
  readonly date: (iso: string) => Temporal.PlainDate;
  readonly month: (iso: string) => Temporal.PlainYearMonth;
  /** Of `"2027-01-10/2027-01-14"` (18.2 rule 4). */
  readonly range: (iso: string) => DateRange;
}

export function createDateObjects(): DateObjects {
  const dates = new Map<string, Temporal.PlainDate>();
  const months = new Map<string, Temporal.PlainYearMonth>();
  const ranges = new Map<string, DateRange>();
  const keep = <T>(map: Map<string, T>, iso: string, make: (iso: string) => T): T => {
    let object = map.get(iso);
    if (object === undefined) {
      object = make(iso);
      map.set(iso, object);
    }
    return object;
  };
  const date = (iso: string): Temporal.PlainDate => keep(dates, iso, toPlainDate);
  return {
    date,
    month: (iso) => keep(months, iso, toPlainYearMonth),
    range: (iso) =>
      keep(ranges, iso, (text) => {
        const [start, end] = text.split("/") as [string, string];
        return { start: date(start), end: date(end) };
      }),
  };
}
