"use client";
import { use, useCallback, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { FieldContext } from "../internal/form/field-context.js";
import { isAttempt } from "../internal/form/submission-attempt.js";
import { useLatest } from "../internal/use-latest.js";

export interface ComboboxPostOptions {
  readonly multiple: boolean;
  readonly allowCustomValue: boolean;
  /** Disabled or read-only: nothing is typed and nothing is refused. */
  readonly locked: boolean;
  /** The Root's (or the Field's) `name`. */
  readonly name: string | undefined;
  /** The optimistic selection: at most one value in single mode. */
  readonly values: readonly string[];
  /** Single mode: this text is the selection's (its label, or what the library put there as one). */
  readonly isSelectionText: (text: string) => boolean;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly hiddenRef: RefObject<HTMLInputElement | null>;
  /** The Input's `required`. */
  readonly requiredRef: RefObject<boolean>;
  /** The text of an `input` event: writes it into the Root's state. */
  readonly typed: (text: string, event: Event) => void;
}

export interface ComboboxPost {
  /** The message of a search text, which refuses the form; `""` for any other text. */
  readonly ownMessage: () => string;
  /** A search that no submission was refused for yet: no error shows (field-form.md 7.1). */
  readonly isUnfinished: () => boolean;
  /** The Input's `input` event, before every listener of the form: brings the form in step. */
  readonly edited: (text: string, event: Event) => void;
  /** Writes the text of an `input` event that React's `onChange` has not brought yet. */
  readonly adopt: () => void;
  /** React's `onChange`: writes the text, unless `adopt` did for this event. */
  readonly changedBy: (text: string, event: Event) => void;
  /** The Input's `invalid` event: from now on the error shows, until the next edit. */
  readonly refused: () => void;
  /** The text changed without an `input` event: brings the form in step, and tells the Field. */
  readonly changed: () => void;
  /** `multiple` with `allowCustomValue`: the hidden input of the typed text. */
  readonly textHiddenRef: RefObject<HTMLInputElement | null>;
}

/** `null` for an element around the input (a `render` mistake, warned about): it has no text. */
function textControl(element: HTMLInputElement | null): HTMLInputElement | null {
  return element !== null && "setCustomValidity" in element ? element : null;
}

/**
 * What the browser says, in its language, for an empty required `<select>` (design 11.1.1); the
 * English text where it says nothing.
 */
function selectMessage(doc: Document): string {
  const select = doc.createElement("select");
  select.required = true;
  return select.validationMessage || "Select an option from the list.";
}

/**
 * What a form posts while the user types (design/components/combobox.md 11.1.1): the hidden input
 * follows the text on screen, and a search text, which is no value, refuses the form through the
 * Input's custom validity. The text is read from the DOM: in the `input` event itself the Root has
 * not rendered it yet.
 */
export function useComboboxPost(options: ComboboxPostOptions): ComboboxPost {
  const latest = useLatest(options);
  const field = use(FieldContext);
  const notifyChange = field?.notifyChange;
  const inField = field !== null;
  const textHiddenRef = useRef<HTMLInputElement | null>(null);
  const wasRefused = useRef(false);
  /** The `input` event that the Root's state has not seen yet. */
  const unseen = useRef<Event | null>(null);
  const adopted = useRef<Event | null>(null);
  /** What this hook wrote into the Input's custom validity (the rest is the Field's or the app's). */
  const writtenMessage = useRef("");
  /** What the text adds to the selection, at the last sync: the Field hears of a change. */
  const told = useRef("");

  const ownMessage = useCallback((): string => {
    const { multiple, locked, name, values, isSelectionText, inputRef, requiredRef } =
      latest.current;
    const input = textControl(inputRef.current);
    if (input === null || locked || latest.current.allowCustomValue || input.value === "")
      return "";
    // It posts nothing and nobody asks for a value: not the form's business.
    if (!name && !inField && !requiredRef.current) return "";
    const isSearch = multiple
      ? requiredRef.current && values.length === 0
      : !isSelectionText(input.value);
    return isSearch ? selectMessage(input.ownerDocument) : "";
  }, [inField, latest]);

  const isUnfinished = useCallback(() => !wasRefused.current && ownMessage() !== "", [ownMessage]);

  const sync = useCallback(() => {
    const o = latest.current;
    const input = textControl(o.inputRef.current);
    if (input === null) return;
    const text = input.value;
    let posted = "";
    if (!o.multiple) {
      const selected = o.values[0] ?? "";
      const isDraft = !o.locked && !o.isSelectionText(text);
      const next = isDraft && (text === "" || o.allowCustomValue) ? text : selected;
      const hidden = o.hiddenRef.current;
      if (hidden !== null && hidden.value !== next) hidden.value = next;
      if (next !== selected) posted = `=${next}`;
    } else if (textHiddenRef.current !== null) {
      const isValue = !o.locked && text !== "" && !o.values.includes(text);
      if (isValue) posted = `=${text}`;
      textHiddenRef.current.value = isValue ? text : "";
      // Without a name it posts nothing.
      textHiddenRef.current.name = isValue ? (o.name ?? "") : "";
    }
    const own = ownMessage();
    if (own === "") wasRefused.current = false;
    const written = writtenMessage.current;
    // Inside a Field it writes the same again, with its own messages where this one is empty.
    // Without one, a message that is not from here is the app's: it stays, and refuses too. (What a
    // disabled or read-only input has cannot be read.)
    const isOthers =
      !inField &&
      input.willValidate &&
      input.validity.customError &&
      input.validationMessage !== written;
    if (isOthers) writtenMessage.current = "";
    // Written again where an app clears the message at every `input`.
    else if (written !== own || (own !== "" && !input.validity.customError)) {
      writtenMessage.current = own;
      input.setCustomValidity(own);
    }
    told.current = `${own}${posted}`;
  }, [inField, latest, ownMessage]);

  const edited = useCallback(
    (_text: string, event: Event) => {
      unseen.current = event;
      if (latest.current.locked) return;
      wasRefused.current = false;
      sync();
    },
    [latest, sync],
  );

  // A submission in the `input` event itself comes before React's `onChange`, and a commit that it
  // causes (a pending state, an error) would write the old text back over the keystroke (#193).
  const adopt = useCallback(() => {
    const event = unseen.current;
    const input = textControl(latest.current.inputRef.current);
    unseen.current = null;
    if (event === null || input === null) return;
    adopted.current = event;
    latest.current.typed(input.value, event);
  }, [latest]);
  const changedBy = useCallback(
    (text: string, event: Event) => {
      unseen.current = null;
      if (adopted.current !== event) latest.current.typed(text, event);
      adopted.current = null;
    },
    [latest],
  );

  const refused = useCallback(() => {
    adopt();
    const input = textControl(latest.current.inputRef.current);
    // Not for a script's check, which can come while the user types (field-form.md 2.5). Without a
    // Field nobody asks for it.
    if (inField && input !== null && isUnfinished() && isAttempt(input)) wasRefused.current = true;
  }, [adopt, inField, isUnfinished, latest]);

  // After every commit: a pick, a revert, a rollback, a controlled change. React may have written
  // the selection into the hidden input again.
  const changed = useCallback(() => {
    const before = told.current;
    sync();
    if (told.current !== before) notifyChange?.(false);
  }, [notifyChange, sync]);
  useLayoutEffect(changed);

  return { ownMessage, isUnfinished, edited, adopt, changedBy, refused, changed, textHiddenRef };
}
