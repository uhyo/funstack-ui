# Review: dev/236 (e1c1d526), combobox `aria-controls` only while the List is mounted

Verdict: **acceptable with fixes** (no blocking finding; S1 should land before closing #236).

## Verified
- Sources. ARIA ED: w3c/aria#1335 "Add a conditional on when aria-controls is needed", merged
  2020-12-16. It adds "When the popup is displayed" and moves `aria-controls` from required to
  supported on `combobox`. The mcking65 quote matches. APG combobox: "Note that aria-controls only
  needs to be set when the popup is visible." (The same paragraph also says "it is valid to
  reference an element that is not visible". That covers hidden elements, not missing ones, so
  the change does not conflict with it.) axe-core 4.14.1 `axe.js`: the `aria-controls` idref
  precheck passes when `aria-expanded="false"` or `aria-selected="false"`, and needs review with
  `aria-haspopup`. `aria-required-attr` exempts `isClosedCombobox` only, and the `combobox`
  standard requires `aria-expanded` and `aria-controls`.
- Mechanism. The List registers in a layout effect, and its `setPresent` flushes in the same
  commit as `showPopover()`. `aria-expanded` follows the `toggle` task, so on open the reference
  always comes first. Probe: MutationObserver plus rAF over open and close by Trigger, typing,
  Escape, ArrowDown and Enter, plain and with `keepMounted`, Combobox and MultiSelect, Chromium
  and Firefox. No dangling token and no expanded-without-reference state, except S3 (with
  `transition`).
- The close hold keeps the List, and so the reference, while the exit animates. The element
  exists, so nothing dangles.
- Consumer tokens. The owned key is omitted while absent, so `mine` is kept exactly and merged
  as `mine <list>`.
- CHANGELOG is append-only (0 removed lines). The branch is up to date with master.
- Tests fail without the fix. With the three owner lines reverted, 16 of the new jsdom rows fail,
  and the axe browser rows fail on Chromium and Firefox. With the fix: jsdom (part-references,
  field-references, combobox, multi-select) 679/679; browser (listbox-axe, combobox*,
  multi-select*, menubar) 14 files pass on Chromium and Firefox; `tsc` passes.

## Should fix
- **S1. Server HTML still dangles for every closed Combobox and MultiSelect.**
  `combobox-root.tsx:699`, `multi-select-root.tsx:309` (`usePartPresence()` starts at `true`,
  `use-part-presence.ts:30`). `renderToString` of a closed Root, with or without `keepMounted`,
  gives `<button aria-label=… tabindex="-1" aria-controls="_R_0_-list">` and the Input with the
  same token, while the Popup is empty. This is the default initial state of every page. axe on
  server HTML, a no-JS page, or the window before hydration still reports the critical
  `aria-valid-attr-value` on the Trigger: the finding #236 is about. Dogfood ran after hydration,
  so the fix covers what they saw.
  - The 1.1.1 rationale for keeping server references does not apply here. "The server cannot
    know whether a part rendered after the reader exists" is true for a Title, but not for the
    List. Combobox and MultiSelect are library-mode only, so a closed Popup renders no children:
    `null`, or a hidden `<Activity>` that Fizz does not serialise. The Root knows the List is
    absent.
  - Recommended: seed the presence with the popup's open state, e.g.
    `usePartPresence(initial = true)` → `useState(initial)`, called with `popover.committed`.
    The server and the hydration render see the same `open`/`defaultOpen`, so hydration still
    matches. A closed client mount also loses its settling re-render. Record it in 1.1.1 "Server
    HTML and hydration" as the one owner whose part's absence is known at render. Update the
    hydration row (`part-references.test.tsx:912`) to assert no `aria-controls` in closed server
    HTML, and add a `defaultOpen` row that keeps it.
  - If this is deferred instead, 1.1.1 and the combobox and multi-select docs must say that
    closed server HTML references the missing List until hydration (no-JS pages permanently).
    Track it in an issue.
- **S2. The reworded Tabs exception is factually wrong while a switch is pending.**
  `design/conventions.md:202-206` and `design/CHANGELOG.md:18460` say "The selected tab's panel
  is mounted". `tabs-tab.tsx:115` renders `aria-selected` from `ctx.optimistic`, but the Panel
  renders from `ctx.committed` (`tabs-panel.tsx:81`). During a pending `valueChangeAction`, or a
  suspending panel, the newly selected tab is `aria-selected="true"` with `aria-controls` naming
  an unmounted panel. axe's exemption does not apply then. Reword it: "except while a switch is
  pending: the optimistic tab names the panel that is about to mount". Behaviour is out of
  scope, but consider an issue.
- **S3. "`aria-expanded="true"` never appears without the reference" is overstated.**
  `design/conventions.md:177-179`, CHANGELOG #236 entry.
  1. With `Combobox.Popup transition`, the close commit unmounts the List inside the view
     transition, and the popup is hidden in that commit. The Input keeps `aria-expanded="true"`
     until the `toggle` task. The probe saw this on Trigger close and Enter accept, in Chromium
     and Firefox, for about one frame, with `:popover-open` already false. The stale
     `aria-expanded` after the hide is older than this change; before it, the token dangled
     instead.
  2. A List behind a suspending boundary (the jsdom row at `part-references.test.tsx` "a List
     behind a suspending boundary") gives an expanded combobox with no `aria-controls` while the
     fallback shows. axe `aria-required-attr` flags that. The old code got
     `aria-valid-attr-value` instead, so this is no regression.

  State the guarantee as "on open". Note the two cases, and that a Popup must render its List
  outside any Suspense boundary of its own for the reference to exist while shown.

## Nits
- N1. `part-references.test.tsx:932`: `if (listEl() === null) expectNoList();` lets the pending
  row pass whichever way the pending open renders. Assert the actual pending shape: List not
  mounted, `aria-expanded="false"`.
- N2. The axe browser rows assert `not.toHaveAttribute("aria-controls")` before running axe, so
  with the old code they fail on the attribute check, and axe's discriminating power was only
  checked by hand (developer memo). That is fine. Optionally add one server-HTML axe row once S1
  lands.
- N3. Out of scope, pre-existing: `ComboboxInputProps`, `ComboboxTriggerProps` and
  `MultiSelectTriggerProps` omit `"aria-controls"`, yet the runtime token-merges a consumer's,
  and the docs say "token-merged". It only compiles in JSX because TypeScript does not check
  hyphenated attribute names. Decide whether the key is consumer-settable and make the type and
  docs agree.
