# #242: `transition` on a mounted part starts a view transition for every unrelated commit

Design: conventions 5.1 ("Own changes only", "Input during a view transition"), 5.2, 5.3, 5.5;
`testing.md` 10.1; changelog entry "2026-11-30, #242". Upstream report draft:
`242-upstream-report.md` (filing an issue from this session was denied; a human or the PO files it).

## Probes (`probes-242/`, output in `output.txt`)

Copy the files into `packages/ui/src/probe242/` and run
`FUNSTACK_BROWSERS=chromium,firefox pnpm exec vitest run --project browser src/probe242/` from
`packages/ui`. They report through a failing `report` test on purpose (browser console output is
not printed). WebKit was not run.

- `react.browser.test.tsx`: pure React. One boundary, an unrelated `startTransition`, a real
  click 60 ms later, `elementFromPoint` sampled every 16 ms.
- `keys.browser.test.tsx`, `keys2.browser.test.tsx`: typing "settings" with real key events; the
  second traces native events against the phases of the view transition.
- `gate.browser.test.tsx`: the adopted design, with the reset in a layout and in a passive effect.

## react-dom 19.3.1, `react-dom-client.development.js`

- `shouldStartViewTransition = true` in `applyViewTransitionToHostInstancesRecursive` (14423),
  for each host element it names. No visibility check: a `display: none` `<dialog>` counts.
- Who calls it before mutation: `commitNestedViewTransitions` (14604) for every boundary under a
  fiber whose subtree has no mutation (the traversal in `commitBeforeMutationEffects`, 14941,
  reaches every sibling of the mutated path), and the `ViewTransition` case of
  `commitBeforeMutationEffects_complete` (14993) for a re-rendered boundary. Both check only
  `getViewTransitionClassName(props.default, props.update) !== "none"`.
- Eligible commits: all lanes within mask 335544064 (transition, retry, idle).
- After mutation, the root case of `commitAfterMutationEffectsOnFiber` (16364): if no boundary
  changed and the root is not affected, it restores the names, animates each group to opacity 0
  with `pointer-events: none`, sets `view-transition-name: none` on the root and animates
  `::view-transition` to 0 by 0. The transition still runs to its end.
- `getClassNameByType` (3957): a map resolves by `pendingTransitionTypes`; no match gives
  `map.default`. With `default="none"` on the boundary and a map without a `default` key as
  `update`, an unmatched commit resolves `"none"`.

## Measured (Chromium 156, Firefox 157; rows of `react.browser.test.tsx`)

| Row | `startViewTransition` calls | Duration | Click 60 ms in, Chromium | Firefox |
| --- | --- | --- | --- | --- |
| A no boundary | 0 | | lands | lands |
| B visible boundary, `default="fade"` (300 ms class) | 1 | 332 to 354 ms | lands (`::view-transition` 0 by 0) | **lost** (`::view-transition` 414 by 896, hit is `<html>`) |
| C closed `<dialog>` in a boundary | 1 | 257 to 275 ms | lands | lost |
| D closed `[popover]` in a boundary | 1 | 256 to 295 ms | lands | lost |
| E map with `default: "none"` | 0 | | lands | lands |
| F class, urgent update | 0 | | lands | lands |
| G as B plus `::view-transition { pointer-events: none }` | 1 | 308 to 326 ms | lands | **lands** |
| H as B, target inside an element with CSS `view-transition-name` | 1 | 307 ms | **lost** (hit `<html>`) | lost |
| I as H plus `pointer-events: none` | 1 | 311 to 324 ms | **lost** (hit is the element behind) | lost |
| K boundary with no host child | 0 | | lands | lands |
| L type map, commit carries the type | 1 | 308 to 334 ms | lands | lost |

The dogfood app has `.main { view-transition-name: main }` (its `src/index.css`), which is rows H
and I: that is why its probe22 saw `HTML` and then `DIV` in Chromium too, with
`pointer-events: none` set.

## Keystrokes

Pure React loses characters (`keys.browser.test.tsx`: controlled input plus a transition or a
deferred value per keystroke plus one class boundary; none lost with a `default: "none"` map).
Trace: the native `input` event that fires between `VT-start` and the update callback changes
the DOM, React calls no `onChange`, and the commit writes the stale value. Not found: the line
in react-dom that drops the event; I stopped at the trace.

## The gate (`gate.browser.test.tsx`)

`enter={t} exit={t} update={changed ? t : none}`, reset by `setState` in an effect. Both
engines, layout and passive reset, `<div hidden>` and `<dialog>` with `showModal()` in a layout
effect: closed plus unrelated 0 calls; open 1 call with `new(name)` fade-in, and an unrelated
transition clicked 30 ms into it committed after it with no second call; open plus unrelated 0;
content inside 0; close 1 with `old(name)`; unmount while open 1 with `old(name)`. No React
warning in any row. The layout effect is the one chosen: its reset is sync-lane work that React
runs right after the commit, before a held transition commit.

## Not probed

- WebKit.
- The gate inside the real parts (Activity reveal of `Tabs.Panel keepMounted`, the CSS
  transition cut, `useApplyOpenState`'s effects ordering against the reset).
- A map's typed entry on a sibling Accordion item (the slide the accordion doc promises).
- Whether Firefox ignoring the 0 by 0 `::view-transition` animation is a Firefox or a React bug.
