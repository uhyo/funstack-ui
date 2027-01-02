"use client";
import {
  startTransition,
  useCallback,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComponentPropsWithRef, CSSProperties, FormEvent, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { sortByDocumentOrder } from "../internal/dom-order.js";
import { FormActionContext, FormContext } from "../internal/form/field-context.js";
import type {
  FormContextValue,
  FormFieldRegistration,
  FormSubmission,
  ReportedEdit,
} from "../internal/form/field-context.js";
import { announce } from "../internal/announce.js";
import { FormPendingProvider } from "../internal/form/form-pending.js";
import { draftEntryOf } from "../internal/form/draft-input.js";
import { elementsOf } from "../internal/form/submission-attempt.js";
import { attemptedForm } from "../internal/form/submission-check.js";
import {
  busyUploads,
  readUnfinished,
  setWaitsForUploads,
} from "../internal/form/submission-wait.js";
import type { UnfinishedData, UploadControl } from "../internal/form/submission-wait.js";
import { useActionErrorReport } from "../internal/action/action-error.js";
import {
  afterScope,
  callInTransition,
  commitWithAction,
  startInScope,
} from "../internal/action/action-scope.js";
import { isThenable } from "../internal/action/is-thenable.js";
import { useHideEffect } from "../internal/action/use-hide-effect.js";
import { useOwnTransition } from "../internal/action/use-own-transition.js";
import type { EndRun } from "../internal/action/use-own-transition.js";
import { countPending } from "../internal/action/pending-actions.js";
import { useConnected } from "../internal/action/use-connected.js";
import { useTurns } from "../internal/action/use-turns.js";
import type { RenderProp, StateValue, WhilePending } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useLatest } from "../internal/use-latest.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import { isRendered } from "../internal/is-rendered.js";
import { announceHidden, placeAfterRefusal } from "../internal/form/refused-reveal.js";
import { claimReveal } from "../internal/reveal.js";
import type { RevealAnswer } from "../internal/reveal.js";
import { hasFormError, normaliseErrorValue } from "../internal/form/validity.js";
import type { FieldErrorValue, FormErrors } from "../internal/form/validity.js";
import { useWaitingSubmissions } from "./use-waiting-submissions.js";

const isDev = process.env.NODE_ENV !== "production";

export type { FieldErrorValue, FormErrors } from "../internal/form/validity.js";

/**
 * What the `action` of a `Form.Root` may return or resolve to: the result of the submission. The
 * form shows it, until the next submission has one.
 */
export interface FormActionResult {
  /** Field errors keyed by field `name`, as the `errors` prop of `Form.Root`. */
  readonly errors?: FormErrors;
  /** A failure that is not about one field, as the `error` prop of `Form.Root`. */
  readonly error?: FieldErrorValue;
}

/**
 * State of `Form.Root`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface FormRootState {
  /**
   * A submission is not over. Errors that the action returned end it at once. A success with a reset or
   * a dialog's close to come, and every result of a form with an `errors` or `error` prop, end it when
   * React shows them, which can wait for other pending actions.
   */
  readonly pending: boolean;
}

/**
 * Props of `Form.Root`.
 *
 * @see https://ui.funstack.work/components/field
 */
export interface FormRootProps extends Omit<
  ComponentPropsWithRef<"form">,
  "onSubmit" | "method" | "action" | "className" | "style" | "children"
> {
  /**
   * React form action (`(formData) => unknown`: a Server Function, a `useActionState` dispatch,
   * or a client function), rendered on the form unwrapped so React's progressive enhancement is
   * kept, and run by the Form inside its own transition after hydration (no automatic reset; see
   * `autoReset`). A string is a navigating form. A submitter with its own `formAction` is left to
   * React (automatic reset applies to it). A second submit with the same data is ignored while the
   * first is pending (`whilePending`).
   *
   * It may return, or resolve to, a `FormActionResult` (`{ errors, error }`): the form shows it, and
   * the submission is over when the promise has settled. Any other value is a success, which is over
   * when React shows what it brought: the form is then reset, or the dialog closes.
   * In the result, an error that is not a string or a list of strings (`{ error: { code: 503 } }`) is
   * a failure too: it is reported like an error that the action throws. Not together with the
   * `errors` or `error` prop, and not for a submission made before hydration: for that, use
   * `useActionState` and the props.
   *
   * While files of a `FileUpload` in the form upload, a submission waits for them and is `pending`:
   * the action is called with their values, or not at all if one fails. It gets what the other
   * controls held at the submit.
   *
   * An action that throws or rejects is reported to the nearest `ActionErrorProvider`: the form
   * keeps its values, is not reset, and no focus moves. This does not cover the function of
   * `useActionState`: React rethrows its error where the hook was called, so return a failure
   * from it (`errors`, `error`).
   */
  action?: string | ((formData: FormData) => unknown);
  /**
   * Field errors keyed by field `name` (usually `state.errors` from `useActionState`), if the
   * action does not return them. With this prop or `error`, even if it is `undefined`, the result is
   * yours: a submission is over when React shows it, which can wait for other pending actions. Each
   * `Field.Root` with that name shows its entry until the user edits that field; the next settled
   * submission shows the new entries. While the form holds the values it was submitted with, the
   * entry is also the control's custom validity, so the browser blocks the same submission. After
   * any edit in the form the next submission goes through, with the messages still shown.
   * Errors present at mount are shown without moving focus.
   */
  errors?: FormErrors;
  /**
   * A form-level error: a failure that is not about one field (usually `state.error` from
   * `useActionState`). Shown by `Form.Error` and announced when a submission settles. Never
   * written into a control's validity, so the same values can be submitted again. While it is
   * not empty the form is not reset and a `Dialog.Form` stays open.
   */
  error?: FieldErrorValue;
  /**
   * Reset the form (`form.reset()`) when a submission the Form ran settles with no error: no
   * non-empty entry in `errors` at all (an error hidden because the user replaced the value
   * during the flight still counts) and an empty `error`. A submission that reports errors never
   * resets, so the user's input, `:user-invalid` and custom validity stay. Neither does a success if
   * the user has edited the form since the submission, unless the form is a `Dialog.Form` whose
   * dialog closes or is closed already. `false`: never reset.
   *
   * @defaultValue `true`
   */
  autoReset?: boolean;
  /**
   * What a submit (a click, Enter in a field, `requestSubmit()`) does when it repeats the newest
   * submission while that one is pending: the same form data, the submitter's `name` and `value`
   * included. `"ignore"`: nothing, the event is cancelled. A submit with other data waits: the
   * action is called with its data once the promise of the call before it has settled, in the user's
   * order, none left out. `"run"`: every submit calls the action at once, next to the pending ones.
   * A `useActionState` dispatch returns no promise: React queues it in both cases.
   *
   * An edit of a control without a `name` counts as other data if the control fires `input`
   * events. A submitter with its own `formAction` is React's and is never ignored here (`Button`
   * has a `whilePending` of its own).
   *
   * @defaultValue `"ignore"`
   */
  whilePending?: WhilePending;
  /** Only with a string `action`. Owned otherwise (React's own with a function action). */
  method?: ComponentPropsWithRef<"form">["method"];
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FormRootState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FormRootState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, FormRootState>;
  /** Must render a `<form>`. */
  render?: RenderProp<ComponentPropsWithRef<"form">, FormRootState>;
}

interface Submission extends FormSubmission {
  /** The submission it replaced: a consumer may still veto this one. */
  previous: Submission | null;
  /** The Form ran the action itself (`onSubmit` + its own transition). */
  intercepted: boolean;
  formData: FormData | null;
  /** What the form held, without the submitter's entry. Written again when its uploads have ended. */
  sent: FormData;
  /** The texts behind entries of `sent` (`draftTexts`). */
  readonly texts: ReadonlyMap<Element, string>;
  /** The inputs of `texts` that the user has typed in since. */
  readonly typed: Set<EventTarget>;
  /** The user has edited the form since: a control that `sent` shows, or one that it does not. */
  edited: false | "named" | "unnamed";
}

function newSubmission(
  event: SubmitEvent,
  form: HTMLFormElement,
  previous: Submission | null,
): Submission {
  const submitter = event.submitter as HTMLButtonElement | HTMLInputElement | null;
  const value = submitter?.value ?? "";
  const sent = new FormData(form);
  const texts = draftTexts(form);
  return {
    event,
    value,
    previous,
    intercepted: false,
    formData: null,
    sent,
    texts,
    typed: new Set(),
    edited: false,
  };
}

function noteEdit(submission: Submission | null, isNamed: boolean): void {
  if (submission === null || submission.edited === "unnamed") return;
  submission.edited = isNamed ? "named" : "unnamed";
}

/**
 * The form shows something else than what was sent, and it is the user's (design 3.2). Other data
 * alone is no edit: a save can render a hidden input with a new value.
 */
function isEdited({ edited, sent, texts, typed }: Submission, form: HTMLFormElement): boolean {
  if (edited !== "named") return edited === "unnamed";
  if (!sameData(sent, new FormData(form))) return true;
  // The entry does not tell `1.5` from `1.50`, nor an empty text from `1/`: the user is typing it.
  // Only where the user typed: a blur formats the text that was sent.
  return [...draftTexts(form)].some(
    ([draft, text]) => typed.has(draft) && texts.get(draft) !== text,
  );
}

/** The visible inputs of `form` whose entry is in another input, with their texts. */
function draftTexts(form: HTMLFormElement): Map<Element, string> {
  const drafts = [...elementsOf(form)].filter((control) => draftEntryOf(control) !== undefined);
  return new Map(drafts.map((control) => [control, (control as HTMLInputElement).value]));
}

/** Whether the data of `form` shows an edit in `target`: itself, or through its hidden input. */
function showsInData(target: EventTarget | null, form: HTMLFormElement): boolean {
  const hidden = target === null ? null : draftEntryOf(target)?.();
  const { name, form: owner } = hidden ?? (target as HTMLInputElement);
  return Boolean(name) && owner === form;
}

/** An `input` event in `target`, a control of `form`. */
function noteInput(
  submission: Submission | null,
  target: EventTarget | null,
  form: HTMLFormElement,
): void {
  if (target !== null) submission?.typed.add(target);
  noteEdit(submission, showsInData(target, form));
}

/** The newest submission while it is pending: what a submit is compared with (`whilePending`). */
interface PendingRun {
  readonly id: number;
  data: FormData | null;
  /** Its uploads run (design 3.6.2): `data` is not final. */
  unfinished: { readonly data: UnfinishedData; readonly busy: readonly UploadControl[] } | null;
  /** It is no longer pending: a repeat is ignored only while `holdRepeats` says so. */
  over: boolean;
  /** The form's data after the reset of its success: untouched, it is a repeat too. */
  reset: FormData | null;
}

const ignore = (): void => {};

/** The id of a submission that React replayed at hydration; the Form's own are numbered from 1. */
const REPLAYED = 0;

/** The same entries in the same order; files by name, size, type and date, not by content. */
function sameData(a: FormData, b: FormData): boolean {
  const [entries, others] = [[...a], [...b]];
  return (
    entries.length === others.length &&
    entries.every(([name, value], i) => {
      const [otherName, other] = others[i]!;
      if (name !== otherName) return false;
      if (typeof value === "string" || typeof other === "string") return value === other;
      return (
        value.name === other.name &&
        value.size === other.size &&
        value.type === other.type &&
        // An empty file input is a nameless empty file, dated when the data is read.
        (value.lastModified === other.lastModified || (value.name === "" && value.size === 0))
      );
    })
  );
}

/** The result of a submission as the props give it. */
interface FormResult {
  readonly errors: FormErrors | undefined;
  readonly error: FieldErrorValue;
}

/**
 * What a Form showed when it was unmounted, if its own submission gave it that (design 3.6.1). A
 * Form that mounts with the same result is a new, empty form, and the errors are about values that
 * are gone. Keyed by the `errors` object, or the action when there are no field errors.
 */
const leftWith = new WeakMap<object, FormResult>();

function resultKey({ errors }: FormResult, action: unknown): object | null {
  if (errors !== undefined && hasFieldErrors(errors)) return errors;
  return typeof action === "function" ? action : null;
}

function hasFieldErrors(errors: FormErrors | undefined): boolean {
  return hasFormError(errors, undefined);
}

/** The result that an action returned, if the value is one (design 3.2). */
function returnedResult(value: unknown): FormActionResult | null {
  if (typeof value !== "object" || value === null) return null;
  return Object.hasOwn(value, "errors") || Object.hasOwn(value, "error") ? value : null;
}

/** A part of a returned result that is a failure and no message. */
interface UnshownError {
  /** `error`, `errors`, `errors.title`. */
  readonly name: string;
  readonly value: unknown;
}

/** What an action returned, as the Form keeps it. */
interface ReturnedResult extends FormActionResult {
  /** A part of it is no message: that one is not shown, and the submission is no success. */
  readonly unshown: UnshownError | null;
  /** A part that is nowhere on screen, so it is reported like an error the action threw. */
  readonly unseen: UnshownError | null;
}

/**
 * The object can be one of the app's own, with errors of another shape (`{ data, error: { message } }`),
 * and `action` is typed `unknown`. Only strings are shown: the text of another shape may not be meant
 * for the user. What is truthy and no message is still a failure.
 */
function checkedResult({ errors, error }: FormActionResult): ReturnedResult {
  let unshown: UnshownError | null = null;
  let unseen: UnshownError | null = null;
  const messages = (value: unknown, name: string): readonly string[] => {
    const list = (Array.isArray(value) ? (value as readonly unknown[]) : [value]).filter(Boolean);
    const strings = list.filter((message) => typeof message === "string");
    if (strings.length < list.length) {
      unshown ??= { name, value };
      if (strings.length === 0) unseen ??= { name, value };
    }
    return strings;
  };
  const shownError = messages(error, "error");
  const given: unknown = errors;
  const shownErrors: Record<string, readonly string[]> = {};
  // A list, a `Map`: no object with a message for each name.
  const isIterable = typeof given === "object" && given !== null && Symbol.iterator in given;
  if (typeof given === "object" && given !== null && !isIterable) {
    for (const [name, value] of Object.entries(given)) {
      shownErrors[name] = messages(value, `errors.${name}`);
    }
  } else if (isIterable ? [...(given as Iterable<unknown>)].some(Boolean) : Boolean(given)) {
    unshown ??= { name: "errors", value: given };
    unseen ??= { name: "errors", value: given };
  }
  return { errors: shownErrors, error: shownError, unshown, unseen };
}

/** By identity; two `errors` without an entry are the same. */
function sameResult(a: FormResult, b: FormResult): boolean {
  if (a.error !== b.error) return false;
  return a.errors === b.errors || !(hasFieldErrors(a.errors) || hasFieldErrors(b.errors));
}

/** `result`, if it is what a Form was unmounted with. */
function leftBehind(result: FormResult, action: unknown): FormResult | null {
  const key = resultKey(result, action);
  const left = key === null ? undefined : leftWith.get(key);
  return left !== undefined && sameResult(left, result) ? left : null;
}

interface ShownError {
  readonly field: FormFieldRegistration;
  readonly target: HTMLElement;
}

/** The Fields that show a server error and have something to focus. */
function shownErrors(fields: ReadonlySet<FormFieldRegistration>): ShownError[] {
  const shown: ShownError[] = [];
  for (const field of fields) {
    const target = field.showsServerError() ? field.getFocusTarget() : null;
    if (target?.isConnected) shown.push({ field, target });
  }
  return shown;
}

/**
 * The controls of the errors that no Field shows because `<Activity>` hides it: such a Field is not
 * registered, and its control still is in the form (field-form.md 3.5). Not one whose value the
 * user changed since `sent`: its Field will not show the error either (3.4).
 */
function hiddenErrors(
  form: HTMLFormElement,
  errors: FormErrors | undefined,
  fields: ReadonlySet<FormFieldRegistration>,
  sent: FormData | null | undefined,
): Element[] {
  if (errors === undefined) return [];
  const names = new Set(
    Object.keys(errors).filter((name) => normaliseErrorValue(errors[name]).length > 0),
  );
  for (const field of fields) for (const name of field.names()) names.delete(name);
  if (names.size === 0) return [];
  const data = new FormData(form);
  const controls: Element[] = [];
  for (const element of form.elements) {
    const { name } = element as HTMLInputElement;
    if (!names.has(name) || isRendered(element)) continue;
    if (sent != null && String(sent.getAll(name)) !== String(data.getAll(name))) continue;
    controls.push(element);
  }
  return controls;
}

/** Focuses the first Field on screen that shows a server error, and announces the form's. */
function focusFirstError(
  form: HTMLFormElement,
  fields: ReadonlySet<FormFieldRegistration>,
  formMessages: string,
): void {
  const shown = shownErrors(fields);
  const visible = shown.filter(({ target }) => isRendered(target));
  const [first] = sortByDocumentOrder(visible, ({ target }) => target);
  // Focus already there (the user pressed Enter in that field): `focus()` does nothing and
  // nothing reads the new description, so the message is announced instead (design 5.3).
  // The form-level messages come first, in the same announcement (3.7 rule 3).
  if (first !== undefined && first.target.ownerDocument.activeElement === first.target) {
    const fieldMessages = first.field.serverMessages().join(" ");
    announce(first.target, [formMessages, fieldMessages].filter((m) => m !== "").join(" "));
    return;
  }
  // Focus first: a focus change flushes the screen reader's speech queue, and a normal
  // `ariaNotify` queues behind the focus announcement.
  first?.target.focus();
  announce(form, formMessages);
}

/**
 * A `<form>` that runs its function `action` itself after hydration (design/components/field-form.md
 * 3): `onSubmit` cancels the native submission, so react-dom neither runs the action nor schedules
 * its automatic reset, and the Form awaits `action(formData)` inside its own transition, which
 * still starts the form's status (`useFormStatus`). The action stays rendered unwrapped on the
 * element, so a Server Function posts before hydration.
 *
 * A submission whose action returned errors is over when its promise has settled, and so is a
 * success that leaves the Form nothing to do. One with a reset or a dialog's close to come, and one
 * whose result is the parent's (`errors`, `error`), is over when React commits the transition
 * (design 3.2).
 *
 * When a submission settles, the Form focuses the first Field that shows a server error (from
 * the result), or, when the form has no error (`errors` has no entry and `error` is empty) and
 * `autoReset` is on, resets the form. A form-level `error` is announced at the settle while a
 * `Form.Error` is mounted (design 3.7). A submission whose action threw or rejected does none of
 * this: it is reported and the form stays as it is (design 3.6).
 *
 * A duplicate of the newest submission is cancelled while that one is pending, unless
 * `whilePending` is `"run"` (conventions 2.5.1); a submit with other data waits its turn (2.5).
 *
 * Owned keys (conventions 1.2): `action`, `method` (except with a string `action`), `onSubmit`,
 * `data-pending`.
 *
 * @see https://ui.funstack.work/components/field
 */
export function FormRoot(props: FormRootProps) {
  const {
    action,
    errors: errorsProp,
    error: errorProp,
    autoReset = true,
    whilePending = "ignore",
    method,
    className,
    style,
    children,
    render,
    ...rest
  } = props;
  // By the presence of the prop, not its value: `errors={state.errors}` is the parent's result
  // from the first render on, when there are none.
  const controlled = Object.hasOwn(props, "errors") || Object.hasOwn(props, "error");
  const [isPending, startOwnTransition] = useOwnTransition();
  const [statusPending, setStatusPending] = useState(false);
  // React runs the submission, so its form status counts: a `formAction` submitter, or one that it
  // replays at hydration, which no event here begins.
  const [reacts, setReacts] = useState(true);
  // A submission waits for uploads (design 3.6.2), outside any transition.
  const [isWaiting, waiting] = useWaitingSubmissions();
  const isOwnPending = isPending || isWaiting;
  const pending = isOwnPending || (reacts && statusPending);
  // The result that the action returned. Not with the props: then the parent has it.
  const [returned, setReturned] = useState<ReturnedResult | null>(null);
  const warnedReturned = useRef(false);
  // The newest submission the Form ran: only its failure is the form's (design 3.6).
  const latestRun = useRef(0);
  // The newest submission threw or rejected. State, not a ref: the Fields read it in the render
  // that sees the status settle. Written urgently, so it commits no later than that edge.
  const [failed, setFailed] = useState(false);
  const connected = useConnected();
  const report = useActionErrorReport("Form.Root", connected);
  const turns = useTurns("Form.Root", "action");

  const formRef = useRef<HTMLFormElement | null>(null);
  const submission = useRef<Submission | null>(null);
  const fields = useRef(new Set<FormFieldRegistration>());
  const isFunction = typeof action === "function";
  const guards = isFunction && whilePending === "ignore";

  // A result that an earlier Form was unmounted with is not shown (design 3.6.1), until the props
  // change or a submission of this Form has a result, which can be the same one (`settled`).
  const [settled, setSettled] = useState(false);
  const result: FormResult = { errors: errorsProp, error: errorProp };
  const [mountedWith] = useState(result);
  const [stale, setStale] = useState(() => leftBehind(result, action));
  if (stale !== null && (settled || !sameResult(stale, result))) setStale(null);
  const own = controlled ? { errors: errorsProp, error: errorProp } : returned;
  const errors = stale === null ? own?.errors : undefined;
  const error = stale === null ? own?.error : undefined;
  // The one test of `autoReset` and of a dialog's close (design 3.7 rule 2).
  const hasError =
    hasFormError(errors, error) || (!controlled && returned !== null && returned.unshown !== null);
  const left = useLatest({ result, action, settled });
  // An insertion effect: its cleanup runs only at the unmount, not when `<Activity>` hides the form.
  useInsertionEffect(
    () => () => {
      const { result, action, settled } = left.current;
      const own = settled || (submission.current !== null && !sameResult(result, mountedWith));
      const key = resultKey(result, action);
      if (own && key !== null && hasFormError(result.errors, result.error)) {
        leftWith.set(key, result);
      }
    },
    [left, mountedWith],
  );
  // The Form that this one replaces (another `key`) was unmounted after this one rendered.
  useLayoutEffect(
    () => setStale(leftBehind(mountedWith, left.current.action)),
    [mountedWith, left],
  );
  const latest = useLatest({
    errors,
    error,
    hasError,
    autoReset,
    failed,
    controlled,
  });

  // The guard of `whilePending` (design 3.6). Written synchronously, so two submits in one task
  // are one submission.
  const pendingRun = useRef<PendingRun | null>(null);
  // The user edited a control that the form data does not show (no `name`) since that submission.
  const editedUnnamed = useRef(false);
  const begin = (
    id: number,
    data: FormData | null,
    unfinished: PendingRun["unfinished"] = null,
  ): void => {
    pendingRun.current = { id, data, unfinished, over: false, reset: null };
    editedUnnamed.current = false;
  };
  const release = (id: number): void => {
    if (pendingRun.current?.id === id) pendingRun.current.over = true;
  };
  // The submission whose pending ended last, and whether the settle effect for it is still to come.
  const ended = useRef<Submission | null>(null);
  const isSettling = useRef(false);
  const onEnd = useCallback((): void => {
    ended.current = submission.current;
    isSettling.current = true;
  }, []);
  const isSuperseded = useCallback(() => ended.current !== submission.current, []);
  const heldBy = useRef<(() => boolean) | null>(null);
  const holdRepeats = useCallback((isHeld: (() => boolean) | null): void => {
    heldBy.current = isHeld;
  }, []);
  const closes = useRef<((wasHidden: boolean) => boolean) | null>(null);
  const closesOnSuccess = useCallback(
    (closesDialog: ((wasHidden: boolean) => boolean) | null): void => {
      closes.current = closesDialog;
    },
    [],
  );
  /** A success whose reset, or the dialog's close, comes in a moment. */
  const isFinishing = (): boolean => {
    if (!isSettling.current || isSuperseded()) return false;
    const { failed, hasError, autoReset } = latest.current;
    return !failed && !hasError && (autoReset || closes.current?.(false) === true);
  };
  /** A submit to ignore: it repeats the newest submission, which is pending (or held). */
  const ignored = useLatest((event: SubmitEvent): boolean => {
    const run = pendingRun.current;
    if (!guards || run === null || run.data === null || editedUnnamed.current) return false;
    if (run.over && heldBy.current?.() !== true && !isFinishing()) return false;
    const { submitter } = event;
    if (submitter?.hasAttribute("formaction") === true) return false;
    const form = event.target as HTMLFormElement;
    const { unfinished } = run;
    const isNew = (control: UploadControl): boolean => unfinished?.busy.includes(control) !== true;
    // Files that were added since.
    if (busyUploads(form).some(isNew)) return false;
    if (unfinished !== null) {
      const now = readUnfinished(form, submitter, unfinished.busy);
      const { places, others } = unfinished.data;
      return [...now.places].every((place) => places.has(place)) && sameData(others, now.others);
    }
    const data = new FormData(form, submitter);
    return sameData(run.data, data) || (run.reset !== null && sameData(run.reset, data));
  });
  // The newest submission that is over when its transition commits (no promise, or a success with
  // a reset to come) and whose transition has committed. Written in that transition, so it always
  // commits with the form's status, also if nobody saw that one begin.
  const [committedRun, setCommittedRun] = useState(0);
  // The successes that wait for that commit, by id: each ends its run's pending state at once.
  const waitingSuccesses = useRef(new Map<number, () => void>());
  const endAtCommit = (id: number): void => setCommittedRun((last) => Math.max(last, id));
  useLayoutEffect(() => {
    if (committedRun > 0) release(committedRun);
    for (const id of waitingSuccesses.current.keys()) {
      if (id <= committedRun) waitingSuccesses.current.delete(id);
    }
  }, [committedRun]);
  // Every submission counts as a pending action (conventions 2.3.1): one with a promise until that
  // settles (`onSubmit`), one without, by its id here, until its transition has committed: the
  // only end that React shows of a `useActionState` dispatch. Insertion effects, because they also
  // run in a form that `<Activity>` hides, and their cleanup only at the unmount.
  const [counts] = useState(() => new Map<number, () => void>());
  const gone = useRef(false);
  const uncount = useCallback(
    (upTo: number): void => {
      for (const [id, release] of counts) {
        if (id > upTo) continue;
        counts.delete(id);
        release();
      }
    },
    [counts],
  );
  useInsertionEffect(() => uncount(committedRun), [uncount, committedRun]);
  useInsertionEffect(
    () => () => {
      gone.current = true;
      uncount(Infinity);
    },
    [uncount],
  );
  /** The result at the last settle. */
  const settledWith = useRef<FormResult>({ errors: undefined, error: undefined });
  // `Form.Error` parts mounted (design 3.7 rule 3): the form-level announcement is theirs.
  const formErrorCount = useRef(0);

  // A native capture listener sees every submission, React's path included (a submitter with its
  // own `formAction`), before React's `onSubmit` runs and marks it intercepted. It also cancels an
  // ignored one, before any other listener on the form runs.
  const checkElement = useElementCheck<HTMLFormElement>(
    isDev &&
      ((form) =>
        form.tagName !== "FORM"
          ? `Form.Root: expected to render a <form> element but got <${form.tagName.toLowerCase()}>.`
          : null),
  );
  const refreshFields = useCallback((source: FormFieldRegistration | null, edit: ReportedEdit) => {
    if (edit !== false) noteEdit(submission.current, edit === "named");
    for (const field of fields.current) if (field !== source) field.refresh(edit !== false);
  }, []);
  // The values that errors present at mount are about.
  const mountData = useRef<FormData | null>(null);
  useEffect(() => {
    if (formRef.current !== null && hasFieldErrors(latest.current.errors)) {
      mountData.current ??= new FormData(formRef.current);
    }
  }, [latest]);
  const changedSinceSent = useCallback((data: FormData): boolean => {
    const sent = submission.current?.sent ?? mountData.current;
    return sent !== null && !sameData(sent, data);
  }, []);
  const libraryRef = useCallback(
    (form: HTMLFormElement) => {
      formRef.current = form;
      checkElement?.(form);
      const onSubmit = (event: Event) => {
        if (event.target !== form) return;
        if (ignored.current(event as SubmitEvent)) {
          event.preventDefault();
          return;
        }
        submission.current = newSubmission(event as SubmitEvent, form, submission.current);
      };
      // `input` alone: a `change` can also come with the blur that a click on the submit button
      // causes, for text that Enter has already submitted.
      const onInput = ({ target }: Event) => {
        const { name, form: owner } = target as HTMLInputElement;
        // By its own name: a repeat is ignored, and the data does not tell `1.50` from `1.5`.
        if (!name || owner !== form) editedUnnamed.current = true;
        // A control of another form is not this form's. Without an owner at all: a contenteditable.
        if (owner === form || owner === undefined) noteInput(submission.current, target, form);
      };
      // A control elsewhere on the page that belongs to the form (its `form` attribute, a portal).
      const onInputOutside = ({ target }: Event) => {
        if (!(target instanceof Element) || form.contains(target)) return;
        const { form: owner } = target as HTMLInputElement;
        if (owner === form) noteInput(submission.current, target, form);
      };
      // A reset in between, by the user or the app, takes the edits back. On the window, so that a
      // handler has cancelled it by now.
      const onResetDone = (event: Event) => {
        if (event.target !== form || event.defaultPrevented || submission.current === null) return;
        submission.current.edited = false;
        submission.current.typed.clear();
        waiting.withdraw();
      };
      // Before the browser validates: a value may have changed with no event, and then no server
      // error blocks (design 3.4).
      const onAttempt = (event: Event) => {
        if (attemptedForm(event) !== form) return;
        if (!hasFieldErrors(latest.current.errors)) return;
        for (const field of fields.current) field.refreshAt(event);
      };
      const document = form.ownerDocument;
      const view = document.defaultView;
      document.addEventListener("click", onAttempt, true);
      document.addEventListener("keydown", onAttempt, true);
      form.addEventListener("submit", onSubmit, true);
      form.addEventListener("input", onInput, true);
      document.addEventListener("input", onInputOutside, true);
      view?.addEventListener("reset", onResetDone);
      return () => {
        document.removeEventListener("click", onAttempt, true);
        document.removeEventListener("keydown", onAttempt, true);
        form.removeEventListener("submit", onSubmit, true);
        form.removeEventListener("input", onInput, true);
        document.removeEventListener("input", onInputOutside, true);
        view?.removeEventListener("reset", onResetDone);
        if (formRef.current === form) formRef.current = null;
      };
    },
    [checkElement, ignored, latest, waiting],
  );
  useLayoutEffect(() => {
    if (formRef.current !== null) setWaitsForUploads(formRef.current, isFunction);
  }, [isFunction]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (typeof action !== "function") return; // a navigating form: the browser's
    // React bubbles the submit of a form that is portalled out of this one.
    if (event.target !== event.currentTarget) return;
    // A `render` element's own `onSubmit` (merged, it runs first) vetoed the submission
    // (conventions: a `preventDefault()` in the consumer's handler cancels the library's work), or
    // the listener above ignored it. One in flight stays the form's submission.
    const native = event.nativeEvent as SubmitEvent;
    if (event.defaultPrevented) {
      const current = submission.current;
      if (current?.event === native) submission.current = current.previous;
      return;
    }
    const { submitter } = native;
    // Only while the form is hidden (`<Activity>`, a Suspense fallback): the listener is off.
    if (ignored.current(native)) {
      event.preventDefault();
      return;
    }
    const form = event.currentTarget;
    const isReacts = submitter?.hasAttribute("formaction") === true;
    const busy = busyUploads(form);
    if (isReacts && busy.length > 0) {
      // React calls that action, and cannot wait (design 3.6.2 rule 11).
      event.preventDefault();
      const refused = submission.current;
      if (refused?.event === native) submission.current = refused.previous;
      for (const control of busy) control.refuse();
      return;
    }
    setFailed(false);
    let current = submission.current;
    if (current?.event !== native) submission.current = current = newSubmission(native, form, null);
    current.previous = null; // no veto can come any more
    // A per-button action: React's own path (and its automatic reset).
    if (isReacts) {
      setReacts(true);
      setReactRuns(reactRuns + 1);
      return;
    }
    // One of React's that is still pending counts until its end.
    if (!statusPending) setReacts(false);
    // react-dom now skips its action run and its reset, and still starts the form's status.
    event.preventDefault();
    let formData = new FormData(form, submitter);
    current.intercepted = true;
    current.formData = formData;
    const id = ++latestRun.current;
    // One call at a time (conventions 2.5, 2.7); `whilePending="run"` neither waits nor makes wait.
    const takesTurns = whilePending === "ignore";
    /**
     * This submission is over. If it is the newest, nothing follows an earlier success any more, so
     * that one is over too. Its transition can wait for data it loads, which would hold a transition
     * update of this one as well: then `write` is an ordinary update, and so is the end.
     */
    const endsNow = (write: () => void): true | "now" => {
      if (submission.current !== current) return true;
      const waiting = waitingSuccesses.current;
      if (waiting.size === 0) {
        commitWithAction(write);
        return true;
      }
      write();
      for (const end of waiting.values()) end();
      waiting.clear();
      return "now";
    };
    /** Shows the Form's own result, unless a newer submission has begun. */
    const show = (result: ReturnedResult | null): true | "now" => {
      release(id);
      return endsNow(() => setReturned(result));
    };
    /** What the action returned, if that is a result for this Form (not with the props). */
    const ownResult = (value: unknown): ReturnedResult | null => {
      const result = returnedResult(value);
      if (result === null) return null;
      if (latest.current.controlled) {
        if (isDev && !warnedReturned.current) {
          warnedReturned.current = true;
          console.error(
            "Form.Root: the action returned a result, and the form has an `errors` or `error` prop. " +
              "Pass one of the two.",
          );
        }
        return null;
      }
      const checked = checkedResult(result);
      const { unshown, unseen } = checked;
      if (isDev && unshown !== null && !warnedReturned.current) {
        warnedReturned.current = true;
        console.error(
          `Form.Root: the action returned an object whose \`${unshown.name}\` is not a message. The ` +
            "submission counts as failed, and the form shows nothing for that value. Return a " +
            "string or a list of strings: `{ error }`, or `{ errors }` with one for each field name.",
        );
      }
      if (unseen !== null) {
        const failure = new Error(
          `Form.Root: the action returned an \`${unseen.name}\` that the form cannot show.`,
          { cause: unseen.value },
        );
        // Like one that the action threw (design 3.2, conventions 2.4).
        afterScope(() => {
          if (report(failure)) turns.lost();
        });
      }
      return unshown !== null || hasFormError(checked.errors, checked.error) ? checked : null;
    };
    /** The Form resets, or the dialog around it closes, after the newest success (design 3.2). */
    const hasMoreToDo = (): boolean =>
      submission.current === current && (latest.current.autoReset || heldBy.current !== null);
    /** The action has succeeded, or the parent has its result: the end of the run. */
    const succeeds = (): EndRun => {
      const { controlled } = latest.current;
      if (!controlled && !hasMoreToDo()) {
        startTransition(() => setEndedEarly(id));
        return () => show(null);
      }
      // Pending until React commits this transition, and with it everything the submission brought.
      startTransition(() => {
        endAtCommit(id);
        if (!controlled && submission.current === current) setReturned(null);
      });
      if (!controlled) waitingSuccesses.current.set(id, endRun);
      return () => false;
    };
    const call = (): unknown => {
      const send = (): unknown => action(formData);
      const result = takesTurns ? turns.during(send) : send();
      if (!isThenable(result)) {
        // A `useActionState` dispatch returns nothing: its work is this transition's. No commit ends
        // the count of a form that is gone.
        if (!gone.current) counts.set(id, countPending());
        endAtCommit(id);
        setSettled(true);
      }
      return result;
    };
    /** `begin`: it is the turn of a submission that waited. */
    const act = async (begin?: () => void): Promise<EndRun> => {
      let holds = false;
      let end: EndRun = () => false;
      try {
        begin?.();
        const result = begin === undefined ? call() : callInTransition(call);
        if (!isThenable(result)) {
          const own = ownResult(result);
          return own === null ? end : () => show(own);
        }
        holds = takesTurns;
        const uncountRun = countPending();
        let value: unknown;
        try {
          value = await result;
        } finally {
          uncountRun();
        }
        const own = ownResult(value);
        end = own === null ? succeeds() : () => show(own);
        // Commits with the result, which this action still holds back.
        startTransition(() => setSettled(true));
      } catch (error) {
        // Reported, whichever submission it was, and not rethrown (conventions 2.4, 2.7).
        afterScope(() => {
          release(id);
          if (id === latestRun.current) setFailed(true);
          if (report(error)) turns.lost();
        });
        // No result: what the form shows stays (design 3.6).
        end = () => !latest.current.controlled && endsNow(ignore);
      }
      if (holds) turns.pass();
      return end;
    };
    let endRun: () => void = ignore;
    const send = (): void => {
      const turn =
        takesTurns && turns.taken()
          ? turns.wait(
              false,
              () => {},
              (begin) => void act(begin).then((end) => end()),
            )
          : undefined;
      // Always in the Form's transition, also while something is pending (conventions 2.3.1): a
      // `useActionState` dispatch must be called in one, and the Form cannot know that it has one.
      const run = async (): Promise<EndRun | void> => {
        if (turn === undefined) return act();
        const begin = await turn;
        // `null`: called without this transition, which has to end (`Turns.lost`).
        if (begin !== null) return act(begin);
      };
      startInScope(() => {
        endRun = startOwnTransition(run);
      });
    };
    const isBehind = takesTurns && waiting.isOrdered();
    if (busy.length === 0 && !isBehind) {
      begin(id, formData);
      send();
      return;
    }
    // Design 3.6.2: called when the uploads that run now have ended, with their values.
    const data = readUnfinished(form, submitter, busy);
    const sent = readUnfinished(form, null, busy);
    begin(id, formData, busy.length === 0 ? null : { data, busy });
    waiting.add({
      busy,
      inOrder: takesTurns,
      onUploaded: (valueOf) => {
        current.formData = formData = data.fill(valueOf);
        current.sent = sent.fill(valueOf);
        if (pendingRun.current?.id === id) {
          pendingRun.current.data = formData;
          pendingRun.current.unfinished = null;
        }
      },
      send,
      // Nothing was sent: what the form shows stays, as after an action that threw.
      onDrop: () => {
        release(id);
        if (id === latestRun.current) setFailed(true);
      },
    });
  };

  // The answer came while an `<Activity>` hid the form: seen at the reveal, when the user is doing
  // something else (selecting its tab). The messages are there; no focus move, nothing spoken. The
  // flag is cleared after the effects that can see the settle.
  const wasHidden = useRef(false);
  useHideEffect(() => {
    wasHidden.current = true;
  });

  const registerField = useCallback((registration: FormFieldRegistration) => {
    fields.current.add(registration);
    return () => {
      fields.current.delete(registration);
    };
  }, []);

  // The settle (design 3.2): the pending went `true → false`. The Fields rendered the result's
  // errors in that commit; this effect runs after it.
  const onSettled = useCallback(() => {
    isSettling.current = false;
    const form = formRef.current;
    if (form === null) return;
    const { errors, error, hasError, autoReset, failed } = latest.current;
    settledWith.current = { errors, error };
    if (isSuperseded()) return;
    // The action threw: there is no result, and the form stays as it is (design 3.6).
    if (failed) return;
    // The form-level messages, spoken once per settle while a `Form.Error` is mounted (3.7).
    const formMessages = formErrorCount.current > 0 ? normaliseErrorValue(error).join(" ") : "";
    const inTime = !wasHidden.current;
    const shown = shownErrors(fields.current);
    const hidden = hiddenErrors(form, errors, fields.current, submission.current?.formData);
    if (shown.length > 0 || hidden.length > 0) {
      if (!inTime) return;
      const settled = submission.current;
      const focused = form.ownerDocument.activeElement;
      const focusFirst = (): void => focusFirstError(form, fields.current, formMessages);
      const controls = sortByDocumentOrder(
        [...shown.map(({ target }) => target), ...hidden],
        (element) => element,
      );
      // Hidden content comes on screen first (tabs.md 5.5). If it does not, the first error that
      // is on screen gets the focus, unless the user has moved it meanwhile. A control that nothing
      // will show (`type="hidden"`, the app's own CSS) is passed over.
      const answer =
        (control: Element): RevealAnswer =>
        (revealed, tab = null) => {
          if (submission.current !== settled || !form.isConnected) return;
          if (revealed) return focusFirst();
          const place = placeAfterRefusal(form.ownerDocument, focused, tab);
          if (place === null) return;
          const fieldsShown = shownErrors(fields.current);
          if (fieldsShown.some(({ target }) => isRendered(target))) return focusFirst();
          const messages =
            fieldsShown.find(({ target }) => target === control)?.field.serverMessages() ??
            normaliseErrorValue(errors?.[(control as HTMLInputElement).name]);
          announceHidden(control, messages.join(" "), place, formMessages);
        };
      for (const control of controls) {
        if (isRendered(control)) break;
        if (claimReveal(control, answer(control))) return;
      }
      focusFirst();
      return;
    }
    // No focus move for a form-level error (3.7 rule 4): it is announced on the form.
    if (inTime) announce(form, formMessages);
    const success = submission.current;
    if (!autoReset || success?.intercepted !== true || hasError) return;
    if (closes.current?.(!inTime) === true || !isEdited(success, form)) {
      form.reset();
      const run = pendingRun.current;
      if (run !== null) {
        const { submitter } = success.event as SubmitEvent;
        const own =
          submitter?.isConnected === true && (submitter as HTMLButtonElement).form === form;
        run.reset = new FormData(form, own ? submitter : null);
      }
    }
  }, [latest, isSuperseded]);

  // The transition of a submission that was over at its settle has committed. The props can bring
  // its errors only now: `errors` was not passed at the settle (design 3.2).
  const [endedEarly, setEndedEarly] = useState(0);
  useEffect(() => {
    const { errors, error, controlled, hasError } = latest.current;
    if (endedEarly === 0 || !controlled || !hasError) return;
    if (!sameResult(settledWith.current, { errors, error })) onSettled();
  }, [endedEarly, latest, onSettled]);
  // After every effect that can be a settle: the one above runs again when `<Activity>` shows the form.
  useEffect(() => {
    wasHidden.current = false;
  }, []);

  // A submission that React runs: this joins its action, so it commits with the result. What an
  // earlier action returned is not about it.
  const joinReacts = useCallback(() => {
    startTransition(() => {
      setSettled(true);
      setReturned(null);
    });
  }, []);
  const [reactRuns, setReactRuns] = useState(0);
  useEffect(() => {
    if (reactRuns > 0) joinReacts();
  }, [reactRuns, joinReacts]);

  // A status that no submit event of this Form began: React replays a submission made before
  // hydration without one. Its promise is React's, so it is over when the status ends.
  const onStatusChange = useCallback(
    (next: boolean, data: FormData | null) => {
      setStatusPending(next);
      if (!next) {
        uncount(REPLAYED);
        release(REPLAYED);
      } else if (submission.current === null) {
        joinReacts();
        begin(REPLAYED, data);
        counts.set(REPLAYED, countPending());
      }
    },
    [counts, uncount, joinReacts],
  );

  const submittedData = useCallback(() => submission.current?.formData ?? null, []);

  const newestSubmission = useCallback(() => submission.current, []);

  const registerFormError = useCallback(() => {
    formErrorCount.current += 1;
    return () => {
      formErrorCount.current -= 1;
    };
  }, []);

  const formMessages = useMemo(() => normaliseErrorValue(error), [error]);

  const context = useMemo<FormContextValue>(
    () => ({
      errors,
      hasError,
      error: formMessages,
      registerFormError,
      registerField,
      submittedData,
      refreshFields,
      changedSinceSent,
      failed,
      newestSubmission,
      isSuperseded,
      holdRepeats,
      closesOnSuccess,
    }),
    [
      errors,
      hasError,
      formMessages,
      registerFormError,
      registerField,
      submittedData,
      refreshFields,
      changedSinceSent,
      failed,
      newestSubmission,
      isSuperseded,
      holdRepeats,
      closesOnSuccess,
    ],
  );

  const state: FormRootState = { pending };

  const element = useRender<ComponentPropsWithRef<"form">, FormRootState>({
    defaultElement: "form",
    render,
    state,
    className,
    style,
    children: (s) => (
      <FormPendingProvider
        own={isOwnPending}
        reacts={reacts}
        onStatusChange={isFunction ? onStatusChange : ignore}
        onEnd={onEnd}
        onSettled={isFunction ? onSettled : ignore}
      >
        {/* Only the form's own element reads the action: a Dialog.Form further down, portalled out
            of this form with the same action, is a form of its own. */}
        <FormActionContext value={null}>{resolveStateValue(children, s)}</FormActionContext>
      </FormPendingProvider>
    ),
    props: rest,
    libraryProps: {
      method: typeof action === "string" ? method : undefined,
      // React's own type wants `void | Promise<void>`; the library's actions return `unknown`
      // (conventions 2.2) and React ignores the result.
      action: action as ComponentPropsWithRef<"form">["action"],
      onSubmit: isFunction ? onSubmit : undefined,
      "data-pending": dataAttr(pending),
    },
    ref: libraryRef,
  });

  return (
    <FormContext value={context}>
      <FormActionContext value={typeof action === "function" ? action : null}>
        {element}
      </FormActionContext>
    </FormContext>
  );
}

FormRoot.displayName = "FormRoot";
