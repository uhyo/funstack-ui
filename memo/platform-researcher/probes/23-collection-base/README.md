# Probes: collection base (#319), 2026-12-12

Playwright Chromium 156.0.8078.4, Chrome for Testing 159.0.8154.59 (current stable; pass its path
as `CHROME=` or as the first argument where noted) and Firefox 157.0, headless, Linux. WebKit
cannot launch locally. Scripts resolve `playwright` from the main checkout's `packages/ui`;
outputs are next to them.

| Script | Question |
| --- | --- |
| `select-listbox.mjs` | `<select multiple>` / `size` native vs `appearance: base-select`: keys, mouse, form value, rich content, a `<button>` inside an option, Chromium AX (first pass; shift-click rows there are invalid because the option was scrolled out) |
| `select-listbox-keys.mjs` | Same with plain / rich / button options, options scrolled into view before clicks; native typeahead |
| `base-select-listbox-159.mjs` | base-select listbox keyboard in Chrome 159: Tab entry (dead `<select>` stop for `multiple`), arrows move focus only, Space, no range selection |
| `focusgroup-collection.mjs` | `focusgroup="listbox"`: participants (tabindex=-1 items skipped), keys, hidden / aria-disabled, memory, removing the focused item; `focusgroup="grid"` with and without `--enable-blink-features=FocusgroupV2` |
| `focusgroup-option-name.cjs` | Inferred `option` role has no name and no `selected` state; explicit role does |
| `tree-grid-ax.mjs` | Chromium AX: ARIA tree (nested / flat with `aria-level`), nested `<details>`, table + `aria-sort`, `role=grid`, treegrid, sliced listbox/grid |
| `table-display-ax.cjs` | `<table>` semantics under `display: grid` + subgrid / contents / block |
| `focus-scroll.mjs` | `focus()`, `preventScroll`, `scrollIntoView({ container: "nearest" })` in a list below the fold; `:focus-visible` after click vs script focus in keydown; `focusVisible` option |
| `virtualize/run.mjs` (+ `app.jsx`) | React 19.3.1 production, N rows (env `N`, default 10000): all rows vs `content-visibility: auto` vs JS windowing; mount, update, jump, `window.find()`, Chromium AX row count. Outputs `run.output.txt` (10k), `run-1000`, `run-3000` |
| `reorder-focus/run.mjs` (+ `app.jsx`) | Keyed reorder with the moved item focused: focus kept, but Chromium fires focusout |
