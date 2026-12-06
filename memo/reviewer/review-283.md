# Review: dev/283 (#283, `Popover.experimental_InterestTrigger`)

Branch head e4f3244f, one commit on master. Detached worktree at the head.

## Verdict: MERGE

No blocking findings. One medium documentation gap (hover moves focus into a default `<dialog>`
Popup), a handful of low doc and test gaps, and two semantic conflicts with dev/281 that
whoever merges second has to resolve (below).

## Runs

- typecheck, lint (design refs, layering), format:check: pass.
- jsdom (full, both projects): 174/175 files pass; the one failure is `select.test.tsx`'s
  `takeSelectedContentWarning` warm-up (React's once-per-graph `<selectedcontent>` warning
  had already fired from another file in the shared worker). It is order-dependent, not
  caused by this branch (which renders no Select), and passes alone (131/131). An earlier
  full run under load average 64 collapsed with 3677 failures, from a dialog hydration-root
  `Uncaught Exception` cascading through the shared window. That is load, not this branch.
- Targeted jsdom (popover, hover-card, menu, tooltip, combobox, `__tests__`): 2567/2567.
- Browser, popover + hover-card, Chromium and Firefox: 221 pass, 26 skipped. One Chromium
  timeout ("transition=fade, open, an unrelated transition", 23 s under load) passed on rerun
  along with every interest row (23/23).
- Probe (scratch, deleted): Chromium, `<dialog>` Popup, Tab to the InterestTrigger then Tab
  out. JS-free: focus goes into the popup, Tab lands on the Trigger (the element after the
  interest button), and the popup hides. Library mode: identical. So the new `source` rule
  makes library mode match the platform.

## Checks

- **2.9 holds.** `libraryProps` force `interestfor`, `popoverTarget`, `popoverTargetAction`,
  `commandfor` and `command` to `undefined`, and the types omit them. No click handler. The
  consumer's `onClick` passes through. Tests cover the server HTML, a `render` element's own
  attributes and a click (jsdom and Chromium). Mutation M4 (write `popoverTarget`) is killed.
- **Shared #274 handling.** `useInterestForAttribute` is a faithful extraction: same write
  guard, same removal rule, the layout effect is in the same order relative to
  `setInterestForRequested`, and detach still runs after `unregister`. HoverCard rows kill
  M3 (no removal), M6 (no layout-effect write) and M7 (flag ignored). M2 (re-write the same
  value) is killed in jsdom only by the new part's row; HoverCard's version is the Chromium
  MutationObserver row (#274), which passed. M12 (detach never clears `element`) survives:
  equivalent in practice, since the stale element has left the document.
- **No `disabled`.** Sound. There is no activation to disable, and removing `interestfor`
  breaks interest in Chromium (#273), which HoverCard already works around. Documented in 3.7,
  the JSDoc, the props page and the CHANGELOG. Disabling interest means not rendering the part.
- **Naming (conventions 8 rule 2).** Consistent. The key is PascalCase after the prefix, which
  matches React's own `unstable_Activity` / `unstable_ViewTransition` for components. The
  camelCase rule in rule 1 is about props, so there is no clash, though rule 2 could say so in
  three words. Types and the component name carry no prefix, as with flag props. Graduation
  renames the key, a type error at every use, which mirrors a flag prop's removal. The
  Experimental page's "the baseline keeps working underneath" rule gets an explicit exception
  for this part. Good.
- **The `source` change.** Correct and an improvement:
  - It matches the platform's own interest show in both modes (probe above), including Tab
    order.
  - It fixes a Trigger-less Popover that used to open centred.
  - For nesting it now follows the platform's popover-ancestor rule: an InterestTrigger
    inside popup A whose Popup B renders outside A now keeps A open. Before, the Trigger
    source closed A.
  - `nested-popups.md` has no rule keyed on `source`.
  - Both changed expectations (`popover-invokers.test.tsx` x2, the two Chromium rows) are the
    platform's behaviour.
  - M1 (revert to the Trigger) is killed by 4 jsdom rows.
  - M8 and M9 survive because each is guarded by the other (`interestSource()` checks
    `interestOpen`, and `noteOpen` stores a source only for an interest open). They are
    equivalent; the double guard is harmless.
  - Menu is not affected: it passes its own `source`.
- **Engines.** In Firefox (WebKit by the same `!supportsInterestFor` gate), hover, Tab and
  click open nothing and call no action; the row passes. Library-mode `data-open` /
  `data-pending` are tested in jsdom (optimistic, pending, cancelled, rejected, suspending
  content) and in Chromium (pending open).
- **Docs.**
  - The live example is `PopoverInterest.tsx`: a `<div>` Popup, a Suspense read, and a pending
    spinner via `children(state)`.
  - The props table, PartFacts and data-attribute rows are present.
  - The Experimental page has a table row, a code block and the rule exception.
  - The skill item 16 says never to read the Popup's id.
  - The playground has a demo.

## Findings

1. **Medium: a hover on the part moves focus into a default `<dialog>` Popup, and only the
   example says so.** The platform runs the dialog focusing steps on every show, interest
   included (the existing Chromium row asserts the input got focus on hover; my probe shows the
   same for keyboard interest). A pointer passing over an `@mention` while the user types in
   another field takes focus out of that field. The example avoids this with `render={<div />}`
   and its prose explains it, but the rule is missing from `popover.md` 3.7, the JSDoc and the
   part's PartFacts note. Fix: state it in 3.7 and in the part's note, and recommend
   `render={<div />}` (or `initialFocus` on the dialog) for a Popover with an InterestTrigger.
   A development warning for an InterestTrigger plus a `<dialog>` Popup is optional.
2. **Low, docs: Tab-order rules are stale for interest opens.** `popover.md` section 9 row
   "Tab / Shift+Tab ... the popup follows the Trigger in focus order" and 6.3 "Shift+Tab from the
   first element returns to the Trigger" now hold only for non-interest opens. 2.9 states the
   new rule; add "(the element with interest, for an interest open)" to both. Section 1's
   "render the Popup right after the Trigger" also cannot hold for two openers. That is worth
   one sentence: the Trigger matters for Safari, and the InterestTrigger is Chromium-only.
3. **Low, docs: scope of the `source` change.** The CHANGELOG says "any `interestfor`
   button". In code it applies to every `usePopoverPopup` user without its own `source`
   (Popover, HoverCard, Combobox, MultiSelect, NavigationMenu), but not to Menu, which passes
   `source`. One clause in 2.9 or the CHANGELOG would make that explicit.
4. **Low, test:** "a different element takes the attribute; the old one loses only the
   library's" never asserts the old element. M3 survives in this file; HoverCard's rows catch
   it. Add `expect(first).not.toHaveAttribute("interestfor")`.
5. **Low, consistency:** in JS-free mode the part renders no `data-open`, whereas
   `Popover.Trigger` DOM-syncs it from `toggle`. This is documented ("`false` in JS-free mode"),
   so it is acceptable. Mirroring the Trigger's listener later would make `[data-open]` styling
   work in both modes.

## Conflicts with branches in review

- **dev/281 (right-/middle-click outside).**
  - Textual: `PopoverPage.tsx` (same bullet list) and `design/CHANGELOG.md`.
  - Semantic, two points:
    - (a) dev/281's Popover `listenOutsidePress` passes `source: () => ctx.triggerRef.current`.
      After dev/283, the popup's real show source for an interest open is the element with
      interest. The nesting walk in `outside-press.ts` would then disagree with the platform
      stack. Example: B opened by an InterestTrigger inside A's popup, with B rendered outside
      A. A right-click inside B closes A. The `source` option should read what `show` used
      (`interest.interestSource() ?? triggerRef.current`, exposed from the hook, or the last
      source `show` passed).
    - (b) `sparesInvokers` uses `isPopoverInvoker`, which knows `popovertarget` and
      `commandfor` but not `interestfor`. A right-click on the InterestTrigger (an
      `<a href>` the user right-clicks to open in a new tab) closes the popup that interest
      just opened. overlay-open-state.md's light-dismiss trap 2 counts `interestfor` among the
      exempt invokers, so dev/281 should spare an `interestfor` invoker naming the popup too.
  - Whichever merges second must fix both.
- **dev/282 (`onOpenChangeRequest`).**
  - Textual: `popover.md` decision rows 1-2 (both edit adjacent rows) and the CHANGELOG
    tail. Resolution is mechanical: keep both edits.
  - Semantic: an interest open is a request, so it reaches `onOpenChangeRequest` with no
    code change. The `action-naming.test.ts` and SKILL edits merge cleanly. The InterestTrigger
    docs could mention the request handler next to `openChangeAction` after both land.
