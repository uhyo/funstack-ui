# @funstack/ui conventions: overlay open state

Part of the API conventions: section 3.9 of `design/conventions.md`, which keeps its heading as
a stub, and the light-dismiss traps that section 3.5 points to. Same status and rank as that
document (accepted and binding; `docs/vision.md` wins over it, it wins over a component
design), and the same rule for history (`design/CHANGELOG.md`).

The sections keep their numbers, so "conventions 3.9.4" is section 3.9.4 here. A section number
in the text that is not a heading of this document (2.1, 2.2, 2.4, 3.4, 3.5, 5.1, 7.4) is a
section of `design/conventions.md`, or of the document its stub there names.

## 3.9 Overlay open state: requests and facts

The `open` state of an overlay is the one state in the library that both kinds of change of 2.1
reach: parts ask for a change (a request), and the browser performs one in front of the user (a
fact). Both go to the state's one callback, `openChangeAction`: it is asked for a request and
told a fact, and `details.kind` says which (3.9.1). This section is the rule for **every owner
of an overlay's `open`, and this sentence is the one list of them** (ten props types, the
last three named below): `Popover.Root`, `Menu.Root` (a
context-menu Root and each submenu Root included), `Combobox.Root` and `MultiSelect.Root`
(their `open` only), `DatePicker.Root` (its `open` only), `Dialog.Root`, `HoverCard.Root`, and `NavigationMenu.Item`, the owner of
one flyout with Popover's model (`navigation-menu.md` 2). All of them run on
`internal/overlay/use-overlay-root.ts`. Each component doc has a table of which cause goes to
which channel: `popover.md` 2.8, `menu.md` 2.4, `combobox.md` 5.6, `date-picker.md` 2, `dialog.md` 2.7,
`hover-card.md` 2.5, `navigation-menu.md` 3.3. `AlertDialog.Root` is `Dialog.Root` with `modal` fixed
(`alert-dialog.md` 5), and `Drawer.Root` is `Dialog.Root` with its own transition types
(`drawer.md` 4.4, 9): what this section says of Dialog holds for both. Tooltip has no `open` prop and no callback
(`tooltip.md` 4.1); a toast has no open state, its fact is `onClose` (`toast.md` 9). Every other
document, the docs site and the agent skill included, says "the owners listed in conventions
3.9" or copies the list whole; none keeps a shorter list of its own.

### 3.9.1 The props

| Prop | Type | Hears |
| --- | --- | --- |
| `open` / `defaultOpen` | `boolean` | Controlled value / initial uncontrolled value. |
| `openChangeAction` | `ChangeAction<boolean, <C>OpenChangeDetails>` | The one callback of `open`. **Asked for a request**: an open, and a close a part asks for. Awaited, pending, optimistic, rolled back and reported on failure, veto in controlled mode (section 2). **Told a fact**: the popup was closed without the library performing the close. Called with `false` in the fact's event, not awaited (below). |

There is no second callback. `open` has the three props of every state (2.1), and an
`onOpenChange` passed from JavaScript gets a development message (3.9.13).

**`details.kind` says which call it is.** `<C>OpenChangeDetails` is one type (`kind`, `reason`,
the virtual `event`, Dialog's `returnValue`):

```ts
interface OverlayDetails extends ActionDetails {
  /** `"request"`: asked, before the change; awaited. `"fact"`: told, after it; not awaited. */
  readonly kind: "request" | "fact";
  readonly reason: ChangeReason;
}
```

- The two values are those of an event log entry's `kind` (conventions 16.2), and mean the same:
  the entry of a call and the call's `details` always agree.
- A call with `true` is always a request (3.9.12); a call with `false` is either.
- It is a field and not a rule about `reason`, because `reason` says what the user did and not
  whether the library held the change (3.9.2 has the crossovers): code that must know whether its
  promise is awaited, or whether `details.reject()` refuses or brings the popup back, would have
  to know that list.
- It is an own, serialisable property, so a Server Function passed directly receives it.
- Only an overlay's `openChangeAction` is ever told a fact, so no other action's `details` has
  the field.

```tsx
// Controlled. Every open and close reaches the one setter.
const [open, setOpen] = useState(false);
<Dialog.Root open={open} openChangeAction={setOpen}>

// Uncontrolled: load on open (a request). A dismissal is told to the same function.
<Popover.Root openChangeAction={async (open) => { if (open) await preloadFilters(); }}>

// Code for dismissals only.
<Popover.Root
  open={open}
  openChangeAction={async (next, { kind, reason }) => {
    if (next) await prefetchFilters();
    if (kind === "fact") track("filters closed", reason);
    setOpen(next);
  }}
>
```

**A fact told to `openChangeAction`.** A fact is told by calling
`openChangeAction(false, details)` with `details.kind: "fact"`, the way an `on*` handler is called
(2.1): in the fact's event,
synchronously, outside any transition, not awaited. So `openChangeAction={setOpen}` adopts a
dismissal urgently, in the fact's commit (3.9.4). The one exception to "outside any transition" is a
popup that the app itself hides before the first `await` of an action (3.9.3).
It is not a request:

- nothing is pending or optimistic for it, and the popup is already closed;
- a promise it returns is not awaited and does not count as pending (conventions 2.3.1). On a
  controlled Root it is the parent's answer on its way: until it settles the popup is not shown
  again (3.9.4);
- it is not told a dismissal while its own `false` for the same open is unsettled (3.9.5);
- its synchronous part runs inside React's action scope (`internal/action/tell-action.ts`), so the
  callback's own `useOptimistic` may be set for a fact as for a request. The scope is not a
  transition: a `setState` there is urgent;
- `details.reject()` refuses nothing, since the popup has closed. On a controlled Root it says that
  `open` will stay `true`, so the popup is shown again now, without the wait of 3.9.4. It may be
  called after an `await`. On an uncontrolled Root it has no effect;
- a throw or a rejected promise is the action prop's failure and is reported as one
  (conventions 2.4); there is nothing to roll back.

A fact is told at the action's turn (conventions 2.5 rule 9): while a call of
`openChangeAction` is unsettled (an open that awaits a load), the telling waits for it, and the
popup, which the browser has closed, is not shown again meanwhile (3.9.4), also when the call
that runs sets `open={true}`: that answers the request before the fact. So an action that
ends with `setOpen(open)` ends on the dismissal. The telling is made at its turn as it would be in the
event, outside any transition, and by the action of the event (conventions 2.5 rule 4). A promise it returns takes the
turn until it has settled, so a re-open made meanwhile is shown at once and told after it. A re-open
made while the telling waits replaces it: the dismissal is never told, and the re-open is not asked for
when the open that ran has succeeded.

**One call for one close.** The telling is left out when the call before it was a `false` that
succeeded and the parent has not set `open={true}` since (a `false` that failed is followed by
the telling, 3.9.5): a close was asked for, opened again before
that settled, and dismissed. The same holds for a dismissal of a popup whose close has settled but is
not on screen yet, since another pending action holds the parent's update. `navigation.back()` called
twice would leave the page.

**Requests take turns too.** A Close part pressed while `openChangeAction(true)` is unsettled
hides the popup at once; `openChangeAction(false)` is called when the open has settled. A
re-open made in that time replaces the waiting close, and neither is called (the re-open is, when
the open failed or something else closed the popup since). A call that fails leaves things as they were:
after an open that failed, a waiting close is not called, since nothing was opened and `navigation.back()`
would leave the page; after a close that failed, neither is a waiting re-open. An action that sets
`open` early and then fails has changed it, so there the waiting request is called. A request that
fails is undone on the Trigger at once, also while another action is pending (conventions 2.5 rule 7), so the
next click asks for the same again and never for the close of a popup that did not open. Until the last request's own call is
over, the popup and the Trigger follow what the user asked for, not the answer to the call before:
a waiting close stays hidden although the parent sets `open={true}`, and a re-open during a slow
close keeps the popup shown although it sets `false`. Calling the close
at once, next to the open, would let the open's `setOpen(true)` land last and show the popup
again.

An action that must tell the two apart reads `details.kind`. Load-on-open code needs nothing:
it runs for `true`, which is always a request.

The prop is not for logging alone. An app that logs listens on the event log (conventions 16):
one entry where the action is or would be called, `kind: "request"` or `"fact"`,
and no change to how the Root behaves.

### 3.9.2 What is a fact

**A fact is the platform event (`beforetoggle` with `newState: "closed"` on a popover, `close`
on a dialog) of a hide that the library did not perform in its apply effect.** Which event, and
why, is 3.9.2.1. The library's own
hide is recognised by a marker set in the apply effect, not by "`false` is already intended",
so a dismissal during a pending part close is a fact and not mistaken for the echo. The set
includes hides the library _triggers_ but cannot hold, because holding them would leave a popup
on screen that the user has already left: Menu's Tab-out and scroll close, the right- or
middle-click outside close of Menu, Popover and a NavigationMenu panel (3.9.17),
Combobox's focus-leaving close, the lost-interest hide (HoverCard's on both of its paths),
HoverCard's Escape and press outside, NavigationMenu's focus-leaving close of a shown panel,
Dialog's JS Escape and light dismiss, a Drawer's swipe
(the library finishes the slide, then calls `requestClose()`; `drawer.md` 4.4), the close of a
popup that focus or interest holds open when what is around it hides (3.9.16).

**`kind` and `reason` are independent.** `details.kind` says whether the library held the change;
`reason` (2.2) says what the user did. Most facts are `"dismiss"` and most requests
`"activate"`; `"platform"` is always a request (3.9.12, 3.9.18: a popup found open at mount,
and an open with no invoker behind it) on a Root in library mode (in the event log, a JS-free
popup found open at mount or opened by a script is a `"platform"` fact, conventions 16.6). The
crossovers:

| `kind` | `reason` | Where |
| --- | --- | --- |
| `"fact"` | `"activate"` | A consumer's own invoker button (`popovertarget`, `commandfor` with a popover command) closes a popover, menu or listbox: the user acted on a button, the browser performed the hide. |
| `"request"` | `"dismiss"` | A close the library does hold although no part asked: the pointer leaving a hover-opened submenu, lost interest while an interest open is still pending (nothing is shown yet; the `false` supersedes the open), a HoverCard's Escape or press while its open is still pending, a Menubar's switch away from a menu whose open is still pending, focus leaving a NavigationMenu Item whose open is still pending, a Combobox or MultiSelect that becomes `readOnly` while its listbox is open. |

No fact is told for a change the consumer made through the `open` prop, for the
library's own hide after a request, for the library's re-open of a refused fact, for removal
from the document, or for a step out: the library's hide of a popup because what is around it
hid, and the show that brings it back (3.9.16). A step out changes no state. A removal is
the removal of a popup that is still shown. A dialog that was dismissed and removed before its
`close` event came is a dismissal, and is reported (3.9.2.1).

#### 3.9.2.1 When a fact is told

A fact is told at the first event after which the hide cannot be stopped.

- **A popover part** (Popover, Menu, Combobox, MultiSelect, HoverCard, a NavigationMenu panel):
  the closing `beforetoggle`. It is not cancelable, and it fires synchronously inside the hide,
  whoever started it: the browser (Escape, light dismiss, an invoker, another popover opening),
  a script, the library's own fact hide (3.9.2), or a library Dialog's show (3.9.2.4). When the hide algorithm returns, the popup
  is hidden; no listener can keep it shown. The `toggle` event follows a task later and says
  that the hide has ended (3.9.3). Not always: a popup hidden again inside its own hide gets
  no `toggle`, and the library ends that hide by itself ("A hide that ends without a
  `toggle`", below).
- **A dialog** (Dialog, AlertDialog, Drawer): `close`. Its closing `beforetoggle` is final too
  (it comes after `cancel` and is not cancelable), but the close is not done there, and what is
  left is what the action needs (measured in Chromium and Firefox,
  `memo/architect/probes-303/`): the `returnValue` of this close is not written yet; a modal
  dialog is still modal, so nothing outside it can be focused and the platform's focus return
  has not run; and the microtask after the listener, where the fact's commit would run, is
  inside the close in Chromium and after it in Firefox. At `close` all of it is done, in every
  engine.

**A dialog's `close` is always heard.** The event comes a task after the close, and a commit
can land in between. So the Popup's `close` listener stays on the element from the closing
`beforetoggle` until that event has come, whatever happens to the Popup meanwhile (the event
fires on a hidden and on a removed `<dialog>`: measured in Chromium and Firefox, and pinned
by browser rows in all three engines):

| Between the closing `beforetoggle` and `close` | At `close` |
| --- | --- |
| Nothing | the fact (3.9.3), or the end of the library's own close |
| An `<Activity>` or Suspense boundary hid the Popup and detached its ref (a `keepMounted` popover part around the Dialog ended its hide first: Firefox and WebKit fire the popover's `toggle` before the dialog's `close`) | the same. The wait ends, so the Dialog can be shown again. The Dialog moves no focus: what hid it decides |
| The same, and the ref was attached again | the same, once |
| The Popup unmounted (a popover part around the Dialog, without `keepMounted`, ended its hide first) | the fact is told: `openChangeAction(false)` and the event log, from the last render's props. The dialog was dismissed before it was removed, so this is not a removal (3.9.2). State writes go nowhere |
| The `<dialog>` element was replaced (a remount) | the old element's listener is dropped; the fact is replayed for it in a timer task (`dialog.md` 2.5) |

A step out's `close` is not waited for (the step out ends its own wait at once), so nothing is
kept for it.

Why not `toggle`, where the fact was told before (#295): HTML gives `beforetoggle` an order and
`toggle` none.

- The closing `beforetoggle` events of one gesture fire innermost first, in every engine: "hide
  all popovers until" hides the popovers inside a popover before it, and light dismiss runs the
  popovers before the dialogs. So **the popover parts that one gesture closes report innermost
  first, and all of them before any dialog that the same gesture closes**, in Chromium, Firefox
  and WebKit alike.
- `toggle` is a task on the DOM manipulation task source and a dialog's `close` a task on the
  user interaction task source. HTML defines no order between the two. Chromium fires the
  `close` first, Firefox and WebKit the `toggle`
  (`memo/platform-researcher/upstream-295-302.md`). A fact told at `toggle` came after the
  fact of the dialog around it in Chromium, or not at all when that dialog's fact had unmounted
  the content.

What it means for an action that is told a fact:

- **The popup is still in the top layer when it runs**: `:popover-open` matches,
  and the platform has not restored focus yet. An action that reads the DOM reads the state
  before the hide. One that moves focus out of the popup keeps it: the platform restores
  focus only from inside the popup.
- **It may run inside a React commit.** The library's show of one popover hides the other
  `auto` popovers ("hide all popovers until") from a layout effect, and their `beforetoggle`
  fires inside that call. A library Dialog's show hides them from its layout effect too, right
  before `showModal()` / `show()` (3.9.2.4): the dialog is not open yet when the action runs. As for the closes of 3.9.16.5: set state directly, and do not call
  `flushSync`.
- **It runs inside the hide, and so does the commit of the state it sets.** The platform lets
  no popover be shown there. A library popover that this commit mounts open or brings back is
  shown a task later instead (3.9.2.3). The action's own `showPopover()` on another element
  throws: call it from a task (`setTimeout`).

Hides that fire no closing `beforetoggle`, or one the Popup does not hear:

| Hide | Events | The fact |
| --- | --- | --- |
| The element is removed from the document while shown | none | none: a removal is not a fact (3.9.2) |
| The second pass of "hide all popovers until", after a `beforetoggle` listener changed the popover stack (HTML hides the rest with events off) | none | none: the Root still holds `open`, and the next commit of the Popup shows the popup again. Not reachable without a consumer's own `beforetoggle` listener that shows or hides popovers |
| The Popup's listeners were detached at the `beforetoggle` and attached again by the `toggle` (the ref was moved in the commit that hid it) | `toggle` only | told at the `toggle`, with that event (the fallback) |
| The popup element was replaced between the two events (a remount) | `beforetoggle` only | told at the `beforetoggle`. The `toggle`'s work is replayed for the old element (`popover.md` 2.5) |
| The listeners were detached after the `beforetoggle` (the fact's commit hid an `<Activity>` around the Popup, by the consumer's action or a Dialog's fact that hides its `keepMounted` content), so the `toggle` may have reached nobody | `beforetoggle`; the `toggle` heard or not | told at the `beforetoggle`. The hide is ended as one without a `toggle` (below), whether or not the boundary has been revealed by then. The step out of that `<Activity>` hide leaves the hide alone, and a reveal inside the hide neither shows the popup nor reads it as opened (`popover.md` 2.5, #304) |
| The popup was hidden again inside its own hide, after the `beforetoggle`: a dialog was shown (`showModal()` and `show()` run "hide all popovers until"), or `hidePopover()` was called on a popover around it. The hide the browser was running finds the popup hidden and returns | `beforetoggle` only: no second `beforetoggle`, and no `toggle` is queued (measured in Chromium and Firefox, `memo/architect/probes-308/`) | told at the `beforetoggle`. The hide is ended as one without a `toggle` (below) |
| A dialog the library does not show is shown while the popup is shown, in WebKit: a consumer's own `<dialog>`, or a JS-free Dialog opened by the browser's `show-modal` command. WebKit's `show()` and `showModal()` run "hide all popovers until" with events off (`hidePopoversForTopLayerElement(…, FireEvents::No)`), against HTML, which fires them. Chromium and Firefox fire both | none | none: the library is not told. The Root still holds `open` with the popup hidden, and the Popup's next commit shows it again. The library's own Dialog does not reach this row: it hides the popover parts itself, with events, before its show (3.9.2.4). A consumer does the same for a `<dialog>` of their own: `hidePopover()` on what is open, or a library Dialog |
| An `<Activity>` or Suspense boundary detached the listeners before the hide | none heard | the library's own step out or direct close (3.9.16), which reports where it hides |

**Never twice.** Each hide is told once: the `toggle` reports only a hide whose `beforetoggle`
the Popup did not hear.

**A hide that ends without a `toggle`.** The wait a closing `beforetoggle` begins
(`awaitingClose`) must end, or the popup can never be shown again. So every closing
`beforetoggle` a popover part hears arms a check: two timer tasks later (`setTimeout(…, 0)`
inside one: the first usually runs before the `toggle`, the second after it, measured in
Chromium and Firefox), when that same hide still waits, the element is the same and the popup
is hidden, the library does the work of the `toggle` itself: the wait ends, the `shown` mirror
and the listeners that live while shown are dropped, the exit hold is released, focus is
returned by the rule of `popover.md` 6.2 (only from `<body>` or from inside the hidden popup:
never out of a dialog that opened meanwhile), and the commit at the end of a fact's hide is
made (3.9.4: a refused fact is shown again). Nothing is told: the fact was told at the
`beforetoggle`. A `toggle` that does come after that, finding the popup hidden, only mirrors
the state. A `toggle` that came first, a step out (which ends its own wait) or a new hide
leaves the check nothing to do. The popup element replaced is the remount row above, with its
own replay.

The order of the two timers and the `toggle` is not guaranteed by HTML. It does not have to be:
the check and the `toggle` do the same work, and whichever comes second finds it done.

What reaches it from ordinary code is a dialog opened by an action that is told a fact:

```tsx
<Popover.Root
  openChangeAction={(open, { kind }) => { if (kind === "fact") dialogRef.current?.showModal(); }}
>
```

The dialog shows inside the hide and takes focus; the Popover is closed and opens again later.
When that dialog closes, the platform returns focus to what was focused when it opened, which
was inside the popover: focus ends on `<body>`. An action that wants the Trigger focused opens
its dialog from a task (`setTimeout`), after the hide has returned focus. The library's own
Dialog does that by itself (3.9.2.3).

#### 3.9.2.2 A non-button Trigger pressed while open

Light dismiss spares a `<button>` that names the popover and nothing else (the light-dismiss
traps below, item 2), so a press on a Trigger rendered as another element hides the popup. The
library adds nothing to that: **it is the light dismiss it is, a fact with `"dismiss"` and the
closing `beforetoggle` as `details.event`**, as for a press anywhere else outside the popup.

It is not reported as `"activate"`. The hide runs before the `pointerup` is dispatched to the
page (measured in Chromium and Firefox, `memo/architect/probes-295/`), so the `click` comes
after the fact and cannot name its cause, and a cause recorded at the `pointerdown` would be
special handling for a setup the library already warns about: the non-button development
warning (`popover.md` 2.7) says that a press on such a Trigger while open dismisses the popup.

The one thing the Trigger does: **the `click` of that press does nothing.** `false` is intended
by then, so the click would otherwise open the popup again. The Trigger recognises the press by
the popup being hidden while its `toggle` has not arrived (`hiddenBeforeToggle()`: the `shown`
mirror is written at the `toggle`, which comes after the `click`).

Only after a hide by the browser. After the library's own (a Close part, a Menu item, the `open`
prop), a press on the Trigger in that window is a new one and opens the popup again: the closing
`beforetoggle` notes whose hide it is.

The same holds for **every click that opens a popover part**: the click of a press that light
dismissed the popup opens nothing. Besides a non-button Trigger that is a Combobox input with
`openOnClick` reached through its `<label>`: the press on the label is outside the popup, the
listbox is dismissed at the release, and the browser then forwards the click to the input
(`combobox.md` 5.1). A press on the input itself is not a dismissal (the pointer-capture lever
of the traps below, item 3), and a `<button>` Trigger is spared by the platform.

#### 3.9.2.3 A show the platform blocks is made a task later

HTML refuses `showPopover()` while any popover of the document is being shown or hidden: the
call throws `InvalidStateError` ("show popover" step 2, whatwg/html#12345; Chromium, Firefox
and WebKit). Library code runs there. A fact is told at the closing `beforetoggle` (3.9.2.1),
so the action runs inside the browser's hide, and so does the commit React makes for
the state it set: `beforetoggle` is a discrete event, the update is synchronous and is
flushed in the microtask checkpoint after the listener, which is still inside the hide when the
browser started it (Escape, light dismiss, an invoker). Every popover the library shows in that
commit would throw from a layout effect:

| Shown in a commit inside another popover's hide | Example |
| --- | --- |
| A popover part mounted open | `openChangeAction={(open) => { if (!open) setConfirm(true); }}`, told a dismissal, with `{confirm && <Popover.Root defaultOpen>…}` (or `open`) |
| A popover part that comes back: a boundary around it revealed (`nested-popups.md` 3), its container shown | a nested Popover's action, told a dismissal, hides an `<Activity>` around its parent and reveals it in a microtask (#307) |
| The toast region | `openChangeAction={(open) => { if (!open) toast({ title: "Closed" }); }}`, told a dismissal |
| A Tooltip on its JS path opened with no delay (another tooltip is showing) | the hide returns focus to a Trigger that has a Tooltip |

A popover part that is already mounted and gets `open={true}` from the action is not in the
table: the Popup follows the deferred value (3.2), which commits in a later task.

**The library never throws for it, and the show is not lost.** Every `showPopover()` of the
library goes through `tryShowPopover` (in `internal/overlay`), which returns `false` for a
blocked show: the call threw `InvalidStateError` on an element that is connected, has the
`popover` attribute and is hidden. Anything else is thrown as before. The library keeps no
record of running hides: only the browser knows them all (a popover that is not the library's,
a script's `hidePopover()`), and the hide has no event at its end.

What follows a blocked show:

- **A popover part** (the apply effect's show, the show after the enclosing layer, a `rejoin`,
  the show half of Menu's move): the Popup commits again a timer task later
  (`setTimeout(…, 0)`: a task never runs inside a show or a hide), and the apply effect decides
  again from the committed state, as after any commit. Closed meanwhile, nothing is shown.
  Until then the popup is what it was: hidden, open in state, nothing told. What the blocked
  call consumed is put back: `quietNextShow`, so a return or the re-open of a refused fact
  still moves no focus. The show did not happen for the layer gate either: nothing queued on
  the popup runs and nothing inside re-joins before the show that succeeds. One timer per
  Popup; a commit of the Popup that comes first decides by itself. The timer's commit is not
  made once the Popup unmounted.
- **The toast region**: the Viewport commits again a timer task later and its layout effect
  shows the region. The toasts' timers are not held for that task.
- **Tooltip** (JS path): the show runs again from a zero-delay open timer, which a close
  cancels like any pending open.

A blocked show in three tasks in a row of one Popup (or of the Viewport, or of one Tooltip),
with none that succeeded in between, is thrown: that is not a running hide but a
`showPopover()` that always fails (a consumer's `beforetoggle` listener that changes the
`popover` attribute), and a retry would loop. Counted per task, not per call: a hide blocks
every commit made inside it, and one gesture's commits can show the same Popup more than once
(a Popup mounted open makes two blocked calls in Chromium and Firefox).

What a consumer sees: the popup appears a task after the hide that blocked it, usually before
that hide's `toggle` (measured in Chromium and Firefox, `memo/architect/probes-307/`), and
never in the fact's commit. The hide's own focus return has run by then, so
the initial focus of the popup shown is not undone by it.

**A dialog is not blocked by the platform, and the library holds its own.** `showModal()` and
`show()` return inside a popover's hide (measured in Chromium and Firefox), but they hide that
popover again ("hide all popovers until"): its hide ends with no `toggle` and without its focus
return (3.9.2.1), so the dialog would remember an element inside the hidden popover and its
close would leave focus on `<body>`. So a Dialog, AlertDialog or Drawer Popup does not call
`showModal()` / `show()` while a library popover part is inside its hide; it commits again a
timer task later and its apply effect decides again, as a blocked popover part does. A show that is held
hides nothing yet: the popover parts are hidden by the show that is made (3.9.2.4). The usual
code that reaches it:

```tsx
<Popover.Root openChangeAction={(open) => { if (!open) setConfirm(true); }}>…</Popover.Root>
{confirm && <Dialog.Root defaultOpen>…</Dialog.Root>}
```

The popover's hide then ends as any other (its `toggle`, focus back on the Trigger after
Escape), the dialog opens a task later, and closing it returns focus to the Trigger.

"Inside its hide" is known exactly for the library's own popover parts: the Popup heard its
closing `beforetoggle`, no timer task has run since, and the popup still matches
`:popover-open`. The hide runs inside the task of that `beforetoggle` (the platform hides the
popup before the hide algorithm returns), so the record is dropped a timer task later at the
latest, and earlier once the popup is found hidden or disconnected, or at its next opening
`beforetoggle`. So an unmounted part is not kept, and a part shown again with no opening
`beforetoggle` heard (an `<Activity>` had detached its listeners) does not keep a Dialog
waiting: each wait of a Dialog needs a new hide. A popover that is not the library's is not
known, and a `<dialog>` the consumer shows is the consumer's call: both end as 3.9.2.1
says.

A Popover that refuses the dismissal (`open` stays `true`) while its action opens a dialog is
shown again at the end of its hide, and the dialog's show a task later may dismiss it once more
(a second fact, refused again): which comes first is the engine's task order. Neither repeats,
and it ends with both shown in every engine (3.9.2.4).

#### 3.9.2.4 A library dialog hides the popover parts before its show

HTML has a dialog's `showModal()` and `show()` hide the `auto` and `hint` popovers that are not
around the dialog ("hide all popovers until", with `beforetoggle` and `toggle`). WebKit hides
them with no event (3.9.2.1, #311), so a Menu, a listbox or a Popover that was open when a
Dialog opened stayed open in state: `data-open` on its Trigger, and the next press on the
Trigger closed what was not shown.

**Every `showModal()` and `show()` the library calls is preceded by the library's own
`hidePopover()` on each library popover part that the call would hide.** The events fire in
every engine, each part reports its dismissal as it does in Chromium and Firefox (a fact,
`"dismiss"`, its closing `beforetoggle` as `details.event`; 3.9.16.2), and the platform's own
hide, which follows inside `showModal()` / `show()`, finds none of them shown.

- **In every engine, with no feature check.** A check at runtime would have to show a popover
  and a dialog in the consumer's document, which hides the popovers that are open there. The
  one path is also the one the tests run in all three engines. In Chromium and Firefox it
  changes the order of the events and the focus return, below; nothing else.
- **Which calls.** A Dialog, AlertDialog or Drawer Popup's show in library mode (the apply
  effect's, a re-open of a refused fact, the show after the enclosing layer, a `rejoin`), and
  the `show()` the Trigger of a JS-free non-modal Dialog calls. Not a show that is held
  (3.9.2.3) or waits for its layer: the parts are hidden right before the call that is made.
  Not the browser's `show-modal` command of a JS-free Dialog and not a consumer's `<dialog>`:
  the library does not run those (the table of 3.9.2.1).
- **Which parts.** The parts shown as `popover="auto"` or `"hint"` through the shared popup
  hook (Popover, Menu and its submenus, ContextMenu, the Combobox and MultiSelect listboxes, a
  NavigationMenu panel, a HoverCard with `experimental_hint`), in either mode,
  that are shown and **not around the dialog**. A `manual` popover is never hidden by a
  dialog: the default HoverCard and Tooltip, the toast region. A Tooltip with
  `experimental_hint` is left to the platform: it holds no open state that a consumer sees,
  and it closes with the pointer or focus that opened it.
- **Around the dialog** is the platform's "topmost popover ancestor" walk, from what the
  library knows. A part is around the dialog when its popup element contains the dialog
  element, or contains the popup element or the `source` of a part that is around the dialog
  (the element it was shown with: its Trigger, or the element named in `ShownPopup.source`;
  the platform nests a popover in the one that holds its `source`). "Contains" is in the flat
  tree, as the platform's walk: a shadow root's host and the slot an element is assigned to are
  its parents, so a Dialog rendered into a shadow root inside a Popover's content is inside that
  Popover. So a Dialog rendered in a
  Popover's content hides neither that Popover nor the Menu whose item opened it, and does
  hide a Combobox listbox open next to it in the same Popover. A Dialog whose Popup is
  rendered outside a Popover hides that Popover even when its Trigger is inside: the platform
  nests a dialog by where its element is, not by an invoker.
- **A popover that is not the library's stops the walk.** When the walk meets a shown `auto`
  or `hint` popover that is not a library part (a consumer's own popover around the dialog),
  the library hides nothing and leaves the hide to the platform: it cannot know what that
  popover is nested in, and hiding one part too many would hide the dialog's own surroundings.
  In WebKit that case is the gap of 3.9.2.1.
- **It is the platform's hide, done by hand**: a plain `hidePopover()`, with no library marker
  and no walk of what is inside the part (3.9.16.2.2 does not apply). The call hides the
  popovers nested in that part first, each with its own events, so the parts report innermost
  first (3.9.16.2.1) whatever order the library calls them in; a part found hidden by an
  earlier call is skipped. What the platform leaves shown inside a hidden part (a `manual`
  popup, a dialog) steps out when that part's fact is adopted, as after a press outside.
- **A refused dismissal** (a controlled Root whose `open` stays `true`) is shown again at the
  end of its hide, as after any refused fact (3.9.4): over the dialog, and inert while a
  modal dialog is open. The same as in Chromium and Firefox before this rule.

What differs from the platform's own hide, in every engine:

| | The platform's hide inside `showModal()` / `show()` | The library's, before it |
| --- | --- | --- |
| When the part's fact is told | after the dialog's opening `beforetoggle`, with the dialog open and in the top layer | before it; the dialog is still closed |
| Focus that was inside the part | not returned. The dialog remembers the element inside the hidden part, and its close leaves focus on `<body>` | returned by `hidePopover()` to the element focused before the part opened (its Trigger, usually), then the dialog takes focus and remembers that element: its close returns focus there. Also before a show that moves no focus itself (the re-open of a refused non-modal Dialog, 3.9.4): focus inside a part that is being hidden cannot stay |
| The part's `toggle` | a task later | a task later, the same |

Measured on plain DOM in Chromium and Firefox (`memo/architect/probes-311/`); WebKit by the
browser rows in CI.

A consumer's cancelable opening `beforetoggle` listener on the Dialog Popup that calls
`preventDefault()` keeps the dialog closed after the parts were hidden. The library does not
undo that: a dialog whose open is cancelled by a listener is outside what the Root's state
describes already.

#### 3.9.2.5 A click in the popup that a `<label>` forwards to the Trigger

A `<label>` around a whole component is also around its popup, and the browser forwards a click on text in it
to the label's control. If that is the component's Trigger (the Input of a Combobox) or another control of it (a
`Combobox.Clear`, `Combobox.Trigger` or `Combobox.ChipRemove` before the Input), the user has not clicked it: **the forwarded click is stopped**, in both modes, before the browser acts on it and before any
listener of the Trigger hears it. Otherwise it would close a Popover, a NavigationMenu panel or a MultiSelect
listbox, clear the value of a Combobox that was just picked, and open a Combobox or a JS-free Dialog again that the same press has just closed.

- One helper, `stopLabelClicks` (`internal/overlay/label-click.ts`), attached with the popup element by the shared popup
  hook and by the Dialog Popup. It listens on the window for the next click in the task, on the Trigger, after the listeners
  of the first one: a script's `trigger.click()` comes during it and works. The first click is not
  cancelled, as the content may need it.
- The focus still moves to the Trigger, as the label does that too. A Menu in a `<label>` therefore closes at a click
  on a group's name (focus leaves it). Before hydration the browser forwards the click.
- The docs advise against a `<label>` around a whole component with a popup, and name its Label part: this rule repairs the
  click, not the focus.
- A label's control that is not the component's (a checkbox of the app before the component) gets its click: that is the platform's.

### 3.9.3 Uncontrolled: what a fact does

In the listener of the fact's event (3.9.2.1), in this order, in one batch:

1. Bookkeeping: consume the close intent, and keep the Popup's children mounted (`held`) until
   the hide has ended.
2. Supersede the requests in flight (3.9.5).
3. Write committed `open = false` with a plain `setState`: **urgent**.
4. Tell `openChangeAction(false, details)` synchronously (3.9.1), if the Root has one.

One urgent commit follows. In it the Trigger loses `data-open` and nothing is pending. No
transition is started, so no view transition runs and no `fsui-<component>-close` type is
added. An unrelated async action pending elsewhere in the app delays none of this.

**The same holds when the app hides the popup in an action of its own**: `hidePopover()`, or the
`.click()` of an invoker, before the action's first `await`. The closing `beforetoggle` then fires
inside React's transition scope, where every `setState` is a transition update that React holds
until the action has ended. So the library makes the writes of the fact (committed `open`, the
unanswered mark of 3.9.4, `held`) once more in a microtask, when that scope is over and before the
`toggle` (`internal/action/write-urgently.ts`), unless a commit has them by then. The popup stays
closed while the action runs. After an `await`, and for a dialog, whose `close` event is a task, the
listener runs outside the scope and nothing is different.

The action is still told in the event (3.9.1), so there it is called inside the app's transition:
what a controlled parent sets in it commits when the app's action ends. Until then the fact is
unanswered (3.9.4): the popup is hidden and the Trigger has no `data-open`, although `open` is still
`true`. A parent that keeps `open={true}` gets the popup back when the app's action has ended, or at
once with `details.reject()`. The app's own `setOpen(true)` does nothing until then, since `open` is `true`
already; after an update that made it `false` it opens the popup at once.

Two writes of one value, of which React holds the first, are replayed in their order with every later one.
An update made in render is not: React drops it. So nothing that the fact writes this way is undone by a
`setState` in render: the unanswered mark ends in a layout effect, and the content's hold is a state of its own.

**The end of the hide.** For a dialog it is the same event, `close`: the listener also reads
the exit animations, and the children unmount in the fact's commit, or stay for the CSS exit
(`popover.md` 4.4). For a popover part it is the `toggle`, a task after the `beforetoggle`. Its
listener does what needs the popup hidden:

- reads the exit animations: the children unmount in the commit of that task, or stay until the
  CSS exit ends;
- writes the `shown` mirror (3.5) and stops the listeners that live while the popup is shown;
- returns focus where the platform left it inside the hidden popup (`popover.md` 6.2);
- lets the apply effect act again. It always commits, so a refused fact is re-opened then
  (3.9.4).

**Between the two events the library leaves the popup alone.** A browser's hide gives the page
a microtask checkpoint right after the `beforetoggle` listener, so the fact's commit can run
while the popup is still in the top layer, in the middle of the hide. The apply effect neither
hides nor shows a popup whose hide has begun and whose `toggle` has not arrived (`awaitingClose`,
`popover.md` 2.5). A `hidePopover()` there would end the hide with no `toggle` at all (measured
in Chromium and Firefox, `memo/architect/probes-295/`). What is still shown inside the popup
steps out when a commit finds the popup hidden (`nested-popups.md` 2.5), the commit of the
`toggle` at the latest.

### 3.9.4 Controlled: what a fact does, and the re-open

Steps 1, 2 and 4 are the same; step 3 is the parent's. `setOpen(false)` inside the action is an
urgent update, batched with the library's bookkeeping into the same commit.

**A parent that keeps `open={true}` gets the popup re-opened**, once its answer can no longer be on
its way (below). An action that returned a promise is still answering until it settles:
`openChangeAction={async (open) => { await log(open); setOpen(open); }}` leaves the
popup closed. The apply effect shows it again (`showPopover({ source })` / `showModal()` /
`show()`).

- The library forces that commit itself, so the re-open does not depend on the parent
  re-rendering. For a dialog it is the commit of the fact (an urgent internal write, the
  Root's `epoch`). For a popover part the fact's commit comes too early (the hide has not
  ended, 3.9.3), so the Popup makes an urgent write of its own in the `toggle` listener. Most
  hides commit there anyway (the `shown` mirror changes, a hold is released); the write is for
  the one that would not: a popup hidden before the `toggle` of its show arrived, with a CSS
  exit running.
- It never happens before the hide has ended (3.9.3). With nothing else pending the popup is hidden
  for a few tasks (a frame or two may paint).
- It is a fresh show: a new open generation, the CSS enter (`@starting-style`) runs; a CSS exit
  still running is reversed by the browser. The children were never unmounted (committed never
  left `true`), so their state is kept.
- **A refused re-open never takes focus from where the user is.** Focus stays where the dismissal put it (the Trigger
  after Escape, the next tab stop after a Tab-out, the element the user clicked outside, with
  no `blur` / `focus` event and its selection kept), so a controlled Root that
  does not adopt a dismissal cannot trap the keyboard. The popup hook keeps a `quietNextShow` flag: set when
  a fact hides the popup (and by a return with no container being shown, 3.9.16.3), cleared by
  any commit with committed `false` (the fact was adopted), consumed by the next show. For that show the library runs no initial focus of its own and
  sets `inert` on the popup for the duration of the synchronous `showPopover()` / `show()` call
  (only when the consumer has not set `inert`), so the platform's focusing steps find nothing
  focusable, whether they are the dialog focusing steps of a `<dialog popover>` or a consumer's
  `autofocus` in a `<div>` popup. A non-modal Dialog follows the same rule. **A modal Dialog
  does not**: its re-open with `showModal()` is a normal open with initial focus, because a
  modal dialog must hold focus.
- **What is inside it comes back the same way**, however deep: the re-open passes its quietness on
  (`nested-popups.md` 8.2), so a non-modal Dialog in a Popover does not take the keys of a user who
  types elsewhere by then. Inside a modal Dialog, focus stays where the dialog's own show put it.
- **Focus goes back in only if it was in there and has gone nowhere since.** A press on the empty page
  leaves nothing focused; the element that had focus last, if it is inside the popup, is then focused
  again after the re-open. An element that took focus meanwhile ends that, also when it has lost it
  again.
- No callback is called for the re-open (the parent was told `false` and chose `true`), and no
  view transition runs (the commit is urgent).
- While a request is in flight the apply effect waits, and re-opens when it has settled
  (3.9.15: the refused value is not the latest intent).

**The parent's answer.** Most parents answer in the event (`setOpen(false)`), and nothing below
concerns them. Others answer later: a router or `startTransition(() => setOpen(false))` renders in a
transition, which a slow render or another pending action holds, and
`async (open) => { await save(); setOpen(open) }` answers after its promise. `open` is still `true`
meanwhile, exactly as for a parent that refuses. So a fact told to a controlled Root is
**unanswered** (`factUnanswered` in `use-overlay-root.ts`) until one of these:

- `open` changes: the parent has answered;
- a new request (a Trigger click is an open), which supersedes the fact;
- `details.reject()` (3.9.1): the parent refuses, and the popup is shown again now;
- the callback has returned, or the promise that it returned has settled,
  **and** an update that the parent made in it would have committed. A parent that still keeps
  `open={true}` then gets the popup again, and an error is reported.

While the fact is unanswered the popup stays hidden, its content stays mounted (committed is
`true`), the Trigger has neither `data-open` nor `data-pending`, and a second Escape or a Close part
of the hidden popup calls nothing.

The last item ends in two steps, because React promises no order between two transitions (it renders
their lanes one at a time, and a later one can come first): a transition, which commits with the
parent's when another action holds both, and then a deferred value, which React renders after every
transition that is ready. The cost: while another action is pending, a parent that refuses without
`reject()` gets the popup back only when that action has settled.

What is not waited for:

- a parent's transition that suspends on its own;
- work that the callback starts without saying so. `history.back()` returns nothing, and the browser
  navigates later (Firefox 10 to 25 ms after the call). If the wait ends first, the popup comes back
  until the navigation has rendered, and an Escape in that time goes back a second page. The callback
  returns the navigation's promise instead, which is waited for in every engine:

  ```tsx
  <Dialog.Root open={open} openChangeAction={(open) => {
    if (!open) return navigation.back().finished;
  }}>
  ```

  If another navigation replaces it, `finished` rejects with an `AbortError`, which is not reported
  (conventions 2.4). The library has no time allowance for the `history.back()` form: any length
  would be a guess, and every refusal would be slower.

This is **not a veto**: the user sees the popup go and come back. A popup that must not be
dismissed is configured on the platform side (Dialog without `lightDismiss`,
`experimental_closedBy="none"`), and the docs say "adopt a fact's `false`".

A controlled parent's own later updates are its own: if a request that was in flight when the
fact arrived calls `setOpen(true)` after its `await`, the popup opens. The library does not
filter controlled state.

### 3.9.5 A fact while a request is in flight

**A fact supersedes every request in flight on that Root** (`adoptFact`, 3.4):

- the latest-dispatch counter advances, so no dispatch in flight commits uncontrolled state;
- the in-flight intent becomes the fact's value, so `intended()` is `false` and the next Trigger
  click is an open;
- optimistic patches older than the fact are dropped, so the Trigger does not keep `data-open`
  for a hidden popup while a superseded action is still running;
- a superseded request that later **rejects** is reported (2.4) and rolls nothing back. Its
  resolution changes nothing.

| In flight when the fact arrives | What happens |
| --- | --- |
| A part's close (`openChangeAction(false)` awaited, popup still shown), then Escape | The popup is hidden at once, and the event log gets the fact. Nothing is called yet: the action is at work on this close, and two calls of one prop do not overlap (2.5). What follows depends on how that call ends ("A dismissal that overtakes a part's close", below). "This close" is one open of the popup: a dismissal after the parent opened it again is told, when the close that runs has settled (3.9.1). |
| A Close part's own `action` (the Close's transition; no Root request yet), then Escape | The fact, at once. The continuation's close request is a no-op (open-generation guard), so `openChangeAction(false)` is never called for this close. |
| Trigger clicked twice while shown (close requested, then open requested again), then Escape | The fact wins: the pending open request does not show the popup again when it resolves. |

**A dismissal that overtakes a part's close.** The user closed the popup twice over: a part
asked, and before the answer came the browser closed it. The dismissal is the later act and it has
happened, so it stands. How the pending call ends decides only whether the app still has to be told:

| The pending `openChangeAction(false)` | Uncontrolled | Controlled |
| --- | --- | --- |
| resolves | closed (committed `false` since the dismissal); nothing more is called | the promise is the parent's answer (3.9.4). It adopted `false`: closed, nothing more is called. It keeps `open={true}`, or called `details.reject()`: the app has said that the popup stays open, and it is shown again, as after any refused dismissal |
| throws or rejects | reported (2.4). Then **the dismissal is told**: `openChangeAction(false, details)` with `kind: "fact"`, the dismissal's `reason`, `event` and `returnValue`. Closed either way | reported. Then the dismissal is told, and the popup follows the answer to that call as to every fact (3.9.4): a parent that adopts leaves it closed |

So a popup that the user dismissed never comes back because a save failed. It comes back only
when the app keeps `open={true}`, which is the app's right after every dismissal (3.9.4). And a
close that did happen has always had a call that was not a failure, or a second call: an action
that records "closed" (`openChangeAction={markSeen}`) is not left without its record. The telling
is one more call after a failed one, never next to it, so an action that saves for every `false`
tries once more; one that should not reads `details.kind`. If that call fails too it is reported
as well, and a controlled parent, which then has not adopted, gets the popup back.
A popup that comes back after a refusal is shown as any other: it closes another Popover that
the user opened meanwhile, and focus leaves that one's content for its Trigger.

This is the same for every owner and every cause of a fact: a Dialog's Escape or backdrop, a
Popover's click outside, a Drawer's swipe, a Menu's Tab. A dismissal during a Close part's own
`action` (the next row of the table above) already stands: it is told at once, and the popup
stays closed whatever the action does.

The telling belongs to the open that was dismissed, and it takes the turn of the failed call: it
is made right after that call and its report. Two things take it away:

- **An open was asked for while the close was pending**, by the user or by a script
  (`showPopover()`, a request as every open, 3.9.18). The open replaces the telling. If
  the close then fails, the dismissal is not told and the open is asked for
  (`openChangeAction(true)`): the app hears what the user wants now. This differs from a telling
  that waits behind an open that succeeded (3.9.1), where the later open is not asked for.
- **A controlled parent closed the popup and opened it again meanwhile** (`open` went to `false`
  and back to `true`). A failure then tells nothing: the popup on screen is another open, and no
  dismissal of it has happened. A parent that only keeps `open={true}` has changed nothing, and
  the dismissal is told.

A fact cannot arrive while an open is pending and nothing is shown; a cause that arrives then
(lost interest) is a superseding request.

One leftover: React's `isPending` stays `true` until the superseded action settles, so the
Trigger shows `data-pending` (without `data-open`) for that time. It reports the request that
is still running; a dismissal by itself never produces `data-pending`.

Controlled: if the parent keeps `open={true}`, the re-open waits until nothing is in flight.

**Asking again.** Two requests for one value ask once (internal-hooks.md 3.8 rule 1). That includes a
request the parent answered by changing nothing while another action is pending (conventions 2.3): the
library cannot tell a refusal from an answer that the pending action holds, and asking a
`history.back()` twice goes back two pages. `details.reject()` says that it was a refusal: the request
leaves the screen, and the next click on Close asks again.

### 3.9.6 The call that tells a fact

A fact is told through `internal/action/tell-action.ts`, under the rule of 3.9.1: synchronous, not
awaited, may return a promise; a rejection or a throw is the action's failure and is reported as
one (2.4). A returned promise has one effect: on a controlled Root the
dismissed popup is not shown again before it has settled (3.9.4). The action is called once per fact with
`(false, details)`, `details.kind` is `"fact"`;
`details.event` is the platform event or the recorded cause (the `CommandEvent`, the
`loseinterest` event, the `click`). **Every hide the library performs as a fact records its
cause** (`internal/overlay/fact-hide.ts` `dismissShown`): focus leaving (the `focusout`), a
press or right-click outside, a scroll, a release, a Menubar switch (its `keydown` or
`pointermove`), Escape handled in JS (the `keydown`). The `ToggleEvent` (or the dialog's
`close` event) is `details.event` only when the browser hid the popup: Escape through a close
watcher, light dismiss, a script, and a popup the browser closed together with the one the
library hid: a submenu hidden by the platform's cascade under its menu is a browser hide, so its
Root reports its own `ToggleEvent`, while the menu's Root carries the recorded cause.

That `ToggleEvent` is the closing `beforetoggle` (3.9.2.1): `type` is `"beforetoggle"`,
`newState` is `"closed"`, `source` is the invoker if one closed the popup, and it is not
cancelable. It is the `toggle` event only for the fallback of 3.9.2.1. Read `newState` and
`source`, not `type`.

The action may be told a fact inside a React commit and while the popup is still in the top layer
(3.9.2.1).

### 3.9.7 What each surface shows after a dismissal

Uncontrolled, or controlled with an adopting parent. "Fact commit" is the urgent commit that
follows the fact's event (3.9.2.1): the closing `beforetoggle` of a popover part, the `close` of
a dialog.

| Surface | Reads | After a dismissal |
| --- | --- | --- |
| Popup visibility, `:popover-open` / `:open` | DOM | hidden at once by the browser |
| Exposed expanded state: the browser's own on a `popovertarget` Trigger; `aria-expanded` on a non-button Trigger and on `Combobox.Input` (the urgent `shown` mirror, 3.5) | DOM / `shown` | `false` in the `toggle` task |
| Trigger `data-open`, `state.open` on Root / Trigger (Menu: `ContextTrigger` and `SubmenuTrigger` too; Combobox: Input and Trigger) | optimistic | removed in the fact commit |
| Committed `open`: Popup `state.open` | committed | `false` in the fact commit |
| Popup children mounted | committed, `held` | unmount when the hide has ended (a popover part: the `toggle` task; a dialog: the fact commit), or after the CSS exit |
| Trigger `data-pending`, Root `state.pending` | Root transition | absent (except for a superseded request still running, 3.9.5) |
| View transition | transition commit | none, no type |

### 3.9.8 View transitions

| Change | Lane | `<ViewTransition>` |
| --- | --- | --- |
| Open through a request; content swap while open | transition, `fsui-<c>-open` | yes |
| Close through a request (Trigger, Close, item, Form) | transition, `fsui-<c>-close` | yes, in every engine |
| Controlled close (the parent sets `open={false}` in a transition) | the parent's transition, no library type | yes |
| **A fact** (dismissal), adopted or uncontrolled | urgent | **never**. CSS exit only (`@starting-style` / `allow-discrete`; none in Firefox) |
| Re-open of a refused fact | urgent | never. CSS enter |
| `held` release after a CSS exit | urgent | never |

The split is by who performs the change: the view transition animates what the library does,
CSS animates what the browser does. Where one popup has both a `transition` and a CSS exit,
the library cuts the CSS transition around its own show and hide (5.1,
`internal/overlay/css-transition-cut.ts`); a fact's hide is not cut.

### 3.9.9 Errors

| Case | Route |
| --- | --- |
| `openChangeAction(true)` rejects | reported (2.4); nothing shown |
| A part's `openChangeAction(false)` rejects | reported; popup still open |
| `openChangeAction`, told a fact (3.9.1), throws or its promise rejects | reported; the UI is untouched |
| Controlled veto of an open, or of a part's close | snap-back |
| Controlled refusal of a fact | re-open (3.9.4) |
| A request in flight, superseded by a fact, rejects | reported; a close that a dismissal overtook is then followed by the telling of that dismissal (3.9.5) |

### 3.9.10 Server Functions

`details` is serialisable with a virtual `event` (2.2), and `kind` is one of its own
properties. A Server Function may be
passed as `openChangeAction`, also from a Server Component. It hears
every change: a request is awaited and shows pending; a fact (Escape, a click outside) is
called from the event and not awaited (3.9.1).

```tsx
<Dialog.Root defaultOpen={!user.sawWelcome} openChangeAction={rememberDismissed}>
```

### 3.9.11 JS-free mode

Popover, Dialog (with AlertDialog and Drawer) and `NavigationMenu.Item` select JS-free mode when
the Root has **none of** `open`, `defaultOpen`, `openChangeAction`. In it the
browser owns every open and close, no callback exists, and the CSS exit is the only animation.
React holds no value for the open state there, so **`state.open` is `false` on every part**
(typed `boolean`; conventions 4.1 rule 3), and **every Trigger's `data-open` is kept current by
a DOM write** from the `toggle` event of its popup or `<dialog>` (conventions 7.4): `[data-open]`
on a Trigger is the styling hook in both modes of every overlay, Dialog's included. There is no "JS-free plus listener" mode: a `toggle` listener
on a `ref` covers the need, and so does the event log. Menu, Combobox and HoverCard have no JS-free mode.

The event log is not a callback and selects no mode: under an `EventLogProvider` a JS-free Root
stays JS-free and, once hydrated, logs each open and close of its popup as a fact (conventions
16.6).

### 3.9.12 A popup found open at hydration is a request

Library mode renders the native invoker markup, so a click before hydration opens the popup
natively and empty; at mount the Popup finds it open with committed `false` and dispatches
`openChangeAction(true, { reason: "platform", event: undefined })` in the Root's transition.
The content mounts when it settles; a rejection or a refusing parent hides the popup. It is a
request although the browser opened the popup first, because the library can roll it back (it
hides an empty popup) and the DOM is the optimistic state, the reasoning that keeps
pre-hydration input on form controls an action. Every open goes through one channel, so
load-on-open code in the action runs for all of them. Consequence: **a fact is only ever
`false`.** An open asked for after hydration by something other than a part
(an invoker button, a script) is a request for the same reason, cancelled before the browser
performs it (3.9.18).

### 3.9.13 The development warnings

Both are checked once per Root instance after mount (`useDevWarning`, in
`internal/overlay/use-overlay-root.ts`), for every owner.

**`open` without `openChangeAction`** (`open !== undefined`):

```
Dialog.Root: `open` is set without `openChangeAction`. The browser can close this dialog
without asking (Escape, a click outside), and `openChangeAction` is where a controlled
Dialog.Root is told. Without it the dialog re-opens after every dismissal. Pass
`openChangeAction={setOpen}`.
```

This is React's `value` without `onChange`, and the Root behaves as that pair does: a part's open
or close is a dispatch on a controlled owner with no action (conventions 2.3), so nothing is
called and nothing changes; a dismissal hides the popup and the library shows it again (3.9.4).
The popup never moves for a part. While another action is pending, the Trigger shows a part's
open or close as a request for that time (`data-pending`, and `data-open` as asked for) and then
goes back, as every controlled owner without its action does (conventions 2.3). A `returnValue` of a Close part
that changed nothing is not used by a later close.
There is **no runtime heuristic** for late adoption
(an action that sets state later without returning a promise, such as a `history.back()`, 3.9.4): at runtime it
looks exactly like an intentional re-open followed by an unrelated programmatic close.

**`onOpenChange`.** The library has no such prop. TypeScript reports it, but in JavaScript
nothing would: most owners render no element, so React's unknown-prop warning never sees it, and
the popup of a controlled Root would not follow its Trigger. Each owner passes the props object it
received to `useOverlayRoot` (option `props`, read in development only), which checks
`"onOpenChange" in props`:

```
Popover.Root: `onOpenChange` is not a prop of this library and is never called. Pass
`openChangeAction`: it is asked before an open or a part's close, and told a dismissal (Escape, a
click outside) with `details.kind: "fact"`.
```

When it is logged, the first warning is not (one message for one mistake). It is a message and
not a shim: the function is not called. An owner that renders an element
(`NavigationMenu.Item`) does not pass the prop on to it.

### 3.9.15 The DOM follows the latest intent

The apply effect (`internal/overlay/use-apply-open-state.ts`) makes the DOM follow `deferred`
in two cases:

1. **Nothing is in flight**: the Root is not pending and no dispatch is unsettled. As before.
2. **The value now rendered is the latest intent**, even while the Root is still pending.
   The latest intent (`latestIntent()`, a ref in `use-overlay-root.ts`, never cleared) is the
   most recent of three things:
   - a request: its `next`, written when it is made;
   - a fact: its value, written when it is adopted;
   - **a change of the rendered value itself**: when `deferred` differs from the `deferred` of
     the previous commit, it becomes the latest intent in that commit, before the apply
     effect reads it. Whoever changed it (the parent's urgent write, a request that landed)
     decided, and the DOM follows. Not at mount: the first render is not a change.

Case 2 is what lets **an urgent controlled value win over a held request**. A Close part asked
`openChangeAction={setOpen}` for `false`; React holds that transition behind another action;
the parent then writes `open={false}` urgently (its own button, a route change, the same click
through a handler on the `render` element). `deferred` becomes `false`, which is what the
latest request asked for, so the popup is hidden now. When the held transition lands later it
finds the popup hidden and does nothing. The same holds for an awaited open whose parent sets
`open={true}` urgently meanwhile.

The cases that must still wait are the ones where the rendered value is **not** the latest
intent, and they are unchanged:

| In flight | Rendered | Latest intent | DOM | The effect |
| --- | --- | --- | --- | --- |
| A popup found open at hydration: the open request (3.9.12) | `false` | `true` | shown | waits (it must not hide what was just requested) |
| A request superseded by a fact that the parent refuses (3.9.4) | `true` | `false` | hidden | waits, then re-opens |
| An awaited close | `true` | `false` | shown | nothing to do |
| An awaited close, then an urgent `open={false}` from the parent | `false` | `false` | shown | **hides now** |
| An awaited open, then an urgent `open={true}` from the parent | `true` | `true` | hidden | **shows now** |
| The row above, then an urgent `open={false}` while the open is still held | `false` | `false` (the change) | shown | **hides now** |
| A held close, an urgent `open={false}`, then an urgent `open={true}` | `true` | `true` (the change) | hidden | **shows now** |

The last two rows are why a change of the rendered value is an intent: without it the parent's
second urgent value would differ from the held request's `next`, and the prop and the DOM
would disagree until the unrelated action settled. The three rows that wait are untouched by
it, because in each of them the rendered value does not change. When the held request lands
later, the parent's updates replay in the order they were made, the urgent ones last, so the
value stays what the parent last wrote and nothing more happens.

Where the change is recorded: an insertion effect of the Root keyed on `deferred` (skipping
the mount), which runs before every layout effect of the commit, the Popup's apply effect
included. A layout effect in the Root would run after the Popup's.

"The Root is still pending" covers a request whose action has already returned: a synchronous
`openChangeAction={setOpen}` settles in the click, but its transition stays pending for as
long as React holds it, and that is the window in which the urgent value arrives (measured:
`latestInFlight()` is already `null` there, so the rule cannot be keyed on it).

Leftover, as in 3.9.5: the Trigger keeps `data-pending` (without `data-open`) until the held
request's transition ends. It reports a request that is still running.

Measured (same probe, a 1.5 s save pending): with a Cancel that also sets
`open={false}` urgently, the dialog closes within one polling interval; with case 1 alone it
stayed open for about 1.3 s after the parent's value was already `false`.

### 3.9.16 Nested popups: hiding what is around a popup is not a dismissal

A popup rendered inside something that can hide it (another popup, a panel, an `<Activity>` or
Suspense boundary) follows one rule, whatever the kind of either:

**Nothing is shown inside hidden content, so when what is around a popup hides, the popup
leaves the top layer with it. It comes back only if it has open state of its own and that
state outlives the user's focus and pointer leaving it. Such a popup steps out: still open in
state, reported to nobody, shown again when what is around it comes back. Any other popup
closes.**

3.9.16.1 applies the test to every popup of the library; a new popup is
classified by the same test and by nothing else.

What can hide a popup:

- **A layer**: a library Popup in library mode (Popover, Menu, Combobox, MultiSelect,
  HoverCard, `NavigationMenu.Item`, Dialog, AlertDialog, Drawer), or a library panel that hides
  content it keeps mounted with its effects running: `Accordion.Panel` and `Collapsible.Panel`
  (a closed `<details>`), `Tabs.Panel` with `keepMounted="until-found"`.
- **A boundary**: an `<Activity>` or `<Suspense>` that hides content already shown, the
  library's (`keepMounted` on a Popup or a `Tabs.Panel`) or the consumer's own.

Why it must leave: the platform keeps a popover or dialog in the top layer when an ancestor
stops rendering (`display: none`, a closed `<details>`, `hidden="until-found"`: `:popover-open`
still matches, nothing is painted). It is then invisible, takes the next Escape or outside
press, and a modal dialog keeps the whole page inert. Why it stays open: the user did not
dismiss it and no part asked to close it; the declared state wins, as for content inside a
closed `<details>` or a hidden `<Activity>`.

**Step out** is the library's hide of a popup whose state stays open: `hidePopover()` or
`close()`, no `openChangeAction`, the Trigger keeps `data-open`. It is
neither a request nor a fact (3.9.2). The mechanism is in
`design/nested-popups.md` (`nested-popups.md` 2 for the step out).

#### 3.9.16.1 Which popups come back

A hide takes three things from a popup inside it: focus (nothing
hidden can hold it, and the hide of a container moves it out), the pointer, and its place in
the top layer. So the test is a question each component has already answered in its own
closing rules: **would this popup still be open if the user had only moved focus and the
pointer away from it?**

- **Yes: it stays open until it is dismissed or closed.** It steps out and comes back.
- **No: focus or interest holds it open** (the component closes it, as a fact, when focus or
  the pointer leaves: the hides of 3.9.2). The hide ends what held it open, so it closes, the
  same fact: `openChangeAction(false, { kind: "fact", reason: "dismiss" })`. Such a popup is of no use shown
  without what held it: a menu or a listbox takes no key while focus is elsewhere, a hover
  card sits over a link nobody points at.
- **It has no open state of its own** (JS-free mode: the DOM is the state). Hidden is closed.

| Popup | What keeps it open | When what is around it hides | Focus when it is shown again |
| --- | --- | --- | --- |
| **Popover** (library mode), whatever its content, a form of focusable fields included | Nothing but a dismissal or a close: Tab leaves it open (`popover.md` 6.3) | Steps out, comes back | With its container: its initial focus, as at a first open. After a panel or a boundary: none |
| **Popover** whose current open is an interest open (`interestfor`, `popover.md` 2.9) | Interest: lost interest hides it | Closes | (stays closed) |
| **Dialog** and **Drawer** with `modal={false}` | Nothing but a dismissal or a close: focus leaves it freely | Steps out, comes back | With its container: its initial focus. After a panel or a boundary: none |
| **Dialog** and **Drawer**, modal; **AlertDialog** | Nothing but a dismissal or a close: focus cannot leave it | Steps out, comes back | Always: its focusing steps run, with its container or not (3.9.16.3) |
| **Menu**: a `Menu.Popup` opened by a Trigger, a `Menu.ContextTrigger` or a Menubar, and a submenu | Focus in the menu tree (Tab-out, focus leaving the bar: `menu.md` 2.2, `menubar.md`) | Closes | (stays closed) |
| **Combobox** listbox | Focus in the input (`combobox.md` 5.4) | Closes | (stays closed) |
| **MultiSelect** listbox | Focus on the Trigger (`multi-select.md`) | Closes | (stays closed) |
| **NavigationMenu** panel, library mode | Focus in its Item (`navigation-menu.md` 3.2) | Closes | (stays closed) |
| **HoverCard**, opened by hover or by focus, `manual` or `hint`, on either interest path | Interest (`hover-card.md` 2) | Closes | (stays closed) |
| **Tooltip** | Interest; no open state | Hidden by its own interest rules, the same outcome (the library adds nothing; 3.9.16.7) | (stays hidden) |
| **A popup in JS-free mode**: Popover, Dialog, AlertDialog, Drawer, NavigationMenu panel | The DOM | Hidden, which closes it (3.9.16.6) | (stays closed) |

Not popups in this sense: Select (no open state; the picker is the browser's and closes with
its `<select>`), and `Toast.Viewport` (3.9.16.7).

Two things the test is not:

- It is not "needs focus to be usable". A modal dialog needs focus too, and comes back: focus
  cannot leave it, so nothing about it ends when focus goes, and it gets focus again by being
  shown (`showModal()`). What closes is a popup that focus can leave and that does not outlive
  it.
- It is not a reading of where focus is at the hide. The kind of popup (for a Popover, the
  kind of its current open) decides, not the moment: a menu closes whether the hide found
  focus in it or not, and a Popover comes back although focus was inside.

The columns are independent. Whether a popup comes back is the test above; whether its show
then moves focus is the rule of 3.9.16.3: only a show that takes focus by its nature does
(its container's show, a modal dialog's).

#### 3.9.16.2 What the platform does, and what the library reports

`P` is a popover-part container,
`D` a dialog container, `N` the popup open inside. The table is written for an `N` that comes
back; where it says "steps out", an `N` that closes (3.9.16.5) is closed there
instead, reported, and is not back afterwards.

| Cause | The platform, left alone | The library | `N` afterwards |
| --- | --- | --- | --- |
| **The library hides the container**: its apply effect after a request or a controlled `open={false}` (a Close part, the Trigger by keyboard, an item's activation), and every hide the library performs as a fact of the container (3.9.2: focus leaving, lost interest, Tab-out, a Drawer swipe) | `P.hidePopover()` first hides every `auto` popover inside `P`, innermost first, each with its own `beforetoggle` and `toggle` (HTML "hide all popovers until"; they are hidden before `P`'s `beforetoggle` fires, so there is nothing to cancel). `D.close()` hides nothing inside | Steps out every popup shown inside, deepest first, **before** its own hide (for a dialog's fact closes, which go through `requestClose()`: in the commit that adopts the fact). The container's own change is reported as it always was; nothing for `N` | Open. Back at the container's next show |
| **Escape** | The close watcher of the topmost popup only: `N`. Except when the two were shown before the user's first interaction with the page (open at load or hydration, or shown by a script or timer): HTML puts a close watcher established without a user activation in the last close-watcher group, so `N` and the container share one group, and one Escape (or back gesture) closes both, last shown first. The library leaves that rule alone | `N`: a fact, `"dismiss"`. The container is untouched; the next Escape is its own. Grouped: each popup the platform hid is its own fact, as for a press outside the stack, in the order of 3.9.16.2.1 | Closed (grouped: closed, or removed with the container) |
| **A press outside the whole stack** | Light dismiss hides every `auto` popover of the stack, innermost first, and closes a dialog with `closedby="any"`; a `manual` popover or a dialog inside is left alone | Every popup the platform hid: its own fact, `"dismiss"`, in the order of 3.9.16.2.1. What it left shown steps out when the container's fact is adopted | Hidden by the platform: closed. Stepped out: open |
| **A press inside the container but outside `N`**, the container's Close part and Trigger included | Light dismiss of `N` only | `N`: a fact, `"dismiss"`. If the press activates a Close part or the Trigger, the container's request follows and finds nothing shown inside | Closed |
| **Another `auto` popover or a dialog opens outside the stack**, or a script or a consumer's invoker button hides the container | The same hide-all for popovers (for a library Dialog's show, made by the library right before it, 3.9.2.4); a script `D.close()` hides nothing inside | As the press outside the stack | As the press outside the stack |
| **A panel closes** (a Trigger, a controlled value, another Accordion item opening) or **a boundary hides** (a tab switched away, a fallback shown again) | Nothing: the popup stays in the top layer, not rendered | Steps out every popup shown inside | Open. Back when the panel opens or the boundary shows its content again |

So the difference between closing a container with its Close part by keyboard (`N` comes back
at the next open) and by pointer (`N` is closed) is the user's own press: it landed outside
`N`, and the platform dismissed `N` for it before the click. The library reports what the
platform did to each popup and adds nothing of its own.

##### 3.9.16.2.1 The order of the facts of one gesture

When one gesture closes several popups (a press outside the stack, a grouped Escape, another
popover or a modal dialog opening), each Root reports its own fact, and the order is the same
in every engine (3.9.2.1):

1. the popover parts, innermost first, synchronously inside the gesture;
2. then the dialogs, each at its `close` event, a task later.

| Stack closed by one gesture | Order of the facts |
| --- | --- |
| A Popover, Menu, Combobox, MultiSelect, HoverCard or NavigationMenu panel inside a Dialog | the popover part, then the Dialog |
| A popover part inside a popover part (a Menu in a Popover, a submenu in its menu) | the inner one, then the outer one |
| A Dialog inside a Dialog | the inner one, then the outer one (their `close` events are tasks of one source, queued in that order) |
| A Dialog inside a popover part (a non-modal `lightDismiss` Dialog in a Popover, a press outside both) | the Popover, then the Dialog: outermost first. See below |

The last row is the one stack that is not innermost first, and it cannot be: the platform has
no event of a dialog's close that is both complete and earlier than the `beforetoggle` of the
popover around it (3.9.2.1). Both facts are told in every engine. Chromium fires the dialog's
`close` before the popover's `toggle`; Firefox and WebKit fire it after, when the end of the
popover's hide has already unmounted the Dialog or hidden it in an `<Activity>`
(`keepMounted`). The Dialog's `close` is heard all the same (3.9.2.1), so the only difference
is whether the Dialog is still mounted when its fact is told. The same holds for a right
or middle click outside both (3.9.17): the Dialog is dismissed before the Popover's hide could
step it out, so it does not come back with the Popover (#306).

##### 3.9.16.2.2 No cascade

**No hide the library makes is left to the platform's cascade.** Every `hidePopover()` or
`close()` the library calls on a layer first walks the popups shown inside it, stepping out or
closing each by the test of 3.9.16.1, so "hide all popovers until" finds nothing to hide
(`nested-popups.md` 2.3, 2.4). This is what makes a popover container and a dialog container the
same: with the platform's order a Popover container would report its nested popovers as
dismissed (when their listeners hear the `toggle`) or drop them silently (when the close
commit already hid the content), while a Dialog container keeps them.

One exception, which changes nothing but `details.event`: a submenu shown with its listeners attached,
when the library hides its own menu as a close. It closes with its menu in every case
(3.9.16.4), so the walk leaves it to the menu's `hidePopover()`: the cascade hides it and its
own closing `beforetoggle` reports the close, inside that call and before the menu's own
`beforetoggle`, with that event as `details.event` (`nested-popups.md` 5). The
popups inside the submenu are walked first all the same, each stepped out or closed by the
test; a submenu of the submenu is left to the cascade in turn.

A library Dialog's hide of the popover parts before its show (3.9.2.4) is not a hide of a layer
by its owner: it is the platform's hide of another popup's stack, made by the library because
WebKit makes it silently, and it cascades as the platform's does (the table of 3.9.16.2, "a
dialog opens outside the stack").

#### 3.9.16.3 Coming back

For the popups that step out. Who shows what, and in which order, is `nested-popups.md` 7; how
focus is kept still is `nested-popups.md` 8.

- With its container (the container's show, at any time later): the nested popup is shown
  right after it, on top, and takes initial focus as at a first open (`nested-popups.md` 8.1):
  the user opened the container and focus is moving into it anyway.
- Without a container being shown (a boundary shows its content again, a panel opens): the
  popup is shown **without moving focus**, as the re-open of a refused fact is (3.9.4). The
  commit that brings it back may be a tab selected with an arrow key or data arriving for a
  Suspense boundary while the user types elsewhere. A modal dialog is the exception: it makes
  the rest of the page inert, so it takes focus. The popups such a popup brings back with it
  (nested inside it, stepped out with it) come back the same way, without moving focus. The
  show is still the platform's: a returning `auto` popover runs "hide all popovers until", so
  an unrelated `auto` popover the user has open elsewhere is light-dismissed by it, a fact
  reported to that popover (`"dismiss"`), as when any popover opens.
- Only if it is still open in state. A popup closed while it was out (a controlled
  `open={false}`, a request that settled) stays closed.
- Content that unmounts loses uncontrolled state as always: a nested uncontrolled Root inside a
  container without `keepMounted` starts from its `defaultOpen` at the next open. What this
  rule changes for it is that no fact is told at the container's close.

#### 3.9.16.4 A submenu needs no rule of its own

Its menu is the layer around it, and it is a menu:
when its menu closes, for any cause, it closes, each open submenu with
`openChangeAction(false, { kind: "fact", reason: "dismiss" })` (`menu.md` 2.4, 7), and always: whether the
submenu's `beforetoggle` is heard or the close commit already hid the content (`nested-popups.md` 5
has the two cases). A menu opens at its first level.

#### 3.9.16.5 Closing instead

For a popup that focus or interest holds open (the table), every cause in
the platform table that steps a popup out closes it instead, as a fact,
`openChangeAction(false, { kind: "fact", reason: "dismiss" })` once (3.9.2),
committed `false`, a menu's open submenus closed with it: the library hiding a layer around it
(a Dialog, Drawer, Popover, HoverCard or NavigationMenu panel closing, `keepMounted` or not), a
panel closing (Accordion, Collapsible, an until-found Tabs panel), a boundary hiding it (an
`<Activity>`, a `keepMounted` Tabs panel switched away, a Suspense fallback shown again). A
submenu is a menu: a boundary inside its menu's content that hides it closes it alone. Who
hides and reports it is `nested-popups.md` 6. What a consumer can observe:

- **Reported where it hides**, before the container's own hide (`nested-popups.md` 6.2); for a
  boundary, at the end of the commit (`nested-popups.md` 3); for a popup whose content unmounts
  with the container's close (no `keepMounted`), at that unmount (`nested-popups.md` 2.8). The
  platform's own hides stay facts as in the table (Escape, a press outside); none is reported
  twice.
- **When the fact is told.** Synchronously where the popup is hidden, which for a library
  hide of a container is inside React's commit (the container's layout effect), and for a
  boundary a microtask after it. As for every fact, set state directly in the action; a
  `flushSync` there is called during a commit and React warns.
- **`details.event`** is `undefined`: no event of the popup caused the hide. The component's
  own closes on focus or interest leaving keep their events when they fire first.
- **Focus.** The library adds no focus move: what is around the popup is going away. The
  guarantee is that focus does not stay inside what hid. Where it lands is the platform's:
  the restore of the popup's hide, then that of the container's hide. A Popover container
  ends on its Trigger. A Dialog container ends on the element that was focused when it was
  shown when the platform still restores to it, and on `<body>` otherwise; which one depends
  on the engine and is not guaranteed. Under a boundary or a closed panel nothing inside is
  focusable any more and the browser moves focus to `<body>`.
- **Nothing but the open state.** The close does not run the rest of the component's
  focus-leaving rule: a Combobox's text reverts or commits only on the `focusout` the browser
  delivers, if it delivers one.
- **Controlled.** The dismissal is reported and the parent decides. A parent that keeps
  `open={true}` refuses it (3.9.4): the popup stays hidden while what is around it is, and is
  shown when that comes back (the container's show, the panel opening, the boundary's reveal)
  as a refused re-open, without moving focus. The component's closes for an open that is not
  shown yet do not act on it meanwhile (`nested-popups.md` 2.7).
- **Only while shown.** A popup that is hidden already (closed, or a refused re-open still
  waiting for its container) is not reported again (`nested-popups.md` 6.3). A popup that
  becomes open inside content that is already hidden (`defaultOpen` in a closed panel, a
  request that settles after the container closed) is shown with it at the next show, as any
  popup is (`nested-popups.md` 1, 4).

#### 3.9.16.6 A popup in JS-free mode

It has no state but the DOM, so it cannot be hidden and still open.
Inside a layer or a boundary that hides, it is hidden with it (`hidePopover()` / `close()`,
the Trigger's `data-open` following the DOM), which closes it; it is not shown again. No
callback: a JS-free Root has none (`nested-popups.md` 9.1). The event log has the close, as a
`"dismiss"` fact (conventions 16.6).

#### 3.9.16.7 Not covered

- Content hidden by the consumer's own CSS (`display: none` on an ancestor, a consumer's
  `<details>`): the library is not told. Close the popup, or render it outside.
- A container in JS-free mode gives no layer (`nested-popups.md` 9.2): the browser hides it, and
  what it leaves in the top layer stays there.
- Tooltip has no open state and registers on no layer: the pointer or focus leaving its
  Trigger, which the hide causes, hides it by its own rules (`tooltip.md` 2), which is what
  the test predicts for it.
- `Toast.Viewport` is one region for the application, not a popup with open state: render it
  outside anything that hides (`toast.md` 4).

## The light-dismiss traps (conventions 3.5)

**A part's library-owned close is the single source of that close.** Whatever the press does on
the way to the `click` must not trip one of the component's immediate, browser-shaped closes
first; otherwise the popup is gone before the action runs, the reason is wrong (the fact's
`"dismiss"` lands first and the click's dispatch is a no-op) and the outcome depends on the
engine. Three traps, and the rule for each (the helpers are `internal/overlay/invokers.ts`,
`use-popover-trigger.ts` and `pointer-capture.ts`):

1. **The focus move of a `mousedown`** (Chromium and Firefox focus a button on press, WebKit
   does not). A component that closes on focus leaving (Menu's Tab-out, Combobox's focus loss)
   has the parts outside its popup `preventDefault()` the `mousedown` while the popup is open
   (Combobox: always, the input must keep focus; Menu's Trigger: while `intended()` is `true`,
   because an opening click must focus the Trigger for the platform's focus return). **The
   same press on a foreign invoker** (a consumer's own `<button>` whose `popovertarget`, or
   `commandfor` with a popover `command`, names the shown popup) is not a focus-out either:
   while the popup is shown a document capture `mousedown` listener prevents the primary
   button's default when the target's closest `<button>` is outside the popup and names it.
   The click's native toggle then closes the popup, `ToggleEvent.source` names the close
   `"activate"`, and focus never left, so the platform's hide returns it (Menu: to the
   Trigger) or it stays in the input (Combobox). Ignoring an invoker `relatedTarget` in the
   `focusout` path instead is wrong: a Tab onto such a button would leave the popup open with
   focus outside, and a dragged-off press would strand focus on the button.
2. **Light dismiss** (engine-independent): a press on a part outside the popup that is not a
   button naming the popover hides the popup at `pointerup`, a task before the `click`. The
   exemption is the invoker relationship of HTML's "topmost clicked popover": a `<button>`
   whose `popovertarget`, or `commandfor` with a popover `command`, names the shown popover
   counts as part of it (so do `interestfor` and a `<select>`'s picker); a custom `command`
   does not. **The element the popover was shown with (`showPopover({ source })`) is not
   exempt.** A part that closes through its action therefore names the popup with
   `popovertarget` and cancels its click so the activation never runs (`usePopoverTrigger`
   does both for Popover and Menu; Combobox's Trigger writes the attribute through its ref
   after hydration, 7.4, because a pre-hydration activation would open an empty, mis-anchored
   popup). The exemption exists for `<button>`s only, so a Trigger rendered as
   another element through `render` keeps a browser-shaped close in library mode (a fact with
   reason `"dismiss"`, nothing awaited, no veto, no exit transition; 3.9.2.2); the guarantee is stated
   for a `<button>` Trigger and the non-button development warning says so (popover.md 2.7).
3. **A part that is not a `<button>` and must survive its own press** (Combobox's Input) has
   one lever, **pointer capture**: light dismiss compares the popover under the press with the
   popover under the release, and capture retargets the release, so
   `popup.setPointerCapture(pointerId)` at the part's `pointerdown` (primary button, popover
   shown) makes the release count as inside the popup, with a mouse, a pen or a finger (one
   engine hole: Chromium ignores the capture for a touch tap inside a same-origin iframe). The
   compat `mousedown` is not retargeted (the caret still lands where the user pressed); for a
   mouse or pen press `pointerup`, `mouseup` and the `click` land on the popup, so the part's
   own `onClick` does not fire for that press (a touch tap's `click` reaches the part). Known
   cost: Firefox routes the mouse drag to the capturing element, so a drag-to-select in the
   field does not extend while the popover is open. Preventing `pointerdown`, `pointerup` or
   `click` changes nothing: light dismiss is not cancelable.

A part whose close is browser-owned by design (Combobox's Clear) needs none of this; nor does a
Trigger that never closes: Dialog's Trigger only opens, so a Trigger click on an open non-modal
`lightDismiss` dialog is a dismissal on every path, as native `closedby="any"` treats it
(dialog.md 2.7). jsdom cannot catch this class of bug (user-event fires mousedown, mouseup and
click in one task and a synthesised click runs no light dismiss): a browser row with a real
pointer that asserts the reason, `document.activeElement` and `:popover-open` across the
click's pending window is required.

### 3.9.17 A right- or middle-click outside

Light dismiss is click-based in Chromium: a right- or middle-button press outside an `auto`
popover leaves it open. Firefox and WebKit light-dismiss on the right and middle buttons too (measured
by the "platform" rows of `outside-press.browser.test.tsx`). So the same gesture
would close a popup in one engine and not in another. The library makes it close everywhere,
as native menus do: **while Menu (a top-level menu), Popover or a NavigationMenu panel is
shown, a `contextmenu` (a right-click, Ctrl+click on macOS, the keyboard's context-menu key)
or a middle-button `pointerdown` outside it hides it at once**: a fact (3.9.2), `"dismiss"`,
with that event as `details.event` (3.9.6). The event is not prevented: the browser's own
context menu still opens. `internal/overlay/outside-press.ts` (`listenOutsidePress`) is the one
implementation; each Popup installs it while shown (its `whileShown`).

- **Outside** is light dismiss's notion of it: not in the popup, and not in a popup nested in
  it, whether nested as a DOM descendant or through the element it was shown with (a nested
  Popover rendered elsewhere). That element is the one the show actually used
  (`use-popover-popup.ts` records it, `ShownPopup`): the `source` of the library's
  `showPopover({ source })` (the Trigger; the element with interest for an interest open,
  `popover.md` 2.9; a context menu's region), the `ToggleEvent.source` of a show the browser ran
  (JS-free mode: a consumer's invoker inside another popup nests it there), or the Trigger for
  a popup found shown at hydration. Popover and NavigationMenu also spare the elements that
  invoke them, as light dismiss does: a `<button>` naming them through `popovertarget` or
  `commandfor` (their Trigger, a consumer's button), and a `<button>`, `<a href>` or
  `<area href>` whose `interestfor` names them (`Popover.experimental_InterestTrigger`, a
  consumer's interest invoker; read through `interestForElement`, else the attribute against
  the popup's `id`). In Firefox and WebKit, which have no `interestfor`, their own light dismiss
  still hides the popup on a right-click on such an element (the browser's fact, a
  `ToggleEvent`); the element does nothing there anyway. **Menu does not** spare its invokers: a right-click on its Trigger closes it, as
  a native menu closes on any press outside the menu; a `contextmenu` its own `ContextTrigger`
  handled is a move, not a close (`context-menu.md` 4.3), for the menu and for every popup
  nested in it (the move's re-show steps them out and brings them back, `nested-popups.md` 2.4).
- **Innermost first.** One pair of document listeners serves every shown popup (`contextmenu`
  in the bubble phase, after a region's own handler; `pointerdown` in the capture phase) and
  closes the popups the press was outside of from the innermost out, so each Root records the
  press as its own cause before the hide of what is around it would close it with nothing
  recorded (3.9.16.5). A Menu in a Popover, both closed by one right-click: each Root reports
  the `contextmenu`. Where the press moved focus first (Chromium and Firefox focus on
  `mousedown`), a popup that closes on focus leaving has already closed with the `focusout`.
- **Firefox and WebKit report once.** Their light dismiss runs at `pointerup`; the middle
  `pointerdown`, and the `contextmenu` where it fires at the press (Linux, macOS), come first,
  so the library's close is the one that is reported. Where the `contextmenu` follows the release (Windows),
  Firefox's light dismiss hides the popup first and reports its `ToggleEvent`; the
  `contextmenu` then finds nothing shown. Either way one report, `"dismiss"`.
- **Before the Dialog around them.** Each of these closes is told inside its `hidePopover()`
  call (3.9.2.1), so a Popover in a `lightDismiss` Dialog that the same right-click closes
  reports before the Dialog's `close`, in every engine.
- **JS-free mode**: the same hide, a DOM-level `hidePopover()` that no React state hears (as
  NavigationMenu's focus-leaving close), once the Popup has hydrated. Before hydration the
  engine's own light dismiss decides.
- **Not covered.** Combobox and MultiSelect close on focus leaving, which a press outside
  causes in Chromium (`focusout`), while Firefox's light dismiss reports its `ToggleEvent`; the
  reason is `"dismiss"` in both. HoverCard closes on any `pointerdown` outside
  (`hover-card.md` 2.5). Tooltip is a `hint` or `manual` popover with its own rules
  (`tooltip.md` 2).
- **Dialog and Drawer with `lightDismiss`** close the same way (#292): Chromium's
  `closedby="any"` is click-based too, Firefox's (and WebKit's, where it has `closedby`) takes
  the right and middle buttons, the JS
  baseline's `click` is primary-only. While open, the dialog joins the same registry
  (`dialog/dialog-dismiss.ts`, `listenDialogOutsidePress`) with three things of its own, since a
  `<dialog>` is not a popover: shown is `dialog.open`; outside is the `click`'s notion (a modal
  dialog's `::backdrop`; anything not on the event's composed path of a non-modal one, the
  Trigger and a popup shown from inside the dialog but rendered elsewhere included); the close
  records the press as the cause and calls `requestClose()`.
  So the innermost-first order covers dialogs and popover parts together, by nesting, not by
  listener phase (#306): a popup inside the dialog closes first, and a non-modal Dialog inside a
  Popover is dismissed, a fact named by the press, before the Popover's hide, which would step it
  out with nothing recorded (3.9.16.5) and bring it back with the Popover. The facts come in the
  order of 3.9.16.2.1: the Popover's inside the press, the Dialog's at its `close` (`dialog.md`
  7). AlertDialog has no light dismiss.

### 3.9.18 An open the library did not start

Something other than a part can ask a popup to open: a consumer's own invoker button
(`popovertarget`, `commandfor`, `interestfor`), or a script calling `showPopover()`,
`togglePopover()`, `showModal()` or `show()` on the element (#325). **In library mode every
such open is cancelled and routed through the Root as a request**, on all ten owners: the
Popup cancels the opening `beforetoggle` of every show it did not start itself and calls
`requestOpen`. The event is cancelable, and honoured, for a popover and for a `<dialog>`
(`showModal()` and `show()`) in Chromium, Firefox and WebKit
(`memo/architect/probes-325/`). The library's own show is recognised by a marker set around the
call, never by its `source`.

```tsx
<Dialog.Root open={open} openChangeAction={setOpen}>
  <Dialog.Popup ref={popup}>…</Dialog.Popup>
</Dialog.Root>

popup.current.showModal();
// The call returns with the dialog closed. openChangeAction(true, { reason: "platform" }) is
// called; when the parent has adopted `true` and the content has rendered, the library
// shows the dialog itself.
```

1. **It is a request like a Trigger's.** `openChangeAction(true, details)` is called in the
   Root's transition and awaited; the Trigger shows `data-open` and `data-pending`; the
   content mounts in the commit that adopts `true`; the library's own show follows in that
   commit's layout effect. The script's call has returned long before, with the popup still
   closed: `:popover-open` and `dialog.open` are `false` on the next line.
2. **The Root decides how it is shown, not the caller.** A dialog opens with `showModal()` or
   `show()` by the Root's `modal`: `show()` on an AlertDialog asks for the alert dialog, which
   opens modal, and `showModal()` on a `modal={false}` Dialog opens it non-modal. A popover is
   shown with the Root's `source` (the Trigger; an interest open keeps the element with
   interest, `popover.md` 2.9), not with the `source` the script passed.
3. **`reason` says whether an element asked** (conventions 2.2):

   | The open | `reason` | `details.event` |
   | --- | --- | --- |
   | The event's `source` **names the popup**: an element whose `popoverTargetElement`, `commandForElement` or `interestForElement` is the popup (`namesPopup` in `internal/overlay/invokers.ts`, the test the close side uses, `popover.md` 2.3). A consumer's invoker button, by a real click or a script's `.click()`; interest; a script that passes such an element as `source` | `"activate"` | the cancelled `beforetoggle` |
   | A `commandfor` button whose `show-popover` / `toggle-popover` `command` event the Popup heard for this open (below) | `"activate"` | the cancelled `beforetoggle` |
   | A `show-modal` command on a dialog (cancelled at its `command` event, `dialog.md` 2.2) | `"activate"` | the `CommandEvent` |
   | Anything else: `source` is `null` (a script's call without `source`; `showModal()` and `show()` take none), or is an element that does not name the popup | `"platform"` | the cancelled `beforetoggle` |

   The library cannot say "a script did it", and the docs do not: a script that clicks an
   invoker or passes one as `source` is that element's activation, to the platform as well
   (`isTrusted` is `true` on every `beforetoggle`). What it reports is whether an element that
   names the popup was behind the open.
4. **The `command` record.** A popover part's `command` listener, which records the cause of a
   close while the popup is shown, also records an open: a `show-popover` or `toggle-popover`
   command at a hidden popup marks the next opening `beforetoggle` as an invoker's. The
   `command` event fires before it in the same task, in every engine. The mark is consumed by
   that `beforetoggle` and cleared by a `setTimeout(0)` otherwise (a command another listener
   prevented). It exists for the shadow-tree case of item 9; elsewhere the `source` test
   already answers. In JS-free mode two more places set it, for the event log (item 12): a
   dialog's `command` listener, for a `show-modal` at a closed dialog, and the non-modal Dialog
   Trigger, right before its own `show()`.
5. **While something is pending or under way** (measured for the popover parts,
   `probes-325/output-b.txt`; a dialog follows the same Root logic):

   | When the script asks | What happens |
   | --- | --- |
   | An open is already intended (a Trigger's or a routed open's request is pending) | cancelled and dropped: no second call, no event-log entry. The pending open is the open. `togglePopover()` there is a show too, so a script cannot cancel a pending open through the element; a Trigger click or the `open` prop can |
   | A part's close is pending (the popup is still shown) | nothing reaches the library: the platform fires no event for a show of a shown popover or of an open dialog (`show()` on a dialog open as modal throws `InvalidStateError`, the platform's own). The close goes on |
   | In the same task as a hide that is a fact (`hidePopover()` then `showPopover()`; `close()` then `showModal()`) | cancelled and dropped: the Root is asked while it still intends `true`. The fact is told and the popup ends closed. A script that wants it open again asks from a later task |
   | After a dismissal's fact, before its `toggle` / `close` event | routed. The apply effect shows the popup once that hide is over (`awaitingClose`, as for any open asked for there) |

6. **A controlled Root that does not adopt `true`** (a veto), or an action that rejects or
   calls `details.reject()`: nothing is shown and nothing more is told. The Trigger's
   `data-open` and `data-pending` go away with the transition, as for a vetoed Trigger open
   (`popover.md` 4.3, `dialog.md` 4.3). No fact is told: nothing was open.
7. **A Root with no `openChangeAction`.** Uncontrolled (`defaultOpen`
   only): the urgent path of conventions 2.3. Committed `true` is written urgently in the
   `beforetoggle` listener, the content follows in the deferred render, and the popup is shown
   in that commit, after the script's call returned. Controlled: nothing is
   called and nothing is shown, as for a Trigger's open (3.9.13).
8. **Inside a layer that is not shown.**

   | The Popup | What happens |
   | --- | --- |
   | Mounted with its listeners, in a library layer that is opening or not shown yet | routed. Committed `true`; the popup is shown right after the layer's show (`nested-popups.md` 1) |
   | Hidden by a boundary: the `keepMounted` content of a closed layer, a hidden `<Activity>`, a Suspense fallback. Its ref is detached, so the Popup hears nothing | not routed: the browser performs the show. Nothing is rendered (the subtree is `display: none`), and a modal dialog still makes the page inert. At the reveal the Popup finds it open and treats it as a popup found open at mount (3.9.12): `openChangeAction(true, { reason: "platform", event: undefined })`, and both are shown once the layer is. The library does not show the inner popup again, so a dialog a script opened inside a closed dialog stays below it in the top layer (measured in Chromium and Firefox: the container covers it, focus is in the container, one Escape closes both), and it keeps the modality the script gave it. Not supported: open a popup inside a closed layer through its `open` prop |
   | Not mounted (the default mounting of a closed layer) | there is no element |

9. **Shadow trees.** `ToggleEvent.source` and `CommandEvent.source` are retargeted against the
   popup. An invoker in the popup's own tree (the document, or the same shadow root) is
   itself. An invoker inside a shadow tree below the popup's tree (a button in a custom
   element, wired with `popoverTargetElement` / `commandForElement`) arrives as its host,
   which names nothing. So, as on the close side (`popover.md` 2.3): a `commandfor` button
   there is `"activate"` through the `command` record of item 4, and a dialog's `show-modal`
   through its `command` listener; a `popovertarget` or `interestfor` button there is
   `"platform"` on an open, as it is `"dismiss"` on a close. The open and the close work
   either way.
10. **Focus.** The routed open is the library's show, with its initial focus (`popover.md`
    6.1, `dialog.md` 6.1). On close the platform returns focus to the element that was
    focused **when the library showed the popup**, which is where the script left it, not the
    Trigger: no Trigger was used, and none is focused. The fallbacks of `popover.md` 6.2 and
    `dialog.md` 6.2 are unchanged: when that element is gone (or focus ends on `<body>` from
    inside), the registered Trigger is focused if there is one, else the active element is
    blurred.
11. **The event log** (conventions 16): one `"request"` entry where `openChangeAction` is or
    would be called, `value: true`, with the `reason` of item 3. An open that is dropped
    (item 5) has no entry, as every dropped request (16.2 item 2).
    A vetoed or rejected open has its entry: a request entry is an attempt.
12. **JS-free mode is unchanged.** Nothing is intercepted there: the browser shows the popup,
    synchronously, as the script asked (`show()` opens an AlertDialog non-modal; that is the
    script's doing). Only the event log's `reason` follows item 3 (conventions 16.6).
13. **A script's close needs no rule of its own.** `hidePopover()`, `close(v)` and
    `requestClose(v)` are facts with `"dismiss"` (3.9.2), and stay so: their closing event is
    the one Escape fires (`source: null`, trusted), so the library cannot put them anywhere
    else. Inside an action of the app too (3.9.3).

**The `open` attribute of a `<dialog>` is not a way to open or close one.** No engine fires an
event when a script writes or removes it, so it cannot be routed, and removing it from a modal
dialog leaves the page inert (`dialog.md` 2.5). The Popup keeps a record of what it knows of
the element (`known`: shown by the library, or found open at mount or at a reveal; cleared at
the closing `beforetoggle`). The apply effect compares it with `dialog.open` before it
decides, when no close is under way:

| Found | The library | Development error (once per Popup) |
| --- | --- | --- |
| Open, not known: the attribute was written | closes it with its own `close()` (the `libraryClose` marker: reported to nobody), then decides again from committed state. Committed `false`: it stays closed. Committed `true` (a Trigger click adopted the open meanwhile): it is shown again properly, by the Root's `modal`, with initial focus | ``Dialog.Popup: the dialog was opened by writing its `open` attribute. The library did not open it and has closed it. Open it through the `open` prop, a Trigger or `showModal()`.`` |
| Closed, known: the attribute was removed | decides from committed state. Committed `true`: it is shown again. Committed `false` (a Close or a controlled close came meanwhile): the library puts the attribute back and closes it with its own `close()`, because `close()` does nothing without the attribute and a modal dialog would keep the page inert. Reported to nobody | ``Dialog.Popup: the dialog's `open` attribute was removed. That hides a dialog without closing it (a modal one keeps the page inert). Close it through the `open` prop, Dialog.Close, `close()` or `requestClose()`.`` (`Drawer.Close`, `AlertDialog.Cancel`) |

The check runs when the Popup commits, not when the attribute changes: until then the DOM is
what the script made it. At mount and at a reveal the record is set from the DOM first, because
nothing was heard before. The library's own show also makes the first check for itself: an
attribute written by an action that was told a fact while the show hid the popovers around it (`dialog.md`
2.5) is undone, and the show follows once that close's event has come. An engine that closes the
dialog when the attribute is removed (Chromium has a flag for it) fires the closing events, and
the second row is then an ordinary `"dismiss"` fact.

### 3.9.19 A press on a popup during a view transition

The browser does not hit-test an element it paints as a snapshot (conventions 5.1, "Input during
a view transition"). A press on an animating popup lands on `<html>`, or on the modal dialog
around it, and light dismiss would close the popup the user pressed. So **a press inside an open
popup ends the document's running view transition** (`document.activeViewTransition`,
`skipTransition()`), and the popup stays open. `internal/overlay/press-during-transition.ts`
(`endTransitionOnPress`) is the one implementation: one document `pointerdown` listener in the
capture phase, only while a popup is shown.

1. **Which popups.** Every Popup of Popover, Menu (submenus included), Combobox, MultiSelect,
   DatePicker, HoverCard, NavigationMenu, Dialog, AlertDialog and Drawer, both modes. Not Tooltip, which any
   press closes, and not Select: the browser draws its picker, there is no element to
   compare with, so a press on it during the app's transition closes it without a pick.
2. **Which presses.** The primary pointer (mouse, touch, pen), any button, with the point inside
   the border box of a shown popup, when the target is
   - `<html>`, or an open modal dialog: everything outside it is inert, `<html>` included. A press
     on the dialog's own empty area therefore ends a transition too;
   - anything else outside such a popup that `elementsFromPoint` leaves out at that point: it is
     painted as a snapshot, and the press fell through it. This happens on a page with only
     `::view-transition { pointer-events: none }`. What is behind gets neither the `pointerdown`
     nor the `mousedown` (stopped at the document) nor the click. It does get the touch events of
     a finger (`touchstart`, `touchmove`, `touchend`), so a native range there still moves. A popup at rest under something
     of the page (a toast) is in the list, so that press goes where it landed and the transition
     goes on. If the popup below the toast is animating, the transition ends (it cannot be told
     before), and the toast still gets its press.

   Every other press is left alone.
3. **Which transition.** Any that runs, one the app started itself included (user decision). Its
   `finished` settles as usual. Before the snapshots are painted the skip waits for `ready`: React
   reports a transition skipped earlier as an error.
4. **What the press is on** is read again after the skip, with `elementFromPoint` in the popup's
   own tree (a shadow root). So the topmost popup counts, painted boxes count (a scaled one), and
   the cut-off corner of a rounded popup is outside: that press closes it, as at rest.
5. **The release is on the popup.** The press captures its pointer to the popup (`capturePointer`),
   so the platform's light dismiss, which compares the popover under the press with the one under
   the release, finds two different ones and closes nothing. The skip alone is not enough: React
   starts a queued transition commit (a Suspense reveal in the popup) as soon as the skipped one
   has ended, before the release, and in Chromium a whole click can fall into the update callback
   of an app's transition, which waits for a fetch. The browser ends the capture at the release
   or `pointercancel`; a script's press has no pointer to capture. The queued transition plays.
   A release outside the popup closes nothing either, as at rest, and a Drawer around the popup
   does not start a swipe (`internal/swipe.ts` gives up a pointer that another element captured).
   - **Touch.** Chromium decides a tap's light dismiss by what is painted at the release, whatever
     captured the pointer. So a finger's press also ends every transition that starts before
     `pointerup` or `pointercancel`, for 1 second at most (a release may never be heard).
     **Limit:** a tap that ends while the update callback of the app's own transition still runs
     closes the popup, since a transition cannot be skipped before `ready` without an error (item
     3). React's own callback takes a few milliseconds; an app's that awaits a fetch is a real
     window. Measured in Chromium only: no other engine can be driven by touch here.
   - **The right button** is not captured: Chromium would send its `contextmenu` to the popup
     instead of the element pressed. A transition that starts between its press and release can
     still close the popup in Firefox and WebKit, whose light dismiss takes that button.
   - The library's own closes ask `uncoveredTarget(event)` for the element of item 4:
     `outside-press.ts` (3.9.17), a Dialog's JS light dismiss, HoverCard's outside press.
6. **Focus stays where it is.** The press's `mousedown` is prevented when it has the wrong target
   too, or focus would move to the page and close a Combobox or MultiSelect. After a tap the
   `mousedown` goes to the real element and is not touched.
7. **The press does nothing else.** With a mouse its `click` goes to the popup element, as a click
   on its empty area, so nothing in the popup is activated, and the next click works. An
   `onClick` on the Popup runs, with `target === currentTarget`. A drag that
   starts with it (a Slider's thumb, a text selection) is lost once in the same way. After a tap
   the browser hit-tests the click anew and it reaches the item. The library does not synthesize
   a click.
8. **An engine without `document.activeViewTransition`** (before Chrome 142, Firefox 147, Safari
   26.2) closes the popup.
9. **Two copies of the library on one page** do not know each other's popups: a popup of one that
   sticks out of a `lightDismiss` Dialog of the other closes that Dialog when it is pressed there.
   Accepted: development warns about two copies.

### 3.9.20 A held Enter or Space

**One press of Enter or Space is one act.** The repeats (`event.repeat`) of a key that is held
change nothing more on a control of ours that is on or off, open or closed, selected, sorted or
removed by it, whatever element it is made of, and nothing at all on a control that the key was
not pressed for. A native checkbox is the measure. Otherwise Enter held on a menu item closed the
menu, opened it again through the Trigger that got the focus, and ran the first item.

1. **What goes on repeating**: a `Button`, NumberField's steps, and the app's own controls. There a
   repeat is what the user holds the key for (a "+" button), and the library does not know better.
   The arrow keys repeat everywhere.
2. **On the control itself** the `keydown` of a repeat is cancelled (`internal/key-repeat.ts`, or the
   part's own key handling), so the browser does not click either. A Space held on a button still
   clicks at its release. In a text field (a Trigger rendered as an `<input>`) the repeats are the
   user's text and are left alone; in a typeahead a held Space is one character.
3. **A key that was pressed on the other side of a popup's opening or closing activates nothing**,
   whatever control has the focus now: a `Button`, a native button, a field whose Enter submits its
   form, a link (`internal/overlay/held-key.ts`, in the Popup of every dialog and popover part, in
   both modes). Pressed before the popup opened, its repeats are cancelled inside the popup; pressed
   inside, they are cancelled wherever the focus went when the popup closed, until the key is
   released. In a text field too: the key was not pressed for it. So the rule is the popup's, and
   `Button` has none: one that is held in an open popup counts on.
   `cancelRestOfPress` (`internal/key-repeat.ts`) does the same where the library moves the focus
   without a popup's opening or closing: a Toast that gives it back, Enter into a Grid cell.
4. **The release of a Space** presses nothing where the focus went, in any engine: a button clicks at
   the release only if it got the `keydown`, and the cancelled repeats do not count as one.
5. **What ends it.** Only an event with `repeat` is ever cancelled. So a lost `keyup` (the window
   loses the focus with the key down) needs no end: the next real press is no repeat, and what
   item 3 remembers of the last press is written anew by it. It is one record per key: with Enter and
   Space both down, the release of one does not end the other. A key of an IME composition is left
   alone.
6. **Left to the browser**: what it does itself in JS-free mode (a `popovertarget` or command button
   whose popup takes no focus, a `<details>`), and the Enter that follows a link (a Tree row). It
   repeats them. Nor does item 3 reach a popup in a closed shadow root, whose events do not tell the
   document where they come from.

### 3.9.21 The second press of a double click that closed a popup

**A double click is one act, like a held key (3.9.20): a press that closed a popup ends with the
popup, and its second press hits nothing.** A pick closes its popup (an option of a Select or a
Combobox, a Menu item, a day of a DatePicker), and so does a press on a `Close` part or on a
button of an AlertDialog. The second press of a double click then lands on whatever lies under
the place where the popup was: the page, the Trigger, or a dialog that the pick has just opened,
with its Confirm button. So the library swallows that press.

1. **When.** The library has hidden a popup, a dialog or a drawer for a press that a pointer made
   inside it: a close with the reason `"activate"` whose event is a `click` there (a pick, a
   `Close` part, an AlertDialog's `Cancel` or `Action`, the submit button of a `Dialog.Form`). A `pointerdown` of the same kind
   of pointer, with the main button, that comes within 500 ms of that `click` and within 6 px of its
   place, is the second press. The time runs from the `click`, also when the popup is hidden later
   (a close that waits for `openChangeAction`, for a form's action, or for an exit in a
   transition): a press before the hide meets the popup itself and is none of this rule's, and a
   hide that comes after the 500 ms has no second press to fear.
   Of several closes the newest `click` counts, not the last hide: a late close of an older `click`
   does not end the wait of a newer one. "Inside it" is decided at the `click`: a clicked element that
   has left the popup by the time of the close (a spinner in place of the label while pending, a
   nested popup that has unmounted) changes nothing.
2. **What is swallowed** is the whole press: `pointerdown`, `mousedown`, `pointerup`, `mouseup`,
   `click` and `dblclick`, heard on the window in capture and stopped there, with the default of
   `mousedown` and `click` prevented. So nothing under the pointer is pressed, focused or selected,
   the focus stays where the pick put it, and no listener of the app hears these events (the `touchstart` and `touchend`
   of a tap are not stopped). This holds during a view
   transition too, where the press lands on the root element. It ends with the `click`. When none
   follows (a drag, a long press), it ends with the next `pointerdown`, or 500 ms after the release.
   Not with the release: on a touch tap the `mousedown` and the `click` come after the `pointerup`.
   Not by a time from its own `pointerdown`: a press held longer would `click` what is under it.
3. **500 ms and 6 px** because a page cannot read the system's double-click time or distance; 500 ms
   is the usual default. `detail` is not used: `pointerdown` has none.
4. **Only that one press.** A third press, a press elsewhere, a press later, another button, and
   every key are as always. So are the events of a script (`isTrusted` is `false`): in a jsdom test
   every element is at the same place, and a click right after a pick would be swallowed.
5. **A Trigger under the option.** A press on a Trigger right after a close opens the popup again
   (3.9.2.2, #348). The second press of a double click does not: it is swallowed before the Trigger
   hears it. A key on the Trigger, and a press after the 500 ms, open it. The popup's own Trigger is
   not exempt: then a double click on an option over it would open the popup again, which is the
   fault. The price is a deliberate press on that Trigger, at the place of the pick, within the
   500 ms.
6. **A pick that opens a dialog, or replaces the page's content, at that place.** The same: the rule
   is about the place and the time, not about what is there now.
7. **Touch.** The same events, for a second tap. What the browser does with a double tap itself (a
   zoom) is its own.
8. **A pick that leaves the popup open** (multiple selection, `closeOnPick={false}`) is not
   covered: the second press meets the option again, as before.
9. **Not covered**: a light dismiss, Escape, a swipe, a close by the app, and a press on a Trigger
   outside the popup (its second press is the Trigger's own, and opens again). A Toast closed by
   Escape, a swipe or its timer. Two limits:
   - The browser's own light dismiss still acts on the second press, which no listener can prevent:
     it closes a popup that the first press opened elsewhere, or one around the closed popup (#374).
   - A second tap that goes down before the hide and comes up after it: Chromium sends its
     `mousedown` and its `click` to what is under the popup then.
10. **JS-free mode** has no picks, but it has `Close` parts and `<form method="dialog">`: the browser
    closes the popup, and the rule holds as soon as the popup is hydrated. Before that no code of the
    library runs.
11. **A Toast's `Close` and `Action`** (#373). A toast is no popup of its own, but the next toast moves to its
    place, and a double click would dismiss that one unread, or run its action (a second Undo). So the rule holds from the `click`,
    also while the toast is still there for its exit: a toast cannot refuse to close. Of a fast
    series of clicks every second one is swallowed: a swallowed press starts no new 500 ms. To close
    all toasts an app offers a button with `toast.dismiss()`. For an `Action` the rule begins when its
    action has resolved and closes the toast, and the 500 ms count from the `click`. Before that, and
    when the toast stays (a rejection, `closeOnActivate={false}`), a second click meets the same toast,
    where `whilePending` answers it.
