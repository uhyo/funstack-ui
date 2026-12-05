# Review of refactor/270-a2 (head 6a5fa8e3): `createNestedRegistry`

Reviewed 2026-12-05 against `memo/developer/refactor-270-overlay.md` and the architect audit
rank 2. One source file: `internal/overlay/layer-gate.ts`.

## Verdict

**Merge.** It is a pure extraction: the moved code is character-for-character the old code,
both gates feed it their own `isShown`, `isEmpty` is the exact negation of the old check, and it
merges cleanly onto master with master's citation edits intact. One pre-existing coverage gap
(not introduced here) noted for the record.

## Behaviour

- **Queue.** `afterShow` (a fresh wrapper per call) and `flush` (snapshot, clear, run in
  insertion order; nothing while `isShown()` is false) are the old bodies. Each gate passes its
  own `isShown` closure, created before `createNestedRegistry` is called:
  - the popup gate's reads `popupRef.current ?? seen` and the driver;
  - the panel gate's reads the mutable `element` / `outer`, a closure, so later `setElement` /
    `setOuter` calls are seen as before.
- **Walks.** `stepOutNested`, `closeNested` and `rejoinNested` are the old loops over `live()`
  in registration order, and prune at the same moments (each walk calls `live()`). The panel
  gate gains a `closeNested` it never calls, which is harmless.
- **Prune timing.** `adopt` keeps the same amortised prune (`nested.size >= pruneAt`, then
  `pruneAt = max(PRUNE_MIN, 2 × size)`), with one counter per gate as before.
- **`isEmpty`.** `queue.size === 0 && nested.size === 0` is the exact negation of `queue.size > 0
  || nested.size > 0`, on the raw, unpruned `nested` set, as before. It is read at the same
  point in the panel's `rejoin`, before `flush`.
- No leftover reference to the removed locals (tsc passes). `createPanelGate` and
  `createLayerGate` expose the same members.

## Merge onto master

Base 8e86a59a. `layer-gate.ts` is the only file changed on both sides
(docs/270-nested-popups-2's citation edits) and auto-merges. I checked the merged file: every
line master added since the base is present, and none of the lines master removed survives.
That matters here because code moved: an edit inside a moved block would have been lost
silently. On the scratch merge:
- tsc, lint (design refs, layering), format: clean.
- jsdom overlay, collapsible, accordion, tabs: 753 pass.
- Browser (Chromium + Firefox) overlay, collapsible, accordion, tabs, popover, menu, dialog:
  1939 pass.

## Mutations (scratch, on the merged tree)

| Mutation | Result |
|---|---|
| LG1 `stepOut` without `stepOutNested(popoversOnly)` | 5 rows fail (step-out-branches) |
| LG2 `popoversOnly` filter off | 2 fail |
| registry `flush` without the `isShown()` guard | 2 jsdom unit rows fail |
| registry `rejoinNested` body removed | 1 fail (the shown-middle-dialog row) |
| registry `isEmpty` always `true` (= LG10, no forced layout) | 14 fail, Chromium dialog-in-panel rows (matches the audit's LG10 count) |
| registry `closeNested` without the `else layer.stepOut(false)` | **survives** jsdom overlay (294) and Chromium overlay + dialog + panels (726) |

The last one is pre-existing: the branch moved the code unchanged. It is the closing walk over
a nested layer that has no `closeWithLayer` (a panel gate, or a JS-free Popup's layer inside a
closing layer). Worth a row in the #270 safety net before anyone reshapes the walks (for
example a JS-free Popover inside a library Popover closed by state, or a Collapsible panel with
a popup inside a closing Menu or Popover). Not a blocker for this branch.
