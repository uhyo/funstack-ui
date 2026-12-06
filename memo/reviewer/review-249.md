# Review: docs/249 (dogfood 7 docs fixes)

Branch `origin/docs/249`, commits 29a67f9a and 0e65e314. Docs only (19 pages + the skill).
Line numbers are on the branch.

**Verdict: acceptable with minor fixes.** Every load-bearing technical claim checked out against
source and in a browser. Nothing is blocking. Five should-fix items are about wording that a
reader would act on wrongly, or advice that stops before saying what to do.

## Claims verified

1. **TanStack Router is urgent.** Verified. `@tanstack/react-router` 1.170.46 reads location,
   matches and search through `useSelector` in `@tanstack/react-store` 0.11.4, which is
   `useSyncExternalStoreWithSelector` (`dist/useSelector.js:35`). In react-dom 19.3.1,
   `forceStoreRerender` schedules lane 2 (SyncLane). That holds even though TanStack's
   `Transitioner` wraps `setMatches` in `React.startTransition`
   (`Transitioner.js:16-20`, `load-client.js:954`). So your own `startTransition` around
   `navigate` cannot change it. I re-ran `probe249/probe.mjs` in Chromium and Firefox and got
   the same results:
   - Clicks: one `startViewTransition` with `fsui-tabs+fsui-tabs-next+fsui-i-…`. The new panel
     is already shown when it is called.
   - Back/Forward: zero view transitions.
2. **A boundary placed at "none" starts a view transition; exits and updates check the class.**
   Verified.
   - Source: `trackEnterViewTransitions` sets `shouldStartViewTransition` with no class check
     (react-dom-client.development.js:14377). The exit path (`commitExitViewTransitions`,
     14567) and the update path (`commitNestedViewTransitions`, 14604) apply a name only when
     the class is not `"none"`.
   - Browser (Chromium and Firefox, probe in `probes-249/`): `enter-top-none` started one
     transition; `exit-top-none` and `update-none-text` started none.
3. **Enter and exit play only at the top of the inserted or removed subtree.** Verified.
   - Source: `ViewTransitionStatic` (33554432) is cleared from `subtreeFlags` at host components
     (12973, 12990, 13004, 13142), so a boundary under an inserted `<div>` is invisible to both
     the start check and the enter/exit walk.
   - Browser: `exit-nested-in-div`, `enter-nested-in-div`, `enter-nested-none`,
     `btn-exit-in-div` and `btn-enter-in-div` all started **zero** view transitions, even at
     `"fade"`. `enter-in-component-top` (a function component wrapper) played.
   - Moves: `move-top-none` and `move-named-share-none` each started one; `move-nested-in-li-none`
     started zero. This also confirms the background-updates bullets (TransitionsPage.tsx:390-399)
     and dogfood item 6.
4. **The two remedies.**
   - Urgent commit: correct. The VT-eligible mask is 335544064 (transition, retry and idle
     lanes), so a SyncLane or DefaultLane commit never starts one.
   - Dropping your boundaries: correct as a mechanism. But the wording invites the focus-based
     version that broke Firefox (should-fix 2).
5. **Other facts.**
   - `returnFocusToTrigger` (overlay-popup.tsx:143-156) returns early when focus is outside the
     popup and not on `<body>`, so "does not take focus back" is right.
   - Toast queue (toast-queue.ts):
     - an `add` with an open toast's id updates it in place;
     - an ending toast does not count toward `limit`, so `dismiss` frees a slot at once;
     - timers run only for rendered entries;
     - `ViewportState.queued` exists.
   - Anatomy CSS: rendered in Chromium and Firefox at 400 px:
     - Slider: fill 160 px for value 40, thumb centred at 160. RTL: fill at the right; the thumb
       needs `50%`, as the text says.
     - Progress: fill 120 px at 30 %.
     - Tabs: the indicator matches the selected tab's left and width, 3 px under it.

     WebKit is not installed on this host.

`pnpm lint` and `format:check` pass on the branch; the docs build passes and the Markdown edition
contains the new sections and code blocks.

## Should-fix

1. **TabsPage.tsx:412-418, "the Panel switches with no view transition".** That is wrong for
   clicks and arrow keys: the transition page's own bullet (TransitionsPage.tsx:216-221) and the
   probe show that the action's end commit starts one. It animates nothing but still has every
   cost from "Input during a view transition": a 250 ms page cross-fade, lost Firefox clicks
   without the CSS rule, a possible lost keystroke, and later transitions waiting. Say "no
   visible animation", and add the consequence: with TanStack Router, a `transition` on a
   router-controlled Panel costs a view transition per click and animates nothing, so leave it
   off.
2. **TransitionsPage.tsx:416-421, remedy 2 is framed as a focus condition.** "While a text field
   that the change does not touch has focus" leads readers to `focusin`/`focusout`. That is
   exactly what dogfood 7 tried, and it broke menus in Firefox: closing a `<dialog>` fires no
   `focusout`, so the switch happened on the next click and closed the menu it opened. The
   bullet's later clause ("switch in the commit that opens the dialog") is right but easy to
   miss. Fix:
   - Key the switch on the dialog's `open` state, the same state that controls `Dialog.Root`,
     and say not to use focus events, with the Firefox reason.
   - Say that the boundaries come back, and the content remounts again, in the commit that
     **closes** the dialog. Keep the dialog's Trigger, and whatever was focused when it opened,
     outside the switched subtree; otherwise the dialog's focus return finds a removed element
     and focus lands on `<body>`.
   - Give the reason for "keep that commit urgent": removing a boundary that has an `exit` class
     in a transition plays that exit over the whole region, and a transition open is held by any
     pending action (`/concepts/action-props#urgent-open`).
3. **MenuPage.tsx:946-950 (and ContextMenuPage.tsx:271-278), "focus the content in its new place
   yourself once the change is committed".** For the background save this recipe is about, that
   commit arrives up to a second after the menu closed. By then the user may be typing in the
   palette or working elsewhere. An unconditional `focus()` from a ref callback or effect would
   take focus away from them. Add the guard: move focus only if it is still on the moved or
   removed element, or on `<body>`. For example, check `card.contains(document.activeElement)`
   before the commit, or `document.activeElement === document.body` after it. The context-menu
   paragraph covers the awaited case too, where the close and the move share one commit and the
   unconditional version is fine; one clause covering both cases would do.
4. **TransitionsPage.tsx:200-235, the TanStack section ends without an action.** Issue item 4 asks
   when to wrap `navigate`. The answer given ("it changes nothing") is correct but leaves the
   reader with nothing to do. Two possible ways forward:
   - The router's own `viewTransition` / `defaultViewTransition` option is the supported route.
     router-core 1.171 `router.js:491-506` passes `types` (a function of the location change),
     so `:active-view-transition-type()` CSS can slide on Back/Forward.
   - Mirror the search param into React state that the Tabs reads, and set it in a transition
     with `addTransitionType` (from `valueChangeAction`, and from an effect for Back/Forward).

   Pick one, or say that neither is offered. If the router option is recommended, check one
   interaction first: does a Panel with `transition` start a second `startViewTransition` (from
   the Tabs action's end commit) that skips the router's running one? I did not probe it.
   Presenting the router option as "separate" (230-234) hides that possible conflict.
5. **SKILL.md:21, "Any boundary ... that mounts or is revealed in a transition starts a document
   view transition even at `"none"`".** This drops the "at the top of the inserted content"
   condition that the same bullet states a sentence earlier and that the page states
   (TransitionsPage.tsx:390-392). A boundary under an inserted element starts nothing (claim 3
   probe). Add "at the top of what is inserted" so agents do not strip nested boundaries for
   nothing. The bullet is also the longest in the skill, which dogfood 7 already flagged; a
   shorter wording is welcome.

## Nits

- ContextMenuPage.tsx:275-276, "A keyboard user then starts again from the top of the page". Not
  reliable: Chromium and Firefox keep the sequential focus navigation starting point where the
  removed node was, so Tab often continues from there. Drop the sentence or say "loses their
  place".
- MenuPage.tsx:928, "The menu then closes at once". Its close is still a library transition, so
  another action pending elsewhere holds it ("Pending actions hold other transitions"). Add
  "unless another action is pending".
- TransitionsPage.tsx:417-418: remedy 2 names only "your own `<ViewTransition>`". A part with
  `transition` at the top of the moved content counts too (the paragraph at 385-387 says so).
- TransitionsPage.tsx:410-415: remedy 1 could add that data stores read through
  `useSyncExternalStore` (TanStack Query, Redux, Zustand) already commit urgently, so their
  results never start a view transition. That ties it to the new urgent-controlled section.
- TransitionsPage.tsx:209 links "Controlled by a router" to `/components/tabs#recipes`. The h4
  (TabsPage.tsx:402) has no id; give it one (`#router`) and link there.
- TransitionsPage.tsx:205: `ConceptExample` is documented as "the component's name, as in the
  sidebar" with "its reference page". A third-party router stretches that; a plain paragraph or
  Callout would fit the page conventions better. Minor.
- TransitionsPage.tsx:126-136, Button example: `action={close}` removes the Button only if `close`
  commits the removal in the action's transition (before an `await`, or re-wrapped after it).
  After a bare `await`, the removal is urgent and nothing plays (`/concepts/action-props#after-await`).
  A half-sentence would save a confused reader.

## Good

- The Mount and unmount section, with the three-case Button example, states React's rule
  precisely: function components and Fragments do not count, which the probe confirms.
- The duplicated "Keep it static. Keep it static." on the Combobox and MultiSelect pages is fixed
  along the way.
- The urgent-controlled section cites React's `useSyncExternalStore` caveat rather than asserting
  it, and its TanStack bullets match the probe exactly.
- The Toast list gives four concrete options and correctly notes that a queued Undo's window is
  not used up.

Probes: `memo/reviewer/probes-249/` (`.txt` so that lint ignores them; rename to
`*.browser.test.tsx` under `packages/ui/src/` to run).
