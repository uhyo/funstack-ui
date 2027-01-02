import { describe, expect, it } from "vitest";
import { hasTemporal } from "../../__tests__/temporal.js";
import { dateInputValue } from "./date-input-value.js";
import { formatDate, formatDateInput } from "./format-date.js";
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

  it("a two-digit year after `max` is a century earlier; nothing moves it forward", () => {
    expect(read("1/2/30", "en-GB", { max: "2027-01-01" })).toBe("1930-02-01");
    // Last year's number in January, with a `min` of today: the day that was written, and its error.
    expect(read("15/12/26", "en-GB")).toBe("2026-12-15");
  });

  it("a date after `max` in the year of `max` stays there, for its error (#384)", () => {
    const max = "2027-01-02";
    for (const [text, date] of [
      ["1/2/27", "2027-01-02"],
      ["1/3/27", "2027-01-03"],
      ["12/31/27", "2027-12-31"],
      ["6/1/28", "1928-06-01"],
      ["1/3/1927", "1927-01-03"],
    ] as const) {
      expect(read(text, "en-US", { max }), text).toBe(date);
    }
  });

  it("a `min` before the year 1000 allows such years, with their zeros", () => {
    const min = "0999-12-31";
    expect(read("5/9/0206", "en-GB", { min })).toBe("0206-09-05");
    expect(read("0206/9/5", "en-GB", { min })).toBe("0206-09-05");
    expect(read("02060905", "ja-JP", { min })).toBe("0206-09-05");
    expect(read("5/9/0000", "en-GB", { min })).toBe(NO);
    expect(read("5/9/206", "en-GB", { min })).toBe(NO);
    expect(read("5/9/0206", "en-GB", { min: "1000-01-01" })).toBe(NO);
  });

  it("the text of the input has the zeros, in the digits of the locale, and is read back", () => {
    const min = "0001-01-01";
    expect(formatDateInput("0206-09-05", "en-GB", NUMERIC_DATE)).toBe("05/09/0206");
    for (const locale of ["en-US", "de-DE", "ja-JP", "ar-EG", "fa-IR", "hi-IN", "th-TH"]) {
      for (const format of [NUMERIC_DATE, { dateStyle: "long" }] as const) {
        for (const date of ["0005-05-05", "0206-09-05", "0999-12-31", "1000-01-01", "2026-09-05"]) {
          const text = formatDateInput(date, locale, format);
          expect(readDate(text, { locale, format, today: "2027-01-01", min }), text).toBe(date);
        }
      }
    }
  });

  it("`whole`: a two-digit year is not a date yet", () => {
    for (const text of ["5/9/20", "050926", "5 Sep 26", "26년 9월 5일"]) {
      expect(read(text, "en-GB")).not.toBe(undefined);
      expect(read(text, "en-GB", { whole: true })).toBe(undefined);
    }
    expect(read("5/9/2026", "en-GB", { whole: true })).toBe(SEP);
    expect(read("", "en-GB", { whole: true })).toBe(null);
  });

  it.each([
    // Eight digits that are a date with the year first are that date, in every locale.
    ["20050312", "en-GB", "2005-03-12"],
    ["20050312", "fr-FR", "2005-03-12"],
    ["20110304", "de-DE", "2011-03-04"],
    ["12032005", "fr-FR", "2005-03-12"],
    // A year has four digits, or two.
    ["5/9/20266", "en-GB", NO],
    // An era year without the era; Korean has none.
    ["30年9月5日", "ja-JP", NO],
    ["26年9月5日", "zh-CN", NO],
    ["26년 9월 5일", "ko-KR", SEP],
    // Six digits that are a month and a year too: 20 September 2026, or September 2026.
    ["092026", "en-US", NO],
    ["051926", "en-US", NO],
    ["200912", "ja-JP", NO],
    ["092126", "en-US", "2026-09-21"],
    ["200926", "en-GB", "2026-09-20"],
    ["200912", "en-GB", "2012-09-20"],
    ["260905", "ja-JP", SEP],
    // A year before 1000 is a slip.
    ["5/9/0206", "en-GB", NO],
    ["0206/9/5", "en-GB", NO],
    ["5/9/0999", "en-GB", NO],
    ["5/9/1000", "en-GB", "1000-09-05"],
    ["5/9/0000", "en-GB", NO],
    // Without separators a 0 first is the day's or the month's, except where the year is first.
    ["05091203", "en-GB", "1203-09-05"],
    ["02060905", "ja-JP", NO],
    ["5/9/206", "en-GB", NO],
    ["5/9/202026", "en-GB", NO],
    ["5/9/2", "en-GB", NO],
    ["055/9/2026", "en-GB", NO],
    ["2005031", "en-GB", NO],
    ["200503122", "en-GB", NO],
    ["020050312", "en-GB", NO],
    // Ordinals: on the day only.
    ["5th September 2026", "en-GB", SEP],
    ["September 5th, 2026", "en-US", SEP],
    ["1st 9 2026", "en-GB", "2026-09-01"],
    ["1er mars 2027", "fr-FR", "2027-03-01"],
    ["5/9th/2026", "en-GB", NO],
    ["5 September 2026th", "en-GB", NO],
    ["5 th September 2026", "en-GB", NO],
    ["5xyzw September 2026", "en-GB", NO],
    ["5th9th2026", "en-GB", NO],
    // A weekday, and the wrong one.
    ["Tues 8 Sep 2026", "en-GB", "2026-09-08"],
    ["Sat 5 Sep 2026", "en-GB", SEP],
    ["Fri 5 Sep 2026", "en-GB", NO],
    ["Saturday 5/9/2026", "en-GB", SEP],
    ["Friday 5/9/2026", "en-GB", NO],
    ["Sat Sat 5 Sep 2026", "en-GB", SEP],
    ["Sat Sun 5 Sep 2026", "en-GB", NO],
    ["2026年9月5日(土)", "ja-JP", SEP],
    ["2026年9月5日土曜日", "ja-JP", SEP],
    ["2026年9月5日(金)", "ja-JP", NO],
    ["mar 28/4/2026", "es-ES", "2026-04-28"],
    ["mar 3 mar 2026", "es-ES", "2026-03-03"],
    ["mar 4 mar 2026", "es-ES", NO],
    ["segunda 7 set 2026", "pt-BR", "2026-09-07"],
    ["segunda 8 set 2026", "pt-BR", NO],
    // Names that are equal without their accents, or a month and a weekday both.
    ["št 5. 2. 2026", "sk-SK", "2026-02-05"],
    ["st 5. 8. 2026", "sk-SK", "2026-08-05"],
    ["pi 5. 8. 2026", "sk-SK", NO],
    ["sht, 27 mar 2027", "sq-AL", "2027-03-27"],
    // An era that has the short name of a weekday in it: that is no weekday.
    ["5 กันยายน ค.ศ. 2026", "th-TH", SEP],
    // Names without their accents, and the language's own beside the region's.
    ["5 fevrier 2026", "fr-FR", "2026-02-05"],
    ["5 aout 2026", "fr-FR", "2026-08-05"],
    ["5 AOÛT 2026", "fr-FR", "2026-08-05"],
    ["1. Maerz 2026", "de-DE", "2026-03-01"],
    ["1. Marz 2026", "de-DE", "2026-03-01"],
    ["1. Januar 2026", "de-AT", "2026-01-01"],
    ["1. Jänner 2026", "de-AT", "2026-01-01"],
    ["1. Jänner 2026", "de-DE", NO],
  ] as const)("%s in %s", (text, locale, day) => {
    expect(read(text, locale)).toBe(day);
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
