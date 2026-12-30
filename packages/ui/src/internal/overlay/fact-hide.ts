// The fact hide a component performs on a shown popup, and the "open still pending" check that
// follows it when nothing is shown (`nested-popups.md` 2.4, 2.7; conventions 3.9.6). The
// component's own rules decide when to call them (focus left, interest lost, Escape, a press
// outside, a bar switching menus); these say what happens then, the same way everywhere.
import { hideLayer, isSteppedOut } from "./layer-gate.js";
import { isPopoverOpen } from "./popover-open.js";
import type { OverlayCloseIntent } from "./use-overlay-root.js";

/** What `dismissShown` records the cause on: the popup's Root. */
export interface CauseRecorder {
  readonly recordCloseIntent: (intent: OverlayCloseIntent | undefined) => void;
}

/**
 * Hides `popup` as a fact when it is shown (`:popover-open`): records `event` as the cause of
 * the close on `root` (`"dismiss"`, so the closing `beforetoggle`, inside the hide, reports
 * `onOpenChange(false)` with that event rather than the `ToggleEvent`; conventions 3.9.6), then `hideLayer` (the popups shown inside
 * step out first). Without `root` nothing is recorded (JS-free mode, where no React state hears
 * the hide; or a close whose intent the caller recorded already). Returns whether it hid.
 */
export function dismissShown(
  popup: HTMLElement | null,
  root?: CauseRecorder,
  event?: Event,
): boolean {
  if (popup === null || !isPopoverOpen(popup)) return false;
  // Recorded right before the hide, so its one-task clear cannot run first.
  root?.recordCloseIntent({ reason: "dismiss", event });
  hideLayer(popup);
  return true;
}

/** What `isOpenStillPending` reads of the popup's Root. */
export interface PendingOpenState {
  readonly intended: () => boolean;
  readonly hiddenBeforeToggle: () => boolean;
}

/**
 * Whether a popup that is not shown is still an open on its way, which a component's close rule
 * supersedes (a close request): intended open, and neither hidden by the browser with its
 * `toggle` still to come (that close is a fact its `beforetoggle` told; #276) nor stepped out with
 * what is around it (`nested-popups.md` 2.7). `hiddenBeforeToggle: false` skips the first of
 * those two checks, for a caller that never runs in that window (the lost-interest rule:
 * Chromium fires `loseinterest` inside the hide, while the popup still reads as shown).
 */
export function isOpenStillPending(
  popup: HTMLElement | null,
  root: PendingOpenState,
  { hiddenBeforeToggle = true }: { readonly hiddenBeforeToggle?: boolean } = {},
): boolean {
  if (!root.intended()) return false;
  if (hiddenBeforeToggle && root.hiddenBeforeToggle()) return false;
  return !(popup !== null && isSteppedOut(popup));
}

/**
 * Focus has left a listbox and its surface (combobox.md 5.4): a shown popup is hidden as a fact, an
 * open still on its way is cancelled by a close request, or it would land behind the user. A request,
 * not a dismissal, since nothing was shown: `"activate"` (combobox.md 15.6).
 */
export function dismissOrCancelOpen(
  popup: HTMLElement | null,
  root: CauseRecorder &
    PendingOpenState & {
      readonly requestClose: (event: Event | undefined, reason: "activate") => void;
    },
  event: Event,
): void {
  if (!dismissShown(popup, root, event) && isOpenStillPending(popup, root)) {
    root.requestClose(event, "activate");
  }
}
