import { describe, expect, it } from "vitest";
import { hasTemporal } from "../../__tests__/temporal.js";
import { dateInputValue } from "./date-input-value.js";
import { formatDate } from "./format-date.js";
import { isReadable, NUMERIC_DATE, readDate } from "./read-date.js";
import type { ReadDateOptions } from "./read-date.js";
import { roundTripFailures, SERVER_TEXTS, textsIn } from "./read-date-round-trip.js";

const NO = undefined;
const SEP = "2026-09-05";
const MAY = "2026-05-09";

describe.runIf(hasTemporal)("readDate (design/components/date-field.md 4)", () => {
  const read = (text: string, locale: string, options: Partial<ReadDateOptions> = {}) =>
    readDate(text, { locale, format: NUMERIC_DATE, today: "2027-01-01", ...options });

  it.each([
    // text, en-US, en-GB, ja-JP
    ["05/09/2026", MAY, SEP, NO],
    ["13/05/2026", NO, "2026-05-13", NO],
    ["5/9/26", MAY, SEP, NO],
    ["26/9/5", NO, NO, SEP],
    ["5/9/65", "1965-05-09", "1965-09-05", NO],
    ["2026-09-05", SEP, SEP, SEP],
    ["2026/9/5", SEP, SEP, SEP],
    ["20260905", SEP, SEP, SEP],
    ["05092026", MAY, SEP, NO],
    ["050926", MAY, SEP, "2005-09-26"],
    ["260905", NO, "2005-09-26", SEP],
    ["5.9.2026", MAY, SEP, NO],
    ["5-9-2026", MAY, SEP, NO],
    [" 5 9 2026 ", MAY, SEP, NO],
    ["２０２６／９／５", SEP, SEP, SEP],
    ["2026年9月5日", SEP, SEP, SEP],
    ["2026년 9월 5일", SEP, SEP, SEP],
    ["令和8年9月5日", NO, NO, NO],
    ["31/02/2026", NO, NO, NO],
    ["29/02/2027", NO, NO, NO],
    ["5 Sep 2026", SEP, SEP, NO],
    ["5 sept. 2026", SEP, SEP, NO],
    ["5 Septem 2026", SEP, SEP, NO],
    ["September 5, 2026", SEP, SEP, NO],
    ["Saturday, September 5, 2026", SEP, SEP, NO],
    ["5 Ma 2026", NO, NO, NO],
    ["5 Ju 2026", NO, NO, NO],
    ["5 May June 2026", NO, NO, NO],
    ["5 septembre 2026", NO, NO, NO],
    ["٥/٩/٢٠٢٦", MAY, SEP, NO],
    ["9/5", NO, NO, NO],
    ["tomorrow", NO, NO, NO],
    ["5/9/202", NO, NO, NO],
    ["5/2026/9", NO, NO, NO],
    ["1/2/3/2026", NO, NO, NO],
    ["-", NO, NO, NO],
    ["", null, null, null],
    ["  ", null, null, null],
  ] as const)("%s", (text, us, gb, jp) => {
    expect([read(text, "en-US"), read(text, "en-GB"), read(text, "ja-JP")]).toEqual([us, gb, jp]);
  });

  it("a word that is a weekday and a month is the weekday beside another month", () => {
    // mar: martes (Tuesday) and marzo.
    expect(read("mar 28 abr 2026", "es-ES")).toBe("2026-04-28");
    expect(read("28 mar 2026", "es-ES")).toBe("2026-03-28");
    expect(read("28 mar abr mayo 2026", "es-ES")).toBe(undefined);
  });

  it("the order is the one of the field's own numeric format", () => {
    const yearLast = { year: "numeric", month: "numeric", day: "numeric", era: "short" } as const;
    expect(formatDate("2026-01-05", "en-CA", yearLast)).toMatch(/2026/);
    expect(read(formatDate("2026-01-05", "en-CA", yearLast), "en-CA", { format: yearLast })).toBe(
      "2026-01-05",
    );
  });

  it("a two-digit year: 80 years back, 19 ahead", () => {
    expect(read("1/2/46", "en-GB")).toBe("2046-02-01");
    expect(read("1/2/47", "en-GB")).toBe("1947-02-01");
    expect(read("1/2/30", "en-GB")).toBe("2030-02-01");
  });

  it("min and max move a two-digit year by a century when only that one is allowed", () => {
    expect(read("1/2/30", "en-GB", { max: "2027-01-01" })).toBe("1930-02-01");
    expect(read("1/2/47", "en-GB", { min: "2027-01-01" })).toBe("2047-02-01");
    // None fits: the plain reading, and the limit says why it is invalid.
    expect(read("1/2/30", "en-GB", { min: "2027-01-01", max: "2028-01-01" })).toBe("2030-02-01");
  });

  it("a year of five or six digits", () => {
    expect(read("5/9/12026", "en-GB")).toBe("+012026-09-05");
    expect(read("5/9/999999", "en-GB")).toBe(undefined);
  });

  it("reads every text it shows, with Node's data", () => {
    expect(roundTripFailures()).toEqual([]);
  });

  it("isReadable: a two-digit year or a missing field is not", () => {
    const readable = (format: Intl.DateTimeFormatOptions, locale = "en-US") =>
      isReadable(locale, format, (date) => formatDate(date, locale, format));
    expect(readable(NUMERIC_DATE)).toBe(true);
    expect(readable({ dateStyle: "long" }, "ja-JP")).toBe(true);
    expect(readable({ dateStyle: "short" })).toBe(false);
    expect(readable({ month: "long", year: "numeric" })).toBe(false);
  });
});

it.runIf(hasTemporal).each(SERVER_TEXTS)(
  "the texts of a DateField in %s, here in Node (read-date.browser.test.ts: the engines)",
  (...texts) => {
    expect(textsIn(texts[0])).toEqual(texts);
  },
);

it("dateInputValue: no sign beyond 9999, nothing for a year the input cannot hold", () => {
  expect(dateInputValue("2027-01-05")).toBe("2027-01-05");
  expect(dateInputValue("0099-01-05")).toBe("0099-01-05");
  expect(dateInputValue("+012027-01-05")).toBe("12027-01-05");
  expect(dateInputValue("0000-01-05")).toBe("");
  expect(dateInputValue("-000001-01-05")).toBe("");
  expect(dateInputValue(null)).toBe("");
});
