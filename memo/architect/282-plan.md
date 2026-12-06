# #282 implementation plan: `onOpenChangeRequest` on the nine overlay owners

Rules: conventions 2.1 ("Request handlers"), `design/overlay-open-state.md` 3.9.17 (the call
table is the test list), 3.9.11, 3.9.13, 3.9.14. Scope: the nine owners of conventions 2.1.
The other change and commit actions are a follow-up; do not add a general hook option for them
here.

## Code

1. `packages/ui/src/internal/overlay/use-overlay-root.ts`
   - Option `onOpenChangeRequest?: UrgentChangeHandler<boolean, Details>`; keep it in the
     `callbacks` latest-ref next to `onOpenChange`.
   - `send`: after `details(...)` builds the object and before `nextOpenGeneration()` /
     `onDispatch` / `dispatch`: `callUrgentHandler(onOpenChangeRequest, next, built)`. `built`
     has no `reject` at this point (the action's `Rejectable` is added in `callAction`); check
     that and keep it so.
   - `requestClose`, `factOnly` branch: build the details and call the handler inside the
     `isShown` check, before `recordCloseIntent` and `hide` (3.9.14 step 1; nothing when the
     popup is not shown).
   - `requestOpen`, `factOnly` branch: no call (the dropped open).
   - Mode: add `onOpenChangeRequest !== undefined` to `isLibraryNow`, and name the prop in the
     "mode changed after mount" message. The 3.9.13 warning condition stays
     `open !== undefined && onOpenChange === undefined`.
   - The handler must not reach `useControllableAction`: it is not an action and must not move
     the Root off the urgent path.
2. Roots that pass props to the hook: `popover/popover-root.tsx`, `menu/menu-root.tsx` (context
   and submenu Roots included), `combobox/combobox-root.tsx` + `combobox-root-types.ts`,
   `multi-select/multi-select-root.tsx`, `dialog/dialog-root.tsx`,
   `alert-dialog/alert-dialog-root.tsx`, `drawer/drawer-root.tsx`,
   `hover-card/hover-card-root.tsx`, `navigation-menu/navigation-menu-item.tsx`. Add the prop
   with TSDoc (one shared sentence: observes requests, never waits, cannot refuse, see
   `onOpenChange` for dismissals) and forward it. Check each Root for a second dispatch path
   that does not go through `send` (Dialog's own `requestClose` wrapper at `dialog-root.tsx`
   around line 192, Combobox's pick, Menu's `closeOnActivate`): every one must end in the
   hook's `requestOpen` / `requestClose`.
3. No new exported type. `UrgentChangeHandler` and the `<C>OpenChangeDetails` types exist.

## Tests

Shared suites first, so all nine owners get the rows: `src/__tests__/overlay-open-state-suite.tsx`
(harness: add an `onOpenChangeRequest` spy to the props it forwards),
`overlay-close-part-suite.tsx`, and the drivers.

| Row | Asserts |
| --- | --- |
| Uncontrolled, no action: Trigger open, Trigger close, Close part | handler called once each with `(true|false, { reason: "activate", event })`; `"reject" in details` is false |
| **Zero wait** (in the "not held by an unrelated pending action (#206)" block, `renderBusy`) | with the unrelated action pending and only `onOpenChangeRequest` passed (`mode: "urgent"`), a Trigger click shows the popup and a second click hides it before `unrelated` resolves; no `data-pending` anywhere; the handler was called for both |
| The same with an action | handler called in the click, before the action (call order), while the popup stays closed until `unrelated` resolves: the handler does not wait, the change does |
| Order with an action | handler, then `openChangeAction`, same `next`, same `event`, same `reason`; the action's details have `reject`, the handler's do not |
| `details.reject()` / a rejecting action / a controlled parent that does not adopt | handler was called once; the outcome is unchanged from today's rows |
| Controlled, no action, part close (the #256 block) | `onOpenChangeRequest(false)` then `onOpenChange(false, "activate")`, `details.event` identical (`toBe`), in one event; with an unrelated action pending, not held |
| Controlled, no action, open | handler not called; the existing dev warning still fires |
| Facts: Escape, light dismiss, focus leaving | handler not called; `onOpenChange` as today |
| Fact with `"activate"` (consumer's own invoker button; non-button Trigger pressed while open) | handler not called (browser suite where the existing rows live) |
| No-op (Trigger of an already intended value), disabled Trigger | not called |
| Hydration open (the "platform path" block) | called with `(true, { reason: "platform", event: undefined })` |
| Close part with its own `action` (`overlay-close-part-suite.tsx`) | not called in the click; called once when the part's action settles; not called if Escape closed the popup meanwhile |
| Handler throws / returns a rejecting promise | `reportError` once; the request proceeds (popup opens) |
| Mode | a Popover / Dialog / NavigationMenu.Item with only `onOpenChangeRequest` is library mode (content not mounted while closed); `open` + `onOpenChangeRequest` without `onOpenChange` still warns (3.9.13) |
| Per component, where the suite has no driver row | Menu: item activation close, submenu hover-out (`reason: "dismiss"`, a request); Combobox / MultiSelect: a pick's close, a key that opens; HoverCard: the delayed open (called when the timer fires, not at `pointerenter`); Dialog: `returnValue` in details for a Close with `value` and a `Dialog.Form` |
| Type guard, `src/__tests__/action-naming.test.ts` | `onOpenChangeRequest` in the own-handler key union, on exactly the nine Props types (plus the Combobox variants), each `UrgentChangeHandler<boolean, <C>OpenChangeDetails>`; update the file's header comment |

All of it is jsdom except the two "activate" fact rows, which extend existing browser rows.

## Docs and skill

- `packages/docs/src/pages/ActionPropsPage.tsx`, "Logging without waiting" (`#logging`): the
  request handler becomes the first item of "Where to log instead" (with the F5 numbers:
  1082 ms against 273 ms); the `on*` handler item is narrowed to dismissals; the `render`
  element item stays. Add a second code sample with a Menu. The `#handlers` section of the same
  page gets the request handler (what it hears, what it does not: outcome, veto).
- `packages/docs/src/pages/shared-props.ts`: the `openChangeAction` text ("Don't add it only to
  log") names `onOpenChangeRequest`; add one shared row for the new prop and use it in the
  props tables of the nine owners' pages (Popover, Menu, ContextMenu and Menubar where they
  list Root props, Combobox, MultiSelect, Dialog, AlertDialog, Drawer, HoverCard,
  NavigationMenu). Each page's table of which cause goes to which channel gets the handler
  where it lists requests.
- The mode rule on the Popover, Dialog, AlertDialog, Drawer and NavigationMenu pages: the prop
  selects library mode.
- `packages/ui/skills/funstack-ui-knowledge/SKILL.md`: "Requests and facts" bullet and rule 3
  ("Don't add an action prop only to log or track": use `onOpenChangeRequest` on an overlay).
- `packages/docs` Markdown edition follows from the pages; run the docs build and `pack:check`.
- `design/CHANGELOG.md`: an implementation entry (test rows, anything the plan got wrong).

## Follow-up, not in this change

- The other owners (`valueChangeAction`, `checkedChangeAction`, `pressedChangeAction`,
  `valueCommitAction`): the call point is
  `useControllableAction`'s `dispatch`, before the urgent-path branch and before the
  `stateless && action === undefined` return; parts that wrap the consumer's action pass the
  handler separately. Needs a GitHub issue.
- Reporting the dropped open (decision 5 of the changelog entry): only if someone asks.
