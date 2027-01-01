"use client";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type {
  ActionDetails,
  ChangeAction,
  ChangeKind,
  ChangeReason,
  StateValue,
  UrgentChangeHandler,
} from "../internal/types.js";
import { popoverDetails, usePopoverRoot } from "../internal/overlay/use-overlay-root.js";
import { resolveStateValue } from "../internal/use-render.js";
import { HoverCardContext } from "./hover-card-context.js";
import type { HoverCardContextValue } from "./hover-card-context.js";
import { useHoverCardInterest } from "./use-hover-card-interest.js";

/** Details passed as the second argument of `openChangeAction` and `onOpenChange`. */
export interface HoverCardOpenChangeDetails extends ActionDetails {
  /**
   * `"request"`: asked, before the change. What the action returns is awaited, and
   * `details.reject()` refuses. `"fact"`: told, after the card closed (a dismissal). Not
   * awaited; on a controlled Root, `details.reject()` shows it again. A call with `true` is
   * always a request.
   */
  readonly kind: ChangeKind;
  /**
   * `"activate"`: the user showed interest in the Trigger (hover or keyboard focus held for
   * `delay`), or a foreign invoker opened the card (`details.event` is a `ToggleEvent` then).
   * `"dismiss"`: every close: lost interest, Escape, a press outside the card (the Trigger
   * included).
   * `"platform"`: a script asked for the open with `showPopover()` (`event` is the cancelled
   * `beforetoggle`), or the card was found open on mount (`event` is `undefined`).
   */
  readonly reason: ChangeReason;
}

/** State of `HoverCard.Root`, passed to the function forms of `children`. */
export interface HoverCardRootState {
  /** Optimistic open state. Content rendered from it must not suspend. */
  readonly open: boolean;
  /** A request (`openChangeAction`) dispatched through this HoverCard is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * Props of `HoverCard.Root`.
 *
 * @see https://ui.funstack.work/components/hover-card
 */
export interface HoverCardRootProps {
  /**
   * Controlled open state. A controlled Root needs one callback: `openChangeAction={setOpen}` or
   * `onOpenChange={setOpen}`, each alone, hears every change, also when the browser closes the card
   * without asking (development warns when both are missing).
   */
  open?: boolean;
  /** Initial open state when uncontrolled. Shown after hydration, never in the server HTML. */
  defaultOpen?: boolean;
  /**
   * Requests. Awaited for `true` when the user shows interest: the card appears when it resolves
   * and the content has rendered. Called with `false` only to cancel an open that has not appeared
   * yet (the user moved on). The close of a shown card is a dismissal: it goes to `onOpenChange`;
   * without that prop it is told here (`false`, `"dismiss"`), in its event and not awaited: the
   * card is closed already. On a controlled Root it stays closed until a returned promise settles,
   * and `details.reject()` shows it again. May be a Server Function. A
   * rejection leaves the card closed and is reported to the nearest `ActionErrorProvider`. Content
   * that fails to load needs an Error Boundary of its own inside the Popup.
   *
   * A `setState` placed after your own `await` is not a Transition update; wrap it in
   * `startTransition` (React limitation).
   */
  openChangeAction?: ChangeAction<boolean, HoverCardOpenChangeDetails>;
  /**
   * Facts: the card was closed (lost interest, Escape, a press outside). Always `false`, except on
   * a controlled Root without `openChangeAction`: it is also told an open the user's interest asks
   * for. Called synchronously in the closing `beforetoggle`, while the card is still shown, outside
   * any Transition, not awaited. A controlled Root adopts it here (`onOpenChange={setOpen}`); if you
   * return a promise, the card stays closed until it settles. A parent that keeps `open={true}`
   * gets the card re-shown. A rejection or a throw goes to `reportError`.
   */
  onOpenChange?: UrgentChangeHandler<boolean, HoverCardOpenChangeDetails>;
  /**
   * Milliseconds of interest (hover or keyboard focus) before the open is requested.
   *
   * @defaultValue `600`
   */
  delay?: number;
  /**
   * Milliseconds from losing interest to the close.
   *
   * @defaultValue `300`
   */
  closeDelay?: number;
  /**
   * When true, interest never opens the card, and a shown card is closed (a dismissal). Does not
   * disable the Trigger: a link still navigates. A controlled `open={true}` still shows the card.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** The parts. The function form receives the optimistic state and must not suspend. */
  children?: StateValue<ReactNode, HoverCardRootState>;
}

/**
 * Owns the ids, the open state (Popover's library mode: opening is a request, every close the
 * user causes is a fact), `delay` / `closeDelay` / `disabled`, and the interest effect. Renders
 * no DOM, so it has no `ref`, `className` or `style`; `pending` is exposed through
 * `children(state)` and the Trigger.
 *
 * Render `HoverCard.Popup` immediately after `HoverCard.Trigger` in DOM order: Tab from the
 * Trigger then enters the open card in every engine.
 *
 * @see https://ui.funstack.work/components/hover-card
 */
export function HoverCardRoot({
  open,
  defaultOpen,
  openChangeAction,
  onOpenChange,
  delay = 600,
  closeDelay = 300,
  disabled = false,
  children,
}: HoverCardRootProps) {
  const popover = usePopoverRoot<HoverCardOpenChangeDetails>({
    component: "hover-card",
    part: "HoverCard.Root",
    // One mode: no JS-free mode (design 2.5, conventions 3.9.11).
    mode: "library",
    open,
    defaultOpen,
    openChangeAction,
    onOpenChange,
    details: popoverDetails,
  });

  const [trigger, setTriggerElement] = useState<HTMLElement | null>(null);
  const [popup, setPopupElement] = useState<HTMLElement | null>(null);
  const [interestForRequested, setInterestForRequested] = useState(false);
  const suppressed = useRef(false);

  const { listenDocumentNow } = useHoverCardInterest(popover, trigger, popup, {
    delay,
    closeDelay,
    disabled,
    interestForRequested,
    suppressed,
    active: popover.optimistic || popover.deferred,
  });

  const context = useMemo<HoverCardContextValue>(
    () => ({
      ...popover,
      disabled,
      delay,
      closeDelay,
      suppressed,
      setTriggerElement,
      setPopupElement,
      setInterestForRequested,
      listenDocumentNow,
    }),
    [popover, disabled, delay, closeDelay, listenDocumentNow],
  );

  const state: HoverCardRootState = {
    open: popover.optimistic,
    pending: popover.pending,
    disabled,
  };

  return <HoverCardContext value={context}>{resolveStateValue(children, state)}</HoverCardContext>;
}

HoverCardRoot.displayName = "HoverCardRoot";
