# #380: `hidePopover()` inside the app's own action

Rule: overlay-open-state.md 3.9.3. History: design/CHANGELOG.md, 2027-01-02. Rows:
`packages/ui/src/internal/overlay/close-in-action.browser.test.tsx`.

Measured before the fix, in Chromium and Firefox (each cell the same in both), while the app's action was pending:

| Hidden by | Before the first `await` | After an `await` |
| --- | --- | --- |
| `hidePopover()` or an invoker's `.click()`; Popover, Menu, HoverCard, Combobox, MultiSelect, NavigationMenu, DatePicker | back at the `toggle`, `data-open` set; closed when the action ended | stays closed |
| The same, a controlled parent that adopts in a microtask (`async`) | stays closed: its update is outside the scope | stays closed |
| `close()`, `requestClose()`; Dialog, AlertDialog, Drawer | stays closed | stays closed |

With a parent that keeps `open={true}` it was shown during the action too, and after it.

- `setState` in a transition scope cannot be made urgent: react-dom's `requestUpdateLane` reads the scope first. Only an external store's
  change, `flushSync` and a write from another task or microtask are urgent there.
- Anything new that a fact writes with `setState` in the `beforetoggle` listener needs `writeUrgently` too, and that state must never
  be set during render: React drops a render-phase update while the same state has a held one. Rows that reopen during the action find this.
- Rows for the time between the hide and its `toggle` must run without `act`, which delays the renders (`leaveActEnvironment`).
- An open in the same task as the hide is dropped (3.9.18 item 5), in an action as elsewhere.
- WebKit runs locally as in `issue-333.md`.
- `popover-turns.test.tsx` takes over a minute alone; its random rows can pass their 60 s timeout on a busy machine, and
  the rows after them then fail too.
