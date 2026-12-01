# Review of dev/259 (head e27383a2): hiding what is around a popup is not a dismissal

Reviewer, 2026-12-02. Commits 6b41c620 (containers + Menu), a3b6e8fc (boundaries), f272ecdf
(panels), e27383a2 (JS-free), on the design commit 6f27e0b4. Read: conventions 3.9.16
(`overlay-open-state.md`), popover.md 2.5, the five #259 CHANGELOG entries, menu/tabs/accordion/
collapsible/dialog deltas, `memo/architect/259-notes.md`, `memo/developer/issue-259.md`, the
#247 / #258 reviews.

## Verdict

**Acceptable with minor fixes.** One should-fix (a stale `stepped` flag that makes the new
`isSteppedOut` guards swallow a genuine supersede/close; one-line fix, verified), the rest nits.
The mechanism is sound: the microtask boundary check, the per-popup `returning` flag, the
closing walk for submenus and the panel gates all behaved under the scenarios I traced, and the
test rows are real (they fail with the fixes reverted).

## Runs

- Browser, Chromium + Firefox: `src/internal/overlay src/menu src/tabs src/accordion
  src/collapsible src/dialog src/popover src/navigation-menu src/menubar src/hover-card
  src/combobox`: 50 files, 2101 passed, 23 skipped (engine-gated rows).
- jsdom (+ isolated), after `pnpm build`: 159 files, 7467 passed. `typecheck`, `lint` (design refs,
  layering), `format:check`: clean.
- Reverted-fix spot checks (Chromium):
  - `hideLayer` without its walk: fact-hide-step-out 10 / 11 fail.
  - boundary check (`afterDisconnect` step out) removed: boundary-step-out 44 / 51 fail.
  - panel layers disabled (Accordion, Collapsible): panel-layer 45 / 54 fail.
  - `closesWithLayer: false` on submenus: submenu-close 40 / 50 fail.
  - `showWithFocus` put-back removed: 12 rows fail across dialog / boundary / panel files (the
    #156 row and the non-modal Dialog returns).
  - NavigationMenu `isSteppedOut` guard removed: the Drawer row fails.

## Should-fix

### S1. `stepped` outlives a close in state: `isSteppedOut` then blocks a real supersede

`layer-gate.ts:220` sets `stepped`; only `shown()` (`showNow`) and the closing walk clear it.
`steppedOut()` (`:271`) is `stepped && !isShown()`. The apply effect's `!ctx.deferred` branch
(`use-apply-open-state.ts:246-251`) resets `returning` and the refused fact but not `stepped`.
So a popup that stepped out and was then **closed in state** while out (a controlled
`open={false}` from a route change, the visible Trigger of a popup whose panel collapsed, a
request that settled) stays `isSteppedOut() === true` until its next show. If its next open is
still pending (intended, not shown), the guards added in this branch read it as "stepped out" and
skip the close they exist for:

- `navigation-menu-item.tsx:143` (focus-leave `requestClose`),
- `menubar.tsx:88` (supersede of a pending open),
- `use-hover-card-interest.ts:180` (Escape / press while pending),
- `use-interest-dismiss.ts:80` (lost interest while pending).

Reproduced (Chromium): a controlled `NavigationMenu.Item` in a `keepMounted` Drawer; Drawer closed
with the panel open (steps out), the consumer sets the item's `open` to `false`, Drawer reopened;
the user activates the Trigger (async `openChangeAction(true)` still pending) and moves focus out
of the item. Expected `openChangeAction(false, dismiss)`; got nothing, the panel opens after the
user has left. Probe: the harness of `container-step-out.browser.test.tsx:478` plus those steps
(kept in my scratchpad as `stale-probe.tsx`; worth adding as a row).

Fix (verified: probe passes, and `src/internal/overlay src/navigation-menu src/hover-card
src/menubar src/menu` stay green, 763 rows): clear the flag where the run sees the popup closed
in state, e.g. `gate.shown()` (or a dedicated `gate.closed()`) next to `shared.returning = false`
at `use-apply-open-state.ts:250`. Alternatively define `steppedOut` from the same fact as
`returning` ("stepped out while committed open, not shown or closed since"), which is what the
design text of popover.md 2.5 ("A stepped-out popup is not an open that is still pending") means.

## Nits

### N1. `beforematch` microtask: the comment's ordering claim is likely wrong

`layer-gate.ts:437` / `:467` and the step-3 CHANGELOG entry say the walk runs "a microtask later,
after the browser removed the attribute". HTML's ancestor-revealing algorithm fires `beforematch`
from a browser task and removes `hidden` right after; the microtask checkpoint of "clean up after
running script" runs when the listener returns, i.e. **before** the removal. So for a real
find-in-page the microtask sync sees `hidden` and does nothing. Not a functional bug today:
Tabs selects the tab on `beforematch`, and that commit's panel layout effect brings the popup back.
The row `panel-layer.browser.test.tsx:328` dispatches the event from script inside `act` and
removes the attribute in the same script, so it cannot see the difference. I could not trigger a
real reveal from a test (`window.find` does not reveal `until-found` in Chromium headless), so
this is from the spec, not measured. Either drop the claim (the commit does the work) or walk in a
task (`setTimeout(0)`) / on the next commit only.

### N2. Unmount of an open submenu while its parent is only hidden reports a dismiss

`use-apply-open-state.ts:214`: `outer.hiddenOrRemoved()` is true for a parent menu that is
hidden because it stepped out (a root Menu inside a Collapsible panel that closed: its content
stays mounted with effects running). If the consumer unmounts the open submenu then, its
microtask reports `onOpenChange(false, dismiss)` for a removal, which 3.9.2 says is never
reported. Narrow; could be gated on the parent being committed closed (not stepped out).

### N3. Source check is per file, not per call

`layer-gate.test.tsx:494-526`: an allowed file (notably `use-popover-popup.ts`) may gain a new raw
`.hidePopover()` unnoticed, and dialog `close()` / `requestClose()` / `togglePopover()` are not
looked at. Counting calls per file (expected count in the table) would keep it honest.

### N4. Forced layout on every panel open, popups or not

`layer-gate.ts:394`: `getBoundingClientRect()` runs on each panel's first shown sync, including
mount, for every Accordion / Collapsible / until-found panel, even with nothing inside. Guard it
with "the queue or `nested` is non-empty".

### N5. Menu move re-joins without quietness

`use-popover-popup.ts:279`: after a context-menu move, `rejoinNested()` runs with
`showingQuietly()` false, so a non-submenu popup open inside the moved menu re-takes initial
focus from the menu. Rare (a Popover inside a context menu); passing the move's own focus intent
would be tidier.

### N6. A quiet return still runs "hide all popovers until"

Not new behaviour of the library's show, but the design's "Coming back without moving focus"
(3.9.16) should say it: a returning `auto` popover (data arriving for a Suspense boundary, a tab
selected) light-dismisses an unrelated `auto` popover the user has open elsewhere, reported to
that popover as `dismiss`. A sentence in the "Coming back" bullet is enough.

## Checked, no finding

- **Microtask boundary check.** StrictMode re-run reconnects before the microtask (row
  `boundary-step-out:466`); unmount is told apart by `gate.connected()` (the `seen` element
  removed); a same-task hide + reveal finds `connected` and does nothing; outer and inner both
  hidden by one boundary: outer's cleanup runs first (React disappears parent effects first) and
  its walk steps the inner out, setting the inner's `returning`; at the reveal the inner queues on
  the outer, which shows quietly and passes `showingQuietly()` on.
- **`returning`.** Set only when committed open; cleared by every show and by a closed run; a
  container show (`rejoin`) is not quiet unless the container itself returns. Stale only while a
  request of the popup is unsettled at its container's show, which then returns quietly: fine.
- **Submenu exactly once.** Listener attached and shown: left to the parent's `hidePopover()`;
  the end-of-run second walk is blocked by `awaitingClose()` (set by the submenu's `beforetoggle`),
  the transition case by `link.open = false`. Matrix rows cover keepMounted x transition x
  controlled x five causes and two levels.
- **Panels.** Children's apply runs before the panel div's ref and layout effect, so a
  `defaultOpen` popup in a panel queues and is shown by the panel's first sync as an open
  (`returning` false); a panel inside a Dialog opening in the same commit is re-joined by the
  Dialog's show. Exclusive Accordion's native `name` closes are heard through `toggle`.
- **`showWithFocus` put-back.** Synchronous around `show()`; skipped when focus landed inside
  the popup. Only a consumer's own blur handler that moves focus during `show()` would be
  overridden: acceptable.
- **JS-free.** Registers a `NestedLayer` with no `rejoin`; the boundary microtask closes it;
  `data-open` follows (rows assert it after the reveal).
- **Docs.** Popover "Popups inside a popup", Menu, Tabs, Accordion, Collapsible notes and
  SKILL.md match the rule and the tests.
