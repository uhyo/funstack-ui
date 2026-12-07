# Upstream check for #295 and #302 (2026-12-08)

Question: are #295 (Chromium: a Popover inside a lightDismiss Dialog loses its close fact) and
#302 (WebKit: Shift+Tab from an open MultiSelect Trigger stays put) browser bugs to report, or
the library's own?

Method: library-free HTML pages (below), driven by a Playwright script (`page.mouse.click`,
`page.keyboard.press`). Chromium and Firefox ran locally. WebKit can't start here (no
libgtk-4/libgraphene), so the runs went through a temporary branch `research/upstream-repros`
with a push-triggered workflow (runs 47947662312 and 47948140208, both green), since deleted. Engines:
Playwright 1.64.1, so Chromium 156.0.8078.4, Firefox 157.0 and WebKit 27.2. The same branch ran
a MultiSelect probe in vitest browser mode (WebKit and Chromium).

## Verdicts

| Issue | Verdict | Upstream action |
| --- | --- | --- |
| #295 | (b) interop difference that the spec allows, plus (c) the library relies on an order the spec does not give | Comment on whatwg/html#9046 (draft: `memo/product-owner/upstream/295.md`). No crbug: Chromium conforms. |
| #302 | (a) known WebKit bug 316027, not the MultiSelect's. Fixed in WebKit trunk (327454@main, 2026-11-20), not yet in Playwright's WebKit 27.2. The spec side is whatwg/html#12514 (open). | None. Both are already filed. |
| #294 | Not a separate report. It is our workaround for Chromium #273, and #273's issue body already holds the crbug draft. | None. |

## #295: popover inside a dialog, one outside click

### Measured (event order after one left click outside both)

Page: a `<dialog>` (modal `showModal()` or non-modal `show()`) holding an open popover
(`auto` or `hint`). The dialog is closed either by `closedby="any"` or by script
(`closedby="none"`, and a window `click` listener outside the dialog's box calls `requestClose()`). In the
`rm` rows the popover is removed from the DOM in the dialog's `close` listener, as a framework
unmounting the content would do.

All 16 combinations give the same order per engine (`auto` and `hint` alike; Playwright WebKit
27.2 has `popover="hint"`):

| Engine | Order |
| --- | --- |
| Chromium 156 | `beforetoggle@popover:closed`, `cancel@dialog`, `beforetoggle@dialog:closed`, ... `close@dialog`, (first rAF), `toggle@popover:closed`, `toggle@dialog:closed` |
| Firefox 157 | `beforetoggle@popover:closed`, `cancel@dialog`, `beforetoggle@dialog:closed`, ... `toggle@popover:closed`, `toggle@dialog:closed`, `close@dialog` |
| WebKit 27.2 | same as Firefox |

- The popover's `toggle` **does fire** after the popover was removed, at the detached element,
  in every engine (`rm` rows). It is only missed if the listener has gone with it, as React's
  `ref` cleanup removes the library's listener.
- The synchronous events (`beforetoggle` of the popover first, then the dialog's `cancel` and
  `beforetoggle`) have the same order in all three engines and all 16 combinations. With script
  close, the popover's `beforetoggle` comes at `pointerup`, before the `click` that closes the
  dialog.
- Chromium fires `close` right before the first `requestAnimationFrame` callback: it is an
  animation-frame event (`HTMLDialogElement::ScheduleCloseEvent` →
  `Document::EnqueueAnimationFrameEvent`), not a task. Gecko uses `AsyncEventDispatcher`.
  WebKit uses `queueTaskToDispatchEvent(TaskSource::UserInteraction)`. Chromium also fires a
  dialog's own `close` before its own `toggle`.

Side finding while building the page: a top-layer popover with `inset: auto` sits at its static
position, which in Chromium is the top-left corner of the viewport. A click "outside" at (5,5)
landed on the popover and dismissed nothing. Position repro popovers explicitly.

### Spec

- [run light dismiss activities](https://html.spec.whatwg.org/multipage/interactive-elements.html#run-light-dismiss-activities):
  [light dismiss open popovers](https://html.spec.whatwg.org/multipage/popover.html#light-dismiss-open-popovers)
  runs first, then [light dismiss open dialogs](https://html.spec.whatwg.org/multipage/interactive-elements.html#light-dismiss-open-dialogs).
  The innermost-first order of the **synchronous** events is therefore normative.
- [hide popover](https://html.spec.whatwg.org/multipage/popover.html#hide-popover-algorithm) →
  [queue a popover toggle event task](https://html.spec.whatwg.org/multipage/popover.html#queue-a-popover-toggle-event-task):
  **DOM manipulation** task source.
- [close the dialog](https://html.spec.whatwg.org/multipage/interactive-elements.html#close-the-dialog):
  [queue a dialog toggle event task](https://html.spec.whatwg.org/multipage/interactive-elements.html#queue-a-dialog-toggle-event-task)
  (**DOM manipulation**), then `close` as an element task on the **user interaction** task
  source.
- The event loop chooses among task queues in an implementation-defined way. `close` therefore
  has no defined order against either `toggle`, and Chromium's order conforms. Nothing ties a
  task to "before or after the next rendering update" either.
- The timing has been discussed since 2023 in whatwg/html#9046. Open UI resolved to move these
  events to microtasks; PR whatwg/html#9775 is still open. That is where the data point goes, not
  a new issue or a crbug.

### The library's part (c)

`use-popover-popup.ts` reports a dismissal fact only from `toggle` (`onToggle` → `handleHidden`
→ `reportFact`). `onBeforeToggle` only begins the close (`flags.beginClose()`). The Dialog
reports its fact from `close`, and committing it unmounts the content, including the nested Root.
In Chromium that happens before the popover's `toggle` task runs, so the inner fact is lost. It
comes after the Dialog's when the Popover is controlled and stays mounted (dogfood 11 F12; the
nested Menu is the same). Since no spec order exists between those two events, the fix belongs in
the library. Two options for the architect:

1. Report the fact (or at least fix its order) at `beforetoggle` `newState: "closed"`. That event
   is synchronous, not cancelable for a hide, and ordered innermost-first by the spec in all
   three engines.
2. Keep `toggle` as the report, but when the popup element detaches or the Root unmounts between
   `beforetoggle:closed` and `toggle`, report the pending dismissal then. This is the same shape
   as the #159 `replayLostHide` path.

Option 1 alone makes "innermost first" hold everywhere. Option 2 alone fixes the lost fact but
keeps Chromium's outer-first order for a mounted nested Popover.

### Repro (parametrized page used for the matrix)

Query `?modal=1|0&dismiss=closedby|js&kind=auto|hint&remove=1|0`; click near the bottom-left
corner; read `window.log`. The minimal one-case version is in the upstream draft.

```html
<!doctype html>
<style>
  body { margin: 0; min-height: 100vh; }
  dialog { inset: 0; margin: auto; width: 300px; height: 200px; }
  [popover] { margin: 0; inset: auto; top: 10px; right: 10px; }
</style>
<dialog id="d"><p>Dialog</p><div id="p" popover="auto">Popover inside the dialog</div></dialog>
<script>
  const q = new URLSearchParams(location.search);
  const d = document.getElementById("d"), p = document.getElementById("p");
  p.popover = q.get("kind") ?? "auto";
  window.log = [];
  const at = (e) => `${e.type}@${e.currentTarget.id}${e.newState ? ":" + e.newState : ""}`;
  for (const t of ["beforetoggle", "toggle"]) p.addEventListener(t, (e) => log.push(at(e)));
  for (const t of ["cancel", "close", "beforetoggle", "toggle"]) d.addEventListener(t, (e) => log.push(at(e)));
  for (const t of ["pointerdown", "pointerup", "click"]) document.addEventListener(t, (e) => log.push(e.type), true);
  let raf = 0;
  const tick = () => { log.push("rAF" + ++raf); if (raf < 4) requestAnimationFrame(tick); };
  document.addEventListener("pointerup", () => requestAnimationFrame(tick), true);
  if (q.get("dismiss") !== "js") d.setAttribute("closedby", "any");
  else {
    d.setAttribute("closedby", "none");
    addEventListener("click", (e) => {
      const r = d.getBoundingClientRect();
      if (d.open && !(e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) d.requestClose();
    });
  }
  if (q.get("remove") === "1") d.addEventListener("close", () => { p.remove(); log.push("popover removed"); });
  q.get("modal") === "0" ? d.show() : d.showModal();
  p.showPopover();
</script>
```

## #302: Shift+Tab from the MultiSelect Trigger in WebKit

### Bisect

The parametrized page (below) adds the MultiSelect's traits to a plain popover invoker one at a
time, and removes them one at a time from the full set: `<label for>`, `role=combobox`,
`aria-expanded`, `aria-controls`, `aria-activedescendant`, `tabindex=-1` on the popover and on
the list, `role=listbox`/`option`, a scrolling list, anchor positioning, the capture `mousedown`
listener (`listenInvokerPresses`), the popover at the end of body, a later-task
`showPopover({source})`, a popover inserted only at open (two-step mount), and a `<span>` around
the invoker's text. Each trait was crossed with three ways of opening: script open plus `focus()`,
a native `popovertarget` click, and the library's way (click cancelled, then
`showPopover({ source })`). A fourth mode is a plain button with no popover at all.

Result in WebKit 27.2: **every** row that clicked the button stays on it on Shift+Tab, with no
focus events. That includes a plain `<button>` with no popover and none of the traits. Every row
that focused by script moves back to "Before". No trait matters. Chromium and Firefox move back
in every row. Forward Tab works everywhere.

The MultiSelect probe agrees. Opened by click: stuck. Opened by ArrowDown after `focus()`:
moves. Opened by click, then `blur()` + `focus()`: moves. Stripping `role`/`aria-*` or
`popovertarget` after a click: still stuck. The developer's "plain invoker works" probe
(`a1a946f7`) focused the invoker with `focus()`, which is why it passed.

### Cause

A click sets WebKit's sequential focus navigation starting point to the clicked node, the text or
`<span>` inside the button. `Document::focusNavigationStartingNode` uses that node because it is
inside the focused element. A backward search from inside the button finds the button itself
first (it precedes its descendants in tree order), so focus "moves" to where it already is. That is
[WebKit bug 316027](https://bugs.webkit.org/show_bug.cgi?id=316027), "Backwards focus navigation
is stuck when selection is towards start of focusable element", RESOLVED FIXED by
[327454@main](https://commits.webkit.org/327454@main) on 2026-11-20 (rdar://178464109). WebKit main's
`FocusController::findFocusableElementInDocumentOrderStartingWithFrame` now continues past the
focused element when the starting point is inside it, citing whatwg/html#12514. Playwright 1.64.1's
WebKit 27.2 build predates the fix. I did not verify which Safari release ships it.

Spec: the [sequential navigation steps](https://html.spec.whatwg.org/multipage/interaction.html#sequential-navigation-search-algorithm)
(step 2: use the starting point if it is inside the focused area), followed literally, give
WebKit's old result: the "DOM" mechanism takes the nearest focusable area before the starting
point in tree order, and that is the button itself. Blink and Gecko ignore the starting point
while something is focused.
[whatwg/html#12514](https://github.com/whatwg/html/issues/12514) (open, filed 2026-06-03) covers
this. The popover rules (the [focus navigation scope owner](https://html.spec.whatwg.org/multipage/interaction.html#focus-navigation-scope-owner)
being the popover trigger, the [flattened scope](https://html.spec.whatwg.org/multipage/interaction.html#flattened-tabindex-ordered-focus-navigation-scope)
placing the popover's content after the trigger) play no part. With a focusable-free popover, the
expected Shift+Tab target is the previous control in every engine.

### What to do in the repo

- Nothing to report. The developer's MultiSelect row in
  `packages/ui/src/internal/listbox-tab-stop.browser.test.tsx` should cite WebKit bug 316027
  instead of "the MultiSelect". The row should flip when Playwright's WebKit includes 327454@main.
  Any WebKit row that clicks a button (or its content) and then presses Shift+Tab will hit the same
  bug. Rows that open by keyboard or `focus()` avoid it.
- No library workaround is warranted: it affects every clicked button on the page, and the fix
  has landed.

### Repro

Minimal: in WebKit 27.2 (Playwright 1.64.1), click "Click me", press Shift+Tab, and focus stays
on "Click me". Chromium and Firefox focus "Before".

```html
<button>Before</button>
<button>Click me</button>
```

Parametrized bisect page (`?open=show|click|lib|none&f=<features>`; the runner clicks `#inv`
unless `open=show`, then presses Shift+Tab and reads `document.activeElement`):

```html
<!doctype html>
<style>
  body { margin: 0; padding: 20px; }
  [popover] { margin: 0; inset: auto; padding: 0; border: 1px solid; }
  .pos { position-area: block-end span-inline-end; position-try-fallbacks: flip-block; min-width: anchor-size(width); }
  .scroll { max-block-size: 4rem; overflow: auto; }
</style>
<div id="host"></div>
<script>
  const q = new URLSearchParams(location.search);
  const f = new Set((q.get("f") ?? "").split(",").filter(Boolean));
  const open = q.get("open") ?? "show";
  document.getElementById("host").innerHTML = `
    <button id="before">Before</button>
    ${f.has("label") ? '<label for="inv">People</label>' : ""}
    <button id="inv" type="button">${f.has("span") ? "<span>Choose</span>" : "Choose"}</button>
    <div id="p" popover="auto"><div id="list">${Array.from({ length: 10 }, (_, i) => `<div id="opt${i}">Option ${i}</div>`).join("")}</div></div>
    <button id="after">After</button>`;
  const inv = document.getElementById("inv"), p = document.getElementById("p"), list = document.getElementById("list");
  if (open === "click" || open === "lib") inv.setAttribute("popovertarget", "p");
  if (open === "none") p.removeAttribute("popover");
  if (f.has("combo")) inv.setAttribute("role", "combobox");
  if (f.has("ctl")) inv.setAttribute("aria-controls", "list");
  if (f.has("ptab")) p.tabIndex = -1;
  if (f.has("ltab")) list.tabIndex = -1;
  if (f.has("lrole")) { list.setAttribute("role", "listbox"); for (const o of list.children) o.setAttribute("role", "option"); }
  if (f.has("scroll")) list.classList.add("scroll");
  if (f.has("pos")) p.classList.add("pos");
  if (f.has("end")) document.body.append(p);
  const parent = p.parentNode, next = p.nextSibling;
  if (f.has("insert")) p.remove();
  if (f.has("md")) document.addEventListener("mousedown", (e) => {
    if (e.button === 0 && p.matches(":popover-open") && e.target.closest("button") === inv) e.preventDefault();
  }, true);
  p.addEventListener("toggle", (e) => {
    const shown = e.newState === "open";
    if (f.has("exp")) inv.setAttribute("aria-expanded", String(shown));
    if (f.has("ad")) shown ? inv.setAttribute("aria-activedescendant", "opt0") : inv.removeAttribute("aria-activedescendant");
  });
  if (open === "lib") inv.addEventListener("click", (e) => {
    e.preventDefault();
    if (p.matches(":popover-open")) return p.hidePopover();
    const show = () => { if (f.has("insert")) parent.insertBefore(p, next); p.showPopover({ source: inv }); };
    f.has("async") ? setTimeout(show, 0) : show();
  });
  if (open === "show") { p.showPopover({ source: inv }); inv.focus(); }
</script>
```

## #294

#294 (keep `interestfor` while disabled) is our workaround for Chromium #273, a bug in removing
and re-adding `interestfor`. #273's issue body is already the crbug draft, so #294 needs no
report of its own.
