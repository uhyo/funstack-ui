"use client";
import { useCalendarRoot } from "../calendar/calendar-root.js";
import type {
  CalendarRootProps,
  CalendarRootRangeProps,
  CalendarRootSingleProps,
  CalendarRootState,
} from "../calendar/calendar-root.js";
import { useDatePickerContext } from "./date-picker-context.js";

/** State of `DatePicker.Calendar`: `Calendar.Root`'s. */
export type DatePickerCalendarState = CalendarRootState;

/**
 * Props of `DatePicker.Calendar`: `Calendar.Root`'s without those that the picker's Root has.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export type DatePickerCalendarProps = Omit<
  CalendarRootSingleProps,
  | "selectionMode"
  | "value"
  | "defaultValue"
  | "valueChangeAction"
  | "min"
  | "max"
  | "today"
  | "locale"
  | "weekStartsOn"
  | "disabled"
  | "readOnly"
  | "name"
  | "form"
> & {
  /**
   * In a range: what a screen reader says after the first pick (`Calendar.Root`'s `announce`). `end` is
   * always `null`: the picker's Root announces the whole range.
   */
  announce?: CalendarRootRangeProps["announce"];
};

/**
 * A `Calendar.Root` that has the picker's day, limits and locale. Render the parts of `Calendar` in it. A
 * pick is the picker's request. Owned keys: those of `Calendar.Root`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerCalendar(props: DatePickerCalendarProps) {
  const ctx = useDatePickerContext("DatePicker.Calendar");
  const own = { ...props, ...ctx.calendar };
  return useCalendarRoot(
    (ctx.isRange ? { ...own, selectionMode: "range" } : own) as CalendarRootProps,
    "DatePicker.Calendar",
    ctx.owner,
  );
}

DatePickerCalendar.displayName = "DatePickerCalendar";
