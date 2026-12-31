# The two gaps left from trial 13: a proposal

Architect notes, 2026-12-31. Input: `memo/product-owner/dogfood-13-a-depot.md` rows 23 and 30,
`dogfood-12-friction.md` finding 21. Nothing here is decided; `design/` is unchanged.

Prototype: branch `dev/gaps`, two switches in the code (`GAPS_VISITED` in
`packages/ui/src/tabs/tabs-panel.tsx`, `GAPS_MENU` in `packages/ui/src/menu/menu-item.tsx`) and
two measurement files, `zz-gaps-tabs.browser.test.tsx` and `zz-gaps-menu.browser.test.tsx`.
Both were run in Chromium and Firefox, in a real root without `act`; the engines agreed in every
value. WebKit was not run. The menu file ends in a deliberately failing assertion that prints
its measurements. Existing tests were not updated: with both switches on, 36 jsdom rows fail
(Tabs 3, Menu and the shared trigger rows about 26, and 7 in three sweep files that I did not
attribute). The browser suites were not run.

## Gap 1: unsaved text is lost when the user switches tabs

### What is lost today

`Tabs.Panel` renders nothing while its tab is not selected. A TextField commits on blur, so text
that was typed and is valid is saved by the click on the other tab. What is lost is what a
commit left behind: a draft the action refused (`keepDraft`, `data-unsaved`), an invalid draft,
the pending mark of a save that is still running, and everything the library does not know
about: text in a plain `<input>`, a component's own `useState`, scroll position.

### Options

| | What the developer writes | What is kept | Main cost |
| --- | --- | --- | --- |
| (a) A panel that was shown stays mounted, hidden (`<Activity>`) | nothing | everything in a visited panel | a visited panel's DOM and state stay in memory; hidden form controls count (below) |
| (b) Keep only panels that hold unsaved input | nothing | only what the library can see | "sometimes kept": a plain input or local state next to a clean TextField is lost, next to a dirty one it is kept |
| (c) A development warning | `keepMounted` after reading it | nothing by default | the default stays wrong |
| (d) Today, with the prop | `keepMounted` | nothing by default | the trial's finding |

### Recommendation: (a)

A panel is not rendered until its tab is first selected, and from then on it stays mounted
inside `<Activity mode="hidden">` while another tab is selected. `keepMounted={false}` is
today's behaviour, `keepMounted` (true) still pre-renders every panel, `"until-found"` is
unchanged.

Measured (both engines), switching away from a panel and back:

| | Kept (prototype) | `keepMounted={false}` (today) |
| --- | --- | --- |
| Refused TextField draft and `data-unsaved` | kept | saved text again, no mark |
| Text in a plain `<input>` | kept | empty |
| A component's own state | kept | new |
| Effects in the panel | stopped while hidden, run again on return | the same (unmount, mount) |
| A form around the Tabs, submitted from tab B | blocked: a hidden `required` field of tab A is empty, and nothing is shown | submitted without the fields of tab A |

The points of the brief:

- **Effects and subscriptions**: `<Activity>` runs their cleanup when the panel hides and
  runs them again when it shows, so a hidden panel has no timers and no subscriptions. An
  effect that fetches therefore fetches again on return, while the old content is on screen.
- **Memory**: grows with the number of tabs the user visited, not with the number of tabs.
  A panel with a large table is the case for `keepMounted={false}`.
- **Suspense and stale data**: a hidden panel shows on return what it showed when it was
  left. Data from a cache outside the panel is as fresh as the cache, as today. React renders
  hidden content at low priority, so a hidden panel that suspends shows no fallback.
- **Find in page**: `display: none`, so not found, as with an unmounted panel.
  `"until-found"` stays the mode for that.
- **A hidden form's validity and `FormData`**: the last row of the table. Both columns are
  wrong for a form that spans tabs: today the fields of the other tabs are silently missing
  from the submission; kept, they are submitted, but an invalid one blocks the submit and the
  browser cannot show why. Proposed with (a), not prototyped: an `invalid` event from a
  control in a hidden panel selects that panel's tab (`reason: "platform"`), so the Field
  shows its error. Fields of a tab that was never visited are still missing; a form over tabs
  wants `keepMounted` on every panel, as now.
- **Ids and focus**: a hidden panel keeps its ids; nothing in it can take focus. The Tab's
  `aria-controls` already handles a mounted hidden panel (the `keepMounted` path).
- **View transitions**: unchanged for a first visit (a mount in the Root's transition). A
  return is an `<Activity>` reveal, which the `keepMounted` path already animates.
- **Server rendering**: only the selected panel is in the HTML, as today.
- **Tabs that are routes**: the app renders the route's content in one panel (or renders only
  the active one), so there is nothing for the library to keep; unchanged. An app that does
  render every route panel gets what it gets with `keepMounted` today.

What an app developer notices (breaking): state in a panel survives a tab switch, so code that
relied on a remount to reset a form or refetch (a mount effect is fine, a `useState`
initialiser is not) changes. Effects still run on every visit. Three existing rows pin "the old
panel is gone".

Best alternative: (b). It keeps the memory of clean panels free. Its cost is the rule the
developer then has to know ("kept when a library field in it is unsaved or pending"), which is
exactly the kind of rule #329 removed.

### The other parts

| Part | Today | Proposal |
| --- | --- | --- |
| Accordion, Collapsible panels | always mounted (`<details>`); a draft survives a collapse. From the code, not measured | unchanged |
| Dialog, Drawer, Popover after a dismissal | unmounted after the exit (`keepMounted={false}`) | unchanged |

Why the two groups differ, as one rule: **content the user can come back to with the same
control (a tab, a disclosure) is kept; a popup that was closed is over.** A reopened dialog is
expected to be fresh: one Drawer is typically reused for the next row, and a draft kept from
row A would show in the form for row B. #329 went the same way for a reopened form's errors.

What a dismissal loses is smaller than it looks (from the code, not measured): Escape in a
TextField with an edited draft reverts the draft and does not close the popup; a press outside
blurs the field, which commits valid text. Lost are a refused or invalid draft, and text in a plain form that was never
submitted. Keeping content after a dismissal only (Escape, a press outside) and ending it
after a Close part or a successful submit would save those, but it brings back the row A / row
B problem unless the app keys the content. I do not recommend it as a default; it is a
question for the user.

## Gap 2: a Menu stays open for the whole save

### Measured (both engines, a 1-second action)

| | Today | Menu closes at the activation (prototype) |
| --- | --- | --- |
| Menu 300 ms after the click | open, focus in it | closed, focus on the Trigger |
| The save fails | menu still open, error reported to `ActionErrorProvider` | menu closed, error reported |
| Press outside during the save | dismisses the menu; the press reaches the page | n/a (already closed) |
| Open the menu again during the save and press the item | **the action runs a second time** | **the action runs a second time** |

The last row is a hole that exists today: the item's guard lives in the item, and the item is
gone once the popup has unmounted, after a dismissal now and after every activation in the
prototype. With `keepMounted` on the Popup (a second run, not in the committed file) the reopened item showed `data-pending`, but the
second press still ran the action in the prototype; I did not find out why. So the guard has
to be held by the Root, and that part is design only.

### Options

| | Failure | Cost |
| --- | --- | --- |
| (a) Close at once, pending on the Trigger | toast from `ActionErrorProvider`; nothing to retry in place | `details.reject()` can no longer keep the menu open |
| (b) Close at once, except items that ask to wait | as (a), or in the menu for those items | a value to know (`closeOnActivate="settled"`) |
| (c) Stay open with a time limit | in the menu if fast, else as (a) | an arbitrary number; the menu still blocks up to the limit; two behaviours to explain |

### Recommendation: (a), with (b)'s value only if the user wants retry in the menu

- **`Menu.Item action` with `closeOnActivate` (the default)**: the whole stack closes at the
  activation, focus returns as for any close, and the action runs on. A synchronous action
  (one that opens a dialog) is unchanged: it already closes at once.
- **Pending**: the Root is pending while an item's action is unsettled: `data-pending` on
  `Menu.Trigger` and on the ContextTrigger's region, `pending` in the Root's state. A context
  menu has no visible trigger; the region's attribute and the app's own optimistic change are
  what shows.
- **The guard** moves to the Root: while an item's action is unsettled the Root keeps the
  Popup's content mounted (hidden), so the item is still the same item when the menu is
  opened again: `data-pending`, `aria-disabled`, a second press ignored. This also closes the
  hole in the last row for a dismissal. `whilePending="run"` is unchanged.
- **Failure**: reported to `ActionErrorProvider`, which is where the trial's apps show it
  already. `details.reject()` still means "handled, do not report".
- **CheckboxItem, RadioItem**: the same rule: with `closeOnActivate` the menu closes at the
  activation and the value is optimistic; with `closeOnActivate={false}` they stay as now.
- **Submenus, Menubar**: the whole stack closes; in a Menubar focus returns to the bar's item.
- **The other parts stay as they are**: `Dialog.Close action`, `AlertDialog.Action`,
  `Popover.Close action` and `Toast.Action` wait for the action and then close. The rule that
  makes this consistent: **a menu is finished when the user has chosen; a dialog or a toast
  is finished when the work has succeeded.** A confirm dialog that closed at once would have
  nowhere to show "could not delete" next to its Retry. A menu is not where anyone looks for
  the result, and every platform menu closes at the choice.

What an app developer notices (breaking): the menu no longer stays open on a failed action,
and `details.reject()` no longer keeps it open; an app that showed its own error inside the
menu must use a toast. About 26 existing rows pin the old order.

Best alternative: (b), the same plus `closeOnActivate="settled"` for an item whose failure
should be retried in the menu. Cost: one more value, and the question of which is the default
for CheckboxItem and RadioItem.

## Questions for the user

1. Tabs: keep visited panels by default (a), or only panels with unsaved input (b)?
2. With (a): should an invalid control in a hidden panel select its tab at a submit attempt?
3. Dialog, Drawer, Popover: stay "closed is over", or keep content after a dismissal (not
   after a Close part or a successful submit)?
4. Menu: close at the activation for every item (a), or keep a way to wait for the action (b)?
5. Is "a menu ends at the choice, a dialog at the result" an acceptable difference between
   Menu and the Close parts?
