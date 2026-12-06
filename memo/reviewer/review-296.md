# Review: dev/296 (head 7ddf0613) — Tab out of a scrolling Combobox / MultiSelect listbox

Verdict: **MERGE** (minor follow-ups below, none blocking).

## Checked

- Owned `tabIndex` (-1) on Combobox/MultiSelect List and Popup: matches conventions 1.5 (owned key
  omitted from the type, JSDoc "Owned keys" lines updated) and the precedent of `Menu.Popup`,
  `Combobox.Trigger`/`Clear`/Chips. Type rows in `overlay-types.test.ts`.
- Popover focusing steps: `tabindex` on a `popover="auto"` without `autofocus` does not pull focus
  on show. Presses on the List/Popup cannot focus them (pointerdown + mousedown prevented on the
  Popup).
- Focus-leave path vs the Root's existing handlers: Input/Chips/Trigger use React `onBlur` on
  elements outside the Popup DOM; the Popup's native listeners only see focus that is inside the
  Popup. Input <-> Popup content: `relatedTarget` is inside, nothing runs. Content -> chip: chips'
  focusIn hides (one fact). Content -> outside: one leave. Click outside from content: light dismiss
  first, then the deferred leave, whose `dismissShown` is a no-op on a hidden popup (only the
  Combobox text revert runs). Nested popovers inside the Popup are DOM descendants, so inside.
  Only `Combobox.Input` placed inside the Popup would double-run `leave` (React onBlur + native
  listener), and that layout is out of scope (combobox.md 13).
- Event log (#288): temporary jsdom probe with `EventLogProvider`, focus inside content -> outside:
  exactly one entry `fact / Combobox|MultiSelect / false / dismiss` for both. (Probe deleted.)
- Tests: branch suites pass locally (browser Chromium+Firefox 16/16; jsdom combobox+multi-select
  801/801). Mutation: removing the Popup's `tabIndex` only -> 4 rows fail (both engines). Mutation:
  popup listener ignoring null `relatedTarget` and dropping `focusin` -> **everything passes**
  (see L2).
- CHANGELOG: append-only (three-dot diff has no removed lines). Merging with master conflicts
  trivially at the file end with the #298 entries (keep both, #296 after).
- Docs: owned-key rows and Styling paragraph are accurate; example CSS comments updated; no
  remaining "not on the Popup" advice elsewhere (skill files clean).

## Findings

L1. Conventions 1.5 says the `addEventListener` route "is for the cases of 7.4, not a way to keep
    a key in the type"; 7.4's focus row says `onFocus`/`onBlur` may stay in prop form. The new
    `usePopupFocusLeave` (`internal/use-listbox-popup.ts:87`) uses native listeners precisely so
    the Popup's `onFocus`/`onBlur` are not owned. Precedent: `NavigationMenu.Item` (navigation-menu.md
    349) does the same. Either switch to prop-form handlers and omit `onFocus`/`onBlur` (as
    `Combobox.Chips` does), or record the exception (and NavigationMenu's) in conventions 1.5/7.4.
    Not blocking; worth an architect call.
L2. Test gap: the Popup's null-`relatedTarget` path (focus in Popup content, press on a
    non-focusable page area or a label) is untested — the mutation above survives. Add a jsdom row
    in `combobox-focus-loss.test.tsx`: focus `inside`, then `fireEvent.focusOut(inside,
    { relatedTarget: null })` with body active -> text reverts after the task; and the label-press
    variant keeps the text.
L3. `combobox.md` 7.1 last paragraph still says the content probe "never fires because nothing
    inside the popup ever holds focus", right after the new paragraph saying consumer content and
    scrollers can hold focus. Reword (it can fire for consumer content).
L4. `listbox-tab-stop.browser.test.tsx` wrapper row: the first-Tab-lands-on-wrapper branch is
    optional, so if an engine stops making the wrapper a Tab stop the row silently stops testing
    the Popup listener. Assert the branch is taken when `browserName !== "webkit"`.
L5. Nits: `combobox-popup.tsx:172` and `multi-select-popup.tsx:159` comments contain literal
    `\`` escapes (`\`scrollable-region-focusable\``); the new JSDoc "Owned keys" lines run past
    100 columns.
L6. A11y note (no action): the List is now script-focusable; an AT that moves system focus to it
    would leave keyboard handling on the input. Chromium/Firefox already made a scrolling List
    focusable before, so not a regression; Menu.Popup is the same.

Out of scope: WebKit Shift+Tab from an open MultiSelect Trigger (#302).
