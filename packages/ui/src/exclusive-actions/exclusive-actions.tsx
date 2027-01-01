"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { afterScope } from "../internal/action/action-scope.js";
import { ExclusiveContext } from "../internal/exclusive-context.js";
import type { ExclusiveGroup, ExclusiveMember } from "../internal/exclusive-context.js";
import type { StateValue } from "../internal/types.js";
import { resolveStateValue } from "../internal/use-render.js";

/** State of `ExclusiveActions`, passed to the function form of `children`. */
export interface ExclusiveActionsState {
  /** The action of a member is running. */
  readonly pending: boolean;
}

/**
 * Props of `ExclusiveActions`.
 *
 * @see https://ui.funstack.work/components/exclusive-actions
 */
export interface ExclusiveActionsProps {
  /**
   * The buttons, at any depth, among any other content. The function form receives `{ pending }`,
   * for what the group does not disable itself (a Select, a form).
   */
  children?: StateValue<ReactNode, ExclusiveActionsState>;
}

const NO_HOLDERS: readonly ExclusiveMember[] = [];

/**
 * Buttons that must not run together (Approve and Reject): while a promise that the `action` of one
 * returned is unsettled, the others are disabled (conventions 2.5.2). They stay focusable, with
 * `aria-disabled="true"` and `data-disabled`. Members are the `Button`, `Dialog.Close`,
 * `Popover.Close` (and their aliases), `Menu.Item` and `Toast.Action` below it that have an `action`
 * and not `whilePending="run"`, each with its nearest `ExclusiveActions`. Renders no DOM.
 *
 * @see https://ui.funstack.work/components/exclusive-actions
 */
export function ExclusiveActions({ children }: ExclusiveActionsProps) {
  const [holders, setHolders] = useState(NO_HOLDERS);
  const now = useRef(NO_HOLDERS);
  const dialogsAtStart = useRef<readonly Element[]>([]);
  const holdersNow = useCallback(() => now.current, []);
  const hold = useCallback((member: ExclusiveMember) => {
    let held = true;
    now.current = [...now.current, member];
    // Urgent: outside the member's transition, which may be held for another action.
    afterScope(() => setHolders(now.current));
    return () => {
      if (!held) return;
      held = false;
      const left = [...now.current];
      left.splice(left.indexOf(member), 1);
      now.current = left;
      afterScope(() => setHolders(now.current));
    };
  }, []);
  const group = useMemo<ExclusiveGroup>(
    () => ({ holders, holdersNow, hold, dialogsAtStart }),
    [holders, holdersNow, hold],
  );
  return (
    <ExclusiveContext value={group}>
      {resolveStateValue(children, { pending: holders.length > 0 })}
    </ExclusiveContext>
  );
}

ExclusiveActions.displayName = "ExclusiveActions";
