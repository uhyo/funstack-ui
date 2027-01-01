"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { DateObjects } from "../internal/date/calendar-date.js";
import type { Locale } from "../internal/date/format-date.js";
import type { DateFieldState } from "./date-field-root.js";

export interface DateFieldContextValue {
  /** The state every part's function props receive. */
  readonly state: DateFieldState;
  /**
   * The day that the text on screen says, as its ISO string: what the hidden input holds after every
   * commit. The shown day, or a draft's, `null` for one that is not a date.
   */
  readonly textValue: string | null;
  readonly objects: DateObjects;
  readonly locale: Locale;
  readonly format: Intl.DateTimeFormatOptions;
  /** Ids: the visible input (the Root's, or a Field's control id) and the Format. */
  readonly inputId: string;
  readonly formatId: string;
  /** A `DateField.Format` is mounted: the Input is described by it. */
  readonly formatPresent: boolean;
  readonly name: string | undefined;
  readonly form: string | undefined;
  /** As values of the hidden `<input type="date">`. */
  readonly min: string | undefined;
  readonly max: string | undefined;
  readonly resetTargetValue: string;
  /** Inside a `Field.Root`: `data-invalid` on the Root and the Input. */
  readonly fieldInvalid: boolean | undefined;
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
  /** Called by the Format from a layout effect with its text; returns the unregistration. */
  readonly registerFormat: (text: string) => () => void;
  /** Called by the Input from its mount layout effect (late mount reconciliation). */
  readonly onItemMounted: () => void;
}

/**
 * On the visible input: the locale its text was written in. At hydration it is the server's, which
 * a text typed before is read with (field-form.md 7.6).
 */
export const LOCALE_ATTRIBUTE = "data-locale";

export const DateFieldContext = createContext<DateFieldContextValue | null>(null);

export function useDateFieldContext(part: string): DateFieldContextValue {
  const context = use(DateFieldContext);
  if (context === null) throw new Error(`${part} must be rendered inside a DateField.Root.`);
  return context;
}
