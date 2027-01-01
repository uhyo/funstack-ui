// Reads a date that the user typed (design/components/date-field.md 4). No directive: pure
// functions, no DOM.
import { compareDates, toPlainDate } from "./calendar-date.js";
import { formatDateToParts, resolvedLocale } from "./format-date.js";
import type { Locale } from "./format-date.js";

type Field = "year" | "month" | "day";

/** What the field shows by default: the order of a typed text is this text's. */
export const NUMERIC_DATE: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
};

export interface ReadDateOptions {
  readonly locale: Locale;
  /** The field's own format: its order of the numbers, and its words. */
  readonly format: Intl.DateTimeFormatOptions;
  /** For a two-digit year. */
  readonly today: string;
  readonly min?: string | null;
  readonly max?: string | null;
}

/** A name as its tokens: `tháng 9` is two. `mar` is both in Spanish (Tuesday, March). */
interface Name {
  readonly tokens: readonly string[];
  month: number | null;
  weekday: boolean;
}

/** What is known about a locale's dates, from `Intl` alone. */
interface Vocabulary {
  readonly order: readonly Field[];
  /** Months and weekdays, the longest names first. */
  readonly names: readonly Name[];
  /** The other words of the long formats (`de`, `г`): read past. */
  readonly words: ReadonlySet<string>;
  readonly clean: (text: string) => string;
}

const WORD = /[\p{L}\p{M}]/u;
/** A run of digits, or of letters with their marks. Everything else separates. */
const TOKEN = /\d+|[\p{L}\p{M}]+/gu;
const DIGITS = /^\d+$/;

const tokensOf = (text: string): readonly string[] => text.match(TOKEN) ?? [];

/** Any decimal digit of Unicode as the ASCII one: each script's ten digits are in a row. */
function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (char) => {
    const code = char.codePointAt(0)!;
    if (code < 128) return char;
    let zero = code;
    while (code - zero < 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
    return String(code - zero);
  });
}

/** Rule 1. Marks of direction and zero-width joiners go; names are cleaned the same way. */
function cleaner(tag: string): (text: string) => string {
  return (text) =>
    asciiDigits(
      text
        .normalize("NFKC")
        .replace(/[\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
        .toLocaleLowerCase(tag),
    ).trim();
}

/** The texts that have the month names of a locale, and the words around them. */
const MONTH_FORMATS: readonly Intl.DateTimeFormatOptions[] = [
  { dateStyle: "long" },
  { dateStyle: "medium" },
  { month: "long" },
  { month: "short" },
];
/** The texts that have its weekdays. */
const WEEKDAY_FORMATS: readonly Intl.DateTimeFormatOptions[] = [
  { dateStyle: "full" },
  { weekday: "long" },
  { weekday: "short" },
];
// Days from 20 on, whose number is no month's.
const MONTHS = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-25`);
const WEEK = Array.from({ length: 7 }, (_, i) => `2026-05-${20 + i}`);

const vocabularies = new Map<string, Vocabulary>();

/** The order of the three numbers in `format`, when it writes three numbers. */
function orderOf(locale: Locale, format: Intl.DateTimeFormatOptions): readonly Field[] | null {
  const parts = formatDateToParts("2026-11-25", locale, format).filter(
    ({ type }) => type === "year" || type === "month" || type === "day",
  );
  return parts.length === 3 && parts.every(({ value }) => DIGITS.test(asciiDigits(value)))
    ? parts.map(({ type }) => type as Field)
    : null;
}

function vocabularyOf(locale: Locale, format: Intl.DateTimeFormatOptions): Vocabulary {
  const key = JSON.stringify([locale, format]);
  const known = vocabularies.get(key);
  if (known !== undefined) return known;
  const clean = cleaner(resolvedLocale(locale));
  const names = new Map<string, Name>();
  const words = new Set<string>();
  const learn = (date: string, options: Intl.DateTimeFormatOptions, month: number): void => {
    const parts = formatDateToParts(date, locale, options);
    for (const token of tokensOf(clean(parts.map(({ value }) => value).join("")))) {
      if (!DIGITS.test(token)) words.add(token);
    }
    parts.forEach(({ type, value }, i) => {
      if ((type !== "month" && type !== "weekday") || !WORD.test(value)) return;
      // Letters that the locale writes onto the name without a space (Hebrew's `ב`).
      const before = /[\p{L}\p{M}]+$/u.exec(parts[i - 1]?.value ?? "")?.[0] ?? "";
      const after = /^[\p{L}\p{M}]+/u.exec(parts[i + 1]?.value ?? "")?.[0] ?? "";
      for (const text of [value, before + value + after]) {
        const tokens = tokensOf(clean(text));
        const key = tokens.join(" ");
        const name = names.get(key) ?? { tokens, month: null, weekday: false };
        if (type === "month") name.month = month;
        else name.weekday = true;
        names.set(key, name);
      }
    });
  };
  MONTHS.forEach((date, i) => {
    for (const options of [...MONTH_FORMATS, format]) learn(date, options, i + 1);
  });
  for (const date of WEEK) {
    for (const options of [...WEEKDAY_FORMATS, format]) learn(date, options, 5);
  }
  for (const name of names.keys()) words.delete(name);
  const vocabulary: Vocabulary = {
    order: orderOf(locale, format) ?? orderOf(locale, NUMERIC_DATE)!,
    names: [...names.values()].sort((a, b) => b.tokens.length - a.tokens.length),
    words,
    clean,
  };
  vocabularies.set(key, vocabulary);
  return vocabulary;
}

/** The month a word begins, when it is one month's only (`sep`, three letters or more). */
function monthOfPrefix(names: readonly Name[], word: string): Name | undefined {
  if (word.length < 3) return undefined;
  const hits = names.filter(({ month, tokens }) => month !== null && tokens[0]!.startsWith(word));
  return new Set(hits.map(({ month }) => month)).size === 1 ? hits[0] : undefined;
}

/**
 * The month among the names of a text: `null` without one, `undefined` with two. A name that is a
 * weekday too is the weekday where another name is the month (`mar 28 abr`).
 */
function monthOfNames(names: readonly Name[]): number | null | undefined {
  const months = names.filter(({ month }) => month !== null);
  const sure = months.filter(({ weekday }) => !weekday);
  const found = new Set((sure.length > 0 ? sure : months).map(({ month }) => month));
  return found.size > 1 || sure.length > 1 ? undefined : ([...found][0] ?? null);
}

/** Rule 6. */
function yearOf(digits: string, { today, min, max }: ReadDateOptions): number | null {
  if (digits.length >= 4 && digits.length <= 6) return Number(digits);
  if (digits.length !== 2) return null;
  const first = toPlainDate(today).year - 80;
  const offset = (Number(digits) - first) % 100;
  const year = first + (offset < 0 ? offset + 100 : offset);
  const isPossible = (candidate: number): boolean =>
    (min == null || candidate >= toPlainDate(min).year) &&
    (max == null || candidate <= toPlainDate(max).year);
  return [year, year - 100, year + 100].find(isPossible) ?? year;
}

/** Rule 7: the three numbers are a date or they are nothing. */
function dateOf(year: number | null, month: string | number, day: string): string | undefined {
  if (year === null || day.length > 2 || String(month).length > 2) return undefined;
  const sign = year > 9999 ? "+" : "";
  const iso = `${sign}${String(year).padStart(year > 9999 ? 6 : 4, "0")}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
  try {
    return toPlainDate(iso).toString();
  } catch {
    return undefined;
  }
}

/** Rule 4. */
function readDigits(text: string, order: readonly Field[], options: ReadDateOptions) {
  if (text.length !== 8 && text.length !== 6) return undefined;
  const field = { year: "", month: "", day: "" };
  let at = 0;
  for (const type of order) {
    const end = at + (type === "year" ? text.length - 4 : 2);
    field[type] = text.slice(at, end);
    at = end;
  }
  const date = dateOf(yearOf(field.year, options), field.month, field.day);
  if (date !== undefined || text.length === 6) return date;
  return dateOf(Number(text.slice(0, 4)), text.slice(4, 6), text.slice(6));
}

/**
 * The day that `text` means, as an ISO string; `null` for an empty text; `undefined` for a text
 * that is not a date. The order of day and month is the locale's. Never a guess between two dates,
 * and never another day than the one written (31 February).
 */
export function readDate(text: string, options: ReadDateOptions): string | null | undefined {
  const { order, names, words, clean } = vocabularyOf(options.locale, options.format);
  const cleaned = clean(text);
  if (cleaned === "") return null;
  if (DIGITS.test(cleaned)) return readDigits(cleaned, order, options);

  // Rule 3: the numbers say what they are, in every locale.
  const marked = /^(\d+)\s*[年년]\s*(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일](?!\d)(.*)$/u.exec(
    cleaned,
  );
  if (marked !== null) {
    const rest = tokensOf(marked[4]!);
    return rest.every(
      (token) => words.has(token) || names.some(({ tokens: [name] }) => name === token),
    )
      ? dateOf(yearOf(marked[1]!, options), marked[2]!, marked[3]!)
      : undefined;
  }

  const tokens = tokensOf(cleaned);
  const numbers: string[] = [];
  const named: Name[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const name = names.find((entry) => entry.tokens.every((part, k) => tokens[i + k] === part));
    if (name !== undefined) {
      named.push(name);
      i += name.tokens.length - 1;
    } else if (DIGITS.test(token)) numbers.push(token);
    else if (!words.has(token)) {
      const month = monthOfPrefix(names, token);
      if (month === undefined) return undefined;
      named.push({ tokens: [token], month: month.month, weekday: false });
    }
  }
  const month = monthOfNames(named);
  if (month === undefined) return undefined;

  if (numbers.length !== (month === null ? 3 : 2)) return undefined;
  const long = numbers.filter((digits) => digits.length > 2);
  if (long.length > 1) return undefined;
  const places = order.filter((field) => field !== "month" || month === null);
  const yearAt = long.length === 1 ? numbers.indexOf(long[0]!) : places.indexOf("year");
  const year = yearOf(numbers[yearAt]!, options);
  const rest = numbers.filter((_, i) => i !== yearAt);
  if (month !== null) return dateOf(year, month, rest[0]!);
  if (yearAt === 0) return dateOf(year, rest[0]!, rest[1]!);
  // The year in the middle; or last where the locale writes it first, which says no order.
  if (yearAt === 1 || order[0] === "year") return undefined;
  return order.indexOf("month") < order.indexOf("day")
    ? dateOf(year, rest[0]!, rest[1]!)
    : dateOf(year, rest[1]!, rest[0]!);
}

/** `format` shows every day so that `readDate` gives it back: not a two-digit year. */
export function isReadable(
  locale: Locale,
  format: Intl.DateTimeFormatOptions,
  text: (date: string) => string,
): boolean {
  return ["1926", "2026"].every((year) =>
    Array.from(
      { length: 12 },
      (_, i) => `${year}-${String(i + 1).padStart(2, "0")}-0${(i % 9) + 1}`,
    ).every((date) => {
      const read = readDate(text(date), { locale, format, today: "2026-06-15" });
      return typeof read === "string" && compareDates(read, date) === 0;
    }),
  );
}
