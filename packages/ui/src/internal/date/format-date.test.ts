import { describe, expect, test } from "vitest";
import { hasTemporal } from "../../__tests__/temporal.js";
import { formatDate, formatDayNumber, weekInfoOf } from "./format-date.js";

describe.runIf(hasTemporal)("format-date", () => {
  test("long dates are right where Node formats a Temporal object wrongly", () => {
    expect(formatDate("2026-09-05", "ja-JP", { dateStyle: "long" })).toBe("2026年9月5日");
    expect(formatDate("2026-09-05", "zh-CN", { dateStyle: "long" })).toBe("2026年9月5日");
    expect(formatDate("2027-01-15", "en-US", { dateStyle: "full" })).toBe(
      "Friday, January 15, 2027",
    );
  });

  test("always the Gregorian calendar and the day itself", () => {
    expect(formatDate("2027-01-01", "th-TH", { month: "long", year: "numeric" })).toContain("2027");
    expect(
      formatDate("2027-01-15", "en-US", { dateStyle: "short", timeZone: "Pacific/Auckland" }),
    ).toBe("1/15/27");
    // `Date.UTC` would read the year as 1950.
    expect(formatDate("0050-01-15", "en-US", { year: "numeric" })).toMatch(/^50/);
  });

  test("the day's number has the locale's digits and no word", () => {
    expect(formatDayNumber("2027-01-15", "ja")).toBe("15");
    expect(formatDayNumber("2027-01-15", "ar-EG")).toBe("١٥");
  });

  test("the locale's week", () => {
    expect(weekInfoOf("en-US").firstDay).toBe(7);
    expect(weekInfoOf(["de-DE", "en-US"]).firstDay).toBe(1);
    expect(weekInfoOf("ar-EG").firstDay).toBe(6);
  });
});
