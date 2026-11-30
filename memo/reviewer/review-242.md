# Review: #242 instance-keyed string `transition` (`origin/dev/242`, head d3d975b5)

Design on master: conventions 5.1 to 5.5, testing.md 10.1, CHANGELOG "#242: a string
`transition` is keyed on the instance, not on the kind". Developer notes:
`memo/developer/issue-242.md` (branch).

Verdict: **acceptable with minor fixes**. Nothing blocking. The core change is correct and the
original bug is gone; the should-fix items are one non-discriminating test group and doc and
commit-message accuracy.

## Gates run

- jsdom: 147 files, 6599 passed, 1 skipped (after `pnpm build`; without a build `directive`
  fails as on any checkout).
- typecheck, lint, format:check: green.
- Browser, the 14 transition files, Chromium and Firefox: 1017 passed, 26 skipped, 1 failed.
  The failure is `drawer.browser.test.tsx` "a touch drag from a link ... (#232)" in Chromium
  (`33.33px` vs `40px`), the CDP touch row under load; it passes on a rerun of the file alone.
  Not related to #242.
- Branch rows on master code (branch test files and `browser-helpers.ts` copied onto master,
  Chromium, `-t "242|eight characters"`): 23 fail, as they should. They include Popover and
  Combobox "closed and mounted, an unrelated transition" (the original bug), the Combobox
  eight-character row (the dropped keystroke), and Button's instance row and kind-map contrast
  (the double add). 19 pass on master too; see S1.

## Reviewer probe (Popover, Button, Collapsible with `transition="fade"`; Chromium and Firefox, same results)

| Case | `startViewTransition` calls |
| --- | --- |
| Open rejected with `details.reject()` (uncontrolled Popover) | 0 |
| Pending open, an unrelated transition during it, then resolve | 1 (the unrelated update is entangled and commits with the open) |
| Open, then close while the open pends (two dispatches, ends closed) | **1** (N2) |
| Button run rejected | 0 |
| Collapsible open rejected | 0 |

## Should fix

**S1. Tabs's instance and unrelated rows, and Accordion's cross-Root instance row, pass on
master.** `tabs/tabs.browser.test.tsx:362` (`unrelatedUpdateRows("Tabs.Panel", ...)`) and
`accordion/accordion.browser.test.tsx` (`Second`). On master code these rows pass: "the first
panel selected / the second panel selected, an unrelated transition", the Tabs "instance row",
Accordion "collapsed / expanded, an unrelated transition" and its "instance row". The developer
explains why (react-dom 19.3.1 does not reach a boundary two elements below the changed
sibling, so neither the old `default={c}` nor round 1's kind keying names these Panels in this
layout), and turned off `secondContrast` for both. As a result nothing pins the regression the
instance keying exists for. Conventions 5.1 gives it as the motivating case: "the selected
Panel of a second Tabs slides when the first Tabs switches". If that happens in some real
layout, the test needs a harness React reaches. The nested probe found that a boundary right
under the sibling's first element (`div>[U, div>VT]`) is reached, and a Tabs or Accordion
rendered with `render` (so the Panel sits near the changed path) might be. Then the instance
row and the `secondContrast` row would discriminate. If React never reaches it, the 5.1 sentence
is wrong and the architect should correct it. Either way the current pair is inconsistent.
(Accordion's same-Root sibling rows do fail on master and do pin the per-item keying.)

**S2. "A controlled change does not animate a string" is too broad for parts that mount or
are revealed.** Transitions page, `#controlled` ("does not animate through it, even if you add
a type"), and the skill bullet ("not a change you make in your own `startTransition`"). A
`Tabs.Panel` with the default `keepMounted={false}` (or `true`) animates a controlled, untyped
switch through `enter` / `exit`. The branch pins this ("a controlled switch without a type runs
one view transition") and the Tabs page says it. A part conditionally rendered inside the
change behaves the same way. Add one clause to both, for example: "a part that mounts, unmounts
or is revealed by the change still animates through the string". Conventions 5.1's bullet ("A
change the library did not dispatch ... does not animate with a string") and testing.md 10.1's
controlled row have the same gap. That is the architect's to amend; the developer recorded it
only in the changelog implementation notes.

**S3. The `BREAKING CHANGE` footer of 7ae21ac7 is incomplete.** It lists the controlled
change and the siblings. Also no longer animated by a string:
- content that changes inside a shown part in its own transition: Dialog and Popover documented
  "content swaps" before; also Combobox results, a Suspense reveal or a `useDeferredValue`
  render inside;
- a parent Menu's string on a submenu open;
- a Button whose content changes for any reason other than its own `action` ending (a parent's
  transition that changes its label);
- a rollback or snap-back commit.

The commits are not on master yet, so the footer can be amended before the merge (the user
reads these for the release notes).

**S4. The first implementation-notes changelog entry contradicts the second.** "2026-11-30,
#242: implementation notes (`dev/242`)" says the submenu "cross-fades ... as before #242.
Recorded in `menu.md` 9". `menu.md` on master now says that a submenu's Root is its own owner,
and the second entry measures "the parent is not named". The first entry also keeps "the rule
text is unchanged pending a decision" for siblings, which master has since decided. Both
entries are new on this branch, so the append-only rule does not stop a fix. Fold round 1's
still-true items (the Button double add, the reach finding, Tabs and the controlled rows, the
prop shape) into one entry, or mark the stale bullets as superseded by the second entry.

## Nits

**N1.** `combobox/combobox.browser.test.tsx:961`: the comment still says "the string is the map
keyed on fsui-combobox-open / -close" (round 1). It is keyed on the instance type.

**N2.** An overlapping open-then-close with an async `openChangeAction` ends closed and still
starts one view transition, on a Popup that never showed (probe above). The first dispatch adds
the instance type (`next !== prev`), and React carries the entangled types to the commit that
ends the burst. This follows from types being per commit, so it is rare and cheap. Either
accept it with a line in the developer notes, or compare against the intended value at the
burst's end (not worth the complexity, in my view).

**N3.** `AlertDialogPage.tsx`, Transition types section: every other page now says "These types
are public API: key a `transition` map on them ..."; this one does not. Its content (Dialog's
types, add your own) is right.

**N4.** Transitions page, the table at "the end of pending, or a rollback" -> "the `transition`
prop of the part around it". Two paragraphs earlier the page says a rollback carries no type and
"neither animates with a string". The row is from master, but it now contradicts the page. Say
"a type map with a `default` entry, or your own `<ViewTransition>`".

**N5.** `instanceTransitionType` (`internal/transition-types.ts`) leaves `-` unescaped and uses
it as the id / key separator. With an `identifierPrefix` containing `-`, two different
(Root id, value) pairs could in theory give the same text. That is harmless in practice. The
escaping does produce valid idents for 19.3.1's `_R_1_` (`fsui-i-_5f_R_5f_1_5f_`), for a prefix
with spaces and colons, and for `«»` and lone surrogates; each one starts with `fsui`.

## Verified correct

- `use-overlay-root.ts:306-309`: the instance type goes in when `next !== prev`, where `prev`
  is the committed value at dispatch. This covers controlled and uncontrolled. A rejected open
  gives 0 calls, and an open while open (Combobox keystrokes) adds nothing. A submenu Root and a
  NavigationMenu Item run their own `usePopoverRoot`, so each owns its type; the parent is not
  named on a submenu open (menu rows, both engines).
- Value dispatches add nothing: MultiSelect value and `Menu.CheckboxItem` (jsdom rows in
  `instance-transition-types.test.tsx`). A Combobox pick goes through the value channel, which
  has no instance type. Only the close it causes adds the type, which is correct. There is no
  jsdom row for the Combobox pick itself (the MultiSelect row covers the same mechanism); worth
  adding if cheap.
- Tabs (`tabs-root.tsx:159-171`): added only on a real switch, with the direction kept. The
  Panel computes the same string from `rootId`.
- Accordion: one type per item in `added` / `removed`, so an exclusive switch adds both. The
  Panel reads the item's type from the Item context.
- Collapsible: the same `next !== prev` rule. Button: added in the sync prefix and again after
  the awaited action. A rejected run adds no second type and gives 0 calls, as the changelog
  says.
- `transition-boundary.tsx`: a string gives the memoised map plus `enter` / `exit`; `"none"`
  and maps are forwarded unchanged. The jsdom rows pin the props and the map's identity.
- Dogfood workaround (`dogfood6/app/src/vt.ts`, maps with `default: "none"`): the map path is
  byte-for-byte the old one (`<ViewTransition default={map}>`, no `enter` / `exit`). The public
  types are unchanged, because the `*-transition-types` files pass with `recordedTransitionTypes`
  filtering out `fsui-i-`. The extra `fsui-i-` types match no consumer key. Behaviour is
  therefore as before. I did not rebuild the app against the branch (it pins `^0.1.0-beta.3`
  from npm).
- Docs: the string-versus-map table, the Accordion recipe (matches the measured `"auto"` row),
  the public types table, and the four input facts against `memo/architect/242-notes.md` (rows
  B, G, H/I, keystrokes) all agree. The props rows on the component pages match the JSDoc.
