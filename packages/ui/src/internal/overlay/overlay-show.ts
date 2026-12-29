// Pieces of the popup state machine that usePopoverPopup (Popover, Menu, Combobox) and
// Dialog.Popup share: the close / echo / quiet-show flags, the show wrapper (a quiet show's
// `inert` guard and the `autofocus` write around the show call) and the report of a fact. What
// differs stays with the caller: whether a quiet show applies (Dialog: non-modal dialogs only),
// the initial focus target, the show call itself. No "use client" directive: no hook, no React
// (conventions 7.1); a Popup keeps its flags with `useState(createPopupFlags)`.
import type { ChangeReason } from "../types.js";
import type { OverlayCloseIntent } from "./use-overlay-root.js";

/**
 * The bookkeeping flags of one Popup between a platform event and the apply effect
 * (design/components/popover.md 2.5, dialog.md 2.3, conventions 3.9.2 and 3.9.4).
 */
export interface PopupFlags {
  /**
   * `awaitingClose`: set by the synchronous `beforetoggle` of a close, cleared by the close's
   * `toggle` / `close` event a task later. While set the popup is hidden but its event has not
   * arrived, so the apply effect must not show it again from a commit that lands in between.
   */
  readonly awaitingClose: () => boolean;
  readonly beginClose: () => void;
  readonly endClose: () => void;
  /**
   * The library echo (`libraryHide` / `libraryClose`): marked right before the apply effect's
   * own hide, consumed by the next `toggle` / `close` event. That hide is the library's; every
   * other is a fact. The echo is recognised by its source, not by what is intended: a dismissal
   * during a pending part close is a fact.
   */
  readonly markLibraryClose: () => void;
  /** Reads and clears the echo marker. */
  readonly takeLibraryClose: () => boolean;
  /**
   * A popover part's closing `beforetoggle` was heard (conventions 3.9.2.1): moves the echo
   * marker into a record of this hide, for its `toggle`, and returns it (`true`: the library's own
   * hide, nothing to tell). A later closing `beforetoggle` replaces the record.
   */
  readonly noteBefore: () => boolean;
  /**
   * Reads and clears the record `noteBefore` left: `undefined` when the `beforetoggle` of this
   * hide was not heard (the `toggle` is then the fallback that tells the fact), else whether it
   * was the library's own hide.
   */
  readonly takeBefore: () => { readonly echo: boolean } | undefined;
  /**
   * Reads and clears the mark the end-of-hide check (`watchClose`) leaves when it ended a
   * hide whose `toggle` had not come: a `toggle` that does arrive later, finding the popup
   * hidden, belongs to that hide and must not tell its fact again. Cleared by the next
   * `beginClose` too.
   */
  readonly takeReplayed: () => boolean;
  /**
   * `quietNextShow`: the next show moves no focus (no initial focus, `inert` for the call). Set
   * by a fact hide (`reportFact`: Dialog's `close`, a popover part's closing `beforetoggle` or
   * `toggle`, the report with no event; the next show, while the fact is not adopted, is the
   * re-open of a dismissal a controlled parent refused, conventions 3.9.4, which leaves focus
   * where the dismissal put it) and by the apply effect's quiet show (a popup that comes back
   * with no container being shown, after a boundary or a panel, conventions 3.9.16.3); put back by
   * a show the platform blocked (3.9.2.3). HoverCard's `quietShow` does not set it: it is applied
   * where the flag is read (`usePopoverPopup`). Cleared by a commit with committed `false` (the
   * fact was adopted, or anything else closed it: a later show is a new open).
   */
  readonly markQuiet: () => void;
  readonly clearQuiet: () => void;
  /** Whether `quietNextShow` is set; reading it takes nothing. */
  readonly nextShowIsQuiet: () => boolean;
  /**
   * Reads and clears `quietNextShow`; call once per show, also when the caller does not apply it
   * (a modal dialog).
   */
  readonly takeQuiet: () => boolean;
  /**
   * The popup element the callback ref attached (#159). When it is a different element than the
   * last one during a close (a remount mid-close, such as a change of `transition`), the old
   * element went away with its listeners and its queued `toggle` / `close` event never reaches the
   * Popup:
   * - a library close (echo set): nothing to report; the wait and the echo end here;
   * - a fact: `replayLostFact(old element, told)` runs in a timer task (`setTimeout(0)`), not in the
   *   lost event's own task: it can run later than that event would have, and an input task can
   *   come first. It must do what the event's handler does (end the wait, report the fact unless
   *   `told`: a popover part's `beforetoggle` was heard and told it, conventions 3.9.2.1). The
   *   wait stays set until then, so no apply shows the new element first. At most one replay is
   *   queued. The caller skips it once the Popup has unmounted, not when a Suspense hide only
   *   detached the ref.
   *
   * Called at the ref's attach. Refs attach in the layout phase, children first, so this runs
   * before the Popup's own layout effects (the element is its descendant): the apply effect must
   * stay in an ancestor of the popup element to see it. The same element attached again (a new
   * merged ref, StrictMode, an `<Activity>` reveal) changes nothing: a hide it was in the middle
   * of is ended by `watchClose`.
   */
  readonly attach: (
    element: Element,
    replayLostFact: (lost: Element, told: boolean) => void,
  ) => void;
  /**
   * The end of a hide that gets no `toggle` (popover parts, conventions 3.9.2.1): called at
   * every closing `beforetoggle`, right after `beginClose()`. Two nested timer tasks later, if
   * that same hide still waits (no `toggle` came, no other hide began, no replay is queued), the
   * attached element is the same and the popup is hidden (`hidden()`), `end(element, told, echo)`
   * ends it as the `toggle` would have, and marks it replayed (`takeReplayed`): a `toggle` that
   * comes after only mirrors. Covers a hide aborted by a nested one (a dialog shown, or a popover
   * around it hidden, inside the closing `beforetoggle`: HTML queues no `toggle`) and a `toggle`
   * that reached nobody (an `<Activity>` detached the listeners). Two timers rather than one
   * only prefer the real `toggle` (measured: the second runs after it); the order is not
   * guaranteed and need not be, the two do the same work.
   */
  readonly watchClose: (ended: {
    readonly hidden: () => boolean;
    readonly end: (element: Element, told: boolean, echo: boolean) => void;
  }) => void;
}

/** A fresh set of flags, all clear. Keep one per Popup instance (`useState(createPopupFlags)`). */
export function createPopupFlags(): PopupFlags {
  let awaitingClose = false;
  let libraryClose = false;
  // The closing `beforetoggle` heard for the hide in progress (popover parts only).
  let before: { readonly echo: boolean } | undefined;
  let quietNextShow = false;
  let attached: Element | null = null;
  // A lost fact's replay is queued: its wait stays set until it runs.
  let replaying = false;
  // The hide in progress, counted by `beginClose`, and whether the end-of-hide check ended it.
  let hide = 0;
  let replayed = false;
  return {
    awaitingClose: () => awaitingClose,
    beginClose: () => {
      awaitingClose = true;
      hide++;
      replayed = false;
    },
    endClose: () => {
      awaitingClose = false;
    },
    markLibraryClose: () => {
      libraryClose = true;
    },
    takeLibraryClose: () => {
      const echo = libraryClose;
      libraryClose = false;
      return echo;
    },
    noteBefore: () => {
      const echo = libraryClose;
      libraryClose = false;
      before = { echo };
      return echo;
    },
    takeBefore: () => {
      const heard = before;
      before = undefined;
      return heard;
    },
    takeReplayed: () => {
      const was = replayed;
      replayed = false;
      return was;
    },
    markQuiet: () => {
      quietNextShow = true;
    },
    clearQuiet: () => {
      quietNextShow = false;
    },
    nextShowIsQuiet: () => quietNextShow,
    takeQuiet: () => {
      const quiet = quietNextShow;
      quietNextShow = false;
      return quiet;
    },
    watchClose: (ended) => {
      const waiting = hide;
      const element = attached;
      if (element === null) return;
      setTimeout(() => {
        setTimeout(() => {
          // The `toggle` came (it ended the wait), another hide began, the element was replaced
          // (its own replay), or the popup is shown again.
          if (!awaitingClose || hide !== waiting || attached !== element || replaying) return;
          if (!ended.hidden()) return;
          const heard = before;
          before = undefined;
          const echo = heard?.echo ?? libraryClose;
          libraryClose = false;
          awaitingClose = false;
          replayed = true;
          ended.end(element, heard !== undefined, echo);
        }, 0);
      }, 0);
    },
    attach: (element, replayLostFact) => {
      if (element === attached) return;
      const lost = attached;
      attached = element;
      const heard = before;
      before = undefined;
      if (lost !== null && awaitingClose && !(heard?.echo ?? libraryClose)) {
        if (replaying) return;
        replaying = true;
        setTimeout(() => {
          replaying = false;
          replayLostFact(lost, heard !== undefined);
        }, 0);
        return;
      }
      if (!replaying) awaitingClose = false;
      libraryClose = false;
    },
  };
}

export interface ShowWithFocusOptions {
  /**
   * The show moves no focus (`quietNextShow`: the re-open of a refused fact, #155, #156; a
   * return, conventions 3.9.16.3; HoverCard's every show): the popup is `inert` for the duration
   * of `show`, so the platform's focusing steps find nothing focusable and do nothing (the dialog
   * focusing steps of a `<dialog>`, a consumer's own `autofocus`). The element the dismissal
   * focused sees no blur. A consumer's own `inert` is left alone.
   */
  readonly quiet: boolean;
  /**
   * The element to carry `autofocus` during `show`, or `null`. The platform's focusing steps
   * honour the attribute; React drops `autoFocus` on client-rendered content (react/react#23301),
   * and the library never calls `.focus()` for initial focus (popover.md 6.1). An element that
   * already has the attribute keeps it.
   */
  readonly autofocus: HTMLElement | null;
  /** The show itself (`showPopover()`, `showModal()`, `show()`), called synchronously once. */
  readonly show: () => void;
}

/** The element focused when a popup was last shown by the library, where the focus returns to. */
const openers = new WeakMap<HTMLElement, WeakRef<HTMLElement>>();

/** What had focus before the library's last show of `popup`, or `null`. */
export function openerOf(popup: HTMLElement): HTMLElement | null {
  return openers.get(popup)?.deref() ?? null;
}

/**
 * Runs a library show with a quiet show's `inert` guard and the initial focus `autofocus`
 * write, both undone right after the call (also when it throws).
 */
export function showWithFocus(
  element: HTMLElement,
  { quiet, autofocus, show }: ShowWithFocusOptions,
): void {
  const inerted = quiet && !element.hasAttribute("inert");
  if (inerted) element.setAttribute("inert", "");
  const autofocused = autofocus !== null && !autofocus.hasAttribute("autofocus") ? autofocus : null;
  autofocused?.setAttribute("autofocus", "");
  const doc = element.ownerDocument;
  const before = doc.activeElement;
  if (before instanceof HTMLElement && before !== doc.body && !element.contains(before)) {
    openers.set(element, new WeakRef(before));
  } else {
    openers.delete(element);
  }
  const focused = quiet ? before : null;
  try {
    show();
  } finally {
    autofocused?.removeAttribute("autofocus");
    if (inerted) element.removeAttribute("inert");
  }
  // Chromium blurs the focused element on `show()` of a dialog with nothing focusable, `inert`
  // included (#259, probe A9; Firefox leaves it): a show that moves no focus puts it back.
  if (
    focused instanceof HTMLElement &&
    focused !== doc.body &&
    focused.isConnected &&
    doc.activeElement !== focused &&
    !element.contains(doc.activeElement)
  ) {
    focused.focus({ preventScroll: true });
  }
}

/** What `reportFact` tells: the Root's fact channel. */
export interface FactReceiver<Args extends unknown[]> {
  readonly notifyClosed: (event: Event | undefined, reason: ChangeReason, ...args: Args) => void;
}

/**
 * Reports a fact (a close that was not the library's own hide; conventions 3.9.3): the next
 * show is quiet while the fact is not adopted (`markQuiet`, 3.9.4), then `onOpenChange(false)`
 * through the Root with the recorded intent's reason (else `"dismiss"`) and its event. `intent`
 * is the one the caller took (`takeCloseIntent()`); `event` is the platform's (`undefined` for
 * a replayed or a reported-directly close).
 *
 * `recordedEventWins`: an intent recorded with `event: undefined` names no event (HoverCard's
 * close when it becomes disabled, hover-card.md 2.5), the popover parts; `false`: the platform
 * event is used then (Dialog, whose recorded intents always carry one but for a Dialog.Form
 * settle close with no submission recorded).
 */
export function reportFact<Args extends unknown[]>(
  root: FactReceiver<Args>,
  flags: Pick<PopupFlags, "markQuiet">,
  intent: OverlayCloseIntent | undefined,
  event: Event | undefined,
  recordedEventWins: boolean,
  ...args: Args
): void {
  flags.markQuiet();
  const cause =
    intent === undefined ? event : recordedEventWins ? intent.event : (intent.event ?? event);
  root.notifyClosed(cause, intent?.reason ?? "dismiss", ...args);
}

// The state each popup element was last logged with in JS-free mode (conventions 16.6 item 3);
// an element not in it is closed. Per element, so a new element starts closed and StrictMode's
// second attach of the same element logs nothing again.
const lastLogged = new WeakMap<Element, boolean>();

/**
 * Logs a JS-free popup's open or close (`log`, the Root's `logShown`) when `shown`, read from the
 * DOM, differs from what was last logged for `element` (conventions 16.6 item 3): a hide and a
 * show the browser reports in one event log nothing, and no change is logged twice.
 */
export function logShownIfChanged(
  log: (shown: boolean, reason: ChangeReason) => void,
  element: Element,
  shown: boolean,
  reason: ChangeReason,
): void {
  if ((lastLogged.get(element) ?? false) === shown) return;
  lastLogged.set(element, shown);
  log(shown, reason);
}
