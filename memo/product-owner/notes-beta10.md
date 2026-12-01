## What's Changed

One rule for popups whose surroundings hide (#259). Hiding what is around a popup is no longer a dismissal: the popup leaves the screen with its surroundings, stays open, and comes back when they return.

### Behaviour changes

**Containers the library closes** (#259).
- **Which popups:** a popup open inside a Popover, Menu, HoverCard or NavigationMenu panel.
- **Library closes covered:** a Close part or the Trigger from the keyboard, a controlled `open={false}`, an item's activation, Tab out of a menu, focus leaving a Combobox, lost interest.
- **Before:** the inner popup got `onOpenChange(false, { reason: "dismiss" })`.
- **Now:** it leaves the screen with its container, stays open in state, and is shown again, on top, at the container's next open. This is how it already worked inside a Dialog since beta.9.
- **Still reported:** what the browser does itself. Escape closes the innermost popup, and a press outside closes each popup it lands outside of.

**Menu submenus are the exception.**
- A menu that closes, for any cause, reports each open submenu closed exactly once. Before, the report was missing when `transition` had hidden the content first.
- The menu reopens at its first level.
- A menu that only steps out (its Dialog closed, its tab was switched away) keeps its submenus.

**Hidden content within an open container.**
- **Where:** a `keepMounted` Tabs panel switched away, an Accordion or Collapsible panel that closes, a `keepMounted="until-found"` Tabs panel, a Suspense fallback shown again, or an `<Activity>` of your own.
- **Before:** a popup open there stayed in the top layer, invisible, and took the next Escape. A modal Dialog kept the page inert.
- **Now:** the popup leaves the top layer with the content, and comes back when the content is shown again.
- **Focus:** a popup that comes back this way doesn't move focus. A modal Dialog is the exception and takes focus.

**JS-free mode:** a popup inside any of these is closed with it.

### Fixes

- **Dialog (Chromium):** re-opening a non-modal Dialog after a controlled parent refused its dismissal took focus off the field the user had clicked.
- **NavigationMenu:** a panel inside a `keepMounted` Drawer closed through state was reported as dismissed when the Drawer returned focus to its opener.
- **Accordion (Chromium):** a modal Dialog shown right after an Accordion panel opened had nothing to focus.

### Documentation

- **Popover page:** new section "Popups inside a popup".
- **Updated pages:** Menu, Tabs, Accordion and Collapsible.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.9...0.1.0-beta.10
