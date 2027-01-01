"use client";
import { useCallback, useDeferredValue, useInsertionEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callUrgentHandler } from "../internal/action/call-urgent-handler.js";
import type { ChangeReason, UrgentChangeHandler } from "../internal/types.js";
import { useModeWarnings } from "../internal/use-dev-warning.js";
import { useLatest } from "../internal/use-latest.js";
import type { ComboboxInputValueChangeDetails } from "./combobox-root-types.js";

export interface ComboboxTextOptions {
  /** The Root's props of the text. */
  readonly inputValue: string | undefined;
  readonly defaultInputValue: string | undefined;
  readonly onInputValueChange:
    | UrgentChangeHandler<string, ComboboxInputValueChangeDetails>
    | undefined;
  /**
   * The text at mount is the label of the selection (design 6.2 rule 1: a text given with a
   * non-null value). Read once.
   */
  readonly initialLabel: boolean;
}

export interface ComboboxText {
  /** The text in the input (urgent): the controlled `inputValue`, else the internal text. */
  readonly text: string;
  /**
   * The deferred search the mounted results are for: `useDeferredValue` of the text, or of
   * `""` while the text is the selection's own unedited label (design 6.2).
   */
  readonly query: string;
  /** The text is the selection's own unedited label (design 6.2 rule 1). */
  readonly isLabel: boolean;
  /** The text last put there as the selection's label; `null` once it was edited. */
  readonly labelText: string | null;
  /** The results shown are for an older search (`search !== query`). */
  readonly stale: boolean;
  /** The latest text, for handlers, effects and code after an `await`. */
  readonly textRef: RefObject<string>;
  /**
   * Writes the text and calls `onInputValueChange` (design 2.2). `label`: the text is a label
   * put there for the current selection (design 6.2 rule 1), so it is no search until the user
   * edits it; any other write ends that.
   */
  readonly writeText: (
    next: string,
    reason: ChangeReason,
    event: Event | undefined,
    label?: boolean,
  ) => void;
  /**
   * Marks `text` as the selection's label without writing it (design 6.2 rule 1: the committed
   * free text of `allowCustomValue`, a form reset's text, a controlled parent's text given with
   * its value), or ends the mark (`null`).
   */
  readonly markLabel: (text: string | null) => void;
  /**
   * The number of `writeText` calls so far. The Root compares it across commits to tell a
   * controlled `inputValue` that answers a library write from one the consumer changed on its
   * own (design 2.3), and to forget a refreshed label's shown text at the next write.
   */
  readonly writeCountRef: RefObject<number>;
}

/**
 * The text of a combobox, the library's urgent lane (design/components/combobox.md 2.2 and 4):
 * the controlled or internal `inputValue`, its deferred `query`, and the write that calls
 * `onInputValueChange` synchronously, outside any transition.
 */
export function useComboboxText({
  inputValue,
  defaultInputValue,
  onInputValueChange,
  initialLabel,
}: ComboboxTextOptions): ComboboxText {
  const latest = useLatest({ inputValue, onInputValueChange });
  // An urgent state warns like every controllable state (conventions 3.1).
  useModeWarnings(inputValue !== undefined, defaultInputValue !== undefined, {
    component: "Combobox.Root",
    prop: "inputValue",
  });

  const [internalText, setInternalText] = useState(() => defaultInputValue ?? inputValue ?? "");
  const text = inputValue ?? internalText;
  // Design 6.2: the text the rule holds for, urgent, written in the same batch as the text.
  // `search` compares it with the text, so a controlled parent that changes the text alone
  // ends it too.
  const [labelText, setLabelText] = useState<string | null>(() =>
    initialLabel ? (defaultInputValue ?? inputValue ?? "") : null,
  );
  const isLabel = labelText !== null && labelText === text;
  const search = isLabel ? "" : text;
  const query = useDeferredValue(search);
  const stale = search !== query;
  const textRef = useRef(text);
  useInsertionEffect(() => {
    textRef.current = text;
  });
  const writeCountRef = useRef(0);

  /**
   * Writes the text (urgent) and calls `onInputValueChange` synchronously (design 2.2), under the
   * handler rule (`callUrgentHandler`: a throw or a returned promise's rejection goes to
   * `reportError`, the write above stands).
   */
  const writeText = useCallback(
    (next: string, reason: ChangeReason, event: Event | undefined, label = false): void => {
      const props = latest.current;
      if (props.inputValue === undefined) setInternalText(next);
      setLabelText(label ? next : null);
      textRef.current = next;
      writeCountRef.current++;
      const handler = props.onInputValueChange;
      if (handler === undefined) return;
      callUrgentHandler(handler, next, createActionDetails(event, { reason }));
    },
    [latest],
  );

  const markLabel = useCallback((next: string | null): void => setLabelText(next), []);

  return { text, query, isLabel, labelText, stale, textRef, writeText, markLabel, writeCountRef };
}
