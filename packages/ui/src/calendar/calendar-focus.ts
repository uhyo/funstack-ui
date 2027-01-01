// Focus in a Calendar's Grid (design/components/calendar.md 5, collection.md 17.4, 17.5): which day
// has it, and which day it is on its way to. Not React state: nothing renders from it. No
// directive: it touches the DOM only when called (conventions 7.1).
import { focusElement, matchesFocusVisible } from "../internal/collection/use-focus-repair.js";
import { hasFocus } from "../internal/kept-focus.js";

/** A mounted day. */
export interface CalendarDayEntry {
  readonly element: HTMLElement;
  /** Its own `disabled`, outside `min` / `max`, or busy: takes focus, is not picked. */
  unavailable: boolean;
}

export interface CalendarFocus {
  /** The Grid's ref: the listeners of 17.4 rule 2. Returns their removal. */
  readonly attach: (container: HTMLElement) => () => void;
  /** A day's layout effect. Returns the unregistration, which keeps focus in the Grid. */
  readonly register: (date: string, entry: CalendarDayEntry) => () => void;
  /** After a commit that changed which days show: puts focus where it belongs, before paint. */
  readonly settle: () => void;
  /** The Grid while it is mounted. */
  readonly container: () => HTMLElement | null;
  /** The mounted day `target` is, or is in. */
  readonly dateOf: (target: EventTarget | null) => string | null;
  /** The day a move went to that is not on screen yet. */
  readonly wanted: () => string | null;
  readonly drop: () => void;
  readonly entry: (date: string) => CalendarDayEntry | undefined;
  /** The day focus is on, on its way to, or would go to. */
  readonly current: () => string | null;
  /** The day that last had focus, on screen or not. */
  readonly last: () => string | null;
  /** A keyboard move: focus now if the day shows, else in the commit that shows it. */
  readonly goTo: (date: string) => void;
}

export function createCalendarFocus(
  /** The entry day's candidates after the last focused one: the chosen day, then today. */
  preferred: () => readonly (string | null)[],
): CalendarFocus {
  const days = new Map<string, CalendarDayEntry>();
  const dates = new WeakMap<Element, string>();
  let container: HTMLElement | null = null;
  let wanted: string | null = null;
  let last: string | null = null;
  /** Focus is put on the container for a moment: no hand-over. */
  let parking = false;

  const isHidden = (element: Element): boolean => element.closest("[hidden]") !== null;

  /** The entry of a day on screen: not one of the month that the busy days cover. */
  const shown = (date: string | null): CalendarDayEntry | null => {
    const entry = date === null ? undefined : days.get(date);
    return entry === undefined || isHidden(entry.element) ? null : entry;
  };

  const focusDay = (entry: CalendarDayEntry, visible: boolean): void => {
    focusElement(entry.element, { preventScroll: true, focusVisible: visible });
    if (visible && typeof entry.element.scrollIntoView === "function") {
      entry.element.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  const entryDate = (): string | null => {
    for (const date of [last, ...preferred()]) if (shown(date) !== null) return date;
    // Days of one month: their strings are in order.
    const onScreen = [...days.keys()].filter((date) => shown(date) !== null).sort();
    return onScreen.find((date) => !days.get(date)!.unavailable) ?? onScreen[0] ?? null;
  };

  const handOver = (visible: boolean): void => {
    const entry = shown(entryDate());
    if (entry !== null) focusDay(entry, visible);
  };

  const dateOf = (target: EventTarget | null): string | null => {
    let element = target instanceof Element ? target : null;
    for (; element !== null && element !== container; element = element.parentElement) {
      const date = dates.get(element);
      if (date !== undefined) return date;
    }
    return null;
  };

  return {
    attach(element) {
      container = element;
      const onFocusIn = (event: FocusEvent): void => {
        if (event.target === element) {
          element.setAttribute("tabindex", "0");
          if (!parking) handOver(matchesFocusVisible(element));
          return;
        }
        element.setAttribute("tabindex", "-1");
        const date = dateOf(event.target);
        if (date === null) return;
        last = date;
        // Arrived, or the user pressed another day meanwhile.
        wanted = null;
      };
      const onFocusOut = (event: FocusEvent): void => {
        const next = event.relatedTarget;
        if (next instanceof Node && element.contains(next)) return;
        // The window lost focus, not the day.
        if (event.target instanceof Element && hasFocus(event.target)) return;
        element.setAttribute("tabindex", "0");
        wanted = null;
      };
      element.addEventListener("focusin", onFocusIn);
      element.addEventListener("focusout", onFocusOut);
      // Focus from before the hydration (17.9).
      const active = element.ownerDocument.activeElement;
      if (active === element) handOver(matchesFocusVisible(element));
      else if (element.contains(active)) element.setAttribute("tabindex", "-1");
      return () => {
        element.removeEventListener("focusin", onFocusIn);
        element.removeEventListener("focusout", onFocusOut);
        if (container === element) container = null;
      };
    },
    register(date, entry) {
      days.set(date, entry);
      dates.set(entry.element, date);
      if (container !== null && date === (wanted ?? last) && shown(date) === entry) {
        const active = container.ownerDocument.activeElement;
        // The day of the same date takes over in this commit (the busy days by the loaded ones).
        if (active === container) {
          focusDay(entry, wanted !== null || matchesFocusVisible(container));
        } else if (wanted !== null && container.contains(active)) focusDay(entry, true);
      }
      return () => {
        if (days.get(date) === entry) days.delete(date);
        // Null when the Grid goes too: its ref is detached first.
        if (container === null || !container.isConnected) return;
        const active = entry.element.ownerDocument.activeElement;
        if (active === null || !entry.element.contains(active)) return;
        // Off the day before it leaves the DOM, so that focus is never on the body.
        const visible = matchesFocusVisible(active);
        parking = true;
        focusElement(container, { preventScroll: true, focusVisible: visible });
        parking = false;
      };
    },
    settle() {
      if (container === null) return;
      const active = container.ownerDocument.activeElement;
      if (active === null || !container.contains(active)) return;
      if (wanted !== null) {
        const entry = shown(wanted);
        if (entry !== null) focusDay(entry, true);
      } else if (active === container || isCovered(active)) {
        handOver(matchesFocusVisible(active));
      }
    },
    container: () => container,
    dateOf,
    wanted: () => wanted,
    drop() {
      wanted = null;
    },
    entry: (date) => days.get(date),
    current: () => wanted ?? dateOf(container?.ownerDocument.activeElement ?? null) ?? entryDate(),
    last: () => last,
    goTo(date) {
      const entry = shown(date);
      if (entry === null) wanted = date;
      else focusDay(entry, true);
    },
  };

  /** `active` is in the month that the busy days cover. */
  function isCovered(active: Element): boolean {
    const hidden = active.closest("[hidden]");
    return hidden !== null && hidden !== container && container!.contains(hidden);
  }
}
