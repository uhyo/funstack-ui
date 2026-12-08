# Review of #306 (dev/306, e9d9dada)

A lightDismiss dialog joins `internal/overlay/outside-press.ts`'s registry (`shown`, `outside`,
`dismiss` per entry), so the innermost-first nesting sort orders dialogs and popover parts
together. Verdict: **acceptable with minor fixes** (S1 is a one-line change plus doc text).

Ran in a worktree: build, typecheck, lint, all jsdom (185 files, 8207 pass), browser tests for
dialog, drawer, internal/overlay, popover, alert-dialog in Chromium and Firefox (46 files, 1763
pass). WebKit not run.

## Probes (Chromium + Firefox, temporary file, removed)

- P1, split composition: `<Popover.Root>` whose Trigger is inside a non-modal lightDismiss
  Dialog and whose Popup is outside the dialog's DOM; Popover open; press inside the Popover
  popup.
  - master: left, right, middle all close the Dialog (`close` / `contextmenu` / `pointerdown`).
  - dev/306: left closes the Dialog; right and middle keep it open. New inconsistency (S1).
- P3, modal lightDismiss Dialog inside a Popover, right click on the backdrop: Dialog closes
  (fact named by the contextmenu), Popover stays. Both engines. OK.
- P4, Popover in Dialog in Popover, right and middle outside all: three facts, Inner, Outer,
  Dialog; Dialog does not stay open. Both engines. OK.
- Portaled `Dialog.Popup` (DOM outside the Popover, React inside): not a reachable case. The
  dialog's own `show()` runs "hide all popovers until" its DOM popover ancestor and closes the
  Popover on open, so React-tree step out vs DOM-tree registry nesting cannot diverge there.
- Mutation: non-modal `outside: (event) => !event.composedPath().includes(dialog)` (the old
  notion) keeps every #306 row and the #292/fact-order rows green (Chromium, Firefox, jsdom).
  So declared change (3) is not needed for the fix.

## Findings

### Should-fix

S1. `packages/ui/src/dialog/dialog-dismiss.ts:215` (non-modal `outside: undefined`): the
right/middle notion of "inside" now counts a popup shown from a source inside the dialog
(registry `isWithin` through `source()`), but the dialog's left click does not
(`isOutside` = `dialog.contains(target)`, line 107; native `closedby="any"` likewise). P1:
left click inside such a popup closes the Dialog, a right click there does not. On master all
three buttons agreed. The same doc comment still says "Outside is the `click` light dismiss's
notion" (line 179), and conventions 3.9.17 says "outside is the `click`'s notion (... for a
non-modal one the registry's ...)": self-contradictory for this case. The CHANGELOG claim
"the same for every popup the library renders, which are DOM descendants of their Root" is
false when the Root wraps both a Trigger inside the dialog and a Popup outside it. Fix: give
the non-modal entry `outside: (event) => !event.composedPath().includes(dialog)` (the click's
notion, shadow-inclusive as before; review-291 F1 still covered) and drop declared change (3)
from the docs; the order still comes from `nestingDepth`, which is independent of `outside`.
Add a row for P1 (right and left agree).

### Nits

N1. `packages/ui/src/internal/overlay/outside-press.browser.test.tsx:479-481`: the inserted
sentence splits the original comment mid-thought and leaves a 130+ column line; reflow.
N2. `design/components/dialog.md` ~1383: unwrapped long line in the amended bullet.
N3. `dialog-close-kept.browser.test.tsx`: row 13 precedes row 12 in the file.
N4. The declared stopPropagation change (middle `pointerdown` stopped inside the page no longer
keeps the dialog open) has no row; one jsdom row would pin it, as for popover parts.

### Follow-up / notes

F1. Windows Firefox (`contextmenu` after release): not testable here. Reasoning: the Popover's
native light dismiss runs at `pointerup` as for a left click, which rows 1-8 show does not step
the Dialog out before a later event; the `contextmenu` then finds the Dialog open and dismisses
it. Likely fine; unverified.
F2. Registry nesting is DOM/source-based while step out (`layer-gate.ts` `closeNested`) is
React-tree based. No reachable divergence found (see portal probe), but a future popup type
that can be React-nested and DOM-separate without closing its container would reopen #306.

## Checked, no finding

- AlertDialog forces `lightDismiss: false` (alert-dialog-popup.tsx:81): never registers.
- Modal: backdrop test unchanged (`composedPath()[0]` at document); nested modal dialogs: the
  outer's test requires target === outer dialog. Popover in modal Dialog keeps order.
- `experimental_closedBy`: row 11 single report; listener still installed with native closedby.
- Left click and touch paths (`listenDialogDismiss`) untouched; row 10 (tap) passes.
- Lifetime: entry follows `toggle` (`dialog.open`), removed in cleanup (close, unmount,
  `<Activity>` hide, StrictMode double effect); `shown` filter covers the `toggle` lag;
  `dismiss` re-checks `dialog.open`. The #303 kept `close` listener reports the fact after
  unmount (rows 9 unmounting/keepMounted).
- Shadow DOM inside the dialog: flat-tree walk from `composedPath()[0]`; closed root ends at the
  host, inside. jsdom rows at outside-press.test.tsx:750 pass. Slotted content into a dialog in
  an open shadow root: `assignedSlot` path, inside (closed root: as before, outside).
