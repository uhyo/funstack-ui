"use client";
import { useMemo } from "react";
import type { DateObjects } from "../internal/date/calendar-date.js";
import { dateInputValue } from "../internal/date/date-input-value.js";
import type { DateFieldContextValue, DateInputBinding } from "./date-field-context.js";
import type { DateFieldState } from "./date-field-root.js";
import type { DateSettings } from "./use-date-settings.js";

/** `min` and `max` as attributes of the hidden input. */
export function limitValue(limit: string | null): string | undefined {
  return limit === null ? undefined : dateInputValue(limit);
}

export interface DateFieldContextParts {
  readonly state: DateFieldState;
  readonly start: DateInputBinding;
  readonly end: DateInputBinding | null;
  readonly objects: DateObjects;
  readonly form: string | undefined;
  readonly settings: DateSettings;
  /** The Root's `useId()`. */
  readonly id: string;
  readonly registerLabel: () => () => void;
  readonly onItemMounted: () => void;
}

/** The context of both Roots, a single day's and a range's. */
export function useDateFieldContextValue(parts: DateFieldContextParts): DateFieldContextValue {
  const { state, start, end, objects, form, settings, id, registerLabel, onItemMounted } = parts;
  const { locale, format, formatPresent, registerFormat } = settings;
  return useMemo(
    () => ({
      state,
      start,
      end,
      objects,
      locale,
      format,
      form,
      labelId: `${id}-label`,
      registerLabel,
      formatId: `${id}-format`,
      formatPresent,
      registerFormat,
      onItemMounted,
    }),
    [
      state,
      start,
      end,
      objects,
      locale,
      format,
      form,
      id,
      registerLabel,
      formatPresent,
      registerFormat,
      onItemMounted,
    ],
  );
}
