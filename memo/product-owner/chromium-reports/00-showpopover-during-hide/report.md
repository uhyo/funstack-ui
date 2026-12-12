# showPopover() on an open popover during a popover hide returns silently

Repro: [`memo/platform-researcher/chromium-reports/00-showpopover-during-hide/repro.html`](../../../platform-researcher/chromium-reports/00-showpopover-during-hide/repro.html)

## Verdict

**File it, low priority.** A small spec deviation in Chrome 156, 159 and 161. Firefox follows the
spec. No existing crbug found.

## In one sentence

While a popover is being hidden, calling `showPopover()` on a popover that is still open returns
without an error in Chrome, where the spec and Firefox throw `InvalidStateError`.

## What happens

Inside popover P's `beforetoggle` event for closing, a script calls `showPopover()`:

- On a closed popover: Chrome throws `InvalidStateError` (correct).
- On P itself, which is still open at that point, or on another popover that is already open:
  Chrome returns silently.

Chrome's error message is also misleading. It says "Invalid to show a popover during another show
operation" even when the operation in progress is a hide.

## What should happen, and why

HTML [show popover](https://html.spec.whatwg.org/multipage/popover.html#show-popover), step 2:
"If document's showing popover is true, or document's hiding popover nesting count is not 0:
throw an InvalidStateError." This runs _before_ "check popover validity" (the step that returns
silently for an open popover), so the call must throw even for an open popover. Added by
whatwg/html#12345. Firefox 159 throws in all three tests, with the message "Cannot show a popover
during the show or hide of another popover." Safari: not measured. WebKit's source throws before
any visibility check.

In Chrome, `HTMLElement::IsPopoverReady` returns early when the popover is not hidden, before it
checks `PopoverShowing() || PopoverHidingNestingCount()`. Moving that check up would match the
spec.

## Why it matters

Code that calls `showPopover()` while another popover is closing gets an error in Firefox but not
in Chrome. The bug only shows up in Firefox. FUNSTACK UI hit this kind of nesting problem (it
handles it on its own side now).

## Steps to reproduce

1. Open `repro.html` in Chrome and click **Run**.
2. Tests 1 and 2 are red ("returned without an exception"). Test 3 (the control) is green.
3. In Firefox all three are green.

## Paste-ready crbug fields

**Title:** showPopover() on an already-open popover during another popover's hide returns
silently instead of throwing InvalidStateError

**Component:** Blink>HTML>Popover

**Chrome version tested:** 159.0.8154.59 (Stable), 161.0.8215.0 (Canary), 156.0.8078.4

**OS:** Linux x64

**Description:**

    Steps: open the attached repro.html, click Run. P and Q are popover=manual.
    Test 1: p.showPopover(); p.addEventListener("beforetoggle", () => p.showPopover());
            p.hidePopover();
    Test 2: p and q both open; in p's closing beforetoggle call q.showPopover().

    Expected: both calls throw InvalidStateError. HTML "show popover" step 2 throws when the
    hiding popover nesting count is not 0, before "check popover validity"
    (whatwg/html#12345). Firefox 159 throws.

    Actual: both return silently. HTMLElement::IsPopoverReady returns false for a popover that
    is not hidden before reaching the PopoverShowing()/PopoverHidingNestingCount() check.
    Calling showPopover() on a closed popover in the same place does throw (Test 3).

    Also: the message "Invalid to show a popover during another show operation" is used when
    the operation in progress is a hide. "...during the show or hide of another popover"
    would be clearer.

    WPT popover-open-in-beforetoggle.html covers only closed popovers; a case with an open
    popover would cover this.

## Notes for us

- Measured 2026-12-12: Chromium 156.0.8078.4, Chrome 159.0.8154.59 and 161.0.8215.0 fail Tests 1
  and 2 and pass Test 3. Firefox 159 passes all three.
- No GitHub issue exists for this. Background: `memo/platform-researcher/upstream-303-304.md`.
- crbug searches ("another show operation", showPopover + InvalidStateError, beforetoggle) found
  no duplicate.
