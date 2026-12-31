"use client";
import { isValidElement, use, useCallback, useLayoutEffect, useRef, useState } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  ReactElement,
  ReactNode,
  RefObject,
} from "react";
import { FormRoot } from "../form/form-root.js";
import { FormActionContext, FormContext, FormHeldContext } from "../internal/form/field-context.js";
import type { FormSubmission } from "../internal/form/field-context.js";
import { useOwnerRequest } from "../internal/action/use-owner-request.js";
import { FormStatusWatcher } from "../internal/form/form-status-watcher.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { resolveRender, resolveStateValue, useRender } from "../internal/use-render.js";
import { hasFormError } from "../internal/form/validity.js";
import { useDialogContext } from "./dialog-context.js";
import type { DialogNamespace } from "./dialog-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Dialog.Form`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface DialogFormState {
  /** `useFormStatus().pending` of this form, exposed for `className` / `children` functions. */
  readonly pending: boolean;
}

/**
 * Props of `Dialog.Form`.
 *
 * @see https://ui.funstack.work/components/dialog
 */
export interface DialogFormProps extends Omit<
  ComponentPropsWithRef<"form">,
  "method" | "action" | "className" | "style" | "children"
> {
  /**
   * React form action (`(formData) => unknown`, may be a Server Function). Passed to the form
   * unwrapped so React's progressive enhancement is kept; the dialog closes with the submitter's
   * `value` as `returnValue` once the action's transition settles (see `closeOnSettle`): in
   * library mode through the Root (`openChangeAction(false)` awaited, view transition if set),
   * in JS-free mode with `close(value)`. The form is then a `Form.Root`: an action that throws or
   * rejects leaves the dialog open with its values and is reported to the nearest
   * `ActionErrorProvider`. Without `action` the form renders `method="dialog"`: submitting closes
   * the dialog, natively in JS-free mode
   * and through the Root in library mode (a `preventDefault()` in your own `onSubmit` blocks
   * both; `stopPropagation()` there leaves the close to the browser, reported to `onOpenChange`
   * as a fact).
   * A string `action` (a URL) is a plain navigating form. Pass a function from the first render
   * on: a change to or from a function `action` remounts the form, and typed text is lost.
   */
  action?: string | ((formData: FormData) => unknown);
  /**
   * With a function `action`: close the dialog once the action's transition settles without
   * throwing and with no error in the form (pass them with
   * `render={<Form.Root errors={state.errors} error={state.error} />}`): a
   * settle whose `errors` has a non-empty entry (hidden stale ones included) or whose
   * form-level `error` is not empty (the `autoReset` rule) keeps the dialog open; the Form
   * focuses the first errored field or announces the form-level error.
   *
   * Without `errors` and `error` the library never sees a result, so any settle that does not
   * throw counts, including a `useActionState` result that reports errors: pass them as above,
   * throw to keep the dialog open, or set `closeOnSettle={false}`
   * and close it yourself (a `Dialog.Close`, a submit button in a separate `method="dialog"`
   * form, or a controlled `open`). A `formMethod="dialog"` submitter inside this form cannot
   * close it: React prevents every submit of a form with a function `action` and runs the
   * action again.
   *
   * The dialog is not closed either when it was closed (Escape, a Close part) while the action
   * ran, also if the user re-opened it meanwhile.
   *
   * @defaultValue `true`
   */
  closeOnSettle?: boolean;
  /**
   * Only with a string `action` (a navigating form, for example `"post"`). Owned otherwise:
   * `"dialog"` without `action`, React's own with a function `action`.
   */
  method?: ComponentPropsWithRef<"form">["method"];
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DialogFormState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DialogFormState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, DialogFormState>;
  /**
   * Replace the default `<form>` (element form) or take over rendering (function form). With a
   * function `action`, a component or a function renders its own form and must render a
   * `Form.Root` to keep the dialog open when the action fails (a warning is logged in development
   * otherwise); a `<form>` element needs nothing.
   */
  render?: RenderProp<ComponentPropsWithRef<"form">, DialogFormState>;
}

/**
 * A form that completes the dialog. Without `action`: `<form method="dialog">`, so a submit
 * closes the dialog with the submitter's `value` as `returnValue` (natively in JS-free mode;
 * in library mode the Popup cancels the submission and closes through the Root). With a
 * function `action`: a `Form.Root` (conventions 2.7) and a status watcher that closes the dialog
 * once the action has settled, with the submitter's `value`, unless `closeOnSettle` is `false`,
 * the dialog was closed while the action ran, the action threw or rejected, or the result has an
 * error, a field one or a form-level one (`render={<Form.Root errors={...} error={...} />}`, the
 * recommended composition for validation).
 *
 * `DialogFormState.pending` is this form's own status, not folded into any control's `pending`
 * (conventions 2.7); with a function `action` the `Form.Root` also emits it as `data-pending`.
 * Submit buttons read `useFormStatus()` themselves, or are a `Form.Submit`.
 *
 * Owned keys (conventions 1.2): `method` (except with a string `action`), `action`.
 *
 * @see https://ui.funstack.work/components/dialog
 */
export function DialogForm(props: DialogFormProps) {
  return useDialogForm(props, "Dialog");
}

DialogForm.displayName = "DialogForm";

/** The body of `Dialog.Form`, also run by `AlertDialog.Form` (alert-dialog.md 8). */
export function useDialogForm(
  {
    action,
    closeOnSettle = true,
    method,
    className,
    style,
    children,
    render,
    ...rest
  }: DialogFormProps,
  namespace: DialogNamespace,
): ReactNode {
  const ctx = useDialogContext(`${namespace}.Form`);
  const { popupRef, recordCloseIntent, requestClose } = ctx;
  const isLibrary = ctx.mode === "library";
  const [pending, setPending] = useState(false);
  // The newest submission, as the `Form.Root` has it: it knows which submits it ignored and which
  // the consumer vetoed. Without one, the last submit event (`ownSubmission`).
  const formNewest = useRef<(() => FormSubmission | null) | null>(null);
  const ownSubmission = useRef<FormSubmission | null>(null);
  const newest = useCallback(
    () => (formNewest.current === null ? ownSubmission.current : formNewest.current()),
    [],
  );
  // The newest submission when the dialog last closed (Escape, a Close part): its settle must not
  // close the dialog again, also when the user re-opened it meanwhile.
  const closedDuring = useRef<FormSubmission | null | undefined>(undefined);
  // The close asked for once the action has settled: until it has an outcome, a submit that repeats
  // the submission is ignored (conventions 2.5.1). It would run a completed action again.
  const { requested: closeRequested, isPending: isClosing } = useOwnerRequest(ctx.pending);
  const watches = typeof action === "function";
  // Already the element of a `Form.Root` (`<Form.Root render={<Dialog.Form />}>`), which passed it
  // its own action: that one runs the submission.
  const isFormElement = use(FormActionContext) === action;

  const libraryRef = useCallback(
    (form: HTMLFormElement) => {
      const onSubmit = (event: Event) => {
        if (event.target !== form) return;
        const submitter = (event as SubmitEvent).submitter as
          | HTMLButtonElement
          | HTMLInputElement
          | null;
        ownSubmission.current = { event, value: submitter?.value ?? "" };
      };
      const dialog = form.closest("dialog");
      const onClose = (event: Event) => {
        if (event.target === dialog) closedDuring.current = newest();
      };
      form.addEventListener("submit", onSubmit, true);
      dialog?.addEventListener("close", onClose);
      return () => {
        form.removeEventListener("submit", onSubmit, true);
        dialog?.removeEventListener("close", onClose);
      };
    },
    [newest],
  );

  // `clean`: the action did not fail and its result has no error (always `true` without a
  // `Form.Root`, a component or function `render`).
  const onSettled = useCallback(
    (clean: boolean) => {
      const dialog = popupRef.current;
      const submitted = newest();
      if (!closeOnSettle || closedDuring.current === submitted) return;
      // A result with field errors keeps the dialog open; the Form.Root focuses the first errored
      // field (design/components/dialog.md, "Dialog.Form and Form.Root").
      if (!clean) return;
      if (dialog === null || !dialog.open) return;
      const returnValue = submitted?.value ?? "";
      if (isLibrary) {
        // A library-owned close (design 2.3): `openChangeAction(false)` awaited, then
        // `close(returnValue)` in the commit, inside the view transition if set.
        closeRequested();
        requestClose(submitted?.event, "activate", returnValue);
        return;
      }
      recordCloseIntent({ reason: "activate", event: submitted?.event });
      dialog.close(returnValue);
    },
    [newest, closeOnSettle, popupRef, isLibrary, recordCloseIntent, requestClose, closeRequested],
  );

  const [held, setHeld] = useState(false);
  const state: DialogFormState = { pending: pending || held };

  return useRender<ComponentPropsWithRef<"form">, DialogFormState>({
    defaultElement: "form",
    render: watches && !isFormElement ? formRootRender(render) : render,
    state,
    className,
    style,
    children: (s) => (
      <>
        {resolveStateValue(children, s)}
        <DialogFormSettle
          namespace={namespace}
          watches={watches}
          missingAction={action === undefined}
          formNewest={formNewest}
          isClosing={isClosing}
          onPendingChange={setPending}
          onHeldChange={setHeld}
          onSettled={onSettled}
        />
      </>
    ),
    props: rest,
    libraryProps: {
      method: action === undefined ? "dialog" : typeof action === "string" ? method : undefined,
      // React's own type wants `void | Promise<void>`; the library's actions return `unknown`
      // (conventions 2.2) and React ignores the result.
      action: action as ComponentPropsWithRef<"form">["action"],
    },
    ref: libraryRef,
  });
}

/**
 * With a function `action` the form is a `Form.Root` (conventions 2.7), so that a failed action is
 * reported and the dialog stays. A component or function `render` renders what it renders.
 */
function formRootRender(render: DialogFormProps["render"]): DialogFormProps["render"] {
  const resolved = resolveRender(render);
  if (resolved === undefined) return <FormRoot />;
  return isValidElement(resolved) && resolved.type === "form" ? (
    <FormRoot render={resolved as ReactElement<ComponentPropsWithRef<"form">>} />
  ) : (
    render
  );
}

/**
 * Rendered among the form's children, so it reads the `FormContext` exactly when the form is a
 * `Form.Root` (either orientation of the `render` composition): the settle close then waits for
 * a result with no error (`hasFormError`, the `autoReset` predicate: hidden stale entries
 * included, and the form-level `error`), and does not follow an action that failed.
 */
function DialogFormSettle({
  namespace,
  watches,
  missingAction,
  formNewest,
  isClosing,
  onPendingChange,
  onHeldChange,
  onSettled,
}: {
  readonly namespace: DialogNamespace;
  readonly watches: boolean;
  readonly missingAction: boolean;
  readonly formNewest: RefObject<(() => FormSubmission | null) | null>;
  readonly isClosing: () => boolean;
  readonly onPendingChange: (pending: boolean) => void;
  /** The submission waits for hidden Tabs panels (tabs.md 5.9). */
  readonly onHeldChange: (held: boolean) => void;
  readonly onSettled: (clean: boolean) => void;
}) {
  const form = use(FormContext);
  const held = use(FormHeldContext) && form !== null;
  useLayoutEffect(() => onHeldChange(held), [held, onHeldChange]);
  useDevWarning(
    form !== null && missingAction,
    isDev &&
      `${namespace}.Form: rendered as a \`Form.Root\`, it needs a function \`action\`; without ` +
        "one the form navigates instead of closing the dialog. Render a plain " +
        `\`<${namespace}.Form>\` for a \`method="dialog"\` form.`,
  );
  useDevWarning(
    form === null && watches,
    isDev &&
      `${namespace}.Form: with a function \`action\`, a component or function \`render\` must ` +
        "render a `Form.Root`, and this one does not. If the action fails, the error is not " +
        "reported to the `ActionErrorProvider`: it reaches the nearest Error Boundary, which " +
        "replaces the dialog. Render `<Form.Root {...props}>` instead of `<form {...props}>`.",
  );
  const newestSubmission = form?.newestSubmission ?? null;
  useLayoutEffect(() => {
    formNewest.current = newestSubmission;
  }, [formNewest, newestSubmission]);
  const holdRepeats = form?.holdRepeats;
  useLayoutEffect(() => {
    holdRepeats?.(isClosing);
    return () => holdRepeats?.(null);
  }, [holdRepeats, isClosing]);
  const isForm = form !== null;
  const errors = form?.errors;
  const error = form?.error;
  const failed = form?.failed ?? false;
  const settled = useCallback(
    () => onSettled(!isForm || (!failed && !hasFormError(errors, error))),
    [isForm, failed, errors, error, onSettled],
  );
  if (!watches) return null;
  return <FormStatusWatcher onPendingChange={onPendingChange} onSettled={settled} />;
}
