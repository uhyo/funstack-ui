# Collection base (#319) working notes, 2026-12-12

- Stable: Chrome 159 (160 rolling out, 160.0.8195.19), Firefox 162 (BCD: current since
  2026-12-08), Safari 27.2 (27.3 beta 2 on 12-07).
- Chrome for Testing 159.0.8154.59 already in scratchpad `cft/`; use it for "current stable"
  rows, Playwright's bundled Chromium is 156.
- `focusgroup` participants must be `tabindex=0`; `-1` items are skipped. First run looked like
  "arrows jump to the nested button" because of that.
- Inferred `option` role in focusgroup listbox: empty name, `aria-selected` ignored. Not on crbug.
- base-select `multiple`: dead Tab stop on the `<select>` in 159 even though crbug 504672127 is
  FIXED. Shift-click rows in the first probe were bogus (option scrolled out of the 4-row box).
- Chromium headless never moved on native listbox typeahead; Firefox did. Did not chase it.
- CDP `getFullAXTree` does not expose posinset/setsize/sort/rowcount as properties.
- ARIA-AT GraphQL: `POST https://aria-at.w3.org/api/graphql` with
  `{ testPlanReports { testPlanVersion { phase testPlan { directory } } at { name } browser { name } metrics markedFinalAt } }`.
  Plans exist for minimal-data-grid and roving vs activedescendant (radiogroup, menu button);
  none for tree, treegrid, listbox.
- a11ysupport.io data is in its GitHub repo (`data/tests/...`), but tests date 2020-2021.
- react-dom restores focus after commit, so a moved focused node stays active; Chromium still
  dispatches focusout/focusin on the move.
- Firefox 157 got no paint gain from `content-visibility: auto` at 10k rows; re-measure on a
  current Firefox if it matters for the design.
