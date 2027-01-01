# `onOpenChange` next to `openChangeAction`: keep, narrow or deprecate

2027-01-01, on `03be76c1` (0.1.0-beta.29). Read-only: no design or code changed. The #329 step 4
entry in `design/CHANGELOG.md` says "`onOpenChange` stays; whether to deprecate it is decided
after the next trial". This note is the material for that decision.

## 1. What exists

`onOpenChange` is on the nine owners of an overlay's `open` (conventions 2.1): `Popover.Root`,
`Menu.Root`, `Combobox.Root`, `MultiSelect.Root`, `Dialog.Root`, `AlertDialog.Root`,
`Drawer.Root`, `HoverCard.Root`, `NavigationMenu.Item`. Seven source files declare it (AlertDialog
and Drawer take Dialog's).

Other `on…` props the library defines (the rest are DOM pass-through or internal hook options):

| Prop | On | Has an action next to it? |
| --- | --- | --- |
| `onInputValueChange` | `Combobox.Root` | No. A controlled input's text must be urgent (React) |
| `onValueChange` | `OTPField.Root` | No. The same; `completeAction` is a different event |
| `onClose` | a toast | No |
| `onEvent`, `onError` | `EventLogProvider`, `ActionErrorProvider` | Not a part's prop |

So **`open` is the only state with two callbacks**. The question is about this pair alone; the
other handlers are each the single callback of their state and are not in doubt.

## 2. How the pair got here

1. Before #148: `openChangeAction` alone, also called after Escape. The user's objection (#143):
   a dismissal has already happened, so it is an urgent update and not an action.
2. #148 (user decision): two channels. `openChangeAction` = requests, `onOpenChange` = facts.
3. #155: a controlled Menu written with `openChangeAction={setOpen}` alone missed the dismissals,
   re-opened and trapped the keyboard. Only a development warning caught it.
4. #262, trials 9, 10 and 12: `openChangeAction={setOpen}` made a Close wait for unrelated saves,
   so the recipe became "`open` + `onOpenChange`, no `openChangeAction`" (trial 12, rule 6: "adding
   `openChangeAction={setOpen}` looks harmless and makes Close wait for saves").
5. #329: the event path (conventions 2.3) removed that wait at the root, and step 4 made **one
   callback enough**: `openChangeAction` alone is told the facts too (in the event, not awaited),
   and a controlled Root with `onOpenChange` alone is told a part's open (`true`). Trial 13 changed
   rule 6 back with one line: "`onOpenChange` becomes `openChangeAction`".

Result today: either prop alone hears every change. What is left of the difference is below.

## 3. What `onOpenChange` does that `openChangeAction` cannot

The lead's four candidates, checked against the shipped rules (`design/overlay-open-state.md`):

| Candidate | Today |
| --- | --- |
| Sync call before the change | No difference. A fact told to `openChangeAction` is called in the same event, synchronously, outside any transition (3.9.1). Neither prop is called before a dismissal: the hide can no longer be stopped |
| Cancelling | `onOpenChange` cancels nothing. A controlled parent that keeps `open={true}` gets the popup back after it went (3.9.4), with either prop. Only `openChangeAction` can refuse before anything is seen (a request) |
| Details and reasons | One type for both (`<C>OpenChangeDetails`: `reason`, `event`, Dialog's `returnValue`). Nothing is on one and not on the other |
| Controlled `open` without a transition | **Yes, this is the real difference** (3.9.14), see below |

What only `onOpenChange` gives:

1. **A controlled Root that asks nothing** (`open` + `onOpenChange`, 3.9.14). A part's close is
   performed in the event and told; no transition, no `data-pending`, no veto, the CSS exit
   instead of the `<ViewTransition>` exit. The same Root with `openChangeAction={setOpen}` asks:
   a transition (or the event path while a library action is pending), a view transition, a veto.
2. **Hearing dismissals without touching requests** on an uncontrolled Root
   (`defaultOpen` + `onOpenChange={track}`): opens and part closes stay on the urgent path.
3. **With both props, the split is done for the app**: the action gets requests only, the handler
   facts only. With one prop the app reads `details.reason`, which is close but not the channel
   (3.9.2: a consumer's own invoker button closes as a fact with `"activate"`; a pending hover
   open that is left is a request with `"dismiss"`).
4. **The name**: an `…Action` prop that is told a fact is not a request for that call. This has
   been true since beta.27 whenever the action is the only callback.

Where 1 still matters in practice: a transition the library cannot see (conventions 2.3.1: the
app's own `startTransition(async …)`, a plain `<form action>`, a router's form action). While one
is pending, a Close on a Root with `openChangeAction` waits; on a Root with `onOpenChange` alone it
closes at once. This is the general limit of every action prop in the library, not one of
overlays. Not measured for this note.

## 4. How it is used

| Where | `openChangeAction` | `onOpenChange` | What the `onOpenChange` uses are |
| --- | --- | --- | --- |
| Agent skill (`SKILL.md`) | rule 6: "Control an overlay with `open` and `openChangeAction={setOpen}`" | named once, in the list of `on*` props | not taught |
| Docs examples (`packages/docs/src/examples`) | 24 | 3 lines, **1 real use** | `DrawerFilters`: the action resets the draft on open, the handler records "swiped away" or "dismissed" |
| Docs pages | every overlay page | 94 mentions on 19 pages | reference text: each page explains both props, who hears what, and the order |
| Playground (`packages/example`) | 49 | 40 | logging "a fact" next to "a request" in almost all; `alert-dialog-demo` has one `onOpenChange={setOpen}` |
| Trials 9 to 12 | for saves and the URL | the recipe for an overlay the app opens | a workaround for the wait of point 4 in section 2 |
| Trial 13 | `openChangeAction={setOpen}`; a dialog whose open state is in the URL returns `navigation.back().finished` | none left | |

No example, recipe or trial app uses `onOpenChange` for something that the single action cannot
do today. The one real use in the docs is a branch on how the drawer closed.

## 5. Mistakes that came from having both

- **#155**: the action alone missed dismissals (keyboard trap). Fixed by "one callback is enough".
- **Trial 12, rule 6**: the choice of prop was a hidden performance switch. Fixed by the event path.
- **Trials 9 (F3) and 10 (F5), #262, #282**: apps logged through one of the two props and changed
  the behaviour they logged. Fixed by `EventLogProvider`; "neither prop is for logging" (3.9.1).
- **#276**: one Escape on NavigationMenu reported to both props.
- **Trial 9 (F4)**: the order between an outer request and an inner fact differed from the docs.
- **Still there, A**: `onOpenChange={setOpen}` and `openChangeAction={setOpen}` read the same and
  differ in four behaviours (the table at the end of 3.9.14): awaited or at once, veto, view
  transition or CSS exit, pending state. This is a subtle combination of props in the sense of the
  vision, and React Aria, Radix and Base UI habits lead straight to the `onOpenChange` column,
  which is the one without a transition.
- **Still there, B**: adding `onOpenChange` to a Root changes what `openChangeAction` hears (it
  stops being told dismissals). An action that persists "closed" for every `false` silently loses
  Escape when a teammate adds a handler for analytics.
- **Cost in text**: 260 mentions in 21 design documents, 94 in the docs; 3.9.14 exists only for
  the pair, and parts of 3.9.1 and 3.9.2 (the crossover table) only to keep the two apart.

## 6. What an app writes instead

```tsx
// a. Controlled. Already the documented recipe.
<Dialog.Root open={open} openChangeAction={setOpen}>

// b. Both props today (DrawerFilters): one function, a branch on what the user did.
<Drawer.Root
  defaultOpen={false}
  openChangeAction={(open, { reason, event }) => {
    if (open) setDraft(applied);
    else if (reason === "dismiss") setLastClose(event?.type === "pointerup" ? "swiped away" : "dismissed");
  }}
>

// c. Uncontrolled, dismissals only (today: onOpenChange={onDismiss}).
<Popover.Root openChangeAction={(open, d) => { if (!open && d.reason === "dismiss") onDismiss(d); }}>
// Changes: opens and part closes now take the awaited path with a synchronous action (a
// transition when nothing is pending). For logging alone: <EventLogProvider onEvent>.

// d. Persist a close, also for Escape (already in the Dialog docs).
<Dialog.Root defaultOpen={!seen} openChangeAction={markAnnouncementSeen}>

// e. A close that must not wait for a transition the library cannot see (the rest of 3.9.14):
//    not a Close part, but the app's own button and an urgent update.
<button onClick={() => setOpen(false)}>Close</button>
```

Case e is the only one without a one-to-one replacement: the app gives up the Close part there
(the focus return and the label are the platform's either way). Case c changes the path of the
requests, which is the transition the vision wants by default, but it is a change.

## 7. Cost of a removal

For beta users: a type error at every `onOpenChange`. Alone on a controlled Root: rename to
`openChangeAction` (a part's close gets a transition, a view transition and a veto; the app's
function is the same). Alone on an uncontrolled Root: case c. Both: merge as in case b. Each is
a few lines and the compiler finds every site; nothing fails silently except a `.js` user, who
has the prop ignored (a Root renders no DOM), so a removal needs one beta in which
the prop still works and warns in development.

For us: the "asks nothing" path of 3.9.14 and the "which callback is told" branch go from the
shared open-state hook and the nine owners; 86 test files mention the prop (1049 lines), most of
them through the shared suite; 19 docs pages; the playground; conventions 2.1 (the list of
owners, the type guard's allow-list), 3.9.1, 3.9.2, 3.9.4, 3.9.13, 3.9.14; vision principle 3
(the paragraph "Most state has only an action…").

## 8. Options

| | What changes | Removes "still there" A / B | Price |
| --- | --- | --- | --- |
| **K. Keep, one sentence** | Docs only: "Pass `openChangeAction`. Add `onOpenChange` only when a dismissal needs its own code." | no / no | Nothing for users. Both traps stay, and so does the text |
| **N. Narrow** | `onOpenChange` is an optional listener for dismissals, always `false`. A controlled Root needs `openChangeAction`; 3.9.14 goes (`open` + `onOpenChange` alone warns) | yes / no | Breaks the old recipe of trials 9 to 12 (one line). Two props stay on every page; B stays unless the action hears dismissals in both cases, and then the handler is a second listener for the same call |
| **D. Deprecate, then remove** | `openChangeAction` is the one callback of `open`; it is told requests (awaited) and dismissals (not awaited), as it is today when alone | yes / yes | Section 7. Case e loses the Close part. The name contract gets a standing exception (below) |

## 9. Recommendation

**D, in two releases.** First: `@deprecated` on the prop, a development warning that names the
replacement, docs and skill stop mentioning it (`DrawerFilters` becomes case b). Then a trial on
that build (the changelog asked for one before this decision), and the removal before 1.0.

Reasons:

1. Since beta.27 nothing that our docs, examples or trial apps do needs the second prop. What it
   still offers is a mode without a transition (3.9.14), and that mode is against principle 2. It
   was an escape from the wait of #262, which the event path has removed for every action the
   library can see.
2. Both remaining traps (A and B) come from the pair itself and not from wording, so one
   sentence (K) does not remove them, and N removes only one.
3. "One state, one callback" is then true for every state in the library: the pair row, the
   allow-list and 3.9.14 go.

**What the user has to accept with D, and should decide knowingly**: the rule "a prop named
`…Action` is always a request" gets a written exception: `openChangeAction` is also *told* a
dismissal, with `false`, in the event, not awaited. That is the behaviour the user called "not
an action" in #143, and the reason `onOpenChange` was made. It is already shipped as "one callback
is enough"; D makes it the only way. If the user holds to the name, **N is the fallback**, with the
one-sentence rule of K on every page.

Before writing D as a design, two things need a measurement or a decision:

- Case e: a Close part on a Root with `openChangeAction={setOpen}` while an app-owned transition
  (a router action, a plain `<form action>`) is pending. If the wait is visible in a real app, the
  close of a part should become urgent for a synchronous action, or the docs need case e.
- Whether an action needs to know that a call is a fact (its promise is not awaited, `reject()`
  means "show it again"). `reason` is not the channel (section 3, point 3). A `details` field
  would be new API; nothing in the docs or trials has needed it so far.
