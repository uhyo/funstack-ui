"use client";
import { flushSync } from "react-dom";
import { consumeEscape, isComposingKey, isEscapeRequest } from "../internal/escape-key.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import type { RefObject } from "react";
import type { PopoverRootValue } from "../internal/overlay/use-overlay-root.js";
import {
  enabledSequence,
  enabledValue,
  navigateVirtual,
  scrollActiveIntoView,
} from "../internal/collection/use-virtual-focus.js";
import type {
  PendingEdge,
  VirtualFocus,
  VirtualFocusRegistry,
} from "../internal/collection/use-virtual-focus.js";

export interface ComboboxKeyboardOptions {
  /** The Root's `disabled`, `readOnly`, `loop` and `allowCustomValue`. */
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly loop: boolean;
  readonly allowCustomValue: boolean;
  readonly popover: Pick<
    PopoverRootValue,
    "popupRef" | "requestOpen" | "requestClose" | "intended" | "deferred"
  >;
  readonly registry: VirtualFocusRegistry;
  readonly active: Pick<
    VirtualFocus,
    "activeRef" | "autoActiveRef" | "setActive" | "pendingEdgeRef" | "autoArmedRef"
  >;
  /** Accepts an option (design 5.2). `searched`: typing made it active, not the user (15.3). */
  readonly accept: (optionValue: string, event: Event, searched: boolean) => void;
  /** Free text as the value (design 5.3). Returns whether it dispatched. */
  readonly commitText: (event: Event, close: boolean) => boolean;
  /**
   * Escape with the listbox closed (design 8, conventions 15): writes back the committed value's
   * text, when the text differs from it. Returns whether it wrote.
   */
  readonly revertText: (event: Event) => boolean;
  /** In multiple mode (design 15.6): the keys that differ, and the chips. */
  readonly multiple: ComboboxMultipleKeys | undefined;
  /** The option an open by ArrowDown or ArrowUp goes to (design 5.1). */
  readonly openEdge: (edge: "first" | "last") => PendingEdge;
  /** Enter before the results for the text are there (design 6.6). */
  readonly early: ComboboxEarlyEnter;
}

/** An Enter kept until the results for the text decide it (design 6.6). */
export interface ComboboxEarlyEnter {
  /** The open of the user's own edit is still on its way: the user sees no listbox yet. */
  readonly opening: () => boolean;
  /**
   * Keeps an Enter pressed while `autoHighlight` still waits for the results of the typed text.
   * `false`: nothing to wait for.
   */
  readonly hold: (event: KeyboardEvent) => boolean;
  /** The Enter kept, if any, and no longer kept. */
  readonly take: () => KeyboardEvent | null;
  /** What an Enter does when no option matches: the text, with `allowCustomValue`, or nothing. */
  readonly settleWithText: (event: KeyboardEvent) => void;
}

/** What the Input's keys need from a `multiple` Root (design 15.6, 15.9). */
export interface ComboboxMultipleKeys {
  /** The text (urgent). */
  readonly textRef: RefObject<string>;
  /** At least one value is selected (optimistic): there is a chip. */
  readonly hasChips: () => boolean;
  /** Backspace in the empty input: remove the last chip and announce it. */
  readonly removeLast: (event: Event) => void;
  /** The inline-start arrow at the caret's start: focus the last chip. `false`: none mounted. */
  readonly focusLastChip: () => boolean;
  /** `allowCustomValue`: add the text as a value (or nothing if it is one) and clear it. */
  readonly addText: (event: Event) => void;
  /** Clear unmatched text (`"dismiss"`). */
  readonly clearText: (event: Event) => void;
}

/** The keys a read-only Input still handles: they move the caret or focus, never the value. */
const CARET_KEYS: ReadonlySet<string> = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/** Keys that do nothing by themselves: they do not end the wait of a held Enter. */
const MODIFIER_KEYS: ReadonlySet<string> = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph"]);

/** The caret is at the start of the input with nothing selected. */
function caretAtStart(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLInputElement)) return false;
  return target.selectionStart === 0 && target.selectionEnd === 0;
}

/** ArrowLeft, or ArrowRight when the input's computed direction is `rtl` (design 15.6). */
function isInlineStartArrow(event: KeyboardEvent): boolean {
  const target = event.target;
  const rtl =
    target instanceof Element &&
    target.ownerDocument.defaultView?.getComputedStyle(target).direction === "rtl";
  return event.key === (rtl ? "ArrowRight" : "ArrowLeft");
}

/**
 * The keyboard model of the Combobox Input (design/components/combobox.md 8), the counterpart of
 * `menu/use-menu-keyboard.ts`. A plain factory, not a hook (it calls none): the Root calls it on
 * every render. Returns the Input's `keydown` handler, which tells whether it handled the key.
 */
export function createComboboxKeyDown({
  disabled,
  readOnly,
  loop,
  allowCustomValue,
  popover,
  registry,
  active,
  accept,
  commitText,
  revertText,
  multiple,
  openEdge,
  early,
}: ComboboxKeyboardOptions): (event: KeyboardEvent) => boolean {
  const { activeRef, autoActiveRef, setActive, pendingEdgeRef, autoArmedRef } = active;

  // The arrow keys over the enabled options (17.3 rule 5); Home / End belong to the caret here.
  const move = (direction: "next" | "prev"): void => {
    const target = navigateVirtual(enabledSequence(registry), activeRef.current, direction, loop);
    if (target === undefined) return;
    setActive(target.value);
    scrollActiveIntoView(target);
  };

  // APG: the caret keys move visual focus to the input. Results still on their way do not take it
  // back (design 6.5): the user is editing the text, or means it.
  const toCaret = (): void => {
    if (popover.intended()) autoArmedRef.current = false;
    if (activeRef.current !== null) setActive(null);
  };

  /**
   * A held Enter ends with the next key (design 6.6): the text is committed or added before the key
   * does anything, IME keys and shortcuts included; Escape takes the Enter back. A further Enter
   * waits with it: how fast it comes must not decide. Returns whether `event` is used up.
   */
  const endHeldEnter = (event: KeyboardEvent): boolean => {
    if (MODIFIER_KEYS.has(event.key)) return false;
    const held = early.take();
    if (held === null) return false;
    if (event.key === "Enter" && !isComposingKey(event)) return early.hold(held);
    // Flushed: the key's own character goes into the emptied field.
    if (event.key !== "Escape") flushSync(() => early.settleWithText(held));
    return false;
  };

  const activeEnabled = (): string | null => enabledValue(registry, activeRef.current);

  return (event: KeyboardEvent): boolean => {
    if (disabled) return false;
    if (endHeldEnter(event)) {
      event.preventDefault();
      return true;
    }
    if (event.ctrlKey || event.metaKey) return false;
    // IME: the key belongs to the composition (Enter commits it, arrows pick a candidate).
    if (isComposingKey(event)) return false;
    // What the user sees, not what is intended: right after Escape the platform has hidden the
    // popup but the commit of the fact may not have landed, and an open that
    // is still committing shows nothing yet. Enter must submit and arrows must open in both.
    const isOpen = isPopoverOpen(popover.popupRef.current);
    // Read-only (conventions 3.6.1 rules 3, 8; combobox.md 11.1): no open, no pick, no commit,
    // no chip removal. The keys that only move focus or the caret keep working (the inline-start
    // arrow into the chips, Home / End); the closing keys too, so a popup a controlled parent
    // keeps open can still be closed: Escape (conventions 15, below) and Alt+ArrowUp, which
    // closes without accepting. Every other key is the platform's (not prevented: Enter submits).
    if (readOnly && !CARET_KEYS.has(event.key) && event.key !== "Escape") {
      if (event.key !== "ArrowUp" || !event.altKey || !isOpen) return false;
      event.preventDefault();
      popover.requestClose(event, "activate");
      return true;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (event.altKey) {
          if (!isOpen) popover.requestOpen(event, "activate");
        } else if (!isOpen) {
          pendingEdgeRef.current = openEdge("first");
          popover.requestOpen(event, "activate");
        } else {
          move("next");
        }
        return true;
      case "ArrowUp":
        event.preventDefault();
        if (event.altKey) {
          if (isOpen && multiple !== undefined) {
            // A pick toggles and does not close: Alt+ArrowUp only closes (design 15.6).
            popover.requestClose(event, "activate");
          } else if (isOpen) {
            const current = activeEnabled();
            if (current !== null) accept(current, event, autoActiveRef.current);
            else popover.requestClose(event, "activate");
          }
        } else if (!isOpen) {
          pendingEdgeRef.current = openEdge("last");
          popover.requestOpen(event, "activate");
        } else {
          move("prev");
        }
        return true;
      case "Enter": {
        // A held key acts once: its repeats do not toggle again, nor submit the form after the
        // pick or the commit that closed the listbox or emptied the text.
        if (event.repeat) {
          event.preventDefault();
          return true;
        }
        if (multiple !== undefined) {
          if (isOpen) {
            event.preventDefault();
            const current = activeEnabled();
            if (current !== null) accept(current, event, autoActiveRef.current);
            else if (!early.hold(event)) early.settleWithText(event);
            return true;
          }
          // An open on its way (requested, not committed yet: a slow `openChangeAction`, or the
          // keystroke's own open still rendering): the user typed a search and is about to
          // pick, so Enter is prevented and waits for the results (design 6.6), or without
          // `autoHighlight` does at once what it does in the shown listbox: `allowCustomValue`
          // adds the text, else it is kept (15.6). Not after Escape:
          // there the committed state is still open until the `toggle` fact runs, and Enter
          // keeps the closed rules below (design 8). With an empty text too: the Enter before may
          // have added the text, and a second one must not submit the form.
          if (popover.intended() && !popover.deferred) {
            event.preventDefault();
            if (!early.hold(event)) early.settleWithText(event);
            return true;
          }
          if (multiple.textRef.current === "") return false;
          if (allowCustomValue) {
            // The user is adding an item, not submitting the form (design 15.9).
            event.preventDefault();
            multiple.addText(event);
            return true;
          }
          // Unmatched text must not reach the submission (`required`, design 15.8): cleared in
          // one flush, then the key's default runs. A plain flushSync even while a view
          // transition runs: the submission reads the DOM in this task (conventions 5.5).
          flushSync(() => multiple.clearText(event));
          return false;
        }
        if (isOpen) {
          // An open listbox means the user is choosing: never submit from here.
          event.preventDefault();
          const current = activeEnabled();
          if (current !== null) accept(current, event, autoActiveRef.current);
          else if (!early.hold(event)) early.settleWithText(event);
          return true;
        }
        // The keystroke's own open is still on its way: as with the listbox shown (design 6.6), so
        // that the speed of the user decides neither the value nor a submission.
        if (early.opening()) {
          event.preventDefault();
          if (!early.hold(event)) early.settleWithText(event);
          return true;
        }
        // Closed: not prevented, so a form still submits. The key's default action (implicit
        // submission) must see the optimistic hidden value: Firefox submits before React's
        // scheduled flush of the optimistic render, so it is flushed here (design 5.3), even
        // while a view transition runs: the submitted value outranks the animation (conventions 5.5).
        if (allowCustomValue) flushSync(() => commitText(event, false));
        return false;
      }
      case "Backspace":
        // A held Backspace that emptied the text does not go on to eat chips (design 15.6).
        if (
          multiple !== undefined &&
          !event.repeat &&
          !event.altKey &&
          multiple.textRef.current === "" &&
          multiple.hasChips()
        ) {
          multiple.removeLast(event);
          return true;
        }
        return false;
      case "ArrowLeft":
      case "ArrowRight":
        if (
          multiple !== undefined &&
          !event.altKey &&
          !event.shiftKey &&
          isInlineStartArrow(event) &&
          caretAtStart(event.target) &&
          multiple.hasChips() &&
          multiple.focusLastChip()
        ) {
          event.preventDefault();
          toCaret();
          return true;
        }
        toCaret();
        return false;
      case "Escape":
        // Shown: the listbox's close watcher takes it and the text stays (design 8).
        if (isOpen || !isEscapeRequest(event)) return false;
        if (popover.intended() && !popover.deferred) {
          // An open on its way (the keystroke's own open still rendering, a slow
          // `openChangeAction`): the Escape is the listbox's as if it were shown. The open is
          // cancelled by a close request (nothing was shown, so no dismissal), the text stays,
          // and the key is consumed: an enclosing Dialog or Popover stays open (design 8).
          pendingEdgeRef.current = null;
          popover.requestClose(event, "activate");
          consumeEscape(event);
          return true;
        }
        // Closed, with edited text: the text reverts to the committed value's text and the key
        // is consumed, so an enclosing Dialog or Popover stays open (conventions 15).
        if (!revertText(event)) return false;
        consumeEscape(event);
        return true;
      case "Home":
      case "End":
        // Not prevented: the caret moves.
        toCaret();
        return false;
      default:
        return false;
    }
  };
}
