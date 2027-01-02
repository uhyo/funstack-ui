"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { DateObjects } from "../internal/date/calendar-date.js";
import type { Locale } from "../internal/date/format-date.js";
import type { DateFieldState } from "./date-field-root.js";

/** One input of the field: its texts, its two elements and its events. */
export interface DateInputBinding {
  /** What the Input's function props receive. In a range: the day and the text of this input. */
  readonly state: DateFieldState;
  /**
   * The day that the text on screen says, as its ISO string: what the hidden input holds after every
   * commit. The shown day, or a draft's, `null` for one that is not a date.
   */
  readonly textValue: string | null;
  /** The visible input's: the Root's, or a Field's control id. */
  readonly inputId: string;
  readonly name: string | undefined;
  /** As values of the hidden `<input type="date">`. */
  readonly min: string | undefined;
  readonly max: string | undefined;
  readonly required: boolean;
  readonly resetTargetValue: string;
  /** Inside a `Field.Root`: an error is shown, and it is about this input. */
  readonly invalid: boolean | undefined;
  readonly visibleRef: RefObject<HTMLInputElement | null>;
  readonly hiddenRef: RefObject<HTMLInputElement | null>;

  /** `input` on the visible input: the urgent draft. Twice for one event does nothing more. */
  readonly typed: (text: string) => void;
  /** After `typed`: commits a text that arrived while the input does not have the focus. */
  readonly commitUnfocused: (event: Event) => void;
  /** `byKey`: Enter, which retries a draft kept by `details.keepDraft()`; else a blur. */
  readonly commitDraft: (event: Event, byKey: boolean) => void;
  readonly keyDown: (event: KeyboardEvent) => void;
  /** Writes a day into the hidden input, then mirrors its validity onto the visible one. */
  readonly syncHidden: (date: string | null) => void;
  /** The message of a draft that is not a date, `""` without one (for the Field). */
  readonly ownMessage: () => string;
  /** The next commit will read the draft: no error shows for it (for the Field). */
  readonly isUnfinished: () => boolean;
  /** `invalid` on the visible input: a submission was refused. */
  readonly refuse: () => void;
}

export interface DateFieldContextValue {
  /** The state of the parts that belong to no input. In a range, the day and the text are the start's. */
  readonly state: DateFieldState;
  /** The only input, or the one with the start of a range. */
  readonly start: DateInputBinding;
  /** The input with the end of a range; `null` for a single day. */
  readonly end: DateInputBinding | null;
  readonly objects: DateObjects;
  readonly locale: Locale;
  readonly format: Intl.DateTimeFormatOptions;
  readonly form: string | undefined;
  readonly labelId: string;
  /** In a range the Label names the group, while it is mounted. */
  readonly registerLabel: () => () => void;
  readonly formatId: string;
  /** A `DateField.Format` is mounted: the inputs are described by it. */
  readonly formatPresent: boolean;
  /** Called by the Format from a layout effect with its text; returns the unregistration. */
  readonly registerFormat: (text: string) => () => void;
  /** Called by the Input from its mount layout effect (late mount reconciliation). */
  readonly onItemMounted: () => void;
}

export const DateFieldContext = createContext<DateFieldContextValue | null>(null);

export function useDateFieldContext(part: string): DateFieldContextValue {
  const context = use(DateFieldContext);
  if (context === null) throw new Error(`${part} must be rendered inside a DateField.Root.`);
  return context;
}

/** The input that a part is about. `range`: its prop, which only a range has. */
export function bindingOf(
  context: DateFieldContextValue,
  range: "start" | "end" | undefined,
): DateInputBinding {
  return range === "end" && context.end !== null ? context.end : context.start;
}
