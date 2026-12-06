# @funstack/ui conventions: overlay open state

Part of the API conventions: section 3.9 of `design/conventions.md`, which keeps its heading as
a stub, and the light-dismiss traps that section 3.5 points to. Same status and rank as that
document (accepted and binding; `docs/vision.md` wins over it, it wins over a component
design), and the same rule for history (`design/CHANGELOG.md`).

The sections keep their numbers, so "conventions 3.9.4" is section 3.9.4 here. A section number
in the text that is not a heading of this document (2.1, 2.2, 2.4, 3.4, 3.5, 5.1, 7.4) is a
section of `design/conventions.md`, or of the document its stub there names.

## 3.9 Overlay open state: requests and facts

The `open` state of an overlay is the one state in the library that has both channels of 2.1:
parts ask for a change (a request, `openChangeAction`), and the browser performs one in front
of the user (a fact, `onOpenChange`). A request can also be observed without being decided
(`onOpenChangeRequest`, 3.9.17). This section is the rule for **every owner listed in
conventions 2.1** (the one list of `onOpenChange` owners): `Popover.Root`, `Menu.Root` (a
context-menu Root and each submenu Root included), `Combobox.Root` and `MultiSelect.Root`
(their `open` only), `Dialog.Root`, `HoverCard.Root`, and `NavigationMenu.Item`, the owner of
one flyout with Popover's model (`navigation-menu.md` 2). All of them run on
`internal/overlay/use-overlay-root.ts`. Each component doc has a table of which cause goes to
which channel: `popover.md` 2.8, `menu.md` 2.4, `combobox.md` 5.6, `dialog.md` 2.7,
`hover-card.md` 2.5, `navigation-menu.md` 3.3. `AlertDialog.Root` is `Dialog.Root` with `modal` fixed
(`alert-dialog.md` 5), and `Drawer.Root` is `Dialog.Root` with its own transition types
(`drawer.md` 4.4, 9): what this section says of Dialog holds for both. Tooltip has no `open` prop and no callback
(`tooltip.md` 4.1); a toast has no open state, its fact is `onClose` (`toast.md` 9).

### 3.9.1 The props

| Prop | Type | Hears |
| --- | --- | --- |
| `open` / `defaultOpen` | `boolean` | Controlled value / initial uncontrolled value. |
| `openChangeAction` | `ChangeAction<boolean, <C>OpenChangeDetails>` | **Requests only**: opens, and the closes a part asks for. Transition, awaited, pending, optimistic, Error Boundary, veto in controlled mode (section 2). Never called for a fact. |
| `onOpenChange` | `UrgentChangeHandler<boolean, <C>OpenChangeDetails>` | **Facts only**: the popup was closed without the library performing the close. Synchronous, urgent, not awaited (2.1). Only ever called with `false` (3.9.12); the `boolean` stays for the pair's symmetry. |
| `onOpenChangeRequest` | `UrgentChangeHandler<boolean, <C>OpenChangeDetails>` | **Requests, observed**: a part asked for an open or a close. Called where the request is made, before the action; not awaited, cannot refuse, is not told the outcome, and does not put the change in a transition (3.9.17). The place to log requests. |

`<C>OpenChangeDetails` is one type for the three props (`reason`, the virtual `event`, Dialog's
`returnValue`; the action's also has `reject`), so one function can serve the action and the
fact handler:

```tsx
// Controlled, opened by the app (a menu item, a shortcut, a route): the handler alone.
// Every close is performed at once and told here; nothing waits (3.9.14).
const [open, setOpen] = useState(false);
<Dialog.Root open={open} onOpenChange={setOpen}>

// Controlled, with a Trigger part or a close the parent wants to be asked about: the same
// setter in both channels. In the action it is a transition update, in the handler an urgent
// one.
<Dialog.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>

// Uncontrolled: load on open (a request), log dismissals (a fact).
<Popover.Root
  openChangeAction={async (open) => { if (open) await preloadFilters(); }}
  onOpenChange={(open, { reason }) => track("filters closed", reason)}
>

// Uncontrolled, logging only: no action, so nothing waits (3.9.17).
<Menu.Root
  onOpenChangeRequest={(open, { reason }) => track(open ? "menu open" : "menu close", reason)}
  onOpenChange={(open, { reason }) => track("menu dismissed", reason)}
>

// Controlled, server-backed open; dismissals adopted at once.
<Popover.Root
  open={open}
  openChangeAction={async (next) => {
    if (next) await prefetchFilters();
    startTransition(() => setOpen(next)); // after an await: wrap (2.3 item 4)
  }}
  onOpenChange={setOpen}                  // never wrap this one (3.9.4)
>
```

Trade-off: a controlled Root that wants to be asked needs two props. The names differ by a
prefix and a suffix, and the difference is the point (one is asked, one is told). Not offered:
`onOpenChange` receiving requests when `openChangeAction` is absent (a second meaning for the
name; 3.9.14 keeps the one meaning, because there the library performs the close before it
tells), and a combined `openChange` prop (no name left to say which lane it runs in).

### 3.9.2 What is a fact

**A fact is the platform event (`toggle` with `newState: "closed"` on a popover, `close` on a
dialog) of a hide that the library did not perform in its apply effect.** The library's own
hide is recognised by a marker set in the apply effect, not by "`false` is already intended",
so a dismissal during a pending part close is a fact and not mistaken for the echo. The set
includes hides the library _triggers_ but cannot hold, because holding them would leave a popup
on screen that the user has already left: Menu's Tab-out and scroll close, the right- or
middle-click outside close of Menu, Popover and a NavigationMenu panel (3.9.18),
Combobox's focus-leaving close, the lost-interest hide (HoverCard's on both of its paths),
HoverCard's Escape and press outside, NavigationMenu's focus-leaving close of a shown panel,
Dialog's JS Escape and light dismiss, a Drawer's swipe
(the library finishes the slide, then calls `requestClose()`; `drawer.md` 4.4), the close of a
popup that focus or interest holds open when what is around it hides (3.9.16), and every
close a part asks for on a controlled Root that has no `openChangeAction` (3.9.14: there is
no one to ask).

**Channel and `reason` are independent.** The channel says whether the library held the change;
`reason` (2.2) says what the user did. Most facts are `"dismiss"` and most requests
`"activate"`; `"platform"` is always a request (3.9.12). The crossovers:

| Channel | `reason` | Where |
| --- | --- | --- |
| `onOpenChange` | `"activate"` | A consumer's own invoker button (`popovertarget`, `commandfor` with a popover command) closes a popover, menu or listbox: the user acted on a button, the browser performed the hide. A non-button Trigger pressed while open (light dismiss hides the popup before the click; the click records the intent and the `toggle` reports it). A part's close on a controlled Root without `openChangeAction` (3.9.14). |
| `openChangeAction` | `"dismiss"` | A close the library does hold although no part asked: the pointer leaving a hover-opened submenu, lost interest while an interest open is still pending (nothing is shown yet; the `false` supersedes the open), a HoverCard's Escape or press while its open is still pending. |

`onOpenChange` is never called for a change the consumer made through the `open` prop, for the
library's own hide after a request, for the library's re-open of a refused fact, for removal
from the document, or for a step out: the library's hide of a popup because what is around it
hid, and the show that brings it back (3.9.16). A step out changes no state.

### 3.9.3 Uncontrolled: what a fact does

In the platform event's listener, in this order, in one batch:

1. Bookkeeping: clear the awaited-close state, consume the close intent, read the exit
   animations and set `held` if there is a CSS exit (`popover.md` 4.4).
2. Supersede the requests in flight (3.9.5).
3. Write committed `open = false` with a plain `setState`: **urgent**.
4. Call `onOpenChange(false, details)` synchronously.

One urgent commit follows. In it the Trigger loses `data-open`, the Popup's children unmount
(or stay for the CSS exit while `held`), and nothing is pending. No transition is started, so no
view transition runs and no `fsui-<component>-close` type is added. An unrelated async action
pending elsewhere in the app delays none of this.

### 3.9.4 Controlled: what a fact does, and the re-open

Steps 1, 2 and 4 are the same; step 3 is the parent's. `setOpen(false)` inside the handler is an
urgent update, batched with the library's bookkeeping into the same commit.

**A parent that keeps `open={true}` gets the popup re-opened.** The prop and the DOM never
disagree: the commit that follows the event renders `open={true}` over a hidden popup, and the
apply effect shows it again (`showPopover({ source })` / `showModal()` / `show()`).

- The library forces that commit itself (an urgent internal write, the Root's `epoch`), so the
  re-open does not depend on the parent re-rendering.
- It happens in the task of the `toggle` / `close` event: the popup was hidden for about one
  task (a frame may paint).
- It is a fresh show: a new open generation, the CSS enter (`@starting-style`) runs; a CSS exit
  still running is reversed by the browser. The children were never unmounted (committed never
  left `true`), so their state is kept.
- **A refused re-open never moves focus.** Focus stays where the dismissal put it (the Trigger
  after Escape, the next tab stop after a Tab-out, the element the user clicked outside, with
  no `blur` / `focus` event and its selection kept), so a controlled Root without
  `onOpenChange` cannot trap the keyboard. The popup hook keeps a `quietNextShow` flag: set when
  a fact hides the popup (and by a return with no container being shown, 3.9.16.3), cleared by
  any commit with committed `false` (the fact was adopted), consumed by the next show. For that show the library runs no initial focus of its own and
  sets `inert` on the popup for the duration of the synchronous `showPopover()` / `show()` call
  (only when the consumer has not set `inert`), so the platform's focusing steps find nothing
  focusable, whether they are the dialog focusing steps of a `<dialog popover>` or a consumer's
  `autofocus` in a `<div>` popup. A non-modal Dialog follows the same rule. **A modal Dialog
  does not**: its re-open with `showModal()` is a normal open with initial focus, because a
  modal dialog must hold focus.
- No callback is called for the re-open (the parent was told `false` and chose `true`), and no
  view transition runs (the commit is urgent).
- While a request is in flight the apply effect waits, and re-opens when it has settled
  (3.9.15: the refused value is not the latest intent).

This is **not a veto**: the user sees the popup go and come back. A popup that must not be
dismissed is configured on the platform side (Dialog without `lightDismiss`,
`experimental_closedBy="none"`), and the docs say "adopt a fact's `false`".

**The handler must write state directly.** `onOpenChange={(o) => startTransition(() =>
setOpen(o))}`, or a `setOpen` after an `await`, leaves `open={true}` in the event's own commit:
the popup is re-opened and then closed again when the late update lands (with a view transition
if `transition` is set). No warning can catch it (3.9.13), so the docs of every Root say it next
to the prop.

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
- a superseded request that later **rejects** goes to `reportError`, not to the Error Boundary
  (2.4). Its resolution changes nothing.

| In flight when the fact arrives | What happens |
| --- | --- |
| A part's close (`openChangeAction(false)` awaited, popup still shown), then Escape | `onOpenChange(false, { reason: "dismiss" })` at once. Uncontrolled: committed `false` now. The request keeps running; its outcome decides nothing. Both callbacks were called: the consumer was asked, then told. |
| A Close part's own `action` (the Close's transition; no Root request yet), then Escape | The fact, at once. The continuation's close request is a no-op (open-generation guard), so `openChangeAction(false)` is never called for this close. |
| Trigger clicked twice while shown (close requested, then open requested again), then Escape | The fact wins: the pending open request does not show the popup again when it resolves. |

A fact cannot arrive while an open is pending and nothing is shown; a cause that arrives then
(lost interest) is a superseding request.

One leftover: React's `isPending` stays `true` until the superseded action settles, so the
Trigger shows `data-pending` (without `data-open`) for that time. It reports the request that
is still running; a dismissal by itself never produces `data-pending`.

Controlled: the handler is called at once and the parent adopts urgently. If the parent keeps
`open={true}`, the re-open waits until nothing is in flight.

### 3.9.6 The handler's contract

`onOpenChange` follows the one rule for every `on*` handler (2.1), implemented by
`internal/action/call-urgent-handler.ts`: synchronous, not awaited, may return a promise, a rejection
or a throw goes to `reportError`. It is called once per fact with `(false, details)`;
`details.event` is the platform event or the recorded cause (the `CommandEvent`, the
`loseinterest` event, the `click`). **Every hide the library performs as a fact records its
cause** (`internal/overlay/fact-hide.ts` `dismissShown`): focus leaving (the `focusout`), a
press or right-click outside, a scroll, a release, a Menubar switch (its `keydown` or
`pointermove`), Escape handled in JS (the `keydown`). The `ToggleEvent` (or the dialog's
`close` event) is `details.event` only when the browser hid the popup: Escape through a close
watcher, light dismiss, a script, and a popup the browser closed together with the one the
library hid: a submenu hidden by the platform's cascade under its menu is a browser hide, so its
Root reports its own `ToggleEvent`, while the menu's Root carries the recorded cause.

### 3.9.7 What each surface shows after a dismissal

Uncontrolled, or controlled with an adopting parent. "Fact commit" is the urgent commit of the
`toggle` / `close` task.

| Surface | Reads | After a dismissal |
| --- | --- | --- |
| Popup visibility, `:popover-open` / `:open` | DOM | hidden at once by the browser |
| Exposed expanded state: the browser's own on a `popovertarget` Trigger; `aria-expanded` on a non-button Trigger and on `Combobox.Input` (the urgent `shown` mirror, 3.5) | DOM / `shown` | `false` in the `toggle` task |
| Trigger `data-open`, `state.open` on Root / Trigger (Menu: `ContextTrigger` and `SubmenuTrigger` too; Combobox: Input and Trigger) | optimistic | removed in the fact commit |
| Committed `open`: Popup `state.open`, children mounted | committed | `false` in the fact commit; children unmount then, or after the CSS exit (`held`) |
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
| `openChangeAction(true)` rejects | Error Boundary; nothing shown |
| A part's `openChangeAction(false)` rejects | Error Boundary; popup still open |
| `onOpenChange` throws or its promise rejects | `reportError`; the UI is untouched |
| Controlled veto of an open, or of a part's close | snap-back |
| Controlled refusal of a fact | re-open at once (3.9.4) |
| A request in flight, superseded by a fact, rejects | `reportError` (3.9.5) |

### 3.9.10 Server Functions

`details` is serialisable with a virtual `event` (2.2) for both props. A Server Function passed
to `openChangeAction` hears requests only: not Escape, not a click outside. One passed to
`onOpenChangeRequest` hears the same requests and is not awaited. A Server Function
may be passed to `onOpenChange`, also from a Server Component; it is called from the event and
not awaited, nothing shows pending, a rejection goes to `reportError`. To hear both a Close
button and Escape, pass both:

```tsx
<Dialog.Root defaultOpen={!user.sawWelcome} openChangeAction={rememberDismissed} onOpenChange={rememberDismissed}>
```

### 3.9.11 JS-free mode

Popover, Dialog (with AlertDialog and Drawer) and `NavigationMenu.Item` select JS-free mode when
the Root has **none of** `open`, `defaultOpen`, `openChangeAction`, `onOpenChange`, `onOpenChangeRequest`. In it the
browser owns every open and close, no callback exists, and the CSS exit is the only animation.
React holds no value for the open state there, so **`state.open` is `false` on every part**
(typed `boolean`; conventions 4.1 rule 3), and **every Trigger's `data-open` is kept current by
a DOM write** from the `toggle` event of its popup or `<dialog>` (conventions 7.4): `[data-open]`
on a Trigger is the styling hook in both modes of every overlay, Dialog's included. A Root with only `onOpenChange`, or only `onOpenChangeRequest`, is an
uncontrolled library-mode Root; there is no "JS-free plus listener" mode (a `toggle` listener
on a `ref` covers the need). Menu, Combobox and HoverCard have no JS-free mode.

### 3.9.12 A popup found open at hydration is a request

Library mode renders the native invoker markup, so a click before hydration opens the popup
natively and empty; at mount the Popup finds it open with committed `false` and dispatches
`openChangeAction(true, { reason: "platform", event: undefined })` in the Root's transition.
The content mounts when it settles; a rejection or a refusing parent hides the popup. It is a
request although the browser opened the popup first, because the library can roll it back (it
hides an empty popup) and the DOM is the optimistic state, the reasoning that keeps
pre-hydration input on form controls an action. Every open goes through one channel, so
load-on-open code in the action runs for all of them. Consequence: **`onOpenChange` is only
ever called with `false`.**

### 3.9.13 The development warning

`open !== undefined && onOpenChange === undefined`, checked once per Root instance after mount
(`useDevWarning`), in every owner listed in conventions 2.1:

```
Dialog.Root: `open` is set without `onOpenChange`. The browser can close this dialog without
asking (Escape, a click outside), and `onOpenChange` is where a controlled Dialog.Root is told.
Without it the dialog re-opens after every dismissal. Pass `onOpenChange={setOpen}`, or
`onOpenChange={() => {}}` if re-opening is what you want.
```

This is React's `value` without `onChange`; the opt-out is an explicit empty handler. There is
**no runtime heuristic** for late adoption (a handler that sets state in `startTransition` or
after an `await`): at runtime it looks exactly like an intentional re-open followed by an
unrelated programmatic close, and a child cannot observe when the parent scheduled its update.
`onOpenChangeRequest` does not count as `onOpenChange` here: `open` with it alone still warns.
Not warned either: `open` without `openChangeAction` (a Trigger-less controlled dialog is
legitimate with `onOpenChange` alone, and its Close parts work, 3.9.14), and a promise returned
from any `on*` handler. An **open** requested on such a Root is warned about when it happens
(3.9.14).

### 3.9.14 A controlled Root without `openChangeAction` holds no close

The rule of conventions 2.3 ("no action prop of the consumer's: nothing is awaited, nothing is
put in a transition") for the one case where the library cannot write the value itself.

```tsx
const [confirming, setConfirming] = useState(false);

<AlertDialog.Root open={confirming} onOpenChange={setConfirming}>
  <AlertDialog.Popup>
    …
    <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>   {/* closes in the click, whatever is pending */}
    <AlertDialog.Action action={moveToTrash}>Move to trash</AlertDialog.Action>
  </AlertDialog.Popup>
</AlertDialog.Root>
```

**A close a part asks for** (`requestClose`: a Close part, `AlertDialog.Cancel`, `Action`
after its `action`, a closing `Menu.Item`, a Trigger click while open, a `Dialog.Form`, a
Combobox pick, a routed foreign close command) on a Root with `open` set and no
`openChangeAction`:

1. The library calls `onOpenChangeRequest(false, details)` (3.9.17: a part asked), then
   records the close intent (`reason`, the event, Dialog's `returnValue`) and hides
   the popup itself, in the event, **without** the library-hide marker: `hidePopover()`, or
   `close(returnValue)` on a `<dialog>` (not `requestClose()`: no `cancel` veto, as for any
   part close).
2. The platform event that follows is therefore a fact (3.9.2) and takes the whole path of
   3.9.4: `onOpenChange(false, { reason: "activate", event, returnValue })`, synchronous and
   urgent; the parent adopts in that commit, or keeps `open={true}` and gets the re-open.
3. Nothing is dispatched: no transition, no optimistic value, no `data-pending` on the Root,
   the Trigger or the part (conventions 4.3), no view transition and no `fsui-<c>-close` type
   (3.9.8, a fact: the CSS exit animates it). An async action pending elsewhere delays nothing.
4. If the popup is not shown (nothing to hide), nothing happens and no handler is called.

It is every close on such a Root, not only a Close part without `action`: the Root, not the
part, is what has nobody to ask. A part's own `action` still runs first, in the part's
transition, with its `data-pending`; the close in its continuation is then the fact.

**An open requested on such a Root** (a Trigger part, a key that opens a Combobox or a Menu, a
routed foreign open, a popup found open at hydration) cannot be performed as a fact: the
content is not mounted, and mounting it is the parent's value. It is dropped, with a
development warning once per Root, and `onOpenChangeRequest` is not called for it (the handler
observes, and a call here would be the only way such a Root's Trigger could open it):

```
Dialog.Root: an open was requested, but `open` is controlled and there is no
`openChangeAction` to ask. Pass `openChangeAction={setOpen}`, or open it with `setOpen(true)`
from your own handler.
```

A popup found open at hydration there is hidden (the refused pre-hydration open of 3.9.12).

What the consumer chooses with the prop:

| | `open` + `onOpenChange` | `open` + `openChangeAction` + `onOpenChange` |
| --- | --- | --- |
| A part's close | performed at once, told (`onOpenChange`, `"activate"`) | asked (`openChangeAction`), in a transition, awaited; a pending async action anywhere holds it (conventions 2.3 item 5) |
| `onOpenChangeRequest` for that close | called, then `onOpenChange`, with the same `details.event` | called, then the action |
| Veto | no: a parent that keeps `open={true}` sees the popup go and come back (3.9.4) | yes: the parent does not adopt |
| Animation of that close | CSS exit | `<ViewTransition>` exit |
| Trigger parts, keys that open | do nothing (development warning) | work |
| Dismissals (Escape, light dismiss) | told (`onOpenChange`, `"dismiss"`) | the same |

Measured in Chromium and Firefox with a 1.5 s save pending elsewhere
(`memo/architect/probes-251/overlay.output.txt`): Cancel / Close on a Dialog, AlertDialog and
Popover closed within one polling interval with the handler alone, and about 1.3 s later with
`openChangeAction={setOpen}`.

Trade-off: the same button is a request under one Root and a fact under another, so a close
handler that must hear every close passes the same function to both props, as before (3.9.10).
The alternative, calling `openChangeAction` outside a transition for a part without `action`,
breaks the one promise of the `Action` suffix (2.1) and is the case conventions 2.3 rules out
(the consumer's `setState` in an action must stay a transition update).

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

Measured (same probe, a 1.5 s save pending): with both props and a Cancel that also sets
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
`close()`, no `onOpenChange`, no `openChangeAction`, the Trigger keeps `data-open`. It is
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
  same fact: `onOpenChange(false, { reason: "dismiss" })`. Such a popup is of no use shown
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
| **The library hides the container**: its apply effect after a request or a controlled `open={false}` (a Close part, the Trigger by keyboard, an item's activation), and every hide the library performs as a fact of the container (3.9.2: focus leaving, lost interest, Tab-out, a Drawer swipe, 3.9.14) | `P.hidePopover()` first hides every `auto` popover inside `P`, innermost first, each with its own `beforetoggle` and `toggle` (HTML "hide all popovers until"; they are hidden before `P`'s `beforetoggle` fires, so there is nothing to cancel). `D.close()` hides nothing inside | Steps out every popup shown inside, deepest first, **before** its own hide (for a dialog's fact closes, which go through `requestClose()`: in the commit that adopts the fact). The container's own change is reported as it always was; nothing for `N` | Open. Back at the container's next show |
| **Escape** | The close watcher of the topmost popup only: `N`. Except when the two were shown before the user's first interaction with the page (open at load or hydration, or shown by a script or timer): HTML puts a close watcher established without a user activation in the last close-watcher group, so `N` and the container share one group, and one Escape (or back gesture) closes both, last shown first. The library leaves that rule alone | `N`: a fact, `"dismiss"`. The container is untouched; the next Escape is its own. Grouped: each popup the platform hid is its own fact, as for a press outside the stack, except that a popup removed before its event arrives is not reported (a removal, 3.9.2): when a dialog container's `close` comes before `N`'s `toggle`, the container's close unmounts `N`. Which comes first is the engine's scheduling: Chromium usually fires the `close` first but not always (seen under load, #270), Firefox the `toggle`; so `N` may or may not report | Closed (grouped: closed, or removed with the container) |
| **A press outside the whole stack** | Light dismiss hides every `auto` popover of the stack, innermost first, and closes a dialog with `closedby="any"`; a `manual` popover or a dialog inside is left alone | Every popup the platform hid: its own fact, `"dismiss"`. What it left shown steps out when the container's fact is adopted | Hidden by the platform: closed. Stepped out: open |
| **A press inside the container but outside `N`**, the container's Close part and Trigger included | Light dismiss of `N` only | `N`: a fact, `"dismiss"`. If the press activates a Close part or the Trigger, the container's request follows and finds nothing shown inside | Closed |
| **Another `auto` popover or a modal dialog opens outside the stack**, or a script or a consumer's invoker button hides the container | The same hide-all for popovers; a script `D.close()` hides nothing inside | As the press outside the stack | As the press outside the stack |
| **A panel closes** (a Trigger, a controlled value, another Accordion item opening) or **a boundary hides** (a tab switched away, a fallback shown again) | Nothing: the popup stays in the top layer, not rendered | Steps out every popup shown inside | Open. Back when the panel opens or the boundary shows its content again |

So the difference between closing a container with its Close part by keyboard (`N` comes back
at the next open) and by pointer (`N` is closed) is the user's own press: it landed outside
`N`, and the platform dismissed `N` for it before the click. The library reports what the
platform did to each popup and adds nothing of its own.

**No hide the library makes is left to the platform's cascade.** Every `hidePopover()` or
`close()` the library calls on a layer first walks the popups shown inside it, stepping out or
closing each by the test of 3.9.16.1, so "hide all popovers until" finds nothing to hide
(`nested-popups.md` 2.3, 2.4). This is what makes a popover container and a dialog container the
same: with the platform's order a Popover container would report its nested popovers as
dismissed (when their listeners hear the `toggle`) or drop them silently (when the close
commit already hid the content), while a Dialog container keeps them.

One exception, which changes nothing but `details.event`: a submenu shown with its `toggle` listener attached,
when the library hides its own menu as a close. It closes with its menu in every case
(3.9.16.4), so the walk leaves it to the menu's `hidePopover()`: the cascade hides it and its
own `toggle` reports the close, with that event as `details.event` (`nested-popups.md` 5). The
popups inside the submenu are walked first all the same, each stepped out or closed by the
test; a submenu of the submenu is left to the cascade in turn.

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
  rule changes for it is that no `onOpenChange` is called at the container's close.

#### 3.9.16.4 A submenu needs no rule of its own

Its menu is the layer around it, and it is a menu:
when its menu closes, for any cause, it closes, each open submenu with
`onOpenChange(false, { reason: "dismiss" })` (`menu.md` 2.4, 7), and always: whether the
submenu's `toggle` is heard or the close commit already hid the content (`nested-popups.md` 5
has the two cases). A menu opens at its first level.

#### 3.9.16.5 Closing instead

For a popup that focus or interest holds open (the table), every cause in
the platform table that steps a popup out closes it instead, as a fact,
`onOpenChange(false, { reason: "dismiss" })` once (a fact, so no `openChangeAction`, 3.9.2),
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
- **When `onOpenChange` runs.** Synchronously where the popup is hidden, which for a library
  hide of a container is inside React's commit (the container's layout effect), and for a
  boundary a microtask after it. As for every fact, set state directly in the handler; a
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
callback: a JS-free Root has none (`nested-popups.md` 9.1).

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
   reason `"activate"`, nothing awaited, no veto, no exit transition); the guarantee is stated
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

### 3.9.17 `onOpenChangeRequest`: observing requests

The request handler of conventions 2.1 on every owner listed there. It exists so that a request
can be logged without an action prop, which would put every open and close of the Root in a
transition that waits for whatever is pending in the app (conventions 2.3 item 5).

**It is called once for each request the Root takes up, synchronously where the request is
made, before anything else the library does with it.** That is every call of
`openChangeAction`, plus the two cases where the library performs the change with nobody to
ask: an uncontrolled Root without an action (the urgent write) and the close of 3.9.14. The
call is in the Root's dispatch (`internal/overlay/use-overlay-root.ts`), through
`internal/action/call-urgent-handler.ts`.

| Case | Calls, in order |
| --- | --- |
| Uncontrolled, no action: a Trigger, an item, a Close part, a key that opens | `onOpenChangeRequest`; the urgent write. Nothing waits. |
| An action prop, uncontrolled or controlled | `onOpenChangeRequest`, where the request is made; then the transition and `openChangeAction`. The handler never waits; the change waits as it does without the handler. |
| Controlled, no action, a part's close (3.9.14) | `onOpenChangeRequest(false)`; the library hides; `onOpenChange(false, { reason: "activate" })`. Asked, then told, with the same `details.event`. |
| Controlled, no action, an open (3.9.14) | None: the request is dropped. |
| A fact: Escape, light dismiss, focus leaving, a swipe | `onOpenChange` only. |
| A fact with `reason: "activate"` (a consumer's own invoker button, a non-button Trigger pressed while open; 3.9.2) | `onOpenChange` only: the browser performed it, no request was made. |
| A request with `reason: "dismiss"` (the pointer leaving a hover-opened submenu; 3.9.2) | `onOpenChangeRequest`, then the action if there is one. |
| A popup found open at hydration (3.9.12) | `onOpenChangeRequest(true, { reason: "platform", event: undefined })`, from the mount effect. |
| A request that changes nothing (the value is already intended), a disabled part, JS-free mode | None. |
| A Close part with its own `action` | When that action has settled and the close is asked, not in the click. None if a fact closed the popup meanwhile (3.9.5). |

- **`details`** has the fields and the `event` that `openChangeAction` receives for the same
  request, without `reject`: the handler cannot refuse, and nothing it returns is read. It is
  its own object (`handlerDetails` in `internal/action/action-details.ts`), because `callAction`
  gives the action's object its `reject` in place: a reference the handler keeps never shows it.
- **It hears attempts.** It is called before the action, so a request the action rejects,
  `details.reject()` refuses, a controlled parent does not adopt, or a later request or a fact
  supersedes (3.9.5) was still observed. The outcome is the action's to know, or the committed
  state's.
- **It selects no path** (conventions 2.3): a Root with this handler and no action stays
  urgent. It selects library mode (3.9.11), and it does not stand in for `onOpenChange` in the
  warning of 3.9.13.
- **"Where the request is made" is not always an event**: the hydration open is called from a
  mount effect, a Close part's close from the continuation of its own `action`, an interest or
  hover open from its timer, and the close of a Combobox or MultiSelect that became `readOnly`
  while open (`reason: "dismiss"`) from a layout effect (`internal/use-listbox-popup.ts`). A
  `setState` in the handler is an urgent update in each.
- **A throw or a rejected promise** goes to `reportError` (3.9.9) and the request goes on.
- **`onOpenChange` is unchanged**: the same calls, only ever `false`. Logging both handlers
  hears every open and close that was asked for or performed. One close reaches both in two
  cases: the close of 3.9.14 (asked, then told, in one event) and a part's close that a
  dismissal overtakes (3.9.5).
- **It is for observing.** The docs do not present it as a way to drive `open`; a `setState`
  in it is the consumer's own urgent update, as in any handler.

### 3.9.18 A right- or middle-click outside

Light dismiss is click-based in Chromium: a right- or middle-button press outside an `auto`
popover leaves it open. Firefox and WebKit light-dismiss on the right and middle buttons too. So the same gesture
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
- **JS-free mode**: the same hide, a DOM-level `hidePopover()` that no React state hears (as
  NavigationMenu's focus-leaving close), once the Popup has hydrated. Before hydration the
  engine's own light dismiss decides.
- **Not covered.** Combobox and MultiSelect close on focus leaving, which a press outside
  causes in Chromium (`focusout`), while Firefox's light dismiss reports its `ToggleEvent`; the
  reason is `"dismiss"` in both. HoverCard closes on any `pointerdown` outside
  (`hover-card.md` 2.5). A `lightDismiss` Dialog follows `closedby="any"`, which is
  click-based. Tooltip is a `hint` or `manual` popover with its own rules (`tooltip.md` 2).
