# #284: dev error for a closed popup shown by an author `display`

Branch `dev/284`. Rule: conventions 9.5 (last bullet); changelog entry 2026-12-07.

- One hook, `internal/overlay/closed-display-check.ts` (`useClosedDisplayCheck(part)`), a callback ref.
  Wired into `usePopoverPopup` (setElement), `useDialogPopup` (libraryRef), `Tooltip.Popup`
  (merged ref), `Toast.Viewport` (region ref). Select has no popup element (native picker).
- Timing: attach (sync when connected, else a microtask: Toast's region attaches inside a portal
  host that is appended in an effect), then each popover `toggle` -> closed / dialog `close`.
- Exit transitions: Chromium reports `display: grid` at the close's `toggle` with an
  allow-discrete exit; Firefox `none`. Without waiting for `element.getAnimations()` the check
  false-positives (verified by mutating the wait away: the browser row fails in Chromium).
- jsdom computes `display` from inline style + stylesheets, and the popover/dialog shims keep
  the UA `display: none` for closed ones, so jsdom rows work. A React root on a document without
  a window (event-document.test.tsx) computes `""`: skipped.
- `placement-stub.ts` counted every `getComputedStyle` call for the popup; now counts reads of
  `positionArea` (the `side={null}` "never reads" rows broke otherwise).
- Tooltip "the only listener" row: listen to `close` only on a non-popover `<dialog>`, `toggle`
  only on a popover, so Tooltip's listener set is unchanged.
- WebKit cannot launch locally (missing host libraries); ran Chromium + Firefox.
- Loud full runs (`--silent=false`, Chromium + Firefox browser, all jsdom) after the change: the
  only hits were true positives. Toast's starter stylesheet (toast.md 10.4, playground
  `toast-demo.css`, `toast.browser.test.tsx`) had `display: flex` on `.toasts`; moved to
  `.toasts:popover-open`. Two jsdom focus rows display a closed popup on purpose: silenced.
