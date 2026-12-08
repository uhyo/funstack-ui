# Upstream check for #303 and #304 (2026-12-08)

Question: are the engine behaviours behind #303 (a Dialog inside a popover part loses its close
fact in Firefox/WebKit; with `keepMounted`, Firefox breaks the Dialog for good) and #304
(Chromium `InvalidStateError` "Invalid to show a popover during another show operation" from the
apply effect) browser flaws, spec gaps, or correct behaviour that the library must handle?

Method: spec text read from the current WHATWG HTML (fetched today), engine sources (Chromium
`html_element.cc` and `runtime_enabled_features.json5` at main, Gecko via searchfox, WebKit
`HTMLElement.cpp` at main), and a library-free probe in vitest browser mode (Playwright 1.64.1:
Chromium 156, Firefox 157). WebKit cannot start on this machine (no libgtk-4/libgraphene), so
every WebKit statement below is from source or from earlier CI runs, **not re-measured**. Probe
files were temporary (deleted); the relevant snippets are below.

## Verdicts

| Issue | Verdict | Which engine is off | Upstream action |
| --- | --- | --- | --- |
| #303 | **Correct platform behaviour** (an order the spec leaves open). The lost/stuck Dialog is the library's: it detaches the Dialog's `close` listener between the dialog's closing `beforetoggle` and its `close`, and does not reconcile on reattach | None. Chromium and Firefox both conform; they differ only where the spec allows it | None new. Optional: add the reverse-nesting data to the whatwg/html#9046 comment already drafted for #295 (`memo/product-owner/upstream/295.md`) |
| #304 | **Correct platform behaviour, mandated by the spec** since whatwg/html#12345 (merged 2026-05-14): `showPopover()` while any popover's hide is running must throw `InvalidStateError`. All three engines' trunks implement it. Firefox "passing" is a **Playwright artefact**, not an engine difference. Root cause is ours | None for the throw. Chromium has one small deviation in the same check (below), unrelated to #304's outcome | Optional low-priority crbug (draft below). Optional Playwright issue about Firefox key-event microtask timing (draft below) |

Confidence: #303 high (spec text + clean measurements in two engines; WebKit order from the #295
CI run, same task-source reasoning). #304 high for "spec requires the throw" and "the call
happens inside the hide"; medium-high for "real Firefox would also throw on Escape" (inferred
from Gecko source + the harness probe; not run with real OS key input).

## #303: non-modal light-dismiss dialog inside an open popover, one click outside both

### Which dismissal the library uses

`dialog-dismiss.ts` `listenDialogDismiss`: by default (no `experimental_closedBy`) light dismiss
is JS: a capture `pointerdown` records "pressed outside", a capture `click` outside calls
`dialog.requestClose()`. With `experimental_closedBy` (and engine support) it renders
`closedby="any"` and the platform does it. I measured both.

### Measured (library-free; popover `auto` with a non-modal `<dialog>` inside, `d.show()`)

| Engine / dismissal | Order after one left click outside both |
| --- | --- |
| Chromium 156, `closedby="any"` | `pointerdown`, `pointerup`, `beforetoggle@p:closed`, `cancel@d`, `beforetoggle@d:closed`, `click`, **`close@d`**, rAF1, **`toggle@p:closed`**, `toggle@d:closed` |
| Chromium 156, JS (`requestClose()` at `click`) | `pointerdown`, `pointerup`, `beforetoggle@p:closed`, `click`, `cancel@d`, `beforetoggle@d:closed`, **`close@d`**, rAF1, **`toggle@p:closed`**, `toggle@d:closed` |
| Firefox 157, `closedby="any"` | `pointerdown`, `beforetoggle@p:closed`, `cancel@d`, `beforetoggle@d:closed`, `pointerup`, `click`, **`toggle@p:closed`**, `toggle@d:closed`, **`close@d`**, rAF1 |
| Firefox 157, JS | `pointerdown`, `beforetoggle@p:closed`, `pointerup`, `click`, `cancel@d`, `beforetoggle@d:closed`, **`toggle@p:closed`**, `toggle@d:closed`, **`close@d`**, rAF1 |
| WebKit 27.2 (not re-run) | Expected as Firefox: `close` is `queueTaskToDispatchEvent(TaskSource::UserInteraction)` and the #295 CI run measured toggle-before-close for the mirror nesting |

Synchronous events are the same in both engines and in the order the spec gives: the popover's
`beforetoggle` first, then the dialog's `cancel` and `beforetoggle`. Only the two queued events
swap. (Side detail: Firefox runs light dismiss before the `pointerup` listeners, Chromium after
them. The Pointer Events spec has no defined hook point yet, w3c/pointerevents#542. Irrelevant
to #303.)

### Spec

- [run light dismiss activities](https://html.spec.whatwg.org/multipage/interactive-elements.html#run-light-dismiss-activities):
  "light dismiss open popovers" then "light dismiss open dialogs", both acting at `pointerup`.
  The popover hides first (synchronous `beforetoggle`, then
  [queue a popover toggle event task](https://html.spec.whatwg.org/multipage/popover.html#queue-a-popover-toggle-event-task)
  on the **DOM manipulation** task source). Hiding a popover does not close a dialog inside it.
  With `closedby="any"` the dialog is then the topmost open dialog and is closed through its close
  watcher. With our JS path it is closed at `click`, later in the same input sequence.
- [close the dialog](https://html.spec.whatwg.org/multipage/interactive-elements.html#close-the-dialog):
  synchronous `beforetoggle` (not cancelable), dialog `toggle` queued on DOM manipulation, `close`
  queued as an element task on the **user interaction** task source.
- The event loop picks among task queues in an implementation-defined way, so popover `toggle`
  vs dialog `close` has no defined order. Firefox (toggle first) and Chromium (`close` first,
  dispatched as an animation-frame event via `HTMLDialogElement::ScheduleCloseEvent` →
  `EnqueueAnimationFrameEvent`, which is indistinguishable from a user-interaction task run just
  before the rendering update) both conform. The timing question has been open since 2023 as
  [whatwg/html#9046](https://github.com/whatwg/html/issues/9046), with
  [PR #9775](https://github.com/whatwg/html/pull/9775) (move these events to microtasks) still
  open. No duplicate or newer issue found.

### Engine order vs the library (the question in the brief)

The keepMounted outcome in Firefox is **triggered by** the engine's (allowed) order and
**caused by** the library: the Popover's end of hide (its `toggle`) hides its `<Activity>`, the
ref cleanup removes the Dialog's listeners, the dialog's `close` then reaches nobody, and on
reattach of the same element `awaitingClose` is never reconciled. Any engine could pick either
order (and could change it; #9775 would make both microtasks, toggle-then-close in queue order),
so the library has to be correct under both orders. Not an engine bug, nothing to file.

### Note for the architect (may change the design of 3.9.16.2.1)

The dialog's closing `beforetoggle` is synchronous, not cancelable, final (it is inside "close
the dialog", after `cancel`), and fires inside the gesture in both measured engines, before any
`toggle` or `close` task. Telling the Dialog's fact there (as #295 did for popover parts) would:
make the order "Popover, Dialog" in every engine for this stack, before any unmount; fix the
non-keepMounted loss of #303 without replay logic. Support: dialog `beforetoggle`/`toggle` are in
Chrome 132, Firefox 133, Safari 26 (BCD `api.HTMLElement.beforetoggle_event.dialog_elements`),
inside the support policy. The current design says "the Dialog's fact stays at `close`"; this is
a design choice, not a platform constraint. A replay on same-element reattach (the reviewer's
R2 direction) is still needed for listener-loss robustness either way.

## #304: `showPopover()` while a popover hide is running

### Spec (current)

[show popover](https://html.spec.whatwg.org/multipage/popover.html#show-popover), step 2:

> If document's showing popover is true, or document's hiding popover nesting count is not 0:
> If throwExceptions is true, then throw an "InvalidStateError" DOMException. Return.
> *This prevents showing a popover during the show or hide of another popover.*

The [hide popover algorithm](https://html.spec.whatwg.org/multipage/popover.html#hide-popover-algorithm)
increments the document's hiding popover nesting count before the `beforetoggle` and decrements
it in its cleanup, after the popover is hidden and its `toggle` is queued. `showPopover()`
passes throwExceptions = true. Added by
[whatwg/html#12345](https://github.com/whatwg/html/pull/12345) (merged 2026-05-14), resolving
[whatwg/html#12355](https://github.com/whatwg/html/issues/12355) ("What should happen if a
popover is shown during the hide of another?", option 1 chosen: throw). Note that the check runs
**before** "check popover validity", so it throws even for the popover being hidden, and even
when it is still showing.

"Mid-hide" in the spec's sense is only the synchronous hide algorithm: the `beforetoggle`
dispatch, and microtasks that run at the checkpoint after a listener when no script is on the
stack (a UA-initiated hide: Escape, light dismiss). After the algorithm returns, a show is
allowed even though the `toggle` task has not run yet (the toggle tasks then coalesce).

### Implementation status

| Engine | Status |
| --- | --- |
| Chromium | Shipped. `HTMLElement::IsPopoverReady` throws "Invalid to show a popover during another show operation" when `PopoverShowing() || PopoverHidingNestingCount()` (flags `PopoverHintNewBehavior` and `PopoverHintNestedShowException`, both `stable`). Rolled out in M150, briefly disabled for a compat problem (chatgpt.com, [comment](https://github.com/whatwg/html/pull/12345#issuecomment-4835361499)), re-enabled in M151. The message says "show" also for a hide. |
| Gecko | Implemented: `nsGenericHTMLElement::ShowPopoverInternal` throws "Cannot show a popover during the show or hide of another popover." (bug [2029974](https://bugzilla.mozilla.org/show_bug.cgi?id=2029974), Firefox 153; spec-tracking bug [2034661](https://bugzilla.mozilla.org/show_bug.cgi?id=2034661) FIXED). |
| WebKit | Trunk: `HTMLElement::showPopover` throws when `document().isRunningPopoverShowOrHide()` (landed with popover=hint, July 2026). Shipping Safari version not verified. |

### Measured (library-free; `beforetoggle` listener of `p` queues a microtask that calls `showPopover()`)

| Trigger of `p`'s hide | Chromium 156 | Firefox 157 |
| --- | --- | --- |
| Click outside (light dismiss) | microtask runs mid-hide (`p` still `:popover-open`); show of another popover **throws**; nested `hidePopover()` then `p.showPopover()` **throws** | same: **throws** in both variants |
| Escape via Playwright `userEvent.keyboard` | microtask mid-hide; **throws** (as above) | microtask runs **after** the hide (`p` already closed); show succeeds, no throw |
| Script `p.hidePopover()` | microtask after the hide; show succeeds | same |

Why Firefox differs on Escape only: Playwright's Firefox driver (Juggler) sends keys from
content-process JS through `TextInputProcessor.keydown()`
(`browser_patches/firefox/juggler/content/PageAgent.js` `_dispatchKeyEvent`), so script is on
the stack for the whole key dispatch, including Gecko's close-watcher processing
(`PresShell::EventHandler::FinalizeHandlingEvent` → `Document::ProcessCloseRequest`). The
microtask checkpoint after each listener is skipped until that script returns. Harness probe: a
`keydown` listener that queues a microtask, plus a second `keydown` listener. Chromium:
`L1, microtask, L2`. Firefox: `L1, L2, microtask`. For `pointerup` (mouse goes through the
parent process) both engines give `L1, microtask, L2`. So with real key input Firefox would run
the microtask mid-hide and throw, as it does for light dismiss.

So the review's "Chromium 3/3, Firefox passes" is not an engine difference. It is a Firefox
harness artefact, and it affects every Firefox row in our browser tests that presses Escape and
depends on microtask timing.

### One small Chromium deviation (not #304's cause)

Chromium runs its nesting check after the visibility check (`kShow` and not hidden → return
false). So `p.showPopover()` on the popover that is being hidden, called mid-hide while it is
still showing, **returns silently** in Chromium. The spec throws (step 2 comes first), and Firefox
throws (measured: "outside, same" row). It only matters for code that calls `showPopover()` on an
open popover during a hide. Low priority.

### Root cause in the library (unchanged by the above)

The library calls `showPopover()` (`use-apply-open-state.ts` `showNow`, in a layout effect)
inside a commit that React flushes in a microtask during the closing `beforetoggle` dispatch,
which is inside the hide algorithm. That throws in every engine implementing the current spec.
It is reached because the Activity hide's step out (`stepOutPopup` → `flags.endClose()`) clears
the wait of a hide it did not start (the review's analysis), so the reveal does not wait for the
`toggle`. The fix belongs in the library. Rule to keep: **never call `showPopover()` (or
`togglePopover(true)`) synchronously or in a microtask from inside a popover show/hide
dispatch**; wait for the hide's `toggle`, or at least for a task. A sanity probe with the library
(Popover A's `onOpenChange(false)` opens a controlled Popover B; A dismissed by outside click
and by Escape) passed in both engines: B opened, no error. The general fact path already lands
outside the hide; only the forced microtask reveal of #304 gets in.

## Duplicate search

- whatwg/html: #9046 (open) and PR #9775 (open) cover #303's event timing; #12355 (closed) and
  PR #12345 (merged) are #304's spec change. Nothing else on dialog `close` vs popover `toggle`.
- Bugzilla: 2029974, 2034661 (FIXED, the throw). 2072740 (ASSIGNED, "Make popover light dismiss
  use click instead of pointerup and pointerdown"), worth watching: it moves Firefox's light
  dismiss timing. No bug on #303's order (it conforms).
- Chromium: crbug 499019927 (the popover=hint rework) and 527495812 (the compat issue that
  briefly turned the throw into a console warning). I did not query crbug further; nothing to file
  for #303.
- WebKit: nothing to file.

## Draft reports (for a human; optional, low priority; nothing filed)

### Chromium (optional)

Title: `showPopover() on a showing popover during another popover's hide returns silently instead of throwing InvalidStateError`

Body:

> HTML's "show popover" step 2 throws `InvalidStateError` when the document's "showing popover"
> is true or its "hiding popover nesting count" is non-zero, before "check popover validity"
> (whatwg/html#12345). In Chromium (156, `PopoverHintNestedShowException` enabled) the nesting
> check in `HTMLElement::IsPopoverReady` comes after the visibility check, so calling
> `showPopover()` on a popover that is still showing, during a popover hide, returns silently.
> Firefox throws.
>
> Repro: `<div id=p popover>P</div>`. Show `p`. Add a `beforetoggle` listener:
> `e.newState === "closed" && queueMicrotask(() => { try { p.showPopover(); console.log("returned"); } catch (err) { console.log(err.name); } })`.
> Click outside `p`. Expected: `InvalidStateError` (spec, Firefox 157). Actual: `returned`.
>
> Also, the exception message "Invalid to show a popover during another show operation" is
> also used when the operation in progress is a hide. Something like "...during the show or hide
> of another popover" would be clearer.
>
> A WPT case for this (`popover-open-in-beforetoggle.html` only covers other popovers) would
> pin it down.

### Playwright (optional; a test-tooling problem, not a browser one)

Title: `[Firefox] keyboard.press runs page microtasks late: script is on the stack during key dispatch`

Body:

> In Firefox, keys from `page.keyboard` are dispatched from Juggler's content script
> (`TextInputProcessor.keydown`), so script is on the stack for the whole dispatch and the page's
> microtask checkpoint after each event listener is skipped. Repro: two `keydown` listeners; the
> first calls `queueMicrotask(() => log.push("microtask"))`, the second `log.push("L2")`.
> `page.keyboard.press("Shift")`: Chromium and WebKit log `L1, microtask, L2`, as real input
> does. Firefox logs `L1, L2, microtask`. Mouse input is unaffected. Effect: behaviour that
> depends on microtasks running between listeners or inside UA-initiated algorithms (e.g. a
> popover hidden by Escape: a microtask from its `beforetoggle` listener runs after the hide
> instead of during it) differs from real Firefox.

(WebKit's row in that draft is an assumption; re-check it in CI before filing.)

## Suggested in-repo follow-ups

- #304 issue text: replace "Firefox and master pass" with "Firefox passes only because Playwright
  key input defers microtasks (see this memo); spec and all engines' trunks throw". A
  regression row for the fix should use outside-click (or check `browserName`) so that Firefox
  exercises the mid-hide path too.
- A repo issue (or a `testing.md` note): Firefox rows that press Escape do not reproduce
  real-Firefox microtask timing inside the close-watcher hide.
- #303: architect to consider telling the Dialog's fact at its closing `beforetoggle` (above).
