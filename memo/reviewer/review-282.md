# Review: dev/282 (`onOpenChangeRequest`, #282), head 889d1c01

Verdict: **MERGE**. Acceptable with minor fixes. The fixes are two test gaps and one wording
contradiction, and each can land on master afterwards. No behaviour defect found.

## What was checked

- Code against every row of the 3.9.17 call table (`internal/overlay/use-overlay-root.ts`
  `send` and the `factOnly` branch of `requestClose`).
  - Requests go through `send`: Trigger, item, Close, key, hydration `"platform"`, hover-card
    timer, submenu `"dismiss"`, menubar supersede, Close / Form continuation.
  - The handler is never called on these paths: a fact (`notifyClosed`), a dropped open
    (`requestOpen` returns before `send`), a no-op (the `intended()` guard comes first), JS-free
    mode (`!isLibrary`).
  - A Close part's close that a dismissal overtook is not observed, because `intended()` is
    false by then.
- The nine owners all thread the prop: Popover, Menu, Combobox, MultiSelect, Dialog,
  AlertDialog and Drawer (through `useDialogRoot`), HoverCard, NavigationMenu.Item.
  - The mode selection includes the prop.
  - The action-naming allow-list names it.
  - All nine docs pages have the shared `openChangeRequestProp` row (9 calls).
  - Both anchors exist: `#request-handlers` and `#logging`.
- `handlerDetails` makes a new `createActionDetails(event, ownFields)`. The rest spread of the
  Proxy sees the own fields (`reason`, `returnValue`), and the virtual `event` is passed
  through, so the copy is complete. The `factOnly` path builds fresh details, which never get a
  `reject`, so no copy is needed there.
- Errors: both call sites go through `callUrgentHandler`, which sends a throw or a rejection to
  `reportError` and lets the request go on.
- Urgency: the handler is called before `dispatch` and is never passed to
  `useControllableAction`.

## Runs (detached worktree of origin/dev/282)

- jsdom (`jsdom` + `jsdom-isolated`): 174 files, 7867 passed, 1 skipped. This was after a ui
  build: `dist-*` checks need it.
- Browser, `FUNSTACK_BROWSERS=chromium,firefox`, `popover.browser.test.tsx` +
  `not-held.browser.test.tsx`: 4 files, 258 passed, 10 skipped. Exit 0.
- typecheck, lint (design refs, internal layers), format:check: clean.

## Mutations (jsdom, the nine owners' dirs; baseline 2878 passed)

| # | Mutation | Result |
| --- | --- | --- |
| M1 | remove the `send` call | killed (159) |
| M2 | remove the 3.9.14 `factOnly` call | killed (12: the "asked, then told" rows, every owner/part) |
| M3 | drop `onOpenChangeRequest` from mode selection | killed (17: library-mode, hydration, zero-wait rows) |
| M4 | no copy (`handlerDetails` returns `built`) | killed (30: `reject` leaks) |
| M5 | copy drops `event` | killed (51) |
| M6 | copy keeps only `reason` (drops `returnValue`) | killed (23) |
| M7 | handler used as the action when none (puts Root on the awaited path) | killed (66; zero-wait rows fail on every owner) |
| M8 | handler after `dispatch` | killed (45: order rows) |
| M9 | handler before the no-op / disabled guard in `requestOpen` | killed (143) |
| M10 | `factOnly` call moved after `hide(popup)` | **survived** |
| M11 | `send` call wrapped in `startTransition` | **survived** |
| M12 | bare call, no `callUrgentHandler` | killed (16: reportError rows) |

An earlier sweep ran M2, M3 and M7 together with the browser run, and the load made them fail
in the hundreds through timeouts. The counts above come from clean reruns.

## Findings

1. **Minor, test gap (M11).** No row proves that the handler runs outside any transition.
   Conventions decision 11 says "outside any transition". 3.9.17 says "A `setState` in the
   handler is an urgent update in each".
   - Wrapping the call in `startTransition` passes the whole suite.
   - The zero-wait rows prove that the Root's change is not held. They do not prove that the
     consumer's own update in the handler is not held, and that update is the logging use case
     (a counter, a toast).
   - Suggested row in `overlay-open-change-request-suite.tsx`: an unrelated action is pending,
     and the handler does `setCount(c => c + 1)`. The count renders before the unrelated action
     settles. Run it in `request-only` mode and with an action.
2. **Minor, test gap (M10).** For the 3.9.14 close, 3.9.17 says "asked, then told" and "before
   anything else the library does with it".
   - `overlay-open-change-request-suite.tsx` ("controlled, no action (3.9.14)") checks
     `order === ["request", "fact"]`, but the fact arrives later through `toggle` / `close`.
     Calling the handler after `hide()` therefore passes too.
   - A handler that reads the popup would see it already hidden.
   - Suggested fix: record `isOpen()` inside the handler and assert `true`.
3. **Minor, wording.** `design/conventions.md` 2.1, owners paragraph. "No form control gets a
   second prop for its value" became "No form control gets a fact handler for its value". That
   is false for OTPField, whose `onValueChange` is exactly that.
   - Suggested: "No form control gets a fact handler next to its value action", or keep
     "second prop" and exempt request handlers.
4. **Nit, wording.** `docs/vision.md` principle 3 now reads "`onFoo` reports a fact: a change
   that had already happened … or a request that was made". A request is not a change.
   - Suggested: "reports a fact: a change that had already happened … , or, as `onFooRequest`,
     that a request was made (observed, not decided)".
5. **Nit.** The 3.9.17 bullet "Where the request is made is not always an event" lists the
   mount effect, the Close continuation and the timers. It leaves out the layout effect of
   Combobox / MultiSelect `closeForReadOnly` (`internal/use-listbox-popup.ts`). That close is a
   request (`"dismiss"`) and is observed there.
6. **Nit, pre-existing.** These two texts say "any of them selects library mode" and then
   describe the awaited path. With `onOpenChangeRequest` alone (as with `defaultOpen` alone)
   the click is urgent, so they should not imply that every library-mode click is awaited.
   - NavigationMenu docs "How it works": "the Trigger's click is a request awaited in the Item's
     transition".
   - The dev advice in `internal/overlay/overlay-popup.tsx`, which also leaves out
     `onOpenChangeRequest` from its list of ways to select library mode. Harmless.
