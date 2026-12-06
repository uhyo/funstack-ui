# #282 `onOpenChangeRequest` (dev/282, continues docs/282)

- One call site in `use-overlay-root.ts`: `send` (before `nextOpenGeneration` / `onDispatch` / `dispatch`) and the 3.9.14 branch of `requestClose` (inside the `isShown` check, before `recordCloseIntent`). Dropped open: no call.
- `attachReject` mutates the details built by `createActionDetails` (fills its slot), so the handler needs a copy: `handlerDetails()` in `internal/action/action-details.ts`. Mutation check: passing `built` fails the "only the action's details have reject" row in every owner.
- Hook option is optional (`use-popover-hooks.test.tsx` calls the hook directly without it).
- Shared rows: `src/__tests__/overlay-open-change-request-suite.tsx`, called at the end of `describeOverlayOpenState` (circular import with the suite is fine: used at call time). Harness: `request` prop, `"request-only"` mode.
- HoverCard is not on the shared suite (no Trigger click); its rows are in `hover-card.test.tsx`.
- Docs: `OPEN_ACTION_WAITS` + `openChangeRequestProp()` in `packages/docs/src/pages/shared-props.ts`; `#request-handlers` section on the Action props page.
- Follow-up (not here): request handlers for the non-overlay change/commit actions (plan "Follow-up").
- Review follow-ups on dev/282b: outside-transition row (setState in the handler renders while an unrelated action is pending; kills the startTransition mutation), `isOpen()` inside the handler in the 3.9.14 row (kills the after-hide mutation). Both mutations checked locally (6 and 4 failures).
- 2026-12-06: withdrawn before beta.13 (user decision; logging moves to #288). `dev/282-revert`: reverted 3e54bfb6 (-m 1) and 8768f56f (-m 2: its second parent is the master side, so -m 2 takes out all of dev/282, which equals reverting 055a3f00; reverting both would double-revert). Kept: CHANGELOG #282 entries, architect memos, this memo, the 282b wording fixes that hold alone. Renumbered #281's 3.9.18 to 3.9.17.
