import { describe, expect, test } from "vitest";
import { hasTemporal } from "../../__tests__/temporal.js";
import {
  addToDate,
  addToMonth,
  clampDate,
  compareDates,
  createDateObjects,
  dayInMonth,
  isInWholeMonth,
  isMonthOutside,
  isOutside,
  monthOf,
  parseDate,
  parseMonth,
  requireTemporal,
  weekdayDates,
  weekOf,
  weeksOfMonth,
} from "./calendar-date.js";

test("a runtime without Temporal is told what to do", () => {
  const scope = globalThis as { Temporal?: unknown };
  const descriptor = Object.getOwnPropertyDescriptor(scope, "Temporal");
  if (descriptor !== undefined) delete scope.Temporal;
  try {
    expect(() => requireTemporal("Calendar.Root")).toThrow(/Calendar\.Root needs `Temporal`.*26/);
  } finally {
    if (descriptor !== undefined) Object.defineProperty(scope, "Temporal", descriptor);
  }
});

describe.runIf(hasTemporal)("calendar-date", () => {
  test("parses a string, an object, another calendar and a foreign object", () => {
    expect(parseDate("2027-01-15", "x")).toBe("2027-01-15");
    expect(parseDate(Temporal.PlainDate.from("2027-01-15"), "x")).toBe("2027-01-15");
    expect(parseDate(Temporal.PlainDate.from("2027-01-15").withCalendar("hebrew"), "x")).toBe(
      "2027-01-15",
    );
    // A polyfill's object is read through its string, never as a property bag.
    const foreign = { year: 5787, toString: () => "2027-01-15[u-ca=hebrew]" };
    expect(parseDate(foreign as unknown as Temporal.PlainDate, "x")).toBe("2027-01-15");
    expect(parseMonth("2027-01", "x")).toBe("2027-01");
    expect(parseMonth(Temporal.PlainYearMonth.from("2027-01"), "x")).toBe("2027-01");
    expect(parseMonth("2027-01-15", "x")).toBe("2027-01");
  });

  test("a value that is no date throws with the prop's name", () => {
    expect(() => parseDate("2027-02-30", "Calendar.Root value")).toThrow(RangeError);
    expect(() => parseDate("15.1.2027", "Calendar.Root value")).toThrow(
      'Calendar.Root value: "15.1.2027" is not a date',
    );
    expect(() => parseDate(new Date(0) as unknown as string, "x")).toThrow(RangeError);
    expect(() => parseMonth("January", "Calendar.Root month")).toThrow(
      'Calendar.Root month: "January" is not a month',
    );
  });

  test("month ends and leap years", () => {
    expect(addToMonth("2026-12", { months: 1 })).toBe("2027-01");
    expect(dayInMonth("2027-02", 31)).toBe("2027-02-28");
    expect(dayInMonth("2028-02", 31)).toBe("2028-02-29");
    expect(dayInMonth("2100-02", 29)).toBe("2100-02-28");
    expect(addToDate("2028-02-28", { days: 1 })).toBe("2028-02-29");
    expect(monthOf("2028-02-29")).toBe("2028-02");
  });

  test("the end of the dates there are", () => {
    expect(addToDate("+275760-09-13", { days: 1 })).toBeNull();
    expect(addToMonth("+275760-08", { months: 1 })).toBeNull();
    expect(addToMonth("-271821-05", { months: -1 })).toBeNull();
    expect(addToMonth("+275760-07", { months: 1 })).toBe("+275760-08");
    expect(isInWholeMonth("+275760-08-31")).toBe(true);
    expect(isInWholeMonth("+275760-09-01")).toBe(false);
    expect(isInWholeMonth("-271821-04-30")).toBe(false);
    expect(isInWholeMonth("-271821-05-01")).toBe(true);
  });

  test("order and limits", () => {
    expect(compareDates("2027-01-15", "2027-01-15")).toBe(0);
    // Not an order of strings.
    expect(compareDates("+010000-01-01", "9999-12-31")).toBeGreaterThan(0);
    expect(isOutside("2027-01-09", "2027-01-10", null)).toBe(true);
    expect(isOutside("2027-01-10", "2027-01-10", "2027-01-10")).toBe(false);
    expect(isMonthOutside("2027-01", "2027-01-31", null)).toBe(false);
    expect(isMonthOutside("2027-01", "2027-02-01", null)).toBe(true);
    expect(isMonthOutside("2027-03", null, "2027-02-28")).toBe(true);
    expect(clampDate("2027-01-01", "2027-01-10", "2027-01-20")).toBe("2027-01-10");
    expect(clampDate("2027-02-01", "2027-01-10", "2027-01-20")).toBe("2027-01-20");
  });

  test("the weeks of a month", () => {
    // January 2027 begins on a Friday.
    const sunday = weeksOfMonth("2027-01", 7);
    expect(sunday).toHaveLength(6);
    expect(sunday[0]).toEqual([null, null, null, null, null, "2027-01-01", "2027-01-02"]);
    expect(sunday[5]).toEqual(["2027-01-31", null, null, null, null, null, null]);
    expect(weeksOfMonth("2027-01", 1)).toHaveLength(5);
    // February 2027 is four whole weeks from Monday.
    expect(weeksOfMonth("2027-02", 1).flat()).not.toContain(null);
    expect(weekOf("2027-01-15", 1)).toEqual({ first: "2027-01-11", last: "2027-01-17" });
    expect(weekOf("2027-01-15", 6)).toEqual({ first: "2027-01-09", last: "2027-01-15" });
    expect(weekdayDates(7).map((d) => Temporal.PlainDate.from(d).dayOfWeek)).toEqual([
      7, 1, 2, 3, 4, 5, 6,
    ]);
  });

  test("the same day is the same object", () => {
    const objects = createDateObjects();
    expect(objects.date("2027-01-15")).toBe(objects.date("2027-01-15"));
    expect(objects.month("2027-01")).toBe(objects.month("2027-01"));
  });
});
