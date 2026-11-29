# #236 combobox aria-controls dangling while closed

## Fix
- Combobox/MultiSelect Root: `usePartPresence()` for the List (`listPresent`, `registerList` in context).
- List registers in a layout effect. Input, Combobox.Trigger, MultiSelect.Trigger spread
  `...(ctx.listPresent && { "aria-controls": ids.list })` (omitted key, consumer tokens survive).
- Rejected: Trigger -> Popup id (no role, Input/Trigger would name different elements, popovertarget
  already relates it).

## Sources checked (2026-11-30)
- ARIA 1.2 REC: combobox required props `aria-controls aria-expanded`; "Authors MUST set
  aria-controls on a combobox element to a value that refers to the combobox popup element."
  Fallback table: combobox aria-controls -> "no mapping".
- ARIA ED (2026-11-26): required only `aria-expanded`; `aria-controls` supported. w3c/aria#1335
  ("Add a conditional on when aria-controls is needed", merged 2020-12-16). mcking65: "If it is not
  present when the combobox is collapsed, the combobox would not validate" (reason for the change).
- APG combobox pattern: "Note that aria-controls only needs to be set when the popup is visible."
- axe-core 4.14.1 source (`axe.js`): `aria-valid-attr-value` precheck for aria-controls skips the
  idref existence check when `aria-expanded="false"` or `aria-selected="false"` (tabs) or with
  `aria-haspopup` (needs review). `aria-required-attr`: `isClosedCombobox` exempts an
  aria-expanded=false combobox. So the Trigger (button invoker, no aria-expanded) was the only one
  flagged.

## Verification
- Reverting the Trigger line makes `listbox-axe.browser.test.tsx` fail with aria-valid-attr-value
  (Chromium), checked by hand.
- Firefox: axe with the Combobox listbox open did NOT crash here (dogfood finding 4 saw a crash in
  their app); both engines pass.

## Review follow-up (review-236, S1-S3, N1-N3)
- S1: `usePartPresence(initial = true)`; the Roots pass `popover.committed` (content visible =
  committed || exit held, so the closed server render has no List). The default-mode snapshots in
  `src/csp/__snapshots__/` changed by exactly the two `aria-controls` attributes.
- S2/S3: wording only (Tabs pending switch; expanded-without-reference on a `transition` close
  frame and with a List behind the Popup's own Suspense boundary).
- N3: `aria-controls` no longer omitted from the three props types.

## Audit (non-combobox roles)
- Tabs tab -> panel: kept exception (aria-selected=false exempt; selected panel mounted).
- NumberField buttons -> input (always rendered). Tooltip Trigger -> Popup (always renders element).
- Everything else gated by usePartPresence / useRegisterCount. No aria-owns anywhere.
