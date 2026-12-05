"use client";
import { useEffectEvent, useLayoutEffect } from "react";
import type { RefObject } from "react";
import type { ChangeReason } from "./types.js";
import type { PendingEdge } from "./use-active-option.js";
import { useDeferredLeave } from "./use-deferred-leave.js";
import type { DeferredLeave } from "./use-deferred-leave.js";

// The listbox popup's own glue, shared by Combobox and MultiSelect: the hide when focus leaves
// (design/components/combobox.md 5.4, multi-select.md B.4) and the close when `readOnly` turns on
// (conventions 3.6.1 rule 8).

/** What the hook reads of the Root's popover state (`usePopoverRoot`). */
export interface ListboxPopover {
  readonly popupRef: RefObject<HTMLElement | null>;
  readonly intended: () => boolean;
  readonly requestClose: (event: Event | undefined, reason: ChangeReason) => void;
}

export interface ListboxPopupOptions {
  readonly popover: ListboxPopover;
  /** The active option's pending edge (`useActiveOption`): dropped by every hide and close. */
  readonly pendingEdgeRef: RefObject<PendingEdge | null>;
  readonly readOnly: boolean;
  /** After the read-only close request (Combobox: edited text reverts). Latest value read. */
  readonly onReadOnly?: () => void;
  /** Hides a shown listbox at once as a dismissal (`dismissShown` on the popup). */
  readonly dismiss: (event: Event) => void;
  /** The focus surface (the Input, the Trigger) and the chips, for `useDeferredLeave`. */
  readonly surfaceRef: RefObject<HTMLElement | null>;
  readonly chipsRef?: RefObject<HTMLElement | null>;
  /** Focus has left the surface, the popup and the chips; `hide` is `ListboxPopup.hide`. */
  readonly leave: (event: Event, hide: (event: Event) => void) => void;
}

export interface ListboxPopup extends DeferredLeave {
  /** Closes a shown listbox at once, as a dismissal, and drops the pending edge. */
  readonly hide: (event: Event) => void;
}

/**
 * The hide on focus leaving and the read-only close of a listbox popup. The close is a request,
 * so a controlled `open` parent decides as for any other; it runs in a layout effect when
 * `readOnly` turns on (and at mount when it starts on).
 */
export function useListboxPopup({
  popover,
  pendingEdgeRef,
  readOnly,
  onReadOnly,
  dismiss,
  surfaceRef,
  chipsRef,
  leave,
}: ListboxPopupOptions): ListboxPopup {
  const hide = (event: Event): void => {
    dismiss(event);
    pendingEdgeRef.current = null;
  };

  const closeForReadOnly = useEffectEvent(() => {
    pendingEdgeRef.current = null;
    if (popover.intended()) popover.requestClose(undefined, "dismiss");
    onReadOnly?.();
  });
  useLayoutEffect(() => {
    if (readOnly) closeForReadOnly();
  }, [readOnly]);

  const { focusIn, focusOut } = useDeferredLeave({
    surfaceRef,
    popupRef: popover.popupRef,
    chipsRef,
    leave: (event) => leave(event, hide),
  });
  return { hide, focusIn, focusOut };
}
