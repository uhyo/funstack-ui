"use client";
import {
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { commitWithAction } from "../internal/action/action-scope.js";
import type { ComponentPropsWithRef, CSSProperties, FocusEvent, ReactNode, RefObject } from "react";
import { afterDispatch } from "../internal/after-dispatch.js";
import { announce as speak } from "../internal/announce.js";
import { dataAttr } from "../internal/data-attr.js";
import { consumeEscape, isComposingKey, isEscapeRequest } from "../internal/escape-key.js";
import {
  formatMismatchMessage,
  hasLeft,
  isKnownLocale,
  LOCALE_ATTRIBUTE,
  syncValidity,
} from "../internal/form/draft-input.js";
import type { Typing } from "../internal/form/draft-input.js";
import { FieldContext } from "../internal/form/field-context.js";
import { mergeTokenLists } from "../internal/merge-props.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  DraftKeepable,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { resolveFieldDefaults, useFieldValueChange } from "../internal/form/use-field-control.js";
import { isAttempt } from "../internal/form/submission-attempt.js";
import { useFormOwnerEvent } from "../internal/form/use-form-owner-event.js";
import type { FormAssociatedElement } from "../internal/form/use-form-owner-event.js";
import { useLatest } from "../internal/use-latest.js";
import { syncValueTracker } from "../internal/form/sync-value-tracker.js";
import { useResetTarget } from "../internal/form/use-form-reset.js";
import { focusStaysIn, hasFocusIn, useLeftDraft } from "../internal/form/use-left-draft.js";
import { useLateCommit, useRefusalAdvice } from "../internal/form/use-late-commit.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import { useRegisterCount } from "../internal/use-register-count.js";
import { useNativeGroupReconciliation } from "../internal/form/use-native-group-reconciliation.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useHideEffect } from "../internal/action/use-hide-effect.js";
import { useStepCommit } from "../internal/action/use-step-commit.js";
import { keyStep, stepValue } from "./number-field-arithmetic.js";
import type { StepBounds } from "./number-field-arithmetic.js";
import { NumberFieldContext } from "./number-field-context.js";
import type {
  NumberFieldContextValue,
  NumberFieldSource,
  StepDirection,
} from "./number-field-context.js";
import { createNumberFormatter, formatKey } from "./number-field-format.js";
import type { NumberFormatter } from "./number-field-format.js";
import { useNumberFieldDevWarnings } from "./use-number-field-dev-warnings.js";

/** Details passed as the second argument of `valueChangeAction` (a step). */
export interface NumberFieldValueChangeDetails extends ActionDetails {
  /**
   * `"activate"`: the user typed, pressed a key, a button or turned the wheel (`details.event` is
   * the `focusout` / Enter `keydown` of a typed value, the `keydown` of a key, the `pointerdown` /
   * `pointerup` of a button (`undefined` for the repeats of a held button and for a hold that ended
   * at its bound), the `wheel` event). `"platform"`: a form reset (the `reset` event) or text typed
   * before hydration (`undefined`). `"dismiss"` (uncontrolled; `valueChangeAction` only): the value
   * this action last heard is no longer shown and the field shows this one again. The commit action
   * called `details.reject()` and the field reverted to the committed value, or a draft that the
   * commit action refused ended without a step: Escape, `disabled` / `readOnly` or a form reset to
   * the shown value.
   */
  readonly reason: ChangeReason;
  /** What produced the value: typed text, a button, a key, the wheel; `null` for "platform" and "dismiss". */
  readonly source: NumberFieldSource | null;
  /**
   * The field would be valid holding this value: its native constraints (`required`, `min`,
   * `max`, `step`) and, inside a Field, `validate`. Not a server error. Always `true` for typed
   * text: neither action is called for an invalid typed number, which stays in the field as a
   * draft (conventions 3.3.1). `false` for a form reset to an invalid value, and for a step that a
   * Field's `validate` refuses; of these two, `valueCommitAction` hears the reset only.
   */
  readonly valid: boolean;
}

/**
 * Details passed as the second argument of `valueCommitAction`: a type of its own, as Slider's
 * (conventions 9.4). Never `"dismiss"`.
 */
export interface NumberFieldValueCommitDetails extends ActionDetails {
  /**
   * `"activate"`: the user committed a gesture (a typed value's blur or Enter, a hold's release,
   * a key press, a wheel event). `"platform"`: a form reset (the `reset` event) or text typed
   * before hydration (`undefined`).
   */
  readonly reason: ChangeReason;
  /** What produced the value: typed text, a button, a key, the wheel; `null` for "platform". */
  readonly source: NumberFieldSource | null;
  /**
   * The field is valid with this value: its native constraints and, inside a Field, `validate`.
   * `false` only for a form reset to an invalid value (an empty `required` field).
   */
  readonly valid: boolean;
}

/** The state every NumberField part's function props receive (one object, Field's precedent). */
export interface NumberFieldState {
  /** The shown value: the gesture's value while one is open or in flight, else the optimistic value; `null` when empty. */
  readonly value: number | null;
  /** The shown text: the draft while the user is editing, else `value` formatted. */
  readonly text: string;
  /**
   * `text` is a draft a commit left unsaved (`data-unsaved` on the Root and the Input): the
   * value was invalid, or `valueCommitAction` failed or called `details.keepDraft()`. Stays while
   * the user types on; `false` once the draft is cleared (saved, reverted, dropped, a step), while
   * a new commit is pending, and whenever the text is the shown value's.
   */
  readonly unsaved: boolean;
  /** A step or commit dispatched through this NumberField is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or the enclosing Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop. */
  readonly readOnly: boolean;
  /** The `required` prop, or the enclosing Field's. */
  readonly required: boolean;
  /**
   * Inside a `Field.Root`: an error is shown for the field (`data-invalid` on the Root and the
   * Input). `false` outside.
   */
  readonly invalid: boolean;
}

/** State of `NumberField.Root` (conventions 9.4). */
export type NumberFieldRootState = NumberFieldState;
/** State of `NumberField.Input`. */
export type NumberFieldInputState = NumberFieldState;
/** State of `NumberField.Label`. */
export type NumberFieldLabelState = NumberFieldState;

/**
 * Props of `NumberField.Root`.
 *
 * @see https://ui.funstack.work/components/number-field
 */
export interface NumberFieldRootProps extends Omit<
  ComponentPropsWithRef<"div">,
  "defaultValue" | "role" | "className" | "style" | "children"
> {
  /** Controlled value; `null` is empty, `undefined` uncontrolled. */
  value?: number | null;
  /**
   * Initial value in uncontrolled mode, and its form-reset target (latest).
   *
   * @defaultValue `null` (empty)
   */
  defaultValue?: number | null;
  /**
   * Runs inside the Root's step transition on every step: the parse of valid typed text at commit,
   * each key press, each tick of a hold, each wheel event, each platform change, and `reason:
   * "dismiss"` when a value it heard is no longer shown: the revert after a commit action called
   * `details.reject()` (uncontrolled), or the end of a draft the commit action refused (Escape,
   * `disabled` / `readOnly`, a reset to the shown value). Keep it
   * cheap: adopt the value (`setValue(next)` in the sync prefix is a transition update), start a
   * deferred render. While a promise it returned is unsettled, only the newest step waits to be told.
   */
  valueChangeAction?: ChangeAction<number | null, NumberFieldValueChangeDetails>;
  /**
   * Never called with an invalid number of the user's, which stays in the field, unsaved, and is
   * committed when it becomes valid without another edit. A form reset is the one call with
   * `details.valid` `false`, when its target is invalid.
   * Runs inside the Root's commit transition once per gesture: a valid typed text's blur or Enter, a
   * hold's release, each key press, each wheel event, a form reset, text typed before hydration.
   * Where the save goes; uncontrolled state is committed when it resolves. A rejection keeps what
   * was entered as an unsaved draft (Enter tries again) and is reported to the nearest
   * `ActionErrorProvider`. `details.keepDraft(message?)` keeps it the same way and reports nothing;
   * inside a Field the message is its error. `details.reject()` reverts to the saved value. May be
   * a Server Function.
   */
  valueCommitAction?: ChangeAction<number | null, NumberFieldValueCommitDetails & DraftKeepable>;
  /** Native `min` on the hidden input (a constraint) and the lower bound of stepping. */
  min?: number;
  /** Native `max` on the hidden input (a constraint) and the upper bound of stepping. */
  max?: number;
  /**
   * The size of a step, on a grid from `min` (else `0`). When given, also a constraint (native
   * `step`): a typed number off the grid is invalid. Without it every number is valid.
   *
   * @defaultValue steps of `1`, or `0.01` when `format.style` is `"percent"`, and no constraint
   */
  step?: number;
  /**
   * The step of PageUp / PageDown and Shift+Arrow.
   *
   * @defaultValue `10 × step`
   */
  largeStep?: number;
  /**
   * `Intl.NumberFormatOptions` for the text: `style` `"decimal"` (default), `"percent"`,
   * `"currency"` (with `currency`), `"unit"` (with `unit`); fraction digits, grouping, sign
   * display. `notation: "compact"` is a dev warning (unparsable).
   */
  format?: Intl.NumberFormatOptions;
  /**
   * BCP 47 tag(s). Pass the page's `lang`; a dev warning fires when
   * `document.documentElement.lang` disagrees and this prop is absent.
   *
   * @defaultValue the runtime's locale (`Intl.NumberFormat().resolvedOptions().locale`)
   */
  locale?: string | readonly string[];
  /**
   * Step with the mouse wheel while the input is focused.
   *
   * @defaultValue `false`
   */
  stepOnWheel?: boolean;
  /**
   * Native `name` on the hidden input.
   *
   * @defaultValue the Field's `name` inside a `Field.Root`
   */
  name?: string;
  /** Native `form` on the hidden input. */
  form?: string;
  /**
   * Disables both inputs and the buttons; inherited by every part.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * Native `readonly` on both inputs; no stepping (buttons disabled, keys and wheel inert).
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /**
   * Native `required` on the hidden input (empty is `valueMissing`); or the Field's.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /**
   * What is announced (`ariaNotify()`) after a key press, a wheel event, a click activation and a
   * hold's release. Return `null` to announce nothing.
   *
   * @defaultValue `(_, state) => state.text`
   */
  announce?: (value: number | null, state: NumberFieldState) => string | null;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, NumberFieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, NumberFieldState>;
  /** The parts. The function form receives the state. */
  children?: StateValue<ReactNode, NumberFieldState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, NumberFieldState>;
}

const STEP_TYPES = transitionTypes("number-field", "change");
const COMMIT_TYPES = transitionTypes("number-field", "commit");

/** A finite number, or `null` (`NaN` / `Infinity` are treated as empty). */
function sanitize(value: number | null | undefined): number | null | undefined {
  if (value === undefined || value === null) return value;
  return Number.isFinite(value) ? value : null;
}

/** The `details` fields of both actions. */
interface NumberFieldDetailsFields {
  readonly reason: ChangeReason;
  readonly source: NumberFieldSource | null;
}

function identity(value: number | null): number | null {
  return value;
}

/**
 * A draft a commit left in the field (conventions 3.3.1, 2.4.2): its text and the number the
 * hidden input holds for it. `"invalid"`: a typed value invalid at its commit, so no action
 * heard it. `"refused"`: what a commit refused with
 * `details.keepDraft()` asked for; Enter tries again, a blur does not. One object per commit, so
 * a settle acts only on the draft it was dispatched for.
 */
interface KeptDraft {
  readonly text: string;
  readonly value: number | null;
  readonly kind: "invalid" | "refused";
  /** Where the commit that left it came from. */
  readonly source: NumberFieldSource | null;
  readonly reason: ChangeReason;
}

/** The hidden input's value for `value`. */
function hiddenText(value: number | null): string {
  return value === null ? "" : String(value);
}

/**
 * Without a `min` the engine counts the steps of a number input from its `value` attribute, the
 * default value: 25 would be invalid with `defaultValue={19.99}`. The library counts from 0
 * (design 5.5), so the attribute is only there for a submission without JavaScript and while a form
 * reset reads it.
 */
function countStepsFromZero(hidden: HTMLInputElement): void {
  if (hidden.hasAttribute("min") || !hidden.hasAttribute("value")) return;
  const { value } = hidden;
  hidden.removeAttribute("value");
  // The value follows the attribute until something has been written.
  if (hidden.value !== value) hidden.value = value;
}

type Parse = NumberFormatter["parse"];

/**
 * Mount reconciliation's read of the visible input (design 4.5): the value the hydrated text
 * means, read in the locale that the server wrote it in (field-form.md 7.6). The client's own
 * formatting of `current` is `current`. Focused text is still being typed (even a partial `12,` or
 * `-`): handed to `adoptDraft`, never overwritten under the caret; the blur commits or reverts it by
 * the ordinary rule. Otherwise the parsed text, or, for another locale's formatting of the same
 * value or text that is no number, `current` with the client's text written back (react-dom kept the
 * hydrated DOM value). A text in a locale that is not known is no number.
 */
function readVisible(
  visible: HTMLInputElement | null,
  current: number | null,
  formatter: NumberFormatter,
  format: Intl.NumberFormatOptions | undefined,
  adoptDraft: (text: string, parse: Parse) => void,
): number | null {
  if (visible === null) return current;
  const domText = visible.value;
  const written = visible.getAttribute(LOCALE_ATTRIBUTE);
  visible.setAttribute(LOCALE_ATTRIBUTE, formatter.locale);
  if (domText === formatter.format(current)) return current;
  const parse: Parse =
    written === formatter.locale
      ? formatter.parse
      : isKnownLocale(written)
        ? createNumberFormatter(written, format).parse
        : () => undefined;
  if (!hasLeft(visible)) {
    adoptDraft(domText, parse);
    return current;
  }
  const parsed = parse(domText);
  if (parsed === undefined || Object.is(parsed, current)) {
    visible.value = formatter.format(current);
    return current;
  }
  return parsed;
}

/**
 * Owns the number field's state (design/components/number-field.md 2): the committed value
 * through `useControllableAction` with `valueCommitAction` (once per gesture), each step through
 * its own transition (`valueChangeAction`), the urgent draft text, the urgent value of the open
 * gesture (`live`), the press-and-hold, the formatter and parser, the announcements, mount
 * reconciliation and form reset (through the hidden input the Input renders).
 *
 * Owned keys (conventions 1.2): `role="group"`, `data-pending`, `data-unsaved`, `data-disabled`,
 * `data-invalid` (inside a Field). The group has no name of its own (design 1); a consumer's `aria-label` or
 * `aria-labelledby` passes through. The label names the Increment and Decrement buttons instead
 * (design 8.4).
 *
 * @see https://ui.funstack.work/components/number-field
 */
export function NumberFieldRoot(props: NumberFieldRootProps) {
  const {
    value: valueProp,
    defaultValue: defaultValueProp,
    valueChangeAction,
    valueCommitAction,
    min,
    max,
    step: stepProp,
    largeStep: largeStepProp,
    format,
    locale,
    stepOnWheel = false,
    name: nameProp,
    form,
    disabled: disabledProp = false,
    readOnly: readOnlyProp = false,
    required: requiredProp = false,
    announce,
    className,
    style,
    children,
    render,
    ...rest
  } = props;

  const value = sanitize(valueProp);
  const defaultValue = sanitize(defaultValueProp);

  // --- Format, bounds -----------------------------------------------------------------------

  const key = formatKey(format);
  const localeKey = locale === undefined ? "" : JSON.stringify(locale);
  // Memoised on the content of `format` and `locale`, not their identity (an inline object).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const formatter = useMemo(() => createNumberFormatter(locale, format), [localeKey, key]);
  const defaultStep = formatter.percent ? 0.01 : 1;
  const stepValid = stepProp === undefined || (Number.isFinite(stepProp) && stepProp > 0);
  const stepSize = stepProp !== undefined && stepValid ? stepProp : defaultStep;
  // Without the prop there is no grid to fit (design 5.6): 1 is only the size of a step.
  const stepConstraint = stepProp !== undefined && stepValid ? stepProp : "any";
  const largeStepValid =
    largeStepProp === undefined || (Number.isFinite(largeStepProp) && largeStepProp > 0);
  const largeStep = largeStepProp !== undefined && largeStepValid ? largeStepProp : 10 * stepSize;
  const bounds = useMemo<StepBounds>(
    () => ({
      min: Number.isFinite(min) ? min : undefined,
      max: Number.isFinite(max) ? max : undefined,
      step: stepSize,
    }),
    [min, max, stepSize],
  );

  // --- Field ----------------------------------------------------------------------------------

  // NumberField.Input registers the control (design 7.1); the Root only resolves the defaults.
  const fieldContext = use(FieldContext);
  const { disabled, required, readOnly, name } = resolveFieldDefaults(fieldContext, {
    name: nameProp,
    disabled: disabledProp,
    required: requiredProp,
    readOnly: readOnlyProp,
  });
  const fieldInvalid = fieldContext === null ? undefined : fieldContext.state.invalid;

  const id = useId();
  const inputId = fieldContext?.ids.control ?? `${id}-input`;
  const labelId = `${id}-label`;

  // --- State (design 2) -----------------------------------------------------------------------

  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const [kept, setKept] = useState<KeptDraft | null>(null);
  const keptRef = useRef<KeptDraft | null>(null);
  /** A commit left the draft unsaved (conventions 3.3.1 rule 9); survives an edit. */
  const [unsavedMark, setUnsavedMark] = useState(false);
  const unsavedRef = useRef(false);
  /** The refusal message handed to the Field (field-form.md 2.2), `undefined` for none. */
  const refusalRef = useRef<string | undefined>(undefined);
  const reportRefusal = fieldContext?.reportRefusal;
  const showCommitError = fieldContext?.showCommitError;
  /** What an uncommitted draft says so far: the form posts it, or is refused (field-form.md 7.6). */
  const [typing, setTyping] = useState<Typing<number> | null>(null);
  const typingRef = useRef<Typing<number> | null>(null);
  /** The open draft was begun in the server's locale, which is another one. */
  const draftParse = useRef<Parse | null>(null);
  /** A submission with the focus in the field is being committed: its step leaves the text. */
  const isLeaving = useRef(false);
  const [hold, setHold] = useState<StepDirection | null>(null);
  /** The value the next tick of a hold steps from. */
  const holdBase = useRef<number | null>(null);
  const holdRef = useRef<StepDirection | null>(null);
  const committingLate = useRef(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const visibleRef = useRef<HTMLInputElement | null>(null);
  const hiddenRef = useRef<HTMLInputElement | null>(null);

  const nextValidity = useNextValidity();
  const adviseRefusal = useRefusalAdvice("NumberField.Root");
  const rendersState = typeof children === "function" || typeof render === "function";
  const adviseUnseen = useCallback(() => {
    adviseRefusal(visibleRef.current, rendersState);
  }, [adviseRefusal, rendersState]);

  /** Hands the Field the refusal message, or withdraws it; in the caller's batch (same commit). */
  const showRefusal = useCallback(
    (message: string | undefined) => {
      if (refusalRef.current === message) return;
      refusalRef.current = message;
      reportRefusal?.(message);
    },
    [reportRefusal],
  );

  const markUnsaved = useCallback((on: boolean) => {
    if (unsavedRef.current === on) return;
    unsavedRef.current = on;
    setUnsavedMark(on);
  }, []);

  /**
   * Ends a kept draft (conventions 3.3.1): the hidden input returns to the shown value, and the
   * refusal message leaves (an edit, a commit, the end of the draft).
   */
  const dropKept = useCallback(() => {
    showRefusal(undefined);
    if (keptRef.current === null) return;
    keptRef.current = null;
    setKept(null);
  }, [showRefusal]);

  /** `valueChangeAction` heard a number that a refused commit left unsaved (design 4.1). */
  const previewed = useRef(false);
  const setTypingNumber = useCallback((next: Typing<number> | null) => {
    typingRef.current = next;
    setTyping(next);
  }, []);
  const clearDraft = useCallback(() => {
    previewed.current = false;
    draftParse.current = null;
    setTypingNumber(null);
    markUnsaved(false);
    dropKept();
    if (draftRef.current === null) return;
    draftRef.current = null;
    setDraft(null);
  }, [dropKept, markUnsaved, setTypingNumber]);
  /** The text stays as it is, and its number is requested. */
  const leave = useCallback(
    (next: number | null) => {
      previewed.current = false;
      markUnsaved(false);
      dropKept();
      setTypingNumber({ value: next, isRead: true, isUnfinished: false, isCommitted: true });
    },
    [dropKept, markUnsaved, setTypingNumber],
  );

  const ownMessage = useCallback((): string => {
    const visible = visibleRef.current;
    if (typingRef.current?.isRead !== false || readOnly || visible === null) return "";
    return formatMismatchMessage(visible.ownerDocument);
  }, [readOnly]);
  const isUnfinished = useCallback(() => typingRef.current?.isUnfinished === true, []);
  /** A submission was refused: from now on the error of an unfinished text shows, until an edit. */
  const inField = fieldContext !== null;
  const refuse = useCallback(() => {
    const typing = typingRef.current;
    const visible = visibleRef.current;
    if (!inField || typing?.isUnfinished !== true || visible === null) return;
    // Not for a script's check, which can come while the user types (field-form.md 2.5).
    if (isAttempt(visible)) typingRef.current = { ...typing, isUnfinished: false };
  }, [inField]);

  /** What this field wrote into the hidden input's custom validity (the Field owns the rest). */
  const writtenMessage = useRef("");
  /**
   * Writes `next` into the hidden input, then mirrors its validity onto the visible input, which
   * is invalid exactly when the hidden one is (6.2).
   */
  const resetting = useRef(false);
  const syncHidden = useCallback(
    (next: number | null) => {
      const hidden = hiddenRef.current;
      if (hidden === null) return;
      if (!resetting.current) countStepsFromZero(hidden);
      const text = hiddenText(next);
      if (hidden.value !== text) hidden.value = text;
      syncValidity(hidden, visibleRef.current, ownMessage(), writtenMessage);
    },
    [ownMessage],
  );

  /** Counts the drafts that ended on the saved number: the Field hears of no change of the value. */
  const [reverts, setReverts] = useState(0);
  const revertDraft = useCallback(
    (next: number | null) => {
      clearDraft();
      syncHidden(next);
      setReverts((n) => n + 1);
    },
    [clearDraft, syncHidden],
  );

  // The step and commit core (design 2.4), shared with Slider.
  const {
    shown,
    shownRef,
    optimistic,
    pending,
    pendingSource,
    step,
    commit,
    notifyDismiss,
    openGesture,
    captureGesture,
    takeEdit,
  } = useStepCommit<
    number | null,
    number | null,
    NumberFieldSource | null,
    NumberFieldDetailsFields
  >({
    controlled: value,
    defaultValue,
    initialValue: null,
    stepAction: valueChangeAction,
    // `keepDraft` is virtual: `useStepCommit` attaches it for this action (`onKeptDraft`).
    commitAction: valueCommitAction as
      | ChangeAction<number | null, NumberFieldValueCommitDetails>
      | undefined,
    stepTypes: STEP_TYPES,
    commitTypes: COMMIT_TYPES,
    warn: { component: "NumberField.Root", prop: "value" },
    // Typed, though a number: a card number, a phone number, a salary (conventions 16.7).
    log: { component: "NumberField", state: "value", typed: () => visibleRef.current },
    toShown: identity,
    fromShown: identity,
    equals: Object.is,
    details: (reason, source) => ({ reason, source }),
    // field-form.md 7.5: every step, the typed-text commit included, writes the hidden input in
    // `onStep` before its dispatch, and the hidden input still holds the value when the gesture's
    // commit follows; the native half is read there (a script-set value is checked against `min`,
    // `max`, `step` and `required`).
    isValid: () => nextValidity.native(hiddenRef.current),
    keepsLive: false,
    // Both are declared below; this runs in an event, long after the render.
    onInvalid: (next, source, reason) => {
      keepInvalid({
        text: formatter.format(next),
        value: next,
        kind: "invalid",
        source,
        reason,
      });
      // The channel heard the number as a step.
      previewed.current = true;
      if (reason === "platform") return;
      announceValue(next);
      // Spoken when the error appears, not again at each step from there.
      showCommitError?.(fieldInvalid !== true);
      adviseUnseen();
    },
    captured: hold !== null,
    // What the text can show is what the form posts (5.4): a step finer than the format's
    // digits is rounded like a typed value.
    normalize: (next) => (next === null ? next : formatter.round(next)),
    // A step clears the draft and writes the hidden input synchronously (section 6).
    onStep: (next, reason) => {
      const isOwnText = typingRef.current?.isCommitted === true;
      if (reason === "dismiss" && draftRef.current !== null && !isOwnText) {
        // A refused commit's revert: the text typed meanwhile stays (design, walkthrough 5), and
        // the hidden input keeps its number.
        previewed.current = false;
        return;
      }
      if (isLeaving.current) leave(next);
      else clearDraft();
      syncHidden(next);
    },
    // `announceValue` is declared below; this runs in an event, long after the render.
    onCommit: (next, source, reason) => {
      if (reason !== "activate" || source === "input" || source === null) return;
      if (!committingLate.current) announceValue(next);
    },
    // `keepRefused` is declared below; this runs at a settle, long after the render.
    onKeptDraft: (next, source, message) => keepRefused(next, source, message),
    // A submission left its text in the field. Not one that was edited since.
    onDropped: (saved) => {
      if (typingRef.current?.isCommitted !== true) return;
      commitWithAction(clearDraft);
      syncHidden(saved);
    },
  });

  const { keptNow, leaveField } = useLeftDraft({
    value,
    pending,
    isHeld: () => keptRef.current !== null || unsavedRef.current,
    isInside: () => holdRef.current !== null || hasFocusIn(rootRef.current ?? visibleRef.current),
    end: () => revertDraft(shownRef.current),
  });

  const text = draft ?? formatter.format(shown);
  // Never on a draft that is the shown value's text: a parent that adopted the number (one that
  // adopts every step) has nothing unsaved (number-field.md 4.1).
  const unsaved = unsavedMark && draft !== null && draft !== formatter.format(shown);
  // The refusal message lives only while the control is unsaved (conventions 2.4.2, "The
  // message"): a keepDraft() whose parent adopted the value left nothing unsaved, so the message
  // is withdrawn before paint. `unsavedMark` committed true means the keep's batch (which
  // reported the message) has committed, so a render before it cannot withdraw it early.
  useLayoutEffect(() => {
    if (unsavedMark && !unsaved && refusalRef.current !== undefined) showRefusal(undefined);
  }, [unsavedMark, unsaved, showRefusal]);

  // The value a button press steps from (4.3 step 3): the parsed draft while one is open.
  const textValue = kept !== null ? kept.value : typing !== null ? typing.value : shown;
  const stepBase = kept === null && typing?.isRead === false ? shown : textValue;

  const invalid = fieldInvalid === true;
  const state = useMemo<NumberFieldState>(
    () => ({ value: shown, text, unsaved, pending, disabled, readOnly, required, invalid }),
    [shown, text, unsaved, pending, disabled, readOnly, required, invalid],
  );

  // A step, a key and a typed commit fire no `input` / `change` on the element the Field hears
  // for the value (the hidden input is written by script): tell it at the commit (design 7.2).
  // A kept draft writes the hidden input with no committed value either (conventions 3.3.1).
  useFieldValueChange(kept ?? optimistic, takeEdit, { name });
  useFieldValueChange(reverts);

  const latest = useLatest({
    formatter,
    bounds,
    largeStep,
    disabled,
    readOnly,
    announce,
    state,
  });

  // --- Announcements (design 8.3) ---------------------------------------------------------------

  const announceValue = useCallback(
    (next: number | null) => {
      const visible = visibleRef.current;
      if (visible === null) return;
      const { announce: compose, formatter: f, state: s } = latest.current;
      const nextState: NumberFieldState = { ...s, value: next, text: f.format(next) };
      const message = compose === undefined ? nextState.text : compose(next, nextState);
      if (message !== null) speak(visible, message);
    },
    [latest],
  );

  /** The number of the open draft; `undefined` without one, and for a text that is no number. */
  const readDraft = useCallback((): number | null | undefined => {
    const open = draftRef.current;
    if (open === null) return undefined;
    return (draftParse.current ?? latest.current.formatter.parse)(open);
  }, [latest]);

  /** Set by `resolveBase`, read by `settleBase`. */
  const owesDismiss = useRef(false);
  /** The value a key or a button steps from: the parsed draft if one is open, else the shown value. */
  const resolveBase = useCallback((): number | null => {
    const parsed = readDraft();
    owesDismiss.current = previewed.current;
    if (draftRef.current !== null) clearDraft();
    return parsed === undefined ? shownRef.current : parsed;
  }, [clearDraft, readDraft, shownRef]);

  /**
   * A gesture from a kept draft whose first step lands on the shown value is no step: the draft
   * ended there, and the preview channel hears it as at any other end (conventions 3.3.1 rule 8).
   */
  const settleBase = useCallback(
    (stepped: boolean) => {
      const owed = owesDismiss.current;
      owesDismiss.current = false;
      if (stepped) return;
      revertDraft(shownRef.current);
      if (owed) notifyDismiss();
    },
    [notifyDismiss, revertDraft, shownRef],
  );

  /** A one-step gesture: a key press, a wheel event, a click activation. */
  const oneStep = useCallback(
    (compute: (base: number | null) => number | null, source: NumberFieldSource, event: Event) => {
      // At the bound already, on a number that was not saved: nothing moves.
      const kept = keptRef.current;
      if (kept?.kind === "invalid" && Object.is(compute(kept.value), kept.value)) return;
      const base = resolveBase();
      openGesture();
      settleBase(step(compute(base), source, "activate", event));
      commit(source, "activate", event);
    },
    [commit, openGesture, resolveBase, settleBase, step],
  );

  // --- Typing (design 4.1) ----------------------------------------------------------------------

  /**
   * An edit, in the `input` event itself: the hidden input has the number of the text when the event
   * reaches a form that submits from it.
   */
  const typed = useCallback(
    (next: string) => {
      if (draftRef.current === next) return;
      draftRef.current = next;
      setDraft(next);
      // An edit makes a kept draft an ordinary one again (conventions 3.3.1 rule 5); it stays
      // unsaved (rule 9).
      dropKept();
      const parsed = readDraft();
      const isRead = parsed !== undefined;
      setTypingNumber({ value: parsed ?? null, isRead, isUnfinished: !isRead });
      syncHidden(parsed ?? null);
    },
    [dropKept, readDraft, setTypingNumber, syncHidden],
  );

  /**
   * A commit refused with `details.keepDraft()` (design 4.1; conventions 2.4.2): what the gesture
   * reached is the draft again: the text as typed, or `format(next)` for a step; the hidden input
   * holds its number. Only when no draft is open. A transition update, entangled with the commit's
   * transition, so the draft, `data-unsaved`, the message and the end of `data-pending` are one
   * commit and the text on screen never changes; a keystroke meanwhile is applied after it.
   */
  const keepRefused = (
    next: number | null,
    source: NumberFieldSource | null,
    message: string | undefined,
  ): void => {
    previewed.current = true;
    // A submission's own text, not edited since.
    const left = typingRef.current?.isCommitted === true ? draftRef.current : null;
    if (draftRef.current !== null && left === null) return;
    // `format(next)` for every gesture, typed text included: the text the commit showed while it
    // was pending, so nothing on screen changes (conventions 2.4.2 item 4).
    const text = left ?? formatter.format(next);
    // The reason is only used for an invalid one.
    const token: KeptDraft = { text, value: next, kind: "refused", source, reason: "activate" };
    draftRef.current = text;
    keptRef.current = token;
    keptNow(true);
    typingRef.current = null;
    unsavedRef.current = true;
    refusalRef.current = message;
    commitWithAction(() => {
      setDraft(text);
      setKept(token);
      setTyping(null);
      setUnsavedMark(true);
      reportRefusal?.(message);
    });
  };

  /**
   * An invalid value stays in the input as a kept draft and no commit action is called (conventions
   * 3.3.1). The hidden input holds its number already.
   */
  const keepInvalid = useCallback(
    (token: KeptDraft) => {
      draftRef.current = token.text;
      setDraft(token.text);
      setTypingNumber(null);
      keptRef.current = token;
      setKept(token);
      keptNow();
      showRefusal(undefined);
      markUnsaved(true);
    },
    [keptNow, markUnsaved, setTypingNumber, showRefusal],
  );

  const commitDraft = useCallback(
    (event: Event, byKey: boolean) => {
      const open = draftRef.current;
      if (open === null) return;
      const { formatter: f, disabled: off, readOnly: ro } = latest.current;
      // An autosave or Ctrl+S does not touch the text under the caret (field-form.md 7.6).
      const stays = event.type === "submit" && !hasLeft(visibleRef.current);
      const isCommitted = typingRef.current?.isCommitted === true;
      if (isCommitted && stays) return;
      // A draft refused by `keepDraft()` and unchanged since: a blur leaves it, Enter tries again
      // (conventions 2.4.2 item 7). While pending, the refused number is still the shown one: the
      // rollback has not committed.
      const isRefused = keptRef.current?.kind === "refused" && !byKey;
      if (isRefused && latest.current.state.pending) return;
      const parsed = readDraft();
      const isShown = Object.is(parsed, shownRef.current);
      if (stays && !off && !ro && (parsed === undefined || isShown)) {
        if (isShown) leave(shownRef.current);
        return;
      }
      // Unparsable: revert to the committed value's text, no dispatch, no error.
      if (off || ro || parsed === undefined || isShown || (isCommitted && !byKey)) {
        revertDraft(shownRef.current);
        return;
      }
      if (isRefused) return;
      // An invalid typed value stays a draft and neither action is called (conventions 3.3.1; design
      // 4.1). The hidden input is written first: its validity is the field's (field-form.md 7.5).
      const next = parsed === null ? parsed : f.round(parsed);
      typingRef.current = null;
      if (!Object.is(next, shownRef.current)) {
        syncHidden(next);
        if (!nextValidity.native(hiddenRef.current)) {
          if (keptRef.current?.kind !== "invalid") {
            keepInvalid({
              text: open,
              value: next,
              kind: "invalid",
              source: "input",
              reason: "activate",
            });
          }
          showCommitError?.(byKey && (event as KeyboardEvent));
          adviseUnseen();
          return;
        }
      }
      openGesture();
      isLeaving.current = stays;
      try {
        step(parsed, "input", "activate", event);
        commit("input", "activate", event);
      } finally {
        isLeaving.current = false;
      }
      // The edit was the typing, before this submission, which has its value (field-form.md 3.2).
      if (event.type === "submit") takeEdit();
    },
    [
      adviseUnseen,
      commit,
      showCommitError,
      keepInvalid,
      latest,
      leave,
      nextValidity,
      openGesture,
      readDraft,
      revertDraft,
      shownRef,
      step,
      syncHidden,
      takeEdit,
    ],
  );

  /** Text that arrives without the focus (autofill, a script): no blur will follow. */
  const commitUnfocused = useCallback(
    (event: Event) => {
      if (hasLeft(visibleRef.current)) commitDraft(event, false);
    },
    [commitDraft],
  );

  // A submission is a commit. Only of a draft that no commit has seen: a kept one is as it was.
  useFormOwnerEvent(hiddenRef, "submit", (event) => {
    if (keptRef.current === null) commitDraft(event, false);
  });

  // A kept invalid number that became valid with no edit (conventions 3.3.1 rule 6): one gesture, as
  // Enter on it would be, but nothing is announced: the user is elsewhere.
  useLateCommit({
    element: hiddenRef,
    owns: (node) => node === visibleRef.current || node === hiddenRef.current,
    isOpen: () => draftRef.current !== null,
    isKept: () => keptRef.current?.kind === "invalid" && holdRef.current === null,
    isValid: () => {
      syncHidden(keptRef.current?.value ?? null);
      return nextValidity.native(hiddenRef.current);
    },
    commit: () => {
      const draft = keptRef.current;
      if (draft === null) return;
      openGesture();
      // Equal to the shown value: a parent adopted it.
      if (!step(draft.value, draft.source, draft.reason, undefined)) clearDraft();
      committingLate.current = true;
      commit(draft.source, draft.reason, undefined);
      committingLate.current = false;
    },
  });

  /**
   * Ends a kept draft with no step of its own (Escape, `disabled` / `readOnly`, a reset to the
   * shown value; design 4.1): the draft is cleared, the hidden input returns to the shown value,
   * and a preview channel that is on an unsaved number hears one `"dismiss"` of the shown value.
   * Returns whether a kept draft ended; otherwise nothing happens.
   */
  const endKept = useCallback((): boolean => {
    if (keptRef.current === null) return false;
    const heard = previewed.current;
    clearDraft();
    syncHidden(shownRef.current);
    if (heard) notifyDismiss();
    return true;
  }, [clearDraft, notifyDismiss, shownRef, syncHidden]);

  // A controlled parent adopted the kept number (it takes every step): the field follows it again.
  const adopted = kept?.kind === "invalid" && Object.is(kept.value, shown) && hold === null;
  useLayoutEffect(() => {
    if (adopted) clearDraft();
  }, [adopted, clearDraft]);

  // `disabled` or `readOnly` turning on ends a kept draft, and an unsaved one the user typed on
  // (conventions 3.3.1 rule 5, 2.4.2 item 8); an open draft is dropped by its commit (4.1).
  useLayoutEffect(() => {
    if (!(disabled || readOnly)) return;
    if (!endKept() && unsavedRef.current) clearDraft();
  }, [disabled, readOnly, endKept, clearDraft]);

  // --- Keyboard and wheel (design 4.2, 4.4) ----------------------------------------------------

  const keyDown = useCallback(
    (event: KeyboardEvent) => {
      const { disabled: off, readOnly: ro, bounds: b, largeStep: large } = latest.current;
      // WebKit fires `compositionend` before the confirming keydown, which then has
      // `isComposing === false` and `keyCode === 229` (Combobox's guard).
      if (off || ro || isComposingKey(event)) return;
      if (event.key === "Enter") {
        commitDraft(event, true);
        return;
      }
      if (event.key === "Escape") {
        // An edited draft is reverted and the key consumed (design 4.2, conventions 15): the
        // comparison is on the text the user sees.
        const open = draftRef.current;
        if (!isEscapeRequest(event) || open === null) return;
        if (open === latest.current.formatter.format(shownRef.current)) return;
        const { isCommitted = false, value } = typingRef.current ?? {};
        if (isCommitted && Object.is(value, shownRef.current)) return;
        if (!endKept()) revertDraft(shownRef.current);
        consumeEscape(event);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const compute = keyStep(event.key, event.shiftKey, b, large);
      if (compute === null) return;
      event.preventDefault();
      oneStep(compute, "keyboard", event);
    },
    [commitDraft, endKept, latest, oneStep, revertDraft, shownRef],
  );

  const wheel = useCallback(
    (event: WheelEvent) => {
      const { disabled: off, readOnly: ro, bounds: b } = latest.current;
      const visible = visibleRef.current;
      if (off || ro || visible === null || event.deltaY === 0) return;
      // Only while the input is focused; unfocused, the page scrolls.
      if (visible.ownerDocument.activeElement !== visible) return;
      event.preventDefault();
      const n = event.deltaY < 0 ? 1 : -1;
      oneStep((v) => stepValue(v, n, b), "wheel", event);
    },
    [latest, oneStep],
  );

  // --- Buttons (design 4.3) ---------------------------------------------------------------------

  const endHold = useCallback(
    (direction: StepDirection, event: Event | undefined) => {
      if (holdRef.current !== direction) return;
      holdRef.current = null;
      setHold(null);
      commit(direction, "activate", event);
    },
    [commit],
  );

  const tickHold = useCallback(
    (direction: StepDirection, event: Event | undefined): boolean => {
      if (holdRef.current !== direction) return false;
      const { bounds: b } = latest.current;
      const n = direction === "increment" ? 1 : -1;
      const next = stepValue(holdBase.current, n, b);
      holdBase.current = next;
      settleBase(step(next, direction, "activate", event));
      // At the bound: end the hold now, before the button re-renders disabled (a disabled
      // element may not deliver the release).
      if (stepValue(next, n, b) === next) {
        endHold(direction, event);
        return false;
      }
      return true;
    },
    [endHold, latest, settleBase, step],
  );

  const beginHold = useCallback(
    (direction: StepDirection, event: Event): boolean => {
      const { disabled: off, readOnly: ro } = latest.current;
      if (off || ro || holdRef.current !== null) return false;
      const base = resolveBase();
      // A capture alone holds `live` on screen: start it from what is shown.
      captureGesture();
      holdBase.current = base;
      holdRef.current = direction;
      setHold(direction);
      return tickHold(direction, event);
    },
    [captureGesture, latest, resolveBase, tickHold],
  );

  const activate = useCallback(
    (direction: StepDirection, event: Event) => {
      const { disabled: off, readOnly: ro, bounds: b } = latest.current;
      if (off || ro || holdRef.current !== null) return;
      const n = direction === "increment" ? 1 : -1;
      oneStep((v) => stepValue(v, n, b), direction, event);
    },
    [latest, oneStep],
  );

  // --- Labels ---------------------------------------------------------------------------------

  const { count: labelCount, register: registerLabel } = useRegisterCount();
  // The label the step buttons append to their names (design 8.4): `NumberField.Label` while one
  // is mounted, then a Field's label.
  const buttonLabelIds = mergeTokenLists(
    labelCount > 0 ? labelId : undefined,
    fieldContext?.referencedIds.label,
  );

  // --- Residual browser paths: mount reconciliation and form reset (design 4.5, 6.4) ----------

  const resetTarget = useResetTarget(value, defaultValue) ?? null;
  const resetTargetText = hiddenText(resetTarget);

  const { onItemMounted } = useNativeGroupReconciliation<number | null>({
    element: hiddenRef as RefObject<FormAssociatedElement | null>,
    readCurrent: () =>
      readVisible(visibleRef.current, shownRef.current, formatter, format, (text, parse) => {
        draftParse.current = parse === formatter.parse ? null : parse;
        typed(text);
      }),
    readDefault: () => {
      // The reset algorithm wrote the text past react-dom's value tracker (rule 6).
      syncValueTracker(visibleRef.current);
      // A reset clears an open draft whatever the target. A kept draft whose reset dispatches
      // nothing (the target is the shown value) ends with a `"dismiss"` (design 4.1); one that
      // dispatches is ended by the reset's own step.
      if (!Object.is(resetTarget, shownRef.current) || !endKept()) clearDraft();
      return resetTarget;
    },
    base: () => shownRef.current,
    onPlatformChange: (next, event) => {
      openGesture();
      step(next, null, "platform", event);
      commit(null, "platform", event);
    },
    // Read-only (internal-hooks 3.8 rule 10): text restored by the browser is put back.
    readOnly,
    restore: () => {
      clearDraft();
      const visible = visibleRef.current;
      const text = formatter.format(shownRef.current);
      if (visible !== null && visible.value !== text) visible.value = text;
    },
    onResetEvent: (event) => {
      // react-dom rewrites a controlled text input's `defaultValue` after every update; the
      // visible text's reset target is written right before the reset algorithm reads it.
      const visible = visibleRef.current;
      if (visible !== null) visible.defaultValue = formatter.format(resetTarget);
      const hidden = hiddenRef.current;
      if (hidden === null) return;
      hidden.defaultValue = resetTargetText;
      resetting.current = true;
      // Registered before the library's own step after the reset, which then reads the validity
      // from the right base.
      afterDispatch(event, () => {
        resetting.current = false;
        countStepsFromZero(hidden);
      });
    },
  });

  // --- Development warnings -------------------------------------------------------------------

  useNumberFieldDevWarnings({
    value: valueProp,
    defaultValue: defaultValueProp,
    min,
    max,
    bounds,
    stepConstraint,
    stepValid,
    largeStepValid,
    formatter,
    locale,
  });

  // Hidden mid-hold (tabs.md 5.8): the button hears no release any more, so the hold ends here.
  useHideEffect(() => {
    if (holdRef.current !== null) endHold(holdRef.current, undefined);
  });

  // An unmount mid-hold leaves nothing behind (the buttons detach their own listeners).
  useEffect(
    () => () => {
      holdRef.current = null;
    },
    [],
  );

  // --- Render ---------------------------------------------------------------------------------

  const context = useMemo<NumberFieldContextValue>(
    () => ({
      state,
      bounds,
      stepBase,
      pendingSource: pending ? pendingSource : null,
      inputId,
      labelId,
      buttonLabelIds,
      name,
      form,
      allowsFractions: formatter.allowsFractions || !Number.isInteger(stepSize),
      stepOnWheel,
      stepConstraint,
      resetTargetText,
      fieldInvalid,
      visibleRef,
      hiddenRef,
      typed,
      commitDraft,
      keyDown,
      wheel,
      beginHold,
      tickHold,
      endHold,
      activate,
      syncHidden,
      hiddenValue: textValue,
      textLocale: formatter.locale,
      ownMessage,
      isUnfinished,
      refuse,
      commitUnfocused,
      registerLabel,
      onItemMounted,
    }),
    [
      state,
      bounds,
      stepBase,
      pending,
      pendingSource,
      inputId,
      labelId,
      buttonLabelIds,
      name,
      form,
      formatter,
      stepSize,
      stepOnWheel,
      stepConstraint,
      resetTargetText,
      fieldInvalid,
      typed,
      commitDraft,
      keyDown,
      wheel,
      beginHold,
      tickHold,
      endHold,
      activate,
      syncHidden,
      textValue,
      ownMessage,
      isUnfinished,
      refuse,
      commitUnfocused,
      registerLabel,
      onItemMounted,
    ],
  );

  const libraryProps: Partial<ComponentPropsWithRef<"div">> & DataAttributes = {
    role: "group",
    onBlur: (event: FocusEvent<HTMLDivElement>) => {
      if (!focusStaysIn(event.currentTarget, event.nativeEvent)) leaveField();
    },
    ...(fieldContext !== null ? { "data-invalid": dataAttr(fieldInvalid === true) } : {}),
    "data-pending": dataAttr(pending),
    "data-unsaved": dataAttr(unsaved),
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
  };

  const element = useRender<ComponentPropsWithRef<"div">, NumberFieldState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref: rootRef,
  });

  return <NumberFieldContext value={context}>{element}</NumberFieldContext>;
}

NumberFieldRoot.displayName = "NumberFieldRoot";
