# #257: two-step mount of a closed Popup (developer notes)

Branch `dev/257`, from `design/257` (053b44fa). The user chose option 1 (two-step mount),
2026-12-01.

## What was built

- `useTwoStepMount(root, isLibrary, transition)` in `internal/overlay/overlay-popup.tsx`.
  `useState` initialiser: rendered at once unless library mode, `transition !== undefined`,
  closed (optimistic and deferred `false`) and not hydrating (`useHydratedMount()` read in the
  initialiser). A mount layout effect sets the state (sync lane, so react-dom starts no view
  transition for the commit that places the boundary). An open seen in render while in step
  one ends it in render (`setState` during render, sticky).
- Each of the six Popup implementations (`useDialogPopup` for Dialog / AlertDialog / Drawer,
  Popover, HoverCard, Menu, Combobox, MultiSelect) calls it and returns `null` instead of the
  boundary while it is `false`. All other hooks run unchanged in step one; they already cope
  with `popupRef.current === null` (mount reconciliation reads `null` and does nothing: fine,
  a client mount has nothing to reconcile; the apply effect waits for the element).
- `popupsInStepOne: RefObject<number>` on `OverlayRootRefs` (`useOverlayRoot`); the Popup
  counts itself in an insertion effect while in step one. Read by Dialog.Trigger's
  "no Popup is rendered" check and by Menu.ContextTrigger's "no mounted Menu.Popup" warning.

## Findings

- Insertion effects of a subtree under a hidden `<Activity>` do run (the ContextTrigger row
  relies on it), but in the very first commit the hidden subtree is not rendered yet at all
  (deferred to the Offscreen lane), so a Trigger whose Popup sits in a hidden Activity warned
  before #257 too. The jsdom row mounts the Trigger later instead.
- Under Testing Library's `render`, a callback ref on a two-step Popup is called once.
  StrictMode: one element.
- Old code + Firefox, the #245 row (real `mouse.click` bursts around a Suspense reveal of a
  closed `AlertDialog.Popup transition="fade"`, 40 tries): `expected 158 to be 160` (2 trusted
  clicks never reached `onClick`). With the two-step mount: all handled, 0 view transitions.
  Checked by forcing `useTwoStepMount` to return `true` (= old behaviour) locally.

## Release note (draft)

**Closed popups no longer start a page view transition when they mount (#257, #245).** A
`Dialog`, `AlertDialog`, `Drawer`, `Popover`, `HoverCard`, `Menu`, `Combobox` or `MultiSelect`
Popup with `transition` that is closed when it mounts on the client (a row's AlertDialog in a
table a Suspense boundary reveals, a Popover on a page a navigation mounts, a nested Dialog in
another's content) now renders its element one synchronous commit after its mount, before
paint. React starts no document view transition for it, so the page no longer cross-fades and,
in Firefox, clicks made right after such a reveal are no longer lost (React drops every event
while it prepares a view transition). One visible change: the Popup's `ref` is `null` in the
layout and mount effects of the component that renders it; read it in handlers or use a
callback ref. Popups open at mount, hydrated Popups and JS-free mode are unchanged. Each such Popup costs one extra synchronous render and commit right after its mount
(batched across the Popups of one commit), which matters only for very long lists of rows that
each hold one.

## The two forced-transition rows (architect's open question)

Forcing harness: `scratchpad force.py` style edit (default `transition` param =
`globalThis.__forceTransition`, set to `"fade"` in `vitest.browser.setup.ts`); "old behaviour"
= `useTwoStepMount`'s initialiser forced to `true`. Never committed.

- Combobox label rows: all 11 fail both ways. `user.clear()` opens the popup with a view
  transition, "Ja" is typed during its preparation: `onInputValueChange` sees only `""`.
  Conventions 5.1 item 3.
- HoverCard "disabled removes interestfor": flaky both ways (2/4 file runs old behaviour).
  `document.__reactViewTransition` is set at the `rerender`; attribute gone after it finishes.
- Full forced Chromium runs: 158 (two-step) vs 261 (old) failures; the 5 two-step-only rows
  did not reproduce on reruns.
