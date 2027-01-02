"use client";
import { createContext, use } from "react";
import { useItemState } from "../internal/collection/use-collection-store.js";
import type {
  CollectionStore,
  SettledSnapshot,
  SnapshotFields,
} from "../internal/collection/use-collection-store.js";
import type { DateObjects } from "../internal/date/calendar-date.js";
import type { Locale } from "../internal/date/format-date.js";
import type { CalendarFocus } from "./calendar-focus.js";
import type { Choosing } from "./calendar-range.js";

/** What the days and the other parts render from (design/collection.md 17.11 rule 2). Days and months are ISO strings (design/dates.md 18.2). */
export interface CalendarSnapshot {
  /** The optimistic value: a day, or a range as one string (calendar.md 6). */
  readonly value: string | null;
  /** The committed value: a day is pending while its selection in the two differs. */
  readonly committed: string | null;
  /** The value action is in flight. */
  readonly pending: boolean;
  /** Between the two picks of a range; the value does not show then. */
  readonly choosing: Choosing | null;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly min: string | null;
  readonly max: string | null;
  /** `null`: not known (the server render without `today`, design/dates.md 18.6). */
  readonly today: string | null;
  readonly locale: Locale;
  readonly weekStartsOn: number;
}

/** In the Root's store and not in a context: `Calendar.Month` is a Suspense boundary that may hydrate late (calendar.md 10). */
export interface CalendarStoreState extends SnapshotFields<CalendarSnapshot> {
  /** The month that was asked for, urgent. `null`: not known yet. */
  readonly month: string | null;
  /** The asked month has not loaded and its busy days show (calendar.md 3.1). */
  readonly covering: boolean;
  /** Busy days are mounted, or the month is not known (`aria-busy`). */
  readonly busy: boolean;
  /** A `Calendar.Heading` is mounted (assumed until the first commit). */
  readonly hasHeading: boolean;
}

/** Only values that never change (collection.md 17.11 rule 1). */
export interface CalendarContextValue {
  readonly headingId: string;
  readonly instanceType: string;
  readonly store: CollectionStore<CalendarStoreState>;
  /** The Temporal objects the parts give out (design/dates.md 18.3 rule 2). */
  readonly objects: DateObjects;
  readonly focus: CalendarFocus;
  /** `selectionMode="range"`. */
  readonly isRange: boolean;
  /** A day on screen that has loaded tells whether its own `disabled` is on (calendar.md 6). */
  readonly knowDay: (date: string, disabled: boolean) => void;
  /** The user moved to a day, or (`null`) the pointer left the days. */
  readonly moveOver: (date: string | null) => void;
  /** The focus came into the Grid from elsewhere, by key. */
  readonly enterGrid: () => void;
  readonly registerHeading: () => () => void;
  readonly registerBusy: () => () => void;
  /** `Previous` / `Next`: one month back or on. */
  readonly stepMonth: (step: 1 | -1, event: Event) => void;
  /** A press on a day that can be picked. */
  readonly pick: (date: string, event: Event) => void;
  /** The Grid's `keydown` (calendar.md 5). */
  readonly keyDown: (event: KeyboardEvent) => void;
}

export const CalendarContext = createContext<CalendarContextValue | null>(null);

/** The item state as of the last settled action (collection.md 17.11 rule 1). */
export const CalendarSnapshotContext = createContext<SettledSnapshot<CalendarSnapshot> | null>(
  null,
);

/** The month whose content is rendered: changes only in a deferred render (calendar.md 2). */
export const CalendarShownMonthContext = createContext<string | null>(null);

/** The month a `Calendar.Days` draws: the shown one, or the asked one in the busy days. */
export const CalendarMonthScopeContext = createContext<string | null>(null);

/** Every day of the enclosing `Calendar.Days` is busy. */
export const CalendarBusyContext = createContext<boolean>(false);

export function useCalendarContext(part: string): CalendarContextValue {
  const context = use(CalendarContext);
  if (context === null) {
    throw new Error(`${part} must be rendered inside a Calendar.Root.`);
  }
  return context;
}

/** A part's own value of the item state (collection.md 17.11 rule 4). */
export function useCalendarState<R, K = undefined>(
  context: CalendarContextValue,
  select: (snapshot: CalendarSnapshot, key: K) => R,
  key?: K,
): R {
  const settled = use(CalendarSnapshotContext)!;
  return useItemState(context.store, settled, select, key as K);
}
