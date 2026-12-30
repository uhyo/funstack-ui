# #333: a click during a popup's opening view transition closes it

Investigation only (2026-12-31, react-dom 19.3.1, Playwright Chromium, Firefox and WebKit builds
of this repo, WebKit on Linux). No behaviour changed. Rows that pin today's behaviour:
`packages/ui/src/internal/overlay/press-during-transition.browser.test.tsx`.

## Cause (confirmed, all three engines)

While a view transition paints the popup as a snapshot, the browser does not hit-test the popup.
A press on it targets `<html>`, which is outside the popup, so light dismiss closes it with
`"dismiss"`. The item gets nothing.

Real mouse presses, 500 ms animation, once per cell and engine (the same in all three unless noted):

| Overlay | Press on it while its own opening animates | While the app's `startViewTransition()` runs (root captured) |
| --- | --- | --- |
| Popover, Menu, MultiSelect, Combobox | closes | closes |
| Dialog, non-modal, `lightDismiss` | closes (at the `click`) | closes |
| Dialog modal, Drawer (modal), `lightDismiss` | stays open, press targets the dialog, item not clicked | stays open, item not clicked (Firefox: item clicked) |
| Tooltip | no `transition` prop | a press closes a tooltip anyway, no difference seen |

- Another React boundary animating, popup at rest: the item is clicked, nothing closes.
- During the app's transition with the root captured, a press *anywhere* targets `<html>`: a press
  on the Trigger also closes the popup (which it would have done).
- Double click on the Trigger: never this bug. The Trigger is not captured, the second click is
  its own toggle (closes). With no gap between the clicks the second is often lost while the
  transition is prepared and the popup stays open (Chromium: target `<html>`; WebKit: React's
  event system is off, conventions item 3).
- A press during the *closing* transition: the popup is already closed; the click is lost.
- Not probed: Select, HoverCard, NavigationMenu, AlertDialog, submenus, a real iOS or Android device.

## `::view-transition { pointer-events: none }` does not help

- The popup still closes in every engine, for every overlay in the first two rows of the table.
- The click goes to **whatever lies behind the popup**. A button there is activated. That is worse
  than today, where the click is lost. The same happens during a closing transition.
- With the root captured (the app's transition) it changes nothing in Chromium and WebKit. In
  Firefox everything at rest works again, the item included.
- Something moving (named element, app transition, root captured): in Chromium and WebKit the old
  place, the middle and the new place all give `<html>`, with or without the rule. In Firefox with
  the rule they give what is behind. A moving element is never hit while it is captured.
- `packages/example/src/popover-demo.css` has the rule, so it has the "clicks what is behind" form.
- The Firefox loss in conventions "Input during a view transition" item 2 (clicks on content that
  is not animating) did not show here: page and Trigger presses arrived without the rule. Not
  followed up; the item may be out of date.

So shipping the rule is out, and CSP, server rendering, several roots and the app's own
transitions need no comparison for it: it fails before any of those matter.

## Ways to fix it by default

**A. Cut the transition at the press (recommended).** One capture `pointerdown` listener per
document while a popup is shown: when the target is `<html>`, `document.activeViewTransition` is
set, and the point is inside the border box of a shown popup, call `skipTransition()`. The browser
then hit-tests the real page for the rest of the gesture. Prototyped in a probe:

- Popover, Menu: the cut alone is enough. The platform compares the press's popover with the
  release's, they differ, nothing closes.
- MultiSelect, Combobox: also need `preventDefault()` on that press's `mousedown`, or focus moves
  off the listbox and the focus-leave close runs.
- Non-modal Dialog: `dialog-dismiss.ts` must not count that press as outside.
- Middle button: `outside-press.ts` must skip that press (it reads the `pointerdown`; without this
  Popover, Menu and Dialog still close). Right button: works, the `contextmenu` comes after the cut
  and targets the item.
- Result with these: all five stay open in all three engines, during their own transition and the
  app's, 5 of 5 each; a nested Popover during the app's transition too. (The nested row during
  its own opening pressed after the animation and shows nothing.) The middle-button line was not
  prototyped, the failure without it was seen.
- With a mouse the first click is still not delivered to the item (it began on `<html>`), the next
  one is. With touch (Chromium only) the tap does reach the item.

Side effects: the animation jumps to its end when the user presses the popup, and an app's own
transition is cut as well, but only by a press inside an open popup. An app that wants to block
input still can: a press outside a popup is untouched, and an app that puts an overlay on top makes
the target its overlay, not `<html>`. No CSS, so nothing for CSP or `CSPProvider`; nothing on the
server; one listener per document covers several roots. React reports an error for a transition cut
before `ready` (`customizeViewTransitionError`), not after; a press lands on a snapshot only after
`ready`, and no probe run reported one. `activeViewTransition`: Chrome 142, Firefox 147,
Safari 26.2 (BCD); where missing, today's behaviour stays.

**B. Show the popup again after such a dismissal.** Not prototyped, by reasoning: the closing
`beforetoggle` cannot be cancelled, so the close is a fact by then. The library would have to hold
back or undo the report, restore focus, scroll and nested popups, and reopen in the top layer. Much
larger, visible as a flicker, and the first click is lost as well.

**C. Geometry only, without the cut.** Works for the non-modal Dialog, whose dismissal is ours.
Popover, Menu, MultiSelect and Combobox are native `auto` popovers and still close (probed).

**D. Document only.** Shorter animations make it rarer, nothing in CSS prevents it.

## Size of A

One small module next to `outside-press.ts` (about 60 to 80 lines), a check in `dialog-dismiss.ts`
and in `outside-press.ts`, the rows here turned round plus middle, right, touch and nested ones, a
rule in conventions ("Input during a view transition" and 3.9.17), a sentence on the docs' view
transition page. Questions for the design: whether to cut an app's own transition (recommended yes,
otherwise the bug stays there), and whether Select, HoverCard and NavigationMenu join.

## Running WebKit locally without root

Unpack the missing Ubuntu 22.04 libraries somewhere, copy the browser folder to another
`PLAYWRIGHT_BROWSERS_PATH`, and append the library folder to `LD_LIBRARY_PATH` inside the copied
`minibrowser-wpe/MiniBrowser` wrapper (it overwrites the variable, so setting it outside does
nothing), with `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`.
