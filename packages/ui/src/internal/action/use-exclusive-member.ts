"use client";
import { use, useCallback, useState } from "react";
import { ExclusiveContext } from "../exclusive-context.js";
import type { ExclusiveMember } from "../exclusive-context.js";
import { isThenable } from "./is-thenable.js";

export interface ExclusiveMembership {
  /** Another member of the group runs: this one renders as disabled, and stays focusable. */
  readonly blocked: boolean;
  /** `blocked` now, read at the click. */
  readonly blockedNow: () => boolean;
  /** Holds the group until the returned function is called. `undefined` for a part that is no member. */
  readonly hold: (() => () => void) | undefined;
  /** Holds the group while `result` is an unsettled promise; returns `result`. */
  readonly holdWhile: (result: unknown) => unknown;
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
    blockedNow: () => group !== null && byOther(group.holdersNow()),
    hold: group === null ? undefined : hold,
    holdWhile: (result) => {
      if (group !== null && isThenable(result)) {
        const release = group.hold(self);
        result.then(release, release);
      }
      return result;
    },
  };
}
