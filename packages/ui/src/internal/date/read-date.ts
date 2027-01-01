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
  /** In a year before 1000, it allows such years; else one is a slip (`0247`). */
  readonly min?: string | null;
  /** A two-digit year after it is the one a century before (a date of birth). */
  readonly max?: string | null;
  /** A two-digit year is not a date: the text is still being typed (field-form.md 7.6). */
  readonly whole?: boolean;
}

/**
 * A name as its tokens (`tháng 9` is two), and all that it can be. `mar` is Tuesday and March in
 * Spanish; without accents, Slovak `st` is Wednesday and Thursday.
 */
interface Name {
  readonly tokens: readonly string[];
  readonly months: readonly number[];
  /** 1 is Monday. */
  readonly weekdays: readonly number[];
  /** Read past, also where it looks like a weekday (Thai `ค.ศ.` ends like the short Friday). */
  readonly isEra: boolean;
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

/** A run of a cleaned text; `glued`: right after a digit. */
interface Token {
  readonly text: string;
  readonly glued: boolean;
}

const tokensOf = (text: string): readonly string[] => text.match(TOKEN) ?? [];
const tokensIn = (text: string): readonly Token[] =>
  Array.from(text.matchAll(TOKEN), ({ 0: token, index }) => ({
    text: token,
    glued: /\d/.test(text[index - 1] ?? ""),
  }));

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

/**
 * Rule 1. Marks of direction, zero-width joiners and accents go; names are cleaned the same way.
 * The accents are those of Latin, Greek and Cyrillic: other scripts write their vowels as marks.
 */
function cleaner(tag: string): (text: string) => string {
  return (text) =>
    asciiDigits(
      text
        .normalize("NFKD")
        .replace(/[\u0300-\u036F\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
        .normalize("NFKC")
        .toLocaleLowerCase(tag)
        // Turkish `İ` in another language.
        .replace(/\u0307/g, ""),
    ).trim();
}

/** The names of a month or a weekday that people also write: German `Maerz`. */
function spellingsOf(name: string, language: string): readonly string[] {
  if (language !== "de") return [name];
  const plain = name.normalize("NFC").replace(/[äöü]/gi, (letter) => `${letter}e`);
  return plain === name ? [name] : [name, plain];
}

/** The texts that have the month names of a locale, and the words around them. */
const MONTH_FORMATS: readonly Intl.DateTimeFormatOptions[] = [
  { dateStyle: "long" },
  { dateStyle: "medium" },
  // Latvian writes `gada` in the styles and `g.` here.
  { year: "numeric", month: "short", day: "numeric" },
  { month: "long" },
  { month: "short" },
];
/** The texts that have its weekdays. */
const WEEKDAY_FORMATS: readonly Intl.DateTimeFormatOptions[] = [
  { dateStyle: "full" },
  { weekday: "short", year: "numeric", month: "short", day: "numeric" },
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
  const tag = resolvedLocale(locale);
  const { language } = new Intl.Locale(tag);
  const clean = cleaner(tag);
  const names = new Map<string, Name>();
  const words = new Set<string>();
  const learn = (from: Locale, date: string, options: Intl.DateTimeFormatOptions): void => {
    const { month, dayOfWeek } = toPlainDate(date);
    const parts = formatDateToParts(date, from, options);
    for (const token of tokensOf(clean(parts.map(({ value }) => value).join("")))) {
      if (!DIGITS.test(token)) words.add(token);
    }
    parts.forEach(({ type, value }, i) => {
      if ((type !== "month" && type !== "weekday" && type !== "era") || !WORD.test(value)) return;
      // Letters that the locale writes onto the name without a space (Hebrew's `ב`).
      const before = /[\p{L}\p{M}]+$/u.exec(parts[i - 1]?.value ?? "")?.[0] ?? "";
      const after = /^[\p{L}\p{M}]+/u.exec(parts[i + 1]?.value ?? "")?.[0] ?? "";
      for (const text of [...spellingsOf(value, language), before + value + after]) {
        const tokens = tokensOf(clean(text));
        const key = tokens.join(" ");
        const { months, weekdays, isEra } = names.get(key) ?? {
          months: [],
          weekdays: [],
          isEra: false,
        };
        names.set(key, {
          tokens,
          months: type === "month" ? [...months, month] : months,
          weekdays: type === "weekday" ? [...weekdays, dayOfWeek] : weekdays,
          isEra: isEra || type === "era",
        });
      }
    });
  };
  // The language's own names too: an Austrian also writes `Januar` for `Jänner`.
  for (const from of [locale, language]) {
    for (const date of MONTHS) {
      for (const options of [...MONTH_FORMATS, format]) learn(from, date, options);
    }
    for (const date of WEEK) {
      for (const options of [...WEEKDAY_FORMATS, format]) learn(from, date, options);
    }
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

/** The month or the weekday that a word begins, when it is one's only (`sep`, `tues`). */
function nameOfPrefix(names: readonly Name[], word: string): Name | undefined {
  if (word.length < 3) return undefined;
  const hits = names.filter(({ tokens }) => tokens[0]!.startsWith(word));
  const only = (type: "months" | "weekdays"): readonly number[] => {
    const found = new Set(hits.flatMap((name) => name[type]));
    return found.size === 1 ? [...found] : [];
  };
  const months = only("months");
  const weekdays = only("weekdays");
  return months.length + weekdays.length === 0
    ? undefined
    : { tokens: [word], months, weekdays, isEra: false };
}

/**
 * The one date that the names of a text allow: one of them is the month (none, when `month` is a
 * number), and the others are weekdays of that date. So `mar 28 abr` is a Tuesday in April.
 */
function dateOfNames(
  year: number | null,
  month: string | null,
  day: string,
  names: readonly Name[],
): string | undefined {
  const found = new Set<string>();
  const tryMonth = (number: string | number, others: readonly Name[]): void => {
    const date = dateOf(year, number, day);
    if (date === undefined) return;
    const { dayOfWeek } = toPlainDate(date);
    if (others.every(({ weekdays, isEra }) => isEra || weekdays.includes(dayOfWeek))) {
      found.add(date);
    }
  };
  if (month !== null) tryMonth(month, names);
  else {
    names.forEach(({ months }, i) => {
      for (const number of months) tryMonth(number, names.toSpliced(i, 1));
    });
  }
  return found.size === 1 ? [...found][0] : undefined;
}

/** Rule 6. A year is written with four digits or with two. */
function yearOf(digits: string, { today, min, max, whole }: ReadDateOptions): number | null {
  if (digits.length === 4) {
    const year = Number(digits);
    return year >= 1000 || (min != null && toPlainDate(min).year < 1000) ? year : null;
  }
  if (digits.length !== 2 || whole === true) return null;
  const first = toPlainDate(today).year - 80;
  const offset = (Number(digits) - first) % 100;
  const year = first + (offset < 0 ? offset + 100 : offset);
  // Never forward for `min`: last year's number in January is an error, not the next century.
  return max != null && year > toPlainDate(max).year ? year - 100 : year;
}

/** Rule 7: the three numbers are a date or they are nothing. */
function dateOf(year: number | null, month: string | number, day: string): string | undefined {
  if (year === null || year < 1 || day.length > 2 || String(month).length > 2) return undefined;
  try {
    return toPlainDate(
      `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`,
    ).toString();
  } catch {
    return undefined;
  }
}

/**
 * Rule 4. Eight digits are year first when that is a date: `20050312` is no 20 May of 312. A 0 at the
 * start is a day or a month, except where the locale itself begins with the year. Six digits that are
 * also a month and a year are neither: `092026` in en-US.
 */
function readDigits(text: string, order: readonly Field[], options: ReadDateOptions) {
  if (text.length !== 8 && text.length !== 6) return undefined;
  if (text.length === 8 && text[0] !== "0") {
    const iso = dateOf(yearOf(text.slice(0, 4), options), text.slice(4, 6), text.slice(6));
    if (iso !== undefined) return iso;
  }
  const [month, year] =
    order[0] === "year" ? [text.slice(4), text.slice(0, 4)] : [text.slice(0, 2), text.slice(2)];
  if (/^(0[1-9]|1[0-2])$/.test(month) && /^(19|20)\d\d$/.test(year)) return undefined;
  const field = { year: "", month: "", day: "" };
  let at = 0;
  for (const type of order) {
    const end = at + (type === "year" ? text.length - 4 : 2);
    field[type] = text.slice(at, end);
    at = end;
  }
  return dateOf(yearOf(field.year, options), field.month, field.day);
}

/** The names and the numbers of a text; `undefined` with a word that is neither. */
function partsOf(
  tokens: readonly Token[],
  { names, words }: Vocabulary,
): { numbers: readonly string[]; named: readonly Name[]; ordinal: number | null } | undefined {
  const numbers: string[] = [];
  const named: Name[] = [];
  let ordinal: number | null = null;
  for (let i = 0; i < tokens.length; i++) {
    const { text, glued } = tokens[i]!;
    const name =
      names.find((entry) => entry.tokens.every((part, k) => tokens[i + k]?.text === part)) ??
      nameOfPrefix(names, text);
    if (name !== undefined) {
      named.push(name);
      i += name.tokens.length - 1;
    } else if (DIGITS.test(text)) numbers.push(text);
    else if (!words.has(text)) {
      // The ending of an ordinal (`5th`, `1er`): then that number is the day.
      if (!glued || text.length > 3 || ordinal !== null) return undefined;
      ordinal = numbers.length - 1;
    }
  }
  return { numbers, named, ordinal };
}

/**
 * The day that `text` means, as an ISO string; `null` for an empty text; `undefined` for a text
 * that is not a date. The order of day and month is the locale's. Never a guess between two dates,
 * and never another day than the one written (31 February).
 */
export function readDate(text: string, options: ReadDateOptions): string | null | undefined {
  const vocabulary = vocabularyOf(options.locale, options.format);
  const { order } = vocabulary;
  const cleaned = vocabulary.clean(text);
  if (cleaned === "") return null;
  if (DIGITS.test(cleaned)) return readDigits(cleaned, order, options);

  // Rule 3: the numbers say what they are, in every locale.
  const marked = /^(\d+)\s*[年년]\s*(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일](?!\d)(.*)$/u.exec(
    cleaned,
  );
  if (marked !== null) {
    // Two digits can be an era year without its name: `30年9月5日` is in 2018.
    if (marked[1]!.length < 4 && /^\d+\s*年/.test(cleaned)) return undefined;
    const rest = partsOf(tokensIn(marked[4]!), vocabulary);
    return rest?.numbers.length === 0
      ? dateOfNames(yearOf(marked[1]!, options), marked[2]!, marked[3]!, rest.named)
      : undefined;
  }

  const parts = partsOf(tokensIn(cleaned), vocabulary);
  if (parts === undefined) return undefined;
  const { numbers, named, ordinal } = parts;
  if (numbers.length !== 2 && numbers.length !== 3) return undefined;
  const isNamed = numbers.length === 2;

  const long = numbers.filter((digits) => digits.length > 2);
  if (long.length > 1) return undefined;
  const places = order.filter((field) => field !== "month" || !isNamed);
  const yearAt = long.length === 1 ? numbers.indexOf(long[0]!) : places.indexOf("year");
  const year = yearOf(numbers[yearAt]!, options);
  const [first, second] = [0, 1, 2].filter((i) => i !== yearAt) as [number, number];
  const date = (dayAt: number, monthAt: number | null) =>
    ordinal !== null && ordinal !== dayAt
      ? undefined
      : dateOfNames(year, monthAt === null ? null : numbers[monthAt]!, numbers[dayAt]!, named);
  if (isNamed) return date(first, null);
  if (yearAt === 0) return date(second, first);
  // The year in the middle; or last where the locale writes it first, which says no order.
  if (yearAt === 1 || order[0] === "year") return undefined;
  return order.indexOf("month") < order.indexOf("day") ? date(second, first) : date(first, second);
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
