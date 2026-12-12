# #273: removing `interestfor` while a link has interest breaks it for good

Repro: [`memo/platform-researcher/chromium-reports/273-interestfor-removed-while-interested/repro.html`](../../../platform-researcher/chromium-reports/273-interestfor-removed-while-interested/repro.html)

## Verdict

**File it.** Still a Chromium bug in Stable 159 and Canary 161. It goes against the spec PR, which
Chromium wrote. No existing crbug found.

## In one sentence

If you remove a link's `interestfor` attribute while the link has interest and then add it back,
hovering or focusing that link never shows its target again.

## What happens

A link has `interestfor="tip"`. You hover it, `interest` fires, and the popover opens. With the
pointer still on the link, script runs `removeAttribute("interestfor")` and then
`setAttribute("interestfor", "tip")`. After that, the link never fires `interest` again, however
often you hover or focus it. Only a reload fixes it.

A second, smaller problem: setting `interestfor` to the value it already has also ends the
interest. `:interest-source` turns false, no `loseinterest` fires, and the popover stays open after
the pointer leaves. The next hover works again, though.

## What should happen, and why

The spec text is the open WHATWG PR [whatwg/html#11006](https://github.com/whatwg/html/pull/11006).
Its attribute change steps say: if `localName` is `interestfor`, *oldValue is not value*, and the
element's active interest target is not null, run **reset interest state**. That sets the link's
active interest target to null **and the target's active interest source to null**. The next
hover then gains interest normally.

- Remove, then re-add: interest is reset at the removal, and the next hover fires `interest`.
- Same-value write: oldValue equals value, so nothing should happen.

Firefox and Safari don't support `interestfor`, so there is nothing to compare against.

Likely cause, from the Chromium source (`Element::AttributeChanged`, `core/dom/element.cc`): it
calls `ChangeInterestState(InterestForElement(), kNoInterest)` on any write that has a non-null
old value. `InterestForElement()` reads the **new** value, which is null after the removal. So the
old target still records the link as its interest invoker. On the next hover,
`Element::InterestGained` sees "the target's invoker is already this link" and returns without
firing `interest`. The fix: use the stored `ActiveInterestTarget()`, and skip the reset when the
value hasn't changed.

## Why it matters

Frameworks often remove and re-add attributes when a component re-renders, or is hidden and shown
again. One such pass while the user hovers kills that link's hover card for the rest of the page's
life. A UI library (FUNSTACK UI) now avoids removing the attribute while it may be in use, but it
can't avoid it when an app disables and re-enables a trigger.

## Steps to reproduce

1. Open `repro.html` in Chrome.
2. Click **Test 1: remove, then re-add `interestfor`**.
3. Move the mouse onto "Hover me". The popover opens.
4. Keep still for half a second. The page removes and re-adds the attribute.
5. Move the mouse away and wait a second. Then move it back onto the link and wait a second.
6. The result line turns red: there is no `interest` event, however often you repeat step 5.
7. Optional: click **Test 2** and do steps 3 and 4. The result line turns red at once.

## Paste-ready crbug fields

**Title:** interestfor: removing and re-adding the attribute while the invoker has interest
leaves it unable to gain interest again

**Component:** Blink>HTML

**Chrome version tested:** 159.0.8154.59 (Stable), 161.0.8215.0 (Canary), 156.0.8078.4

**OS:** Linux x64

**Description:**

    Steps:
    1. Open the attached repro.html, click "Test 1".
    2. Hover the link (<a interestfor="tip">, popover="manual" target, interest-delay: 0s).
       interest fires and the popover opens.
    3. While the link still has interest, script runs:
         link.removeAttribute("interestfor");
         link.setAttribute("interestfor", "tip");
    4. Move the mouse away, then hover the link again.

    Expected: interest fires on the new hover. whatwg/html#11006 attribute change steps run
    "reset interest state", which also clears the target's active interest source.

    Actual: interest never fires again for this link (hover or focus); :interest-source stays
    false.

    Likely cause: Element::AttributeChanged calls ChangeInterestState(InterestForElement(),
    kNoInterest). InterestForElement() reads the new value (null after removeAttribute), so the
    old target's SourceInterestInvoker is never cleared, and InterestGained later takes the
    "existing_invoker == this" branch and returns without firing interest.

    Related: setting interestfor to the value it already has (Test 2) also ends the interest
    silently (no loseinterest, popover stays open after the pointer leaves). The spec PR
    resets only when oldValue is not value.

## Notes for us

- Measured 2026-12-12 with Playwright mouse input: Chromium 156.0.8078.4, Chrome 159.0.8154.59 and
  Chrome 161.0.8215.0 fail Test 1 and Test 2. On Firefox 159 the page reports "not supported".
  Headless only: run it once by hand in desktop Chrome before filing.
- From source, not measured: changing `interestfor` to a *different* id clears the *new* target's
  data instead of the old one's. Switching back to the old id should then leave the link dead too.
- The spec PR's own reset also fires no `loseinterest` and leaves the popover open, so that part
  is not reported as a bug.
- crbug searches found no duplicate. Closest: 448916168 (`::interest-hint` not removed when
  `interestfor` is removed).
- WPT `interestfor-loseinterest-state-change.tentative.html` removes the attribute but never
  checks that interest can be gained again.
