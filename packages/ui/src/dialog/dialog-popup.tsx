"use client";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  ReactNode,
  RefObject,
  ViewTransitionClass,
} from "react";
import { useContentFocusProbe } from "../internal/overlay/content-focus-probe.js";
import { withCssTransitionCut } from "../internal/overlay/css-transition-cut.js";
import {
  commandOf,
  renderOverlayContent,
  resolveInitialFocus,
  returnFocusToTrigger,
  useCloseHold,
  useInitialFocusTarget,
  useJsFreePropWarnings,
  useMountedRef,
  useTwoStepMount,
} from "../internal/overlay/overlay-popup.js";
import {
  createPopupFlags,
  logShownIfChanged,
  reportFact,
  showWithFocus,
} from "../internal/overlay/overlay-show.js";
import { useApplyOpenState } from "../internal/overlay/use-apply-open-state.js";
import { eventSource, markInvokerOpen, openReason } from "../internal/overlay/invokers.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import { dataAttr } from "../internal/data-attr.js";
import type { ChangeReason, RenderProp, StateValue } from "../internal/types.js";
import { paragraphBreakMessage } from "../internal/paragraph-break.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useClosedDisplayCheck } from "../internal/overlay/closed-display-check.js";
import { popoverHideRunning } from "../internal/overlay/running-hides.js";
import { hidePopoversForDialogShow } from "../internal/overlay/dialog-show-hides.js";
import { endTransitionOnPress } from "../internal/overlay/press-during-transition.js";
import { rememberClicks } from "../internal/overlay/second-press.js";
import { cancelRepeatsAcross } from "../internal/overlay/held-key.js";
import { stopLabelClicks } from "../internal/overlay/label-click.js";
import { useLatest } from "../internal/use-latest.js";
import { useModalRegistration } from "../internal/overlay/use-modal-registration.js";
import { useShownNameWarning } from "../internal/use-name-warning.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import { titleDescriptionRefs } from "../internal/use-title-description.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useDialogContext } from "./dialog-context.js";
import type { DialogNamespace } from "./dialog-context.js";
import { listenDialogDismiss, listenDialogOutsidePress } from "./dialog-dismiss.js";

/**
 * State of `Dialog.Popup`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface DialogPopupState {
  /** Committed open state (library mode); `false` in JS-free mode. Read `:open` for the DOM truth. */
  readonly open: boolean;
  /** The Root's `modal`. */
  readonly modal: boolean;
}

/**
 * Props of `Dialog.Popup`.
 *
 * @see https://ui.funstack.work/components/dialog
 */
export interface DialogPopupProps extends Omit<
  ComponentPropsWithRef<"dialog">,
  | "id"
  | "open"
  | "closedby"
  | "popover"
  | "onToggle"
  | "onBeforeToggle"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Library mode: what happens to the children while the dialog is closed.
   * - `false` (default): not rendered. Mounting them is part of the opening transition, so
   *   content that suspends holds the open until it is ready. Unmount waits for the dialog's
   *   exit animations.
   * - `true`: rendered inside `<Activity mode="hidden">`: DOM and state preserved, effects
   *   stopped, pre-rendered at low priority. Not in the server HTML.
   *
   * Ignored in JS-free mode (always mounted).
   *
   * @defaultValue `false`
   */
  keepMounted?: boolean;
  /**
   * Element to focus when the dialog opens: a ref, or a selector resolved inside the dialog.
   * The library writes `autofocus` on it right before `showModal()` / `show()` and the platform
   * focuses it. Use `tabIndex={-1}` on a heading or wrapper for long or destructive dialogs (APG).
   *
   * In JS-free mode the browser opens the dialog itself, so the attribute is written after
   * hydration and kept while mounted; before hydration only `autoFocus` in the markup works.
   *
   * @defaultValue the platform's choice (first focusable descendant; the dialog itself if none)
   */
  initialFocus?: RefObject<HTMLElement | null> | string;
  /**
   * Close on a click outside the dialog (on the backdrop for modal dialogs).
   * Baseline: JS `pointerdown` + `click` listeners, which close only when both the press and the
   * click land outside (a drag that starts inside, such as selecting text, never closes); with
   * `experimental_closedBy`, native `closedby="any"`, which behaves the same. A click on the
   * Trigger of an open non-modal dialog counts as outside, as it does natively. A right- or
   * middle-click outside closes it too, in every engine (`details.event` is that press).
   *
   * @defaultValue `false`
   */
  lightDismiss?: boolean;
  /**
   * Experimental (Chrome 134+, Firefox 141+; Safari 27.0 ignores it). Renders `closedby`
   * (`"any"` when `lightDismiss`, else `"closerequest"`) and skips the JS dismiss listeners where
   * `HTMLDialogElement.prototype.closedBy` exists. Elsewhere the JS baseline stays active.
   *
   * @defaultValue `false`
   */
  experimental_closedBy?: boolean;
  /**
   * Library mode only. The class of the `<ViewTransition>` around the dialog. A string animates
   * this dialog's own opens and closes that the library dispatched, in all engines, and its own
   * mount and unmount: it is keyed on the Root's internal instance type, so another dialog, an
   * unrelated commit and a content change inside the open popup start no view transition through
   * it. A controlled `open` the parent changes in its own transition needs a map keyed on
   * `fsui-dialog-open` / `-close` (Drawer: `fsui-drawer-open` / `-close`) plus
   * `addTransitionType("fsui-dialog-open")` (or `-close`) in that transition; the string alone
   * does not answer it. A type map is React's, passed as `default` unchanged: it names every
   * dialog that has it and that a commit with its types reaches (conventions 5.1), and each of
   * them plays the class, so end it with `default: "none"` and use a class with motion only on a
   * dialog no other commit of its kind reaches. Dismissals (Escape, a click outside) are the
   * browser's and animate with CSS only. Ignored (dev warning) in JS-free mode.
   *
   * Static: setting or unsetting it remounts the element. Any value, `"none"` included, makes a
   * mount or `<Activity>` reveal of the Popup inside a transition start a document view
   * transition (a ~250 ms page cross-fade that the next transition waits for); a plain open
   * starts none, as the content mounts under the already-mounted popup element. While a view
   * transition runs, the popup's CSS transitions are cut for the moment of the library's own
   * show or hide (an inline `transition: none !important`, restored right after), so only the
   * view transition animates it; a `@keyframes` animation is not cut, and a dismissal, which
   * runs no view transition, keeps its CSS exit.
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DialogPopupState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DialogPopupState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, DialogPopupState>;
  /** Must render a `<dialog>`. */
  render?: RenderProp<ComponentPropsWithRef<"dialog">, DialogPopupState>;
}

const isDev = process.env.NODE_ENV !== "production";

/**
 * The `close` events of dialog step outs (#258), tagged by `tagStepOutClose`'s listener on the
 * element (its `close()` queues exactly one, before any later close can). Tagging the event rather than
 * setting the `libraryClose` marker leaves nothing behind when no Popup listener hears it (an
 * `<Activity>` detached the ref before the event task ran: a step out ends its own wait, so the
 * Popup's `close` listener is not kept for it, conventions 3.9.2.1). A kept listener that a later
 * close left on the element does hear it, and skips it by this tag.
 */
const steppedOutCloses = new WeakSet<Event>();

/** Per dialog element: step outs whose `close` event has not come yet. */
const pendingStepOuts = new WeakMap<Element, number>();

/**
 * Tags the step out's own `close` event: a capture listener on the element, installed once per
 * element and left there (it is gone with the element), that counts the element's step outs
 * still waiting for their event. Each step out's `close()` queues exactly one `close` event in
 * order, so the next `close` events of the element, as many as are pending, are theirs (two
 * step outs before the first event, with a show between them: two events, both tagged).
 * Only the element's own events: `close` does not bubble but has a capture phase, so a dialog
 * inside it closing (a nested step out, deepest first) passes this listener too.
 */
function tagStepOutClose(element: HTMLDialogElement): void {
  const pending = pendingStepOuts.get(element);
  if (pending === undefined) {
    element.addEventListener(
      "close",
      (event) => {
        if (event.target !== element) return;
        const count = pendingStepOuts.get(element) ?? 0;
        if (count === 0) return;
        pendingStepOuts.set(element, count - 1);
        steppedOutCloses.add(event);
      },
      true,
    );
  }
  pendingStepOuts.set(element, (pending ?? 0) + 1);
}

/** The submitter's or invoker's `value` (`""` without one, or where the engine gives no source). */
function valueOf(element: unknown): string {
  if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
    return element.value;
  }
  return "";
}

/**
 * The dialog itself: a `<dialog>` with the id the Trigger's `commandfor` names, wired to Title
 * and Description through `aria-labelledby` / `aria-describedby`. Never renders `open`: modal
 * opening and closing go through `showModal()` / `close()` only. Style it with `:open` and
 * `:modal`; it emits `data-modal` but no `data-open`.
 *
 * In library mode the children render from the deferred committed state (conventions 3.2), so
 * content that suspends keeps the dialog closed (and the Trigger pending) until it is ready,
 * whether the open was a transition or an urgent write; `showModal()` runs in the layout effect of
 * the commit that mounted them. An open the library did not start (a foreign `show-modal` button, a
 * script's `showModal()` or `show()` on the element) is cancelled and becomes a request too:
 * `openChangeAction(true)`, with `reason: "platform"` when no element asked, and the Root's `modal`
 * decides how the dialog opens. A close a part asks for (Close, a `method="dialog"` submit, a
 * Form's settle close, a foreign close command) is cancelled and goes through the Root:
 * `openChangeAction(false)` is awaited and `close(returnValue)` runs in the layout effect of the
 * commit that ends it, inside the view transition if `transition` is set. A dismissal (Escape, a
 * click outside, script) is the browser's, a fact: the native `close` event makes committed state
 * `false` urgently and tells `openChangeAction(false)` (`details.kind: "fact"`, with the
 * `returnValue`); no view transition runs for it.
 *
 * Owned keys (conventions 1.2): `id`, `open`, `closedby`, `popover` (never written: a
 * `<dialog popover>` would break `showModal()`), `onToggle`, `onBeforeToggle`, `aria-labelledby`
 * and `aria-describedby` (token-merged), `data-modal`, `suppressHydrationWarning`.
 *
 * @see https://ui.funstack.work/components/dialog
 */
export function DialogPopup(props: DialogPopupProps) {
  return useDialogPopup(props, { namespace: "Dialog" });
}

DialogPopup.displayName = "DialogPopup";

/** What a caller of `useDialogPopup` fixes (design/components/alert-dialog.md 8). */
export interface DialogPopupOptions {
  readonly namespace: DialogNamespace;
  /** An owned `role` (AlertDialog's); without it `role` passes through. */
  readonly role?: "alertdialog";
  /**
   * The initial focus target when `initialFocus` is not given (AlertDialog: the first enabled
   * Cancel), resolved right before a library open. `null` leaves the choice to the platform,
   * without a warning.
   */
  readonly defaultInitialFocus?: (dialog: HTMLDialogElement) => HTMLElement | null;
  /** Wraps the rendered children (AlertDialog's Cancel context). */
  readonly wrapChildren?: (children: ReactNode) => ReactNode;
  /** Extra owned keys on the `<dialog>` (Drawer's `data-side`, drawer.md 9). */
  readonly ownProps?: ComponentPropsWithRef<"dialog"> & DataAttributes;
  /** The constant library style of the `<dialog>` (Drawer's swipe `touch-action`, placement.md 12.1). */
  readonly styleRecipe?: readonly StyleRecipe[] | undefined;
  /**
   * Installs a dismissal gesture on the dialog element after hydration, in both modes, next to the
   * JS dismissals (Drawer's swipe, drawer.md 9), and returns its cleanup. `dismiss(event)` records
   * the close intent (`"dismiss"`, `event`) and calls `requestClose()`: the browser closes the
   * dialog, a fact told to `openChangeAction` (conventions 3.9.2). Re-installed when the function
   * changes.
   */
  readonly attachDismiss?: (
    dialog: HTMLDialogElement,
    dismiss: (event: Event) => void,
  ) => () => void;
}

/**
 * The body of `Dialog.Popup`, also run by `AlertDialog.Popup` with `role`, no light dismiss and
 * a default initial focus target (alert-dialog.md 8), and by `Drawer.Popup` with `data-side`
 * and the swipe (drawer.md 9).
 */
export function useDialogPopup(
  {
    keepMounted,
    initialFocus,
    lightDismiss = false,
    experimental_closedBy = false,
    transition,
    className,
    style,
    children,
    render,
    ...rest
  }: DialogPopupProps,
  {
    namespace,
    role,
    defaultInitialFocus,
    wrapChildren,
    ownProps,
    styleRecipe,
    attachDismiss,
  }: DialogPopupOptions,
): ReactNode {
  const part = `${namespace}.Popup`;
  const ctx = useDialogContext(part);
  const isLibrary = ctx.mode === "library";
  const { modal, ids, popupRef, triggerRef } = ctx;
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  // `awaitingClose` (the `close` event of a close has not arrived), the library echo
  // `libraryClose` (every other close is a fact, dialog.md 2.7, reported the moment it happens,
  // also while a part's close is in flight) and `quietNextShow` (conventions 3.9.4), as
  // usePopoverPopup's.
  const [flags] = useState(createPopupFlags);
  // The library's own `showModal()` / `show()` is running and its opening `beforetoggle`, which is
  // let through, has not fired. Cleared there, not at the end of the call: a focus handler inside
  // it can call `showModal()` itself, and that open is a script's.
  const opening = useRef(false);
  // JS-free mode: the reason of the current open, taken at its `beforetoggle` for the event log's
  // entry at the `toggle` (conventions 16.6 item 2).
  const openedBy = useRef<ChangeReason>("platform");
  // The element while the library knows it to be open: shown by it, or found open at mount or at
  // a reveal; `null` from the closing `beforetoggle` on. What disagrees with `dialog.open` was
  // done by writing or removing the `open` attribute, which fires nothing (conventions 3.9.18).
  const known = useRef<HTMLDialogElement | null>(null);
  // Re-renders the Popup so its apply effect runs again (a re-open the close's wait skipped).
  const [, decideAgain] = useReducer((n: number) => n + 1, 0);
  // Whether the Popup is mounted, for the #159 replay and the show held for a popover's hide.
  const mounted = useMountedRef();
  // The timer of a show held while a library popover part is inside its hide (conventions
  // 3.9.2.3): one at a time.
  const heldShow = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialFocusTarget = useInitialFocusTarget(part, "dialog");

  // `held`: children stay mounted while the close animates (design 4.4).
  const exit = useCloseHold(ctx.deferred, isLibrary, transition);

  // Whether the content unmounted while holding focus since the dialog was last shown: a close
  // with `transition` removes the focused Close part before `close()` runs (design 6.2 rule 2).
  const contentProbe = useContentFocusProbe(popupRef);
  const { wrapContent } = contentProbe;

  // Whether focus was inside the dialog when its last close began (design 6.2 rule 1): read by
  // the `close` listener, which may run after a rendering update moved that focus to `<body>`.
  const focusWasInside = useRef(false);

  // Toast's Viewport moves its region into the topmost open modal (design/components/toast.md 4.3).
  useModalRegistration(dialog);

  useJsFreePropWarnings(part, "dialog", isLibrary, transition, keepMounted);
  const rendered = useTwoStepMount(ctx, isLibrary, transition);

  const checkElement = useElementCheck<HTMLDialogElement>(
    isDev &&
      ((element) =>
        element.tagName !== "DIALOG"
          ? `${part}: expected to render a <dialog> element but got <${element.tagName.toLowerCase()}>. ` +
            "Top layer, backdrop, focus and Escape all come from a real <dialog>."
          : // A <dialog> inside a <p> breaks the server HTML (conventions 9.5).
            paragraphBreakMessage(part, element, false)),
  );
  // A closed dialog shown by an author `display` (conventions 9.5, #284).
  const checkDisplay = useClosedDisplayCheck(part);
  const attributeWarned = useRef({ written: false, removed: false });
  const warnOpenAttribute = (what: "written" | "removed", message: string | false): void => {
    if (message === false || attributeWarned.current[what]) return;
    attributeWarned.current[what] = true;
    console.error(message);
  };
  // Closes a dialog a script opened by writing the attribute, reported to nobody. Its `close`
  // event commits the Popup again when committed `open` is `true`: the dialog is then shown
  // properly.
  const undoOpenAttribute = (element: HTMLDialogElement): void => {
    warnOpenAttribute(
      "written",
      isDev &&
        `${part}: the dialog was opened by writing its \`open\` attribute. The library did not ` +
          "open it and has closed it. Open it through the `open` prop, a Trigger or " +
          "`showModal()`.",
    );
    flags.markLibraryClose();
    element.close();
  };

  // --- Opening -----------------------------------------------------------------------------

  // `false`: held, not shown (conventions 3.9.2.3).
  const openDialog = (element: HTMLDialogElement): boolean => {
    // Not inside a library popover part's hide: `showModal()` / `show()` would hide that popover
    // again, its hide would end with no `toggle` and no focus return, and this dialog would
    // remember an element inside the hidden popover. The Popup commits again a timer task later
    // and its apply effect decides again; nothing is taken (`quietNextShow` stays).
    if (popoverHideRunning()) {
      heldShow.current ??= setTimeout(() => {
        heldShow.current = null;
        if (mounted.current) decideAgain();
      }, 0);
      return false;
    }
    // What `showModal()` / `show()` would hide, hidden first with events: WebKit's own hide fires
    // none (conventions 3.9.2.4, #311). The parts' handlers run inside this call; when it returns
    // they are hidden, so no hide of theirs holds the show.
    hidePopoversForDialogShow(element);
    // A handler removed the dialog (nothing to show; its replacement decides in its own effect,
    // and `quietNextShow` stays for it, as for a held show).
    if (!element.isConnected) return false;
    // Or wrote its `open` attribute (its `showModal()` would have been cancelled): undone, and
    // shown by the commit after that close.
    if (element.open) {
      undoOpenAttribute(element);
      return false;
    }
    // A refused re-open of a non-modal dialog never moves focus (#156): no initial focus target,
    // and the dialog is `inert` for the duration of `show()`, so the dialog focusing steps focus
    // nothing (a consumer's own `inert` is left alone). A modal dialog must hold focus: its
    // re-open is a normal open. Two steps on purpose: the flag is taken (and cleared) on every
    // show, a modal one included; `!modal && take()` would leave it set for a modal dialog.
    const wasQuiet = flags.takeQuiet();
    const quiet = wasQuiet && !modal;
    // Otherwise the platform's dialog focusing steps honour `autofocus` (design 6.1).
    showWithFocus(element, {
      quiet,
      autofocus: quiet
        ? null
        : initialFocus === undefined && defaultInitialFocus !== undefined
          ? defaultInitialFocus(element)
          : initialFocusTarget(element, initialFocus),
      // A view transition animates the open: the CSS enter does not run next to it (conventions
      // 5.1).
      show: () =>
        withCssTransitionCut(element, transition !== undefined, () => {
          opening.current = true;
          try {
            if (modal) element.showModal();
            else element.show();
          } finally {
            opening.current = false;
            // Not when a listener cancelled the show or a focus handler closed the dialog.
            known.current = element.open ? element : null;
          }
        }),
    });
    return true;
  };

  // Mount reconciliation (design 2.4): a click before hydration opened the dialog natively.
  // Runs before the apply effect; the dispatch makes the apply effect wait for it.
  const reconcileOnMount = useEffectEvent(() => {
    const element = popupRef.current;
    // Also run by an `<Activity>` reveal: what happened to the dialog while the Popup was hidden
    // was not heard, so what it is now is what is known.
    known.current = element !== null && element.open ? element : null;
    if (element === null || !element.open) return;
    // An opening starts at `""` (#305): the pre-hydration show ran before the `beforetoggle`
    // listener below could reset a value a pre-hydration close left.
    element.returnValue = "";
    ctx.requestOpen(undefined, "platform");
  });
  useLayoutEffect(() => {
    if (isLibrary) reconcileOnMount();
  }, [isLibrary]);

  // The `open` attribute written or removed by hand (conventions 3.9.18), compared at every commit
  // of the Popup before the apply effect decides, unless a close is under way: `open` then says
  // nothing yet. The undone open ends with its `close` event, which decides again.
  useLayoutEffect(() => {
    const element = popupRef.current;
    if (!isLibrary || element === null || !element.isConnected || flags.awaitingClose()) return;
    if (element.open && known.current !== element) {
      undoOpenAttribute(element);
    } else if (!element.open && known.current === element) {
      // Committed open: the apply effect below shows it again. Committed closed: `close()` does
      // nothing without the attribute, and a modal dialog would keep the page inert, so it is put
      // back for the apply effect to close the dialog. Still known until then (the show can be
      // held, and committed `open` end meanwhile).
      if (!ctx.deferred) element.setAttribute("open", "");
      warnOpenAttribute(
        "removed",
        isDev &&
          `${part}: the dialog's \`open\` attribute was removed. That hides a dialog without ` +
            "closing it (a modal one keeps the page inert). Close it through the `open` prop, " +
            `${namespace}.${role === "alertdialog" ? "Cancel" : "Close"}, ` +
            "`close()` or `requestClose()`.",
      );
    }
  });

  // The apply effect (design 2.5), shared with usePopoverPopup. Keep this call right after mount
  // reconciliation (as there) and the attribute check: layout effects run in call order, and at
  // mount the reconciliation's dispatch must come first, so that the first apply sees it in flight
  // and waits. Opens on the user's dispatch, `defaultOpen`, a controlled parent, the re-open of a
  // dismissal a controlled parent refused; closes after a part-initiated close settled, a
  // controlled close, or a refused pre-hydration open.
  const layer = useApplyOpenState(ctx, {
    flags,
    exit,
    probe: contentProbe,
    isShown: (element) => element.open,
    // No container's show closes a dialog.
    hiddenByLayerShow: false,
    stepOut: (element) => {
      // A dialog still open inside a container that closed (#258: `close()` closes no dialog
      // inside): the library's close, reported to nobody, open in state; the container's next
      // show opens it again. Not the `libraryClose` marker: the `close` event may come when no
      // listener hears it (the container's close releases its hold, the `<Activity>` hides the
      // content and detaches this ref first; the step out ends its own wait below, so the ref's
      // cleanup does not keep the `close` listener for it), and a marker nobody consumes would
      // make the next dismissal look like the library's own close. The event itself is tagged
      // instead.
      tagStepOutClose(element);
      withCssTransitionCut(element, transition !== undefined, () => element.close());
      // The wait the close's `beforetoggle` began (synchronous, inside `close()`) is this step
      // out's: ended here, so the tagged event later ends nothing (a later close's wait). The
      // focus record its `beforetoggle` took is left: only `handleClose` reads it, which the
      // tagged event never reaches (the container decides where focus goes), and every other
      // close takes its own record first.
      flags.endClose();
    },
    show: openDialog,
    // JS-free mode: what a script would do; the Trigger's `data-open` follows the `toggle`. The
    // event log's `"dismiss"` (conventions 16.6) is written here: after a boundary hid the Popup,
    // the ref's cleanup already removed the `close` listener (it keeps it only while a close
    // waits for its event, and this dialog is shown with no wait; the guard drops the second
    // entry when it is still attached).
    jsFreeHide: (element) => {
      element.close();
      if (!element.open) logShownIfChanged(ctx.logShown, element, false, "dismiss");
    },
    hide: (element) => {
      // `close()`, not `requestClose()`: the veto point was `openChangeAction`, not `cancel`. The
      // part's `returnValue` (design 2.3), `""` for a controlled close.
      const returnValue = ctx.takeCloseReturnValue();
      withCssTransitionCut(element, transition !== undefined, () => element.close(returnValue));
      // The close commit may have unmounted the focused content before `close()`: a non-modal
      // dialog restores focus only from inside, so do it now (a modal one always restores it on
      // `close()`).
      if (contentProbe.hadFocus()) {
        contentProbe.forget();
        returnFocusToTrigger(element, triggerRef.current);
      }
    },
  });

  // JS-free mode: there is no "right before showModal()" (the browser runs the command), so the
  // `autofocus` attribute stays on the target while it is mounted.
  useEffect(() => {
    if (isLibrary || initialFocus === undefined || dialog === null) return;
    const target = resolveInitialFocus(dialog, initialFocus);
    if (target === null || !dialog.contains(target) || target.hasAttribute("autofocus")) return;
    target.setAttribute("autofocus", "");
    return () => target.removeAttribute("autofocus");
  }, [isLibrary, initialFocus, dialog]);

  // --- Native listeners (conventions 7.4) ---------------------------------------------------

  const onCommand = (event: Event): void => {
    const element = popupRef.current;
    if (element === null || event.target !== element || event.defaultPrevented) return;
    const command = commandOf(event);
    if (command === "show-modal") {
      // A foreign invoker (design 2.2): opening goes through the library in library mode. In
      // JS-free mode the browser opens the dialog, for the event log an invoker's open also when
      // the button is in a shadow tree (conventions 3.9.18 item 9).
      if (!isLibrary) {
        if (!element.open) markInvokerOpen(element);
        return;
      }
      event.preventDefault();
      ctx.requestOpen(event, "activate");
    } else if (command === "request-close" || command === "close") {
      if (isLibrary) {
        // A foreign close invoker (design 2.3) goes through the library like a foreign
        // `show-modal`: same markup as Dialog.Close, same behaviour. `source` is the invoker
        // (`""` where an engine gives none).
        event.preventDefault();
        ctx.requestClose(event, "activate", valueOf(eventSource(event)));
      } else if (element.open) {
        // The `command` event fires whatever the dialog's state (HTML): a close at a closed
        // dialog leaves no intent for a later close.
        ctx.recordCloseIntent({ reason: "activate", event });
      }
    }
  };

  // On the dialog's root node (the document, or a shadow root: `submit` is not composed), bubble
  // phase: after React's root listener, so a consumer's `onSubmit` has run (design 8.1).
  const onSubmit = (event: Event): void => {
    const element = popupRef.current;
    const form = event.target;
    if (element === null || !(form instanceof HTMLFormElement)) return;
    if (form.closest("dialog") !== element) return;
    const submitter = (event as SubmitEvent).submitter;
    const formMethod = submitter?.getAttribute("formmethod");
    const method = formMethod != null ? formMethod.toLowerCase() : form.method;
    if (method !== "dialog") return;
    if (!isLibrary) {
      ctx.recordCloseIntent({ reason: "activate", event });
      return;
    }
    // The consumer blocked the submission: the form did not submit, the dialog stays open.
    if (event.defaultPrevented) return;
    // The consumer opted out with `stopPropagation()`: the browser closes the dialog, reported
    // as a fact. Checked explicitly because React's root can be this same node (FUNSTACK
    // Static hydrates the document), where `stopPropagation()` does not stop this listener.
    if (event.cancelBubble) return;
    // Cancel the native close; the library closes once `openChangeAction(false)` settled.
    event.preventDefault();
    ctx.requestClose(event, "activate", valueOf(submitter));
  };

  // The `close` listener's work, also replayed for an element that remounted before its `close`
  // event (#159; `event` is `undefined` there: no event fired). `attached`: the element is the
  // Popup's (`false` when the listener outlived a detached ref or an unmount, conventions
  // 3.9.2.1; the Popup's last render's `ctx` and handlers run, and on an unmounted Popup its
  // state writes do nothing).
  const handleClose = (
    element: HTMLDialogElement,
    event: Event | undefined,
    attached: boolean,
  ): void => {
    flags.endClose();

    // Focus return is the platform's; it leaves focus inside the hidden dialog only when the
    // opener is gone (design 6.2), and a rendering update before this task may already have moved
    // it to `<body>` (#272): the rule applies whenever the close began with focus inside, or when
    // focus is inside now (it entered after the record, from a later `beforetoggle` listener).
    // Detached, what hid or removed the Popup decides where focus goes (as for a step out).
    const wasInside = focusWasInside.current;
    focusWasInside.current = false;
    const active = element.ownerDocument.activeElement;
    if (attached && (wasInside || (active !== null && element.contains(active)))) {
      returnFocusToTrigger(element, triggerRef.current);
    }

    const intent = ctx.takeCloseIntent();
    const echo = flags.takeLibraryClose();
    if (!isLibrary) {
      // The event log's close (conventions 16.6): a Close part, a `method="dialog"` form or a
      // `commandfor` button recorded `"activate"`; every other close is a dismissal.
      logShownIfChanged(ctx.logShown, element, element.open, intent?.reason ?? "dismiss");
      return;
    }

    // The library's own `close()` is no fact.
    exit.afterClose(element, echo);

    if (echo) {
      // A re-open committed while this event was outstanding (`open={false}`, then `true` within
      // a task): the apply effect skipped its show for the wait and nothing else re-renders the
      // Popup (no shown mirror, no hold to release with `transition`), so it decides again now
      // (design/components/dialog.md 2.5, "The re-open race", #270).
      if (ctx.deferred) decideAgain();
      return;
    }
    // Closed by the browser: a returnValue a pending part close recorded will never be used.
    ctx.takeCloseReturnValue();
    // A fact, also while a part's close is in flight: it supersedes that request (committed `false`
    // now), and the action, at work on that close, is not called again (conventions 3.9.5,
    // dialog.md 2.7). An intent recorded without an event falls back to this `close`
    // (`recordedEventWins: false`).
    reportFact(ctx, flags, intent, event, false, element.returnValue);
  };

  // `element`: the one the listener is on (`currentTarget`), not `popupRef`'s: a kept listener
  // hears the event of an element whose ref was detached or whose Popup unmounted (conventions
  // 3.9.2.1).
  const onClose = (element: HTMLDialogElement, event: Event): void => {
    if (event.target !== element) return;
    // The close of a step out (#258): the library's, reported to nobody, nothing to return
    // focus for (the container decides). It ends no wait: the step out ended its own at once,
    // and a library close begun since (a show and a close after the step out) still waits for
    // its own event. Checked before a kept listener is removed: that later close's event comes
    // after this one.
    if (steppedOutCloses.has(event)) return;
    const attached = popupRef.current === element;
    if (!attached) {
      // The event a kept listener waited for: nothing more to hear on this element.
      element.removeEventListener("close", closeListener);
      if (kept.current === element) kept.current = null;
    }
    handleClose(element, event, attached);
  };

  // JS-free mode: the event log's open (conventions 16.6 item 3), read from the DOM. The close is
  // the `close` event's.
  const onToggle = (event: Event): void => {
    const element = popupRef.current;
    if (element === null || event.target !== element || isLibrary || !element.open) return;
    logShownIfChanged(ctx.logShown, element, true, openedBy.current);
  };

  // JS-free mode: a dialog open when its element attaches was opened before hydration (16.6
  // item 5). In the ref, not an effect: its queued `toggle` must find it logged.
  const logAtAttach = (element: HTMLDialogElement): void => {
    if (!isLibrary && element.open) logShownIfChanged(ctx.logShown, element, true, "platform");
  };

  const onBeforeToggle = (event: Event): void => {
    const element = popupRef.current;
    if (element === null || event.target !== element) return;
    const newState = (event as ToggleEvent).newState;
    // An open does not end a close (as Popover's): the close's `close` event still comes, HTML
    // queues it whatever follows, and nothing reads the flag while the dialog is shown (#159).
    if (newState === "closed") {
      known.current = null;
      flags.beginClose();
      // What already runs inside is not the exit.
      exit.recordBaseline(element);
      // Before the platform's own focus return, which runs after this event.
      const active = element.ownerDocument.activeElement;
      focusWasInside.current = active !== null && element.contains(active);
    }
    // An open the library did not start (a script's `showModal()` or `show()`) is routed through
    // the Root (design 2.2, conventions 3.9.18): the Root's `modal` decides how it is shown.
    const own = opening.current;
    if (newState === "open") opening.current = false;
    if (newState === "open" && isLibrary && !own) {
      event.preventDefault();
      ctx.requestOpen(event, openReason(event, element));
      return;
    }
    // Every open the browser performs counts as a new opening (design 3.4, as Popover 14.1),
    // JS-free ones too, so a Close action from an earlier opening skips its close. Counted here,
    // synchronously inside `showModal()` / `show()`, not at the queued `toggle`: an action settling
    // between the open and that task would otherwise still see the old generation and close the
    // new open.
    if (newState === "open") {
      ctx.nextOpenGeneration();
      contentProbe.forget();
      // Every opening starts at `returnValue === ""` (#305, design 8.2): the browser keeps the
      // value of the last `close(v)` across a show, and a later dismissal (which writes none)
      // would report it again. JS-free mode leaves it to the browser (no library report reads
      // it). No close waits for its event here: the library shows nothing then, and a script's
      // show, also one inside the library's own (a focus handler's), was cancelled above.
      if (isLibrary) element.returnValue = "";
      else openedBy.current = openReason(event, element);
    }
  };

  // The listeners the callback ref attaches call the latest render's handlers, as
  // usePopoverPopup's: in place from the commit that mounts the element (no passive-effect
  // window), never re-attached for a prop change.
  const handlers = useLatest({
    onCommand,
    onSubmit,
    onClose,
    onBeforeToggle,
    onToggle,
    logAtAttach,
    handleClose,
  });

  // The `close` listener, one function for the life of the Popup: adding it again to an element
  // that kept it is a no-op. Not in the ref's list below: it stays on the element from the closing
  // `beforetoggle` until that close's event has come, through a detached ref and an unmount
  // (conventions 3.9.2.1; #303: in Firefox and WebKit a popover part's `toggle` can hide or
  // remove the Popup in between). `kept`: the element whose listener outlived its ref.
  const [closeListener] = useState(
    () =>
      (event: Event): void =>
        handlers.current.onClose(event.currentTarget as HTMLDialogElement, event),
  );
  const kept = useRef<HTMLDialogElement | null>(null);

  const libraryRef = useCallback(
    (element: HTMLDialogElement) => {
      checkElement?.(element);
      const stopDisplayCheck = checkDisplay?.(element);
      popupRef.current = element;
      // A new element (a remount mid-close): the old one's `close` event never comes (#159). A
      // lost fact is replayed a timer task later, unless the Popup unmounted meanwhile; also while
      // a Suspense boundary hides it (the fact happened before the hide).
      flags.attach(element, (lost) => {
        // The focus work only while the Popup's element is attached: a Suspense hide that
        // detached the new one before this task leaves focus to what hid it (conventions 3.9.2.1).
        if (mounted.current) {
          handlers.current.handleClose(
            lost as HTMLDialogElement,
            undefined,
            popupRef.current !== null,
          );
        }
      });
      // A listener kept on another element (a remount mid-close): the replay above takes over, so
      // that element's `close` must not report too.
      if (kept.current !== null && kept.current !== element) {
        kept.current.removeEventListener("close", closeListener);
      }
      kept.current = null;
      element.addEventListener("close", closeListener);
      // The document, or the shadow root the dialog lives in (`submit` does not cross it).
      const root = element.getRootNode();
      const listeners: [EventTarget, string, EventListener, capture?: boolean][] = [
        [element, "command", (event) => handlers.current.onCommand(event)],
        // Bubble phase on the root node: after React's root listener (the consumer's `onSubmit`).
        [root, "submit", (event) => handlers.current.onSubmit(event)],
        // Capture: before every other listener of the element, whatever the order they were added
        // in (a new merged ref adds this one again), so that they see a routed open as cancelled.
        [element, "beforetoggle", (event) => handlers.current.onBeforeToggle(event), true],
        [element, "toggle", (event) => handlers.current.onToggle(event)],
      ];
      for (const [target, type, listener, capture] of listeners) {
        target.addEventListener(type, listener, capture);
      }
      handlers.current.logAtAttach(element);
      // The element for what needs a render or reads props (the modal registration, the name
      // warning, the dismissals below, the JS-free `autofocus`).
      setDialog(element);
      return () => {
        for (const [target, type, listener, capture] of listeners) {
          target.removeEventListener(type, listener, capture);
        }
        // A close waits for its event: the listener stays to hear it (a dismissal's fact, the
        // end of the wait and of an echo's marker).
        if (flags.awaitingClose()) kept.current = element;
        else element.removeEventListener("close", closeListener);
        stopDisplayCheck?.();
        if (popupRef.current === element) popupRef.current = null;
        setDialog(null);
      };
    },
    [checkElement, checkDisplay, popupRef, flags, handlers, mounted, closeListener],
  );

  // A press on the dialog, or on a popup inside it, during a view transition (conventions 3.9.19).
  useEffect(() => (dialog === null ? undefined : endTransitionOnPress(dialog)), [dialog]);

  // A held Enter or Space across the opening or closing (conventions 3.9.20).
  useEffect(() => (dialog === null ? undefined : cancelRepeatsAcross(dialog)), [dialog]);

  // A double click on a button that closes the dialog (conventions 3.9.21).
  useEffect(() => (dialog === null ? undefined : rememberClicks(dialog)), [dialog]);

  // A `<label>` around the whole Dialog (conventions 3.9.2.5).
  useEffect(
    () => (dialog === null ? undefined : stopLabelClicks(dialog, triggerRef)),
    [dialog, triggerRef],
  );

  // Escape on a non-modal dialog and light dismiss, where native `closedby` does not do them. An
  // effect, not the ref: it is installed again when `modal`, `lightDismiss` or
  // `experimental_closedBy` changes.
  useEffect(() => {
    if (dialog === null) return;
    // Feature detection only with the flag on, inside an effect (conventions 8).
    const nativeClosedBy = experimental_closedBy && "closedBy" in dialog;
    if (nativeClosedBy) return;
    return listenDialogDismiss(dialog, { modal, lightDismiss });
  }, [dialog, modal, lightDismiss, experimental_closedBy]);

  // A dismissal the library starts with an event of its own (Drawer's swipe, a right- or
  // middle-click outside): a fact, through `requestClose()`, named by that event.
  const { recordCloseIntent } = ctx;
  useEffect(() => {
    if (dialog === null || attachDismiss === undefined) return;
    return attachDismiss(dialog, (event) => {
      if (!dialog.open) return;
      recordCloseIntent({ reason: "dismiss", event });
      dialog.requestClose();
    });
  }, [dialog, attachDismiss, recordCloseIntent]);

  // `lightDismiss` on a right- or middle-click outside, in every engine and with native
  // `closedby="any"` too (design 7; conventions 3.9.17).
  useEffect(() => {
    if (dialog === null || !lightDismiss) return;
    return listenDialogOutsidePress(dialog, { modal }, (event) => {
      recordCloseIntent({ reason: "dismiss", event });
      dialog.requestClose();
    });
  }, [dialog, modal, lightDismiss, recordCloseIntent]);

  // Development check (design 9): the dialog has an accessible name when it is (or can be)
  // shown.
  useShownNameWarning(
    dialog,
    !isLibrary || ctx.deferred,
    isDev &&
      `${part}: the dialog has no accessible name. Render a ${namespace}.Title, or give the ` +
        "Popup an `aria-label`.",
  );

  const state: DialogPopupState = { open: ctx.deferred, modal };
  const visible = ctx.deferred || exit.held;

  const content = (s: DialogPopupState): ReactNode =>
    renderOverlayContent(
      { isLibrary, keepMounted, visible, wrapContent, holdRef: ctx.holdKept, layer },
      () =>
        wrapChildren === undefined
          ? resolveStateValue(children, s)
          : wrapChildren(resolveStateValue(children, s)),
    );

  const libraryProps: ComponentPropsWithRef<"dialog"> & DataAttributes = {
    id: ids.popup,
    // Never rendered: removing `open` by hand hides a modal dialog without `close` and leaves
    // `:modal` true (research). Owned so a `render` element cannot add it.
    open: undefined,
    closedby: experimental_closedBy ? (lightDismiss ? "any" : "closerequest") : undefined,
    // Only the parts that are mounted (#218); a key without one is omitted.
    ...titleDescriptionRefs(ctx.parts),
    "data-modal": dataAttr(modal),
    // Owned when fixed (AlertDialog's `alertdialog`): a consumer's `role` is dropped.
    ...(role !== undefined && { role }),
    ...ownProps,
    // A pre-hydration open leaves an `open` attribute the server did not render (design 2.4).
    suppressHydrationWarning: true,
  };

  const element = useRender<ComponentPropsWithRef<"dialog">, DialogPopupState>({
    defaultElement: "dialog",
    render,
    state,
    className,
    style,
    styleRecipe,
    children: content,
    props: rest,
    libraryProps,
    ref: libraryRef,
  });

  const boundary = useTransitionBoundary(
    part,
    isLibrary ? transition : undefined,
    ctx.instanceType,
    element,
    ctx.deferred,
  );
  // Step one of a closed Popup's two-step mount renders nothing (conventions 5.1, #257).
  return rendered ? boundary : null;
}
