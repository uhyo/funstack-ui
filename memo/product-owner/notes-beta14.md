## What's Changed

### Features

- **`EventLogProvider`** (`@funstack/ui/event-log`, also in the root entry): one app-level channel for logging and analytics. For Dialog, AlertDialog, Drawer, Popover, Menu, Combobox, MultiSelect, HoverCard and NavigationMenu it receives every open or close request and every dismissal as plain, serializable data: `{ kind, component, state, value, reason, scope }`. It is called synchronously and never makes a component wait for a pending action, so you no longer need an action prop just to log. No prop is added to any component. To label an instance, wrap it in an `id`-only `<EventLogProvider id="row:42">`; entries carry those ids in `scope`. Nested providers all receive the entry, innermost first. See [Event log](https://ui.funstack.work/concepts/event-log) (#288).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.13...0.1.0-beta.14
