## What's Changed

### Behaviour changes

- **Popover, NavigationMenu: a right- or middle-click outside closes the popup in every engine.** Chromium used to leave them open. The close is reported as `onOpenChange(false, { reason: "dismiss" })` with the `contextmenu` / `pointerdown` as `details.event`, as Menu already did (Firefox used to report a `ToggleEvent`). A right-click on the Trigger, inside the popup, or (in Chromium) on an element whose `interestfor` names it leaves it open. Nested popups close innermost first (#281).
- **Popups opened by interest are anchored to the element that has interest.** An interest open (`interestfor`) now uses that element as its `source`, as the browser's own interest show does, instead of `Popover.Trigger`. The popup is positioned next to it and follows it in the Tab order. A Popover with no Trigger no longer opens centred. Menu is unaffected (#283).
- **Menu: a submenu opened or closed by hover reports the native `pointerenter` / `pointerleave` as `details.event`.** It used to be the `pointerover` / `pointerout` React builds its enter/leave events from. `Menu.SubmenuTrigger` and `Menu.Popup` now accept your own `onPointerEnter` / `onPointerLeave` (#286).

### Features

- **`Popover.experimental_InterestTrigger`** opens a Popover by interest (hover or focus, `interestfor`, Chromium only) from your own button or link, without reading the Popup's id. It has no click behaviour and no `disabled` prop; in Firefox and Safari it does nothing, so pair it with a `Popover.Trigger` (#283).

### Fixes

- **Combobox:** a controlled parent that answers a pick with a different value and sets its text in the same update (a "create new" option labelled differently from the name, such as `Create "Zed"`) keeps its text; it was wiped to `""` (#280).
- **Combobox:** the first pick with an async search no longer keeps the listbox shown and the value pending until the results for `""` load (#287).

### Docs

- New "create new option" recipe on the Combobox page; HoverCard Browser notes and a "Known engine bugs" table on the Experimental page; focus after an AlertDialog delete; close-and-reopen of a controlled Dialog; chip labels for values set from outside; a "Start here" order in the agent skill (#285).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.12...0.1.0-beta.13
