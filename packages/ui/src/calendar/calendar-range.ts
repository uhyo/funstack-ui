// The ranges of a Calendar (design/components/calendar.md 6): strings in, strings out. No directive:
// it touches the DOM only when called (conventions 7.1).
import { isOnInteractive } from "../internal/interactive-content.js";
import { addToDate, clampDate, compareDates, isOutside } from "../internal/date/calendar-date.js";

import type { CalendarFocus } from "./calendar-focus.js";

/** The days that an end can be, both included; `null`: no limit on that side. */
export interface RangeLimits {
  readonly low: string | null;
  readonly high: string | null;
}

/** The first of the two picks was made. */
export interface Choosing extends RangeLimits {
  /** The day of the first pick. */
  readonly anchor: string;
  /** The day that the preview goes to: the one that the user last moved to, by key or by pointer. */
  readonly over: string;
}

/** Two days in any order as a range (`"2027-01-10/2027-01-14"`, design/dates.md 18.2 rule 4). */
export function joinRange(a: string, b: string): string {
  return compareDates(a, b) <= 0 ? `${a}/${b}` : `${b}/${a}`;
}

/** The two ends of a value: a range, or a day, which is both. */
export function endsOf(value: string): readonly [start: string, end: string] {
  const [start, end] = value.split("/") as [string, string?];
  return [start, end ?? start];
}

/** Whether `date` is the value, or in it. */
export function includes(value: string | null, date: string): boolean {
  if (value === null) return false;
  const [start, end] = endsOf(value);
  return !isOutside(date, start, end);
}

/** From `from` to the nearest disabled day on either side, without it. */
export function limitsAround(from: string, disabled: Iterable<string>): RangeLimits {
  let before: string | null = null;
  let after: string | null = null;
  for (const date of disabled) {
    const side = compareDates(date, from);
    if (side < 0 && (before === null || compareDates(date, before) > 0)) before = date;
    if (side > 0 && (after === null || compareDates(date, after) < 0)) after = date;
  }
  return {
    low: before === null ? null : addToDate(before, { days: 1 }),
    high: after === null ? null : addToDate(after, { days: -1 }),
  };
}

/** The range that the next pick would give: as far as it can go towards the day the user is on. */
export function previewOf(
  { anchor, over, low, high }: Choosing,
  min: string | null,
  max: string | null,
): string {
  return joinRange(anchor, clampDate(clampDate(over, min, max), low, high));
}

/**
 * Tells the day that the user moves to, by focus or by pointer, and `null` when the pointer leaves the
 * Grid. Not `pointerover`: it also comes when the days change under a pointer that rests, while
 * the user moves by key. Not for touch, where a day is picked and never hovered. `entered`: the focus came into
 * the Grid, and not by a press, whose click says what it did.
 */
export function listenOver(
  grid: HTMLElement,
  { dateOf, entry }: Pick<CalendarFocus, "dateOf" | "entry">,
  over: (date: string | null) => void,
  entered: () => void,
): () => void {
  let isPressed = false;
  const focused = (event: FocusEvent): void => {
    tell(event);
    const from = event.relatedTarget;
    if (!isPressed && !(from instanceof Node && grid.contains(from))) entered();
  };
  const tell = (event: Event): void => {
    if ((event as PointerEvent).pointerType === "touch") return;
    const date = dateOf(event.target);
    if (date !== null) over(date);
  };
  const left = (): void => over(null);
  // Shift+click picks the end: no text selection from the focused day to here. Focus moves as by a plain press.
  const press = (event: MouseEvent): void => {
    isPressed = true;
    setTimeout(() => (isPressed = false), 0);
    const date = event.shiftKey && event.button === 0 ? dateOf(event.target) : null;
    const day = date === null ? undefined : entry(date)?.element;
    if (day === undefined || isOnInteractive(day, event)) return;
    event.preventDefault();
    day.focus({ preventScroll: true });
  };
  grid.addEventListener("focusin", focused);
  grid.addEventListener("pointermove", tell);
  grid.addEventListener("pointerleave", left);
  grid.addEventListener("mousedown", press);
  return () => {
    grid.removeEventListener("focusin", focused);
    grid.removeEventListener("pointermove", tell);
    grid.removeEventListener("pointerleave", left);
    grid.removeEventListener("mousedown", press);
  };
}
