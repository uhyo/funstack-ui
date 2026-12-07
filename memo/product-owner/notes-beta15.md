## What's Changed

### Breaking Changes

- **Combobox, MultiSelect: `tabIndex` is no longer accepted on `List` and `Popup`.** The library now renders `tabindex="-1"` on them itself (see Fixes), so passing `tabIndex` there is a type error. Remove it; a scrolling wrapper of your own inside the Popup still needs `tabIndex={-1}` (#296).

### Behaviour changes

- **Dialog, Drawer: a right- or middle-click outside a `lightDismiss` dialog closes it in every engine.** Firefox and WebKit already did this natively with `closedby="any"`; Chromium left it open. The close is reported as `onOpenChange(false, { reason: "dismiss" })` with the `contextmenu` / middle-button `pointerdown` as `details.event`, as Popover's is. Popups inside the dialog close first. On Windows, where `contextmenu` fires at the release, a right-drag that starts inside a non-modal dialog and ends outside closes it. AlertDialog is unchanged (#292).

### Features

- **Development error for a closed popup kept visible by an author `display`.** A Popup (Popover, Menu, Combobox, MultiSelect, HoverCard, NavigationMenu, Dialog, AlertDialog, Drawer, Tooltip, `Toast.Viewport`) that is closed but displayed because a class or `style` sets `display` now logs one `console.error` per part and cause, naming the fix (`.popup:popover-open { display: … }`, `:open` for a dialog). Exit animations are waited for. Nothing ships in production builds (#284, #298).
- **Development hint for an unsized `Tabs.Indicator`.** An absolutely positioned Indicator with zero width or height (no `anchor()` / `anchor-size()`) logs a `console.warn` with the anchor fix (#298).

### Fixes

- **Combobox, MultiSelect: Tab out of a long, scrolling listbox.** Tab from the input used to stop on the scrolling list (browsers make a scroller a Tab stop) and the listbox stayed open. Tab and Shift+Tab now move to the next or previous field and close it, reported as `"dismiss"` with the `focusout`. Focus leaving content of your own inside the Popup closes it the same way; your `onFocus` / `onBlur` on the Popup still run. axe's `scrollable-region-focusable` no longer fires (#296).
- **Dialog:** a right- or middle-click inside a shadow root inside a non-modal dialog no longer counts as outside (#292).

### Docs

- Toast's starter CSS no longer shows the empty toast region: use `.toasts:popover-open { display: flex }` (#284).
- Event log: what gets no entry (an `open` your app sets, JS-free overlays, Tooltip, Toast); the plugin-rsc "inconsistently optimized" warning under FUNSTACK Static is explained; the Combobox tags example uses id values; the agent skill starts with a "Top rules" list (#297).
- Tooltip with `experimental_interestFor` has the same Chromium `disabled` bug as HoverCard; documented in Browser notes and Known engine bugs (#289).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.14...0.1.0-beta.15
