# #325: a script opens or closes an overlay (investigation and proposal)

Status: **decided (2026-12-25)**: the user approved A2 and B1. The rules are in
`design/overlay-open-state.md` 3.9.18 and the `design/CHANGELOG.md` entry of #325, which also
settles the cases this note left unprobed (`probes-325/probe-325b.browser.test.tsx`,
`output-b.txt`). What follows is the proposal as it was written.

Probe: `memo/architect/probes-325/` (`probe-325.browser.test.tsx`, the condensed `output.txt`,
`diff325.py`, the script that compared engines and components). The probe ran the real
components in vitest browser mode: Chromium 160 and Firefox 162 locally, WebKit in CI
(Playwright's build, UA "Version/27.2"; runs 51745274839 and 51747691008 on the branch
`dev/325-probe`, now deleted).

## 1. What was measured

- Popover family (Popover, Menu, HoverCard, Combobox, MultiSelect, NavigationMenu), in JS-free
  mode where the component has one, uncontrolled and controlled: a script's `showPopover()`,
  `togglePopover()`, `hidePopover()` with and without `source`, a consumer's own `popovertarget`
  and `commandfor` button (a real click and a script's `.click()`), an `interestfor` button
  (Chromium), and Escape.
- Dialog, AlertDialog, Drawer (and Dialog with `modal={false}` and with `keepMounted`), same three
  modes: a script's `showModal()`, `show()`, `close(v)`, `requestClose(v)`, writing and removing
  the `open` attribute, and a `commandfor` button. After each: an unrelated re-render of the
  Popup, Escape, a Trigger click, in three orders.
- The platform alone: what `beforetoggle`, `toggle`, `command`, `cancel` and `close` carry for
  each of those, and whether a dialog's opening `beforetoggle` can be cancelled.

Every row: which prop was called (`openChangeAction` or `onOpenChange`), `next`, `reason`,
`details.event` (type, `source`, `isTrusted`), and the DOM and state afterwards.

## 2. Today's behaviour (verified)

### 2.1 Popover family, library mode

Identical in Chromium, Firefox and WebKit, in all six components, uncontrolled and controlled
(compared by script; the one difference is HoverCard's Escape, which is JS and reports the
`keydown`).

| What happens | Channel | `reason` | `details.event` | Result |
| --- | --- | --- | --- | --- |
| Script `showPopover()` / `togglePopover()` on a closed popup | `openChangeAction(true)` | `"activate"` | cancelled `beforetoggle`, `source: null` | opens through the library |
| Script `showPopover({ source: el })` | `openChangeAction(true)` | `"activate"` | cancelled `beforetoggle`, `source: el` | opens |
| Consumer's `popovertarget` or `commandfor` button, real click or script `.click()` | `openChangeAction(true)` | `"activate"` | cancelled `beforetoggle`, `source`: the button | opens |
| `interestfor` button, real hover (Chromium) | `openChangeAction(true)` | `"activate"` | cancelled `beforetoggle`, `source`: the button | opens |
| Script `hidePopover()` / `togglePopover()` on a shown popup | `onOpenChange(false)` | `"dismiss"` | `beforetoggle`, `source: null` | closed |
| Script `togglePopover({ source: el })` on a shown popup | `onOpenChange(false)` | `"dismiss"` | `beforetoggle`; `source` is `null` in Chromium and Firefox, `el` in WebKit | closed |
| Consumer's `popovertarget` button, script `.click()`, popup shown | `onOpenChange(false)` | `"activate"` | `beforetoggle`, `source`: the button | closed |
| Consumer's `hide-popover` button, script `.click()` | `onOpenChange(false)` | `"activate"` | `command` | closed |
| Escape | `onOpenChange(false)` | `"dismiss"` | `beforetoggle`, `source: null` | closed |

State never desyncs: the DOM, committed state and the Trigger agree after every row. In JS-free
mode nothing is called and the browser does all of it.

So the issue's first point is confirmed as written: a script's open is `"activate"`, a script's
close is `"dismiss"`.

### 2.2 Dialog, AlertDialog, Drawer, library mode

Identical in the three engines but for one row (2.4), and identical in the three components
(AlertDialog's and Drawer's rows equal Dialog's).

| What happens | Calls | Result |
| --- | --- | --- |
| `commandfor` + `show-modal` button | `openChangeAction(true, "activate")`, event the `command` | opens through the library |
| Script `showModal()` on a closed Dialog | **none** | the dialog is open and modal, **empty** (content absent; hidden with `keepMounted`), focus on the `<dialog>`. Library state says closed, the Trigger has no `data-open` |
| Script `show()` | **none** | the same, non-modal |
| Script `setAttribute("open", "")` | **none**, and no platform event at all | the same, non-modal, focus not moved |
| ... then any re-render of the Popup | none | the library closes it (its apply effect: committed `false`, DOM open). Nobody is told |
| ... or Escape first | `onOpenChange(false, "dismiss")` | closed. A close is reported for an open that nobody was told about. After `show()` or the attribute, Escape does nothing on a modal Dialog (no close watcher); on `modal={false}` the JS Escape closes it and reports the same orphan close |
| ... or a Trigger click first | `openChangeAction(true, "activate")` | state becomes open and the content mounts into the dialog **as the script opened it**: after `show()` or the attribute, a modal Dialog (or an AlertDialog) stays **non-modal**: page not inert, no backdrop, Escape dead, until it is closed by its Close part. After `showModal()` on a `modal={false}` Dialog it stays modal. Focus is not moved into the content |
| Script `close("v")` / `requestClose("v")` on an open Dialog | `onOpenChange(false, "dismiss", returnValue: "v")` | closed, in sync (as `dialog.md` 2.7 says) |
| Script `removeAttribute("open")` on an open modal Dialog | **none**, no platform event | hidden, but still `:modal`: **the page stays inert with nothing to see**, focus on `<body>`, state says open, Escape and the Trigger do nothing. The Popup's next re-render shows it again (`showModal()`), with focus back inside |
| `commandfor` + `close` button | `openChangeAction(false, "activate", returnValue)` | closes through the library |

In JS-free mode the script calls simply work (the browser owns the dialog); only the
attribute-removal trap is the same.

### 2.3 The platform (verified in the three engines)

| Fact | Chromium 160 | Firefox 162 | WebKit (Playwright) |
| --- | --- | --- | --- |
| `ToggleEvent.source` exists | yes | yes | yes |
| Popover: `source` of an opening `beforetoggle` | `null` for `showPopover()`; the element for `showPopover({ source })`; the button for `popovertarget`, `commandfor`, `interestfor` | same (no `interestfor`) | same (no `interestfor`) |
| Popover: `source` of a closing `beforetoggle` | `null` for a script (also `togglePopover({ source })`) and Escape; the button for an invoker | same | same, except `togglePopover({ source })`: the element |
| Dialog: opening `beforetoggle` fires, cancelable, for `showModal()` and `show()` | yes | yes | yes |
| Dialog: cancelling it keeps the dialog closed, with no side effect (a later show works) | yes | yes | yes |
| Dialog: `source` of that event | `null` for a script, the button for a `show-modal` command | same | same |
| Dialog: the `open` attribute written or removed by hand | no event | no event | no event |
| A script can pass `source` | yes, to `showPopover` / `togglePopover`; `showModal()` and `show()` take no argument | same | same |
| `isTrusted` of `beforetoggle` | `true` for everything, a script's call included | same | same |

BCD (`mdn/browser-compat-data` main, 2026-12-25): `ToggleEvent.source` Chrome 140, Firefox 145,
Safari 26.5; `showPopover({ source })` Chrome 137, Firefox 144, Safari 26; `beforetoggle` on
`<dialog>` Chrome 132, Firefox 133, Safari 26. Current Safari is 27.3. All inside the support
policy. WebKit's source (`HTMLDialogElement.cpp`, main) creates the opening event with
`IsCancelable::Yes` and returns when it was prevented, in `show()` and in `showModal()`.

What this allows:

- **An open with no element behind it can be told from an open by an element**, in every
  engine: `event.source === null`. That is not "script versus user": a script can pass `source`
  or call `.click()` on an invoker, and both then look exactly like the invoker (same `source`,
  `isTrusted: true`).
- **A script's close cannot be told from Escape or a light dismiss**: the closing `beforetoggle`
  is the same event (`source: null`, trusted) and nothing else fires. So on the close side a
  script can only be in the same bucket as a dismissal.
- **A dialog's script open can be intercepted exactly as a popover's**: the brief's note that
  `showModal()` fires no cancelable `beforetoggle` on the same terms in every engine is not
  what the engines do today. It does, in all three.

### 2.4 The one engine difference in the library's behaviour

After a script's `requestClose("r")`, a later Escape on a later opening of the same Dialog
reports `returnValue: "r"` in Chromium, `""` in Firefox and WebKit (bug 2 below).

## 3. Real bugs today (separate from the proposal)

### Bug 1: a script's `showModal()` / `show()`, or the `open` attribute, desyncs a library-mode Dialog (all three engines)

Unspecified until now, and the outcome is wrong in four ways (2.2): an empty modal dialog over
an inert page; a silent close at the next re-render; an `onOpenChange(false)` with no open
before it; and, the one that lasts, **a Dialog or AlertDialog that is open in library state but
not modal**.

```tsx
<AlertDialog.Root defaultOpen={false} openChangeAction={() => {}}>
  <AlertDialog.Trigger>Delete</AlertDialog.Trigger>
  <AlertDialog.Popup ref={popup}>…</AlertDialog.Popup>
</AlertDialog.Root>

popup.current.show();      // or popup.current.setAttribute("open", "")
trigger.click();           // openChangeAction(true): state open, content mounted
// popup.matches(":modal") === false: the page is not inert, there is no backdrop,
// and Escape does nothing. An alert dialog that is not modal.
```

How bad: it needs a script call on an element the library owns, which no documentation
suggests, so nobody is likely to be hit by accident. But nothing warns, and
`design/conventions.md` 16.6 already says library mode routes a script's `showModal()` as a
request, which is false. Proposal B fixes all four for `showModal()` and `show()`; the
attribute needs its own answer (B, "the attribute").

### Bug 2: Chromium reports a stale `returnValue` after a script's `requestClose(v)`

```tsx
<Dialog.Root defaultOpen={false} onOpenChange={(open, d) => console.log(d.returnValue)}>…

popup.requestClose("r");   // logs "r": correct
// open it again with the Trigger, press Escape
// Chromium logs "r". Firefox and WebKit log "". dialog.md 8.2 promises "".
```

Cause: Chromium keeps `request_close_return_value_` after the close and its close watcher
closes with it (`html_dialog_element.cc`, `CloseWatcherFiredClose`). HTML's close steps set
"request close return value" to null. The library cannot clear the engine's copy, and cannot
tell that Escape from a second `requestClose("r")`. The library's own `requestClose()` calls
pass no value, which clears it, so only a consumer's script reaches this. Minor. To report
upstream (section 7); no library fix proposed.

### Not a bug of ours, but a trap: removing the `open` attribute

A modal dialog whose `open` attribute a script removes stays `:modal` with the page inert, in
every engine, and no event fires. The library heals it at the Popup's next re-render. HTML
warns against it and `dialog.md` 2.5 already says why the library never renders the attribute.
Chromium's source has a flag for closing the dialog on attribute removal
(`DialogCloseWhenOpenRemoved`), not enabled in 160; once it ships, this becomes an ordinary
`"dismiss"` fact.

## 4. Proposal A: the reason of a script's open

### The options

**A1. Keep.** Every open after hydration is `"activate"`; a script's close is `"dismiss"`.
`reason` on an open then means "asked for after hydration" versus "found open at mount"
(`"platform"`). Code that wants a user gesture reads `details.event`.

**A2 (recommended). An open with no invoker behind it is `"platform"`.** The rule becomes one
sentence for both directions:

> A change that an element naming the popup asked for is `"activate"`. A change with no such
> element behind it is `"platform"` when it opens and `"dismiss"` when it closes.

"An element naming the popup" is the test the close side already uses
(`closedByPopoverTarget`), extended to the three invoker attributes: the event's `source` is an
element whose `popoverTargetElement`, `commandForElement` or `interestForElement` is the popup.
The library's own parts are unaffected (their clicks dispatch directly).

| Cause | Today | A2 |
| --- | --- | --- |
| A part (Trigger, Close, an item) | `"activate"` | `"activate"` |
| A consumer's invoker button, a real click or a script's `.click()` on it; interest | `"activate"` | `"activate"` |
| Script `showPopover()` / `togglePopover()` with no `source` | `"activate"` | **`"platform"`**, event the cancelled `beforetoggle` |
| Script `showPopover({ source: el })`, `el` names the popup (the Trigger, an invoker) | `"activate"` | `"activate"` (the script speaks for that element; the platform cannot tell either) |
| Script `showPopover({ source: el })`, `el` does not name the popup | `"activate"` | **`"platform"`** |
| Found open at mount | `"platform"`, no event | `"platform"`, no event |
| Script `hidePopover()` | `"dismiss"` | `"dismiss"` |
| Script `showModal()` / `show()` on a Dialog (if B routes it) | (not routed) | **`"platform"`** |

**A3. A new reason (`"script"`).** Rejected: it could only ever be reported for an open (a
script's close cannot be told from Escape, 2.3), so it would add a word and keep the asymmetry.

### Why A2

- **It fits an existing reason, as that reason is already defined and already used.**
  `"platform"` is "the state changed in the browser and the library saw no user event for it;
  the reason names what the library observed, not who caused the change" (conventions 2.2),
  with the platform event as `details.event`. A script that sets `details.open = true` on an
  Accordion item or a Collapsible is reported as `"platform"` with the `toggle` event today, and
  a script's `form.reset()` as `"platform"` with the `reset` event. The overlays are the one
  place where a script's change is called `"activate"`.
- **It makes `"activate"` mean one thing everywhere**: an element was acted on. That is what a
  consumer who counts `"activate"` in analytics assumes. Today they count their own
  `showPopover()` calls as user activations, and have to know to check
  `details.event.type === "beforetoggle" && details.event.source === null`.
- **It is the same bucket on both sides.** On close a script is in the "no part asked" bucket
  (`"dismiss"`). On open, A2 puts it in the "no part asked" bucket too (`"platform"`). The two
  words differ because each direction has one such bucket; what goes away is the script
  switching sides.
- **Reliable in all three engines**: one read of `ToggleEvent.source` on an event the library
  already handles (verified, 2.3). No new listener.

### What A2 costs

- A behaviour change in a beta: code that calls `showPopover()` itself and branches on
  `reason === "activate"` in `openChangeAction` sees `"platform"` instead. Code that treats
  `"platform"` as "opened before hydration, `details.event` is `undefined`" now also gets it
  with an event.
- It does not, and cannot, say "a script did it": a script that passes an invoker as `source`,
  or clicks one, is `"activate"`. The docs must say "no element asked", not "a script".
- Rule and docs edits: the paragraph f6cac712 added to conventions 2.2 is rewritten; the
  `"platform"` row of the vocabulary table and the event-log table of 16.6 item 2 gain the
  case; the cause tables of `popover.md` 2.2 / 2.8, `menu.md` 2.4, `combobox.md` 5.6,
  `hover-card.md` 2.5, `navigation-menu.md` 3.3; the docs site pages and the doc comments on
  the details types. The shared suite's "a foreign open is cancelled and dispatched" row drives
  a script `showPopover()` and would expect `"platform"`; an invoker row is added next to it.

### What A1 costs

Nothing to build. The asymmetry stays and is documented (it is, since f6cac712); analytics on
`"activate"` over-count; the overlays stay the exception to "a script's change is `"platform"`".

## 5. Proposal B: a script opens a library-mode Dialog, AlertDialog or Drawer

### The options

**B1 (recommended). Route it as a request, as every popover does.** In library mode the Popup
cancels an opening `beforetoggle` it did not start itself (a flag around the library's own
`showModal()` / `show()`, as `usePopoverPopup` has around `showPopover()`) and calls
`requestOpen(event, reason)`.

- `openChangeAction(true, { reason, event })` is called, awaited, and can refuse; the Trigger
  shows `data-open` and `data-pending`; the content mounts; the library then shows the dialog
  itself. The rule "every open the library did not start is routed through the Root"
  (`popover.md` 2.2) becomes true of all nine overlays, and so does the sentence in conventions
  16.6.
- **The Root's `modal` decides how it is shown**, not the method the script called. `show()` on
  an AlertDialog asks for the alert dialog, which opens modal. This removes the wrong-modality
  outcome.
- `reason` follows A: `"platform"` under A2 (the event's `source` is `null`), `"activate"`
  under A1. A `show-modal` command keeps its own listener and stays `"activate"` with the
  `CommandEvent`, so nothing changes for it.
- A script's close is already consistent with the popovers (`onOpenChange(false, "dismiss")`
  with the `returnValue`); nothing to change.
- The script sees what a popover's script sees today: the call returns with the dialog still
  closed, and it opens when the action has settled and the content has committed.
- On a controlled Root without `openChangeAction` it does what a Trigger and a routed popover
  open do there: the open is dropped, with the development error of `requestOpen`
  (conventions 3.9.14).
- JS-free mode is untouched (the browser owns the dialog). The JS-free non-modal Trigger calls
  `show()` itself and is the library's own call.

**The attribute** cannot be routed: no engine fires an event for it. Proposed: it stays
unsupported and gets a development error when the apply effect finds the mismatch (the dialog
open with committed `false` and no show heard; or `:modal` without `open`), with the behaviour
left as today (closed, or shown again, at the Popup's next re-render). The docs say: open a
library-mode Dialog through the `open` prop, an invoker, or `showModal()`; never the attribute.

**B2. Undo it with a development error.** Cancel the opening `beforetoggle` and log, in
development, that a library-mode Dialog opens through its `open` prop or an invoker. In
production the call does nothing.

**B3. Adopt it as a fact** (`onOpenChange(true)`). Rejected: `onOpenChange` is only ever called
with `false` (conventions 3.9.1, 3.9.12), and an open has to be a request because the content
is not mounted yet. Today's empty dialog is what "adopt" looks like.

**B4. Leave it, with a warning.** Rejected: today's behaviour is bug 1.

### Why B1

Consistency across the overlays is the stated principle, and the platform now allows it: the
interception point is the same event with the same cancelability in all three engines (2.3). A
consumer learns one rule ("whatever asks the element to open, the Root is asked"), and the
library keeps one, in the shared apply path, instead of a Dialog exception.

### What B1 costs

- A second interception point on the dialog (the `command` listener stays), and a marker around
  the library's two show calls (`dialog-popup.tsx` `openDialog`, `dialog-trigger.tsx`'s JS-free
  `show()`). The re-shows the library makes (a refused fact, a step out coming back, a held
  show) all go through `openDialog`, so one marker covers them.
- The jsdom dialog shim's `beforetoggle` needs `source`.
- A script that calls `showModal()` and expects `dialog.open === true` on the next line does
  not get it. Nothing that works today breaks: today that script gets an empty dialog.
- Tests: the shared suite gets a script-open row for the dialog family (jsdom) and one browser
  row per engine that the cancel is honoured.

### What B2 costs

Less code and no new case for `reason`. But a Dialog would refuse what a Popover accepts, the
difference would have to be documented and remembered, and a consumer's imperative call would
be a silent no-op in production.

## 6. Verified and assumed

Verified by test, with the real components, in Chromium 160, Firefox 162 and Playwright's
WebKit: every row of 2.1, 2.2 and 2.3; that the six popover components and the three dialog
components behave alike; bug 1 and bug 2 as reproduced by the probe. Verified by reading
source: WebKit's cancelable opening `beforetoggle`; Chromium's kept `request_close_return_value_`
and its `DialogCloseWhenOpenRemoved` flag; HTML's close steps resetting the value. Verified in
BCD: the version numbers of 2.3.

Assumed, not verified:

- That Safari 27.3 behaves as Playwright's WebKit build does. The build is close to trunk (it
  has `closedby`, which BCD dates to Safari 27.3). BCD and WebKit's source agree with the probe
  for the facts A2 and B1 rest on, but no row ran on a real Safari.
- That `source` is the interest button in a real Chromium interest show for Menu, Combobox,
  MultiSelect and NavigationMenu as measured (they ran; the popup opened and the row equals
  Popover's), and that `interestForElement` reflects the button (not read by the probe; the A2
  test would use it).
- That a script's `details.open = true` on a Collapsible or an Accordion item and a script's
  `form.reset()` are reported as `"platform"`. Read from the code (`collapsible-root.tsx`
  `dispatchFromDom`, the `toggle` and `reset` listeners) and the vocabulary table; not probed.
- That no consumer relies on a script's open being `"activate"`. Nothing in the repo's examples
  or docs does.
- The exact wording and placement of the proposed development errors.
- Not probed: a script's open while a library open or close is pending; a script's open of a
  popup nested in a layer that is not shown; shadow DOM (`popoverTargetElement` across a shadow
  boundary).

## 7. For upstream (a human files these; nothing was filed)

- **Chromium**: `HTMLDialogElement` keeps the `requestClose(returnValue)` value after the
  dialog has closed, so a later close through the close watcher (Escape) on a later opening
  writes the old value to `returnValue`. HTML's close steps set "request close return value" to
  null. Firefox and WebKit report `""`. Minimal page: `d.showModal(); d.requestClose("r");
  d.showModal();` then press Escape and read `d.returnValue` (expected: unchanged from before
  the Escape, here `"r"` from the first close, so reset it to `""` between the two to see the
  difference: Chromium writes `"r"` again, the others leave `""`). No existing report was found
  with the title searches `requestClose returnValue` and `dialog returnValue` (not exhaustive).
- **WebKit**: `togglePopover({ source })` that hides the popover passes `source` to the closing
  `beforetoggle` / `toggle`; Chromium and Firefox pass `null`. Harmless to the library (its
  test for a close is "the source names the popup"). Which of the two HTML asks for was not
  checked; worth a look before filing.
