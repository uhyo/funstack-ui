"use client";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import { addToMonth, isMonthOutside } from "../internal/date/calendar-date.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useButtonRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useCalendarContext } from "./calendar-context.js";
import type { CalendarStoreState } from "./calendar-context.js";

/** State of `Calendar.Previous` and `Calendar.Next`. */
export interface CalendarPreviousState {
  /** The `disabled` prop, or the whole month is outside `min` and `max`. */
  readonly disabled: boolean;
}

/** State of `Calendar.Next`: the same as `CalendarPreviousState`. */
export type CalendarNextState = CalendarPreviousState;

/**
 * Props of `Calendar.Previous` (`Calendar.Next` takes the same props).
 *
 * @see https://ui.funstack.work/components/calendar
 */
export interface CalendarPreviousProps extends Omit<
  ComponentPropsWithRef<"button">,
  "type" | "disabled" | "onClick" | "className" | "style" | "children"
> {
  /**
   * The button does nothing (`aria-disabled`; it stays focusable).
   *
   * @defaultValue `false`, and `true` while the whole month is outside `min` and `max`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CalendarPreviousState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CalendarPreviousState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, CalendarPreviousState>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, CalendarPreviousState>;
}

/**
 * Props of `Calendar.Next`: the same as `CalendarPreviousProps`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export type CalendarNextProps = CalendarPreviousProps;

/** No month to go to: nothing of it can be picked, or Temporal has no such month. */
function isAtEnd({ month, snapshot }: CalendarStoreState, step: 1 | -1): boolean {
  const next = month === null ? null : addToMonth(month, { months: step });
  return next === null || isMonthOutside(next, snapshot.min, snapshot.max);
}

const isAtStart = (state: CalendarStoreState): boolean => isAtEnd(state, -1);
const isAtLast = (state: CalendarStoreState): boolean => isAtEnd(state, 1);

function useMonthButton(
  part: string,
  step: 1 | -1,
  label: string,
  props: CalendarPreviousProps,
): ReactNode {
  const { disabled: disabledProp = false, className, style, children, render, ...rest } = props;
  const { store, stepMonth } = useCalendarContext(part);
  const atEnd = useCollectionStore(store, step === 1 ? isAtLast : isAtStart);
  const avail = availability(rest, render, { disabled: disabledProp || atEnd });
  const { disabled } = avail;
  return useButtonRender<ComponentPropsWithRef<"button">, CalendarPreviousState>({
    defaultElement: "button",
    render,
    state: { disabled },
    className,
    style,
    children,
    props: { "aria-label": label, ...rest },
    libraryProps: {
      ...(rendersButton(render) ? { type: "button" as const } : {}),
      // Focus stays on it when the last month is reached.
      ...disabledButton(render, avail, { alwaysFocusable: true }).props,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (!event.defaultPrevented) stepMonth(step, event.nativeEvent);
      },
      "data-disabled": dataAttr(disabled),
    } as Partial<ComponentPropsWithRef<"button">> & DataAttributes,
    unavailable: avail.unavailable,
  });
}

/**
 * Shows the month before: `<button type="button">` with the default `aria-label` `"Previous
 * month"` (design/components/calendar.md 1). Focus stays on it. `aria-disabled` when the whole
 * month is before `min`.
 *
 * Owned keys (conventions 1.2): `type`, `disabled`, `aria-disabled`, `onClick`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarPrevious(props: CalendarPreviousProps) {
  return useMonthButton("Calendar.Previous", -1, "Previous month", props);
}

CalendarPrevious.displayName = "CalendarPrevious";

/**
 * Shows the month after: as `Calendar.Previous`, with the default `aria-label` `"Next month"`
 * (design/components/calendar.md 1). `aria-disabled` when the whole month is after `max`.
 *
 * Owned keys (conventions 1.2): `type`, `disabled`, `aria-disabled`, `onClick`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/calendar
 */
export function CalendarNext(props: CalendarNextProps) {
  return useMonthButton("Calendar.Next", 1, "Next month", props);
}

CalendarNext.displayName = "CalendarNext";
