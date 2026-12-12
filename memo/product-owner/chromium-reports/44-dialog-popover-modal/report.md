# #44: `<dialog popover>` is exposed to assistive technology as modal

Repro: [`memo/platform-researcher/chromium-reports/44-dialog-popover-modal/repro.html`](../../../platform-researcher/chromium-reports/44-dialog-popover-modal/repro.html)

## Verdict
**File it.** Reproduces in Chromium 156 and 160. No existing crbug found (search the tracker for
"dialog popover modal" before filing).

## In one sentence
A `<dialog>` shown as a popover is not modal, but Chromium tells screen readers that it is.

## What happens
`<dialog popover>` is a common way to build a non-modal popup (menu panel, date picker, filter
panel). While it is open the rest of the page stays usable and `dialog.matches(":modal")` is
false. Chromium's accessibility tree still marks it `modal: true`. This happens with
`popover="auto"` and `popover="manual"`, whether it is opened by `popovertarget`, `commandfor` or
`showPopover()`. The same dialog opened with `show()` is correctly `modal: false`. Adding
`aria-modal="false"` by hand fixes it.

Cause: Blink's `AXObject::IsModal()` treats any `<dialog>` in the top layer as modal
(`return To<Element>(GetNode())->IsInTopLayer();`). Popovers are in the top layer too. It should
use `HTMLDialogElement::IsModal()`, the HTML "is modal" flag that only `showModal()` sets.

## What should happen, and why
- HTML-AAM, `open` on `dialog` (https://w3c.github.io/html-aam/#att-open-dialog): "If the open
  attribute is set via the showModal() method then aria-modal="true" … Otherwise …
  aria-modal="false"."
- HTML: only `showModal()` sets the dialog's "is modal" flag
  (https://html.spec.whatwg.org/multipage/interactive-elements.html#dialog-is-modal). A popover
  dialog does not match `:modal` and does not make the page inert.
- Firefox exposes it as a plain, non-modal dialog. Safari was not checked.

## Why it matters
Screen readers treat a modal dialog as the only thing on the page. JAWS keeps its virtual cursor
inside it, and Chromium can remove everything outside a modal dialog from the accessibility tree
where that setting is on. A user can lose the rest of the page while a harmless popup is open.
Our UI library adds `aria-modal="false"` to every popover to work around it.

## Steps to reproduce
1. Open `repro.html` in Chrome.
2. Click **Open popover dialog**. The on-page log says `:modal=false`.
3. DevTools > Elements > select `<dialog id="pop">` > **Accessibility** tab. "Modal" is `true`.
4. Press Escape, click **Open with show()**, check again: "Modal" is `false`.

## Paste-ready crbug fields
- **Title:** `<dialog popover>` is exposed as modal (`modal: true`) in the accessibility tree although it is not modal
- **Component:** Blink>Accessibility
- **Chrome version tested:** 160.0.8195.7 (also 156.0.8078.4)
- **OS:** Linux (bug is in shared Blink code; all platforms)
- **Description:**

```
Steps:
1. Open the attached repro.html.
2. Click "Open popover dialog" (a <dialog popover> opened with popovertarget).
3. DevTools > Elements > select the <dialog> > Accessibility tab.

Expected: Modal: false. The dialog is not modal (:modal does not match, the page is not
inert). Per HTML-AAM only showModal() maps to aria-modal="true":
https://w3c.github.io/html-aam/#att-open-dialog. Firefox exposes it as non-modal.

Actual: Modal: true (also with popover=manual, showPopover(), commandfor). The same element
opened with show() is Modal: false.

Likely cause: AXObject::IsModal() (modules/accessibility/ax_object.cc) returns
Element::IsInTopLayer() for <dialog>; popovers are also in the top layer. It should use
HTMLDialogElement::IsModal().

Impact: screen readers treat the rest of the page as unavailable while a non-modal popup is
open. Workaround: aria-modal="false" on every <dialog popover>.
```

## Notes for us
- Probe `memo/platform-researcher/probes/22-chromium-reports/ax.cjs` (CDP
  `Accessibility.getFullAXTree`): auto and manual popover → modal true; show() → false;
  showModal() → true; aria-modal=false → false. Same in 156 and 160. The Firefox result comes
  from the #37 research (docs/research/popover-menu.md).
- The same `IsModal()` feeds `AncestorAriaModalDialog()` (ax_object_cache_impl.cc), the
  "prune outside the modal" mode.
- Keep our `aria-modal="false"` even after a fix (older Chrome versions).
- The WebKit parts of #44 (bugs 302008, 317926) are for tracking only.
