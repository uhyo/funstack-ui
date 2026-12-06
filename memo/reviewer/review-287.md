# Review: dev/287 (d3a257c2), a pick's close waits for the search for ""

Based on dev/280 (c9d7070b). Verdict: **MERGE** (minor test follow-ups below, optional).

## Method

Detached worktree; jsdom combobox 512/512 (branch CI green for browser). Scratch probes (not
committed) run against dev/287 and dev/280: keepMounted reopen, `multiple` with an async search
in four value modes. Eight mutations of the new code.

## Correctness

- The Root keeps `{query, stale}` from renders where `popover.deferred` is true (render-time
  adjustment) and hands `shownQuery/shownStale/shownEmpty` to Popup, List, Empty. While open
  the live values are used directly (no one-render lag); closed, the held List keeps the query
  it showed, so the hiding commit cannot suspend on `""`.
- **Reopen:** children mount for the live query (fallback, then the full list). With
  `keepMounted` (Activity), reopening before `""` loads shows the fallback; the open is not held.
  On dev/280 both shapes stayed open and pending until `""` loaded.
- **Value / text change while closed, form reset:** a closed Popup renders no children (except
  `keepMounted`, hidden); the next open uses live values. No stale state escapes.
- **`transition` exit:** the close hold does not hold with `transition`, so the children unmount
  in the hiding commit and never render for `""`. Unaffected; not covered by a row.
- **readOnly:** no interaction with the frozen state.
- **Live state:** Root `state.query` / `stale` and Input `stale` / `data-stale` still read the
  live values (grep: only the Input reads `ctx.stale`; nothing else reads `ctx.query`).
- **MultiSelect:** separate context and parts; untouched.
- **Browser row change** ("the same with an async search"): the old expectation (`data-stale` on
  the List after typing over a pick whose `""` never loaded) only held because the close was
  stuck and the old List stayed mounted. Now the listbox closes, typing opens a List mounted for
  the new text, which has nothing to show stale and shows its fallback. Correct per 6.2 (stale
  covers results that exist); a real fix. The probe confirms that when `""` has loaded, typing
  after a pick shows the full list stale as before.
- **`multiple` docs line:** confirmed by probe in all four modes (uncontrolled with no action,
  uncontrolled with an action, controlled with an action, controlled synchronous): before `""`
  loads the chip and the hidden input show the pick, the List is `data-stale` with the old
  results, the Input is `data-pending`, a controlled value lags; all settle when `""` loads.
  Accurate, including "also with no action".

## Mutations (jsdom combobox)

| Mutation | Result |
| --- | --- |
| live `shownQuery` in the Root | killed (3) |
| never update `shown` | killed (3) |
| List `query` live | killed (3) |
| live `shownStale` in the Root | survives |
| live `empty` for `shownEmpty` | survives |
| List `data-stale` live | survives |
| Popup render-prop `query` live | survives |
| Empty renders on live `empty` | survives |

## Findings

1. (Minor, tests) The Popup's render-prop `query` (`<Combobox.Popup>{({ query }) => ...}</...>`)
   is public and would reintroduce #287 for a consumer who renders results there; no row pins
   it. One jsdom row like the #287 rows with the results in the Popup's children would.
2. (Nit, tests) `stale` / `empty` freezing (List `data-stale`, `aria-busy`, Empty) has no row: it
   only shows during a CSS exit (a `[data-stale]` dim or an Empty flash while fading). A browser
   assertion in the CSS-exit row would cover it.
3. (Nit, design) 6.2 says "A closed Popup renders no children, so this matters only for the
   content held through a close"; with `keepMounted` the hidden content also keeps the old
   query while closed (no background render for the live query). Mention `keepMounted`.
