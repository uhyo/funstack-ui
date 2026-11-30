# To report to facebook/react (draft, from #242)

A human files this; agents do not file upstream. react-dom 19.3.1. Probes and traces:
`242-notes.md`, `probes-242/`.

## 1. A view transition starts for boundaries in which nothing changed

`shouldStartViewTransition` is set in the before-mutation phase, when
`applyViewTransitionToHostInstancesRecursive` writes `view-transition-name`
(`commitNestedViewTransitions` for every boundary in an unchanged subtree, and the
`ViewTransition` case of `commitBeforeMutationEffects_complete`). That is before the
after-mutation phase measures whether anything changed. So one mounted
`<ViewTransition default="fade"><div /></ViewTransition>` makes every transition, retry or
idle-lane commit on the page call `document.startViewTransition`, even when its element is
`display: none`. When nothing changed, the root case of `commitAfterMutationEffectsOnFiber`
hides the transition (opacity 0 on the groups, `::view-transition` sized 0 by 0) but does not
skip it: it runs for the UA root animation's 250 ms, or the class's own duration if longer, and
every later transition commit waits for `finished`.

Repro: one such boundary, plus `startTransition(() => setN(n + 1))` on an unrelated `<p>`.
Chromium and Firefox: one `startViewTransition` call per click, 257 to 354 ms each.

## 2. Firefox: the hidden transition still blocks clicks

React animates `::view-transition` to `width: 0; height: 0` so that it does not cover the page.
In Firefox the pseudo-element's computed size stays the viewport size (414 by 896 in the probe),
`elementFromPoint` returns `<html>` for the whole duration, and a real click made 60 ms in is
lost, not delayed. Chromium: computed `0px` by `0px`, click delivered.
`::view-transition { pointer-events: none }` in page CSS restores the click in Firefox. This may
be a Firefox bug rather than a React one.

## 3. A character typed while a view transition is being prepared is lost in a controlled input

Between React's `startViewTransition()` call and the browser calling its update callback (about
one frame), a native `input` event fires and the DOM value changes, but `onChange` is not
called. The pending commit then writes the stale `value` prop back. Trace (Chromium; Firefox
loses characters as well):

```
native input s dom="s"   -> onChange "s"
VT-start
native input e dom="se"  (no onChange)
VT-update-cb
native input t dom="st"  -> onChange "st"
```

Repro: `<input value={v} onChange={(e) => { setV(e.target.value); startTransition(() =>
setQ(e.target.value)); }} />` plus any boundary with a class; typing "settings" with real key
events gives "sttings", "settigs" and so on in about half the runs.

## Addendum (2026-11-30), for the filed issue (#246)

### 4. Unchanged boundaries keep their class once one boundary changed size

In the root case of `commitAfterMutationEffectsOnFiber`, the names collected in
`viewTransitionCancelableChildren` (boundaries that were named before mutation and turned out
unchanged) are restored and hidden only inside
`if (!viewTransitionContextChanged && !rootViewTransitionAffected)`. A boundary that changed
size sets flag 32, which sets `viewTransitionContextChanged` on the way up; then the list is
dropped (`viewTransitionCancelableChildren = null`) and every unchanged boundary stays named
with its `view-transition-class`. The browser captures two identical images and the class's
keyframes play on both. With the default cross-fade that is invisible, which may be the
intent (keep those boxes out of the root cross-fade). With a custom class it is not: in a list
of four boundaries with `default={{ "open": "slide", default: "none" }}`, opening one makes the
other three play the slide, including one above it that did not move
(`memo/developer/probes-242/siblings.browser.test.tsx` on `dev/242`, Chromium and Firefox).
The docs say "it doesn't individually animate every `<ViewTransition>` on the page". Possible
fix: keep the name for an unchanged boundary but not the class, or cancel the ones that
neither changed nor moved.

### 5. A transition type added in the sync prefix of an action can be lost

Found by the developer (`memo/developer/issue-242.md` on `dev/242`, "Types lost"):
`queueTransitionTypes` queues only on a root with a pending transition lane. In a
`useTransition` action that schedules no transition update before its first `await`, the type
goes to the entangled types and is re-queued only by a later `startTransition`; an action that
never calls one ends in a commit without the type.
