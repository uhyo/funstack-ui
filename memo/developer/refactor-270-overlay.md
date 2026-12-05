# #270 overlay refactor series

Source: memo/architect/refactor-audit-2.md ranks 1-4 and 6, the user's decisions on #270
(2026-12-05: A plan approved, B1 approved, B2 done as #276). One branch per step, each from the
then-current origin/master, pushed for review before the next. Behaviour-preserving except B1
(step 2). Safety net: memo/developer/refactor-270-tests.md.

## Step 1: `refactor/270-a2`, one nested-popup registry (rank 2)

- `layer-gate.ts`: new private `createNestedRegistry(isShown)` with the queue (`afterShow`,
  `flush`), the registered gates (`adopt` with the amortised prune), `isEmpty` and the three
  walks (`stepOutNested`, `closeNested`, `rejoinNested`). `createLayerGate` and
  `createPanelGate` compose it; their public shapes (`OwnLayerGate`, `PanelGate`) are unchanged.
- Differences that were there and stay: the panel never calls `closeNested` (a panel closes
  nothing of its own; its `stepOut` is a pass-through), so the registry's `closeNested` is used
  by the popup gate only. The panel's layout read before its walk checked
  `queue.size > 0 || nested.size > 0` on the unpruned set; `isEmpty()` reads the same.
- Not done: splitting the panel gate into its own file (optional in the audit). Kept in
  `layer-gate.ts` so design references and imports stay put; easy later if wanted.
