"use client";
import { use, useCallback, useState } from "react";
import { adviseOnce } from "../dev-warn.js";
import { ExclusiveContext } from "../exclusive-context.js";
import type { ExclusiveMember } from "../exclusive-context.js";
import { isThenable } from "./is-thenable.js";

const isDev = process.env.NODE_ENV !== "production";

export interface ExclusiveMembership {
  /** Another member of the group runs: this one renders as disabled, and stays focusable. */
  readonly blocked: boolean;
  /** `blocked` now, read at the click. With the element that was clicked, may log advice. */
  readonly blockedNow: (clicked?: Element) => boolean;
  /** Holds the group until the returned function is called. `undefined` for a part that is no member. */
  readonly hold: (() => () => void) | undefined;
  /** Calls `work` and holds the group while the promise it returned is unsettled. */
  readonly holdWhile: (work: () => unknown) => unknown;
}

/**
 * A pure trigger as a member of the nearest `ExclusiveActions` (conventions 2.5.2): the group is
 * held by the promise, so a member that unmounts while it runs still releases it. `member` is
 * `false` for a part that ignores nothing (`whilePending="run"`, or no `action` of its own).
 */
export function useExclusiveMember(member: boolean): ExclusiveMembership {
  const context = use(ExclusiveContext);
  const group = member ? context : null;
  const [self] = useState<ExclusiveMember>(() => ({}));
  const byOther = (holders: readonly ExclusiveMember[]): boolean =>
    holders.some((holder) => holder !== self);
  const holdGroup = group?.hold;
  const hold = useCallback(() => holdGroup?.(self) ?? (() => {}), [holdGroup, self]);
  return {
    blocked: group !== null && byOther(group.holders),
    blockedNow: (clicked) => {
      if (group === null || !byOther(group.holdersNow())) return false;
      // The running action may wait for this very dialog: nothing on the screen would say why the
      // button is dead. A dialog opened meanwhile for another reason gets the advice too.
      const dialog = isDev ? clicked?.closest("dialog") : null;
      if (dialog && !group.dialogsAtStart.current.includes(dialog)) {
        adviseOnce(
          "exclusive-actions-dialog",
          "This button is blocked because another action of the same ExclusiveActions is running. " +
            "If that action waits for this dialog, put an ExclusiveActions of its own around the dialog.",
        );
      }
      return true;
    },
    hold: group === null ? undefined : hold,
    holdWhile: (work) => {
      // Before the call: the action itself may open the dialog.
      if (isDev && group !== null) {
        group.dialogsAtStart.current = [...document.querySelectorAll("dialog[open]")];
      }
      const result = work();
      if (group !== null && isThenable(result)) {
        const release = group.hold(self);
        result.then(release, release);
      }
      return result;
    },
  };
}
