"use client";
import { useMemo } from "react";
import type { ReactNode } from "react";
import type {
  ActionDetails,
  ChangeAction,
  ChangeKind,
  ChangeReason,
  StateValue,
} from "../internal/types.js";
import { popoverDetails, usePopoverRoot } from "../internal/overlay/use-overlay-root.js";
import { resolveStateValue } from "../internal/use-render.js";
import { useTitleDescriptionPresence } from "../internal/use-title-description.js";
import { PopoverContext } from "./popover-context.js";
import type { PopoverContextValue } from "./popover-context.js";

/** Details passed as the second argument of `openChangeAction`. */
export interface PopoverOpenChangeDetails extends ActionDetails {
  /**
   * `"request"`: asked, before the change. What the action returns is awaited, and
   * `details.reject()` refuses. `"fact"`: told, after the popover closed (a dismissal). Not
   * awaited; on a controlled Root, `details.reject()` shows it again. A call with `true` is
   * always a request.
   */
  readonly kind: ChangeKind;
  /**
   * `"activate"`: the user acted on a part: Trigger (open or close), Close, or a foreign invoker
   * (`details.event` is a `CommandEvent` / `ToggleEvent` then).
   * `"dismiss"`: the user closed the popover without a part: Escape, Android back, an assistive-
   * technology dismiss gesture, a click outside, a right- or middle-click outside (`event` is its
   * `contextmenu` or `pointerdown`); or script / another top-layer element hid it.
   * `"platform"`: a script asked for the open with `showPopover()` (`event` is the cancelled
   * `beforetoggle`), or the popover was found open on mount (opened before hydration; `event` is
   * `undefined`).
   */
  readonly reason: ChangeReason;
}

/** State of `Popover.Root`, passed to the function forms of `children`. */
export interface PopoverRootState {
  /** Optimistic open state (`false` in JS-free mode). Content rendered from it must not suspend. */
  readonly open: boolean;
  /** An `openChangeAction` dispatched through this Popover is in flight (library mode only). */
  readonly pending: boolean;
}

/**
 * Props of `Popover.Root`.
 *
 * @see https://ui.funstack.work/components/popover
 */
export interface PopoverRootProps {
  /**
   * Controlled open state. `undefined` means uncontrolled (and, with `defaultOpen`
   * and `openChangeAction` also absent, JS-free mode). A controlled Root needs
   * `openChangeAction={setOpen}`, which hears every change, also when the browser closes the popover
   * without asking (development warns when it is missing).
   */
  open?: boolean;
  /**
   * Initial open state in uncontrolled library mode. Opens after hydration, never in the server
   * HTML.
   */
  defaultOpen?: boolean;
  /**
   * The one callback of `open`.
   *
   * **Asked for a request** (`details.kind: "request"`), and awaited: for `true` (the popover opens
   * when it resolves and the content has rendered) and for a `false` the user asked a part for
   * (Trigger, Close: the popover hides when it resolves, with a view transition if `transition` is
   * set; a controlled parent that keeps `open` vetoes it). May be a Server Function. A rejection
   * leaves `open` as it was and is reported to the nearest `ActionErrorProvider`.
   *
   * **Told a fact** (`details.kind: "fact"`, always `false`): the popover was closed without the
   * library closing it (Escape, a click outside, a right- or middle-click outside, Android back,
   * another top-layer element, script `hidePopover()`, a foreign invoker button, lost interest).
   * Called synchronously in the platform's closing `beforetoggle` event (the popover is still
   * shown), outside any Transition, and not awaited: nothing is pending and no view transition
   * runs. Set your state here (`openChangeAction={setOpen}`). On a controlled Root the popover
   * stays closed until a returned promise settles; `details.reject()`, or a parent that keeps
   * `open={true}`, shows it again. It may run inside a React commit: do not call `flushSync`.
   * Nested popovers report innermost first.
   *
   * A `setState` placed after your own `await` is not a Transition update; wrap it in
   * `startTransition` (React limitation).
   */
  openChangeAction?: ChangeAction<boolean, PopoverOpenChangeDetails>;
  /** The parts. The function form receives the optimistic state and must not suspend. */
  children?: StateValue<ReactNode, PopoverRootState>;
}

/**
 * Owns the ids, the mode, the open state and the context. Renders no DOM, so it has no `ref`,
 * `className` or `style`; `pending` is exposed through `children(state)` and the Trigger.
 *
 * Without `open`, `defaultOpen` and `openChangeAction` the Popover runs in **JS-free mode**: the
 * Trigger is a native `popovertarget` invoker and the browser owns everything (an
 * `EventLogProvider` above still logs each open and close, as facts, once hydrated). With any of
 * them it runs in **library mode**: opening and the closes the user asks a part for are requests,
 * transitions through `openChangeAction` (the Trigger shows `data-pending`, content renders from
 * committed state, `showPopover()` / `hidePopover()` run when the change has committed); dismissals
 * are the browser's facts, told to `openChangeAction`.
 *
 * @see https://ui.funstack.work/components/popover
 */
export function PopoverRoot(props: PopoverRootProps) {
  const { open, defaultOpen, openChangeAction, children } = props;
  const root = usePopoverRoot<PopoverOpenChangeDetails>({
    component: "popover",
    part: "Popover.Root",
    open,
    defaultOpen,
    openChangeAction,
    props,
    details: popoverDetails,
  });
  // The Popup names a Title and a Description only while they are mounted (conventions 1.1.1).
  const parts = useTitleDescriptionPresence(root.ids);
  const context = useMemo<PopoverContextValue>(() => ({ ...root, parts }), [root, parts]);

  const state: PopoverRootState = { open: context.optimistic, pending: context.pending };

  return <PopoverContext value={context}>{resolveStateValue(children, state)}</PopoverContext>;
}

PopoverRoot.displayName = "PopoverRoot";
