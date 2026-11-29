# Review: dev/232 (65c0075e), Drawer swipe from links and buttons

Verdict: **acceptable with minor fixes.** Both root causes are correct and proven; one
behaviour change in the mouse half (finding 1) should be fixed or documented before merge.

## Verified

- Ran `swipe.test.ts` (jsdom) and `drawer.browser.test.tsx` in Chromium and Firefox: all pass.
  WebKit would not launch on this machine, so it was not run. Full `test:jsdom`, `typecheck`,
  `lint`, and `format:check` pass.
- **Cause, touch.** I reverted only `if (event.target !== element) return;` in `onLostCapture`,
  and the Chromium CDP touch row fails (no `data-swiping`). The fix leaves `capturedElsewhere`
  untouched, so the report's guess was wrong and the author is right: the implicit capture's
  `lostpointercapture` on the pressed descendant bubbles to the dialog's listener.
  `onGotCapture` already ignores the implicit capture (`target === current.event.target`).
- **Cause, mouse.** I reverted only `event.preventDefault()` in `onDragStart`, and the mouse
  link row fails in both Chromium and Firefox.
- **Consumer opt-out.** I probed whether a link still fires `dragstart` after
  `pointerdown.preventDefault()`. It does not, in Chromium or Firefox, so the new listener
  cannot take a native drag from an opted-out region.
- **Listener cleanup.** `dragstart` is added in `onDown` and removed in `detachPress`, which
  `clear` (and through it `finish`, `cancel` and `dispose`) always calls. Correct.
- **Explicit `draggable`.** With `draggable="false"`, `target.draggable` is false, so the
  listener returns early. Such a link never starts a native drag, so the old workaround still
  works. With `draggable="true"`, the attribute check keeps the drag. A text-selection drag
  targets a non-draggable element, so it is never prevented.
- **Chromium-only gating** (`describe.runIf(browserName === "chromium")`). This is justified.
  The missing capability is the test harness (CDP has no Firefox or WebKit equivalent), not an
  engine feature, so there is no degraded behaviour to assert. The same gating precedent
  exists in `escape-ime.browser.test.tsx` and `ax-tree.ts`.
- **CHANGELOG.** The diff only appends a new entry at the end. No existing entry is edited.

## Should-fix

1. **A mouse drag on a link that is not a swipe can now follow the link.**
   `packages/ui/src/internal/swipe.ts:183-191` (`onDragStart`). Once the link's `dragstart` has
   been prevented, nothing stops the later `click`. Probe results (bottom drawer, `NavLink`, real
   mouse):
   - **Firefox, a 40 px sideways drag across the link, then release:** `dragstart` is
     prevented, the press is dropped, and **the link's click fires (it navigates).** Before the
     fix this was a native drag-and-drop, with no navigation.
   - **Chromium, the same drag:** the sideways `pointermove` arrives before `dragstart`, so the
     press is already cleared, the drag is not prevented, and the native drag-and-drop runs.
     The CHANGELOG says such a drag "neither swipes nor drag-and-drops". That holds in neither
     engine: Firefox clicks, and Chromium drag-and-drops when the first move is already past the
     slop.
   - **Both engines, a 5 px move toward the edge, then release:** the link is followed. A
     button already behaves this way, so this one is defensible.

   A drag that ends in a navigation is a surprise, and the same press acts differently in each
   engine. Suggested fix: when `onDragStart` prevents a drag, remember the target. If that press
   is then dropped or released without having swiped, swallow the next `click` on that target
   (a one-shot capture-phase listener, cleared at the next `pointerdown`). Optionally do this
   only after a move past the slop, so a jittery click still follows the link. If the author
   prefers to keep the behaviour, the drawer.md 4.1 Press row and the Drawer page row should say
   that a link dragged off the axis may be clicked. The correction must go in a new CHANGELOG
   entry, not an edit of this one. Add a browser row for the sideways drag that pins whichever
   behaviour is chosen in both engines.

## Nits

2. `packages/ui/src/internal/swipe.ts:189`. `hasAttribute("draggable")` also keeps the native
   drag for `draggable="auto"` and for an invalid value on a link. Both of these are still
   default-draggable, which contradicts the docs row "Links ... do drag the drawer". Checking
   for the value `"true"` (case-insensitive) would match the docs exactly. This is a rare case.
3. `packages/ui/src/internal/swipe.ts:188`. `instanceof HTMLElement` excludes SVG `<a href>` and
   `<image>`. Chromium can drag an SVG link. This is a niche case: note it in the comment, or use
   a check that also accepts SVG elements.
4. `packages/ui/src/internal/swipe.test.ts:243-244`. The comment "Earlier rows leave presses
   recorded on their (detached) elements: release them" is a workaround for `setup()` never
   disposing its trackers. Their document listeners (now including `dragstart`) outlive each
   row. Disposing the tracker in an `onCleanup`/`afterEach` would make the new row independent
   of row order and of pointer ids 1 and 2.
5. `packages/ui/src/drawer/drawer.browser.test.tsx:507`. `dragStarts.every(Boolean)` is true for
   an empty array, so this assertion proves nothing in an engine that fires no `dragstart`. The
   `data-swiping` assertion carries the row, as the revert confirmed. Assert
   `dragStarts.length > 0` where a `dragstart` is expected (Chromium and Firefox), or drop the
   line.
6. `design/components/drawer.md` 4.1 Press row. The row opens "Recorded, nothing else: ... no
   `preventDefault()`" and then describes a `preventDefault()` of `dragstart`. Say "no
   `preventDefault()` of the press" so the two sentences do not contradict each other.
7. `CLAUDE.md` Browser tests section. The new `touch` helper (CDP, Chromium only, `releaseHeld`
   in `afterEach`) is the first real touch input in the suite. One line there would help the
   next author find it.

## Touch long press (device check, not a code finding)

The `dragstart` prevention also covers touch presses. On Android Chrome a long press followed by
a drag starts a link drag, which is now prevented. That is harmless in a navigation drawer. The
context menu comes from `contextmenu`, not `dragstart`, so it should still open. The CHANGELOG
already lists this as a device check. Limiting the prevention to `pointerType !== "touch"` is an
option if a device shows otherwise.
