# Collection base: inline Listbox, TagGroup, Tree, Table/Grid, virtualization, drag and drop (#319)

Research date: **2026-12-12**. Builds on [select-combobox.md](./select-combobox.md) (real
`<select>` vs APG listbox, `aria-activedescendant` for Combobox),
[wave23-hovercard-select-multiple.md](./wave23-hovercard-select-multiple.md) (`<select
multiple>` and base-select listbox status), [wave6.md](./wave6.md) and
[modern-platform-survey.md](./modern-platform-survey.md) (`focusgroup`),
[interaction-wave11.md](./interaction-wave11.md) (pointer capture, touch),
[react-async-apis.md](./react-async-apis.md) and
[view-transition-mount-cost.md](./view-transition-mount-cost.md). Their findings are not repeated.

| Engine | Stable | Date | Next |
| --- | --- | --- | --- |
| Blink | Chrome 159 (159.0.8154.59) | 2026-12 | 160 rolling out (160.0.8195.19), stable 2027-01-05 |
| Gecko | Firefox 162 | 2026-12-08 | 163 on 2027-01-12 |
| WebKit | Safari 27.2 | 2026-10-26 | 27.3 beta 2 (2026-12-07) |

Sources: MDN browser-compat-data 8.1.13 (timestamp 2026-12-10), Chromium
`runtime_enabled_features.json5` on the M160 branch (8195) and `main`, chromiumdash, the WebKit
and Mozilla standards-positions data, Bugzilla (Mozilla, WebKit) and the Chromium issue tracker
over REST, the WHATWG PRs on GitHub, Safari 27.3 beta release notes, ARIA-AT reports (GraphQL
API), `react-aria@3.54.0` and `react-dom@19.3.1` sources.

**Verified** = checked today against one of those primary sources, or measured by a probe.
Probes ran in Playwright Chromium 156.0.8078.4, **Chrome for Testing 159.0.8154.59 (current
stable)** and Firefox 157.0 (headless, Linux); Firefox 157 is five releases behind stable, so
Gecko results are marked as such where it matters. **WebKit cannot launch on this machine**, so
every WebKit row comes from sources only. Firefox AX trees were not read (only Chromium AX via
CDP). No screen reader was run; AT statements come from ARIA-AT, vendor bugs and the APG, and are
marked. Scripts and outputs: `memo/platform-researcher/probes/23-collection-base/`.

## Summary and verdicts

| Question | Verdict |
| --- | --- |
| 1. Inline listbox on `<select multiple>` / `<select size>` + `appearance: base-select` | **Not yet.** Chromium only (WebKit bug 304004 NEW, Gecko prefs only). In Chrome 159 a base-select `multiple` has a dead extra Tab stop and no range selection, options are text-only for AT, and nested interactive content is invalid. Build an **ARIA listbox on elements** |
| 2. `focusgroup` | **Adopt behind experimental flag** for the listbox case at most (Chromium 150+, flag `Focusgroup` stable; spec PR whatwg/html#11723 open; Gecko meta bug only; WebKit position none). It needs explicit roles (inferred `option` has no name and drops `aria-selected`), has no typeahead, PageDown or selection, and no `tree`. `grid` (FocusgroupV2) is **not yet** (experimental, partial) |
| 3. Tree | **ARIA `tree`** for plain items, **`treegrid`** when rows hold controls or columns. Nested `<details>` is a disclosure, not a tree (verified AX). AT support is uneven and nobody publishes current cross-AT data for trees |
| 4. Table / Grid | **Native `<table>` always.** Sort = `aria-sort` on `<th>` + a `<button>`. Add `role="grid"` only for real cell navigation or row selection. Table semantics survive `display: grid/contents/block` (Chromium verified, WebKit fixed 2023), so a virtualized table can stay a `<table>`. Nothing new natively |
| 5. TagGroup | No native widget. **Non-selectable tags: a plain list with a real remove `<button>` per tag** (no composite). **Selectable tags: ARIA `grid`** (row + gridcell, remove button inside), as React Aria does |
| 6. Virtualization | **Adopt `content-visibility: auto` + `contain-intrinsic-size: auto <h>`** as the default for long collections (all engines; keeps rows in the DOM, AX tree and find-in-page). It does **not** remove React and DOM creation cost: 10k rows still take ~250-550 ms to mount. **JS windowing is still needed for several thousand rows and up**, as an opt-in with `aria-setsize`/`aria-posinset` or `aria-rowcount`/`aria-rowindex` |
| 7. Drag and drop | **Library DnD on Pointer Events** + a keyboard DnD mode + `ariaNotify()` announcements; HTML DnD only for data crossing the page boundary (files, other windows). Touch HTML DnD is missing in Firefox Android. No new platform DnD. `moveBefore()` **behind a flag** (no Safari) |
| 8. Focus model | **Roving tabindex with real DOM focus** for all inline collections. `aria-activedescendant` stays for Combobox-owned popups only. `scrollIntoView({ container })` is Chromium-only: scroll the collection's own scroller by hand |
| 9. React 19.3 | `useOptimistic` for removals and reorders with library-owned focus repair; `<ViewTransition>` per item only when the consumer opts in; `<Activity>` for collapsed Tree subtrees only when state must survive. React reorders with `insertBefore`, so Chromium fires focusout/focusin on a moved focused item |

**Changes the API design:**

- The collection base must own **DOM focus** (roving tabindex), not a virtual cursor. Combobox
  keeps `aria-activedescendant`, so the base needs two focus strategies behind one "active item"
  model, as React Aria's `shouldUseVirtualFocus` does.
- **TagGroup has two shapes** (plain list of buttons vs grid). Selection makes it a widget.
- **Table and Grid are one component with a mode**, not two DOM structures: `<table>` always,
  `role="grid"` only in interactive mode.
- **Virtualization is a separate opt-in** with different semantics (no find-in-page, explicit
  set sizes, focused row pinned). The default must keep everything in the DOM.
- **Drag and drop needs a non-drag alternative** (WCAG 2.5.7), so reorder must also be an
  action reachable from the keyboard (for example `moveAction` driven by keys or a menu).

---

## 1. Inline listbox: can `<select multiple>` / `<select size>` serve?

### 1.1 Support

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| Native `<select multiple>` / `size>1` listbox | yes | yes | yes |
| `appearance: base-select` on a listbox | 145 (chromestatus 6222145025867776) | prefs only (`dom.select.customizable_select.enabled`); enable-in-Nightly bug 2069977 NEW; meta 1944403 NEW | no; bug 304004 **NEW**, last change 2025-12-18 |
| Spec | whatwg/html PR #11758 "base appearance for list box select elements" **merged 2025-12-15** | | |
| Positions | (author) | positive (#1304) | **none** (#559) |

All verified (BCD, Bugzilla/WebKit REST, GitHub API). The listbox base appearance is specced but
shipped in one engine. Under the policy it is flag-only, and there is no fallback path that
looks the same: Firefox and Safari render the native, text-only listbox.

### 1.2 Behaviour (probes `select-listbox.mjs`, `select-listbox-keys.mjs`, `base-select-listbox-159.mjs`)

| | Native listbox (Chromium 156, Firefox 157) | base-select `size=5` (Chrome 159) | base-select `multiple` (Chrome 159) |
| --- | --- | --- | --- |
| DOM focus | the `<select>` | the **`<option>`** (roving) | `<select>` first, then the options |
| Tab in | one stop | lands on the selected (or first) option | **two stops**: the `<select>` itself, where arrows, Home/End and Space do nothing (only Ctrl+A works), then a second Tab into the options; Shift+Tab goes back to the dead stop |
| Arrows | move **and select** | move focus only | move focus only |
| Space | nothing | selects | toggles |
| Shift+Arrow / Shift+click | extends a range (multiple) | n/a | **no range selection** |
| Plain click (multiple) | replaces the selection | n/a | toggles |
| Typeahead | Firefox yes; Chromium headless: no movement observed (likely a harness artefact, not concluded) | first letter moves focus | first letter moves focus |
| `:focus-visible` | on the select | on the option after keys, not after a click | same |
| Rich option content | parsed (relaxed parser), rendered as text | rendered | rendered |
| AX name of a rich option | flattened text (`"*Apple desc 0x"`, Chromium CDP) | same flattened text | same |
| A `<button>` inside an option | not rendered in Chromium; **rendered and clickable in Firefox** | focusable and clickable, and the click also toggles the option | same |
| Form value | native | native | native |

Chrome 156 and 159 behave identically. Chromium issue 504672127 ("appearance base `<select
multiple>` sequential navigation is asymmetric") is marked FIXED, but the dead `<select>` stop is
still there in 159.

### 1.3 What is missing for a collection base

Even in Chromium, a base-select listbox lacks: range selection, a single Tab stop for
`multiple`, a selection-follows-focus option, any way to expose structure (an option's name is its
whole text; interactive content in an option is invalid and not exposed as a control), async or
Suspense loading, virtualization, drag and drop, sections beyond `<optgroup>`, horizontal or grid
layout, and Firefox/Safari support. Form participation is its only real advantage, and the
library already solves that for MultiSelect with hidden inputs.

**Verdict: not yet. Build an ARIA listbox** (`role="listbox"` / `role="option"`,
`aria-multiselectable`, `aria-selected`, `aria-disabled`) on the existing listbox internals
(`use-listbox-option.ts`, `use-option-registry.ts`, `typeahead.ts`). For forms, render hidden
inputs as MultiSelect does. Re-check when WebKit 304004 or Gecko 2069977 moves.

---

## 2. `focusgroup`

### 2.1 Status

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| `focusgroup` (V1: `toolbar`, `tablist`, `radiogroup`, `listbox`, `menu`, `menubar`) | 150 (BCD); flag `Focusgroup` **stable** on M160 and main | not implemented; meta bug 2070976 NEW (last change 2026-11-26); position **positive** (#1348) | not implemented; no bug; position **none** (#171) |
| `focusgroup="grid"` (FocusgroupV2) | flag `FocusgroupV2` **experimental** on M160 and main | – | – |
| `focusreset` event (focused element removed) | flag `FocusResetEvent` **experimental** | bug 2081188 UNCONFIRMED; position none (#1469) | bug 327387 NEW; position none (#732) |
| Spec | whatwg/html PR #11723 **open** (updated 2026-12-10). `focusreset`: PR #13050 open | | |

All verified. Detection: `"focusGroup" in HTMLElement.prototype` (camelCase, issue #43).

### 2.2 Fit for collections (probes `focusgroup-collection.mjs`, `focusgroup-option-name.cjs`; Chrome 156 and 159 identical)

| Behaviour | `focusgroup="listbox"` |
| --- | --- |
| Items | Only focusable items in the sequential order participate: **items with `tabindex="-1"` are skipped**; every item needs `tabindex="0"` (the browser collapses them to one stop). A roving `-1/0` scheme cannot be reused on the native path |
| Keys | ArrowUp/Down (block axis only; ArrowRight ignored), Home/End. **No PageUp/PageDown, no typeahead** |
| `hidden` item | skipped |
| `aria-disabled` item | focusable (APG-correct) |
| Nested `<button>` inside an item | becomes a participant of the same sequence |
| Memory | Tab out and back re-enters on the last item |
| **Inferred roles** | container `listbox` named from `aria-label`; items get role `option` but **an empty accessible name and no `selected` state**, even with `aria-selected="true"`. Explicit `role="option"` gives the name and state. Upstream item (not found on the Chromium tracker) |
| Removing the focused item | focus goes to `<body>`; no `focusreset` (flag off). Chromium issue 540028209 "focusgroup should provide an easy way to preserve focus within the list upon deletion" is ASSIGNED |
| Selection | none; authors own `aria-selected` |

`focusgroup="grid"` with `--enable-blink-features=FocusgroupV2` on a `<table role=grid>`:
arrows move between cells in two dimensions, but **Home/End/Ctrl+Home/Ctrl+End/PageDown do
nothing** in 159. The V2 explainer (updated 2026-08-10) scopes it to rectangular, spanless grids;
virtualized grids, ragged rows and **treegrid are future work**. There is **no tree token** in
either version, and a nested focusgroup opts out of its ancestor, so a tree cannot be expressed.

**Verdict.** The JS roving model is the base. `experimental_focusgroup` for the inline Listbox
(as on Tabs, Toolbar and Menu.Popup) is possible but buys little: arrows and Home/End only,
explicit roles still needed, typeahead and PageUp/PageDown still JS. Grid and tree: not yet.

---

## 3. Tree

### 3.1 Native options

- **Nested `<details>`**: Chromium exposes each as `group` + `DisclosureTriangle` (expanded
  state), with no level, position, tree role or selection (verified, `tree-grid-ax.mjs`). Arrow
  keys do nothing, each summary is a Tab stop. It is a good **zero-JS navigation outline** (docs
  sidebar), but not an APG tree. Under the policy it is a legitimate "use the platform" choice for
  a non-selectable outline.
- **No native tree element or proposal** in WHATWG/Open UI (none found on the standards-position
  lists).

### 3.2 ARIA tree vs treegrid

| | `tree` / `treeitem` / `group` | `treegrid` (rows with `aria-level`, cells) |
| --- | --- | --- |
| Use when | items are labels (file tree, nav tree, selectable categories) | rows contain controls, or there are columns |
| Item content | children presentational for the name; no interactive descendants | cells can hold controls |
| Chromium AX (verified) | nested `role=group`: level computed (`level=1/2`), expanded from `aria-expanded`; a flat DOM with explicit `aria-level` works the same, which is what virtualization needs | rows get `level` and `expanded`; cells become `gridcell` |
| React Aria 3.54 (verified, source) | not used | `useTree` renders `role="treegrid"` (its Tree items may contain buttons and checkboxes) |

`aria-posinset`/`aria-setsize` are not visible through CDP's AX properties, so Chromium's
computed position was not verified; set them explicitly when the DOM is flat or windowed.

### 3.3 AT support (not tested here)

There is **no current cross-AT data for tree, treegrid or listbox**: ARIA-AT has no test plan
for them (its APG plans include only `minimal-data-grid` among these patterns; verified via the
repository and GraphQL API). a11ysupport.io data for these roles dates from 2019-2021. What is
known:

- ARIA-AT `minimal-data-grid` (candidate, 2026-07-29): MUST assertions passed **JAWS+Chrome
  67/80, NVDA+Chrome 68/80, VoiceOver+Safari 49/66**. Even a minimal grid has gaps everywhere,
  VoiceOver most.
- WebKit bug 256104 "WebKit/VO buggy when handling aria-activedescendant in grids" (NEW since
  2023) and 209076 "aria-selected options in listboxes not properly announced" (NEW).
- Chromium issue 332941738 "VoiceOver announces the focused option as selected in an ARIA
  listbox using aria-multiselectable" (NEW, updated 2026-11).
- Safari 27.3 beta fixes "list, table, **tree**, and canvas content omitted from the accessible
  name or description when referenced by `aria-labelledby`/`aria-describedby`" and "VoiceOver
  announcing every focused ARIA menu item as selected" (release notes, verified).

**Verdict.** ARIA tree for the Tree component, treegrid only for a "rows with actions/columns"
variant (decide in design). Plan manual AT testing for VoiceOver macOS and iOS before release;
no data source can replace it.

---

## 4. Table / Grid

| Question | Finding |
| --- | --- |
| New native table features | None shipped or in flight (no table entry in BCD changes, positions lists or WHATWG PRs found). `focusgroup="grid"` is the only related work (2.2) |
| `<table>` + `role="grid"` | Chromium keeps `columnheader`; cells become `gridcell`; `aria-selected` on rows is exposed (verified). Only grid/treegrid support row/cell selection, so selection requires the grid role |
| Plain table + sort | `<th aria-sort="ascending"><button>Name</button></th>`: Chromium exposes `columnheader` + `button` (verified). The established pattern for sortable tables (Roselli, "Sortable Table Columns", 2021; APG sortable table example) |
| Grid in screen readers | NVDA/JAWS switch to focus mode in a grid, so the reading-table commands are lost; reserve grid for spreadsheet-like or fully keyboard-driven data (Roselli 2020, 2023, 2024; Higley 2020). ARIA-AT numbers in 3.3 |
| Virtualized table layout | A `<table>` keeps its table semantics with `display: grid` + `subgrid` rows, `display: contents` rows or `display: block` everywhere (Chromium 156/159 verified, `table-display-ax.cjs`; WebKit bugs 257458 and 239479 fixed 2023-09; Roselli's table/display post updated 2023-10 reports all three engines working). Firefox not read here |
| `aria-rowcount` / `aria-rowindex` | reflected in all engines (BCD `ariaRowIndex` C81 F119 S12.1) |

**Verdict.** One Table component on `<table>`. Read-only and sortable mode: plain table
semantics, Tab through interactive content, sort buttons in headers. Interactive mode (cell
navigation, row selection): `role="grid"` on the same `<table>`, roving focus over cells
(APG data grid). Expose `aria-sort` from the sort state; announce sort changes with
`ariaNotify()` rather than relying on `aria-sort` changes being read.

---

## 5. TagGroup

No native tag/chip element exists or is proposed. Prior art (React Aria 3.54 source, verified):
`useTagGroup` builds on `useGridList` (`role="grid"`, each tag a `row` with one `gridcell`, the
remove button inside), Delete/Backspace remove the focused tag, and a live region (`aria-live`
on the group) reports changes.

Why not a listbox: `option` children are presentational, so a remove button inside an option is
not exposed as a button. A grid row can contain one.

Options for FUNSTACK UI:

| Shape | When | a11y |
| --- | --- | --- |
| `<ul>` of tags, each with a real `<button aria-label="Remove X">` | tags are not selectable | fully native, no composite keyboard model, works without JS for the markup; one Tab stop per remove button |
| `role="grid"` rows (React Aria) | tags are selectable or navigable as one widget | arrows between tags, Delete/Backspace, selection via `aria-selected` on rows |

**Removal and focus.** When the focused tag is removed, every engine drops focus to `<body>`
(Chromium verified for the focusgroup case; DOM rule). `focusreset` would report it but is
experimental (2.1). The library must move focus to the next (else previous, else the group's
fallback) **in the same commit** that removes the tag, and announce the removal with
`ariaNotify()` (Chrome 141, Firefox 150, Safari 27; already used by `internal/announce.ts`).

---

## 6. Virtualization

### 6.1 Support

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| `content-visibility: auto` | 85 | 125 | **26** (18-25 partial: skipped content not findable; WebKit bug 283846 fixed 2025-03) |
| `contain-intrinsic-size: auto <len>` (remembered size) | 117 | 117 | 17 |
| `ContentVisibilityAutoStateChangeEvent` | 108 | 125 | 18 |
| `overflow-anchor` (scroll anchoring) | 56 | 66 | **27** |
| `scrollIntoView({ container })` | 140 | no (position positive #1237, no bug found) | no (position support #502, no bug found) |

All BCD 8.1.13. Open WebKit bug 329700 (content-visibility section left unpainted after a
text-fragment navigation with a late stylesheet) is an edge case.

### 6.2 Measured (probe `virtualize/run.mjs`, React 19.3.1 production, grid rows of 3 cells in a 400 px scroller, median of 3)

| Rows | Mode | Chromium 156 commit / painted | Chrome 159 | Firefox 157 | DOM elements |
| --- | --- | --- | --- | --- | --- |
| 1,000 | all rows | 23 / 59 ms | | 25 / 68 ms | 4k |
| 1,000 | `content-visibility: auto` | 25 / 48 ms | | 28 / 77 ms | 4k |
| 3,000 | all rows | 42 / 140 ms | | 67 / 208 ms | 12k |
| 3,000 | `content-visibility: auto` | 46 / 100 ms | | 63 / 181 ms | 12k |
| 10,000 | all rows | 94 / 473 ms | 93 / 470 ms | 181 / 526 ms | 40k |
| 10,000 | `content-visibility: auto` | 94 / 294 ms | 86 / 264 ms | 167 / 552 ms | 40k |
| 10,000 | JS windowing (~25 rows) | 6 / 13 ms | 6 / 27 ms | 5 / 32 ms | 85 |

Other results at 10k rows: a one-row selection update with memoized rows took 11-30 ms in every
mode; jumping to the end painted in about 2 frames in every mode; `window.find()` found row
7777 with all rows mounted (with or without `content-visibility`) and not with windowing;
**Chromium's AX tree held all 10,001 rows with `content-visibility: auto`** (19 with windowing).

Reading: `content-visibility: auto` cuts Chromium's time to first paint by about 30-40 % at
3k-10k rows; Firefox 157 gained about 13 % at 3k and nothing at 1k or 10k (inferred: its cost
here is elsewhere; re-measure on Firefox 162). It never touches React's render and DOM creation
cost, which is linear. At 1k rows a full mount paints in under 80 ms in both engines; at 3k it
is 100-180 ms; at 10k it is 250-550 ms, too slow for mounting on interaction. These are simple
3-cell rows on a fast desktop; real rows and phones cost more.

### 6.3 Recommendation

- **Default (no virtualization prop):** every item in the DOM, the library CSS recipe sets
  `content-visibility: auto; contain-intrinsic-size: auto <estimated size>` on items. Free:
  find-in-page, AX tree with real set sizes, `scrollIntoView`, scroll anchoring (all engines now),
  typeahead and Ctrl+A over real DOM, no `aria-setsize`.
- **Opt-in windowing** for large data: render the visible slice plus overscan, keep the focused
  item (and selection anchor) mounted, set `aria-setsize`/`aria-posinset` (listbox, tree) or
  `aria-rowcount`/`aria-rowindex` (grid, table; `aria-rowindex` is 1-based and counts the header
  row), and implement typeahead, Home/End, PageUp/PageDown and select-all on the data model, not
  the DOM. Find-in-page and AT browse mode see only the slice: document this.
- **Not shown to work natively:** windowing without JS. A hybrid (row shells in the DOM, content
  filled on `contentvisibilityautostatechange`) still creates N elements; it was not measured.

---

## 7. Drag and drop

| Mechanism | Desktop | Touch | Keyboard / AT | Notes |
| --- | --- | --- | --- | --- |
| HTML DnD (`draggable`, `dragstart`/`drop`, `DataTransfer`) | all engines | Chrome: `TouchDragAndDrop` enabled by default on Android, ChromeOS, Windows, Linux (flags file comment, M160). iOS/iPadOS Safari: supported (inferred from Apple docs; not verified today). **Firefox Android: no**, bug 1764177 NEW | none | Native drag image, cross-window and file drops. Styling of the drag image is limited (`setDragImage`); no autoscroll control; pointer events stop after `dragstart` (Chromium `SuppressPointerStreamAfterDrag` stable; WebKit position none #598) |
| Pointer Events + pointer capture | all | all (needs `touch-action` and a long-press or handle to tell drag from scroll; `interaction-wave11.md` touch findings) | none | Full control of preview, drop indicators, autoscroll, reorder within a collection. The library already has pointer-capture helpers |
| Keyboard DnD (library) | – | – | yes | No APG pattern; `aria-grabbed`/`aria-dropeffect` are deprecated (ARIA 1.1). React Aria's model: start with a key, move between drop targets, Enter drops, Escape cancels, with announcements. Announce through `ariaNotify()` |

Platform work: nothing new for DnD itself. `Element.moveBefore()` (state-preserving move: focus,
iframes, animations) is Chrome 133 and Firefox 144; **Safari no** (WebKit bug 281223 ASSIGNED,
"Enable moveBefore() in Preview" 333759 opened 2026-12-08; position support #375; Mozilla
positive #1053). react-dom 19.3.1 does not call `moveBefore` (verified, no occurrence in the
production build).

**WCAG 2.5.7 Dragging Movements (AA)** requires a single-pointer alternative for any drag, so
reorder must also exist as an action (buttons, a menu, or keyboard moves).

**Verdict.** Pointer Events for in-collection drag (reorder, move between collections), with
keyboard DnD and a non-drag action as first-class paths. HTML DnD only as an adapter for external
data (files dropped in, items dragged out). Later wave.

---

## 8. Focus model, scrolling, typeahead

### 8.1 Roving tabindex vs `aria-activedescendant`

| | Roving tabindex (DOM focus) | `aria-activedescendant` |
| --- | --- | --- |
| `:focus-visible` | native: after a pointer click on an item `false`; a script `focus()` inside a keydown handler `true`; a script `focus()` after a click `false`; `focus({ focusVisible })` overrides (Chromium 156/159, Firefox 157 verified; BCD C145 F104 S18.4). Safari 27.3 beta fixes ":focus-visible shown after `focus()` inside an already focused ancestor" | none on the item; style by data attribute |
| Interactive content in items (TagGroup remove, grid cells) | works | impossible: the controls never get focus |
| Scrolling the item into view | `focus()` scrolls (centres the item, both engines) | library scrolls |
| Virtualization | focused item must stay mounted | active item must stay mounted (the id must resolve) |
| AT data | ARIA-AT `menu-button-actions` (roving) VoiceOver+Safari MUST 60/63; `-active-descendant` 52-57/63; radiogroup: same scores either way; JAWS/NVDA equal | WebKit 256104 (VO + activedescendant in grids) NEW; earlier VO combobox bugs (select-combobox.md) |
| `focusgroup` compatibility | same model (DOM focus) | none |
| Needed for | inline collections | Combobox (focus must stay in the input) |

**Recommendation: roving tabindex for all inline collections**; keep `aria-activedescendant`
for Combobox and MultiSelect popups (existing `use-active-option.ts`).

### 8.2 Scrolling (probe `focus-scroll.mjs`; list partly below the fold in a scrolled page)

| Call | Chromium 156 / Chrome 159 | Firefox 157 |
| --- | --- | --- |
| `item.focus()` | list scrolls, item centred; page not scrolled here | same |
| `focus({ preventScroll: true })` | no scroll | no scroll |
| `scrollIntoView({ block: "nearest" })` | list **and page** scroll | list and page scroll |
| `scrollIntoView({ block: "nearest", container: "nearest" })` | **list only** | `container` ignored: list and page scroll |
| Return value | a Promise (BCD: Chrome 150) | `undefined` |
| `scrollIntoViewIfNeeded` | exists (non-standard) | absent |

Recommendation: on keyboard moves call `focus({ preventScroll: true })` and scroll the
collection's own scroll container by hand (compute the item's offset against the scroller and
set `scrollTop`/`scrollLeft`), which is what `container: "nearest"` does natively in Chromium. Use
`container` when Firefox and Safari ship it (no bugs filed yet). Never use
`scrollIntoViewIfNeeded`.

### 8.3 Typeahead

No native typeahead for ARIA collections: `focusgroup` has none (verified). Native `<select>`
has its own. Keep `internal/typeahead.ts`; with windowing, search the data model's text values.

---

## 9. React 19.3

- **`useOptimistic` for removal** (TagGroup `removeAction`, list item delete): the item
  disappears in the optimistic commit and comes back if the action rejects. The focus repair of
  section 5 must run in that same commit (layout effect), and the reverse case (the item
  re-appears) must not steal focus.
- **Reorder and focus** (probe `reorder-focus/run.mjs`): moving a focused `<button>` in a keyed
  list keeps it as `document.activeElement` in Chromium 156 and Firefox 157 (react-dom restores
  the focused element after commit), but **Chromium fires `focusout`/`focusin` when the focused
  node itself is moved** (3 of 5 cases); Firefox fired none. Collection code must not treat that
  blur as "focus left the collection" (for example clearing the active item or committing an
  edit). `moveBefore()` would avoid it, but React does not use it.
- **`<ViewTransition>` for reorders**: a keyed `<ViewTransition>` per item animates position
  changes in a transition (`update`, react-async-apis.md). Follow the #35 rule: render it only when
  the consumer passes `transition`. With `content-visibility: auto`, offscreen items are cheap to
  capture but every mounted named item still gets a `view-transition-name`; with 10k items that is
  10k captured groups. Measure before enabling per-item transitions on large collections
  (inferred). During a view transition the document does not take pointer input, so do not run
  one per pointer move while dragging; animate the drop only.
- **`<Activity>`** for Tree: a collapsed subtree is normally unmounted. `<Activity
  mode="hidden">` keeps its state (expanded descendants, inputs) with `display: none` (not in the
  AX tree or find-in-page). Use it only when that state matters; with windowing, collapsed rows are
  never rendered anyway.

---

## Upstream items (do not file; for a repo issue, human task)

- **Chromium:** with `focusgroup="listbox"`, an item whose `option` role is inferred has an
  empty accessible name and ignores `aria-selected` (Chrome 159, `focusgroup-option-name.cjs`).
  No existing issue found.
- **Chromium:** base-select `<select multiple>` still has a dead Tab stop on the `<select>` in
  159 after issue 504672127 was fixed; Shift+Arrow and Shift+click do not extend a range.
- **Chromium:** `focusgroup="grid"` (FocusgroupV2, experimental) ignores Home/End/Ctrl+Home/
  Ctrl+End in 159 (may simply be unfinished).
- Track: whatwg/html #11723 (focusgroup), #13050 (`focusreset`); WebKit 304004, 281223, 333759;
  Gecko 2070976, 2069977, 1764177, 2081188; Chromium 540028209, 332941738; CSSOM View
  `container` in Firefox/WebKit (positions #1237, #502).

## References

- MDN browser-compat-data 8.1.13 (2026-12-10): https://github.com/mdn/browser-compat-data
- Chromium `runtime_enabled_features.json5` (branch 8195 = M160, main): https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/platform/runtime_enabled_features.json5
- chromiumdash releases: https://chromiumdash.appspot.com/fetch_releases?channel=Stable&platform=Windows&num=2
- whatwg/html PR #11723 focusgroup: https://github.com/whatwg/html/pull/11723 ; #13050 focusreset: https://github.com/whatwg/html/pull/13050 ; #11758 listbox base appearance (merged): https://github.com/whatwg/html/pull/11758 ; #12069: https://github.com/whatwg/html/pull/12069
- Open UI scoped focusgroup explainer (2026-07-28): https://open-ui.org/components/scoped-focusgroup.explainer/ ; Focusgroup V2 (grid) explainer (2026-08-10): https://open-ui.org/components/focusgroup-v2.explainer/
- Standards positions: WebKit https://github.com/WebKit/standards-positions (#171 focusgroup, #375 moveBefore, #502 scrollIntoView container, #559 listbox, #598 pointer suppression, #732 focusreset); Mozilla https://github.com/mozilla/standards-positions (#1053, #1237, #1304, #1348, #1469)
- WebKit bugs: 304004, 281223, 333759, 283846, 329700, 256104, 209076, 257458, 239479 (https://bugs.webkit.org/show_bug.cgi?id=NNN)
- Bugzilla: 2070976, 2069977, 1944403, 2081188, 1764177 (https://bugzilla.mozilla.org/show_bug.cgi?id=NNN)
- Chromium issues 504672127, 540028209, 332941738 (https://issues.chromium.org/issues/NNN)
- Safari 27.3 beta release notes (2026-12-07): https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes
- ARIA-AT reports (minimal-data-grid, radiogroup and menu-button roving vs active-descendant): https://aria-at.w3.org/reports ; plans: https://github.com/w3c/aria-at/tree/master/tests/apg
- WAI-ARIA APG patterns: Listbox https://www.w3.org/WAI/ARIA/apg/patterns/listbox/ , Tree View https://www.w3.org/WAI/ARIA/apg/patterns/treeview/ , Treegrid https://www.w3.org/WAI/ARIA/apg/patterns/treegrid/ , Grid https://www.w3.org/WAI/ARIA/apg/patterns/grid/ , Sortable table https://www.w3.org/WAI/ARIA/apg/patterns/table/examples/sortable-table/ , keyboard interface (roving tabindex vs activedescendant) https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/
- Adrian Roselli: ARIA Grid As an Anti-Pattern (2020) https://adrianroselli.com/2020/07/aria-grid-as-an-anti-pattern.html ; Don't Turn a Table into an ARIA Grid Just for a Clickable Row (2023) https://adrianroselli.com/2023/11/dont-turn-a-table-into-an-aria-grid-just-for-a-clickable-row.html ; Be Careful Using 'Grid' (2024) https://adrianroselli.com/2024/07/be-careful-using-grid.html ; Tables, CSS Display Properties, and ARIA (updated 2023-10) https://adrianroselli.com/2018/02/tables-css-display-properties-and-aria.html
- Adrian Roselli, Sortable Table Columns (2021): https://adrianroselli.com/2021/04/sortable-table-columns.html
- Sarah Higley, Grids Part 1: To grid or not to grid (2020): https://sarahmhigley.com/writing/grids-part1/
- web.dev, content-visibility: https://web.dev/articles/content-visibility
- WCAG 2.2, 2.5.7 Dragging Movements: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
- React Aria drag and drop (keyboard and screen reader model): https://react-spectrum.adobe.com/react-aria/dnd.html ; source `react-aria@3.54.0` `dist/private/{tag,tree,gridlist,table,listbox}/*.mjs`
- react-dom 19.3.1 production build (no `moveBefore`)
- Probes: `memo/platform-researcher/probes/23-collection-base/` (README lists each script)
