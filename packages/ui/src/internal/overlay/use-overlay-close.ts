"use client";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { dataAttr } from "../data-attr.js";
import { cancelKeyRepeat } from "../key-repeat.js";
import type {
  Action,
  Rejectable,
  ActionDetails,
  RenderProp,
  StateValue,
  WhilePending,
} from "../types.js";
import { useElementCheck } from "../use-element-check.js";
import { usePureTrigger } from "../action/use-pure-trigger.js";
import { callAction } from "../action/call-action.js";
import { useOwnerRequest } from "../action/use-owner-request.js";
import { availability, disabledButton, rendersButton, useButtonRender } from "../use-render.js";
import type { DataAttributes } from "../use-render.js";

const isDev = process.env.NODE_ENV !== "production";

/** The state of Popover.Close and Dialog.Close. */
export interface OverlayCloseState {
  /**
   * From the click until the close this part asked for has committed: the `action` in flight,
   * then the Root's close (an awaited `openChangeAction(false)`, an async action an awaited close
   * is entangled with, or the deferred render of an urgent close), with or without `action`
   * (conventions 4.3).
   */
  readonly pending: boolean;
  readonly disabled: boolean;
}

export interface OverlayCloseOptions<Details extends ActionDetails> {
  /** Public name of the part (`"Popover.Close"`). */
  readonly part: string;
  /** What the part closes, for the development warning (`"popover"`). */
  readonly noun: string;
  readonly isLibrary: boolean;
  /** The popup's id (`commandfor`) and the native command. */
  readonly popupId: string;
  readonly command: "hide-popover" | "request-close";
  readonly openGeneration: () => number;
  /** The Root's `pending`: shown for a close this part requested without an `action` (4.3). */
  readonly ownerPending: boolean;
  readonly action: Action<[details: Details & Rejectable]> | undefined;
  /**
   * The part's `whilePending` prop; `"ignore"` when omitted, and `"run"` whatever it says
   * without `action` (conventions 2.5.1).
   */
  readonly whilePending: WhilePending | undefined;
  /** The `action`'s details, built at the click. */
  readonly details: (event: Event) => Details;
  /** The close after the action (or at once without one): through the Root, or natively. */
  readonly close: (event: Event) => void;
  /** Owned keys after `command` (Dialog.Close's `value`). */
  readonly ownProps?: ComponentPropsWithRef<"button">;
  readonly disabled: boolean;
  readonly className: StateValue<string | undefined, OverlayCloseState> | undefined;
  readonly style: StateValue<CSSProperties | undefined, OverlayCloseState> | undefined;
  readonly children: StateValue<ReactNode, OverlayCloseState> | undefined;
  readonly render: RenderProp<ComponentPropsWithRef<"button">, OverlayCloseState> | undefined;
  readonly rest: Omit<ComponentPropsWithRef<"button">, "className" | "style" | "children">;
}

/**
 * The Close part of a popover-like or dialog overlay (design/components/popover.md 3.4,
 * dialog.md 3.4): `<button type="button" commandfor command>` without `action`, a plain
 * `<button type="button">` with one (#182). In JS-free mode without `action`
 * the browser runs the command. Otherwise the click is cancelled, refused while disabled, and
 * `close` runs, after the `action` when there is one (after its `await`, outside the part's own
 * transition scope), and the part is pending until that close has committed (conventions 4.3).
 * Without `action` the part opens no transition: the close is requested synchronously in the
 * click, outside any transition scope, so a Root on the urgent path closes in that event
 * (conventions 2.3); the part shows the Root's `pending` for it, and a second click requests it
 * again (`whilePending` resolves to `"run"`: no pending `aria-disabled`). With one, a second
 * click meanwhile starts nothing (`whilePending`, default `"ignore"`) or runs the action again
 * (`"run"`; the close happens once, after the last run and only if the latest one resolved),
 * and a close whose open was superseded by a newer one (dismissed and re-opened meanwhile) is
 * dropped (the open-generation guard).
 */
export function useOverlayClose<Details extends ActionDetails>(
  options: OverlayCloseOptions<Details>,
): ReactNode {
  const { part, noun, isLibrary, popupId, command, action, render } = options;
  // A Close with `action` is no native invoker (#182, alert-dialog.md 3.2): before hydration a
  // click would close the popup without running the action. It renders a plain button, and the
  // click handler is the only thing that closes it.
  const nativeCommand = action === undefined;
  // Without `action` there is no run of its own to guard: `"run"` (conventions 2.5.1).
  const trigger = usePureTrigger({
    part,
    action,
    whilePending: action === undefined ? "run" : options.whilePending,
    openGeneration: options.openGeneration,
  });
  const request = useOwnerRequest(options.ownerPending, trigger.hold);
  const pending = trigger.pending || request.pending;
  const installClick = isLibrary || action !== undefined;
  // Its prop, its `render` element's `disabled` or an outer part (conventions 3.6.2).
  const avail = availability(options.rest, render, { disabled: options.disabled });
  // Not natively: a part that its group blocks keeps the focus (conventions 2.5.2).
  const disabled = avail.disabled || trigger.blocked;
  // JS-free mode without `action` is the browser's command, which only native `disabled` stops.
  const disabledProps = disabledButton(render, avail, { handlesClick: installClick });

  const ref = useElementCheck(
    isDev &&
      ((element) =>
        !installClick && element.tagName !== "BUTTON"
          ? `${part}: rendered a <${element.tagName.toLowerCase()}> in JS-free mode without ` +
            `\`action\`. Only a <button> runs \`command="${command}"\`; this element will not ` +
            `close the ${noun}.`
          : null),
    [installClick],
  );

  // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
  const onClick = (event: MouseEvent<HTMLElement>) => {
    // Cancelling the click cancels the command.
    event.preventDefault();
    const native = event.nativeEvent;
    if (action === undefined) {
      // No transition of the part's own (conventions 4.3): the request is made synchronously in
      // the click, outside any transition scope, so the synchronous prefix of `openChangeAction`
      // runs during the event dispatch (2.3 item 3) and an urgent-path close is not held by an
      // action pending elsewhere. The part shows the Root's `pending` for it.
      request.requested();
      options.close(native);
      return;
    }
    const details = options.details(native);
    // An ignored run needs no extra cancel: the click is already cancelled above.
    trigger.run(
      () => callAction(part, details, action),
      () => {
        request.requested();
        options.close(native);
      },
    );
  };

  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    // Owned: a render element must not re-enable a disabled Close.
    disabled: disabledProps.props.disabled,
    // Only on a button (or a component, assumed to render one): another element is no invoker.
    // Not rendered with `action` (above).
    commandfor:
      nativeCommand && disabledProps.invoker && rendersButton(render) ? popupId : undefined,
    command: nativeCommand && disabledProps.invoker && rendersButton(render) ? command : undefined,
    ...options.ownProps,
    ...(installClick && { onClick, onKeyDown: cancelKeyRepeat }),
    // `aria-disabled` when ignoring, while the own action's promise is unsettled and while the
    // close after it waits: a Close that will not act is unavailable to AT; one that runs again,
    // or that has no `action`, is not; native `disabled` wins. Owned, so an idle Close removes a
    // render element's own.
    ...trigger.pendingProps(disabledProps.props, pending, trigger.awaiting || request.pending),
    "data-disabled": dataAttr(disabled),
  };

  return useButtonRender<ComponentPropsWithRef<"button">, OverlayCloseState>({
    defaultElement: "button",
    render,
    state: { pending, disabled },
    className: options.className,
    style: options.style,
    children: options.children,
    props: options.rest,
    libraryProps,
    ref,
    unavailable: avail.unavailable,
    // Ignoring while its own promise or the close after it is unsettled (conventions 2.5.1, 3.6.2).
    ignoresNow: trigger.ignoring
      ? (click) => trigger.ignoresNow(click) || request.isPending()
      : undefined,
  });
}
