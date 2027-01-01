"use client";
import { useCalendarRoot } from "../calendar/calendar-root.js";
import type { CalendarRootSingleProps, CalendarRootState } from "../calendar/calendar-root.js";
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
>;

/**
 * A `Calendar.Root` that has the picker's day, limits and locale. Render the parts of `Calendar` in it. A
 * pick is the picker's request. Owned keys: those of `Calendar.Root`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerCalendar(props: DatePickerCalendarProps) {
  const ctx = useDatePickerContext("DatePicker.Calendar");
  return useCalendarRoot({ ...props, ...ctx.calendar }, "DatePicker.Calendar", ctx.owner);
}

DatePickerCalendar.displayName = "DatePickerCalendar";
