"use client";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  ChangeEvent,
  ComponentPropsWithRef,
  CSSProperties,
  FocusEvent,
  KeyboardEvent,
  RefObject,
} from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { commitWithAction } from "../internal/action/action-scope.js";
import {
  intendedValue,
  useControllableAction,
} from "../internal/action/use-controllable-action.js";
import { dataAttr } from "../internal/data-attr.js";
import { consumeEscape, isComposingKey, isEscapeRequest } from "../internal/escape-key.js";
import { useFieldControl, useFieldValueChange } from "../internal/form/use-field-control.js";
import { syncValueTracker } from "../internal/form/sync-value-tracker.js";
import { useResetTarget } from "../internal/form/use-form-reset.js";
import { focusStaysIn, hasFocusIn, useLeftDraft } from "../internal/form/use-left-draft.js";
import { useLateCommit, useRefusalAdvice } from "../internal/form/use-late-commit.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import type { FormAssociatedElement } from "../internal/form/use-form-owner-event.js";
import { useNativeGroupReconciliation } from "../internal/form/use-native-group-reconciliation.js";
import { transitionTypes } from "../internal/transition-types.js";
import type { Refusal } from "../internal/action/use-controllable-action.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  DraftKeepable,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { CONTROL_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { useLatest } from "../internal/use-latest.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Details passed as the second argument of `valueCommitAction` (conventions 9.4: a commit
 * action's details are `<Component>ValueCommitDetails`; TextField has no change action).
 */
export interface TextFieldValueCommitDetails extends ActionDetails {
  /**
   * `"activate"`: the user committed an edit (`details.event` is the `focusout` or the commit
   * key's `keydown`: Enter in an `<input>`, Ctrl+Enter or Cmd+Enter in a `<textarea>`).
   * `"platform"`: a form reset (the `reset` event), or text adopted at mount (`undefined`: typed
   * before hydration, restored by the browser).
   */
  readonly reason: ChangeReason;
  /**
   * The field is valid with this text: its native constraints and, inside a Field, `validate`.
   * `false` only for a form reset to an invalid text (an empty `required` field).
   */
  readonly valid: boolean;
}

/** The state the function props (`className`, `style`, `render`) receive. */
export interface TextFieldState {
  /** The shown value: the optimistic value (the committed one when nothing is in flight). */
  readonly value: string;
  /** The shown text: the draft while the user is editing, else `value`. */
  readonly text: string;
  /**
   * `text` is a draft a commit left unsaved (`data-unsaved`): it was invalid, or the action
   * called `details.keepDraft()`. Stays while the user types on; `false` once the draft is
   * cleared (saved, reverted, dropped), while a new commit is pending, and whenever the text
   * equals `value`.
   */
  readonly unsaved: boolean;
  /** A `valueCommitAction` dispatched through this field is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or the enclosing Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop. */
  readonly readOnly: boolean;
  /** The `required` prop, or the enclosing Field's. */
  readonly required: boolean;
  /** Inside a `Field.Root`: an error is shown for the field (`data-invalid`). `false` outside. */
  readonly invalid: boolean;
}

/**
 * Props of `TextField`.
 *
 * @see https://ui.funstack.work/components/text-field
 */
export interface TextFieldProps extends Omit<
  ComponentPropsWithRef<"input">,
  | "value"
  | "defaultValue"
  | "onChange"
  | "onKeyDown"
  | "onBlur"
  | "aria-invalid"
  | "className"
  | "style"
  | "children"
> {
  /** The saved text, controlled. `undefined` is uncontrolled. */
  value?: string;
  /**
   * Initial saved text in uncontrolled mode, and its form-reset target (latest).
   *
   * @defaultValue `""`
   */
  defaultValue?: string;
  /**
   * Runs inside the field's transition once per edit (blur, or the commit key: Enter in an
   * `<input>`, Ctrl+Enter or Cmd+Enter in a `<textarea>`), and for a platform change (a form reset,
   * text adopted at mount). Never called with invalid text of the user's (the native constraints and a
   * Field's `validate`), which stays in the field, unsaved, and is committed when it becomes valid
   * without another edit. A form reset is the one call with `details.valid` `false`, when its target
   * is invalid: `if (!details.valid) return details.reject()` saves nothing. Where the save goes: uncontrolled state is committed when it resolves;
   * a rejection keeps the text as an unsaved draft (the commit key tries again) and is reported to
   * the nearest `ActionErrorProvider`. `details.keepDraft(message?)` keeps it the same way and
   * reports nothing; inside a Field the message is its error. `details.reject()` shows the saved
   * text again. May be a Server Function.
   */
  valueCommitAction?: ChangeAction<string, TextFieldValueCommitDetails & DraftKeepable>;
  /**
   * Native `name`.
   *
   * @defaultValue the Field's `name` inside a `Field.Root`
   */
  name?: string;
  /**
   * Native `disabled`; also `true` when the enclosing Field is disabled.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * Native `readonly`: the text cannot be edited and nothing commits; `data-readonly`. Also
   * `true` when the enclosing Field is read-only.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /**
   * Native `required`; also `true` when the enclosing Field is required.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /** Class name, or a function of the state that returns one. */
  className?: StateValue<string | undefined, TextFieldState>;
  /** Inline style, or a function of the state that returns one. */
  style?: StateValue<CSSProperties | undefined, TextFieldState>;
  /**
   * Replace the default `<input type="text">`: a text `<input>` (`text`, `tel`, `url`, `email`,
   * `password`) or a `<textarea>` (`render={<textarea rows={4} />}`). `search` is not supported:
   * use `type="text"` with `role="searchbox"` and `enterKeyHint="search"`.
   */
  render?: RenderProp<ComponentPropsWithRef<"input">, TextFieldState>;
}

const COMMIT_TYPES = transitionTypes("text-field", "commit");
const commitTypes = () => COMMIT_TYPES;

/** The `<input>` types that hold free text (design 1, element constraints). */
const TEXT_TYPES = new Set(["text", "tel", "url", "email", "password"]);

type TextElement = HTMLInputElement | HTMLTextAreaElement;

/** A kept draft (conventions 3.3.1, 2.4.2): its text, and why a commit left it. */
interface KeptDraft {
  readonly text: string;
  readonly kind: "invalid" | "refused";
  /** The reason of the commit that left it. */
  readonly reason: ChangeReason;
}

/**
 * A text field that saves itself (design/components/text-field.md). The typed text is an urgent
 * internal draft; a blur or the commit key (Enter in an `<input>`, Ctrl+Enter or Cmd+Enter in a
 * `<textarea>`) commits it through `valueCommitAction` in the field's transition (`data-pending`
 * meanwhile; a failed save keeps the text, marked `data-unsaved`). Escape with an edited draft puts
 * the saved text back and consumes the key (conventions 15). One element: it carries `name`, the
 * constraints and the text the form posts.
 *
 * Owned keys (conventions 1.2): `value` (the shown text), `onChange`, `onKeyDown`, `onBlur`,
 * `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`; inside a `Field.Root` also
 * `id`, `name`, `disabled`, `required`, `readOnly`, `aria-invalid`, `aria-describedby`
 * (token-merged) and `data-invalid`. Everything else passes through; the library sets no
 * default but `type="text"` on the default element.
 *
 * @see https://ui.funstack.work/components/text-field
 */
export function TextField(props: TextFieldProps) {
  const {
    value,
    defaultValue,
    valueCommitAction,
    name: nameProp,
    disabled: disabledProp = false,
    readOnly: readOnlyProp = false,
    required: requiredProp = false,
    className,
    style,
    render,
    ...rest
  } = props;

  // --- Field (design 7) -----------------------------------------------------------------------

  const field = useFieldControl({
    labelable: true,
    name: nameProp,
    disabled: disabledProp,
    required: requiredProp,
    readOnly: readOnlyProp,
    id: rest.id,
    component: "TextField",
  });
  const { disabled, required, readOnly } = field;
  const invalid = field.state?.invalid ?? false;

  // --- State (design 2) -----------------------------------------------------------------------

  const elementRef = useRef<TextElement | null>(null);
  const { optimistic, pending, dispatch, latestInFlight } = useControllableAction<
    string,
    TextFieldValueCommitDetails & DraftKeepable
  >({
    controlled: value,
    defaultValue,
    initialValue: "",
    action: valueCommitAction,
    consumer: { prop: "valueCommitAction", action: valueCommitAction },
    transitionTypes: commitTypes,
    warn: { component: "TextField", prop: "value" },
    log: { component: "TextField", state: "value", typed: () => elementRef.current },
  });

  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  /**
   * The draft is a kept draft (conventions 3.3.1), unchanged since a commit left it: `"invalid"`,
   * invalid at its commit, so nothing was dispatched; `"refused"`, the text an action kept with
   * `details.keepDraft()` (2.4.2: the commit key tries again, a blur does not). `null` for an
   * ordinary draft and for none.
   */
  const keptRef = useRef<KeptDraft | null>(null);
  /** A commit left the draft unsaved (conventions 3.3.1 rule 9); survives an edit. */
  const [unsavedMark, setUnsavedMark] = useState(false);
  const unsavedRef = useRef(false);
  /** The refusal message handed to the Field (field-form.md 2.2), `undefined` for none. */
  const refusalRef = useRef<string | undefined>(undefined);

  const text = draft ?? optimistic;
  // Never on a draft equal to the shown value: a parent that adopted the text has nothing unsaved.
  const unsaved = unsavedMark && draft !== null && draft !== optimistic;

  const state = useMemo<TextFieldState>(
    () => ({ value: optimistic, text, unsaved, pending, disabled, readOnly, required, invalid }),
    [optimistic, text, unsaved, pending, disabled, readOnly, required, invalid],
  );

  // An Escape revert, a rollback and a controlled change move the text with no event the Field
  // hears; typing does too, which the Field heard already (design 7, no `takeEdit`).
  useFieldValueChange(text);

  const latest = useLatest({
    pending,
    optimistic,
    disabled,
    readOnly,
  });

  const { reportRefusal, showCommitError } = field;
  const adviseRefusal = useRefusalAdvice("TextField");
  const rendersState = typeof render === "function";
  /** Hands the Field the refusal message, or withdraws it; in the caller's batch (same commit). */
  const showRefusal = useCallback(
    (message: string | undefined) => {
      if (refusalRef.current === message) return;
      refusalRef.current = message;
      reportRefusal(message);
    },
    [reportRefusal],
  );

  const markUnsaved = useCallback((on: boolean) => {
    if (unsavedRef.current === on) return;
    unsavedRef.current = on;
    setUnsavedMark(on);
  }, []);

  const openDraft = useCallback(
    (next: string) => {
      draftRef.current = next;
      // An edit makes a kept draft an ordinary one again (conventions 3.3.1 rule 5); it stays
      // unsaved (rule 9), and the refusal message leaves (conventions 2.4.2, "The message").
      keptRef.current = null;
      setDraft(next);
      showRefusal(undefined);
    },
    [showRefusal],
  );

  const clearDraft = useCallback(() => {
    markUnsaved(false);
    showRefusal(undefined);
    keptRef.current = null;
    if (draftRef.current === null) return;
    draftRef.current = null;
    setDraft(null);
  }, [markUnsaved, showRefusal]);

  const { keptNow, leaveField } = useLeftDraft({
    value,
    pending,
    isHeld: () => keptRef.current !== null || unsavedRef.current,
    isInside: () => hasFocusIn(elementRef.current),
    end: clearDraft,
  });

  /**
   * Puts `kept.text` back as a kept draft after a refusal (conventions 2.4.2): unsaved, with the
   * action's message. The characters on screen are the same as before (the draft, then the
   * optimistic value, then the draft), so react-dom writes nothing to the element.
   *
   * A transition update: called from the settle of the action, it is entangled with that action's
   * transition and commits with its end, so the draft, `data-unsaved`, the Field's message and
   * the optimistic revert are one commit, and no commit shows the saved text (text-field.md 5).
   * A keystroke meanwhile is an urgent update queued after it, so it is applied last and wins.
   */
  const keepDraft = useCallback(
    (kept: KeptDraft, message: string | undefined) => {
      draftRef.current = kept.text;
      keptRef.current = kept;
      keptNow(true);
      unsavedRef.current = true;
      refusalRef.current = message;
      commitWithAction(() => {
        setDraft(kept.text);
        setUnsavedMark(true);
        reportRefusal(message);
      });
    },
    [keptNow, reportRefusal],
  );

  /**
   * The `onReject` of a writing dispatch of `text`: after `details.keepDraft()`, for the latest
   * dispatch only and only when the user has not opened a draft meanwhile (2.4.2 item 5), the
   * text is the draft again.
   */
  const keepOnRefusal = useCallback(
    (text: string, reason: ChangeReason) => (refusal: Refusal) => {
      if (!refusal.keptDraft || !refusal.latest || !refusal.mounted) return;
      if (draftRef.current !== null) return;
      keepDraft({ text, kind: "refused", reason }, refusal.message);
    },
    [keepDraft],
  );

  // --- The commit (design 4.2) ------------------------------------------------------------------

  // field-form.md 7.5: at every commit the element already holds the text (the draft being
  // committed, the reset text, the text adopted at mount).
  const nextValidity = useNextValidity();
  /** The one way to the action. `text` is valid, unless a form reset brings it (conventions 3.3.1). */
  const save = useCallback(
    (text: string, event: Event | undefined, reason: ChangeReason, valid = true) => {
      // `keepDraft` is virtual: `callAction` attaches it for the action (conventions 2.4.2).
      const details = createActionDetails(event, { reason, valid }) as TextFieldValueCommitDetails &
        DraftKeepable;
      dispatch(text, details, { keepDraft: true, onReject: keepOnRefusal(text, reason) });
    },
    [dispatch, keepOnRefusal],
  );
  /** Invalid text stays a draft, unsaved, and nothing is dispatched (conventions 3.3.1). */
  const keepInvalid = useCallback(
    (text: string, reason: ChangeReason) => {
      // Not one that the user did not touch since.
      if (keptRef.current === null) keptNow();
      draftRef.current = text;
      setDraft(text);
      keptRef.current = { text, kind: "invalid", reason };
      showRefusal(undefined);
      markUnsaved(true);
    },
    [keptNow, markUnsaved, showRefusal],
  );

  /** `byKey`: the commit key (Enter, Ctrl+Enter), which retries a refused draft; else a blur. */
  const commit = useCallback(
    (event: Event, byKey: boolean) => {
      const open = draftRef.current;
      if (open === null) return;
      const { optimistic: shown, disabled: off, readOnly: ro } = latest.current;
      // While pending, a refused text is still the shown one: the rollback has not committed.
      if (keptRef.current?.kind === "refused" && !byKey && latest.current.pending) return;
      // Disabled or read-only, or nothing changed (conventions 2.3 item 8): no dispatch.
      if (off || ro || open === shown) {
        clearDraft();
        return;
      }
      // Step 4: a draft the action refused and that has not changed (an edit drops it): a blur
      // leaves it, the commit key tries again (conventions 2.4.2 item 7).
      if (keptRef.current?.kind === "refused" && !byKey) return;
      // Step 5: invalid text stays a draft and nothing is dispatched (conventions 3.3.1).
      if (!nextValidity.native(elementRef.current)) {
        keepInvalid(open, "activate");
        showCommitError(byKey && (event as globalThis.KeyboardEvent));
        adviseRefusal(elementRef.current, rendersState);
        return;
      }
      // Step 6.
      clearDraft();
      save(open, event, "activate");
    },
    [
      adviseRefusal,
      clearDraft,
      keepInvalid,
      latest,
      nextValidity,
      rendersState,
      save,
      showCommitError,
    ],
  );

  // A kept invalid text that became valid with no edit (conventions 3.3.1 rule 6).
  useLateCommit({
    element: elementRef,
    owns: (node) => node === elementRef.current,
    isOpen: () => draftRef.current !== null,
    isKept: () => keptRef.current?.kind === "invalid",
    isValid: () => nextValidity.native(elementRef.current),
    commit: () => {
      const kept = keptRef.current;
      clearDraft();
      // Equal: the parent adopted the text meanwhile.
      if (kept !== null && kept.text !== latest.current.optimistic) {
        save(kept.text, undefined, kept.reason);
      }
    },
  });

  // The refusal message lives only while the control is unsaved (conventions 2.4.2, "The
  // message"): a keepDraft() whose parent adopted the value left nothing unsaved, so the message
  // is withdrawn before paint. `unsavedMark` committed true means the keep's batch (which
  // reported the message) has committed, so a render before it cannot withdraw it early.
  useLayoutEffect(() => {
    if (unsavedMark && !unsaved && refusalRef.current !== undefined) showRefusal(undefined);
  }, [unsavedMark, unsaved, showRefusal]);

  // `disabled` or `readOnly` turning on ends a kept draft, and an unsaved one the user typed on
  // (conventions 3.3.1 rule 5, 2.4.2 item 8); an open draft is dropped by its commit (4.2 step 2).
  useLayoutEffect(() => {
    if ((disabled || readOnly) && (keptRef.current !== null || unsavedRef.current)) clearDraft();
  }, [disabled, readOnly, clearDraft]);

  const keyDown = useCallback(
    (event: globalThis.KeyboardEvent, element: TextElement) => {
      if (event.key === "Enter") {
        // An Enter that confirms a composition is the IME's, with any modifier.
        if (isComposingKey(event)) return;
        if (element.tagName === "INPUT") {
          // Not prevented: inside a form the implicit submission follows (design 7).
          commit(event, true);
          return;
        }
        // A textarea: Enter without Ctrl or Cmd is not the field's (a new line, alone or with
        // Shift; the engine's with Alt); Ctrl or Cmd commits
        // (design 4.2). Always prevented, so the key means one thing and adds no line.
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        commit(event, true);
        return;
      }
      // Escape reverts an edited draft, in the field's own handler (design 4.3, conventions 15).
      if (!isEscapeRequest(event)) return;
      const open = draftRef.current;
      if (open === null || open === latest.current.optimistic) return;
      clearDraft();
      consumeEscape(event);
    },
    [clearDraft, commit, latest],
  );

  // --- Residual browser paths: mount reconciliation and form reset (design 4.4) ----------------

  const resetTarget = useResetTarget(value, defaultValue) ?? "";

  useNativeGroupReconciliation<string>({
    element: elementRef as RefObject<FormAssociatedElement | null>,
    readCurrent: () => {
      const element = elementRef.current;
      const current = latest.current.optimistic;
      if (element === null || element.value === current) return current;
      // Still being typed (focused before hydration): the user's blur or commit key commits it.
      if (element.ownerDocument.activeElement === element) {
        openDraft(element.value);
        return current;
      }
      return element.value;
    },
    readDefault: () => {
      // The reset algorithm wrote the text past react-dom's value tracker (rule 6).
      syncValueTracker(elementRef.current);
      // A reset clears an open draft whatever the target.
      clearDraft();
      return resetTarget;
    },
    base: () => intendedValue(latestInFlight, latest.current.optimistic),
    onPlatformChange: (next, event) => {
      const element = elementRef.current;
      // A click on a reset button gets here before the engine's reset algorithm has written it.
      if (element !== null && element.value !== next) element.value = next;
      const valid = nextValidity.native(element);
      // A reset (the one with an event) is not the user's entry: no draft, valid or not (conventions
      // 3.3.1 rule 10).
      if (valid || event !== undefined) save(next, event, "platform", valid);
      else keepInvalid(next, "platform");
    },
    // Read-only (internal-hooks 3.8 rule 10): text restored by the browser is put back.
    readOnly,
    restore: () => {
      clearDraft();
      const element = elementRef.current;
      const want = intendedValue(latestInFlight, latest.current.optimistic);
      if (element !== null && element.value !== want) element.value = want;
    },
    onResetEvent: () => {
      // react-dom keeps a controlled input's `defaultValue` equal to its value: the reset target
      // is written right before the reset algorithm reads it (conventions 3.8 rule 6).
      const element = elementRef.current;
      if (element !== null) element.defaultValue = resetTarget;
    },
  });

  // --- Element ----------------------------------------------------------------------------------

  const checkElement = useElementCheck(
    isDev &&
      ((element) => {
        if (element.tagName === "TEXTAREA") return null;
        if (element.tagName === "INPUT" && TEXT_TYPES.has((element as HTMLInputElement).type)) {
          return null;
        }
        const type = element.tagName === "INPUT" ? (element as HTMLInputElement).type : "";
        if (type === "search") {
          return (
            'TextField: type="search" is not supported. In a search field Escape is the ' +
            "engine's own key (it empties the field), which would give Escape two meanings. " +
            'Use type="text" with role="searchbox" (the role type="search" gives) and ' +
            'enterKeyHint="search".'
          );
        }
        return (
          `TextField: rendered <${element.tagName.toLowerCase()}` +
          `${type === "" ? "" : ` type="${type}"`}>. Render a text <input> (text, tel, url, ` +
          "email, password) or a <textarea>: other inputs sanitise their value " +
          "(NumberField exists for numbers)."
        );
      }),
  );
  const libraryRef = useCallback(
    (element: HTMLElement) => {
      checkElement?.(element);
      elementRef.current = element as TextElement;
      return () => {
        if (elementRef.current === element) elementRef.current = null;
      };
    },
    [checkElement],
  );
  // Development check (conventions 9.5): the field needs a name, from a `<label for>`, a
  // wrapping `<label>` (a `Field.Label` included), `aria-label` or `aria-labelledby`.
  const checkName = useNameWarning(
    isDev &&
      "TextField: the field has no accessible name. Associate a <label for>, use Field.Label, " +
        "or give it aria-label / aria-labelledby.",
    CONTROL_NAME,
  );
  const ref = useMergedRefs<HTMLElement>(libraryRef, field.ref, checkName);

  const libraryProps: ComponentPropsWithRef<"input"> & DataAttributes = {
    ...field.attributes,
    ...(field.inField
      ? { name: field.name, disabled: field.disabled, required: field.required }
      : {}),
    value: text,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      openDraft(event.currentTarget.value);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      keyDown(event.nativeEvent, event.currentTarget);
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      commit(event.nativeEvent, false);
      if (!focusStaysIn(event.currentTarget, event.nativeEvent)) leaveField();
    },
    "data-pending": dataAttr(pending),
    "data-unsaved": dataAttr(unsaved),
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
    ...(field.inField && { readOnly }),
  };

  return useRender<ComponentPropsWithRef<"input">, TextFieldState>({
    defaultElement: "input",
    render,
    state,
    className,
    style,
    children: undefined,
    // Outside a Field the own props are ordinary pass-through (Field.Control's rule).
    props: {
      ...(render === undefined ? { type: "text" } : {}),
      ...rest,
      ...(field.inField
        ? {}
        : { name: nameProp, disabled: disabledProp, required: requiredProp, readOnly }),
    },
    libraryProps,
    ref,
  });
}

TextField.displayName = "TextField";
