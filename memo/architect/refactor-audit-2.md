# Refactoring audit 2 of `packages/ui/src` (#270)

Date: 2026-12-05, at `55009546` (0.1.0-beta.11). Read-only: no library code was changed.
Follows `refactor-audit.md` (#157, 2026-11-24). Items done there are not repeated.

Method: `git log --since=2026-11-24 --numstat` for what grew; full reads of
`internal/overlay/layer-gate.ts`, `use-apply-open-state.ts`, `use-popover-popup.ts`,
`use-overlay-root.ts`, `overlay-show.ts`, `dialog/dialog-popup.tsx`,
`internal/form/use-field-control.ts`, `validity.ts`, `field/field-root.tsx`; every call site of
`hideLayer`, `isSteppedOut`, `closesWhenHidden`, raw `hidePopover()` / `close()`; a local
exact-line clone scan (runs of 6 or more equal code lines, comments and imports dropped: 141
pairs, about 1,000 lines) and an export-reference scan over non-test source. The Combobox,
MultiSelect, OTPField, HoverCard and NavigationMenu roots were read by outline and by the clone
sites only. Nothing was run; every "may misbehave" below is an inference to confirm with a
failing test first.

## 0. Summary

What #157 fixed has held: one state hook, one pure-trigger helper, one step / commit core, one
apply effect, one flags object, `internal/` in layers with a lint check, design docs with a
changelog and a dead-reference check. No dead module and no unreferenced export was found.
The three category B items of #157 are done (Accordion order, `disabled` on the Toast parts,
`Form.Root` rejections).

What grew since is almost all in one place: **the nested-popup rules of #247, #258, #259 and
#263** (show order, step out, closes with its layer, closes when hidden, coming back quietly,
panels, boundaries, JS-free). They landed as four successive layers on the shared apply effect,
and the code shows it:

1. **One concept, four spellings.** "This popup closes instead of stepping out" is
   `closesWithLayer` + `closesWhenHidden: boolean | "interest"` (popup hook options),
   `closes: { partOfLayer, whenHidden, hide, report }` (apply effect options),
   `closeWithLayer` + `partOfLayer` + `closesWhenHidden` (gate driver), `closeWithLayer(direct)`
   (nested layer), with a `direct` argument and a derived `self` flag on top.
2. **The step-out state is kept twice**: `link.current.{ open, returning, connected }` in the
   apply effect and `{ open, stepped }` in the gate, written side by side in six places.
3. **"Show without moving focus" has three sources and borrows a fourth name**: a refused fact,
   a quiet return (`showNow` calls `flags.markFact()` to get it), `quietShow` (HoverCard); the
   parameter is still called `refused`.
4. **The fact hide is restated per component**: "shown: record the cause, `hideLayer`; else if
   intended and not stepped out: request the close" exists in ten places with small unexplained
   differences (section 2, B1 and B2).
5. **Combobox and MultiSelect** share hooks but still duplicate the glue around them;
   `combobox-root.tsx` is 1,466 lines (831 at the last audit).
6. **The spec of the mechanism lives in a Popover component document**: `popover.md` 2.5 is 277
   lines of bullets nested four deep and is cited by Dialog, Menu, HoverCard, NavigationMenu,
   Accordion, Collapsible and Tabs by quoted bullet titles.

Controls and forms are in good shape; the candidates there are small.

## 1. Rule map (what changed since #157)

Legend as in the first audit: **central**, **duplicated**, **variant** (*intentional* when a
comment or design doc states the difference, *accidental* otherwise).

### 1.1 Overlays and open state

| # | Behaviour | Where | Status |
| --- | --- | --- | --- |
| 1 | Root: mode, ids, intents, generation, `requestOpen` / `requestClose` / `notifyClosed`, `latestIntent` (3.9.15), fact-only Root (3.9.14) | `internal/overlay/use-overlay-root.ts` (572) | **Central.** Value grouped into four interfaces since #157. `popupsInStepOne` (#257) sits in "refs" although it is a counter. |
| 2 | Apply effect: show, hide, wait, queue behind the enclosing layer, step out, closing walk, `rejoin`, boundary check, JS-free hide | `internal/overlay/use-apply-open-state.ts` (402, of which about 170 are comments) | **Central but overloaded.** One layout effect and one microtask check carry nine decisions; the conditions (`settled()`, `shown`, `closedByStepOut`, `awaitingClose`, `outer.isShown()`, `returning`) are re-read in three closures (`the effect`, the `afterShow` entry, the `rejoin`). No pure decision function, so the rule is only testable through browsers. |
| 3 | Layer gate: registry of nested popups, show queue, step out, closing walk, quiet flags | `internal/overlay/layer-gate.ts` (540) | **Central**, with internal duplication: `createLayerGate` and `createPanelGate` each have `queue`, `nested`, `live()`, `pruneAt`, `afterShow`, `adopt`, `flush`, `rejoinNested`, `stepOutNested` (about 45 lines twice). |
| 4 | "Closes instead of stepping out" (#259 submenu, #263 focus- or interest-held popups) | options of `usePopoverPopup`, `closes` of `useApplyOpenState`, three members of `LayerDriver`, `NestedLayer.closeWithLayer(direct)`, `closeWith(direct)` + `self` in the gate, `closedByStepOut` in the effect | **One rule, four vocabularies** (summary item 1). The kinds are three: *returns*, *closes with its layer* (submenu), *closes when hidden* (always, or while an interest open). `partOfLayer` only decides who performs the hide when the layer's own `hidePopover()` would do it. Dialog passes none of it: a dialog always returns. |
| 5 | Step-out bookkeeping | `link.current` in `use-apply-open-state.ts:142`; `stepped`, `open` in `layer-gate.ts:209-212` | **Duplicated state.** `gate.setOpen(ctx.deferred)` and `shared.open = ctx.deferred` are written together; `shared.returning = false` and `gate.shown()` likewise (lines 207-209, 281-282). `link.open` differs from the gate's only by being cleared when a walk reported the close. |
| 6 | Show without moving focus | `flags.markFact()` / `takeRefusedFact()` (`overlay-show.ts`), `quiet` in `showNow`, `gate.quietly` / `showingQuietly` / `returnsQuietly`, `quietShow` option, `showWithFocus({ refused })`, `reshow()`'s `layer.quietly(true, …)` | **Variant by accretion.** `refusedFact` now means "the next show is quiet" for three causes. Dialog reads it and drops it when modal: **intentional**. |
| 7 | Library echo of a step out | Popover: `flags.markLibraryClose()` then `endClose()` (`use-popover-popup.ts:314-327`), with a stated hole (an unheard `toggle` leaves the marker for the next one). Dialog: the `close` event itself is tagged (`dialog-popup.tsx:147-183`), because the marker could be left behind. | **Variant, intentional** (`toggle` coalesces, `close` does not), but only the Dialog side says why the other cannot use its mechanism. |
| 8 | Reporting a fact | `handleHidden` (`use-popover-popup.ts:418-445`), `closes.report` (356-360), `handleClose` (`dialog-popup.tsx:462-486`) | **Duplicated**: `markFact()`, `takeCloseIntent()`, `notifyClosed(intent?.event ?? event, intent?.reason ?? "dismiss")` three times. The popover one distinguishes "intent recorded with `event: undefined`" from "no intent"; `closes.report` and Dialog do not: **accidental**. |
| 9 | Popup listeners | Popover: callback ref + `useLatest` handlers. Dialog: `useState` copy of the element + `useEffect` + `useEffectEvent` (`dialog-popup.tsx:284,554-582`), JS-free `autofocus` in an effect (400-406) | **Variant, accidental.** Rows 9 and 29 of the first audit, not done in #157. Dialog's listeners attach a render after the element. The `mounted` ref for the #159 replay is written twice (one with `[mounted]`, one with `[]`). |
| 10 | The fact hide a component performs (focus left, lost interest, Tab-out, a Menubar switch, Escape of a HoverCard, 3.9.14) | `use-overlay-root.ts:283`, `use-interest-dismiss.ts:72-90`, `menu-popup.tsx:369-375`, `menu-outside.ts:57-59`, `menu-gestures.ts:100-106`, `menubar.tsx:80-93`, `navigation-menu-item.tsx:130-147`, `hover-card/use-hover-card-interest.ts:153-185`, `combobox-root.tsx:1061-1068`, `multi-select-root.tsx:436-444` | **Restated ten times**, all through `hideLayer` (good). They differ in three ways, none stated as wanted: whether a cause is recorded (B1), what the "open still pending" branch checks (B2), and whether there is such a branch at all. |
| 11 | Raw `hidePopover()` outside `hideLayer` | `popover-close.tsx:147`, `navigation-menu-link.tsx:55` (both JS-free mode only), Tooltip, Toast.Viewport | **Intentional**: a JS-free container gives no layer (3.9.16 "Not covered"); Tooltip and the Viewport register on none. |
| 12 | Panels as layers | `usePanelLayer` + `DETAILS_PANEL` / `UNTIL_FOUND_PANEL`, called by `accordion-panel.tsx`, `collapsible-panel.tsx`, `tabs-panel.tsx` | **Central.** |
| 13 | Two-step mount (#257) | `useTwoStepMount` in `overlay-popup.tsx`; `popupsInStepOne` | **Central.** |
| 14 | Escape handled in JS, close-watcher grouping (#260) | `internal/escape-key.ts` (231) | **Central.** Not read in full. |

### 1.2 Controls and commit actions

| # | Behaviour | Where | Status |
| --- | --- | --- | --- |
| 15 | Transition owners | `useControllableAction`, `useActionTrigger`, `Form.Root` (now with `reportDropped` and `useConnected`), and `button.tsx:295` (a bare `startTransition` for the instance type) | **Central.** |
| 16 | Step / commit | `internal/action/use-step-commit.ts` (Slider, NumberField) | **Central** since #157. OTPField uses `useActionTrigger` directly for its one channel: fine. |
| 17 | Set-valued selection | `use-multiple-selection.ts` (Combobox `multiple`, MultiSelect), `useValueSet` (ToggleGroup, Accordion, CheckboxGroup) | **Central**, two families on purpose (pick order vs document order). |
| 18 | Listbox glue of Combobox and MultiSelect | label cache state + `learn…Labels` (`combobox-root.tsx:604-616`, `multi-select-root.tsx:288-300`, 13 equal lines), the `useOptionRegistry` destructuring (9 names twice), `usePartPresence(popover.deferred)` for the List, `closeForReadOnly` + its layout effect, the focus-leave hide (row 10), the context tail, the Option part body (`combobox-option.tsx:123-170` / `multi-select-option.tsx:119-165`), the Popup's hook options | **Duplicated glue** around shared hooks. |
| 19 | Combobox single vs multiple | `combobox-root.tsx`: both modes inline (`multiple ? … : …` at the selection, the registry callback, the form value, the chips, accept / clear) | **One file, two components.** 1,466 lines, about 400 of them props documentation. The chip registry (942-1040) and the announcements (858-896) share only refs with the rest. |
| 20 | `details.valid` for a native element | `nextValidity(el === null || nativeValid(el), null)` in `use-checkable-input.ts:118`, `radio-group-root.tsx:247`, `text-field.tsx:260`, `select-root.tsx:247`, `number-field-root.tsx:463,576` | **Restated** six times; trivial. |

### 1.3 Forms and validity

| # | Behaviour | Where | Status |
| --- | --- | --- | --- |
| 21 | Field contract, "own or the Field's", owned ARIA | `use-field-control.ts`, `field-context.ts` | **Central.** |
| 22 | Custom-validity slot, mirror, `:user-invalid`, server errors | `field/field-root.tsx` (662), `use-server-error-visibility.ts` | **Central.** Inside it, "which element holds validity" (`registration.validityElement?.() ?? validityElementOf(registration.element)`) is written at 304-305, 480 and 560, and "the form's data, patched, then `validate(value, formData)`" in `writeSlot` (309-314) and `validateNext` (561-566). |
| 23 | Validity on a second element | NumberField (hidden number input, message mirrored to the visible one in `number-field-root.tsx:423` and again by the Field in `field-root.tsx:330-336`), MultiSelect (hidden `<select>`, `validityElement` only while `required`), Combobox (`required` on the Input while the selection is empty, `requiredRef`) | **Three variants, each documented** in its component doc. The double mirror of NumberField is stated in a comment ("the control writes the same derived value"). No candidate; listed so nobody unifies them by accident. |
| 24 | Reset | `useFormReset`, `useResetTarget`, `useNativeGroupReconciliation` | **Central.** |
| 25 | jsdom `:user-invalid` (#268) | `supportsUserInvalid()` in `validity.ts` | **Central**; in flux, do not touch in this wave. |

### 1.4 Dead code and exports

- No unreferenced export. 24 exported values and 118 exported types are used only in their own
  file. Carried over from #157 and still there: `findOption`, `readResetValue`,
  `applySelection`, `MENU_POINT_TOUCH_GAP`, `useStepButton`. New: the `SWIPE_*` constants and
  helpers of `drawer-swipe.ts` and `swipe-arithmetic.ts`, `cssPropertyName` / `cssValue` /
  `importantDeclarations`, `ANCHOR_SIDES` / `ANCHOR_ALIGNS`, `rootPartOf`, `hasAnyError`.
- 14 hand-rolled `warned = useRef(false)` sites remain outside the helpers. Most warn from a
  registration callback or a handler, where `useDevWarning` does not fit; `field-root.tsx:212`,
  `slider-root.tsx:659`, `otp-field-root.tsx:657`, `avatar-root.tsx:68` and
  `field-control.tsx:182` were not checked one by one.

### 1.5 Files that grew

| File | Lines | Since #157 |
| --- | --- | --- |
| `combobox/combobox-root.tsx` | 1,466 | +635 (`multiple`, chips, label cache #239) |
| `slider/slider-root.tsx` | 954 | +82 after the step / commit extraction; about 60 lines are the context memo written twice (value and dependency list) |
| `number-field/number-field-root.tsx` | 894 | +112 |
| `otp-field/otp-field-root.tsx` | 763 | new; sectioned, one concern per banner |
| `field/field-root.tsx` | 662 | +230 (read-only, part presence, outside validity element) |
| `dialog/dialog-popup.tsx` | 653 | dismissal moved out, step-out tagging moved in |
| `internal/overlay/use-popover-popup.ts` | 610 | +128 (interest, `closes`, `allowOpen`, `quietShow`, `onRoutedOpen`, `beforeInterestHide`, `elements`): 12 options, 7 of them for one caller each |
| `internal/overlay/layer-gate.ts` | 540 | new |

## 2. Candidates

**A** internal, behaviour-preserving. **B** aligns behaviour across components (needs the
user's OK). **C** public API change (needs the user's OK). Size: S under half a day, M one to
two days, L more. Ranked by benefit over risk. #269 (Popover interest flag after a refused
close) is being fixed now in `use-interest-dismiss.ts` / `use-popover-popup.ts`; ranks 1, 3 and
4 touch the same files and should start after it lands.

### Rank 1. One helper for the fact hide a component performs (A, S)

- Files: the ten sites of rule map row 10; new function next to `hideLayer` or on the Root value.
- What: `dismissShown(root, cause?)` ("if shown: record the cause when one is given, then
  `hideLayer`; returns whether it hid") and `closePendingOpen(root, popup, event)` ("intended,
  not `hiddenBeforeToggle()`, not stepped out: request or supersede"). Each site keeps exactly
  the checks it has today, passed as arguments, so nothing observable changes; the differences
  become visible at the call site instead of in the shape of an `if`.
- Benefit: #259 had to add `!isSteppedOut(popup)` in four files and #263 will not be the last
  rule about "an open that is not shown". Prepares B1 and B2 as one-line changes.
- Risk: low. Protection: `fact-hide-step-out.browser.test.tsx` (10 rows),
  `overlay-open-state-suite.tsx`, the per-component focus-leave rows.

### Rank 2. One registry for `createLayerGate` and `createPanelGate` (A, S)

- Files: `internal/overlay/layer-gate.ts`.
- What: `createNestedRegistry()` returning `{ adopt, afterShow, flush(isShown), live,
  stepOutNested, rejoinNested, closeNested }` with the pruning inside; both gates compose it.
  Optionally split the file: `layer-gate.ts` (types, popup gate, `hideLayer`, `isSteppedOut`)
  and `panel-layer.ts` (`createPanelGate`, the two kinds, `usePanelLayer`).
- Benefit: about 45 duplicated lines gone; the amortised prune (review of #258) exists once.
- Risk: low. Protection: `layer-gate.test.tsx` (31 rows, jsdom), `panel-layer.browser.test.tsx`.

### Rank 3. One name for "what this popup does when hidden" (A, M)

- Files: `layer-gate.ts`, `use-apply-open-state.ts`, `use-popover-popup.ts`, the six Popups that
  pass `closesWhenHidden` / `closesWithLayer` (Menu, Combobox, MultiSelect, HoverCard,
  NavigationMenu, Popover).
- What: one option through all four levels, read when the hide is asked:
  `whenHidden: () => "returns" | "closes" | "closes-with-layer"` (Menu's submenu:
  `"closes-with-layer"`; Popover: `interest.isInterestOpen() ? "closes" : "returns"`). The gate
  driver gets `close(element, shown, byWalk)` and loses `partOfLayer` and `closesWhenHidden`;
  `closeWith(direct)` / `self` become one function with the three cases written out; the
  `closes` object of the apply effect keeps only `hide` and `report`.
- Benefit: the classification of conventions 3.9.16 ("Which popups come back") becomes one
  value per component, greppable, instead of two booleans and a string union translated three
  times. The next popup kind is classified in one line.
- Risk: medium. `direct` carries a real distinction (who performs the hide and who reports
  when listeners are detached) that must survive as `byWalk`. Protection:
  `closes-when-hidden.browser.test.tsx`, `nested-layer-close`, `container-step-out`,
  `boundary-step-out`, `menu/submenu-close.browser.test.tsx`, on three engines. Do it in two
  commits: rename through the levels first (types only), then fold `closeWith`.

### Rank 4. Step-out state in the gate only; "quiet" named as such (A, S to M)

- Files: `use-apply-open-state.ts`, `layer-gate.ts`, `overlay-show.ts`, `use-popover-popup.ts`,
  `dialog-popup.tsx`.
- What: (a) move `open`, `returning` and `connected` of `link.current` into the gate
  (`gate.commit(open)`, `gate.reported()`, `gate.returning()`), so `stepped`, `open` and
  `returning` have one owner and the paired writes disappear. (b) Rename the flag and the
  parameter: `refusedFact` → `quietNextShow` (`markQuiet()`, `takeQuiet()`, `factAdopted()`
  stays), `showWithFocus({ quiet })`; `showNow` stops calling `markFact()` to mean something
  else. No logic change.
- Benefit: the answer to "why does this show move no focus" is one flag with three documented
  writers. Removes the easiest place to forget one of two writes (the review of #259, S1, was
  exactly that).
- Risk: low for (b), medium for (a). Protection: `overlay-show.test.ts` (13),
  `layer-gate.test.tsx`, the browser rows on focus after a return (`boundary-step-out`,
  `panel-layer`).

### Rank 5. A pure decision for the apply effect (A, M; optional, after ranks 3 and 4)

- Files: `use-apply-open-state.ts`, new `apply-decision.ts` with a jsdom table test.
- What: `decide({ open, shown, settled, awaitingClose, outerShown, hiddenByLayerShow,
  reportedClosed, returning, outerQuiet }) → "show" | "show-quiet" | "queue" | "step-out-first"
  | "hide" | "wait" | "none"`, called by the effect, the `afterShow` entry and the `rejoin`
  (which today each restate part of the condition).
- Benefit: the nine cases of `popover.md` 2.5 become a table that jsdom can test row by row;
  the three closures cannot drift.
- Risk: medium to high: the effect interleaves reads and DOM writes (`gate.stepOut(true)` then
  re-read `shown`), so the decision is two-phase. Stop if the function needs to be called twice
  per run with different inputs in more than one place; then the current shape is the honest one.

### Rank 6. Dialog.Popup catches up with the popover hook (A, S to M)

- Files: `dialog/dialog-popup.tsx`, `internal/overlay/overlay-popup.tsx`.
- What: (a) listeners and the JS-free `autofocus` write in the callback ref with `useLatest`
  handlers, as `usePopoverPopup` (carried over from #157 rank 6; removes the `dialog` state copy
  for everything but `useModalRegistration` and the name warning, and the listener gap of one
  render). (b) `useMountedRef()` shared by both Popups. (c) `reportFact(ctx, flags, event,
  ...args)` for the three copies of rule map row 8, keeping the "recorded intent with no event"
  distinction in all three.
- Benefit: the two Popups differ only where the platform does.
- Risk: medium for (a): `submit` is listened on the root node and the dismiss listeners depend
  on `modal` / `lightDismiss` / `experimental_closedBy`, so they need a re-attach on prop change
  that the effect gives for free. Keep that one in an effect if the ref version needs more than
  the current code. (c) changes `closes.report` and Dialog for an intent recorded with
  `event: undefined` (today they fall back to the platform event): strictly a B item if any
  caller records such an intent on those paths; HoverCard does (hover-card.md 2.5), on the
  popover path only, so verify before folding.
- Protection: `dialog/*.test.tsx`, `overlay-open-state-suite.tsx`, `overlay-browser-suite.tsx`,
  `two-step-mount` (both projects).

### Rank 7. A listbox core for Combobox and MultiSelect; split `combobox-root.tsx` (A, M)

- Files: `combobox/combobox-root.tsx`, `multi-select/multi-select-root.tsx`, the two Option and
  Popup parts, new `internal/use-label-cache.ts`, `combobox/use-combobox-chips.ts`.
- What: (a) `useLabelCache(labels, selectedValues)` (the state map, `learn`, the "value joined
  from outside" effect); (b) `useListboxPopup(popover, { readOnly, disabled, surfaceRef })`
  owning `pendingEdgeRef` clearing, `closeForReadOnly`, the focus-leave hide and
  `useDeferredLeave`; (c) the chip registry and its focus repair out of the Root; (d) a shared
  `useListboxOption` for the two Option bodies.
- Benefit: `combobox-root.tsx` back under about 1,100 lines; a fix to the label cache (#239) or
  to the read-only close is made once.
- Risk: medium; as the first audit said, do not extract a hook that needs more than about five
  refs passed in. Protection: 15.8k lines of Combobox, MultiSelect and Field tests,
  `listbox-axe.browser.test.tsx`.

### Rank 8. Field internals: one element resolution, one "value under `validate`" (A, S)

- Files: `field/field-root.tsx`, `internal/form/use-next-validity.ts` and its six callers.
- What: `validityTarget(registration)`; `runValidate(el, name, validate, patch)` for `writeSlot`
  and `validateNext`; `nextValidity.native(el)` for rule map row 20.
- Risk: low. Protection: `field/*.test.tsx`, the `details.valid` rows of
  `value-action-suite.tsx` and `commit-action-suite.tsx`.

### Rank 9. Housekeeping (A, S)

- Drop `export` from the values of 1.4 that no test imports; mark the test-only ones `@internal
  Tests only` (asked in #157, not done).
- `use-popover-popup.ts`: the comment at 314-322 is one sentence of 80 words with a nested
  parenthesis; rewrite as the contract plus the known hole.
- Source comments carry 228 issue tags and 6 "review of #n, Sx" tags (51 tags in `layer-gate.ts`
  and `use-apply-open-state.ts` alone). A reader needs the rule's name, not the wave that added
  it: replace by the design section where one exists (`check-design-refs` then guards it).
- `OverlayRootRefs.popupsInStepOne` is not a ref to an element; move it to the popup channel.

### B1. `details.event` of a focus-leaving close differs by component (B, S)

- Today: focus leaving a Combobox, MultiSelect or NavigationMenu item reports
  `onOpenChange(false, { reason: "dismiss", event })` with the `focusout` (the site records the
  cause). Focus leaving a Menu (Tab-out) or a Menubar reports the popup's `toggle`
  `ToggleEvent`; so do Menu's outside right-click, scroll and drag closes. Each is documented in
  its own component doc (`menubar.md` 2.4 table, `navigation-menu.md` 3.2); no document says why
  they differ. `overlay-open-state.md` 3.9.6: "the platform event or the recorded cause".
- Proposal: every hide the library performs records its cause; the `ToggleEvent` is what a
  consumer gets only when the browser hid the popup.
- What changes for users: `details.event` in `onOpenChange` of Menu and Menubar for those four
  causes becomes the `focusout` / `contextmenu` / `scroll` / `pointerup` instead of the `toggle`.
  `reason` stays `"dismiss"`. Types do not change (`event: Event | undefined`).
- Risk: low; a consumer that narrows on `event instanceof ToggleEvent` to detect "browser
  dismissal" would see fewer cases, which is arguably what it wants.

### B2. The "open still pending" close does not check the same things everywhere (B, S; verify first)

- Today: after a hide found nothing shown, Menubar and HoverCard skip the close request when
  `hiddenBeforeToggle()` (the browser hid the popup and its `toggle` has not arrived);
  `use-interest-dismiss.ts:85` and `navigation-menu-item.tsx:139` do not. In that window
  `intended()` is still `true`, so those two would send `openChangeAction(false)` for a close the
  `toggle` reports as a fact a task later: the consumer may get both the action and
  `onOpenChange` for one dismissal. Inference from reading; the window is one task wide
  (light dismiss at `pointerup`, then `focusout` or `loseinterest` before the `toggle`).
- Proposal: one predicate for all four (rank 1's `closePendingOpen`). If a failing test confirms
  the double report, this is a bug fix rather than an alignment.
- Risk: low.

### C. Public API

None found that the audit would recommend. The Popup option surface that grew is internal.

## 3. Spec debt

`design/` holds to the "current rules only" shape better than before #157, and
`check-design-refs` guards file names and section numbers. What has grown back:

1. **`popover.md` 2.5 is the specification of a library-wide mechanism.** 277 lines (336-613),
   one bullet list nested up to four levels, holding the show order (#247), the hidden layer
   (#258), Dialog's tagged `close` event, boundaries, panels, "Closes with its layer", "Closes
   when hidden", focus on return and JS-free mode. `dialog.md` 2.5, `menu.md`, `hover-card.md`,
   `navigation-menu.md`, `accordion.md`, `collapsible.md`, `tabs.md` and
   `overlay-open-state.md` 3.9.16 point into it by quoted bullet titles (`popover.md 2.5, "A
   boundary that hides"`), which `check-design-refs` cannot verify. Proposal: a part file
   `design/nested-popups.md` (the fifth part of conventions, next to `overlay-open-state.md`)
   with numbered subsections, one per bullet title; `popover.md` 2.5 keeps the apply effect of
   a single popup; 3.9.16 keeps the rule and the tables and cites the mechanism by number.
   Section 2.5's number in `popover.md` and `dialog.md` stays (source comments cite it).
2. **The rule and the mechanism restate each other.** 3.9.16 ("Closing instead", 40 lines) and
   `popover.md` 2.5 ("Closes when hidden", "Closes with its layer") both list when the report
   happens, what `details.event` is and what a controlled parent does. With item 1 the rule
   document states outcomes, the mechanism document states who calls what.
3. **Issue tags are back in rule text**: `menu.md` 50, `popover.md` 32, `dialog.md` 30,
   `conventions.md` 26, `field-form.md` 18, `internal-hooks.md` 16. Most are "(#259)" after a
   bold title. The changelog already has the history; the tags can go when the text is next
   touched (not a wave of its own).
4. **`conventions.md` is 4,216 lines again** (3,487 before #157, after two slimming passes and
   four part files). Net +725 since: 5.1 "Default wiring" is 496 lines (#242 twice, #251, #257),
   3.6 with 3.6.1 and 3.6.2 is 416 (#203, #255), 15 "Escape handled in JS" is 128 (#260).
   Proposal: section 5 to `design/view-transitions.md` and 3.6 to `design/disabled-readonly.md`,
   under the same section numbers, as was done for 3.9, 13 and 10. That is a move, not a rewrite.
5. **`design/direction-locale.md` is a decision record** ("Options", "what was chosen"), not
   rules: sections 2 and 3 belong in the changelog, 4 and 5 are conventions 14 (which already
   states them in 61 lines).
6. **`design/components/overlay-open-change.md`** is a 21-line pointer table kept "because
   source comments cite it". A grep for it in `packages/ui/src` decides whether it can go.
7. Not checked: contradictions between `hover-card.md` / `navigation-menu.md` (written before
   #263) and 3.9.16's table. Both were edited by `dev/263`; a read of their "what closes it"
   tables against the 3.9.16 table is a cheap review task.

## 4. What the user should decide

- B1 (one `details.event` rule for library hides) and B2 (after a test shows whether the double
  report is real).
- Whether rank 5 (the pure decision function) is wanted: it is the only candidate whose value
  depends on taste, and the only one with real risk besides rank 3.
- Spec item 1 (a `design/nested-popups.md` part file) and item 4 (two more part files): moves of
  text between documents, with section numbers kept.

Suggested order: rank 2, rank 1, rank 8, rank 9 (small, independent, no conflict with #269);
then rank 4b, rank 3, rank 4a, rank 6 once #269 has landed; rank 7 in parallel (different
files); rank 5 last or not at all. Spec item 1 goes with rank 3, in the same commits, since the
option names appear in the text.
