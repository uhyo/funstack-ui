# #270: `popover.md` 2.5 nested mechanism → `design/nested-popups.md`

Branch `docs/270-nested-popups` (worktree `../funstack-ui-wt-nested-popups`). Design docs,
source comments and `scripts/check-design-refs.mjs` only. No rule changed.

## Numbering

The other part files keep conventions' numbers (3.9, 13...). This text never had a conventions
number, so the file has its own, 1 to 9, cited as `nested-popups.md 2.3`. In the source that
resolves with the existing check (a document in `design/`). In design documents nothing checked
citations before; check 3 of the script now does for the names in `numberedParts`.

## Map (old bullet title in `popover.md` 2.5 → new section)

| Old | New |
| --- | --- |
| "after the enclosing layer" (the bullet's own text) | 1 |
| "The queue" | 1.1 |
| "Shown" | 1.2 |
| "A hidden layer keeps nothing shown inside it" (intro) | 2 |
| (untitled) a popover part's hide sets `libraryHide` | 2.1 |
| (untitled) a dialog's close sets no marker; tagged `close` | 2.2 |
| "Order: before the layer's own hide" | 2.3 |
| "Every hide, not only the apply effect's" | 2.4 |
| (untitled) any other run that finds the layer hidden | 2.5 |
| (untitled) the container reaches them through its gate; pruning | 2.6 |
| "A popup hidden with its surroundings is not an open that is still pending" | 2.7 |
| "Removed with its layer" | 2.8 |
| "A boundary that hides" | 3 |
| "Panels are layers" | 4 |
| "What returns, and what is a first open" | 4.1 |
| "Chromium's display lock" | 4.2 |
| "Closes with its layer" | 5 |
| "Closes when hidden": which popups | 6.1 |
| ...: the direct close | 6.2 |
| ...: hidden / unmounted afterwards, and the `isSteppedOut` sentence (was last) | 6.3 |
| ...: the interest open | 6.4 |
| ...: closed by its own step out before its layer's show | 6.5 |
| "The container's next show brings them back" | 7 |
| "Focus": shown with its container | 8.1 |
| "Focus": shown again with no container being shown | 8.2 |
| "A Popup in JS-free mode inside a layer or a boundary that hides" | 9.1 |
| (untitled, last) a JS-free Popup gives no gate | 9.2 |

## What changed in the text

- Verified with a word-level diff of the old lines against the new file: the only differences
  are headings, cross-references ("above", "below", quoted titles → numbers; `popover.md`
  prefixed to 2.3 and 2.9), list markup, and three reworded joins: 2.4 opens "The rule of 2.3
  holds for..."; 2.6 "them" → "the popups inside it"; 7 states the container's show as a
  numbered list of three steps.
- Issue tags after titles dropped (#258, #259, #263). "#156" in 8.2 stays: it names the case.
- "as for the queue above" in "next show" is 6.5 (the same words, "the commit of the report
  decides"), not 1.1.
- "settled as above" in 7: the header says what "settled" is (`popover.md` 2.5's condition).

## Texts that do not agree (kept as they are)

1. **A submenu and the cascade.** 3.9.16 ("No hide the library makes is left to the platform's
   cascade": every hide first walks the popups inside, "so hide all popovers until finds
   nothing to hide") and `nested-popups.md` 2.3 ("Every hide the library makes of a layer steps
   out what is shown inside it first ... there is nothing for it to hide") against
   `nested-popups.md` 5: a submenu whose `toggle` listener is attached is left to the parent's
   own `hidePopover()` and that `toggle` reports it. The code does what 5 says
   (`use-apply-open-state.ts`, the "Closes with its layer" comment). 3.9.16 and 2.3 need "except
   a submenu with its listener attached", or 5 should become a direct close like 6.2.
2. **"Every library Popup gives its content a layer gate" (1)** against 9.2 (a JS-free Popup
   gives none), and **"every nested apply effect registers its own gate" (2.6)** against 9.1 (a
   JS-free Popup has no gate and still registers on the enclosing one, for the walk). Exceptions
   stated far from the rule; 1 and 2.6 should say "in library mode".
3. **When "stepped out" ends.** 2.7: `isSteppedOut` is "hidden by the walk or the boundary check
   and not shown since". 6.3: after a direct close, "until it is shown again or found committed
   closed". 4.1 has the second form for "returns". 2.7 lacks "or found committed closed", or
   the two flags really differ; the a3 rename should settle which.
4. **A panel's `rejoin` and focus.** 8.2: shown again by "a panel's `rejoin`": no focus moves.
   4.1: quietness is "not keyed on queue versus `rejoin`", it is whether the popup returns; 4
   says a `defaultOpen` Popover in a closed Collapsible gets initial focus. 8.2's parenthesis
   should read "a popup that returns when a panel opens".

## Follow-ups (not in this change)

- Audit item 2: 3.9.16 "Closing instead" / "Coming back" restate 5 to 8. With the part file in
  place 3.9.16 can keep outcomes only.
- Citations of 3.9.16 by quoted title ("Which popups come back", "Closing instead", "A submenu
  needs no rule of its own") have the same problem this change fixed for 2.5: 3.9.16 could get
  numbered subsections (3.9.16.1...), which the script already resolves.
- `CLAUDE.md` lists the part files of `design/`; `nested-popups.md` is not in that sentence. I
  did not edit `CLAUDE.md` (the user's file to change).
- `use-apply-open-state.ts` line 89 still says "design 2.5" for the apply effect itself (not
  checked in `internal/`; correct as `popover.md` 2.5).

## Follow-up (`docs/270-nested-popups-2`)

All four settled from the code, texts only:

1. Exception stated in 3.9.16.2 and 2.3 (`closeWith`: `self = direct || partOfLayer !== true`;
   a submenu under its own menu's closing walk is not `self`, and `closeWithLayer` leaves a
   shown, listening one to the menu's `hidePopover()`).
2. "in library mode" in 1, with 9.2; 9.1 named in 2.6.
3. `steppedOut: () => stepped && !isShown()`, `stepped` cleared by `gate.shown()`, which the
   apply effect calls after a show and when a run finds committed closed. 2.7 follows 6.3.
4. Quiet show: `outer.showingQuietly() || (outer.returnsQuietly() && shared.returning)`; the
   direct show is `showNow(element, shared.returning)`. 8.2 follows 4.1.

3.9.16 subsections: .1 Which popups come back, .2 What the platform does, .3 Coming back, .4 A
submenu needs no rule of its own, .5 Closing instead, .6 A popup in JS-free mode, .7 Not
covered. Source edits: number for quoted title on the same line, no rewrapping.

Still open: the bold-titled bullets inside 3.9.16.5 ("Focus", "Controlled") are cited as
"3.9.16.5, Focus" in one test comment; fine as it is.
