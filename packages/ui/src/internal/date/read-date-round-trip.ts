// Test helper: the texts that `formatDate` writes and `readDate` does not read back to the same day.
// Used in jsdom (Node's ICU data) and in the three engines (their own).
import { formatDate, formatPattern } from "./format-date.js";
import { NUMERIC_DATE, readDate } from "./read-date.js";

const FORMATS: readonly Intl.DateTimeFormatOptions[] = [
  NUMERIC_DATE,
  { dateStyle: "full" },
  { dateStyle: "long" },
  { dateStyle: "medium" },
  { weekday: "short", year: "numeric", month: "short", day: "numeric" },
  { year: "numeric", month: "numeric", day: "numeric", era: "short" },
];

// The prototype's ten and the four of date-field.md 10; then the ones that needed a rule: Spanish
// and Italian (`mar` is Tuesday and March), Hebrew (a letter written onto the month), Vietnamese
// (`tháng 9`), en-CA (its order depends on the format), Hungarian and Arabic; Slovak, Azerbaijani
// (names that differ by an accent), Albanian (`sht`: Saturday and September) and Catalan (the era
// `dC` and the Wednesday `dc`), Latvian (`gada` is `g.` in the short formats).
const LOCALES =
  "en-US en-GB de-DE fr-FR es-ES ja-JP ko-KR zh-CN ru-RU ar-EG fa-IR th-TH hi-IN zh-TW it-IT he-IL vi-VN en-CA hu-HU pt-BR pl-PL sk-SK sq-AL az-AZ ca-ES de-AT lv-LV".split(
    " ",
  );

const DATES = [
  ...Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-05`),
  // A week, for the weekday names.
  ...Array.from({ length: 7 }, (_, i) => `2027-03-${25 + i}`),
  "1926-09-05",
];

export function roundTripFailures(): string[] {
  const failures: string[] = [];
  for (const locale of LOCALES) {
    for (const format of FORMATS) {
      for (const date of DATES) {
        const text = formatDate(date, locale, format);
        const read = readDate(text, { locale, format, today: "2027-01-01" });
        if (read !== date) failures.push(`${locale} "${text}": ${read}, not ${date}`);
      }
    }
  }
  return failures;
}

/**
 * The three texts of a DateField (`Input`, `Value`, `Format`) for 2027-09-05, the same table in Node
 * and in every engine: a server-rendered field hydrates only while they agree (design/dates.md
 * 18.5).
 */
export const SERVER_TEXTS: readonly (readonly [string, string, string, string])[] = [
  ["en-US", "09/05/2027", "Sunday, September 5, 2027", "month/day/year"],
  ["en-GB", "05/09/2027", "Sunday, 5 September 2027", "day/month/year"],
  ["de-DE", "05.09.2027", "Sonntag, 5. September 2027", "Tag.Monat.Jahr"],
  ["ja-JP", "2027/09/05", "2027年9月5日日曜日", "年/月/日"],
  ["ar-EG", "٠٥\u200f/٠٩\u200f/٢٠٢٧", "الأحد، ٥ سبتمبر ٢٠٢٧", "يوم\u200f/الشهر\u200f/السنة"],
];

export function textsIn(locale: string): readonly [string, string, string, string] {
  const date = "2027-09-05";
  return [
    locale,
    formatDate(date, locale, NUMERIC_DATE),
    formatDate(date, locale, { dateStyle: "full" }),
    formatPattern(locale, NUMERIC_DATE),
  ];
}
