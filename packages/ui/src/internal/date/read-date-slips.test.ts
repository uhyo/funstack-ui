// The reading of texts as people type them, slips included (design/components/date-field.md 4): the
// day that a person of the locale wrote, or refused, never a third one. The test does not read the
// text itself: it asks whether the text is one of the ways to write the day that was returned.
import { describe, expect, it } from "vitest";
import { hasTemporal } from "../../__tests__/temporal.js";
import { formatDate } from "./format-date.js";
import { NUMERIC_DATE, readDate } from "./read-date.js";

const TODAY = "2027-01-01";

/** Each locale with the order of its numbers. */
const LOCALES = [
  ["en-US", "MDY"],
  ["en-GB", "DMY"],
  ["fr-FR", "DMY"],
  ["de-DE", "DMY"],
  ["es-ES", "DMY"],
  ["ar-EG", "DMY"],
  ["fa-IR", "YMD"],
  ["ja-JP", "YMD"],
  ["ko-KR", "YMD"],
  ["sv-SE", "YMD"],
  ["hu-HU", "YMD"],
] as const;
type Order = (typeof LOCALES)[number][1];
type Day = Record<"Y" | "M" | "D", number>;

const two = (n: number) => String(n).padStart(2, "0");
const four = (n: number) => String(n).padStart(4, "0");
const isReal = (y: number, m: number, d: number) =>
  m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();

/** mulberry32: the same texts in every run. */
function randomOf(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);
  return { int, pick: <T>(list: readonly T[]): T => list[int(list.length)]! };
}
type Random = ReturnType<typeof randomOf>;

/** Is `numbers` a way to write `day`, in the locale's order or with the year first? */
function writes(numbers: readonly string[], order: string, day: Day): boolean {
  const number = (n: number) => [String(n), two(n)];
  const inWindow = day.Y >= 1947 && day.Y <= 2046;
  const fields = { Y: [four(day.Y)], M: number(day.M), D: number(day.D) };
  const fits = (shape: string, years: readonly string[]) =>
    shape.length === numbers.length &&
    [...shape].every((field, i) =>
      (field === "Y" ? years : fields[field as "M" | "D"]).includes(numbers[i]!),
    );
  if (numbers.length > 1) {
    const withYear = [order, ...(order.length === 2 ? ["DY", "YD"] : ["YMD"])];
    return (
      withYear.some((shape) => fits(shape, fields.Y)) ||
      (inWindow && fits(order, [two(day.Y % 100)]))
    );
  }
  const [digits] = numbers as [string];
  const compact = (shape: string, year: string) =>
    [...shape].map((field) => (field === "Y" ? year : two(day[field as "M" | "D"]))).join("");
  if (digits === compact("YMD", four(day.Y))) return true;
  const [, y, m, d] = (/^([1-9]\d{3})(\d\d)(\d\d)$/.exec(digits) ?? []).map(Number);
  // Eight digits that are a date with the year first mean that one.
  if (y !== undefined && isReal(y, m!, d!)) return false;
  return (
    digits === compact(order, four(day.Y)) ||
    (inWindow && digits === compact(order, two(day.Y % 100)))
  );
}

const SEPARATORS = ["/", ".", "-", " ", ", "];

/** A text for `day` in one of the ways of the locale, which must be read. */
function write(random: Random, locale: string, order: Order, day: Day): string {
  const number = (n: number) => random.pick([String(n), two(n)]);
  const join = (shape: string, separator: string, year = String(day.Y)) =>
    [...shape]
      .map((field) => (field === "Y" ? year : number(day[field as "M" | "D"])))
      .join(separator);
  const separator = random.pick(SEPARATORS);
  const iso = `${day.Y}-${two(day.M)}-${two(day.D)}`;
  return random.pick<() => string>([
    () => join(order, separator),
    () => join("YMD", separator),
    () =>
      [...order].map((field) => (field === "Y" ? day.Y : two(day[field as "M" | "D"]))).join(""),
    () => iso.replaceAll("-", ""),
    () =>
      day.Y >= 1947 && day.Y <= 2046 ? join(order, separator, two(day.Y % 100)) : join(order, "/"),
    () => formatDate(iso, locale, NUMERIC_DATE),
    () => formatDate(iso, locale, { dateStyle: "long" }),
    () => formatDate(iso, locale, { dateStyle: "full" }),
    // Japanese and Korean have no month in words.
    () =>
      /^(ja|ko)/.test(locale)
        ? iso
        : `${day.D} ${formatDate(iso, locale, { month: "short" })} ${day.Y}`,
  ])();
}

/** One slip of the fingers on the digits and the separators; the words stay. */
function slip(random: Random, text: string): string {
  const spots = [...text.matchAll(/[\p{Nd}/.\- ]/gu)].map(({ index }) => index);
  const at = random.pick(spots);
  const before = text.slice(0, at);
  const after = text.slice(at + 1);
  const next = spots.includes(at + 1) ? text[at + 1]! : "";
  return random.pick([
    () => before + String(random.int(10)) + text[at] + after,
    () => before + text[at] + text[at] + after,
    () => before + after,
    () => before + next + text[at] + after.slice(next.length),
    () => text.replace(/[/.\- ]/, () => random.pick(SEPARATORS)),
    () => before + String(random.int(10)) + after,
  ])();
}

// Marks of direction do not show: digits on both sides of one are one number.
const ascii = (text: string) =>
  text
    .replace(/\p{Cf}/gu, "")
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) & 15));

describe.runIf(hasTemporal).each(LOCALES)("dates typed in %s (%s)", (locale, order) => {
  const read = (text: string) => readDate(text, { locale, format: NUMERIC_DATE, today: TODAY });

  it("a text without a slip is its day; with slips it is the day it says, or refused", () => {
    const random = randomOf(356);
    const wrong: string[] = [];
    let refused = 0;
    for (let i = 0; i < 600; i++) {
      const day: Day = { Y: 1900 + random.int(200), M: 1 + random.int(12), D: 1 + random.int(31) };
      if (!isReal(day.Y, day.M, day.D)) continue;
      const text = write(random, locale, order, day);
      const iso = `${day.Y}-${two(day.M)}-${two(day.D)}`;
      if (read(text) !== iso) wrong.push(`${text} is ${iso}, read ${read(text)}`);
      let slipped = text;
      for (let n = 0; n < 3; n++) {
        slipped = slip(random, slipped);
        const result = read(slipped);
        if (result === undefined) refused++;
        if (typeof result !== "string") continue;
        const [Y, M, D] = result.split("-").map(Number) as [number, number, number];
        const numbers = ascii(slipped).match(/\d+/g) ?? [];
        // No slip is in a word: the month and the weekday are the ones written.
        const weekday = (date: string) => new Date(date).getUTCDay();
        const isFull = text === formatDate(iso, locale, { dateStyle: "full" });
        if (isFull && weekday(result) !== weekday(iso)) {
          wrong.push(`${text} became ${slipped}, read ${result}: the weekday`);
        }
        // With the month as a word, the day and the year are the numbers.
        const isNamed = /\p{L}/u.test(slipped) && numbers.length === 2;
        if (isNamed && M !== day.M)
          wrong.push(`${text} became ${slipped}, read ${result}: the month`);
        if (!writes(numbers, isNamed ? order.replace("M", "") : order, { Y, M, D })) {
          wrong.push(`${text} became ${slipped}, read ${result}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(refused).toBeGreaterThan(300);
  });
});
