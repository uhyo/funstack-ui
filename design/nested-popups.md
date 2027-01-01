# Nested popups: the layer gate

Status: **accepted**. A part of the conventions (`design/conventions.md`), with the same status.
It has its own section numbers: cite it as `nested-popups.md` 2.3.

This document is the mechanism behind conventions 3.9.16 (`design/overlay-open-state.md`), which
has the rule: what happens to a popup when what is around it hides, which popups come back, and
what is reported. Here is who calls what: the show order of a popup inside a popup, the walk
that takes nested popups out of the top layer with their layer, and the show that brings them
back. It is one mechanism for every library popup, in `internal/overlay/layer-gate.ts` and the
apply effect of `internal/overlay/use-apply-open-state.ts`. The apply effect itself (when a
Popup shows and hides its own element) is `popover.md` 2.5 and `dialog.md` 2.5; "the apply
effect" below is that effect, and "settled" its condition (nothing in flight, or the rendered
value is the latest intent).

| Section | Topic |
| --- | --- |
| 1 | The show order: a nested Popup is shown after the enclosing layer |
| 2 | A hidden layer keeps nothing shown inside it: the step out, its echoes, its order |
| 3 | A boundary that hides (`<Activity>`, Suspense) |
| 4 | Panels are layers (Accordion, Collapsible, until-found Tabs) |
| 5 | Closes with its layer (a submenu) |
| 6 | Closes when hidden (a popup that focus or interest holds open) |
| 7 | The container's next show brings them back (`rejoin`) |
| 8 | Focus when a nested popup is shown with, or without, its container |
| 9 | JS-free mode |

## 1. The show order: after the enclosing layer

Every library Popup in library mode (Popover, Menu, Combobox, MultiSelect, HoverCard,
NavigationMenu, and Dialog, AlertDialog, Drawer) gives its content a layer gate
(`internal/overlay/layer-gate.ts`). A Popup in JS-free mode gives none (9.2).
A Popup inside a library Popup whose popup is not shown yet does not show itself: it queues the
show on that gate and it runs right after the enclosing Popup's own show, in the same commit's
layout phase.

Layout effects run children first, so without this a popup that is open when its container
opens (`defaultOpen` or `open={true}` inside content that mounts with the container, or one
update opening both) would be shown first and then hidden by the container's `showModal()`,
`show()` or `showPopover()` (HTML "hide all popovers until"), and that hide would be reported as
a dismissal. The declared state wins: both end up shown, the inner one above, and no callback is
called.

### 1.1 The queue

A queued show is cancelled by the next run of the nested apply effect (its cleanup), which
decides again; that is what keeps it in step with committed state, so when it runs it re-checks
only that the popup is still connected, hidden and not `awaitingClose`, not committed state.
Every run of the enclosing Popup's apply effect ends by running its queue when its popup is
shown, whether or not that run showed it.

### 1.2 "Shown"

"Shown" is read from the enclosing Popup's element: its `popupRef`, else the element its apply
effect last ran on (a Suspense reveal re-attaches the ref after the children's layout effects),
with the enclosing Popup's latest committed `isShown`.

## 2. A hidden layer keeps nothing shown inside it

Conventions 3.9.16 has the rule and what the platform does in each case.

`close()` hides no popover and closes no dialog, `hidePopover()` hides no `manual` popover, and
nothing leaves the top layer when an ancestor stops rendering, so a popup open inside content
that hides would stay there: invisible, taking the next Escape or outside click (a nested modal
dialog keeping the page inert), or still on top of a container fading out. And the `auto`
popovers that a container's `hidePopover()` does hide would be reported as dismissed.

So every library popup still shown inside a layer that hides is hidden by the library first, the
deepest first. Which of two things that is follows the one test of conventions 3.9.16.1:

- a popup that stays open until it is dismissed or closed **steps out** (`hidePopover()`, or
  `close()` for a dialog, reported to nobody, its open state unchanged, no `awaitingClose`);
- one that focus or interest holds open closes (section 6).

### 2.1 The echo of a popover part's hide: the `libraryHide` marker

A popover part's hide sets the `libraryHide` marker. The closing `beforetoggle` of that hide
fires inside the library's `hidePopover()` call and consumes it: the hide is the library's and
nothing is told (conventions 3.9.2.1). The `toggle` that follows ends the hide and reports
nothing either.

Its listeners may not hear that hide (an `<Activity>` detached the ref first). The marker is
then dropped by the next event the Popup hears for the element: the opening `beforetoggle` of
its next show, or, for the fallback of conventions 3.9.2.1, a `toggle` with no `beforetoggle`
before it, which is then the echo.

### 2.2 The echo of a dialog's close: the tagged `close` event

A dialog's close sets no marker: its `close` event is consumed only by a close, and may come
when no listener hears it (the container's close releases its hold, the `<Activity>` hides the
content and detaches the nested ref before the event task), so a marker would stay and make the
next real dismissal look like the library's.

The step out instead counts itself as pending on the element, and a capture listener installed
once per element (left on it) tags the element's own next `close` events, one per pending step
out (`close()` queues exactly one, in order, before any later close can; two step outs before
the first event, with a show between them, tag both events). Only events whose target is the
element: a dialog inside it closing passes it in the capture phase.

The `close` listener ignores a tagged event and ends no wait: the step out ended the one its
`close()` began at once, and a library close begun since keeps waiting for its own event.
Nothing is left behind when nobody hears it.

### 2.3 Order: before the layer's own hide

Every hide the library makes of a layer steps out what is shown inside it first, for a popover
container as for a dialog container. (Or closes it, for the popups of section 6. The one popup
the walk leaves to the container's own hide is a submenu with its listeners attached,
when its menu is hidden as a close: section 5.)

- **A popover container**: its `hidePopover()` runs "hide all popovers until", which would hide
  the `auto` popovers inside with their own events (a dismissal when their listeners hear them,
  nothing when the close commit already hid the content); stepped out first, there is nothing
  for it to hide but the submenus of section 5, which close with it. The platform still restores focus to the container's opener when focus was in
  a nested popup (the nested element is a descendant of the container).
- **A dialog container**: a nested modal dialog closed after its container would restore focus
  to an element inside the closed container (focus on `<body>`); closed first, focus goes back
  into the container, and the container's `close()` returns it to the container's opener.

### 2.4 Every hide, not only the apply effect's

The rule of 2.3 holds for the apply effect's hide, and for each `hidePopover()` the library
calls on a shown layer as a fact (conventions 3.9.2): Menu's Tab-out, scroll and drag closes,
the right- and middle-click outside close of Menu, Popover and a NavigationMenu panel
(conventions 3.9.17, innermost first, so a popup nested in another records its own cause
before the outer hide would step it out), Combobox's and MultiSelect's focus-leaving close, the lost-interest hide,
HoverCard's Escape and press outside, NavigationMenu's focus-leaving close, a Menubar closing
one of its menus, and the hide half of Menu's move, whose show half
then re-joins what stepped out quietly: the move focuses the menu's first item.

One helper of `internal/overlay/layer-gate.ts` (`hideLayer`) does both steps for an element (it
finds the element's gate); no library-mode code calls `hidePopover()` on a layer without it.
The components reach it through `dismissShown` of `internal/overlay/fact-hide.ts`: when the popup
is shown, it records the event that caused the close on the popup's Root (conventions 3.9.6:
`details.event` of the fact), then hides it; the hide half of Menu's move calls `hideLayer`
directly (not a close). A dialog's fact closes go through `requestClose()` / `close()` and are
covered by 2.5.

### 2.5 A layer found hidden

Any other run of a layer's apply effect that finds it hidden (a fact closed it: the platform hid
what it hides and left the rest; or it waits for its own enclosing layer) steps out what is
still shown at its end.

### 2.6 Registration on the gate

The container reaches the popups inside it through its gate, where every nested apply effect
registers its own gate on each run (a Popup in JS-free mode has no gate and registers only its
hide, 9.1), kept while its element is connected (by the container's hide
the `<Activity>` of its content has already disconnected their effects). The gate prunes the
registrations of removed elements on every walk, and in the registration itself whenever their
number doubles since the last prune, so Popups that mount and unmount inside a layer that stays
shown do not pile up.

### 2.7 A popup hidden with its surroundings is not an open that is still pending

The closes a component has for a popup that is intended open but not shown yet (NavigationMenu's
focus-leave request, a Menubar superseding a pending open, HoverCard's close of a pending open
on Escape, a press or lost interest, the lost-interest request of `popover.md` 2.9) do not act
on a popup that is committed open and hidden with what is around it: a popup that stepped out,
or one of the closing kinds whose controlled parent refused the close (section 6). It was
reported once, or is not to be reported at all; the focus move of its container's hide adds no
second close.

`isSteppedOut(element)` of `internal/overlay/layer-gate.ts` tells them apart: hidden by the walk
or the boundary check, and since then neither shown nor found committed closed by a run of its
apply effect (the same end as "returns" has, 4.1). The components ask
`isOpenStillPending` of `internal/overlay/fact-hide.ts`. A popup the browser hid whose `toggle`
has not arrived is not an open still pending either (#276): its fact was told at the
`beforetoggle` and `false` is intended since, or, when a controlled parent refused it, the
re-open waits for that `toggle` (conventions 3.9.4).

### 2.8 Removed with its layer

A popup that closes with its layer (section 5) or when hidden (section 6) and is unmounted by
that layer's close (its content unmounts in the close commit when the layer has `transition`) is
reported closed by its own unmount check (section 3: the microtask finds the element gone) when
the layer around it is hidden, or was removed with it up to one that is (a second-level
submenu). Not when the whole tree left the page.

## 3. A boundary that hides

A Popup inside an `<Activity>` or Suspense boundary that hides (a `keepMounted` `Tabs.Panel`
switched away, a fallback shown again, the consumer's own boundary), with or without a library
container around it: no layer hides, so nothing walks, and the popup would stay in the top layer
although `display: none` is on an ancestor.

The Popup notices by itself: React runs the cleanup of its layout effects when the boundary
hides. The cleanup cannot tell that from an ordinary re-run or from StrictMode's simulated
unmount, so it only schedules a check for the end of the commit (a microtask: before the browser
paints or handles input). The check does nothing when the effects have run again, or when the
element has left the document (an unmount, which fires no event, as before).

Otherwise the popup steps out (the popups inside it first; a popup that focus or interest holds
open closes instead, section 6) and, when it is committed open and was shown since it was last
committed closed, counts as returning (4.1), also when something else hid it first (a refused
fact whose hide the boundary was hidden in): what is open inside it then comes back as quietly
as it does (8.2). Its listeners are detached by then; the echo rules of 2.1 and 2.2 cover that. When the effects
reconnect, the apply effect runs and shows it again (8.2).

A popover part whose own hide is under way (its closing `beforetoggle` heard, its `toggle` not
yet: the boundary was hidden by the commit of that hide's fact) does not step out: the browser
ends that hide, and the Popup is not shown again from inside it (`popover.md` 2.5, #304). The
gate still counts it as stepped out (and returning, when committed open): `isSteppedOut` reads
`true` until the `toggle` of that hide, or its end without one (conventions 3.9.2.1), commits and the apply effect
shows it again or finds it closed. That is harmless: such a popup is no open still pending
either (2.7), and the re-open of a refused fact is quiet anyway (8.2).

Another popover's hide can be under way instead: a nested Popover's `openChangeAction(false, { kind: "fact" })` that
hides a boundary around its parent and reveals it in a microtask. The parent is not closing, so
it steps out (a hide inside a hide is allowed), and the reveal's apply effect shows it inside
the nested popup's hide, which the platform blocks. It comes back a task later, still without
moving focus, and what is open inside it comes back with it (conventions 3.9.2.3, #307).

## 4. Panels are layers

`Accordion.Panel`, `Collapsible.Panel` and a `Tabs.Panel` with `keepMounted="until-found"` hide
their content with its effects still running, so a Popup inside cannot notice. Each gives its
content a gate of the same kind, without a popup of its own:

- shown while its `<details>` is open (or its `hidden` attribute is absent) **and** its own
  enclosing layer is shown;
- registered on the enclosing gate;
- a step out or `rejoin` asked of it is passed on to the popups inside.

It walks after every commit (a layout effect: closed, step out what is shown inside; open, run
the queue and the `rejoin`s) and on the browser's own changes, in JS-free mode too: the `toggle`
of the `<details>` (the browser toggles it without a commit), and for `hidden="until-found"` the
removal of the attribute itself, observed with a `MutationObserver` (`beforematch` fires before
the browser removes `hidden`, so a walk from the event would still find it hidden).

A Popup inside a closed panel does not show itself: it queues on the panel's gate as on any
hidden layer, so a `defaultOpen` Popover in a closed Collapsible is shown when the Collapsible
opens, as at a first open (initial focus). A dialog nested in a panel queues and steps out as a
popover part does (`hiddenByLayerShow` is about a container's show; a hidden panel holds both
kinds back).

### 4.1 What returns, and what is a first open

A popup **returns** when it was stepped out while committed open and has not been shown since
(any step out: a container's walk, a panel's, a boundary's, its own before its layer's show), or
when it was shown and hidden while committed open and a boundary hid it since (section 3); it
is no longer returning once shown or committed closed. One never shown since it was committed
open does not return: a boundary that hides and comes back while it waits in a closed panel
leaves its first show an open, with initial focus.

A panel that opens runs its queue and its `rejoin`s with `returnsQuietly()` true: a popup that
returns comes back without moving focus, one shown there for the first time is an open. Not
keyed on queue versus `rejoin`: a popup that re-rendered in the commit that closed its panel
stepped itself out and waits in the queue, and is still a return.

The direct show of the apply effect (no container being shown) is quiet for a popup that
returns. A container's show passes its own quietness on (`showingQuietly()`), whatever returns.

### 4.2 Chromium's display lock

Right after a `<details>` opens or `hidden="until-found"` goes, Chromium keeps the content
locked (`content-visibility`) until its style is updated, and a modal dialog shown inside before
that finds nothing to focus (focus lands on `<body>`). The panel reads its own box
(`getBoundingClientRect()`) before it brings anything back.

## 5. Closes with its layer

A Popup may declare that it closes when its layer closes rather than step out: Menu sets it on a
submenu's Popup (conventions 3.9.16.4). Each Popup declares what it does when what is around it
hides as one value, read when the hide is asked (`WhenHidden` of `layer-gate.ts`, the
`whenHidden` option of the popover hook): `"returns"` (it steps out and comes back; the default,
and every Dialog), `"closes"` (section 6) or `"closes-with-layer"` (section 6, and this section
for its own layer's closing walk: a submenu).

When the library hides the parent menu as a close (the apply effect's hide, a fact hide, the
hide half of a move), the submenu is closed as a fact instead: committed `false`,
`openChangeAction(false, { kind: "fact", reason: "dismiss" })` once.

- While its listeners are attached, the parent's own `hidePopover()` hides it and its closing
  `beforetoggle` reports it, inside that call and before the parent's own `beforetoggle`
  (conventions 3.9.2.1), with that event as `details.event`.
- When the close commit already hid the content (`transition`: the ref is detached), the walk
  hides it with the echo marked and reports directly, `details.event` being `undefined` (no
  event is heard).

## 6. Closes when hidden

### 6.1 Which popups

A Popup declares that it never steps out when focus or interest holds it open (conventions
3.9.16.1, 3.9.16.5): every menu Popup, top-level and submenu;
the Combobox and MultiSelect listbox; a NavigationMenu panel; a HoverCard; and a Popover for the
length of an interest open (`popover.md` 2.9: read when the step out is asked, not at render).
Their `whenHidden` is `"closes"`, a submenu's `"closes-with-layer"`, a Popover's `"closes"` only
during an interest open (otherwise `"returns"`).

### 6.2 The direct close

Every step out asked of it (the walk of a layer that hides as a close or only steps out, a panel
that closes, the boundary check, its own step out before its layer's show) closes it instead,
**directly**: when it is shown, the popups inside it are handled first (its submenus closed
directly too, a Popover stepped out), then it is hidden with the echo marked and the fact
reported at once (committed `false`, `openChangeAction(false, { kind: "fact", reason: "dismiss" })`,
`details.event` `undefined`), whether or not its listeners are attached: the hide around it is
one its own events cannot be left to (a dialog's `close()` and a panel hide no popover, a
boundary has detached the listeners). The echo is marked, so the `beforetoggle` of that hide
tells nothing: the close is reported once.

A popup that is not a part of its layer (a top-level menu) is closed directly by its layer's
closing walk too; a submenu reached by its own menu's closing walk keeps the rule of section 5.

### 6.3 Hidden, or unmounted with its layer

Hidden, it is not reported again (closed already, or open because a controlled parent refused
the close: its next show is then the refused re-open's, no initial focus). Unmounted with its
layer's content, the unmount check reports it as for a submenu (2.8).

A direct close leaves the popup "hidden with its surroundings" for `isSteppedOut` (2.7) until it
is shown again or found committed closed.

### 6.4 An interest open

An interest open ends when that close commits: a later open by the Trigger is not an interest
open. A close a controlled parent refuses does not end it: the popup shown again is the same
interest open, so losing interest hides it and the next step out asked of it closes it again.
Chromium ends the button's interest inside the hide, so what hides it is the next loss of
interest, after the pointer comes back to the button.

The library's own hides (echo) leave the interest flag to the close commit; a fact's hide
(`popover.md` 2.3: Escape, lost interest, light dismiss) ends it at once.

A close the parent accepts and an open it sets again, both committed while a boundary hides the
popup, leave the flag set: the Popup's effects see neither value change (React may render the
hidden subtree once, with the last value), so they cannot tell that pair from a refusal. That
open then closes, rather than steps out, at the next hide of its surroundings, reported to the
parent as any such close.

### 6.5 Closed by its own step out before its layer's show

When its own step out before its layer's show closes it, that run of its apply effect neither
shows it nor queues it on the layer: the commit of the report decides (a refused close re-runs
it hidden and queues then), so the layer's show cannot bring it back with initial focus first.

## 7. The container's next show brings them back

Each nested apply effect run leaves the gate a `rejoin`: its show decision (committed open,
settled, hidden, no `awaitingClose`), with that run's committed `open` and `pending` (any change
of them re-renders the Popup and replaces the `rejoin`) and the in-flight request, latest
intent, `awaitingClose` and shown state read when it runs.

A popup that a step out or a closing walk closed and reported since that run (it closes when
hidden, or with its layer) is not shown by its `rejoin`: the commit of the report decides, as
for the queue (6.5), so a container shown again in the same commit (a refused fact) does not
flash it open.

The container's show does three things in order, so a nested popup comes back whether or not it
re-renders in that commit (a container reopened while its content is still held for a CSS exit
animation, or memoised content):

1. it steps out the popover parts still shown inside it (a nested popup shown inside a hidden
   layer, which its show would hide: also done by the nested apply effect itself when it runs
   first, then it queues as in section 1);
2. it runs its queue (1.1);
3. it runs the `rejoin` of every popup inside it.

A nested Popup whose effects are disconnected (inside a hidden `<Activity>` or Suspense boundary
of the container's content) has no `rejoin`; its apply effect decides when they reconnect. A
shown nested popup re-joins the popups inside it in turn. A panel that opens does the same for
the popups inside it.

## 8. Focus

### 8.1 Shown with its container

Shown with its container (the queue or the `rejoin` of a Popup's show): the nested popup is
shown last, so its initial focus wins over the container's: a `defaultOpen` Menu in a Dialog
focuses its first item, not the Dialog's `initialFocus` or AlertDialog's default Cancel. A
Combobox moves no focus.

Known limit: a nested modal dialog shown by its container's show (at mount, or by `rejoin`)
records the container's initial focus target as the element the platform returns focus to, so
its close (Escape) focuses that element rather than the nested Trigger; the platform's restore,
left as it is.

### 8.2 Shown again with no container being shown

A popup that returns (4.1), shown again with no container being shown (the apply effect's own
show after a boundary step out, or a panel that opens, from its queue or its `rejoin`): **no
focus moves** (conventions 3.9.16.3). A popup shown for the first time when a panel opens is
an open, with its initial focus (section 4). The show is the refused
re-open's (no initial focus target, the popup `inert` for the call).

A non-modal dialog needs more in Chromium, where `show()` of a dialog with nothing focusable
blurs the focused element: the library focuses that element again right after the call
(`preventScroll`; `showWithFocus` does it for every show that moves no focus, the refused
re-open of #156 included). A modal dialog is shown as at any open and takes focus.

The mark "stepped out by a boundary" is consumed by that show, and dropped when the first run
after the reconnect finds the popup committed closed or shows it through an enclosing Popup's
queue or `rejoin` (it is then shown with its container, 8.1).

**Such a show passes its quietness on**: while it runs its queue and the `rejoin`s, the gate's
`showingQuietly()` is true, and a popup shown from there is shown without moving focus too (a
Popover in a Popover in a tab switched away and back: both come back, neither takes focus). A
panel that opens re-joins the popups inside it the same way, and so does the re-open of a refused
fact (conventions 3.9.4).

## 9. JS-free mode

### 9.1 A JS-free Popup inside a layer or a boundary that hides

A Popup in JS-free mode inside a layer or a boundary that hides is hidden with it
(`hidePopover()` / `close()`), which closes it: the DOM is its state, the Trigger's `data-open`
follows it, and it is not shown again. It registers on the enclosing gate for that walk only (no
`rejoin`, nothing queued) and runs the boundary check of section 3.

### 9.2 A JS-free container gives no gate

A Popup in JS-free mode gives no gate (the browser shows it; nothing waits for it), so what is
inside a JS-free container is neither held back nor stepped out.
