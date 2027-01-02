// The public input types of the date components (design/dates.md 18.2). Types only. Apart from
// `internal/types.ts`, so that the declarations of the other components do not name `Temporal`
// (18.7).

/**
 * A day, as every date prop takes it: a `Temporal.PlainDate` or its ISO string (`"2027-01-15"`).
 * React does not serialise Temporal, so a Server Component passes the string.
 */
export type DateLike = Temporal.PlainDate | string;

/** A range of days, both ends included, as the library gives it out: `start` is not after `end`. */
export interface DateRange {
  readonly start: Temporal.PlainDate;
  readonly end: Temporal.PlainDate;
}

/** A range of days, as every range prop takes it. Both ends are in it. */
export interface DateRangeLike {
  readonly start: DateLike;
  readonly end: DateLike;
}

/** A month, as every month prop takes it: a `Temporal.PlainYearMonth` or its ISO string (`"2027-01"`). */
export type MonthLike = Temporal.PlainYearMonth | string;
