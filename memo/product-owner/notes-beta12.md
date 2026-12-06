## What's Changed

### Behaviour changes

- **Menu and Menubar report the cause of the closes the library performs.** `details.event` of `onOpenChange(false, { reason: "dismiss" })` is now the event that caused the close: the `focusout` for Tab or focus leaving, the `contextmenu` / `pointerdown` of a right- or middle-click outside, the `scroll` and `pointerup` of a context menu, the `keydown` / `pointermove` of a Menubar switch. It used to be the popup's `ToggleEvent`. A `ToggleEvent` now means the browser hid the menu (Escape, a press outside that moves no focus, a script, or a submenu closed with its parent). `reason` and the types are unchanged. This matches Combobox, MultiSelect and NavigationMenu, which already reported the cause.

### Fixes

- **Dialog, AlertDialog, Drawer:** a controlled dialog with `transition` that is re-opened right after the library closed it (before the browser's `close` event) no longer stays closed while `open` is `true`.
- **Dialog, AlertDialog, Drawer:** focus returns to the Trigger when the opener was removed, even if the browser moves focus to `<body>` between `close()` and the `close` event (#272).
- **Popover, HoverCard (`interestfor`, Chromium):** an inline `ref` on the Popup no longer stops the popup closing when interest is lost after a re-render (#271).
- **HoverCard (`experimental_interestFor`, Chromium):** an inline `ref` on the Trigger, or an `<Activity>` hiding the Trigger, no longer leaves the card open after the pointer leaves; the link keeps opening the card. A consumer's own `interestfor` on a Trigger without the flag is no longer removed (#274).
- **Popover:** a Popover opened by interest whose controlled parent refuses the close when its surroundings hide is still an interest open when it comes back: losing interest hides it, and the next hide of its surroundings closes it (#269).
- **NavigationMenu:** an Escape that closes a panel and returns focus outside the Item is reported once, to `onOpenChange`; it no longer also calls `openChangeAction(false)` (#276).
- **Nested popups:** a popup that closes when what is around it hides (Menu, Combobox, MultiSelect, HoverCard, a NavigationMenu panel, an interest-opened Popover) no longer flashes open when its container is shown again right after hiding (#277).

### Known limitation

- HoverCard with `experimental_interestFor` in Chromium: turning `disabled` on and off while the link has interest leaves the link unable to open the card, because of a Chromium bug (#273).

### Internal

- A large refactoring of the overlay internals (nested-popup registry, one hide helper, one `WhenHidden` value, gate-owned step-out state, Dialog aligned with Popover) and a listbox core shared by Combobox and MultiSelect, with new safety-net tests. No public API change apart from the behaviour change above (#270).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.11...0.1.0-beta.12
