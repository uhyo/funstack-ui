"use client";
import { dataAttr } from "../data-attr.js";
import { pendingAriaDisabled } from "../render-element.js";
import type { DisabledButton } from "../render-element.js";
import type { WhilePending } from "../types.js";
import { useActionTrigger } from "./use-action-trigger.js";
import type { ActionTrigger } from "./use-action-trigger.js";
import { useExclusiveMember } from "./use-exclusive-member.js";

export interface PureTriggerOptions {
  /** The public part name (`"Menu.Item"`), for the error report (conventions 2.4.3). */
  readonly part: string;
  /**
   * The part's `whilePending` prop; `"ignore"` when omitted, on every part (conventions 2.5.1). A
   * closing part without an `action` passes `"run"`: its click is the close, which a promise of an
   * `action` it had a moment ago must not hold back.
   */
  readonly whilePending: WhilePending | undefined;
  /** The part's `action` prop (or the function that stands for it), for the development check. */
  readonly action: unknown;
  /** The overlay's open generation, for a `then` that closes it (`useActionTrigger`). */
  readonly openGeneration?: (() => number) | undefined;
}

export interface PureTrigger extends ActionTrigger {
  /** The resolved `whilePending` is `"ignore"`: a run during an unsettled one starts nothing. */
  readonly ignoring: boolean;
  /** The guard at a click; the click is for a development message (`useExclusiveMember`). */
  readonly ignoresNow: (click?: { readonly currentTarget: Element }) => boolean;
  /**
   * Another trigger of the `ExclusiveActions` around it runs (conventions 2.5.2): the part joins it
   * to `state.disabled` and `data-disabled`, never to native `disabled`. `pendingProps`,
   * `ignoresNow` and `run` have it already.
   */
  readonly blocked: boolean;
  /**
   * For `useOwnerRequest`: the close after the action holds the `ExclusiveActions` too. `undefined`
   * without one.
   */
  readonly hold: (() => () => void) | undefined;
  /**
   * `run`, and `preventDefault()` on the activation when it was ignored, so an ignored click
   * does not navigate, submit or run a command either.
   */
  readonly runActivation: (
    event: { preventDefault(): void },
    work: () => unknown,
    then?: () => void,
    own?: () => void,
  ) => void;
  /**
   * The owned pending keys (conventions 3.6): `aria-disabled` from the part's disabled branch
   * merged with `awaiting && ignoring` (`pendingAriaDisabled`: native `disabled` wins), and
   * `data-pending` from `pending`. Two things: a synchronous action whose content is loading is
   * pending and not ignoring. Both default to this hook's own; a part with another source of
   * pending (`Button`'s form channel, a Close part's owner) passes the merged value.
   */
  readonly pendingProps: (
    disabledProps: DisabledButton["props"],
    pending?: boolean,
    awaiting?: boolean,
  ) => { "aria-disabled": true | undefined; "data-pending": "" | undefined };
}

/**
 * The `whilePending` wiring of a pure trigger (`Button`, `Dialog.Close` / `Popover.Close`,
 * `Menu.Item`, `Toast.Action`; conventions 2.5.1 and 3.6): resolves the default, passes
 * `ignoreWhilePending` to `useActionTrigger`, and renders `aria-disabled` if and only if the part
 * ignores activations now, plus `data-pending`.
 */
export function usePureTrigger(options: PureTriggerOptions): PureTrigger {
  const ignoring = (options.whilePending ?? "ignore") === "ignore";
  const own = useActionTrigger({
    part: options.part,
    consumer: { prop: "action", action: options.action },
    openGeneration: options.openGeneration,
    ignoreWhilePending: ignoring,
  });
  const group = useExclusiveMember(ignoring && options.action !== undefined);
  const ignoresNow: PureTrigger["ignoresNow"] = (click) =>
    own.ignoresNow() || group.blockedNow(click?.currentTarget);
  const run: ActionTrigger["run"] = (work, then, inTransition) =>
    !group.blockedNow() && own.run(() => group.holdWhile(work), then, inTransition);
  const { pending, awaiting } = own;
  return {
    pending,
    awaiting,
    run,
    ignoresNow,
    ignoring,
    blocked: group.blocked,
    hold: group.hold,
    runActivation: (event, work, then, inTransition) => {
      if (!run(work, then, inTransition)) event.preventDefault();
    },
    pendingProps: (disabledProps, shown = pending, waiting = awaiting) => ({
      "aria-disabled": pendingAriaDisabled(disabledProps, (waiting && ignoring) || group.blocked),
      "data-pending": dataAttr(shown),
    }),
  };
}
