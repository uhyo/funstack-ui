## What's Changed

Closed popups no longer start a page view transition when they mount (#257). This also fixes clicks lost in Firefox right after a Suspense reveal (#245).

### Behaviour changes

**Closed popups mount in two steps** (#257, #245).
- **Which popups:** a Dialog, AlertDialog, Drawer, Popover, HoverCard, Menu, Combobox or MultiSelect Popup with `transition` that is closed when it mounts on the client. For example, a row's AlertDialog in a table that a Suspense boundary reveals, or a Popover on a page that a navigation mounts.
- **What changed:** such a Popup now renders its element one synchronous commit after its mount, before paint. React starts no document view transition for it, so:
  - the page no longer cross-fades for nothing;
  - in Firefox, clicks made right after such a reveal are no longer lost. React ignores every event while it prepares a view transition.
- **The visible change:** the Popup's `ref` is `null` in the layout and mount effects of the component that renders it. Read it in handlers, or use a callback ref.
- **Unchanged:** Popups open at mount, hydrated Popups, JS-free mode, and Popups without `transition`. Every open and close after the mount behaves as before.
- **Cost:** one extra synchronous render and commit right after the mount, batched across the Popups of one commit. It matters only for very long lists of rows that each hold one.

### Fixes

- **AlertDialog:** the development warning for a missing Description now also fires for a Popup with `transition` (found in review of #257).

### Documentation

- **Transitions page:**
  - new section "Closed popups mount in two steps";
  - "Input during a view transition" now says React ignores every event while it prepares a view transition, clicks included, not only keystrokes.
- **Component pages:** the `transition` prop text on each covered component page describes the `ref` timing.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.7...0.1.0-beta.8
