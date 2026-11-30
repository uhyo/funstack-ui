## What's Changed

These are the fixes from the fifth dogfooding run, which built a TanStack Start app under a strict CSP with an Arabic RTL locale and ran axe-core over it.

### Breaking Changes

Accessibility markup changed. This only matters if your tests or styles select on these attributes.

- **`aria-controls` on Combobox and MultiSelect** (#236): `Combobox.Input`, `Combobox.Trigger` and `MultiSelect.Trigger` render it only while the List is mounted, and the server HTML of a closed one no longer has it.
  - The old value pointed at an element that wasn't in the page, which axe reported as critical on `Combobox.Trigger`.
  - Migration: tests that read `aria-controls` from a closed combobox should open it first.
- **`aria-controls` on Tabs** (#241): `Tabs.Tab` renders it only while its Panel is mounted. With the default `keepMounted={false}`, unselected tabs have no `aria-controls` after hydration, and a tab whose switch is still pending gets it once its Panel mounts. Server HTML is unchanged.
  - Migration: find a tab's panel through the panel's `aria-labelledby`, or select the tab first.

### Features

- **Combobox follows a language switch** (#239). A controlled `inputValue` that you rewrite, with no keystroke or pick behind it, becomes the selected value's label, so a locale switch no longer needs `key`. Change the text and `value` in the same update.
- **`aria-controls` in the prop types** (#236). `Combobox.Input`, `Combobox.Trigger` and `MultiSelect.Trigger` now declare `aria-controls` in their props. The runtime already merged your tokens.

### Fixes

- **Combobox `allowCustomValue`** (#239). When an Option re-rendered with a new label, for example after a locale switch, a blur or Enter no longer commits the old text as a custom value.
- **Tabs re-renders** (#241). A change in which panels are mounted re-renders only the tabs, not the panels, even when the Root's `children` is a function.

### Documentation

- **CSP:** a table of how each framework hands the nonce to React: TanStack Start, React Router, Next.js and FUNSTACK Static. It includes a worked TanStack Start server entry, and states exactly which `csp-nonce` meta attribute Vite reads (#238).
- **Vite dev:** an import added while the dev server runs can load two copies of React during dependency re-optimization. The fix is `optimizeDeps.include` (#238).
- **React Router guide** now targets v8, with notes for v7 (#240).
- **RTL and Combobox:** Menubar is listed under right-to-left mirroring, and the Combobox page explains how to switch languages (#238, #239).
- **Firefox crash:** a Firefox content-process crash when axe runs after a Playwright 1.65 name lookup is a Firefox bug, fixed in Firefox 160 (#237). This repo stays on Playwright 1.64 and skips 1.65.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.2...0.1.0-beta.3
