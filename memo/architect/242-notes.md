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

## Decision 1: which option fits React's model (2026-11-30)

Sources: react.dev `ViewTransition` and `addTransitionType` reference pages (fetched today,
quotes below are from them), react-dom 19.3.1 source. I found no React team statement or PR
about the empty transition (cause 1 of the upstream report); a third-party page points at
facebook/react#36135 as an experimental fix, which I did not verify.

What the docs say:

- `update`: "If a `ViewTransition` has any DOM mutations inside it that React is doing (such as
  a prop changing) or if the `ViewTransition` boundary itself changes size or position due to an
  immediate sibling. If there are nested `ViewTransition` then the mutation applies to them and
  not the parent."
- Intent: "during an update, which causes a lot of re-layout, it doesn't individually animate
  every `<ViewTransition>` on the page ... React is more conservative about when an individual
  animation triggers." So the empty transition for an unchanged boundary is against the
  documented intent: an implementation gap, not a semantic.
- Opt-out: "If `default` is `"none"` then all other triggers are turned off unless explicitly
  listed." The example comments it as "turn off any animation not defined below". The page's
  own opt-out idiom is a nested `<ViewTransition update="none">` around children ("This will
  only animate if the theme changes and not if only the children update"). There is no general
  advice to write `default: "none"` maps.
- Types: "`addTransitionType` lets you specify the cause of a transition." "If no types match
  then the special "default" entry is used instead. If any type has the value "none" then that
  wins." "In the future, routers and other libraries may add support for standard
  view-transition types and styles." "If multiple transitions are combined, all Transition Types
  are collected." "Transition Types are reset after each commit."

| | (A) own-change gate | (B) string = map of the part's types | (C) React's `default` as is |
| --- | --- | --- | --- |
| Matches React's `default` / `update` / types | No for `update`: the docs define it as any DOM mutation inside; A removes that and decides in a render-then-reset step React has no notion of. Types unused for the string. | Yes: only documented features with their documented meaning. "Cause selects the animation" is what types are for, and a library publishing types is the extension point the docs name. The string is sugar for a map a consumer could write. | Yes by definition. But the docs' intent ("more conservative") is not what 19.3.1 does, so C ships the gap to consumers. |
| Vision (transition by default, `<ViewTransition>` built in) | Works with no consumer code, also for controlled changes. Built in, but with a library-private meaning of "update". | Built in for every library dispatch. The library's types become the public contract (5.3 already lists them). | `transition="fade"`, the form every page shows, costs every transition on the page 250 ms and can lose clicks and typed characters. Not "built in" in any useful sense until React changes. |
| Breaks for consumers | Content changes inside a shown part stop animating; map without `default` resolves `"none"`. | A string stops animating: a controlled change from the parent's own transition, content changes inside, and `useDeferredValue`-driven changes (no place to add a type). A map is passed through untouched, so nothing changes for maps. | Nothing. |
| Fade on a dialog opened from a parent's transition | `transition="fade"`, nothing else. | `startTransition(() => { addTransitionType("fsui-dialog-open"); setOpen(true); })`, or their own map with `default`. | `transition="fade"` (with the page-wide cost), or the map plus the same `addTransitionType` line as B. |
| Cost in the library | One state, one layout effect, one extra sync render per own change. | None at runtime. One new type (`fsui-button`). | None. |
| If React fixes the empty transition | Still differs from React on inner mutations. | Still valid: cause-keyed animation. | Fixed for unrelated commits. A Slider inside an Accordion item still cross-fades the item (documented React behaviour). |

**(B), the objection re-evaluated.** It does not hold. The specific kinds already exist: the
string maps to `fsui-<c>-open` and `fsui-<c>-close` for every open-state part (overlays,
Accordion, Collapsible), never to the base type, so a `Menu.CheckboxItem` or a Combobox value
dispatch does not match. `Tabs.Panel` maps to `fsui-tabs`. `Button` needs a new `fsui-button`
type on its action. No other new type is needed.

What (B) cannot do, stated plainly:

- Types are per commit, not per instance. Every part of that kind with `transition` is named
  in the commit; unchanged ones are hidden by React. One view transition runs either way.
- **It contradicts accepted decision 3.** With `fsui-accordion-open` in the map, an open
  sibling Item with a string `transition` is named in that commit and slides when it moves.
  Under (B) "string means own change only" is not expressible; the string means "accordion
  open and close commits". That is React's sibling rule working as documented, and arguably the
  nicer default, but the user has to re-confirm it.
- A map's `default` entry keeps React's meaning, so `{ default: "fade" }` stays the #242 trap.
  It is then an explicit choice, and the docs say what it costs.

**Recommendation: (B). This changes my recommendation from (A).** Asked which option is React's
own model, (B) is the only one that neither redefines `update` nor leaves the trap in the
default form. (A) buys one thing (B) lacks, a controlled open that animates with no extra
line, and pays for it with a private semantic and a render trick; the missing animation in (B)
is a visible, harmless failure with a one-line documented fix, where #242 was an invisible
harmful one. (C) is right only if we expect a React fix soon and accept the trap until then;
I do not recommend it, and the inner-mutation case would remain.

If (B) is chosen, the design changes: conventions 5.1 "Own changes only" becomes "The string is
a type map" (per-part type lists replace the own-state table), 5.2, the Accordion paragraph,
`button.md` 9 and 5.3 (the `fsui-button` row), the test rows (a parent `startTransition`
without the type: 0 calls; with `addTransitionType`: 1), and decision 3 goes back to the user.
The input section and the unrelated-update row stay as written.

## Outcome (2026-11-30)

The user chose (B), revised decision 3 (siblings with a string slide in the commit) and kept
React's meaning for typed entries and for a map's `default`. The design on `design/242` was
rewritten: conventions 5.1 "The string is a type map", changelog entry "2026-11-30, #242: a
string `transition` is a type map of the part's own types". The gate sections above are the
record of the rejected (A).

## After the implementation (2026-11-30, `design/242b`)

My claim "React hides the rest" was wrong: I read the root case of
`commitAfterMutationEffectsOnFiber` for the nothing-changed path and missed that the
cancelable list is only used inside `if (!viewTransitionContextChanged &&
!rootViewTransitionAffected)`. Flag 32 on any boundary (size change) sets the first, and the
list is then dropped. Lesson: a claim about what React does to *other* boundaries needs a row
with a boundary that changes, not only rows where nothing does.

The developer's "topology-dependent" finding has a likely cause I did not verify:
`commitNestedViewTransitions` descends only through fibers whose `subtreeFlags` carry the
ViewTransition bit, and a host component clears that bit in `completeWork` (the shield of the
#35 research), so a boundary two host elements down is not reached.

Amended design: the string is keyed on an internal per-owner instance type. Changelog entry
"2026-11-30, #242: a string `transition` is keyed on the instance, not on the kind". Upstream
report: points 4 and 5 added.

## Reach rule (2026-11-30, `design/242c`)

`probes-242/reach.browser.test.tsx`, results appended to `probes-242/output.txt`. Confirms the
guess above: `commitNestedViewTransitions` is called on each fiber where the before-mutation
walk stops (no commit flags below), and from there follows only children that are a
ViewTransition or whose `subtreeFlags` carry the ViewTransition bit; `completeWork` clears the
bit on host components. So the fiber the walk stops at may be a host element, but none may lie
below it on the way to the boundary. The telling pair: `div>[U, div>B]` reached,
`div>[U, Fn>div>B]` not. Ancestors of the change are always named (the `ViewTransition` case
of `commitBeforeMutationEffects_complete`). Nested, same type: the outer boundary plays when
the inner one changed size (4 images, no hidden group), and is hidden when it did not.

Second wrong claim of mine in this issue ("every boundary in the tree", "a second Tabs
slides"): both were generalised from one layout. The first probe had the boundary as a direct
sibling of the changed node, which is the most exposed layout there is.
