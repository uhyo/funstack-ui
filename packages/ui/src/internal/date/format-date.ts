// The one place that turns a date into text (design/dates.md 18.5). No directive: pure functions.
import { toPlainDate } from "./calendar-date.js";

/** What the `Intl` constructors take (conventions 14.2). */
export type Locale = string | readonly string[] | undefined;

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * A formatter in the Gregorian calendar and UTC (18.5 rule 1), cached by locale and options. The
 * consumer's `calendar` and `timeZone` do not apply: a date has no zone.
 */
function formatterFor(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify([locale, options]);
  let formatter = formatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat(locale as string | string[] | undefined, {
      ...options,
      calendar: "gregory",
      timeZone: "UTC",
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Never a Temporal object into `Intl` (Node 26 and CJK), nor `Date.UTC` (the years 0 to 99). */
function instantOf(date: string): number {
  return toPlainDate(date).toZonedDateTime("UTC").epochMilliseconds;
}

/** `date` as text. A month is the text of its first day with month and year options. */
export function formatDate(
  date: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): string {
  return formatterFor(locale, options).format(instantOf(date));
}

/**
 * A range as text, one day for two equal ones. Only for an announcement, which no server renders: Node and the
 * browsers write different spaces around the dash (18.5 rule 4).
 */
export function formatDateRange(
  start: string,
  end: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): string {
  return formatterFor(locale, options).formatRange(instantOf(start), instantOf(end));
}

/** The parts of `formatDate`'s text. */
export function formatDateToParts(
  date: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormatPart[] {
  return formatterFor(locale, options).formatToParts(instantOf(date));
}

/**
 * `formatDate` for a text that is read back: the years 1 to 999 with four digits (`05/09/0206`), as
 * they must be typed (date-field.md 4). `Intl` writes `05/09/206`.
 */
export function formatDateInput(
  date: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): string {
  const { year } = toPlainDate(date);
  if (year < 1 || year > 999) return formatDate(date, locale, options);
  const { numberingSystem } = formatterFor(locale, options).resolvedOptions();
  const digits = (length: number) =>
    new Intl.NumberFormat(locale as string | string[] | undefined, {
      numberingSystem,
      useGrouping: false,
      minimumIntegerDigits: length,
    }).format(year);
  return formatDateToParts(date, locale, options)
    .map(({ type, value }) => (type === "year" ? value.replace(digits(1), digits(4)) : value))
    .join("");
}

/**
 * `options` as text with each field's name in the locale (`day/month/year`, `年/月/日`). A text that
 * already says the name after the number (`2027年`) gives it once: `年月日`, not `年年月月日日`.
 */
export function formatPattern(locale: Locale, options: Intl.DateTimeFormatOptions): string {
  const names = new Intl.DisplayNames(resolvedLocale(locale), { type: "dateTimeField" });
  let previous = "";
  let text = "";
  for (const { type, value } of formatDateToParts("2026-11-25", locale, options)) {
    if (
      type === "year" ||
      type === "month" ||
      type === "day" ||
      type === "weekday" ||
      type === "era"
    ) {
      previous = names.of(type) ?? value;
      text += previous;
    } else {
      text += previous !== "" && value.startsWith(previous) ? value.slice(previous.length) : value;
      previous = "";
    }
  }
  return text;
}

const DAY: Intl.DateTimeFormatOptions = { day: "numeric" };

/** The day's number in the locale's digits, without a word (`15`, where Japanese writes `15日`). */
export function formatDayNumber(date: string, locale: Locale): string {
  const parts = formatterFor(locale, DAY).formatToParts(instantOf(date));
  return parts.find((part) => part.type === "day")!.value;
}

/** The locale the texts are in (for the `lang` check of conventions 14.2 rule 2). */
export function resolvedLocale(locale: Locale): string {
  return formatterFor(locale, DAY).resolvedOptions().locale;
}

const weekInfos = new Map<string, Intl.WeekInfo>();

/** The locale's week (18.5 rule 6): `firstDay` and `weekend` in `1` (Monday) to `7` (Sunday). */
export function weekInfoOf(locale: Locale): Intl.WeekInfo {
  const first = typeof locale === "string" ? locale : locale?.[0];
  // The given tag, not the resolved one, which has lost `-u-fw-`.
  const tag = first ?? resolvedLocale(undefined);
  let info = weekInfos.get(tag);
  if (info === undefined) {
    info = new Intl.Locale(tag).getWeekInfo();
    weekInfos.set(tag, info);
  }
  return info;
}
