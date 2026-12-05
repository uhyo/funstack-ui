# Repro for #190: renderer crash, view transition during a popover exit transition in an iframe

`index.html` is a single self-contained file. Open it directly in Chromium (`file://`); it needs no
server, test runner or library. The iframe is embedded with `srcdoc`, and everything runs on load
(no user gesture is needed). `?case=A|B|C|D` runs a single case.

## Steps (what the page does)

1. Inside an iframe, a `popover="auto"` element has
   `transition: opacity 400ms, display 400ms allow-discrete, overlay 400ms allow-discrete`
   (closed state `opacity: 0`, `:popover-open` state `opacity: 1`).
2. `showPopover()`, then wait two animation frames.
3. `hidePopover()`: the exit transition starts.
4. `document.startViewTransition(() => {})` in the iframe's document, during the exit.

Cases, run in this order:

| Case | Where | Exit transition | View transition | Affected builds |
| --- | --- | --- | --- | --- |
| A (control) | iframe | no | yes | ok |
| B (control) | iframe | yes | no | ok |
| C (control) | top-level document | yes | yes | ok |
| D (bug) | iframe | yes | yes | **renderer crash** |

Expected on a working build: four green rows, then `ALL DONE`.
Actual on an affected build: A, B and C turn green, then D crashes the whole tab ("Aw, Snap!",
error code 5) before the view transition's `ready` settles.

`srcdoc` and `file://` are enough: no real same-origin document is needed.

## Results (2026-12-05)

Linux x64, headless, `index.html` opened from `file://` by Playwright; a crash is the Playwright
`crash` event on the page. D was run three times on each bisect endpoint and on every 159 build,
with the same result each time. The controls A to C pass on every build listed.

| Version | Source | Case D |
| --- | --- | --- |
| Chromium 156.0.8078.4 | Playwright 1.64.1 (build 1248), headless shell and full Chromium | ok |
| Chrome 158.0.8127.107 | Chrome for Testing, current **Stable** | ok |
| Chrome 159.0.8129.0 | Chrome for Testing, first 159 build | ok |
| Chrome 159.0.8142.0 | Chrome for Testing (position 1734598) | ok, last good |
| Chrome 159.0.8143.0 | Chrome for Testing (position 1734988) | **crash**, first bad |
| Chromium 159.0.8154.6 | Playwright 1.65.2 (build 1255), headless shell and full Chromium | **crash** |
| Chrome 159.0.8154.6 | Chrome for Testing | **crash** |
| Chrome 159.0.8154.13 | Chrome for Testing | **crash** |
| Chrome 159.0.8154.33 | Chrome for Testing, latest 159 (**Beta**; Stable is scheduled for 2026-12-08) | **crash** |
| Chrome 160.0.8156.0 | Chrome for Testing, first 160 build | **crash** |
| Chrome 160.0.8169.0 | Chrome for Testing (position 1747523) | **crash**, last bad |
| Chrome 160.0.8170.0 | Chrome for Testing (position 1748273) | ok, first good |
| Chromium 160.0.8195.7 | Playwright 1.66.0-alpha-2026-12-04 (build 1258) | ok |
| Chrome 160.0.8195.7 | Chrome for Testing, Beta | ok |
| Chrome 161.0.8198.0 | Chrome for Testing, Dev | ok |
| Chrome 161.0.8200.0 | Chrome for Testing, Canary | ok |

Summary:

- Regressed in Chromium main between positions 1734598 and 1734988 (159.0.8142.0 to 159.0.8143.0).
- Fixed on main between positions 1747523 and 1748273 (160.0.8169.0 to 160.0.8170.0).
- The fix is **not** in the 159 branch as of 159.0.8154.33, so Chrome 159 Stable (2026-12-08) will
  probably ship with the crash unless the fix is merged. Current Stable (158) does not crash.
- For this repo: Playwright 1.66 (Chromium 160.0.8195.7, alpha as of today) does not crash, so the
  `playwright` pin can be lifted once 1.66 is released. 1.65.x stays ignored in Dependabot.

Commit positions come from `chromiumdash.appspot.com/fetch_version`. The commit lists in the two
ranges were not checked: gitiles log pages now require sign-in. A human with access can look at
https://chromium.googlesource.com/chromium/src/+log/454503016bc2f0f438e6b0f01bc6f9cd9a015d22..a9def8bb8dff2a9ea019a415fe7eaba264726990
(regression) and
https://chromium.googlesource.com/chromium/src/+log/edb7bceccfa8fe0b7c09a54cd07ce265e676b5a4..0eca886e9fbc53fe6908b80bded973a87b8b3e12
(fix).

How the table was made: Playwright 1.64.1, 1.65.2 and 1.66.0-alpha-2026-12-04 installed into scratch
directories (not the repo). Chrome for Testing builds downloaded with
`npx @puppeteer/browsers install chrome@<version>` and launched through Playwright's
`executablePath`. For each case the runner opened `file://.../index.html?case=X`, waited up to 8 s
for the title `ALL DONE`, and recorded `crash` if the page emitted Playwright's `crash` event.

Not checked: headful Chrome, and other operating systems. Whoever files the report should open the
file once in a desktop Chrome 159 Beta to confirm the "Aw, Snap!" page before attaching it.

## Draft crbug report (human task: not filed)

**Title:** Renderer crash: `startViewTransition()` in an iframe during a popover `display`/`overlay`
`allow-discrete` exit transition (regressed in 159.0.8143.0, still in 159 Beta)

**Component:** Blink>ViewTransitions (possibly Blink>Animation or Blink>HTML>Popover)

**Steps to reproduce:**

1. Download the attached `index.html`.
2. Open it from disk (`file://`) in Chrome 159.0.8154.33.

The page embeds a `srcdoc` iframe containing:

```html
<style>
  .fade { opacity: 0; transition: opacity 400ms, display 400ms allow-discrete, overlay 400ms allow-discrete; }
  .fade:popover-open { opacity: 1; transition-duration: 0s; }
</style>
<div id="p" popover="auto" class="fade"><button>item</button></div>
<script>
  p.showPopover();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    p.hidePopover();                         // exit transition starts
    document.startViewTransition(() => {});  // crash
  }));
</script>
```

**Expected:** the view transition runs (or is skipped) and the popover finishes fading out. The page
shows four green rows and `ALL DONE`.

**Actual:** the renderer crashes ("Aw, Snap!", error code 5) before `ready` settles. Controls on the
same page pass: the same steps in the iframe without the exit transition (A), without the view
transition (B), and in the top-level document (C). Only the combination inside an iframe crashes.

**Versions:**

- Crashes: 159.0.8143.0 to 159.0.8154.33 (current Beta), and 160.0.8156.0 to 160.0.8169.0.
- Works: 158.0.8127.107 (Stable), 159.0.8142.0 and earlier, 160.0.8170.0 and later (160.0.8195.7,
  161.0.8200.0).
- Regression range: https://chromium.googlesource.com/chromium/src/+log/454503016bc2f0f438e6b0f01bc6f9cd9a015d22..a9def8bb8dff2a9ea019a415fe7eaba264726990
  (positions 1734598..1734988).
- Fixed on main in positions 1747523..1748273
  (https://chromium.googlesource.com/chromium/src/+log/edb7bceccfa8fe0b7c09a54cd07ce265e676b5a4..0eca886e9fbc53fe6908b80bded973a87b8b3e12).
  The fix does not appear to be merged to M159. Please consider merging it before 159 Stable.
- OS: Linux x64 (Chrome for Testing builds and Playwright Chromium builds, headless).
