// What DateField and NumberField share, and in part Combobox: a visible text input whose draft speaks for itself through
// a hidden input (design/components/field-form.md 7.6). No directive: functions on elements.
import type { RefObject } from "react";
import { focusHasLeft } from "../focus-leave.js";

/** An open draft that no commit left in the field: its value without a guess. */
export interface Typing<V> {
  /** `null` for an empty text, and for one that is not a value (yet). */
  readonly value: V | null;
  readonly isRead: boolean;
  /**
   * Not read, but the next commit will settle it with no error (a two-digit year; a text that is no
   * number, which goes back to the saved one).
   */
  readonly isUnfinished: boolean;
  /**
   * A submission requested the value while the user was in the field. The text is as typed until the
   * blur, which requests nothing more.
   */
  readonly isCommitted?: boolean;
}

/**
 * On the visible input: the locale its text was written in. At hydration it is the server's, which
 * a text typed before is read with.
 */
export const LOCALE_ATTRIBUTE = "data-locale";

/** `Intl` has data for `tag`, so its texts are not those of another locale. */
export function isKnownLocale(tag: string | null): tag is string {
  try {
    return tag !== null && Intl.DateTimeFormat.supportedLocalesOf(tag).length > 0;
  } catch {
    return false;
  }
}

/** The user is not in the field: no blur will follow. */
export function hasLeft(visible: HTMLInputElement | null): boolean {
  return visible !== null && focusHasLeft(visible, (node) => node === visible);
}

/**
 * The browser's own message for a text in the wrong format, in its language, without a full stop at
 * the end (WebKit's has none).
 */
export function formatMismatchMessage(doc: Document): string {
  const input = doc.createElement("input");
  input.pattern = "(?!)";
  input.value = "-";
  return input.validationMessage.replace(/[.。]\s*$/, "");
}

/**
 * `own` (the message of a text that is not a value, `""` without one) as the hidden input's custom
 * validity, which is a Field's otherwise; then the hidden input's message on the visible one, which
 * is invalid in the same cases and gets the browser's report. `written`: what this wrote before.
 */
export function syncValidity(
  hidden: HTMLInputElement,
  visible: HTMLInputElement | null,
  own: string,
  written: RefObject<string>,
): void {
  if (written.current !== own) {
    written.current = own;
    hidden.setCustomValidity(own);
  }
  const message = hidden.validationMessage;
  if (visible !== null && visible.validationMessage !== message) visible.setCustomValidity(message);
}

/** What the Form asks about an edit in the visible input (field-form.md 3.2). */
export interface DraftEntry {
  /** The input that has the entry of the text. */
  readonly hidden: () => HTMLInputElement | null;
  /** The message of a text that the entry does not show, `""` without one. */
  readonly ownMessage: () => string;
}

const entries = new WeakMap<EventTarget, DraftEntry>();

/** The entry that follows the text of `visible`; `undefined` for every other control. */
export const draftEntryOf = (visible: EventTarget): DraftEntry | undefined => entries.get(visible);

/**
 * Hears an edit before every listener of the form, and React's: one that submits must find the
 * hidden input right. `refused`: a submission was refused. `entry`: for a control whose entry always
 * follows its text (not a Combobox, whose search has none). Returns the removal.
 */
export function listenToDraft(
  visible: HTMLInputElement,
  typed: (text: string, event: Event) => void,
  refused: () => void,
  entry?: DraftEntry,
): () => void {
  if (entry !== undefined) entries.set(visible, entry);
  const onInput = (event: Event) => typed(visible.value, event);
  visible.addEventListener("input", onInput, true);
  visible.addEventListener("invalid", refused, true);
  return () => {
    entries.delete(visible);
    visible.removeEventListener("input", onInput, true);
    visible.removeEventListener("invalid", refused, true);
  };
}
