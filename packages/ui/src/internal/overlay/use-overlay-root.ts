"use client";
import {
  startTransition,
  use,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";
import { createActionDetails } from "../action/action-details.js";
import { emitEventLog, EventLogContext } from "../action/event-log.js";
import { isThenable } from "../action/is-thenable.js";
import { tellAction } from "../action/tell-action.js";
import { writeUrgently } from "../action/write-urgently.js";
import { isPopoverOpen } from "./popover-open.js";
import { swallowSecondPress } from "./second-press.js";
import { instanceTransitionType, transitionTypes } from "../transition-types.js";
import type { ActionDetails, ChangeAction, ChangeKind, ChangeReason } from "../types.js";
import { intendedValue, useControllableAction } from "../action/use-controllable-action.js";
import { useDevWarning } from "../use-dev-warning.js";
import { useMountFixed } from "../use-mount-fixed.js";
import { useLatest } from "../use-latest.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * "static": JS-free mode, the browser owns open and close through Invoker Commands. "library":
 * opening and part-initiated closing are library-owned requests (`openChangeAction`; the Popup is
 * keyed on the deferred committed state); dismissals are the browser's facts, adopted urgently
 * and told to `openChangeAction` (design/components/popover.md section 2, conventions 3.9).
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
 * The `details` every overlay `openChangeAction` receives (Dialog's adds `returnValue`).
 */
export interface OverlayDetails extends ActionDetails {
  /** `"request"`: asked, before the change; awaited. `"fact"`: told, after it; not awaited. */
  readonly kind: ChangeKind;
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
   * Grows with every fact (`notifyClosed`). No part reads it: it is part of the memoised value so
   * that a fact always re-renders the parts, even when a controlled parent kept its value and
   * nothing else changed: the Popup's apply effect then re-opens the popup (design 2.4).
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
   * intended. On a controlled Root with no `openChangeAction` nothing changes (3.9.13).
   */
  readonly requestOpen: (event: Event | undefined, reason: ChangeReason) => void;
  /**
   * A library-owned close (library mode): a Trigger click while open, a Close part, Menu's item
   * activation. `openChangeAction(false)` is awaited and the popup hides in the commit. A no-op
   * when `false` is already intended. On a controlled Root with no `openChangeAction` nothing
   * changes (3.9.13).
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
   * flight, writes committed `false` urgently (uncontrolled), and tells `openChangeAction(false,
   * details)` in the event (`tellAction`, conventions 3.9.6). Call it from the platform event's listener (`toggle` / `close`), never inside a transition.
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
  /** The hold of a `keepMounted` Popup's content (`KeptContent`), called at every fact. */
  readonly holdKept: RefObject<(() => void) | null>;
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
  /** Who makes the hide that begins; the Popup's closing `beforetoggle`, for `hiddenBeforeToggle`. */
  readonly noteHide: (byLibrary: boolean) => void;
  /**
   * The popup was shown at its last `toggle` and the DOM has it hidden now: the browser hid it
   * and its `toggle` has not arrived yet. Not after the library's own hide (a close that was asked
   * for): a press then is a new one (#348). A non-button Trigger's click lands in that window after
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
   * The props object the owner received, read in development only: an `onOpenChange` in it gets a
   * message (conventions 3.9.13).
   */
  readonly props: object;
  /**
   * `"library"` forces library mode whatever the props (Menu, which has no JS-free mode). Default:
   * detected from `open` / `defaultOpen` / `openChangeAction` on the first render.
   */
  readonly mode?: "library";
  /**
   * Called synchronously for every dispatch, before the action runs, and for every fact, before it
   * is told (Menu: cancel hover timers, read the open cause).
   */
  readonly onDispatch?: (next: boolean, details: Details) => void;
  /** Builds the `details` of a call (`popoverDetails`: `{ kind, reason }`); an open passes no args. */
  readonly details: (
    kind: ChangeKind,
    event: Event | undefined,
    reason: ChangeReason,
    ...args: CloseArgs | []
  ) => Details;
  /**
   * Whether the popup is shown, for a stale close intent: `:popover-open` (`usePopoverRoot`), a
   * `<dialog>`'s `open` (Dialog).
   */
  readonly isShown: (popup: Popup) => boolean;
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
   * `untold` while the action is at work on a request (its turn, conventions 3.9.1), then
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

/** The `details` of a popover-like component: `{ kind, reason }` (and `event`). */
export const popoverDetails = (
  kind: ChangeKind,
  event: Event | undefined,
  reason: ChangeReason,
): OverlayDetails => createActionDetails(event, { kind, reason });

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
  const { component, part, open, defaultOpen, openChangeAction, details, onDispatch } = options;

  // Mode is decided once, from the first render's props (design 2).
  const isLibraryNow =
    options.mode === "library" ||
    open !== undefined ||
    defaultOpen !== undefined ||
    openChangeAction !== undefined;
  const mode = useMountFixed<OverlayMode>(
    isLibraryNow ? "library" : "static",
    isDev &&
      `${part}: the mode changed after mount (\`open\`, \`defaultOpen\` and ` +
        "`openChangeAction` were all absent on one render and present on another). Switching " +
        "between JS-free and library mode is not supported.",
  );
  const isLibrary = mode === "library";
  // Conventions 3.9.13. Nothing else would say it to a JavaScript caller: most owners render no
  // element, so React's unknown-prop warning never sees the prop. One message for one mistake: it
  // replaces the one below.
  const hasOnOpenChange = isDev && "onOpenChange" in options.props;
  useDevWarning(
    hasOnOpenChange,
    isDev &&
      `${part}: \`onOpenChange\` is not a prop of this library and is never called. Pass ` +
        "`openChangeAction`: it is asked before an open or a part's close, and told a dismissal " +
        '(Escape, a click outside) with `details.kind: "fact"`.',
  );
  // React's `value` without `onChange`. Static only: an action that adopts late without returning
  // a promise cannot be told from an intentional re-open, so nothing at runtime warns.
  const noun = nouns[component] ?? component;
  useDevWarning(
    !hasOnOpenChange && isLibrary && open !== undefined && openChangeAction === undefined,
    isDev &&
      `${part}: \`open\` is set without \`openChangeAction\`. The browser can close this ${noun} ` +
        "without asking (Escape, a click outside), and `openChangeAction` is where a controlled " +
        `${part} is told. Without it the ${noun} re-opens after every dismissal. Pass ` +
        "`openChangeAction={setOpen}`.",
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
  const { pending, dispatch, adoptFact, tell, report, latestInFlight } = state;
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
  // Not by a `setState` in render: React forgets that one when it replays the updates of a fact that an
  // app's action holds (`writeUrgently`), and the mark would be back when the parent opens again.
  const isOver = unanswered !== null && open !== true && unanswered.step !== "untold";
  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- a queued update, which a replay keeps
    if (isOver) setUnanswered(null);
  }, [isOver]);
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
  const committedUnanswered = useLatest(unanswered);
  const optimistic = state.optimistic && !factUnanswered;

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
    openChangeAction,
    open: isLibrary ? open : undefined,
    factUnanswered,
    isShown: options.isShown,
  });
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
  const nextOpenGeneration = useCallback(() => {
    generation.current++;
  }, []);

  const recordCloseIntent = useCallback(
    (intent: OverlayCloseIntent | undefined, options?: { readonly unlessRecorded?: boolean }) => {
      if (options?.unlessRecorded === true && closeIntent.current !== undefined) return;
      closeIntent.current = intent;
      if (intent !== undefined) {
        // A close that the browser makes itself (JS-free mode): conventions 3.9.21, as below.
        if (intent.reason === "activate") swallowSecondPress(popupRef.current, intent.event);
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
      const built = details("request", event, reason, ...args);
      // Conventions 16.2, 16.4: a request, where `openChangeAction` is or would be called.
      emitEventLog(eventLog, "request", logName, "open", next, reason);
      if (next) generation.current++;
      latestIntentRef.current = next;
      onDispatch?.(next, built);
      setUnanswered(null);
      dispatch(next, built);
    },
    [callbacks, dispatch, logName],
  );

  const requestOpen = useCallback(
    (event: Event | undefined, reason: ChangeReason): void => {
      if (isLibrary && !intended()) send(true, event, reason, []);
    },
    [isLibrary, intended, send],
  );

  const holdKept = useRef<(() => void) | null>(null);
  const notifyClosed = useCallback(
    (event: Event | undefined, reason: ChangeReason, ...args: CloseArgs): void => {
      if (!isLibrary) return;
      const { details, onDispatch, openChangeAction, eventLog } = callbacks.current;
      const built = details("fact", event, reason, ...args);
      onDispatch?.(false, built);
      latestIntentRef.current = false;
      // Supersede the requests in flight and write committed `false` (urgent), then tell the
      // consumer; both in the platform event, so one discrete commit follows (design 2.3).
      adoptFact(false);
      // Conventions 5.5: the content is hidden with no dispatch, whose transition would do the same.
      holdKept.current?.();
      // Conventions 16.2: a fact, where `openChangeAction` is or would be called.
      emitEventLog(eventLog, "fact", logName, "open", false, reason);
      // Conventions 3.9.4: until the parent has answered, a controlled popup is not shown again.
      // Batched with what the callback sets: a parent that adopts the fact at once ends it here.
      const id = ++facts.current;
      let refused = false;
      /** What was written last, for the urgent write below. */
      let written: UnansweredFact | null = null;
      const wait = (step: UnansweredFact["step"]): void => {
        // Uncontrolled, committed `false` is the whole answer.
        if (refused || callbacks.current.open === undefined) return;
        written = { id, step };
        setUnanswered(written);
      };
      const answered = (): void => {
        if (written?.step === "waiting") written = { id, step: "answered" };
        setUnanswered((latest) =>
          latest?.id === id && latest.step === "waiting" ? { id, step: "answered" } : latest,
        );
      };
      const waitFor = (answer: PromiseLike<unknown>, failed: (error: unknown) => void): void => {
        wait("waiting");
        answer.then(answered, (error: unknown) => {
          answered();
          failed(error);
        });
      };
      // Again, outside the action in which the app hid the popup (#380), with what is written by then.
      writeUrgently(
        () => {
          if (written !== null) setUnanswered(written);
        },
        () =>
          facts.current !== id ||
          latestIntentRef.current !== false ||
          (callbacks.current.open !== true && written?.step !== "untold") ||
          committedUnanswered.current?.id === id,
      );
      if (openChangeAction === undefined) {
        // Nobody to tell: a controlled popup is shown again.
        wait("answered");
        return;
      }
      // Conventions 3.9.1: the action hears the fact too, under the handler's rule but with an
      // action's failures (2.4). `details.reject()`: shown again now.
      const reject = (): void => {
        refused = true;
        written = null;
        setUnanswered((latest) => (latest?.id === id ? null : latest));
      };
      const call = (repeats: boolean): unknown => {
        let answer: unknown;
        try {
          // Not again for a close that ran already.
          if (!repeats) answer = tellAction(built, reject, (d) => openChangeAction(false, d));
        } catch (error) {
          report(error);
        }
        if (isThenable(answer)) waitFor(answer, report);
        else wait("answered");
        return answer;
      };
      // Conventions 3.9.5: the action is still at work on this close (it was asked for by a part).
      // If it resolves, that is the answer. If it fails (the request reports that), the fact is told
      // at the next turn, and the popup waits for that answer; not when the popup was opened again
      // meanwhile, which also replaces the telling.
      const asked = askedClose.current;
      if (asked !== null && asked.of === generation.current) {
        wait("waiting");
        asked.answer.then(answered, () => {
          if (asked.of !== generation.current) answered();
          else
            tell(
              false,
              () => call(false),
              () => !refused,
            );
        });
        return;
      }
      // Until the turn, `open` may become `true` by the answer to the request before the fact.
      wait("untold");
      tell(false, call, () => !refused);
    },
    [isLibrary, callbacks, committedUnanswered, adoptFact, tell, logName, report],
  );

  const requestClose = useCallback(
    (event: Event | undefined, reason: ChangeReason, ...args: CloseArgs): void => {
      if (!isLibrary || !intended()) return;
      // Conventions 3.9.21: whatever lies under the popup does not get a double click's second press.
      if (reason === "activate") swallowSecondPress(popupRef.current, event);
      send(false, event, reason, args);
    },
    [isLibrary, intended, send],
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
      epoch: state.epoch,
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
      holdKept,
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
  options: Omit<UseOverlayRootOptions<Details>, "isShown">,
): PopoverRootValue {
  const root = useOverlayRoot<Details>({ ...options, isShown: isPopoverOpen });
  const { popupRef } = root;

  const [shown, setShownState] = useState(false);
  // The last value written, for handlers (`hiddenBeforeToggle`).
  const shownNow = useRef(false);
  const hiddenByLibrary = useRef(false);
  const noteHide = useCallback((byLibrary: boolean) => {
    hiddenByLibrary.current = byLibrary;
  }, []);
  const setShown = useCallback((next: boolean) => {
    shownNow.current = next;
    setShownState(next);
  }, []);
  const hiddenBeforeToggle = useCallback((): boolean => {
    const popup = popupRef.current;
    return shownNow.current && !hiddenByLibrary.current && popup !== null && !isPopoverOpen(popup);
  }, [popupRef]);

  // Changes only with `root` and `shown`, so as rarely as `root` itself does.
  return useMemo(
    () => ({ ...root, shown, setShown, noteHide, hiddenBeforeToggle }),
    [root, shown, setShown, noteHide, hiddenBeforeToggle],
  );
}
