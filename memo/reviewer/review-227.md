# Review: dev/227 (#227 flushSync vs view transitions, #228 Slider next)

Verdict: acceptable with minor fixes (no blocker).

Checked against react-dom 19.3.1 (development build) and BCD:
- uSES store change -> `forceStoreRerender` -> lane 2 (SyncLane). Scheduled through
  `processRootScheduleInMicrotask`, which skips `flushSyncWorkAcrossRoots_impl` unless
  `pendingEffectsStatus` is NONE or PASSIVE. `pendingViewTransition` is set at the same time as
  PENDING_MUTATION_PHASE and cleared in `flushSpawnedWork` before NONE / PASSIVE. The only NONE
  moments in between are inside synchronous flush functions, where no microtask can run. So a
  sync-lane write never reaches `performSyncWorkOnRoot -> flushPendingEffects -> skipTransition`.
  Claim holds.
- RO callbacks run in "update the rendering" before paint, and microtasks run after each
  callback, so the commit lands before paint. Holds.
- `document.activeViewTransition`: Chrome 142, Firefox 147, Safari 26.2 (BCD). That is within the
  "latest stable" policy. Without the property the helper calls `flushSync`, which is the old
  behaviour (no worse). The property stays set through the whole animation, not only while
  preparing, so the guard costs more frames than needed. That cost is documented.
- Ran: the jsdom tests for slider, field, combobox, overlay and use-sync-lane-state (929 pass);
  browser tests for placement, menu, popover, tooltip, slider and combobox in Chromium and Firefox
  (533 pass); typecheck, lint and format:check pass. WebKit was not run locally.

## Findings

1. Minor (test): the menu.browser #227 row ends with `if (subElement.isConnected)` around its
   reset assertion. The reset path is untested whenever the submenu unmounts. Assert one
   definite outcome.
2. Minor (test): the jsdom row "a write in a view transition is the same sync-lane write" cannot
   fail: the subscribed path never reads `activeViewTransition`. Drop it, or turn it into an
   assertion that the commit lands in a microtask.
3. Minor (test): no row shows which branch of the fallback ran in
   use-resolved-placement.browser row 3. It passes either way. If it is meant to cover the
   guard, add a spy on `activeViewTransition` or on the fallback.
4. Nit (docs): in TransitionsPage, the "never makes React skip ..." bullet goes on to name an
   exception. Reword it as "only one place can: ...".
5. Nit: the reflowed doc comment in use-resolved-placement.ts (around line 41) has an overlong
   line.
6. Note: the Combobox exception is justified. `commitText` is a transition or optimistic
   update, and the implicit submission reads the hidden input in the keydown task, so the
   guarded helper would submit a stale value. Data correctness outranks the animation.

## #228

- The types are right. `SliderActionValue` is distributive (union -> `number | number[]`).
  `(next: readonly number[])` and `(next: number[])` are both accepted, by parameter
  bivariance/contravariance; type rows cover them. A conditional in the action position does
  not take part in inferring `T`.
- Memoisation: `useMemo` keyed on the consumer's action, so the wrapper is stable whenever the
  consumer's action is stable. `undefined` is kept, so "no step action" semantics are unchanged.
  It matches MultiSelect and Combobox (`string[]`).
- The docs (props table, paging row, design 3.1/7) agree with the code. The browser paging row
  checks the arithmetic of the neighbour-limited range in both engines.
