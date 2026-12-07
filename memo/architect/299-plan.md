# #299 implementation plan: the event log in JS-free mode, and the submenu docs

Rules: conventions 16.6 (new), 16.2 item 2, 16.3 (submenu bullet), 16.4, 16.5; 3.9.11,
3.9.16.6; `testing.md` 10.1 "Event log". No public type changes, no new prop, no new entry
field. The Roots concerned: `Popover.Root`, `Dialog.Root`, `AlertDialog.Root`, `Drawer.Root`,
`NavigationMenu.Item`, with none of `open`, `defaultOpen`, `openChangeAction`, `onOpenChange`.

## Code

1. `internal/overlay/use-overlay-root.ts`: one new function on the Popup channel
   (`OverlayRootPopupChannel`), for JS-free mode only, e.g.
   `logShown(shown: boolean, reason: ChangeReason): void`:
   `if (isLibrary) return; emitEventLog(callbacks.current.eventLog, "fact", logName, "open", shown, reason)`.
   It builds no details, calls no `onDispatch`, writes no state. `notifyClosed` and `send` keep
   returning early in JS-free mode. The node is read from `callbacks.current` at call time
   (16.6 item 7).
2. The "last logged" state lives with the Popup, per element: a ref reset to `false` in the
   callback ref when an element attaches. One helper (in `overlay-show.ts` or next to
   `reportFact`): `logIfChanged(shownNow, reason)` emits and stores only when `shownNow`
   differs from the ref.
3. `internal/overlay/use-popover-popup.ts` (Popover and `NavigationMenu.Popup`):
   - `onBeforeToggle`, close branch: drop the `isLibrary` gate on the
     `closedByPopoverTarget` intent record (the intent is consumed by `takeCloseIntent()` in
     `handleHidden`, which already runs in both modes). `onCommand` already records in both.
   - `onToggle`, JS-free branch (where `syncOpen` runs): after `syncOpen`,
     shown: `logIfChanged(true, "activate")`; hidden: the reason is the taken intent's
     (`handleHidden` takes it: return it, or log from inside `handleHidden` in the
     `!isLibrary` branch), else `"dismiss"`.
   - Mount: in the callback ref, after the listeners attach, JS-free only:
     `if (isPopoverOpen(element)) logIfChanged(true, "platform")`. In the ref (the commit), not
     a passive effect: a queued `toggle` could otherwise run first and log `"activate"`. The
     handlers are published by the insertion effect before refs attach, so the latest
     `eventLog` is readable there. StrictMode's second ref attach on the same element must not
     log again: keep the "last logged" in a `WeakMap<Element, boolean>` or do not reset it
     when the element is the same one.
   - Check the JS-free lost-interest hide in Chromium (`ToggleEvent.source` is the
     `interestfor` button): it must stay `"dismiss"` (`closedByPopoverTarget` is false for it;
     make sure `onCommand` records nothing for it).
   - `NavigationMenu.Item`'s `focusout` close calls `dismissShown` without a root in JS-free
     mode: no intent, so `"dismiss"`. Nothing to change.
4. `dialog/dialog-popup.tsx` (Dialog, AlertDialog, Drawer):
   - `handleClose`: before `if (!isLibrary) return;`, JS-free:
     `logIfChanged(element.open, intent?.reason ?? "dismiss")` when `!element.open`. The
     intents are already recorded in JS-free mode (`onCommand` close / request-close,
     `onSubmit` for `method="dialog"`).
   - Open: add a `toggle` listener to the list in the callback ref (the Trigger's own `toggle`
     listener for `data-open` is not the place: a dialog may have no Trigger or several).
     Handler, JS-free only, target-filtered: `if (element.open) logIfChanged(true, "activate")`.
     It logs opens only; the hide is the `close` event's.
   - Mount: as Popover, `if (element.open) logIfChanged(true, "platform")` in the callback ref.
   - `steppedOutCloses` is library-only; the JS-free hide of 3.9.16.6 (`jsFreeHide`) reaches
     `handleClose` with no intent: `"dismiss"`. Check it does.
5. A Close part with `action` in JS-free mode (`use-overlay-close.ts`, `installClick` true):
   find how it closes after the action settles (`options.close` in `popover-close.tsx` and the
   dialog Close parts; `requestClose` returns early when `!isLibrary`, so there is a JS-free
   branch somewhere or a gap). Whatever performs the hide must record
   `recordCloseIntent({ reason: "activate", event })` right before it, so the entry is
   `"activate"` (16.6 item 2). If such a Close does not close at all in JS-free mode today,
   stop and report: that is a separate bug, not part of this change.
6. `Dialog.Form` in JS-free mode: the `submit` intent is recorded already. A form whose submit
   the consumer cancels closes nothing, and the intent is cleared a task later (`clearLater`):
   confirm a later Escape is `"dismiss"`.
7. No change to: props types, `EventLogEntry`, `event-log-provider.tsx`, the Triggers,
   `renderOverlayContent`, mode selection. `action-naming.test.ts` stays as is.

## Tests

jsdom, in `__tests__/overlay-event-log-suite.tsx` (a new `describe("JS-free mode (#299)")`,
run for the five owners through their drivers; skip for Menu, Combobox, MultiSelect,
HoverCard). The popover and dialog shims must fire `toggle` / `close` with `source` where the
row needs it.

| Row | Asserts |
| --- | --- |
| Stays JS-free | under a provider, no open-state prop: `renderToString` has the content; after hydration `state.open` is `false`, no `data-pending`, the Trigger keeps its native invoker attributes |
| Open | a Trigger open: exactly one entry, `{ kind: "fact", state: "open", value: true, reason: "activate" }`, the component's name, the scope; **no** `"request"` |
| Close by a part | Close part, Trigger pressed again (popover), `Dialog.Form` / `method="dialog"`, AlertDialog Cancel and Action, Drawer Close: one fact, `false`, `"activate"` |
| Close with `action` | a Close part with `action`: one fact, `false`, `"activate"`, after the action settled |
| Dismissal | Escape / light dismiss (shim), a script `hidePopover()` / `close()`: one fact, `false`, `"dismiss"` |
| Consumer's invoker | a `popovertarget` button and a `commandfor` button of the test's: open `"activate"`, close `"activate"` |
| Found open at mount | server HTML, open the popup natively before `hydrateRoot`: one fact `true` `"platform"`; the queued `toggle` adds none; the later close is one `false` fact. Under StrictMode: still one |
| Before hydration | open and close before `hydrateRoot`: no entry |
| Once per change | a hide and a show in one task (one merged `toggle`): no entry; two `toggle`s for one state: one entry |
| Nested | a JS-free Popover inside a JS-free Popover (and inside a JS-free Dialog), each in its own `id` provider: the inner one's events log only the inner scope; closing the outer logs the inner close first (popover in popover) |
| Hidden with its layer | a JS-free Popover inside a library Popover that closes (3.9.16.6): one `"dismiss"` fact for the inner |
| No provider | no entry object built (the existing spy row), behaviour unchanged |
| Cleanup | unmount while open: no entry; `removeEventListener` called for each listener the ref added (spy on the element); a provider whose `id` changes: the next entry has the new scope and no listener was re-attached |
| Entry shape | the provider test's key list still holds for a JS-free entry (no new key) |

Browser (`event-log/event-log.browser.test.tsx`, all three engines; these are the gestures
jsdom cannot perform):

| Row | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| JS-free Popover: Trigger click opens (`true`, `"activate"`), Trigger click closes (`false`, `"activate"`: `ToggleEvent.source`) | yes | yes | yes |
| JS-free Popover: real Escape and real light dismiss are `"dismiss"` | yes | yes | yes |
| JS-free Dialog and AlertDialog: `command` open, Close (`"activate"`), Escape (`"dismiss"`), backdrop light dismiss where `closedby` applies | yes | yes | yes |
| JS-free NavigationMenu: opening a second Item logs the first's `"dismiss"` close and the second's open; assert the set and each Item's own order, not the order across Items | yes | yes | yes |
| JS-free Popover with `Popover.InterestTrigger`: interest open `"activate"`, lost interest `"dismiss"` | yes (`interestfor`) | assert the documented degraded behaviour (branch on `engine.ts`) | same |
| A dialog's close and the close of a popover inside it: both logged, order not asserted | yes | yes | yes |
| Hydration: popup opened by a real click on server HTML before `hydrateRoot`: one `"platform"` fact | yes | yes | yes |

Mutations to try before handing over: removing the "last logged" guard (the hydration row
must fail with two entries), reading `newState` instead of the DOM (the merged-toggle row),
restoring the `isLibrary` gate on the `popovertarget` intent (the Trigger-close browser row).

## Docs and skill

- `packages/docs/src/pages/EventLogPage.tsx`:
  - "What is logged": the table gains the JS-free row (facts with `true` and `false`); the
    "A component in JS-free mode" item of the not-logged list is replaced by a positive
    paragraph: the five components by name, logged after hydration as facts, still JS-free,
    content still in the server HTML; opens are facts there and requests in library mode, so
    count opens with `value === true`; the reason table of 16.6; nothing before hydration, and
    the one `"platform"` open for a popup open at hydration. Remove the `defaultOpen={false}`
    and `ref` workarounds.
  - The page `description` ("Every open request and every close fact") and the `kind` comment
    in the entry type shown on the page: mention the JS-free open fact.
  - "Scope" (the "Two menus in one scope" sentence, line 220): add the submenu sentence and
    the example of conventions 16.3 (F6).
  - If `EventLogRows` or another example on the page shows a JS-free overlay, check its log
    panel text.
- `packages/docs/src/pages/MenuPage.tsx`, the submenu section (near "A submenu is a nested
  Root"): one sentence with a link to `/concepts/event-log`: a submenu's entries equal its
  parent's; wrap the submenu Root in `<EventLogProvider id="…">` to tell them apart.
- `BrowserOwnedStatePage` ("JS-free mode"), and the Popover, Dialog, AlertDialog, Drawer and
  NavigationMenu pages wherever they say a JS-free Root cannot be logged or point to a
  `toggle` listener on a `ref` for logging: point to the event log. Grep for "JS-free" next to
  "log" and for `defaultOpen={false}`.
- `ActionPropsPage.tsx` "Logging without waiting": drop any "not in JS-free mode" caveat.
- `packages/ui/skills/funstack-ui-knowledge/SKILL.md`, the `EventLogProvider` line (121):
  replace "No entry … for a component in JS-free mode (before or after hydration)" with: a
  JS-free Popover, Dialog, AlertDialog, Drawer or NavigationMenu Item logs its opens and closes
  as facts after hydration (`value: true` / `false`, no requests) and stays JS-free; nothing
  before hydration; a submenu is told apart with an `id`-only provider around its `Menu.Root`.
  Item 3 (line 61) says "every open/close request and every dismissal": add the JS-free facts
  in a few words. Item 21 (no-JS) if it names the trade-off with analytics.
- JSDoc: `EventLogEntry.kind` in `event-log-provider.tsx` or `internal/action/event-log.ts`
  (a fact is also what the browser did to a JS-free popup), and the Root JSDoc paragraphs on
  JS-free mode in `popover-root.tsx`, `dialog-root.tsx`, `navigation-menu-item.tsx` if they
  say nothing is reported.
- `design/CHANGELOG.md`: an implementation entry (tests, mutations, anything found in step 5).
  `design/internal-hooks.md`: the `use-overlay-root.ts` and `event-log.ts` lines of the module
  map mention the JS-free emit point.

## Not in this change

Requests in JS-free mode, entries before hydration, a `submenu` or depth field, any change to
library-mode entries, Tooltip and Toast.
