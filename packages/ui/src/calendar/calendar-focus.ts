// Focus in a Calendar's Grid (design/components/calendar.md 5, collection.md 17.4, 17.5): which day
// has it, and which day it is on its way to. Not React state: nothing renders from it. No
// directive: it touches the DOM only when called (conventions 7.1).
import { focusElement, matchesFocusVisible } from "../internal/collection/use-focus-repair.js";
import { hasFocus } from "../internal/kept-focus.js";
import { isInPopup } from "../internal/popup-boundary.js";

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
  /** The chosen day comes first again when focus enters the Grid. */
  readonly forget: () => void;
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

  /**
   * The focused day is a Tab stop while the Grid is none. WebKit, in a popover with a `source`, takes
   * Tab from an element with `tabindex="-1"` to the first stop of the popover: the user could not leave it.
   */
  let stop: Element | null = null;
  const setStop = (element: Element | null): void => {
    if (stop === element) return;
    stop?.setAttribute("tabindex", "-1");
    stop = element;
    stop?.setAttribute("tabindex", "0");
  };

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

  /**
   * Other content of the Grid that has focus (the Retry of an error boundary, a button in a day)
   * may go in any commit: removed, or hidden by React while the content it gave way to loads. The
   * browser would leave focus on the body.
   */
  let watched: { readonly element: Element; readonly visible: boolean } | null = null;
  let observer: MutationObserver | null = null;

  const unwatch = (): void => {
    observer?.disconnect();
    observer = watched = null;
  };

  const watch = (element: Element): void => {
    // A day keeps its own focus (`register`), and a popup gives it back where it came from.
    if (dates.has(element) || isInPopup(container!, element)) return;
    watched = { element, visible: matchesFocusVisible(element) };
    observer = new MutationObserver(checkWatched);
    observer.observe(container!, {
      childList: true,
      subtree: true,
      attributeFilter: ["style", "hidden"],
    });
  };

  const isGone = (element: Element): boolean => {
    let at: Element | null = element;
    for (; at !== null && at !== container; at = at.parentElement) {
      if (at.hasAttribute("hidden") || (at as HTMLElement).style?.display === "none") return true;
    }
    return at === null;
  };

  /** In a microtask after the commit, before paint. */
  const checkWatched = (): void => {
    if (watched === null || container === null) return;
    const { element, visible } = watched;
    const active = container.ownerDocument.activeElement;
    const onBody = active === null || active === container.ownerDocument.body;
    if (!isGone(element)) {
      // The user left it for nothing else. (A button that became `disabled` loses focus too.)
      if (onBody && !element.matches(":disabled")) leave();
      return;
    }
    if (!onBody && active !== element) {
      // Someone moved focus on, with no `focusout` in some engines.
      if (!container.contains(active)) leave();
      return;
    }
    unwatch();
    const entry = shown(wanted ?? entryDate());
    if (entry !== null) focusDay(entry, visible);
    else park(visible);
  };

  /** Focus left the Grid. */
  const leave = (): void => {
    unwatch();
    setStop(null);
    container?.setAttribute("tabindex", "0");
    wanted = null;
  };

  /** On the Grid until a day is there. */
  const park = (visible: boolean): void => {
    parking = true;
    focusElement(container!, { preventScroll: true, focusVisible: visible });
    parking = false;
  };

  return {
    attach(element) {
      container = element;
      const onFocusIn = (event: FocusEvent): void => {
        unwatch();
        if (event.target === element) {
          setStop(null);
          element.setAttribute("tabindex", "0");
          if (!parking) handOver(matchesFocusVisible(element));
          return;
        }
        element.setAttribute("tabindex", "-1");
        const target = event.target as Element;
        setStop(dates.has(target) ? target : null);
        watch(target);
        // Other content is not waiting for a day: its Enter and Space are its own. The day is where
        // focus goes on.
        const date = dateOf(target) ?? wanted;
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
        // Some engines send this for an element on its way out of the document: known after it.
        if (next === null && watched !== null) queueMicrotask(checkWatched);
        else leave();
      };
      element.addEventListener("focusin", onFocusIn);
      element.addEventListener("focusout", onFocusOut);
      // Focus from before the hydration (17.9).
      const active = element.ownerDocument.activeElement;
      if (active === element) handOver(matchesFocusVisible(element));
      else if (element.contains(active)) {
        element.setAttribute("tabindex", "-1");
        setStop(dates.has(active!) ? active : null);
        watch(active!);
      }
      return () => {
        element.removeEventListener("focusin", onFocusIn);
        element.removeEventListener("focusout", onFocusOut);
        unwatch();
        setStop(null);
        // Hidden by an `<Activity>` with the focus in it: no `focusout` is heard any more.
        element.setAttribute("tabindex", "0");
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
        park(matchesFocusVisible(active));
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
    forget() {
      last = null;
    },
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
