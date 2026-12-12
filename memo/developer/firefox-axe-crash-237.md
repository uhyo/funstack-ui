# Issue #237: Firefox tab crash under axe with a Tooltip, HoverCard or Combobox open

Investigated 2026-11-30 (dogfood run 5, finding 4 of `memo/product-owner/dogfood-5-friction.md`).

## Verdict

A Firefox bug, not library behaviour. Playwright 1.65 made it reachable. The library is not involved
beyond rendering ordinary `aria-labelledby` attributes. Nothing to change in `packages/ui`.

- **Firefox bug:** reading an ARIA element reflection array (`ariaLabelledByElements`,
  `ariaDescribedByElements`, `ariaControlsElements`, `ariaOwnsElements`, ...) of one element from
  two JS worlds crashes the content process with SIGSEGV. The two worlds are the page and an Xray
  sandbox (Playwright's utility world, or a WebExtension content script). Either order crashes.
  Reading it twice from the same world does not, and neither does reading it from two same-origin
  windows (no Xray; `iframe.mjs`).
- **Already reported upstream and fixed:**
  - [Mozilla bug 2090055](https://bugzilla.mozilla.org/show_bug.cgi?id=2090055), "Crash in
    Element::GetAttrAssociatedElementsForBindings when an ARIA element reflection property is read
    from two JS worlds". Filed 2026-11-06, RESOLVED FIXED 2026-11-20, target milestone 163.
    The cause: the getter's per-world `aUseCachedValue` is null in the second world, and the
    function writes through it once the per-element cache matches. Same family as bug 2045887,
    fixed in 153 for `ElementInternals`.
  - [microsoft/playwright#43967](https://github.com/microsoft/playwright/issues/43967),
    "[Regression]: Firefox page crashes on getByRole with a name when aria-labelledby is also read
    in the main world". Closed 2026-11-09: "Should be fixed in the next FF roll".
  - **Do not file another Bugzilla report.** A draft is below only because the brief asked for one.
    It is a comment for bug 2090055 at most, and probably not needed.
- **Why Playwright 1.65:** its injected script (`getAriaLabelledByElements` in the accessible-name
  code) now reads `element.ariaLabelledByElements` in the utility world. It does so whenever it
  computes an accessible name: `getByRole(..., { name })`, `getByLabel`, `toHaveAccessibleName`,
  `ariaSnapshot()`, and the aria snapshot that an `expect(...).toBeVisible()` takes when its first
  poll fails (`tobevisible.mjs`). Playwright 1.64.1 never reads it. axe-core 4.14.1 then reads the
  same property in the page world (`getIdrefsValue`, used by `getResolvedRefs`, which
  `arialabelledbyText` calls), which is the second world.
- **Why only those three dogfood states:** a state crashes only if Playwright named (in its world)
  an element that has `aria-labelledby` and axe then reads that element's reflection.
  - Tooltip: `getByRole("button", { name: "Help" })` names every button. The `provides="name"`
    Trigger carries `aria-labelledby`.
  - HoverCard and Combobox: `expect(popup).toBeVisible()` had to retry. Its page aria snapshot
    named the labelled elements, such as the Combobox listbox (`aria-labelledby` -> Label).
  - Menu, Dialog and the other states: no name was computed for a labelled element first (CSS
    locators, or a first poll that passed).
  - The "static copy does not crash" control used `setContent` and no name lookup, so nothing was
    read in the utility world.
- **Not the trigger** (bisected in the live dogfood page): anchor positioning, `position-area` and
  `position-try-fallbacks` (removed: still crashes), `position: static`, transitions and
  `@starting-style`, re-showing with or without `source`, blur, removing the rest of the page,
  `getComputedStyle` on pseudo-elements, `elementsFromPoint`, ranges, clone, and scroll events
  (each alone: ok). Removing `aria-labelledby` from the Trigger: no crash. In a page with the
  tooltip open, `axe.commons.text.accessibleText(trigger)` crashes, as does
  `axe.commons.aria.arialabelledbyText(trigger)`. Calling `accessibleTextVirtual` on the popup
  directly does not crash (no idref resolution). A bare `trigger.ariaLabelledByElements` crashes.

## Versions

- Crashes: Playwright 1.65.1 with its Firefox 159.0 (build 1572, BuildID 20261030160825).
  Playwright 1.64.1 with its Firefox 157.0 (build 1555) also crashes when a `contentScript: true`
  selector engine does the utility-world read (`xray.mjs`). The bug is old; Playwright 1.65 only
  made the stock `getByRole` reach it.
- Fixed: Playwright 1.66.0-alpha-2026-11-29 with Firefox 160.0 (build 1584, BuildID
  20261125050218). Both orders pass, and so does the `getByRole` + page-read repro.
  (Installed into the scratchpad with `PLAYWRIGHT_BROWSERS_PATH`, not into `~/.cache`.)
- Chromium 159.0.8154.6 (Playwright 1.65.1): no crash.

## Minimal repro (library-free)

Scripts are in `memo/developer/probes/237-firefox-aria-reflection/`. Run them from a directory where
`@playwright/test` 1.65.x resolves, after `npx playwright install firefox`.

- `repro.mjs`: stock Playwright API, `node repro.mjs role`. Captured output:
  `role CRASH (page 'crash' event fired) - page.evaluate: Page crashed`.
- `xray.mjs`: no Playwright internals, any Playwright version. The `PW` environment variable takes
  a playwright-core `index.mjs`.
- `tobevisible.mjs`: which Playwright calls name elements in the utility world.
- `iframe.mjs`: a same-origin cross-window read, the no-Xray control (ok).

```js
import { firefox } from "@playwright/test";
const browser = await firefox.launch();
const page = await browser.newPage();
page.on("crash", () => console.log("crash event"));
await page.setContent(`<span id="label">Help</span><button aria-labelledby="label">?</button>`);
await page.getByRole("button", { name: "Help" }).count(); // utility world reads ariaLabelledByElements
await page.evaluate(() => document.querySelector("button").ariaLabelledByElements); // page world: crash
```

Results (`xray.mjs`):

```
# Playwright 1.65.1, Firefox 159.0 (build 1572)
159.0 ariaLabelledByElements sandbox-first: CRASH - page.evaluate: Page crashed
159.0 ariaLabelledByElements page-first: CRASH - locator.count: Page crashed
159.0 ariaLabelledByElements sandbox-only: ok
159.0 ariaLabelledByElements page-only: ok
159.0 ariaLabelledByElements sandbox-twice: ok
159.0 ariaLabelledByElements setter: ok
159.0 ariaDescribedByElements sandbox-first: CRASH - page.evaluate: Page crashed
159.0 ariaControlsElements sandbox-first: CRASH - page.evaluate: Page crashed
159.0 ariaOwnsElements sandbox-first: CRASH - page.evaluate: Page crashed
# Playwright 1.64.1, Firefox 157.0 (build 1555)
157.0 ariaLabelledByElements sandbox-first: CRASH - page.evaluate: Target crashed
157.0 ariaLabelledByElements page-first: CRASH - locator.count: Target crashed
157.0 ariaLabelledByElements sandbox-only: ok
157.0 ariaLabelledByElements page-only: ok
# Playwright 1.66.0-alpha-2026-11-29, Firefox 160.0 (build 1584)
160.0 ariaLabelledByElements sandbox-first: ok
160.0 ariaLabelledByElements page-first: ok
```

Crash details from `DEBUG=pw:browser`:

- The content process exits on signal 11:
  `[Parent …, IPC I/O Parent] WARNING: process … exited on signal 11: file ipc/chromium/src/chrome/common/process_watcher_posix_sigchld.cc:161`.
- There is no `MOZ_CRASH` or assertion text; Playwright's build has no symbols or crash reporter.
- Bug 2090055 has the symbolicated stack, from release 159.0.1: frame 0 is
  `mozilla::dom::Element::GetAttrAssociatedElementsForBindings`, frame 1 is
  `Element_Binding::get_ariaLabelledByElements`.

Not verified here: stock Firefox with a WebExtension content script, since no stock Firefox is on
this machine. Bug 2090055 reports it on release 159.0.1 and Nightly 162. So, until Firefox 163,
real users with a content-script accessibility checker (axe DevTools and the like) can crash a tab
on any page whose own script reads these properties, or the other way round. FUNSTACK UI's
scripts never read them.

## Library-side mitigation

None proposed. Nothing in the library reads or writes the reflection properties. Avoiding
`aria-labelledby`, by switching to `aria-label` or to text content, would bend the design
(Tooltip `provides="name"`, Label -> listbox and others) to work around a fixed engine bug. That
is not principled.

## For app test suites (dogfood or users), until Playwright ships the fixed Firefox

- Best: Playwright 1.66, Firefox build 1584 or later, once released. Or stay on 1.64.x for Firefox
  runs.
- Workaround, verified on the dogfood `e2e/a11y.spec.ts` with the 6 Firefox skips removed: all 6
  crash, and with the init script below none crash. The 4 remaining failures there are the
  separate `aria-valid-attr-value` finding.
  - The init script shadows the getters in the page world only, so axe falls back to the
    attributes and Playwright's world still sees the native getter:

    ```js
    await page.addInitScript(() => {
      for (const k of ["ariaLabelledByElements", "ariaDescribedByElements", "ariaControlsElements",
                       "ariaOwnsElements", "ariaDetailsElements", "ariaErrorMessageElements",
                       "ariaFlowToElements"])
        if (k in Element.prototype)
          Object.defineProperty(Element.prototype, k, { configurable: true, get() { return null } });
    });
    ```

  - It breaks pages that set references from script (`el.ariaLabelledByElements = [...]`). The
    library does not.

## This repo

- `packages/ui` holds `playwright` at `~1.64.1` (`memo/developer/deps-update-173-174.md`, for a
  Chromium 159 crash). Playwright 1.64.1 never reads the property in its utility world, so our
  browser tests are not affected today.
  - Moving to 1.65.x would expose the menubar axe row and anything else that runs axe after a
    named `page.getByRole` (vitest's provider resolves those with Playwright's `internal:role`
    selector in the utility world).
  - When un-pinning, skip 1.65 and go to 1.66 (Firefox build 1584 or later).
- Guard rows: `packages/ui/src/__tests__/aria-reflection-axe.browser.test.tsx`.
  - Tooltip `provides="name"` open, and Combobox listbox open.
  - Each names the labelled element through `page.getByRole(..., { name })`, reads its reflection
    in the page, then runs axe.
  - On 1.64.1: pass on Chromium and Firefox (5 of 5 runs locally; WebKit is not installed here).
  - With `playwright@1.65.1` swapped in temporarily: each row on its own crashes the Firefox tester
    (`VITEST_BROWSER_CONNECTION_CLOSED`, "The firefox page crashed"), while Chromium passes.
  - They are plain passing rows, not skipped: they fail exactly when a Playwright bump brings back
    the crash.

## Draft Bugzilla text (do not file: bug 2090055 already covers this and is fixed)

> **Summary:** Content process crash (SIGSEGV) reading `Element.ariaLabelledByElements` from both
> a page script and an Xray sandbox (Playwright utility world / extension content script)
>
> **Component:** Core :: DOM: Core & HTML
>
> **Steps to reproduce:**
> 1. Load `data:text/html,<span id=label>Help</span><button aria-labelledby=label>?</button>`.
> 2. From an Xray sandbox on that page, such as a WebExtension content script or a Playwright
>    `selectors.register(..., { contentScript: true })` engine, read
>    `document.querySelector("button").ariaLabelledByElements`.
> 3. From the page's own script, read the same property.
>
> **Actual:** the tab's content process crashes (SIGSEGV) at step 3. The same happens in the
> reverse order (page first, then sandbox), and with `ariaDescribedByElements`,
> `ariaControlsElements` and `ariaOwnsElements`. Two reads from the same world do not crash.
>
> **Expected:** both reads return a one-element array containing the span.
>
> **Builds:** Playwright's Firefox 157.0 (build 1555) and 159.0 (build 1572, BuildID
> 20261030160825), Linux x86-64 (WSL2). Playwright's Firefox 160.0 (build 1584, BuildID
> 20261125050218) does not crash. Playwright 1.65 reads this property in its utility world for
> every accessible-name lookup (`getByRole` with a name), so any Playwright + axe-core suite on
> Firefox hits it.

## 2026-12-12: un-pinned (#316)

Playwright 1.66.0 (Firefox 162.0, build 1586): full Firefox suite green, guard rows pass.
