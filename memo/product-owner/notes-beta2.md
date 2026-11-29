## What's Changed

Fixes from the fourth dogfooding run (React Router 7 framework mode, SSR, strict CSP). No breaking changes: without the new option, server HTML is byte-identical to 0.1.0-beta.1.

### Features

- **Strict CSP without `style-src-attr 'unsafe-inline'`:** `<CSPProvider nonce={nonce} inlineStyles="after-hydration">` (#231).
  - No part renders a `style` attribute in the server HTML. That includes your own `style` prop, which is applied at hydration.
  - Constant styles (hidden inputs, popup placement, the OTP overlay) are covered before hydration by a stand-in stylesheet that the provider renders. It has a third `STYLE_SHA256` entry.
  - With a nonce, per-instance values (Slider, Progress, Meter, the Tabs indicator) are correct in the first paint, through hoisted `<style precedence>` rules.
  - Fixes the hydration-mismatch error that Firefox logged on every page load, since it empties a blocked `style` attribute.
  - Hash-based policies still get values only at hydration (follow-up #234).

### Fixes

- **Drawer swipe from links and buttons (#232):**
  - Chromium touch: a child element's implicit pointer capture no longer cancels the swipe.
  - Firefox mouse: a link's native drag no longer steals it.
  - A drag of 6 px or more on a link that doesn't swipe no longer follows the link. An element with `draggable="true"` keeps its own drag-and-drop.
- Dialog.Trigger's "no Popup" development warning no longer fires wrongly for a root rendered into an iframe.

### Documentation

- New guide: [React Router (framework mode)](https://ui.funstack.work/concepts/react-router). It covers `Form.Root` with `useFetcher`, `navigate()` promises in actions, `useTransitions`, revalidation timing, optimistic lists, progressive enhancement, and the CSP nonce (#233).
- CSP page:
  - fixed the claim that a blocked `style` attribute stays in the DOM, which is true in Chromium only;
  - added the Vite `csp-nonce` meta note.
- Drawer:
  - `inline-start` and `inline-end` sides in the starter stylesheet;
  - a recipe for a JavaScript-free navigation drawer that closes on client navigation.
- Combobox examples widen the popup in CSS instead of an inline `style`.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.1...0.1.0-beta.2
