// Dialog's JS baseline for what the platform gives only behind `closedby`: Escape on a
// non-modal dialog and light dismiss (design/components/dialog.md 2.6). No "use client"
// directive: DOM listeners only (conventions 7.1).
import { consumeEscape, createEscapeRecord, isEscapeRequest } from "../internal/escape-key.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";

/**
 * An open popover that takes Escape before the dialog: `auto` or `hint` (they have a close
 * watcher). A `manual` popover, or `hint` where the engine maps it to `manual`, does not; one
 * that closes on Escape from JS (HoverCard, Tooltip) consumes the `keydown` instead.
 */
function isOpenLightPopover(element: Element): boolean {
  if (!element.hasAttribute("popover")) return false;
  // The IDL attribute reflects the state the engine applies; jsdom has none.
  const reflected: unknown = (element as HTMLElement).popover;
  const state =
    typeof reflected === "string" ? reflected : element.getAttribute("popover")!.toLowerCase();
  if (state === "manual") return false;
  return isPopoverOpen(element);
}

/**
 * Whether an Escape `keydown` at `dialog` belongs to a layer inside it that sits above it
 * (design 2.6 and 9: "closes the innermost one only"), read from the event path **at the
 * dialog**, where it is complete in any shadow mode: the target is inside an open nested
 * `<dialog>` (that dialog's Escape) or an open `auto` / `hint` popover, or an open `auto` /
 * `hint` popover inside the dialog would take the close request (close watchers are per
 * document, not per focus).
 */
function escapeBelongsToInnerLayer(dialog: HTMLDialogElement, event: Event): boolean {
  const path = event.composedPath();
  const index = path.indexOf(dialog);
  for (const node of path.slice(0, Math.max(index, 0))) {
    if (node instanceof HTMLDialogElement && node.open) return true;
    if (node instanceof Element && isOpenLightPopover(node)) return true;
  }
  for (const element of dialog.querySelectorAll("[popover]")) {
    if (isOpenLightPopover(element)) return true;
  }
  return false;
}

/** Whether a pointer event on the dialog itself lies outside its border box (the `::backdrop`). */
function onBackdrop(dialog: HTMLDialogElement, event: Event): boolean {
  return event.target === dialog && outsideBox(dialog, event);
}

/** Whether a pointer event's point lies outside the dialog's border box. */
function outsideBox(dialog: HTMLDialogElement, event: Event): boolean {
  const { clientX, clientY } = event as MouseEvent;
  const rect = dialog.getBoundingClientRect();
  return !(
    rect.top <= clientY &&
    clientY <= rect.bottom &&
    rect.left <= clientX &&
    clientX <= rect.right
  );
}

export interface DialogDismissOptions {
  /** The Root's `modal`. A modal dialog has the platform's close watcher Escape. */
  readonly modal: boolean;
  /** The Popup's `lightDismiss`. */
  readonly lightDismiss: boolean;
}

/**
 * Installs the JS dismissals of `dialog` and returns their cleanup: Escape for a non-modal
 * dialog, and with `lightDismiss` a click outside (on the backdrop for a modal dialog). Each
 * calls `dialog.requestClose()`, so the close is the browser's, a fact (conventions 3.9.2).
 * Not for a dialog where native `closedby` is in use.
 */
export function listenDialogDismiss(
  dialog: HTMLDialogElement,
  { modal, lightDismiss }: DialogDismissOptions,
): () => void {
  const doc = dialog.ownerDocument;
  const listeners: [string, EventListener][] = [];

  // Non-modal dialogs get no close watcher Escape from the platform (design 2.6). Record at the
  // dialog, decide last (conventions 15 rule 4): a capture listener on the dialog records
  // the Escape and the inner-layer snapshot (the path is complete there in any shadow mode, and
  // no close watcher has closed a layer yet); `decideEscapeLast` decides after every element and
  // document listener, or after the dispatch when propagation was stopped, with the global
  // layers (a `manual` HoverCard or Tooltip) first, so one that closed on this Escape has
  // consumed it by then.
  const escape = createEscapeRecord();
  const record = (event: Event) => {
    const keyboardEvent = event as KeyboardEvent;
    // Not an Escape of an IME composition, nor one already consumed (conventions 15).
    if (!isEscapeRequest(keyboardEvent) || !dialog.open) return;
    const inner = escapeBelongsToInnerLayer(dialog, keyboardEvent);
    escape.record(keyboardEvent, () => {
      if (inner || !dialog.open || !dialog.isConnected) return;
      consumeEscape(keyboardEvent);
      dialog.requestClose();
    });
  };
  if (!modal) dialog.addEventListener("keydown", record, true);

  // Light dismiss needs both the press and the click outside, like native `closedby="any"`: a
  // drag that starts inside (selecting text in an input) and ends on the backdrop or outside
  // fires `click` on the common ancestor and must not close (it would lose a half-filled form).
  let pressedOutside = false;

  const isOutside = (target: EventTarget | null): boolean => {
    // The Trigger counts as outside, as native `closedby="any"` treats it.
    return !(target instanceof Node) || !dialog.contains(target);
  };
  let outsideAttached = false;
  const onOutsidePointerDown = (event: Event) => {
    pressedOutside = dialog.open && isOutside(event.target);
  };
  const onOutsideClick = (event: Event) => {
    const pressed = pressedOutside;
    pressedOutside = false;
    if (!dialog.open || !pressed || !isOutside(event.target)) return;
    dialog.requestClose();
  };
  const syncOutside = () => {
    const want = dialog.open;
    if (want === outsideAttached) return;
    outsideAttached = want;
    pressedOutside = false;
    if (want) {
      doc.addEventListener("pointerdown", onOutsidePointerDown, true);
      doc.addEventListener("click", onOutsideClick, true);
    } else {
      doc.removeEventListener("pointerdown", onOutsidePointerDown, true);
      doc.removeEventListener("click", onOutsideClick, true);
    }
  };

  if (lightDismiss) {
    if (modal) {
      // A press or click on the ::backdrop targets the dialog itself, outside its border box.
      listeners.push(
        [
          "pointerdown",
          (event) => {
            pressedOutside = dialog.open && onBackdrop(dialog, event);
          },
        ],
        [
          "click",
          (event) => {
            const pressed = pressedOutside;
            pressedOutside = false;
            if (!dialog.open || !pressed || !onBackdrop(dialog, event)) return;
            dialog.requestClose();
          },
        ],
      );
    } else {
      // A document listener only while open, following the native `toggle` (the React
      // `onToggle` prop never fires on a hydrated <dialog>); reads `dialog.open`, not
      // `newState` (coalescing).
      listeners.push(["toggle", syncOutside]);
      syncOutside();
    }
  }

  for (const [type, listener] of listeners) dialog.addEventListener(type, listener);
  return () => {
    for (const [type, listener] of listeners) dialog.removeEventListener(type, listener);
    if (!modal) dialog.removeEventListener("keydown", record, true);
    escape.cancel();
    if (outsideAttached) {
      doc.removeEventListener("pointerdown", onOutsidePointerDown, true);
      doc.removeEventListener("click", onOutsideClick, true);
    }
  };
}

/**
 * With `lightDismiss`, while `dialog` is open: a `contextmenu` (a right-click, Ctrl+click on
 * macOS, the keyboard's context-menu key) or a middle-button `pointerdown` outside it calls
 * `dismiss` with that event (design/components/dialog.md 7; conventions 3.9.17). Outside is the
 * `click` light dismiss's notion: the `::backdrop` of a modal dialog (the dialog itself, outside
 * its border box), anywhere not in a non-modal one, its Trigger included. Installed with native
 * `closedby="any"` as well: Chromium's dialog light dismiss is click-based and ignores those
 * buttons; Firefox's takes them at `pointerup`, after the press this closes at (where the
 * `contextmenu` follows the release, Windows, Firefox closes first and this finds it closed).
 *
 * Window listeners in the bubble phase, only while open (following the native `toggle`): after
 * the document listeners of the popups inside the dialog (`outside-press.ts`), so a popup the
 * same press is outside of records the press as its own cause before the dialog's close takes
 * it away (innermost first, conventions 3.9.17). The event is not prevented. Returns the cleanup.
 */
export function listenDialogOutsidePress(
  dialog: HTMLDialogElement,
  { modal }: { readonly modal: boolean },
  dismiss: (event: Event) => void,
): () => void {
  const win = dialog.ownerDocument.defaultView;
  if (win === null) return () => {};
  const onPress = (event: Event) => {
    if (!dialog.open) return;
    if (modal) {
      // Nothing outside a modal dialog is hit (inert): a press on its ::backdrop targets it. The
      // real target: at the window an event from a shadow tree is retargeted to its host.
      const target = event.composedPath()[0] ?? event.target;
      if (target !== dialog || !outsideBox(dialog, event)) return;
    } else if (event.composedPath().includes(dialog)) {
      // In the dialog, also through a shadow root inside it (`contains` stops at the boundary;
      // for a closed root the path ends at its host, which is in the dialog too).
      return;
    }
    dismiss(event);
  };
  const onPointerDown = (event: Event) => {
    // The middle button; the right button closes at its `contextmenu`.
    if ((event as PointerEvent).button === 1) onPress(event);
  };

  let attached = false;
  const listen = (want: boolean) => {
    if (want === attached) return;
    attached = want;
    if (want) {
      win.addEventListener("contextmenu", onPress);
      win.addEventListener("pointerdown", onPointerDown);
    } else {
      win.removeEventListener("contextmenu", onPress);
      win.removeEventListener("pointerdown", onPointerDown);
    }
  };
  const sync = () => listen(dialog.open);
  dialog.addEventListener("toggle", sync);
  sync();
  return () => {
    dialog.removeEventListener("toggle", sync);
    listen(false);
  };
}
