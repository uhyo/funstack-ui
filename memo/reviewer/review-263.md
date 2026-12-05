# Review of #263: a menu closes when what is around it hides (dev/263, be5e18e7)

Reviewed 2026-12-05 against issue #263 and its decision comment (option 3), conventions 3.9.16,
popover.md 2.5, menu.md 2.2 / 7, the CHANGELOG entry, `memo/developer/issue-263.md`, and the
#259 context (`memo/developer/issue-259.md`, `memo/reviewer/review-259.md`).

## Verdict

**Acceptable with minor fixes.** The mechanism is small and correct in every path I could
drive. No blocker. Two should-fix items: an unconfirmed scope extension, and stale design text.
Both are about docs and scope, not code.

## What I ran (scratch worktree, branch head be5e18e7)

- jsdom (`jsdom` + `jsdom-isolated`): 158 / 159 files pass. The one failure is
  `src/__tests__/directives.test.ts`, which reads `dist/` (not built in a fresh worktree;
  unrelated).
- Browser, Chromium + Firefox, `src/internal/overlay`, `src/menu`, `src/menubar`,
  `src/context-menu`: all branch rows pass. The rest of the browser suite in Chromium: 47 / 47
  files, 930 tests pass.
- `tsc --noEmit`, `pnpm lint` (design refs, internal layers), `pnpm format:check`: clean.
- **Do the tests fail without the change:** `closesWhenHidden: false` in `menu-popup.tsx` makes
  36 browser rows (Chromium, the five changed files) and 2 jsdom component rows fail, as the
  developer's memo says.
- **Probe rows** (a throwaway file, Chromium and Firefox, 14 / 14 pass):
  - controlled Menu whose parent refuses, in a `keepMounted` Popover closed by state, and in a
    controlled Collapsible: close, reopen, close again reports **twice** (no lost second
    report). I suspected `link.open` stays `false` after a refusal when the Popup does not
    re-render. It does not stay false: the hide's `toggle` calls `setShown`, which re-renders
    the Popup, and its apply effect sets `link.open` again;
  - the same under a consumer `<Activity>` hidden twice: two reports;
  - an uncontrolled Menu with an open submenu in an `<Activity>`, with and without StrictMode:
    one report each; after the reveal, a click opens the menu and Escape is reported. So the
    echo marker left by a hide the detached listeners did not hear swallows no later dismissal;
  - an uncontrolled Menu in a `keepMounted` Popover under StrictMode: one report; reopened by
    a click, Escape is reported once; the container stays open.

## Questions from the lead, answered

- **Double or missing reports.** Every report is guarded by `link.open`: the walk clears it and
  the unmount check reads it, so a menu reached both by a walk and by its unmount is reported
  once. A direct close reports only while the menu is shown, so a later walk over a closed
  menu reports nothing. The submenu of a directly closed menu is closed directly first. A
  submenu reached by its own menu's walk keeps the #259 path. StrictMode's double mount effects
  are absorbed by the end-of-commit check, as before. A controlled refusal followed by a re-show
  and another hide reports again (probe above).
- **Echo marker.** A direct close with listeners attached: `stepOutPopup` marks the echo and
  `endClose()`s, and the queued `toggle` consumes the echo. Detached (a boundary): the marker
  stays until the next `toggle`, which is the next show's. The probe shows that a later Escape
  is still reported. This is the residue #259 already documented in `stepOutPopup`.
- **Timing under Activity / Suspense.** The report runs in the cleanup's microtask, with effects
  disconnected. `notifyClosed` sets state in a hidden subtree: React renders it at hidden
  priority and folds it into the reveal. The Suspense row and my Activity probes show the menu
  committed closed at the reveal, with no flash and no re-show. For a refused controlled Menu,
  `report()` calls `flags.markFact()`, so the reveal's show is a refused re-open (no initial
  focus). The branch's row pins this.
- **Focus.** `stepOutPopup` adds no library focus return. The platform restore of the menu's
  `hidePopover()` and the container's own hide move focus out. Pinned for a Popover container
  (its Trigger). For a Dialog opened by state the row asserts only "not in the container",
  because the result depends on the engine. This is the same hide as the #259 step out, so focus
  did not regress.
- **Non-menu popups and #247 / #257 / #258 / #259.** The other popups set no flag, so `stepOut`
  is unchanged for them. `closeNested()` defaults to `direct = false`. A Popover inside a
  directly closed menu still steps out, through `closeWithLayer(direct)` → `stepOut(false)`.
  Every browser row outside the menu changes still passes.
- **Scope vs the decision.** Excluding Select, Combobox, MultiSelect and NavigationMenu matches
  "other popups keep stepping out". ContextTrigger and Menubar menus are top-level menus, so they
  are in scope. Submenus that close with their menu are implied by "extends the submenu
  exception". The boundary-around-a-submenu case is not covered by the decision (S1 below).

## Findings

### Blocker

None.

### Should-fix

**S1. A submenu hidden by its own boundary closes: this goes beyond the decision as worded.**
`menu-popup.tsx:288` sets `closesWhenHidden: true` on every Popup, submenus included. Row:
`boundary-step-out.browser.test.tsx`, "a submenu hidden by a boundary inside its shown menu
closes alone". The decision says "A top-level Menu closes … Other popups keep stepping out".
Scenario: `<Activity>` (or a Suspense boundary that re-suspends on data) around a submenu's Root
inside an open menu. Under the decision as written, the submenu would step out and come back.
On this branch it closes with a `"dismiss"`, and the parent menu stays open. The developer's
reasoning (every `role="menu"` is useless without focus) is less clear for a submenu. While it
is away the parent menu still has focus, and a submenu shown next to a focused parent is a
normal APG state (as when hover opens one). I lean towards keeping the branch's behaviour, since
it is simpler and consistent, but the user should confirm the extension. If it is kept, the
CHANGELOG should say the decision was extended, and why. If it is not, set the flag only when
`!submenu` and drop or invert that row.

**S2. Design docs still state the old rule for menus.** The design is "current rules only", and
these sections contradict 3.9.16 as amended:
- `design/components/dialog.md` 2.5 (around line 428): "This is the one rule of conventions
  3.9.16 for every container …: no hide the library makes of a container dismisses what is open
  inside it", and "the dialog's next show brings back the ones still open". A Menu inside is now
  dismissed.
- `design/components/accordion.md` (around line 605): "a Popover, **Menu**, Combobox listbox or
  Dialog open inside … step out, open in state and reported to nobody, and when it opens again
  they are shown again".
- `design/components/collapsible.md:345`: "A popup open inside the Panel when it closes steps
  out and comes back".
- `design/components/tabs.md:386` (the table row): "Steps out of the top layer, still open in
  state, no callback; shown again …".
Scenario: someone implementing or reviewing Accordion, Tabs or Dialog from their own design doc
writes a row that expects a Menu back. Each needs only a "(a Menu closes instead, conventions
3.9.16)" aside. The public docs pages (Accordion, Collapsible, Tabs, Popover, Menu) and the skill
were updated correctly.

### Nits

**N1. The "own step out before its layer's show" cause has no menu row.** The CHANGELOG and
`layer-gate.ts` list it among the causes that become a close (`use-apply-open-state.ts`, the
`gate.stepOut(true)` branch in the apply effect). I instrumented that branch and ran every
overlay, menu, menubar and context-menu browser test in Chromium: no menu ever reaches it.
Reasoning about the code: in that run, `ctx.deferred` is still `true` after the report. The
branch then queues an `afterShow`, and the container's show (in the same commit, after the
menu's layout effect) could show the menu once, with initial focus, before the report's sync
re-render hides it again. Focus would then return to the menu's Trigger, not to the container's
initial focus. I could not build a scenario that reaches it, because every container close runs a
walk first. So either pin it with a row or skip the queueing after a closing step out (for
example, return early when `closesWhenHidden` closed it).

**N2. The option name.** `closesWithLayer` in `ApplyOpenStateOptions` now means "closes rather
than step out" and carries `partOfLayer` and `whenHidden`. The driver's `closesWhenHidden` is
silently ignored without `closeWithLayer`. A name such as `closes` (with the two flags) would
read better. This is cosmetic.

**N3. Consumer `onOpenChange` runs in the commit phase.** It is called from the container's layout
effect for a library hide. A consumer that calls `flushSync` there gets React's "flushSync was
called from inside a lifecycle method" warning. #259's detached submenus already did this, but
#263 makes it common: every Menu in a closing Dialog, Popover or panel. One sentence in the
`onOpenChange` docs ("may be called during a commit; do not `flushSync`") would be enough. The
skill already says to set state directly.

**N4. The Dialog focus row (`container-step-out.browser.test.tsx`, "root Menu with focus inside,
in a keepMounted Dialog")** asserts only "not inside the container". The memo says the result is
`<body>` or the button, depending on the engine. Overlay-open-state 3.9.16 "Focus" says "a Dialog
to the element focused when it was shown". Either assert that per engine, or soften the design
sentence to match.

## Re-review (round 2, head 769300d7)

Scope: `git diff be5e18e7..origin/dev/263`. The substance is f6a35b19 (the `design/stepout`
criterion, conventions 3.9.16 "Which popups come back") and 39849e98 (implementation, docs,
and fixes for N1 to N4). The rest is master merges (deps, #260 docs).

### Verdict

**Acceptable.** No blocker and no should-fix. Round 1's S1 is resolved: the user confirmed in
round 2 that submenus close, and the CHANGELOG records it. S2 is resolved: dialog.md 2.5,
accordion.md, collapsible.md 345 and tabs.md 386 now apply the test. N1 to N4 are addressed
(N1 still has no row, by necessity; see below).

### What I ran (scratch worktree at 769300d7)

- jsdom: all files pass except `directives.test.ts` (it needs `dist/`, which was not built;
  unrelated).
- Full browser suite, Chromium and Firefox: 128 / 128 files, 3320 tests pass.
- **Without the change:** I turned the flag off for Popover (`"interest"` → `false`), HoverCard
  and Combobox. That makes 48 rows fail in Chromium across `closes-when-hidden`,
  `container-step-out` and `boundary-step-out`: the HoverCard, hint HoverCard and Combobox
  matrices, both interest Popover rows, the HoverCard close-delay row, the Combobox text row,
  and the Combobox focus rows. The developer's broader count (97 with all five flags off) is
  consistent with this.
- **Probe rows** (a throwaway file, Chromium and Firefox; 20 pass, the 2 interest rows run
  only in Chromium):
  - a Combobox, MultiSelect and NavigationMenu panel, each with focus where it holds the popup
    open (the input, the Trigger, a link), inside a modal Dialog closed by state, with and
    without `keepMounted`: one `onOpenChange` (`"dismiss"`), **no `openChangeAction(false)`**,
    nothing more at the reopen. So the focus-leave paths racing the container's hide (the
    Combobox's deferred leave, MultiSelect's blur, NavigationMenu's `focusout` request) add
    no second report;
  - the same three in a consumer `<Activity>` that hides with focus inside: one fact, no
    action, still closed at the reveal;
  - an interest-opened Popover closed by a controlled `open={false}` (without and with
    `transition="none"`), then opened by state, then hidden by an `<Activity>`: it steps out
    (no new `onOpenChange`) and comes back. So the interest flag is not left stale by a library
    close.

### On the focus points of the request

- **Consistency of the rule.** Every flagged Popup matches a "Closes" row of the table: Menu
  (including submenus), Combobox, MultiSelect, the NavigationMenu panel (library mode; JS-free
  mode goes through the JS-free path), HoverCard, and a Popover during an interest open.
  Popover, Dialog, AlertDialog and Drawer set nothing and step out. These all agree with the
  table: the per-page "When what is around it hides" sections (Combobox, HoverCard, Menu,
  MultiSelect, NavigationMenu, Popover "Which popups come back"), the panel notes on the
  Accordion, Collapsible and Tabs pages, the skill bullet, and the per-component design rows
  (menu.md 2.2, combobox.md, multi-select.md, hover-card.md, navigation-menu.md 197, popover.md
  2.5 "Closes when hidden").
- **Interest-flag lifecycle.**
  - The flag is set only by `noteOpen` (routed opens; a non-interest routed open sets it
    `false`).
  - It is cleared by `noteClosed`: the hidden `toggle`, the #159 replay, and now `closes.hide`.
  - `reset()` keeps it, because the boundary check reads it after the ref detaches. That was
    the developer's bug, and the "opened by interest" row covers it.
  - Nothing stale was found: the probe above, and the developer's "Trigger open after an
    interest open closed with a boundary" row. See nit R1 for the refused case.
- **Combobox text.** It is left to the browser's `focusout`. The developer's Activity row pins
  that the text survives. With a container, the `focusout` does arrive and runs the usual
  leave (revert or commit). This is as documented in 3.9.16 "Nothing but the open state".
- **HoverCard close delay.** The row (leave, then hide before `closeDelay` ends) gets one
  report and nothing when the delay ends.
- **NavigationMenu focus-leave racing.** `stepped = self && shown` keeps `isSteppedOut` true
  after a direct close, so the item's `focusout` request does not fire for a refused panel. The
  developer's refused and accepted Drawer rows cover it, and so does my Dialog probe.
- **#247 / #257 / #258 / #259.** Every existing row in those files passes in both engines. A
  Popover outside an interest open still reaches `stepOut`: the gate's `closeWithLayer` checks
  `partOfLayer || closesWhenHidden()` before it chooses `closeWith`, so the presence of `closes`
  alone does not turn a Popover into a closing popup. That was the developer's own catch; the
  Popover rows of every matrix pin it.
- **N1.** `closedByStepOut` (`ctx.deferred && !shown && !shared.open` right after the own step
  out) is correct by construction: `shared.open` is set from `ctx.deferred` at the top of the
  same run, and only that run's report can clear it. No row reaches it, as the developer says,
  and neither could I. It is acceptable as a guard.

### Nits (round 2)

**R1. A refused interest-opened Popover loses its interest semantics after it comes back.**
`closes.hide` calls `interest.noteClosed()`. The refused re-open's show is a library show
(`opening` set, so no `noteOpen`), so `isInterestOpen()` is then `false`. Scenario: a
controlled Popover with an `interestfor` preview button; the parent keeps `open` when the
boundary close is reported; the boundary reveals it.
  - From then on, `onLoseInterest` returns early, because `interestOpen` is false. The popup
    stays open when the pointer leaves the button, although it was opened by interest.
  - The next boundary hide steps it out instead of closing it.

  Before #263 the step out's `reset()` cleared the flag too, so this is not a regression, and a
  refused interest close is rare. Either document it in popover.md 2.5 ("a refused re-open is
  not an interest open") or keep the flag across a refused close.

**R2. The "own step out before its layer's show" path still has no row (N1).** It is
acceptable as defensive code, and the popover.md 2.5 sentence describes it. If a scenario ever
reaches it, add a row there.
