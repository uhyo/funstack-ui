"use client";
import {
  startTransition,
  use,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";
import { createActionDetails } from "../action/action-details.js";
import { callUrgentHandler } from "../action/call-urgent-handler.js";
import { emitEventLog, EventLogContext } from "../action/event-log.js";
import { isThenable } from "../action/is-thenable.js";
import { tellAction } from "../action/tell-action.js";
import { dismissShown } from "./fact-hide.js";
import { isPopoverOpen } from "./popover-open.js";
import { instanceTransitionType, transitionTypes } from "../transition-types.js";
import type { ActionDetails, ChangeAction, ChangeReason, UrgentChangeHandler } from "../types.js";
import { intendedValue, useControllableAction } from "../action/use-controllable-action.js";
import { useDevWarning } from "../use-dev-warning.js";
import { useMountFixed } from "../use-mount-fixed.js";
import { useLatest } from "../use-latest.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * "static": JS-free mode, the browser owns open and close through Invoker Commands. "library":
 * opening and part-initiated closing are library-owned requests (`openChangeAction`; the Popup is
 * keyed on the deferred committed state); dismissals are the browser's facts, adopted urgently
 * and told to `onOpenChange`, or to `openChangeAction` when it is the only callback
 * (design/components/popover.md section 2, conventions 3.9).
 */
export type OverlayMode = "static" | "library";

/**
 * What caused the next close, recorded just before it happens (design 2.3). The `toggle` event
 * names no cause beyond its invoker (`ToggleEvent.source`: a `popovertarget`, `commandfor` or
 * `interestfor` button); without an intent a close is a `"dismiss"`.
 */
export interface OverlayCloseIntent {
  readonly reason: ChangeReason;
  readonly event: Event | undefined;
}

/**
 * The `details` every overlay `openChangeAction` and `onOpenChange` receives (Dialog's adds
 * `returnValue`).
 */
export interface OverlayDetails extends ActionDetails {
  readonly reason: ChangeReason;
}

/** What the parts render from (every part). */
export interface OverlayRootState {
  readonly mode: OverlayMode;
  /** `useId`-based ids: the popup, its Title and its Description. */
  readonly ids: { readonly popup: string; readonly title: string; readonly description: string };
  /**
   * The Root's instance type (conventions 5.1, "The instance type"): added to every dispatch that
   * changes `open`, and the key of a string `transition` on its Popup.
   */
  readonly instanceType: string;
  /**
   * The deferred committed open state (library mode; `useDeferredValue`, conventions 3.2): what
   * the Popup shows and applies to the DOM, and every content reader's value. `false` in JS-free
   * mode. An urgent-path open (conventions 2.3) reaches it one deferred render after the
   * Trigger's `optimistic`; a fact reaches it in the fact's own commit.
   */
  readonly deferred: boolean;
  /** Optimistic open state (library mode); `false` in JS-free mode. */
  readonly optimistic: boolean;
  /**
   * The Root's transition is pending, or `deferred` has not caught up with the committed value
   * (library mode; conventions 4.3).
   */
  readonly pending: boolean;
  /**
   * Grows with every fact (`notifyClosed`) and every open told to `onOpenChange` (conventions
   * 3.9.14). No part reads it: it is part of the memoised value so that both always re-render the
   * parts, even when a controlled parent kept its value and nothing else changed: the Popup's
   * apply effect then re-opens the popup (design 2.4), or hides one found open at hydration.
   */
  readonly epoch: number;
  /**
   * The parent of a controlled Root has not answered a fact yet: a promise is unsettled, or its
   * update may still be on the way (conventions 3.9.4). The popup stays hidden although `deferred` is
   * `true`, its content mounted; `optimistic` is `false`.
   */
  readonly factUnanswered: boolean;
}

/**
 * How a part asks for an open or a close, from its handlers: the Triggers, the Close parts,
 * Menu's items, keys and hover intent, Combobox's handlers, Dialog's Form; the Popup too, for a
 * foreign open or close it catches.
 */
export interface OverlayRootRequests<CloseArgs extends unknown[]> {
  /**
   * What the user already intends: the latest in-flight dispatch's `next`, else the optimistic
   * value of the last commit. Safe to call from handlers and effects (layout effects included,
   * also in the commit that changed it), and after an `await`. Not during render.
   */
  readonly intended: () => boolean;
  /**
   * Open through the Root's transition (library mode): a Trigger click, a foreign open caught at
   * `beforetoggle`, or mount reconciliation. A no-op when `true` is already
   * intended. On a controlled Root with no `openChangeAction` it is told to `onOpenChange` at
   * once (conventions 3.9.14).
   */
  readonly requestOpen: (event: Event | undefined, reason: ChangeReason) => void;
  /**
   * A library-owned close (library mode): a Trigger click while open, a Close part, Menu's item
   * activation. `openChangeAction(false)` is awaited and the popup hides in the commit. A no-op
   * when `false` is already intended. On a controlled Root with no `openChangeAction`
   * the library hides the popup at once and the hide is told to `onOpenChange` as a fact (conventions
   * 3.9.14).
   */
  readonly requestClose: (
    event: Event | undefined,
    reason: ChangeReason,
    ...args: CloseArgs
  ) => void;
  /**
   * A counter that grows with every open (a requested open, or the popup being shown). A part
   * whose close runs after an `await` records it first and drops the close when it changed: the
   * user dismissed and re-opened meanwhile (Popover.Close, design 3.4). Handlers only.
   */
  readonly openGeneration: () => number;
  /**
   * Record what causes the next close. Cleared after a task if the popover did not close.
   * `unlessRecorded`: keep an intent already recorded for this close (the `command` listener runs
   * before the `beforetoggle` of the same click).
   */
  readonly recordCloseIntent: (
    intent: OverlayCloseIntent | undefined,
    options?: { readonly unlessRecorded?: boolean },
  ) => void;
}

/**
 * What only the Popup implementation calls (`usePopoverPopup`, Dialog.Popup and their shared
 * `useApplyOpenState`): the platform events' bookkeeping and the apply effect's in-flight check.
 */
export interface OverlayRootPopupChannel<CloseArgs extends unknown[]> {
  /**
   * A fact (#148, conventions 3.9.2): the browser hid the popup and the library did not
   * hide it (the caller has already excluded the library's own hide). Supersedes every request in
   * flight, writes committed `false` urgently (uncontrolled), and calls `onOpenChange(false,
   * details)` synchronously through the handler rule (`callUrgentHandler`), or
   * `openChangeAction(false, details)` when there is no `onOpenChange` (`tellAction`). Call it from
   * the platform event's listener (`toggle` / `close`), never inside a transition.
   */
  readonly notifyClosed: (
    event: Event | undefined,
    reason: ChangeReason,
    ...args: CloseArgs
  ) => void;
  /**
   * JS-free mode only (conventions 16.6): an open or a close the browser performed, as a
   * `"fact"` entry of the event log. Builds no details, calls no callback, writes no state; a
   * no-op in library mode. The Popup calls it once per change (`logShownIfChanged`).
   */
  readonly logShown: (shown: boolean, reason: ChangeReason) => void;
  /** The popup is being shown: advances `openGeneration` (the Popup's `beforetoggle`). */
  readonly nextOpenGeneration: () => void;
  /** Read and clear the recorded intent (the Popup's `toggle` / `close` listener). */
  readonly takeCloseIntent: () => OverlayCloseIntent | undefined;
  /**
   * From `useControllableAction`: the latest in-flight intent, or `null`. Also read by
   * Dialog.Root, for its pending `returnValue`.
   */
  readonly latestInFlight: () => { readonly next: boolean } | null;
  /**
   * The `next` of the Root's latest request or fact, or the rendered value when a commit changed
   * it (the parent's own value); `null` before the first (conventions 3.9.15). Unlike `latestInFlight` it is never cleared: a synchronous `openChangeAction` has
   * settled while its transition is still held, and the apply effect must still know what it
   * asked for.
   */
  readonly latestIntent: () => boolean | null;
}

/** The two elements, each set by its own part and read by the others. */
export interface OverlayRootRefs<Popup extends HTMLElement> {
  /** The registered Trigger: `showPopover({ source })` and the focus-return fallback. */
  readonly triggerRef: RefObject<HTMLElement | null>;
  /** The popup element, set by the Popup's ref; how Close reaches `hidePopover()` / `close()`. */
  readonly popupRef: RefObject<Popup | null>;
  /**
   * How many of the Root's Popups are mounted and in step one of the two-step mount (conventions
   * 5.1, "A closed Popup mounts in two steps", #257): rendered, but no element yet. Written by the
   * Popup in an insertion effect, which runs before every ref and layout effect of the commit, so
   * a part that looks for the Popup at mount (Dialog.Trigger's development check,
   * Menu.ContextTrigger) counts it as rendered.
   */
  readonly popupsInStepOne: RefObject<number>;
}

/**
 * The Root's state and machinery, shared by Popover, Menu, Combobox (design 14) and Dialog,
 * grouped by who uses it. The component puts it in its own context (the popover-like ones
 * extend it, `PopoverRootValue`). `Popup` is the popup element's type; `CloseArgs` are the extra
 * arguments of a close (Dialog's `returnValue`), passed on to the `details` builder.
 */
export interface OverlayRootValue<Popup extends HTMLElement, CloseArgs extends unknown[]>
  extends
    OverlayRootState,
    OverlayRootRequests<CloseArgs>,
    OverlayRootPopupChannel<CloseArgs>,
    OverlayRootRefs<Popup> {}

/**
 * The root value of the popover-like components (Popover, Menu, Combobox), from `usePopoverRoot`:
 * the overlay Root plus the `shown` mirror that their Popup (`usePopoverPopup`) writes and their
 * Triggers (`usePopoverTrigger`, Combobox.Trigger) and the Combobox Input read. Dialog has none.
 */
export interface PopoverRootValue extends OverlayRootValue<HTMLElement, []> {
  /**
   * The popup is in the top layer, mirrored from its `toggle` (urgent, conventions 3.5): what
   * `aria-expanded` renders on a non-button Trigger and the Combobox Input (a `<button>`
   * Trigger renders none). Written by the Popup in library mode.
   */
  readonly shown: boolean;
  /** Writes `shown` from the DOM (`:popover-open`); the Popup's `toggle`, ref attach and detach. */
  readonly setShown: (shown: boolean) => void;
  /**
   * The popup was shown at its last `toggle` and the DOM has it hidden now: the browser hid it
   * and its `toggle` has not arrived yet. A non-button Trigger's click lands in that window after
   * light dismiss hid the popup before the `pointerup` (conventions 3.9.2.2): it does nothing,
   * rather than show the popup again. Handlers only.
   */
  readonly hiddenBeforeToggle: () => boolean;
}

export interface UseOverlayRootOptions<
  Details extends ActionDetails,
  Popup extends HTMLElement = HTMLElement,
  CloseArgs extends unknown[] = [],
> {
  /** Transition types and messages: `"popover"` gives `fsui-popover`, `fsui-popover-open`, … */
  readonly component: string;
  /** Public name of the Root part for development warnings (`"Popover.Root"`). */
  readonly part: string;
  readonly open: boolean | undefined;
  readonly defaultOpen: boolean | undefined;
  readonly openChangeAction: ChangeAction<boolean, Details> | undefined;
  /**
   * The fact handler (#148): called for a hide the library did not perform. A controlled Root with
   * no `openChangeAction` tells it the opens too.
   */
  readonly onOpenChange: UrgentChangeHandler<boolean, Details> | undefined;
  /**
   * `"library"` forces library mode whatever the props (Menu, which has no JS-free mode). Default:
   * detected from `open` / `defaultOpen` / `openChangeAction` / `onOpenChange` on the first
   * render.
   */
  readonly mode?: "library";
  /**
   * Called synchronously for every dispatch, before the action runs, and for every fact, before
   * `onOpenChange` (Menu: cancel hover timers, read the open cause).
   */
  readonly onDispatch?: (next: boolean, details: Details) => void;
  /** Builds the `details` of a dispatch (`popoverDetails`: `{ reason }`); an open passes no args. */
  readonly details: (
    event: Event | undefined,
    reason: ChangeReason,
    ...args: CloseArgs | []
  ) => Details;
  /**
   * Whether the popup is shown, for a stale close intent: `:popover-open` (`usePopoverRoot`), a
   * `<dialog>`'s `open` (Dialog).
   */
  readonly isShown: (popup: Popup) => boolean;
  /**
   * Hides a shown popup as a fact (conventions 3.9.14): a part's close on a controlled Root with
   * no `openChangeAction`. No library-hide marker and no transition cut, so the platform event
   * that follows takes the fact's path. `hidePopover()` (`usePopoverRoot`), `close(returnValue)`
   * (Dialog).
   */
  readonly hide: (popup: Popup, ...args: CloseArgs) => void;
}

/** How long a recorded close intent survives when the popup did not close (design 2.3). */
function clearLater<Popup extends HTMLElement>(
  intentRef: { current: OverlayCloseIntent | undefined },
  intent: OverlayCloseIntent,
  popupRef: { current: Popup | null },
  isShown: (popup: Popup) => boolean,
): void {
  setTimeout(() => {
    // Closed: its `toggle` / `close` event (queued as a task) consumes the intent. Still open: the
    // close was cancelled or invalid, so the intent is stale.
    const popup = popupRef.current;
    if (intentRef.current === intent && popup !== null && isShown(popup)) {
      intentRef.current = undefined;
    }
  }, 0);
}

/** A fact on a controlled Root that the parent has not answered (conventions 3.9.4). */
interface UnansweredFact {
  readonly id: number;
  /**
   * `untold` while the only callback is at work on a request (its turn, conventions 3.9.1), then
   * `waiting` for a promise, then `answered`, then the two steps that end the wait.
   */
  readonly step: "untold" | "waiting" | "answered" | "settled" | "released";
}

/** What the popup is called in the controlled-without-a-callback warning. */
const nouns: Record<string, string> = {
  combobox: "listbox",
  "hover-card": "card",
  "navigation-menu": "panel",
};

/**
 * The fact hide of a popover-like popup (conventions 3.9.14). By `:popover-open`, not by the
 * element's type: `Popover.Popup` is a `<dialog popover>`.
 */
const hidePopup = (popup: HTMLElement): void => {
  // The intent was recorded by `requestClose` (3.9.14).
  dismissShown(popup);
};

/** The `details` of a popover-like component: `{ reason }` (and `event`). */
export const popoverDetails = (event: Event | undefined, reason: ChangeReason): OverlayDetails =>
  createActionDetails(event, { reason });

/**
 * The Root of an overlay without its public props: mode detection (once, from the first
 * render), `useControllableAction<boolean>`, ids, refs, close intents, the open generation and
 * the intent-aware `requestOpen` / `requestClose`, and `notifyClosed` for facts.
 */
export function useOverlayRoot<
  Details extends ActionDetails,
  Popup extends HTMLElement = HTMLElement,
  CloseArgs extends unknown[] = [],
>(options: UseOverlayRootOptions<Details, Popup, CloseArgs>): OverlayRootValue<Popup, CloseArgs> {
  const {
    component,
    part,
    open,
    defaultOpen,
    openChangeAction,
    onOpenChange,
    details,
    onDispatch,
  } = options;

  // Mode is decided once, from the first render's props (design 2).
  const isLibraryNow =
    options.mode === "library" ||
    open !== undefined ||
    defaultOpen !== undefined ||
    openChangeAction !== undefined ||
    onOpenChange !== undefined;
  const mode = useMountFixed<OverlayMode>(
    isLibraryNow ? "library" : "static",
    isDev &&
      `${part}: the mode changed after mount (\`open\`, \`defaultOpen\`, \`openChangeAction\` ` +
        "and `onOpenChange` were all absent on one render and present on another). Switching " +
        "between JS-free and library mode is not supported.",
  );
  const isLibrary = mode === "library";
  // W1 (conventions 3.9.13): React's `value` without `onChange`. Static only: a handler
  // that adopts late (in a transition, after an `await`) cannot be told from an intentional
  // re-open, so nothing at runtime warns.
  const noun = nouns[component] ?? component;
  useDevWarning(
    isLibrary && open !== undefined && onOpenChange === undefined && openChangeAction === undefined,
    isDev &&
      `${part}: \`open\` is set without \`openChangeAction\` or \`onOpenChange\`. The browser can ` +
        `close this ${noun} without asking (Escape, a click outside), and one of the two is where ` +
        `a controlled ${part} is told. Without it the ${noun} re-opens after every dismissal. ` +
        "Pass `openChangeAction={setOpen}`.",
  );

  // Hooks cannot be conditional: JS-free mode calls the hook too and never dispatches.
  const id = useId();
  const instanceType = useMemo(() => instanceTransitionType(id), [id]);
  const generation = useRef(0);
  // A close `openChangeAction` was asked for whose promise is unsettled, with the open it is about.
  const askedClose = useRef<{ readonly answer: PromiseLike<unknown>; readonly of: number } | null>(
    null,
  );
  const action: ChangeAction<boolean, Details> = (next, details) => {
    const answer: unknown = openChangeAction?.(next, details);
    if (next || !isThenable(answer)) {
      askedClose.current = null;
      return answer as void | Promise<void>;
    }
    const asked = { answer, of: generation.current };
    askedClose.current = asked;
    const settled = (): void => {
      if (askedClose.current === asked) askedClose.current = null;
    };
    answer.then(settled, settled);
    return answer as Promise<void>;
  };
  const state = useControllableAction<boolean, Details>({
    controlled: isLibrary ? open : undefined,
    defaultValue: isLibrary ? defaultOpen : undefined,
    initialValue: false,
    action: isLibrary && openChangeAction !== undefined ? action : undefined,
    consumer: { prop: "openChangeAction", action: isLibrary ? openChangeAction : undefined },
    transitionTypes: (next, prev) => [
      ...transitionTypes(component, next ? "open" : "close"),
      ...(next !== prev ? [instanceType] : []),
    ],
    warn: { component: part, prop: "open" },
    // Logged below, at `send` and `notifyClosed`: a second emit in `dispatch` would double it.
    log: undefined,
    // Conventions 3.9.1: opened, closed and opened again during one load loads once.
    skipRepeat: true,
  });
  const { pending, dispatch, adoptFact, tell, report } = state;
  // A request that waits for the call before it (conventions 2.5, 3.9.1) does not wait on screen,
  // nor does the answer to that call show. A close hides the popup until its own call is over, also
  // when the parent's value becomes `true` meanwhile; an open keeps a popup that is shown, also
  // when it becomes `false`. An open does not show one that is closed: its action may be loading
  // it.
  const deferred =
    state.waited === null
      ? state.deferred
      : state.optimistic && (state.deferred || state.waited.from);

  // A fact the parent has not answered (conventions 3.9.4), `null` for none. Over once the parent
  // has changed `open`; not while it is untold: that change is the answer to the request before.
  const [unanswered, setUnanswered] = useState<UnansweredFact | null>(null);
  if (unanswered !== null && open !== true && unanswered.step !== "untold") setUnanswered(null);
  // The answer may be in a transition of the parent's (a router), which must commit first, or the
  // popup flashes. So the wait ends in steps, taken after the fact's own commit (a parent that
  // adopted the fact there is done, and no transition starts). "settled" is set in a transition,
  // which commits together with the parent's while another action holds both; "released" then
  // counts in a deferred render, which comes after every transition that is ready (React renders the
  // transition lanes one at a time, in no useful order).
  useEffect(() => {
    if (unanswered === null) return;
    const { step } = unanswered;
    if (step !== "answered" && step !== "settled") return;
    const advance = (): void =>
      setUnanswered((latest) =>
        latest === unanswered
          ? { id: unanswered.id, step: step === "answered" ? "settled" : "released" }
          : latest,
      );
    if (step === "answered") startTransition(advance);
    else advance();
  }, [unanswered]);
  const deferredUnanswered = useDeferredValue(unanswered);
  const factUnanswered =
    open === true &&
    unanswered !== null &&
    !(unanswered.step === "released" && deferredUnanswered === unanswered);
  const facts = useRef(0);
  const optimistic = state.optimistic && !factUnanswered;

  // What was told to `onOpenChange` as the only callback without a hide of the popup (conventions
  // 3.9.14), until a commit contains it: like a dispatch in flight, so that it is told once and the
  // apply effect waits for the parent's answer. `told` makes that commit, also for a parent that
  // refuses.
  const [told, setTold] = useState(0);
  const committedTold = useLatest(told);
  const latestTold = useRef<{ readonly next: boolean; readonly serial: number }>({
    next: false,
    serial: 0,
  });
  const markTold = useCallback((next: boolean) => {
    const serial = latestTold.current.serial + 1;
    latestTold.current = { next, serial };
    setTold(serial);
  }, []);
  const dispatchInFlight = state.latestInFlight;
  const latestInFlight = useCallback(
    (): { readonly next: boolean } | null =>
      latestTold.current.serial > committedTold.current ? latestTold.current : dispatchInFlight(),
    [committedTold, dispatchInFlight],
  );
  const triggerRef = useRef<HTMLElement | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const popupsInStepOne = useRef(0);
  const closeIntent = useRef<OverlayCloseIntent | undefined>(undefined);

  // The optimistic value of the last commit, for callers that run after an `await` (a Close
  // action's continuation) and would otherwise read the value of the render they were created in.
  // An insertion effect runs in the mutation phase, before any layout effect of the same commit
  // (a child's included), so `intended()` is current there too.
  const committedOptimistic = useLatest(optimistic);
  // `details`, `onDispatch` and `isShown` are usually inline functions: read the committed render's
  // through a ref so that the functions below, and with them the returned value, stay stable.
  // The event log (conventions 16): the innermost provider, `null` outside every one. Its
  // entries name the component as imported, the part's namespace (`"AlertDialog.Root"` gives
  // `"AlertDialog"`, `"NavigationMenu.Item"` gives `"NavigationMenu"`; 16.5).
  const eventLog = use(EventLogContext);
  const logName = part.split(".")[0]!;
  const callbacks = useLatest({
    eventLog,
    details,
    onDispatch,
    onOpenChange,
    openChangeAction,
    open: isLibrary ? open : undefined,
    factUnanswered,
    isShown: options.isShown,
    hide: options.hide,
  });
  // Conventions 3.9.14: a controlled Root with no `openChangeAction` has nobody to ask. Read from
  // the last committed render, as the dispatch reads its props.
  const factOnly = useLatest(isLibrary && open !== undefined && openChangeAction === undefined);
  // Conventions 3.9.15: the `next` of the latest request or fact, never cleared.
  const latestIntentRef = useRef<boolean | null>(null);
  const latestIntent = useCallback(() => latestIntentRef.current, []);
  // Conventions 3.9.15: a change of the rendered value is the latest intent too (the parent's own
  // urgent values). Recorded in an insertion effect, which runs before every layout effect of
  // the commit, so the Popup's apply effect sees it. Not at mount: at hydration the mount
  // reconciliation's open request is the intent, and `false` written here would hide the popup
  // it is about. Nor while a fact is untold: `open` answers the request before it then.
  const untold = unanswered?.step === "untold";
  const renderedOpen = isLibrary && deferred;
  const previousRendered = useRef(renderedOpen);
  useInsertionEffect(() => {
    if (previousRendered.current === renderedOpen) return;
    previousRendered.current = renderedOpen;
    if (untold) return;
    latestIntentRef.current = renderedOpen;
  });
  const openGeneration = useCallback(() => generation.current, []);
  // The popup has been shown since the Root was last closed: a hide of it is told by its own event.
  const wasShown = useRef(false);
  useInsertionEffect(() => {
    if (!renderedOpen) wasShown.current = false;
  }, [renderedOpen]);
  const nextOpenGeneration = useCallback(() => {
    generation.current++;
    wasShown.current = true;
  }, []);

  const recordCloseIntent = useCallback(
    (intent: OverlayCloseIntent | undefined, options?: { readonly unlessRecorded?: boolean }) => {
      if (options?.unlessRecorded === true && closeIntent.current !== undefined) return;
      closeIntent.current = intent;
      if (intent !== undefined) {
        clearLater(closeIntent, intent, popupRef, callbacks.current.isShown);
      }
    },
    [callbacks],
  );
  const takeCloseIntent = useCallback(() => {
    const intent = closeIntent.current;
    closeIntent.current = undefined;
    return intent;
  }, []);

  // Conventions 3.8 rule 1: judge no-ops against what the user already intends. That also
  // deduplicates the StrictMode re-run of the mount reconciliation and recognises the library's
  // own `hidePopover()` echoing back through `toggle`.
  const intended = useCallback(
    (): boolean => intendedValue(latestInFlight, committedOptimistic.current),
    [latestInFlight, committedOptimistic],
  );

  const send = useCallback(
    (next: boolean, event: Event | undefined, reason: ChangeReason, args: CloseArgs | []): void => {
      const { details, onDispatch, eventLog } = callbacks.current;
      const built = details(event, reason, ...args);
      // Conventions 16.2, 16.4: a request, where `openChangeAction` is or would be called.
      emitEventLog(eventLog, "request", logName, "open", next, reason);
      if (next) generation.current++;
      latestIntentRef.current = next;
      onDispatch?.(next, built);
      setUnanswered(null);
      if (factOnly.current) {
        // Conventions 3.9.14: nobody to ask, so the handler is told, in the event.
        markTold(next);
        callUrgentHandler(callbacks.current.onOpenChange, next, built);
        return;
      }
      dispatch(next, built);
    },
    [callbacks, dispatch, logName, factOnly, markTold],
  );

  const requestOpen = useCallback(
    (event: Event | undefined, reason: ChangeReason): void => {
      if (isLibrary && !intended()) send(true, event, reason, []);
    },
    [isLibrary, intended, send],
  );

  const notifyClosed = useCallback(
    (event: Event | undefined, reason: ChangeReason, ...args: CloseArgs): void => {
      if (!isLibrary) return;
      const { details, onDispatch, onOpenChange, openChangeAction, eventLog } = callbacks.current;
      const built = details(event, reason, ...args);
      onDispatch?.(false, built);
      latestIntentRef.current = false;
      // Supersede the requests in flight and write committed `false` (urgent), then tell the
      // consumer; both in the platform event, so one discrete commit follows (design 2.3).
      adoptFact(false);
      // Conventions 16.2: a fact, where the callback is or would be called. The close of
      // 3.9.14 arrives here too, and only here: one entry.
      emitEventLog(eventLog, "fact", logName, "open", false, reason);
      // Conventions 3.9.4: until the parent has answered, a controlled popup is not shown again.
      // Batched with what the callback sets: a parent that adopts the fact at once ends it here.
      const id = ++facts.current;
      let refused = false;
      const wait = (step: UnansweredFact["step"]): void => {
        if (refused) return;
        // At its turn the parent may have closed the popup itself.
        setUnanswered(callbacks.current.open === true ? { id, step } : null);
      };
      const waitFor = (answer: PromiseLike<unknown>, failed: (error: unknown) => void): void => {
        wait("waiting");
        const answered = (): void =>
          setUnanswered((latest) =>
            latest?.id === id && latest.step === "waiting" ? { id, step: "answered" } : latest,
          );
        answer.then(answered, (error: unknown) => {
          answered();
          failed(error);
        });
      };
      if (onOpenChange !== undefined || openChangeAction === undefined) {
        const answer = callUrgentHandler(onOpenChange, false, built);
        if (answer === undefined) wait("answered");
        else waitFor(answer, () => {});
        return;
      }
      // Conventions 3.9.5: the only callback is still at work on this close (it was asked for by a
      // part). Not called again; its failure is reported by the request.
      const asked = askedClose.current;
      if (asked !== null && asked.of === generation.current) {
        waitFor(asked.answer, () => {});
        return;
      }
      // Conventions 3.9.1: the only callback hears the fact too, under the handler's rule but with
      // an action's failures (2.4). `details.reject()`: shown again now.
      const reject = (): void => {
        refused = true;
        setUnanswered((latest) => (latest?.id === id ? null : latest));
      };
      // Until the turn, `open` may become `true` by the answer to the request before the fact.
      if (callbacks.current.open !== undefined) setUnanswered({ id, step: "untold" });
      const call = (repeats: boolean): unknown => {
        let answer: unknown;
        try {
          // At its turn the action of the latest commit; not again for a close that ran already.
          const action = callbacks.current.openChangeAction ?? openChangeAction;
          if (!repeats) answer = tellAction(built, reject, (d) => action(false, d));
        } catch (error) {
          report(error);
        }
        if (isThenable(answer)) waitFor(answer, report);
        else wait("answered");
        return answer;
      };
      tell(false, call, () => !refused);
    },
    [isLibrary, callbacks, adoptFact, tell, logName, report],
  );

  const requestClose = useCallback(
    (event: Event | undefined, reason: ChangeReason, ...args: CloseArgs): void => {
      if (!isLibrary || !intended()) return;
      if (factOnly.current) {
        // Conventions 3.9.14: nobody to ask, so the library performs the close in the event,
        // without the library-hide marker: its `toggle` / `close` is the fact that tells
        // `onOpenChange(false)` with this intent. Nothing is dispatched, nothing is pending.
        const popup = popupRef.current;
        const { isShown, hide } = callbacks.current;
        if (popup !== null && isShown(popup)) {
          recordCloseIntent({ reason, event });
          hide(popup, ...args);
        } else if (!wasShown.current) {
          // The parent adopted an open whose content is still on its way: no hide will tell it.
          markTold(false);
          notifyClosed(event, reason, ...args);
        }
        return;
      }
      send(false, event, reason, args);
    },
    [isLibrary, intended, send, factOnly, callbacks, recordCloseIntent, markTold, notifyClosed],
  );

  // Conventions 16.6: the event log of a JS-free Root, from the Popup's platform listeners. The
  // node is read when the event arrives, so a provider that changes re-attaches nothing.
  const logShown = useCallback(
    (shown: boolean, reason: ChangeReason): void => {
      if (isLibrary) return;
      emitEventLog(callbacks.current.eventLog, "fact", logName, "open", shown, reason);
    },
    [isLibrary, callbacks, logName],
  );

  const ids = useMemo(
    () => ({ popup: id, title: `${id}-title`, description: `${id}-description` }),
    [id],
  );

  // Memoised: every function above is stable, so the value changes only with the open state and
  // pending, and the components' context values built on it are reused otherwise.
  return useMemo(
    () => ({
      mode,
      ids,
      instanceType,
      deferred: isLibrary && deferred,
      optimistic: isLibrary && optimistic,
      pending: isLibrary && pending,
      epoch: state.epoch + told,
      factUnanswered,
      intended,
      openGeneration,
      nextOpenGeneration,
      requestOpen,
      requestClose,
      notifyClosed,
      logShown,
      latestInFlight,
      latestIntent,
      triggerRef,
      popupRef,
      popupsInStepOne,
      recordCloseIntent,
      takeCloseIntent,
    }),
    [
      mode,
      ids,
      instanceType,
      isLibrary,
      deferred,
      optimistic,
      pending,
      state.epoch,
      told,
      factUnanswered,
      intended,
      openGeneration,
      nextOpenGeneration,
      requestOpen,
      requestClose,
      notifyClosed,
      logShown,
      latestInFlight,
      latestIntent,
      recordCloseIntent,
      takeCloseIntent,
    ],
  );
}

/**
 * The Root of a popover-like component (Popover, Menu, Combobox): `useOverlayRoot` over a
 * `popover` element (`:popover-open`), plus the `shown` mirror and `hiddenBeforeToggle`.
 */
export function usePopoverRoot<Details extends ActionDetails>(
  options: Omit<UseOverlayRootOptions<Details>, "isShown" | "hide">,
): PopoverRootValue {
  const root = useOverlayRoot<Details>({ ...options, isShown: isPopoverOpen, hide: hidePopup });
  const { popupRef } = root;

  const [shown, setShownState] = useState(false);
  // The last value written, for handlers (`hiddenBeforeToggle`).
  const shownNow = useRef(false);
  const setShown = useCallback((next: boolean) => {
    shownNow.current = next;
    setShownState(next);
  }, []);
  const hiddenBeforeToggle = useCallback((): boolean => {
    const popup = popupRef.current;
    return shownNow.current && popup !== null && !isPopoverOpen(popup);
  }, [popupRef]);

  // Changes only with `root` and `shown`, so as rarely as `root` itself does.
  return useMemo(
    () => ({ ...root, shown, setShown, hiddenBeforeToggle }),
    [root, shown, setShown, hiddenBeforeToggle],
  );
}
