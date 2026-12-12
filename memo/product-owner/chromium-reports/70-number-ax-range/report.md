# #70 (a): number input without min/max shows valuemin/valuemax 0/0

Repro: [`memo/platform-researcher/chromium-reports/70-number-ax-range/repro.html`](../../../platform-researcher/chromium-reports/70-number-ax-range/repro.html)

## Verdict

**Don't file as an assistive-technology bug; it isn't one.** Only DevTools shows 0/0. Optional:
a small DevTools display bug, low priority.

## In one sentence

DevTools' Accessibility pane shows "min 0, max 0" for spin buttons that have no range, but the
tree Chrome actually gives to screen readers has no min/max.

## What happens

For `<input type=number>` without `min`/`max`, and for a `role=spinbutton` element without
`aria-valuemin`/`aria-valuemax`, DevTools' Accessibility pane (and CDP
`Accessibility.getFullAXTree`) shows valuemin 0 and valuemax 0. In `chrome://accessibility`, the
same input has no `minValueForRange`/`maxValueForRange`, which is correct. A number input with
`min=1 max=10` shows 1 and 10 everywhere. Cause: `inspector_type_builder_helper.cc` always
emits valuemin/valuemax from `GetFloatAttribute()`, which returns 0 when the attribute is absent.
The Windows UIA `get_Minimum` returns an error when it is absent, so screen readers never see 0.

## What should happen, and why

DevTools should leave the rows out (or show them empty) when the node has no min/max, matching
the real tree. HTML-AAM maps `min`/`max` to aria-valuemin/valuemax only when they are present.

## Why it matters

Only to developers: DevTools suggests a broken 0-to-0 range that isn't there. That misled our
own research.

## Steps to reproduce

1. Open `repro.html`. In DevTools > Elements select input A > Accessibility tab: min/max 0/0.
2. Do the same for B (ARIA spin button without a range): also 0/0.
3. C (`min=1 max=10`): 1/10.
4. Open `chrome://accessibility`, find the tab, "Show accessibility tree": A has no
   minValueForRange/maxValueForRange.

## Paste-ready crbug fields (only if you want to file the DevTools bug)

- **Title:** DevTools Accessibility pane shows Min/Max value 0 for range widgets that have no min/max
- **Component:** Platform>DevTools>Accessibility
- **Chrome version tested:** 160.0.8195.7 (also 156.0.8078.4)
- **OS:** Linux
- **Description:**

```
Steps: open repro.html, select input A (<input type=number> without min/max) or B
(role=spinbutton without aria-valuemin/max), open the Accessibility tab.
Expected: no min/max rows, as in chrome://accessibility (no minValueForRange/maxValueForRange).
Actual: valuemin 0, valuemax 0 (also in CDP Accessibility.getFullAXTree).
Cause: inspector_type_builder_helper.cc adds Valuemin/Valuemax from
node_data.GetFloatAttribute() even when the attribute is absent.
```

## Notes for us

- Probes: `probes/22-chromium-reports/ax.cjs` (CDP 0/0) and `chrome-accessibility-tree.cjs`
  (real tree, no min/max). The #70 issue text and docs/research/wave6.md said "exposes to AT";
  wave6.md is corrected.
