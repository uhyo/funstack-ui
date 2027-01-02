"use client";
import { useCallback, useMemo, useRef } from "react";
import { compareDates, parseDate } from "../internal/date/calendar-date.js";
import type { DateLike } from "../internal/date/date-like.js";
import { formatDate, formatDateInput, resolvedLocale } from "../internal/date/format-date.js";
import { isReadable, NUMERIC_DATE } from "../internal/date/read-date.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useLocaleWarning } from "../internal/use-locale-warning.js";
import { usePartPresence } from "../internal/use-part-presence.js";

const isDev = process.env.NODE_ENV !== "production";

function parseLimit(value: DateLike | undefined, name: string): string | null {
  return value === undefined ? null : parseDate(value, name);
}

export interface DateSettingsProps {
  readonly min?: DateLike | undefined;
  readonly max?: DateLike | undefined;
  readonly today?: DateLike | undefined;
  readonly locale?: string | readonly string[] | undefined;
  readonly format?: Intl.DateTimeFormatOptions | undefined;
}

/** The namespaces of the transition types. */
export const NAMESPACES = { DateField: "date-field", DatePicker: "date-picker" } as const;
export type DateComponent = keyof typeof NAMESPACES;

/** What the inputs of one Root share: the limits, and how a day is written. `component`: its name in messages. */
export function useDateSettings(props: DateSettingsProps, component: DateComponent) {
  const {
    min: minProp,
    max: maxProp,
    today: todayProp,
    locale: localeProp,
    format: formatProp = NUMERIC_DATE,
  } = props;
  const part = `${component}.Root`;
  const min = parseLimit(minProp, `${part} min`);
  const max = parseLimit(maxProp, `${part} max`);
  const today = parseLimit(todayProp, `${part} today`);
  // Memoised on their content: an inline object or array is a new one at every render.
  const localeKey = JSON.stringify(localeProp);
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const locale = useMemo(() => localeProp, [localeKey]);
  const formatKey = JSON.stringify(formatProp);
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const format = useMemo(() => formatProp, [formatKey]);
  const textOf = useCallback(
    (date: string | null) => (date === null ? "" : formatDateInput(date, locale, format)),
    [locale, format],
  );

  /** The text of the mounted `DateField.Format`, which the message of a text that is no date names. */
  const formatText = useRef<string | null>(null);
  const { present: formatPresent, register: registerFormatPart } = usePartPresence();
  const registerFormat = useCallback(
    (shown: string) => {
      formatText.current = shown;
      const unregister = registerFormatPart();
      return () => {
        formatText.current = null;
        unregister();
      };
    },
    [registerFormatPart],
  );

  // --- Development warnings ---------------------------------------------------------------------

  useDevWarning(
    min !== null && max !== null && compareDates(min, max) > 0,
    isDev && `${part}: \`min\` (${min}) is after \`max\` (${max}); no day is valid.`,
  );
  const readable = useMemo(
    () => !isDev || isReadable(locale, format, (date) => formatDate(date, locale, format)),
    [locale, format],
  );
  useDevWarning(
    !readable,
    isDev &&
      `${part}: the field cannot read its own text in this \`format\` ` +
        `("${formatDate("2026-09-05", locale, format)}"). Show the day, the month and the whole ` +
        'year, in numbers or names: `{ dateStyle: "long" }`, for example. A two-digit year ' +
        "is the same text for 1926 and 2026.",
  );
  useLocaleWarning(component, locale, resolvedLocale(locale));

  return { min, max, today, locale, format, textOf, formatText, formatPresent, registerFormat };
}

export type DateSettings = ReturnType<typeof useDateSettings>;
