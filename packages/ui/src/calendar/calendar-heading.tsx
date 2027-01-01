"use client";
import { use, useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dayInMonth } from "../internal/date/calendar-date.js";
import { formatDate } from "../internal/date/format-date.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import {
  CalendarShownMonthContext,
  useCalendarContext,
  useCalendarState,
} from "./calendar-context.js";

/** State of `Calendar.Heading`. */
export interface CalendarHeadingState {
  /**
   * The month on screen. `null` in a server render that does not know it (no value, no month and no
   * `today`); the function form of `children` is not called then.
   */
  readonly month: Temporal.PlainYearMonth | null;
}

/**
 * Props of `Calendar.Heading`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarHeadingProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "className" | "style" | "children"
> {
  /**
   * `Intl.DateTimeFormat` options of the month's text.
   *
   * @defaultValue `{ month: "long", year: "numeric" }`
   */
  format?: Intl.DateTimeFormatOptions;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CalendarHeadingState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CalendarHeadingState>;
  /**
   * Content, or a function of the month.
   *
   * @defaultValue the month as text
   */
  children?: ReactNode | ((state: { readonly month: Temporal.PlainYearMonth }) => ReactNode);
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, CalendarHeadingState>;
}

const MONTH_AND_YEAR: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" };

/**
 * The shown month as text, `January 2027`: a polite live region that names the Root and the Grid
 * (design/components/calendar.md 1, 8). It changes together with the days.
 *
 * Owned key (conventions 1.2): `id`. Defaults the consumer's replace: `aria-live` (`"polite"`),
 * `aria-atomic` (`"true"`).
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarHeading({
  format = MONTH_AND_YEAR,
  className,
  style,
  children,
  render,
  ...rest
}: CalendarHeadingProps) {
  const ctx = useCalendarContext("Calendar.Heading");
  const { store, objects, registerHeading, headingId } = ctx;
  useLayoutEffect(registerHeading, [registerHeading]);
  const locale = useCalendarState(ctx, (s) => s.locale);
  // The month on screen: the asked one while its busy days show, else the one whose content does.
  const shown = use(CalendarShownMonthContext);
  const asked = useCollectionStore(store, (s) => (s.covering ? s.month : null));
  const iso = asked ?? shown;
  const month = iso === null ? null : objects.month(iso);

  let content: ReactNode = null;
  if (iso !== null && month !== null) {
    content =
      typeof children === "function"
        ? children({ month })
        : (children ?? formatDate(dayInMonth(iso, 1), locale, format));
  }
  return useRender<ComponentPropsWithRef<"div">, CalendarHeadingState>({
    defaultElement: "div",
    render,
    state: { month },
    className,
    style,
    children: content,
    props: { "aria-live": "polite", "aria-atomic": true, ...rest },
    libraryProps: { id: headingId },
  });
}

CalendarHeading.displayName = "CalendarHeading";
