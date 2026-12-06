# #288 implementation plan: `EventLogProvider`, v1 (the nine overlay owners)

Rules: conventions 16 (16.2 the entry, 16.3 scope, 16.4 timing, 16.5 coverage), `testing.md`
10.1 "Event log" and "Action naming". Scope: the provider and the nine owners of an overlay's
`open`. No other component emits in this change.

## Code

1. **New** `packages/ui/src/internal/event-log-context.ts` (`"use client"`):
   ```ts
   interface EventLogNode {
     readonly parent: EventLogNode | null;
     readonly scope: readonly string[];              // frozen, one per provider
     readonly handler: { readonly current: ((entry: EventLogEntry) => void) | undefined };
   }
   export const EventLogContext = createContext<EventLogNode | null>(null);
   /** Calls every handler from `node` upwards, innermost first; builds the entry at the first one. */
   export function emitEventLog(node: EventLogNode | null, kind, component, state, value, reason): void
   ```
   `emitEventLog` returns at once for `null`; walks the chain; builds one entry object lazily
   (none when no node has a handler); calls each handler through `callUrgentHandler`'s rule
   (throw and rejected promise to `reportError`; reuse or generalise
   `internal/action/call-urgent-handler.ts`, do not copy it).
2. **New** `packages/ui/src/event-log/event-log-provider.tsx` (`"use client"`) and `index.ts`:
   `EventLogProvider`, `EventLogProviderProps`, `EventLogEntry`. The node is
   `useMemo(() => ({ parent, scope, handler }), [parent, id])` with
   `scope = id === undefined ? parentScope : Object.freeze([...parentScope, id])`; `handler` is
   the existing latest-ref hook (`useLatest`), so a new `onEvent` changes no context value.
   `EventLogEntry` also from `@funstack/ui/types` if the other public shared types are there.
3. **Packaging**: `tsdown.config.ts` entry `src/event-log/index.ts`; root `src/index.ts`
   export; `src/__tests__/directives.test.ts` lists (as for `csp/`); `package.json` exports are
   generated. Check `internal/` layering (`scripts/check-internal-layers.mjs`).
4. **Emit points**, both in `packages/ui/src/internal/overlay/use-overlay-root.ts`:
   - `send`: first statement after the details are built, before `nextOpenGeneration()`,
     `onDispatch` and `dispatch`: `emitEventLog(node, "request", name, "open", next, reason)`.
   - `notifyClosed`: immediately before `callUrgentHandler(onOpenChange, …)`:
     `emitEventLog(node, "fact", name, "open", false, reason)`.
   - Nothing in the `factOnly` branches of `requestOpen` (dropped) and `requestClose` (its hide
     arrives as a fact through `notifyClosed`): that is the "no double report".
   - `node = use(EventLogContext)` in the hook, kept in the latest-ref with the callbacks.
   - JS-free mode emits nothing: both functions already return early unless `isLibrary`.
5. **The component name**: a new hook option (`logName`, or derive from `part`:
   `"Popover.Root"` to `"Popover"`). It must be the imported namespace: `"AlertDialog"` and
   `"Drawer"` (their `namespace` in `useDialogRoot`), `"NavigationMenu"` for the Item, `"Menu"`
   for context and submenu Roots, `"MultiSelect"`, `"HoverCard"`. The hook's existing
   `component` option is the kebab transition name and is `"dialog"` for AlertDialog: do not
   use it.
6. Check each Root for a dispatch or a fact that bypasses `send` / `notifyClosed` (Dialog's own
   close wrapper in `dialog-root.tsx`, Combobox's and MultiSelect's second
   `useControllableAction` for `value`, which must **not** emit in v1).

## Tests

Provider (`event-log/event-log-provider.test.tsx`, jsdom):

| Row | Asserts |
| --- | --- |
| Entry shape | exactly the keys `kind`, `component`, `state`, `value`, `reason`, `scope`; `JSON.parse(JSON.stringify(entry))` equals it; no `event`, no element |
| Scope | no `id`: `[]`; nested `id`s: outermost first; an `id`-only provider between two handlers adds its id for both; the `scope` array is the same frozen object across two entries |
| Nested bubbling | three providers with handlers: all called once, innermost first, with the same entry object |
| No re-render | a new `onEvent` function on re-render does not re-render an owner below (render counter); a changed `id` does, and the next entry has the new scope |
| Errors | a throwing `onEvent` and one returning a rejected promise: `reportError` once each, the popup still opens, an outer handler is still called |
| Server | `renderToString` of a tree with a provider and a `defaultOpen` popover calls no handler |

Owners (shared suite `src/__tests__/overlay-open-state-suite.tsx` and its drivers, so all nine
get them; the harness gains an optional provider wrapper with a spy):

| Row | Asserts |
| --- | --- |
| Request entries | Trigger open, Trigger close, Close part: one entry each, `kind: "request"`, the owner's `component` name, `state: "open"`, `value`, `reason: "activate"` |
| Before the callback | with `openChangeAction`: the entry is logged before the action is called; with `onOpenChange`: before the handler |
| **Zero delay** (the "not held by an unrelated pending action (#206)" block) | under a provider, no action prop, unrelated action pending: a Trigger click shows the popup and a second hides it before the unrelated action settles; no `data-pending`; two entries |
| Same with an action | the entry is logged in the click; the popup waits as it does without a provider |
| Facts | Escape, light dismiss, focus leaving (per driver): one `"fact"` entry, `value: false`, `reason: "dismiss"`, with and without `onOpenChange` |
| **No double report** (the #256 block: controlled, no action) | a part's close: exactly one entry, `kind: "fact"`, `reason: "activate"`; an open requested there: no entry |
| Attempts | a rejecting action, `details.reject()`, a controlled parent that does not adopt: the request entry was logged once; nothing else |
| Overtaken close | a part's close awaited, then Escape: a request entry, then a fact entry |
| Dropped | Trigger of an already intended value, a disabled Trigger: no entry |
| Hydration open (the "platform path" block) | one request entry, `reason: "platform"` |
| Names | `AlertDialog`, `Drawer`, `NavigationMenu`, a context menu and a submenu (`"Menu"`), `MultiSelect`, `HoverCard` report the imported namespace |
| Not covered | a Combobox / MultiSelect value pick logs its close request and no `value` entry; a `Menu.Item` `action` logs nothing of its own |
| **No provider = no cost** | without a provider the suite's existing rows are unchanged (they already run so); `emitEventLog(null, …)` returns without building an entry (unit test of the function with a throwing getter or a spy on the builder); a JS-free Popover / Dialog under a provider stays JS-free and logs nothing |
| Type guard (`action-naming.test.ts`) | `EventLogProviderProps` in `PublicProps`; `onEvent` on the own-handler allow-list with its type |

All jsdom. One browser row is enough: a real light dismiss and a real `interestfor` /
HoverCard open under a provider log one entry each (extend an existing browser suite row).

## Docs and skill

- **New concept page** `packages/docs/src/pages/EventLogPage.tsx`, route
  `/concepts/event-log` (`App.tsx`, `navigation.ts`): what it is and is not (never decides,
  never delays; requests are attempts), the entry type with "ignore unknown kinds and fields",
  the table of 16.5 for overlays, scope with the per-row recipe (an `id`-only provider keyed by
  the row, usable from a Server Component), nested providers, what is not logged (JS-free mode,
  pure triggers, other components for now), a batching recipe (collect in a client function,
  flush with `navigator.sendBeacon`), the Server Function note with its cost, and a live
  example in `src/examples/` (a list with row menus and a log panel).
- `ActionPropsPage.tsx`, "Logging without waiting" (`#logging`): the event log becomes the
  first answer for overlays, with the F5 numbers; the other three stay for the components the
  log does not cover yet.
- `shared-props.ts`: the `openChangeAction` text ("Don't add it only to log") links to the new
  page.
- The Markdown edition needs a description for the new page (the build fails without one).
- `packages/ui/skills/funstack-ui-knowledge/SKILL.md`: rule 3 ("Don't add an action prop only
  to log or track": for an overlay, use `EventLogProvider`) and a line in the component list
  for the new subpath.
- `design/CHANGELOG.md`: an implementation entry. `design/internal-hooks.md`: the two new
  files in the module map (not added by the rules commit, because `check-design-refs` fails on
  a file that does not exist yet).
- `CLAUDE.md` needs no change (section 16 is inline in `conventions.md`).

## Later phases (not in this change)

The other state owners, under the two constraints of 16.5: no entry for pure triggers, the
commit and not the steps for Slider and NumberField, no `value` for typed text. The emit point
is `useControllableAction`'s `dispatch` (before the urgent-path branch) and
`call-urgent-handler.ts`'s callers. Each family is an amendment of 16.5. Toast (`onClose`, a
fact with no state) needs a decision on its `state` name first.
