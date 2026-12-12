# #311: a library dialog hides the popover parts before its show (plan for the developer)

Rules: conventions 3.9.2.4 (new), 3.9.2.1 (table row), 3.9.2.3, 3.9.16.2, 3.9.16.2.2;
`dialog.md` 2.1, 2.5, 2.6, 6.2. Changelog "2026-12-12, #311" (test plan H1 to H11, mutations).
Probe: `memo/architect/probes-311/` (plain DOM, Chromium and Firefox; WebKit cannot start
here): `hidePopover()` then `showModal()` / `show()` gives one `beforetoggle` and one `toggle`
per popover, focus back on the opener of the popover after the dialog's close (platform alone:
`<body>`); a dialog inside popover A keeps A and hides B that is nested in A by `source`.

## Decision

Always (no engine gate), pre-hide with plain `hidePopover()`, set computed by an ancestor walk
(DOM containment + each part's `source`), a foreign popover on the walk stops it. No net for a
consumer `<dialog>` or the JS-free `show-modal` command (documented gap, pinned by H8 / H9).

## Changes

1. New `internal/overlay/dialog-show-hides.ts` (directive-free DOM helper, next to
   `running-hides.ts`; add its line to the listing in `design/internal-hooks.md` in the same
   commit, `check-design-refs` fails on a file named before it exists):
   - `registerPopoverPart(element, source: () => Element | null): () => void`: a module `Map`.
   - `hidePopoversForDialogShow(dialog: HTMLDialogElement): void`:
     - `listed(el)`: `isPopoverOpen(el)` and `el.popover` is `"auto"` or `"hint"` (the IDL
       value: where `hint` is unsupported it reads `"manual"`, which a dialog never hides).
     - walk: `kept = new Set`, `queue = [dialog.parentElement]`. For each start node: go up to
       the nearest inclusive ancestor that is `listed` (skip shown `manual` popovers and go
       on). None: next. Not registered: return, hiding nothing. Already kept: next. Else add
       to `kept`, push its `parentElement` and its `source()` (when not null and connected).
     - then for each registered element that is connected, `listed` and not kept: if still
       `isPopoverOpen`, `element.hidePopover()`. Iterate over a copy (handlers run inside).
     - plain call: no `libraryHide` marker, no `hideLayer`, no step-out walk.
2. `use-popover-popup.ts`: register in `setElement` (the ref callback) with
   `() => shownSource.current`, unregister in its cleanup. Both modes.
3. `dialog-popup.tsx` `openDialog`: after the `popoverHideRunning()` hold and before
   `flags.takeQuiet()` / `showWithFocus`, call `hidePopoversForDialogShow(element)`. Check
   after it that the element is still connected and not open (a handler ran); if not, return
   as the existing code does for a show that cannot be made. `popoverHideRunning()` is false
   after the calls (the parts are hidden when `hidePopover()` returns), so no second hold.
4. `dialog-trigger.tsx` (the JS-free non-modal `dialog.show()`): the same call right before.
5. Tests: changelog table. R6 loses its `dialogShowFiresPopoverEvents` branches; the flag
   stays for H8 / H9. Update `memo/developer/cross-engine.md` (developer's file).
6. Docs site: Dialog page (focus return after a dialog opened over a popover; the JS-free
   modal note for Safari), and wherever "dialog opens: popovers close" is described.

## Things to watch

- The hide runs in a layout effect: fact handlers run inside the commit (as today in Chromium
  and Firefox for the platform's hide). No `flushSync`.
- A Dialog inside a `keepMounted` Popover that is closed is not shown at all (layer gate), so
  the walk never starts from a hidden layer.
- `hidePopover()` returns focus to the part's previous element, which may be a Trigger with a
  Tooltip (focus opens it): the dialog takes focus right after, so the Tooltip's open delay
  is cancelled. If a row shows a flash, report it.
- Quiet re-open of a refused non-modal Dialog: the pre-hide may move focus to a part's Trigger
  (accepted, 3.9.2.4 table).
