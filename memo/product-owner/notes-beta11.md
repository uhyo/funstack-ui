## What's Changed

Follow-ups from dogfood run 9: one rule for which popups come back when what is around them hides, plus docs fixes.

### Behaviour changes

**One rule for popups whose surroundings hide** (#263).
- **When it applies:** what is around an open popup hides, for example:
  - the Dialog, Drawer, Popover or HoverCard it is in closes;
  - an Accordion or Collapsible panel closes;
  - a tab is switched away;
  - a Suspense fallback is shown again;
  - an `<Activity>` hides it (Next.js `cacheComponents` does this on navigation).
- **The test:** would the popup still be open if the user had only moved focus and the pointer away from it?
  - **Yes, so it comes back:** Popover (opened by a click), Dialog, AlertDialog, Drawer. They leave the screen with their surroundings and come back, unchanged from beta.10.
  - **No, so it now closes:** Menu (including context menus, Menubar menus and submenus), Combobox and MultiSelect listboxes, a NavigationMenu panel, HoverCard, and a Popover opened by interest (`interestfor`). It closes with `onOpenChange(false, { reason: "dismiss" })`, once, and is still closed when its surroundings come back. Before, it came back open with focus on `<body>`, where its keys did nothing.
- **Controlled popups:** a parent that keeps `open` refuses the close. The popup is then shown again with its surroundings, without moving focus.
- **Combobox:** the typed text is left as it is.
- **Timing:** when the library closes a container, this `onOpenChange` runs inside React's commit. Set state directly there, and don't call `flushSync`.
- **Also new:** one of these popups, controlled, inside a container without `keepMounted` is now told when the container's close unmounts it. Before, it reopened with the container.
- **Docs:** the Popover page has a new "Which popups come back" section with the full table.

### Documentation

- **Nested popups shown before the user's first interaction close together on one Escape** (#260). Browsers group the close watchers of popups and modal dialogs shown before any user activation, so one Escape (or the Android back gesture) closes them all. For example, two `defaultOpen` popups open at hydration. This is the platform's anti-abuse rule, and the library doesn't override it. Popups shown after an interaction still close one layer per Escape. Documented under "One Escape closes one layer".
- **`Dialog.Form`** (#261): throwing in the action doesn't keep the dialog open by itself. The error goes to the nearest Error Boundary, which in Next.js can replace the whole page. To keep the dialog open with a message, return the error (`useActionState` with `Form.Root error` and `Form.Error`). Fixed on the Dialog, AlertDialog and Field pages and in the skill.
- **Action props wait** (#262): every `*ChangeAction` / `valueCommitAction` row now says that an action prop, even a synchronous one, makes the change wait for every pending action. A new section, "Logging without waiting", on the action props page.
- **Also from #261:**
  - The callback order of nested closes.
  - The skill: a Popup's `ref` is `null` in mount effects only with `transition`.
  - Context menus inside lists.
  - A Drawer swipe with a popup open inside it.
  - Never put `display` on a Popup's class: use `:popover-open` / `:open` instead.
  - A Menu recipe for a radio submenu that is a command (`closeOnActivate`).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.10...0.1.0-beta.11
