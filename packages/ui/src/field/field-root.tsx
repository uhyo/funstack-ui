"use client";
import {
  use,
  useCallback,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, RefObject } from "react";
import { FieldContext, fieldDataAttributes, FormContext } from "../internal/form/field-context.js";
import { useFormPending } from "../internal/form/form-pending.js";
import type {
  FieldContextValue,
  FieldControlRegistration,
  FieldReferencedIds,
  FieldState,
  FormFieldRegistration,
  ReportedEdit,
} from "../internal/form/field-context.js";
import { reportDropped } from "../internal/action/report-dropped.js";
import { afterDispatch } from "../internal/after-dispatch.js";
import { flushSyncOutsideViewTransition } from "../internal/flush-sync.js";
import { announce } from "../internal/announce.js";
import { setFieldLabelId } from "../internal/form/field-label.js";
import { collectInvalid } from "../internal/form/focus-first-invalid.js";
import { shownText } from "../internal/form/shown-text.js";
import { currentPress, endPress, watchPresses } from "../internal/form/press-hold.js";
import type { Press } from "../internal/form/press-hold.js";
import { checkAtSubmission } from "../internal/form/submission-check.js";
import { isAttempt, watchSubmissions } from "../internal/form/submission-attempt.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useFormOwnerEvent } from "../internal/form/use-form-owner-event.js";
import { useFormReset } from "../internal/form/use-form-reset.js";
import { useLatest } from "../internal/use-latest.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { useRender } from "../internal/use-render.js";
import { useServerErrorVisibility } from "./use-server-error-visibility.js";
import {
  focusTargetOf,
  formDataWithin,
  normaliseErrorValue,
  snapshotValidity,
  UNREADABLE,
  supportsUserInvalid,
  VALID,
  validityElementOf,
  validityEquals,
} from "../internal/form/validity.js";
import type {
  FieldErrorValue,
  FieldValidity,
  ValidatableElement,
} from "../internal/form/validity.js";
import { arraysEqual } from "../internal/value-set.js";

export type { FieldState } from "../internal/form/field-context.js";
export type { FieldValidity } from "../internal/form/validity.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * A custom constraint: receives the field's submitted value (`formData.get(name)` as a string,
 * `""` when absent) and the whole form's `FormData`. Return a message (or several) for an error,
 * `null` / `undefined` / `""` for none.
 */
export type FieldValidate = (value: string, formData: FormData) => FieldErrorValue;

/**
 * Props of `Field.Root`.
 *
 * @see https://ui.funstack.work/components/field
 */
export interface FieldRootProps extends Omit<
  ComponentPropsWithRef<"div">,
  "className" | "style" | "children"
> {
  /**
   * Form field name: the control's default `name`, the key in `Form.Root errors`, and the entry `validate`
   * reads. Not for a range of dates, which has `startName` and `endName`.
   */
  name?: string;
  /**
   * Disables the control (native `disabled`) and marks every part `data-disabled`.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * Makes the control `required` (native) and marks every part `data-required`.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /**
   * Makes the control read-only (conventions 3.6.1) and marks every part `data-readonly`: the
   * value is focusable and submitted, the user cannot change it, and it never blocks a
   * submission (the control is barred from validation: `validate` is not run and a server error
   * does not block, though it is still shown).
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /**
   * A custom constraint, written into the control with `setCustomValidity`. Sync. Receives the
   * field's submitted value (`formData.get(name)` as a string, `""` when absent; for a range of dates
   * `"2027-01-10/2027-01-14"`, and it is not called for one date alone) and the whole
   * form's `FormData`, so a cross-field rule can read the other field. Outside a form it receives the
   * same value, and a `FormData` with the entries of this field only. Runs at mount, on every
   * `input` / `change` in the form (and a FUNSTACK control's value change), on blur, after a
   * reset, at a submission (on the values that are posted, whoever changed them), and in every commit in which this prop changed identity, so
   * a rule that reads outside state (a list that loads, a sibling value in React state) updates
   * on render. An inline function therefore re-runs on every render of the Field; wrap it in
   * `useCallback` to re-run only when its inputs change. Return a string
   * or strings for an error, `null` / `undefined` / `""` for none. Shown when the platform's
   * `:user-invalid` heuristic says so, like a native constraint. Not serialisable: a Field with
   * `validate` is rendered from a client component.
   */
  validate?: FieldValidate;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FieldState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FieldState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, FieldState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, FieldState>;
}

/** The urgent mirror of browser-owned validity (design 2.4). */
interface Mirror {
  readonly userInvalid: boolean;
  readonly validity: FieldValidity;
  readonly messages: readonly string[];
}

const NONE: readonly string[] = Object.freeze([]);
const INITIAL_MIRROR: Mirror = { userInvalid: false, validity: VALID, messages: NONE };
const NO_ERROR: ErrorView = { invalid: false, messages: NONE, validity: VALID };

/** What the Field shows for its error: the parts of `FieldState` that a press holds (design 2.4.1). */
type ErrorView = Pick<FieldState, "invalid" | "messages" | "validity">;

/** An `ErrorView` kept on screen during a press. */
interface HeldError {
  readonly view: ErrorView;
  /** The results seen until then: a newer one shows at once. */
  readonly settles: number;
}

interface RefreshOptions {
  /** The user edited the control: the server message is dropped from the slot at once. */
  readonly dismiss?: boolean;
  /** After a form reset: the user-validity flag is clear again. */
  readonly reset?: boolean;
  /** The form's data, if the caller has just read it. */
  readonly formData?: FormData;
  /** React may be running this in an effect, where an error of `validate` would unmount the page. */
  readonly inEffect?: boolean;
}

/** What `writeSlot` computed, for the mirror read that follows it. */
interface SlotRead {
  readonly el: ValidatableElement;
  readonly surface: ValidatableElement | null;
  readonly formData: FormData;
  /** The control's own message is in the slot (`ownMessage`). */
  readonly unreadable: boolean;
  readonly custom: readonly string[];
  readonly showServer: boolean;
  /** The server messages are in the slot: they block a submission. */
  readonly blocks: boolean;
}

function mirrorEquals(a: Mirror, b: Mirror): boolean {
  return (
    a.userInvalid === b.userInvalid &&
    validityEquals(a.validity, b.validity) &&
    arraysEqual(a.messages, b.messages)
  );
}

/**
 * Whether an Enter in `target` submits its form by the platform (implicit submission) and so runs
 * constraint validation. With Ctrl or Cmd the engines differ, which `collectInvalid` allows for.
 */
function submitsForm(target: HTMLElement, key: KeyboardEvent): boolean {
  if (key.ctrlKey || key.metaKey || key.defaultPrevented) return false;
  const form = target.tagName === "INPUT" ? (target as HTMLInputElement).form : null;
  if (form === null || form.noValidate) return false;
  const button = [...form.elements].find((element): element is HTMLButtonElement =>
    element.matches("button[type=submit], button:not([type]), input[type=submit]"),
  );
  return button !== undefined && !button.disabled && !button.formNoValidate;
}

/**
 * The element whose validity is real (field-form.md, `validityElement`): the control's
 * `validityElement` when it declares one, else the validatable element it renders.
 */
function validityTarget(registration: FieldControlRegistration): ValidatableElement | null {
  return registration.validityElement?.() ?? validityElementOf(registration.element);
}

/**
 * The element whose `:user-invalid` the user's interaction sets, and which has the messages: the control
 * itself, a group's first member, or the one at fault (`surface`).
 */
function surfaceOf(registration: FieldControlRegistration): ValidatableElement | null {
  return validityElementOf(registration.surface?.() ?? registration.element);
}

/** What a refused submission focuses in the control. */
function focusOf(registration: FieldControlRegistration | null): HTMLElement | null {
  return registration?.surface?.() ?? focusTargetOf(registration?.element ?? null);
}

/**
 * What `validate` reads (design 2.1, 7.5): the data of `el`'s form owner (of the controls in `root`,
 * the Field, without one).
 */
function formDataOf(el: ValidatableElement | null, root: Element): FormData {
  // Without an element of its own (a MultiSelect that is not `required`), the form around it.
  const owner = el === null ? root.closest("form") : el.form;
  return owner === null ? formDataWithin(root) : new FormData(owner);
}

/** The entry under `name` as a string (`""` when absent or a file). */
function entryOf(formData: FormData, name: string | undefined): string {
  const entry = name === undefined ? null : formData.get(name);
  return typeof entry === "string" ? entry : "";
}

/** The messages of `validate` for the value in `formData`, or for what the control reads itself. */
function judge(
  validate: FieldValidate,
  { readValue }: FieldControlRegistration,
  formData: FormData,
  name: string | undefined,
): readonly string[] {
  const value = readValue === undefined ? entryOf(formData, name) : readValue();
  return value === null ? NONE : normaliseErrorValue(validate(value, formData));
}

/** `FormData` entries as comparable strings; a `File` counts as unchanged (design 3.2 item 2). */
function entryStrings(entries: readonly FormDataEntryValue[]): string[] {
  return entries.map((entry) => (typeof entry === "string" ? entry : "\u0000file"));
}

/**
 * The field: a `div` that owns the ids, the urgent validity mirror, the custom-validity slot
 * (`validate` and the server error), the control registration and the native listeners
 * (design/components/field-form.md 2, 14). `data-pending` is the enclosing form's submission
 * (`useFormStatus`), the one part that folds the form channel into its own state, because a
 * Field has no action of its own.
 *
 * Owned keys (conventions 1.2): `data-invalid`, `data-disabled`, `data-required`,
 * `data-readonly`, `data-pending`.
 *
 * @see https://ui.funstack.work/components/field
 */
export function FieldRoot({
  name,
  disabled = false,
  required = false,
  readOnly = false,
  validate,
  className,
  style,
  children,
  render,
  ...rest
}: FieldRootProps) {
  const parent = use(FieldContext);
  const form = use(FormContext);
  useDevWarning(
    parent !== null,
    isDev &&
      "Field.Root: nested inside another Field.Root. A control registers with the nearest Field " +
        "only; give each control its own, sibling Field.",
  );
  const [control, setControl] = useState<FieldControlRegistration | null>(null);
  const ownNames = control?.names;
  useDevWarning(
    ownNames !== undefined && name !== undefined,
    isDev &&
      "Field.Root: `name` has no effect around a range of dates, which has two entries in the form. " +
        "Give the range `startName` and `endName`: the Field shows the server errors of both.",
  );
  useDevWarning(
    validate !== undefined && name === undefined && control !== null && ownNames === undefined,
    isDev &&
      "Field.Root: `validate` without `name`. `validate` receives `formData.get(name)`, which is " +
        'always "" without a name. Give the Field a `name`, also outside a form.',
  );

  const id = useId();
  const ids = useMemo(
    () => ({
      control: `${id}-control`,
      label: `${id}-label`,
      description: `${id}-description`,
      error: `${id}-error`,
    }),
    [id],
  );

  const formPending = useFormPending();

  // --- Registration -------------------------------------------------------------------------

  const controlRef = useRef<FieldControlRegistration | null>(null);
  /**
   * The control that unregistered last. A gesture an `<Activity>` interrupts ends after that
   * (internal-hooks.md 3.8 rule 12), and its value is still to be checked.
   */
  const leftControl = useRef<FieldControlRegistration | null>(null);
  /** The Field's own element; `null` if a function `render` drops the ref. */
  const rootRef = useRef<HTMLElement | null>(null);
  const warnedTwoControls = useRef(false);
  const registerControl = useCallback((registration: FieldControlRegistration) => {
    const current = controlRef.current;
    if (current !== null && current.element !== registration.element) {
      if (isDev && !warnedTwoControls.current) {
        warnedTwoControls.current = true;
        console.error(
          "Field.Root: two form controls registered in one Field. The first one is the " +
            "Field's control; give each control its own Field.Root.",
        );
      }
      return () => {};
    }
    controlRef.current = registration;
    leftControl.current = null;
    setControl(registration);
    return () => {
      if (controlRef.current !== registration) return;
      controlRef.current = null;
      leftControl.current = registration;
      setControl(null);
    };
  }, []);

  // The optional parts a control references (design 4.2, "Referenced only while mounted"): each
  // id is listed only while its part is mounted, assumed mounted until the first commit
  // (field-form.md 4.2).
  const { present: labelPresent, register: registerLabel } = usePartPresence();
  const { present: descriptionPresent, register: registerDescription } = usePartPresence();
  const {
    present: errorPresent,
    register: registerErrorPresence,
    countRef: errorCount,
  } = usePartPresence();
  const registerError = useCallback(() => {
    const unregister = registerErrorPresence();
    if (isDev && errorCount.current === 2) {
      console.error(
        "Field.Error: two Field.Error parts in one Field.Root. Render one; its function " +
          "`children` receives `validity` for per-constraint wording.",
      );
    }
    return unregister;
  }, [registerErrorPresence, errorCount]);

  // --- Server errors: shown, dismissed, re-armed, suppressed (design 3.4) -------------------

  const errors = form?.errors;
  const names = useMemo(() => ownNames ?? (name === undefined ? NONE : [name]), [ownNames, name]);
  const serverMessages = useMemo(
    () => names.flatMap((key) => normaliseErrorValue(errors?.[key])),
    [errors, names],
  );
  const serverKey = serverMessages.join("\n");
  const { serverShown, settles, dismiss, recordEdit, setSuppressNext } = useServerErrorVisibility(
    formPending,
    serverMessages,
    form?.failed ?? false,
  );

  // --- The mirror -----------------------------------------------------------------------------

  const [mirror, setMirror] = useState<Mirror>(INITIAL_MIRROR);
  /** The last mirror written: `refresh` compares against it, so an unchanged read renders nothing. */
  const mirrorRef = useRef<Mirror>(INITIAL_MIRROR);
  /** jsdom fallback for `:user-invalid` (design 2.2): `invalid` fired, cleared by a reset. */
  const attempted = useRef(false);
  /**
   * The element whose invalid value the user committed (conventions 3.3.1 rule 4): shown from then
   * on as after a submission attempt, until a reset. `:user-invalid` does not match for it
   * everywhere: for Ctrl+Enter in a textarea, a step or a drag, for example.
   */
  const commitAttempted = useRef<ValidatableElement | null>(null);
  /** The element the slot was last written on (a group's first member can change). */
  const slotElement = useRef<ValidatableElement | null>(null);
  /** The element that its message was mirrored to. */
  const slotMirror = useRef<ValidatableElement | null>(null);

  // Read-only, by the Field's prop or the control's own (the registration carries the resolved
  // value): barred from constraint validation, as HTML bars a read-only text input (conventions
  // 3.6.1 rule 5). The slot stays empty and the control's own events are not edits.
  const stateReadOnly = readOnly || (control?.readOnly ?? false);
  const latest = useLatest({
    name,
    names,
    validate,
    serverMessages,
    serverShown,
    formPending,
    form,
    readOnly: stateReadOnly,
  });
  /** `validate` threw in an effect, which is reported; until it answers again. */
  const ruleFailed = useRef(false);
  /** An edit of the control whose state write is pending (`refreshAfterEdit`): its dismissal. */
  const pendingEdit = useRef<(() => void) | null>(null);

  // --- While a press is on, the shown error does not change (design 2.4.1) --------------------

  const [held, setHeld] = useState<HeldError | null>(null);
  /** What the last commit shows, and the results it has seen. Written after the view is known. */
  const shownError = useRef<HeldError>({ view: NO_ERROR, settles });
  /** Lets go of the press that holds the error. */
  const release = useRef<(() => void) | null>(null);
  /** The press that a result of the form came in: it holds nothing any more. */
  const settledPress = useRef<Press | null>(null);
  const showNow = useCallback(() => {
    if (release.current === null) return;
    release.current();
    release.current = null;
    setHeld(null);
  }, []);
  /** Called before a write that can change what is shown: during a press, that stays. */
  const holdError = useCallback(() => {
    const doc = controlRef.current?.element.ownerDocument;
    const press = doc === undefined ? null : currentPress(doc);
    if (press === null || press === settledPress.current || release.current !== null) return;
    const onEnd = (late: boolean): void => {
      // One urgent write, before the next paint. Inside an event React flushes it itself.
      if (late) flushSyncOutsideViewTransition(showNow, doc);
      else showNow();
    };
    press.ends.add(onEnd);
    release.current = () => void press.ends.delete(onEnd);
    setHeld(shownError.current);
  }, [showNow]);
  // The Field goes, or is hidden.
  useLayoutEffect(() => showNow, [showNow]);

  /**
   * What an announcement says: the text that the `Field.Error` shows, as the app has written it (its
   * own words for `validity`, a translation). Read after React has rendered the error; `messages`
   * when the part shows no text, such as an icon alone.
   */
  const spokenError = useCallback(
    (messages: readonly string[]): string => {
      const root = controlRef.current?.element.getRootNode() as Partial<DocumentOrShadowRoot> & {
        getElementById?: (id: string) => Element | null;
      };
      const part = root?.getElementById?.(ids.error) ?? null;
      return (part === null ? "" : shownText(part)) || messages.join(" ");
    },
    [ids],
  );
  /** An error to speak in the commit that shows it: after a press that holds the one before (2.4.1). */
  const [speech, setSpeech] = useState<{
    readonly target: HTMLElement;
    readonly messages: readonly string[];
  } | null>(null);
  const spoken = useRef<typeof speech>(null);
  useLayoutEffect(() => {
    if (speech === null || speech === spoken.current || held !== null) return;
    spoken.current = speech;
    announce(speech.target, spokenError(speech.messages));
  }, [speech, held, spokenError]);

  /** Since the last result there was an edit in the form or a submission: no server error blocks. */
  const released = useRef(false);
  const settledAt = useRef(settles);
  useLayoutEffect(() => {
    if (settledAt.current === settles) return;
    settledAt.current = settles;
    released.current = false;
    const doc = controlRef.current?.element.ownerDocument;
    settledPress.current = doc === undefined ? null : currentPress(doc);
    showNow();
  }, [settles, showNow]);

  /**
   * Recomputes and writes the custom-validity slot (design 2.1). No React state is written, so it
   * is safe in any listener; `null` when there is no control (or no element to validate).
   */
  const writeSlot = useCallback(
    (options: RefreshOptions = {}): SlotRead | null => {
      const registration = controlRef.current;
      if (registration === null) return null;
      // The element whose validity is real (field-form.md, `validityElement`) and the
      // element whose `:user-invalid` the user's interaction sets; the same for every control but
      // NumberField.
      const surface = surfaceOf(registration);
      const el = validityTarget(registration);
      if (el === null) return null;
      const { name, validate, serverMessages, serverShown, readOnly } = latest.current;

      const formData = options.formData ?? formDataOf(el, rootRef.current ?? registration.element);
      const own = readOnly ? "" : (registration.ownMessage?.() ?? "");
      let custom: readonly string[] = NONE;
      if (validate !== undefined && !readOnly && own === "") {
        try {
          custom = judge(validate, registration, formData, name);
          ruleFailed.current = false;
        } catch (error) {
          if (options.inEffect !== true) throw error;
          // No answer, so no message, as at a submission (design 2.1).
          if (!ruleFailed.current) reportDropped(error);
          ruleFailed.current = true;
        }
      }

      // The slot (design 2.1): the server message while shown, else `validate`'s. An edit whose
      // dismissal is not written yet (2.4) already counts: a submission attempt before it
      // (an Enter in the next task) must not be blocked by the message the user edited away.
      const showServer = serverShown && options.dismiss !== true && pendingEdit.current === null;
      // It blocks only the values it is about (design 3.4).
      const blocks =
        own === "" &&
        showServer &&
        !released.current &&
        latest.current.form?.changedSinceSent(formData) !== true;
      if (slotElement.current !== null && slotElement.current !== el) {
        slotElement.current.setCustomValidity("");
        // A range whose other input is at fault now: this one may have an error of its own still.
        if (slotMirror.current !== slotElement.current) {
          slotMirror.current?.setCustomValidity(slotElement.current.validationMessage);
        }
      }
      slotElement.current = el;
      slotMirror.current = surface;
      // Read-only: nothing in the slot, so neither `validate` nor a server error blocks.
      el.setCustomValidity(
        readOnly ? "" : own !== "" ? own : blocks ? serverMessages.join("\n") : custom.join("\n"),
      );
      // Mirror onto the surface so its `:user-invalid` read below sees the new state (the control
      // writes the same derived value after each of its own writes).
      if (
        surface !== null &&
        surface !== el &&
        surface.validationMessage !== el.validationMessage
      ) {
        surface.setCustomValidity(el.validationMessage);
      }
      return { el, surface, formData, unreadable: own !== "", custom, showServer, blocks };
    },
    [latest],
  );

  /** Re-reads the slot and the mirror; returns the messages the Field shows for the control. */
  const refresh = useCallback(
    (options: RefreshOptions = {}): readonly string[] => {
      const read = writeSlot(options);
      if (read === null) {
        // Nothing can hold an error (any more: a MultiSelect whose Field lost its `validate`).
        if (!mirrorEquals(mirrorRef.current, INITIAL_MIRROR)) {
          mirrorRef.current = INITIAL_MIRROR;
          holdError();
          setMirror(INITIAL_MIRROR);
        }
        return NONE;
      }
      const { el, surface, formData, unreadable, custom, blocks } = read;
      const { names, serverMessages, formPending, form } = latest.current;

      if (options.reset === true) {
        attempted.current = false;
        commitAttempted.current = null;
      }
      const userInvalid =
        controlRef.current?.isUnfinished?.() !== true &&
        ((commitAttempted.current === el && !el.validity.valid) ||
          (supportsUserInvalid()
            ? (surface ?? el).matches(":user-invalid")
            : attempted.current && !el.validity.valid));
      // As a native date input with a text it cannot read: told apart from `validate`'s messages.
      const validity = unreadable ? UNREADABLE : snapshotValidity(el.validity);
      const messages = validity.valid
        ? NONE
        : validity.customError && !blocks && custom.length > 0
          ? custom
          : el.validationMessage === ""
            ? NONE
            : [el.validationMessage];
      const next: Mirror = { userInvalid, validity, messages: blocks ? NONE : messages };
      // Only a change schedules a render (a `focusout` with nothing new causes none).
      if (!mirrorEquals(mirrorRef.current, next)) {
        mirrorRef.current = next;
        holdError();
        setMirror(next);
      }

      // Stale-value suppression (design 3.2 item 2): while the Form's own submission is in
      // flight, an error is about the value it sent; compare with what the field holds now.
      const submitted = formPending && names.length > 0 ? (form?.submittedData() ?? null) : null;
      if (submitted !== null) {
        setSuppressNext(
          names.some(
            (key) =>
              !arraysEqual(entryStrings(formData.getAll(key)), entryStrings(submitted.getAll(key))),
          ),
        );
      }
      return blocks ? serverMessages : messages;
    },
    [latest, setSuppressNext, writeSlot, holdError],
  );

  /** The pending state write of the last edit, cancelled by the next one (it covers both). */
  const cancelEditRefresh = useRef<(() => void) | null>(null);
  /**
   * An `input` / `change` (the control's own, or another field's on the form owner): the slot now,
   * the state after the event's dispatch (design 2.4, `afterDispatch`). A state write in the
   * listener would commit in the microtask checkpoint Chromium runs after it, before React's own
   * listener has seen the event, and that commit writes a controlled input's previous `value`
   * back over the keystroke (#193). After the dispatch the slot is recomputed too, from the value
   * React settled on (a controlled parent that did not adopt the text restores the old one).
   */
  const refreshAfterEdit = useCallback(
    (event: Event, edit: boolean): void => {
      // An own edit still pending dismisses when another field's edit replaces its write.
      const applyEdit = edit ? recordEdit() : pendingEdit.current;
      pendingEdit.current = applyEdit;
      writeSlot({ dismiss: applyEdit !== null });
      cancelEditRefresh.current?.();
      const cancel = afterDispatch(event, () => {
        // Defence in depth: the next edit cancels this call, but only the latest write may run.
        if (cancelEditRefresh.current !== cancel) return;
        cancelEditRefresh.current = null;
        pendingEdit.current = null;
        // Committed at once, as the listener's own write used to be: outside any event React
        // would give these writes the default lane and a paint could show the old error state.
        // The dispatch is over, so a synchronous commit can no longer clobber the keystroke.
        // Not while a view transition runs (a Combobox's open the same keystroke started, say):
        // a flushSync then would make React skip it (conventions 5.5).
        const target = event.target;
        flushSyncOutsideViewTransition(
          () => {
            if (applyEdit !== null) holdError();
            applyEdit?.();
            refresh({ dismiss: applyEdit !== null });
          },
          target instanceof Node ? target.ownerDocument : null,
        );
      });
      cancelEditRefresh.current = cancel;
    },
    [writeSlot, refresh, recordEdit, holdError],
  );
  // Nothing is written after the Field is gone.
  useLayoutEffect(
    () => () => {
      cancelEditRefresh.current?.();
      cancelEditRefresh.current = null;
      pendingEdit.current = null;
    },
    [],
  );

  // The slot follows the server error and `validate` (and is written once the control is known).
  // Keyed on `validate`'s identity (design 2.1): a rule reading outside state updates in the
  // commit that changed it. An inline function re-runs on every render (documented: `useCallback`
  // avoids it); the form's own values are covered by the listeners below.
  useLayoutEffect(() => {
    refresh({ inEffect: true });
  }, [refresh, control, serverShown, serverKey, settles, validate, stateReadOnly]);

  // For an announcement while the Field is hidden; so it stays when the effects stop.
  useLayoutEffect(() => {
    if (rootRef.current !== null) setFieldLabelId(rootRef.current, ids.label);
  }, [ids]);

  // Clear the slot when the Field goes away (the element may be reused outside it). An insertion
  // effect: its cleanup does not run when an `<Activity>` hides the Field, whose control is still in
  // its form and has to block as it did (field-form.md 2.6).
  useInsertionEffect(
    () => () => {
      slotElement.current?.setCustomValidity("");
      slotElement.current = null;
    },
    [],
  );

  // The control's own events (capture, so a group's members are seen on its fieldset).
  const element = control?.element ?? null;
  useLayoutEffect(() => {
    if (element === null) return;
    // A read-only control's `input` / `change` is not an edit (conventions 3.6.1 rule 6: the
    // write-back of a stray native change); a shown server error stays.
    const onEdit = (event: Event) => refreshAfterEdit(event, !latest.current.readOnly);
    const onBlur = () => refresh();
    const onInvalid = (event: Event) => {
      const target = event.target as ValidatableElement;
      // Not for a script's `checkValidity()` or `reportValidity()` (design 2.5), which can come while
      // the user types in another field. Asked last: it validates the form again.
      const attempt = errorCount.current > 0 && !latest.current.readOnly && isAttempt(target);
      if (!supportsUserInvalid()) attempted.current = true;
      // A read-only control is skipped by the first-invalid focus (conventions 3.6.1 rule 5).
      // What an attempt shows comes with everything that was held, all Fields' (design 2.4.1).
      endPress(element.ownerDocument, !attempt);
      if (attempt) {
        event.preventDefault();
        const messages = refresh();
        collectInvalid(focusOf(control), () => spokenError(messages), target);
        return;
      }
      refresh();
    };
    element.addEventListener("input", onEdit, true);
    element.addEventListener("change", onEdit, true);
    element.addEventListener("focusout", onBlur, true);
    element.addEventListener("invalid", onInvalid, true);
    const unwatch = watchSubmissions(element);
    const unwatchPresses = watchPresses(element.ownerDocument);
    // A control that cannot validate itself and keeps its validity on an element outside it
    // (MultiSelect's Trigger and its hidden validity `<select>`, multi-select.md B.10): the
    // `invalid` fires there. NumberField's surface validates itself (its hidden input's `invalid`
    // is cancelled and the visible input reports), so it is not listened to twice.
    const outside =
      validityElementOf(element) === null && control !== null ? validityTarget(control) : null;
    const listenOutside = outside !== null && !element.contains(outside);
    if (listenOutside) outside.addEventListener("invalid", onInvalid, true);
    return () => {
      element.removeEventListener("input", onEdit, true);
      element.removeEventListener("change", onEdit, true);
      element.removeEventListener("focusout", onBlur, true);
      element.removeEventListener("invalid", onInvalid, true);
      unwatch();
      unwatchPresses();
      if (listenOutside) outside.removeEventListener("invalid", onInvalid, true);
    };
  }, [element, control, refresh, refreshAfterEdit, latest, errorCount, spokenError]);

  // `validate` judges the values that are posted, also those that changed with no event. Only the
  // slot is written: the error shows when the refused submission's `invalid` event comes.
  const validates = validate !== undefined;
  useLayoutEffect(() => {
    if (!validates || control === null) return;
    const target = () => validityTarget(control);
    const blocks = () =>
      [target(), surfaceOf(control)].some(
        (el) => el !== null && el.willValidate && !el.validity.valid,
      );
    return checkAtSubmission(control.element, {
      form: () => target()?.form ?? null,
      refuses: (formData) => {
        if (blocks()) return false;
        writeSlot({ formData });
        return blocks();
      },
      beforeAttempt: (event, formData) => {
        const { name, validate, readOnly } = latest.current;
        if (validate === undefined || readOnly || target()?.validity.customError !== true) return;
        if ((control.ownMessage?.() ?? "") !== "") return;
        const data = formData();
        try {
          if (judge(validate, control, data, name).length > 0) return;
        } catch {
          // It has no answer for this value, so the one before does not block. The check at the
          // `submit` event reports the error.
          if (latest.current.serverShown) return;
          for (const el of [target(), surfaceOf(control)]) el?.setCustomValidity("");
          return;
        }
        refreshAfterEdit(event, false);
      },
    });
  }, [validates, control, latest, writeSlot, refreshAfterEdit]);

  // The form owner's events: another field's edit re-runs `validate` (cross-field rules); a reset
  // clears the user-validity flag, re-read when the controls hold their reset values.
  const ownerRef = useMemo<RefObject<Element | null>>(
    () => ({
      get current() {
        return controlRef.current?.element ?? null;
      },
      set current(_ignored) {},
    }),
    [],
  );
  const onOwnerEdit = (event: Event) => {
    const target = event.target;
    if (target instanceof Node && controlRef.current?.element.contains(target) === true) return;
    // Not `change`: it also comes with the blur that the focus on this error causes, for text that
    // was submitted. A value that it does change differs from what was sent.
    if (event.type === "input") released.current = true;
    refreshAfterEdit(event, false);
  };
  useFormOwnerEvent(ownerRef, "input", onOwnerEdit);
  useFormOwnerEvent(ownerRef, "change", onOwnerEdit);
  // A new submission sends the current values: nothing differs from it yet (a queued second
  // submit arrives while the status stays pending, so the pending edge alone would miss it).
  useFormOwnerEvent(ownerRef, "submit", () => {
    setSuppressNext(false);
    released.current = true;
  });
  // After every listener and the reset algorithm, unless cancelled (conventions 3.8 rules 5, 7).
  useFormReset(ownerRef, () => {
    released.current = true;
    refresh({ reset: true });
  });

  // Registration with the Form, for the first-error focus after a settle (design 3.5) and the
  // refresh of the other Fields on a change no DOM event carried.
  const registerField = form?.registerField;
  const formRegistration = useRef<FormFieldRegistration | null>(null);
  useLayoutEffect(() => {
    if (registerField === undefined) return;
    const registration: FormFieldRegistration = {
      names: () => latest.current.names,
      // A read-only control is not focused for a server error: there is nothing to correct.
      getFocusTarget: () => (latest.current.readOnly ? null : focusOf(controlRef.current)),
      // An edit whose dismissal is not written yet already counts (design 2.4).
      showsServerError: () => latest.current.serverShown && pendingEdit.current === null,
      serverMessages: () => latest.current.serverMessages,
      refresh: (edit) => {
        if (edit) released.current = true;
        refresh({ inEffect: true });
      },
      refreshAt: (event) => refreshAfterEdit(event, false),
    };
    formRegistration.current = registration;
    const unregister = registerField(registration);
    return () => {
      unregister();
      if (formRegistration.current === registration) formRegistration.current = null;
    };
  }, [registerField, latest, refresh, refreshAfterEdit]);

  const notifyChange = useCallback(
    (edit: ReportedEdit) => {
      if (edit !== false) {
        holdError();
        dismiss();
      }
      refresh({ dismiss: edit !== false, inEffect: true });
      latest.current.form?.refreshFields(formRegistration.current, edit);
    },
    [refresh, latest, dismiss, holdError],
  );

  // `details.valid`'s custom half (design 7.5): `validate` for the requested value, from a handler.
  const validator = useCallback((): ReturnType<FieldContextValue["validator"]> => {
    const { name, validate, readOnly } = latest.current;
    const registration = controlRef.current ?? leftControl.current;
    // Not run while read-only (4.1), as the slot is not written then.
    if (validate === undefined || readOnly || registration === null) return () => true;
    const formData = formDataOf(
      validityTarget(registration),
      rootRef.current ?? registration.element,
    );
    return (patch) => {
      patch?.(formData);
      return judge(validate, registration, formData, name).length === 0;
    };
  }, [latest]);

  // Development: a Field around something that is not a form control (Toggle, Menu, ...).
  useEffect(() => {
    if (!isDev || controlRef.current !== null) return;
    console.error(
      "Field.Root: no form control registered. Render a Field.Control or a FUNSTACK form " +
        "control (Checkbox, Switch, RadioGroup, CheckboxGroup, Select, Combobox, MultiSelect, " +
        "Slider, NumberField, OTPField, TextField, DateField) inside it.",
    );
  }, []);

  // The control's refusal message (design 2.1, 2.2): shown while the control reports it, first.
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const reportRefusal = useCallback(
    (message: string | undefined) => {
      holdError();
      setRefusal(message === "" ? undefined : message);
    },
    [holdError],
  );
  // A control that left (unmounted, hidden) takes its error with it.
  const userInvalid = mirror.userInvalid && control !== null;
  const showCommitError = useCallback(
    (speak: KeyboardEvent | boolean) => {
      const registration = controlRef.current;
      if (registration === null) {
        // Hidden: shown, and not spoken, once the control is back.
        if (leftControl.current !== null) {
          commitAttempted.current = validityTarget(leftControl.current);
        }
        return;
      }
      commitAttempted.current = validityTarget(registration);
      const messages = refresh();
      if (speak === false || errorCount.current === 0) return;
      const target = focusOf(registration);
      if (target === null) return;
      // A step or a completed code: focus is left where it is, a pressed button's included.
      if (speak === true || target.ownerDocument.activeElement !== target) {
        setSpeech({ target, messages });
        return;
      }
      // The submission attempt that follows speaks for the whole form (design 2.5).
      if (!submitsForm(target, speak)) {
        collectInvalid(target, () => spokenError(messages), commitAttempted);
      }
    },
    [refresh, errorCount, spokenError],
  );
  const refreshControl = useCallback(() => void refresh(), [refresh]);
  // The function forms receive `messages`: the consumer may render them.
  const rendersState = typeof children === "function" || typeof render === "function";
  const showsError = useCallback(
    () => rendersState || errorCount.current > 0,
    [rendersState, errorCount],
  );
  // The control's own messages first: they are what blocks once the server's do not.
  const ownMessages = userInvalid ? mirror.messages : NONE;
  const constraintMessages = useMemo(
    () =>
      !serverShown
        ? ownMessages
        : ownMessages.length === 0
          ? serverMessages
          : [...new Set([...ownMessages, ...serverMessages])],
    [serverShown, serverMessages, ownMessages],
  );
  const shownRefusal = control === null ? undefined : refusal;
  const invalid = userInvalid || serverShown || shownRefusal !== undefined;
  const messages = useMemo(
    () => (shownRefusal === undefined ? constraintMessages : [shownRefusal, ...constraintMessages]),
    [shownRefusal, constraintMessages],
  );
  const { validity } = mirror;
  const live = useMemo<ErrorView>(
    () => ({ invalid, messages, validity }),
    [invalid, messages, validity],
  );
  const view = held !== null && held.settles === settles && control !== null ? held.view : live;
  // Before the layout effects, which can hold it.
  useInsertionEffect(() => {
    shownError.current = { view, settles };
  });
  const stateDisabled = disabled || (control?.disabled ?? false);
  const stateRequired = required || (control?.required ?? false);
  // Memoised: the context value (and so every part) changes only with the state.
  const memoState = useMemo<FieldState>(
    () => ({
      ...view,
      disabled: stateDisabled,
      required: stateRequired,
      readOnly: stateReadOnly,
      pending: formPending,
    }),
    [view, stateDisabled, stateRequired, stateReadOnly, formPending],
  );

  const labelId = labelPresent ? ids.label : undefined;
  const descriptionId = descriptionPresent ? ids.description : undefined;
  // `Field.Error` renders only while `invalid`, so its id is listed only then.
  const errorId = errorPresent && view.invalid ? ids.error : undefined;
  const referencedIds = useMemo<FieldReferencedIds>(
    () => ({ label: labelId, description: descriptionId, error: errorId }),
    [labelId, descriptionId, errorId],
  );

  const errorNames = useMemo(
    () =>
      ownNames === undefined || !serverShown
        ? NONE
        : ownNames.filter((key) => normaliseErrorValue(errors?.[key]).length > 0),
    [ownNames, serverShown, errors],
  );
  const usesCustomValidity = validate !== undefined || serverMessages.length > 0;
  const labelable = control?.labelable ?? true;
  const controlElement = useCallback(() => controlRef.current?.element ?? null, []);
  const context = useMemo<FieldContextValue>(
    () => ({
      ids,
      referencedIds,
      name,
      disabled,
      required,
      readOnly,
      state: memoState,
      errorNames,
      labelable,
      controlElement,
      registerControl,
      registerLabel,
      registerDescription,
      registerError,
      notifyChange,
      validator,
      reportRefusal,
      showCommitError,
      refresh: refreshControl,
      usesCustomValidity,
      showsError,
    }),
    [
      ids,
      referencedIds,
      name,
      disabled,
      required,
      readOnly,
      memoState,
      errorNames,
      labelable,
      controlElement,
      registerControl,
      registerLabel,
      registerDescription,
      registerError,
      notifyChange,
      validator,
      reportRefusal,
      showCommitError,
      refreshControl,
      usesCustomValidity,
      showsError,
    ],
  );

  const element$ = useRender<ComponentPropsWithRef<"div">, FieldState>({
    defaultElement: "div",
    render,
    state: memoState,
    className,
    style,
    children,
    ref: rootRef,
    props: rest,
    libraryProps: fieldDataAttributes(memoState),
  });

  return <FieldContext value={context}>{element$}</FieldContext>;
}

FieldRoot.displayName = "FieldRoot";
