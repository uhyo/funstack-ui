## What's Changed

Three small follow-ups from the dogfooding runs: dev messages split into errors and warnings, popups that stay open inside a container that opens, and the cause of a Firefox test flake.

### Behaviour changes

**Development messages have two levels** (#250).
- `console.error` is for misuse that breaks behaviour or accessibility: missing accessible names, wrong `render` elements, misplaced or missing parts, invalid values, mode switches after mount, API misuse, hydration hazards.
- `console.warn` is for advice, where the part still works as rendered. A test suite that fails on `console.error` no longer fails on these. Moved from `console.error` to `console.warn`:
  - `transition` has no effect in JS-free mode (Accordion.Item and Panel, Collapsible.Root and Panel, and the Dialog, AlertDialog, Drawer, Popover and NavigationMenu Popups), and `keepMounted={false}` cannot be honoured there;
  - Accordion.Item `defaultOpen` ignored in library mode;
  - the `id` of a control inside a Field.Root is ignored;
  - Select.Root `multiple` is ignored;
  - Slider.Root: `required` on the Field has no effect;
  - ToggleGroup.Root inside a Toolbar: `orientation`, `loop` and `experimental_focusGroup` are ignored;
  - Menu.Root `delay` / `closeDelay` on a top-level menu;
  - NumberField.Input `render` with `type="number"`;
  - a second Toast.Viewport for one manager, and `toast.update` with an unknown id;
  - inline-style value refusals under `CSPProvider` (the value is applied at hydration instead);
  - the Drawer swipe hint for a vertically scrolling element.

### Fixes

- **A popup open when its container opens stays open** (#247). A Combobox, MultiSelect, Menu, Popover, NavigationMenu item or hint HoverCard that is `defaultOpen` (or set open together with its container) inside a Dialog, AlertDialog, Drawer or Popover was hidden by the container's own show, and `onOpenChange(false, { reason: "dismiss" })` was called although the user did nothing. The library now shows the nested popup right after its container: both stay open and no callback is called.
  - This also covers a `keepMounted` Dialog reopened while a popup inside it is still open.
  - Focus: the nested popup is shown last, so its initial focus wins. A `defaultOpen` Menu inside a Dialog takes focus from the Dialog's `initialFocus` (and from AlertDialog's default Cancel).
  - Known remaining edge cases are tracked in #258.

### Notes

- **Lost clicks in Firefox right after a Suspense reveal** (#245, closed). react-dom 19.3 ignores every event while it prepares a view transition, clicks included, not only keystrokes. A part with `transition` mounted by a reveal (even a closed Dialog) starts such a transition. Tracked in #257 (docs) and #246 (upstream report).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.6...0.1.0-beta.7
