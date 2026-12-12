# Probes for chromium-reports 34, 44, 58, 70 (2026-12-12)

Chromium 156.0.8078.4 (repo Playwright 1.64.1) and 160.0.8195.7 (Playwright 1.66 alpha in a
scratch dir), Firefox 157.0. WebKit cannot launch locally; WebKit behaviour read from source.
Pass the Playwright package directory as the first argument.

- `ax.cjs` - CDP `Accessibility.getFullAXTree`: `modal` of `<dialog popover>` (auto, manual),
  `show()`, `showModal()`, `aria-modal=false`; `valuemin`/`valuemax` of spin buttons.
- `chrome-accessibility-tree.cjs` - reads the real (browser-side) tree from `chrome://accessibility`
  (`channel: "chromium"`): a number input without min/max has no `minValueForRange` /
  `maxValueForRange`, so the CDP 0/0 is a display artifact (`inspector_type_builder_helper.cc`
  emits `GetFloatAttribute()` unconditionally; it returns 0 when absent).
- `number-comma.cjs` - what the field shows after typing / inserting `1,5` in an en-US UI.
  Chromium filters the comma keystroke (`NumberInputType::FilterBeforeTextInserted`).
- `repros.cjs` - drives the `chromium-reports/*/repro.html` files and prints their results.
