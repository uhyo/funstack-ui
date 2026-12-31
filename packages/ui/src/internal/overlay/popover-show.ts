// No directive: a DOM helper (conventions 7.1).
import { isPopoverOpen } from "./popover-open.js";

/** The blocked retry thrown instead: three in a row is a `showPopover()` that always fails. */
export const BLOCKED_SHOW_LIMIT = 3;

/**
 * Whether `error`, thrown by `element.showPopover()`, is HTML refusing the show because a
 * popover of the document is being shown or hidden ("show popover" step 2): an
 * `InvalidStateError` on an element that is connected, has the `popover` attribute, is hidden
 * and is not an open `<dialog>` (excluding a disconnected element, an open popover and an open
 * dialog, the causes a retry cannot change). The other causes of that error are classified as
 * blocked too, since the error does not tell them apart: an element in fullscreen, a document
 * that is not fully active, and a `beforetoggle` listener that changed the `popover` attribute.
 * Those are retried, and the `BLOCKED_SHOW_LIMIT`th retry in a row throws (conventions 3.9.2.3).
 * Also true for the error a `BlockedShowRetry` threw at that limit, so that a caller's own
 * `catch` can let it through.
 */
export function isBlockedShow(element: HTMLElement, error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "InvalidStateError" &&
    element.isConnected &&
    element.hasAttribute("popover") &&
    !isPopoverOpen(element) &&
    !(element.localName === "dialog" && (element as HTMLDialogElement).open)
  );
}

/**
 * The retry of one caller's blocked shows (a Popup, the toast Viewport, a Tooltip; conventions
 * 3.9.2.3): one retry task at a time, and the blocked shows of one task count once.
 */
export interface BlockedShowRetry {
  /**
   * A show was blocked: arms the retry unless one is armed. The block that would arm the
   * `BLOCKED_SHOW_LIMIT`th retry in a row, with no show that returned in between, throws
   * `error` instead (and the row starts again).
   */
  readonly blocked: (error: unknown) => void;
  /** A show returned: the row starts again. */
  readonly shown: () => void;
  /**
   * The caller no longer wants the show (committed closed, a new open): the row starts again,
   * and the retry is no longer counted as armed (a caller whose `schedule` can be cancelled).
   */
  readonly reset: () => void;
}

/**
 * A `BlockedShowRetry` that runs `retry` from `schedule` (by default a timer task: a task never
 * runs inside a show or a hide).
 */
export function createBlockedShowRetry(
  retry: () => void,
  schedule: (callback: () => void) => void = (callback) => {
    setTimeout(callback, 0);
  },
): BlockedShowRetry {
  let count = 0;
  let armed = false;
  return {
    blocked: (error) => {
      if (armed) return;
      if (++count >= BLOCKED_SHOW_LIMIT) {
        count = 0;
        throw error;
      }
      armed = true;
      schedule(() => {
        armed = false;
        retry();
      });
    },
    shown: () => {
      count = 0;
    },
    reset: () => {
      count = 0;
      armed = false;
    },
  };
}

/** proto: inside content rendered as shown but concealed (tabs.md 5.9 point 3). */
export function isConcealed(element: Element): boolean {
  return (
    (globalThis as { GATE_QUIET?: boolean }).GATE_QUIET !== false &&
    element.closest("[data-fsui-concealed]") !== null
  );
}

/**
 * The library's `showPopover()` (conventions 3.9.2.3): `true` when it returned, `false` when
 * the platform blocked it (another popover's show or hide is running), so that the caller makes
 * the show a task later; with `retry`, that is armed here (and the third blocked retry in a row
 * is thrown). Any other error is thrown.
 */
export function tryShowPopover(
  element: HTMLElement,
  options?: Parameters<HTMLElement["showPopover"]>[0],
  retry?: BlockedShowRetry,
): boolean {
  // proto: in a panel that a held submission renders concealed (tabs.md 5.9) nothing is shown.
  if (isConcealed(element)) return false;
  try {
    element.showPopover(options);
  } catch (error) {
    if (!isBlockedShow(element, error)) throw error;
    retry?.blocked(error);
    return false;
  }
  retry?.shown();
  return true;
}
