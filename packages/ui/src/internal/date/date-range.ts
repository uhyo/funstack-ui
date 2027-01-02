// A range of days as one string, `"2027-01-10/2027-01-14"` (design/dates.md 18.2 rule 4). No directive:
// pure functions.
import { adviseOnce } from "../dev-warn.js";
import { compareDates, parseDate } from "./calendar-date.js";
import type { DateRangeLike } from "./date-like.js";

const isDev = process.env.NODE_ENV !== "production";

/** Two days in any order as a range. */
export function joinRange(a: string, b: string): string {
  return compareDates(a, b) <= 0 ? `${a}/${b}` : `${b}/${a}`;
}

/** The two ends of a value: a range, or a day, which is both. */
export function endsOf(value: string): readonly [start: string, end: string] {
  const [start, end] = value.split("/") as [string, string?];
  return [start, end ?? start];
}

/** A range prop. `undefined` (not given) stays itself: it decides controlled or not. */
export function parseRange(
  value: DateRangeLike | null | undefined,
  name: string,
): string | null | undefined {
  if (value === undefined || value === null) return value;
  const first = parseDate(value.start, `${name}.start`);
  const last = parseDate(value.end, `${name}.end`);
  if (isDev && compareDates(first, last) > 0) {
    adviseOnce(
      `${name}:order`,
      `${name}: \`start\` (${first}) is after \`end\` (${last}); the two are swapped.`,
    );
  }
  return joinRange(first, last);
}
