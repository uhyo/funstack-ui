# Review of refactor/270-a3 (head a913e630): one `WhenHidden` value

Reviewed 2026-12-05 against `memo/developer/refactor-270-overlay.md`, architect audit rank 3
and nested-popups.md 5 / 6.1.

## Verdict

**Merge.** Every production combination maps to the value that gives the same gate behaviour,
it is read at the same moments, and both former `partOfLayer` conditions are reproduced
exactly. It merges onto current master (which now has the a1 merge) with no conflict. One
equivalent-mutation observation (a possible simplification, not a defect) and one naming nit.

## Mapping

| Component | Old options | New `whenHidden` |
|---|---|---|
| Menu, top level (Trigger, ContextTrigger, Menubar menus) | `closesWhenHidden: true` | `"closes"` |
| Submenu | `closesWithLayer: true` + `closesWhenHidden: true` | `"closes-with-layer"` |
| Combobox, MultiSelect, NavigationMenu panel, HoverCard | `closesWhenHidden: true` | `"closes"` |
| Popover | `closesWhenHidden: "interest"` | `interestOpen ? "closes" : "returns"` |
| Dialog / AlertDialog / Drawer | no `closes` (no `closeWithLayer`) | none → `"returns"` |

`usePopoverPopup` builds `closes` iff `whenHidden` is given. Before, it built it iff
`closesWithLayer || closesWhenHidden ∉ {undefined, false}`, which is the same set of
components. The gate's `whenHidden()` returns `"returns"` without `close`, as the old
`closesWhenHidden()` required `closeWithLayer`. The old "part only" combination (`partOfLayer`
without `closesWhenHidden`, the pre-#263 submenu) had no production user; the unit test that
used it now uses a plain popup, and its expectations are unchanged.

## Read at the same moment

`whenHidden` is still a closure the gate calls when a step out or a walk is asked, and
`usePopoverPopup` reads `interest.isInterestOpen()` inside it. A Popover's interest flag is
therefore read at the hide, as before (#263). `afterDisconnect` reads it at the same point
(`closes.whenHidden() !== "returns"` replaces `partOfLayer || whenHidden()`).

## The gate's former `partOfLayer` conditions

1. `closeWith`: `self = direct || partOfLayer !== true` became `direct || whenHidden() !==
   "closes-with-layer"`. That is identical for every mapping: only the submenu had
   `partOfLayer`, and it alone is `"closes-with-layer"`. For a Popover the call happens only
   after a `"closes"` decision, so `self` is true either way.
2. `closeWithLayer` → `layerCloses`: `partOfLayer || closesWhenHidden()` became `whenHidden() !==
   "returns"`. Identical for the same reason.

The `stepOut` condition `closesWhenHidden()` became `whenHidden() !== "returns"`: identical,
since the submenu had both flags.

## Checks

- tsc, lint, format: clean. Full `test:jsdom` (after build): 7648 pass. Browser (Chromium +
  Firefox) overlay, menu, menubar, context-menu, popover, combobox, multi-select,
  navigation-menu, hover-card, dialog: 2217 pass.
- Scratch merge onto current master (434769e9, with the a1 merge): auto-merges. `pnpm
  typecheck` (all packages) and lint are clean. No `closesWithLayer` / `partOfLayer` /
  `closeWithLayer` left in source or design outside the CHANGELOG.

## Mutations (scratch, Chromium unless noted)

| Mutation | Result |
|---|---|
| `closeWith` `self = true` (submenus always close directly) | 4 jsdom, 16 browser rows fail |
| `stepOut` closes only for `"closes"` (a submenu steps out) | 1 fails |
| `afterDisconnect` report never | 13 fail |
| Popover `whenHidden` always `"returns"` (interest open steps out) | 8 fail |
| `layerCloses` closes only for `"closes-with-layer"` | **survives**, and it is equivalent (below) |

**The survivor is an equivalent mutation, not a gap.** For a `"closes"` popup, `layerCloses`
falling back to `stepOut(false)` reaches `closeWith(true)` through `stepOut`'s own check, and
`closeWith(direct)` computes `self = direct || true = true`, so both paths do exactly the same.
The old code had the same equivalence. Optional simplification: `layerCloses: (direct) =>
whenHidden() === "closes-with-layer" ? closeWith(direct) : stepOut(false)` states the only case
where the walk differs from a step out. Not needed for this branch.

## Nits

- `nested-layer-close.browser.test.tsx` and `boundary-step-out.browser.test.tsx` still name a
  case field `closesWhenHidden?: boolean`. It is a test expectation, not the removed option,
  but renaming it (`closes?: boolean` or a `WhenHidden`) would keep the vocabulary single.
- nested-popups.md 5 / 6.1 wording is accurate.
