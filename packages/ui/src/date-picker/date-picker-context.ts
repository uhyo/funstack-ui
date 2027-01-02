"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { CalendarRootSingleProps } from "../calendar/calendar-root.js";
import type { CalendarOwner } from "../calendar/calendar-root.js";
import type { PopoverRootValue } from "../internal/overlay/use-overlay-root.js";

/** What the picker's own parts read. Its field parts read the `DateFieldContext` of the same Root. */
export interface DatePickerContextValue {
  readonly popover: PopoverRootValue;
  /** The Root's element: the popup is anchored to it. */
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly labelId: string;
  readonly registerLabel: () => () => void;
  /** The ids that name the popup; `undefined` without a label. */
  readonly labelledBy: string | undefined;
  readonly isRange: boolean;
  /** The value and the picks of the calendar. */
  readonly owner: CalendarOwner;
  /** What the calendar takes from the Root. */
  readonly calendar: Pick<
    CalendarRootSingleProps,
    "min" | "max" | "today" | "locale" | "weekStartsOn" | "disabled" | "readOnly"
  >;
  /** `disabled` or `readOnly`: the calendar cannot be opened. */
  readonly locked: boolean;
  /** Commits an open draft: called in the event that asks to open the popup (design 2.2). */
  readonly commitDraft: (event: Event) => void;
  /** Right before the popup shows: where focus returns to (design 3). */
  readonly prepareFocusReturn: () => void;
}

export const DatePickerContext = createContext<DatePickerContextValue | null>(null);

export function useDatePickerContext(part: string): DatePickerContextValue {
  const context = use(DatePickerContext);
  if (context === null) throw new Error(`${part} must be rendered inside a DatePicker.Root.`);
  return context;
}
