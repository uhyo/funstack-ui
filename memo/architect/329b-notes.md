# #329b: the traps that are left after steps 1 to 4

Architect notes, 2026-12-29. Input: `memo/technical-writer/329-step5-plan.md` (branch
`dev/329-5`), sections 1, 3 and 6. Prototype: branch `proto/329b`, not for merging. It was made
on `origin/dev/329-4` (`298e62b4`), where the suites below were run, and then rebased on
`origin/master` after step 4 was merged; after the rebase only the type check and the
prototype's own tests were run again (all pass). Four commits, one or more items each:

| Commit | Items |
| --- | --- |
| `6cbb0020` | 1 (the queue) |
| `3082b6ca` | 3 (invalid commit), and the probe of item 2 |
| `85c1ef2a` | 4, 5, 6 |
| `b57f4f22` | 5, narrowed |

New tests on the branch, all passing there: `packages/ui/src/zz-329b.test.tsx` (item 1),
`zz-329b-item2.test.tsx`, `zz-329b-item4.browser.test.tsx`, `zz-329b-item5.test.tsx`,
`zz-329b-item6.browser.test.tsx`.

What was run: the whole jsdom suite after item 1 and again after all items; the Chromium browser
suite once, after all items; items 4 and 6 in Chromium (6 also in Firefox). Firefox and WebKit
suites were not run. The existing tests were not updated, so "rows that fail" below means rows
that pin the old behaviour (or would need a look).

## Ranked recommendation

| Rank | Item | Recommendation | Rule it removes | Size | Existing rows that fail |
| --- | --- | --- | --- | --- | --- |
| 1 | 1. Older save wins | **(b) one action of an owner at a time**; a newer value waits, a replaced one is never called | writer's rule 9; most of conventions 2.5 | large | 503 jsdom, 2 browser |
| 2 | 3. Invalid commit | **not called**, in both modes, no opt-in; `details.valid` leaves the commit actions | writer's rule 6; the "stateless dispatch" | small | about 53 jsdom, 8 browser |
| 3 | 4. Async `onOpenChange` | **wait for its promise**, as for `openChangeAction` | the last `await` sentence about overlays | tiny | 0 or 1 |
| 4 | 6. Button loses focus | **stay focusable until focus leaves** | one "stays" line | tiny | 2 |
| 5 | 5. Old form errors | **a remounted Form ignores the result its predecessor left with** | "put `useActionState` inside the Popup" | small | 0 |
| - | 2. Held first updates | **stays a rule**: React rules the other version out (below) | none | none | 0 |
| - | 7. Fallback message | **no**: it cannot tell a mistake from a keyed boundary | none | none | 0 |

With 1 and 3 taken, the writer's nine rules become seven (6 and 9 go). Rule 7 stays.

Decisions for the user are at the end.

## 1. A controlled value ends on the older save

```tsx
<Toggle pressed={on} pressedChangeAction={async (next) => { await save(next); setOn(next); }} />
```

Two clicks, the first save finishes last: today `setOn(true)` runs last and the Toggle ends on
the older value. There is a second half that the writer's rows could not show: **the server**.
The two requests are in flight together, so the server may apply them in either order. That is
also true for an uncontrolled owner, whose screen is right today: the screen says B and the
server may hold A.

### The options

| | What the developer must know | Screen | Server order | Set-valued owners |
| --- | --- | --- | --- | --- |
| Today | the trap, and a fix of their own | wrong | either | loses a tick |
| (a) `details.signal` | that the trap exists; to pass `signal` to `fetch`; to check `signal.aborted` before `setState` when the save is not a `fetch`; that a set is not covered; that the server is not covered | right only if used | either: an aborted request may already have arrived | not covered (a newer tick does not replace an older one) |
| (b) queue | nothing | right | the order of the user's actions | right |
| (c) dev message only | everything of today, and to read the message | wrong | either | loses a tick |

(c) fires only when the race happens, which on a developer's machine with a fast server is
almost never. It teaches after the bug shipped.

(a) is a new field that fixes the screen for those who use it and nothing for those who write
the natural code. It is still useful as an optimisation on top of (b), see "what gets worse".

### (b) as prototyped

In `useControllableAction.dispatch`: while a promise returned by this owner's action is
unsettled, a new dispatch does not call the action. Its value shows at once (the optimistic
patch, `data-pending`). When the pending action settles, the next one is called.

- **Single-valued** (Toggle, Tabs, Select, RadioGroup, an overlay's `open`, a commit): a newer
  dispatch replaces the waiting one, whose action is never called. Three quick tab clicks B, C,
  D call `save("b")`, then `save("d")`.
- **Set-valued** (CheckboxGroup, ToggleGroup and Accordion without `exclusive`, MultiSelect):
  first in, first out, nothing skipped: each call may save its own item.
- A synchronous action never makes anything wait: only an unsettled promise does. It is the
  same definition as "ignore" for a Button (conventions 2.5.1), so the two read as one rule:
  **one action of a part at a time; a button drops the repeat, a value keeps the newest.**
- The waiting dispatch calls the action in a promise reaction, the way the event path does
  (scope opened first, call outside a transition), and it calls the action of the current
  render, not the one of the click.

Measured (`zz-329b.test.tsx`): Toggle and Tabs end on the latest value; a controlled
CheckboxGroup keeps both ticks; the middle of three tab clicks is never saved.

```tsx
// Before: the docs must add a guard, or tell people to leave the value to the component.
const latest = useRef(0);
pressedChangeAction={async (next) => {
  const id = ++latest.current;
  await save(next);
  if (id === latest.current) setOn(next);
}}

// After: the natural code is right, and the server sees the saves in order.
pressedChangeAction={async (next) => { await save(next); setOn(next); }}
```

### What gets worse

1. **A newer change starts later**: after the rest of the older action. For a save nobody sees
   it (the value is optimistic; `data-pending` lasts longer). For an action that loads
   (`async (v) => { await load(v); setTab(v); }`) the user waits for the rest of the old load
   plus the new one. This is where `details.signal` would earn its place later: aborted when a
   newer dispatch waits, it lets the old load end early. Not needed for correctness, so not now.
2. **A set of n quick ticks takes n saves in a row**, not n at once. If the page is left before
   the last one starts, that change was never sent. Today it would have been in flight.
3. **An action that never settles blocks its owner's later actions for good.** Today they
   would run. The screen keeps following the user (optimistic), but nothing is saved. Same
   failure as a Button that ignores forever; a lost request needs the app's timeout either way.
4. **After a failed first tick, the second call still carries it**: the group calls
   `save(["a", "b"])` although `a` was rolled back, because `next` was built at the click. The
   screen and the server agree at the end (both hold a and b). Recomputing `next` at the turn
   is possible for the owners with a reducer, but it reads the committed value, which lags when
   the parent sets it in a transition; I left it out.
5. Two actions of one owner no longer overlap, which some app may rely on (a counter-like
   async action on a value). `whilePending="run"` on a trigger is not touched.

Frameworks already do this: Next.js runs Server Functions of one client one after another, and
React's own `useActionState` queues. With a Server Function as the action, (b) changes only the
skipping.

### Not covered by the prototype

- **Owners on `useActionTrigger`**: TagGroup's `removeAction` (the writer's Z2), and the steps
  of Slider and NumberField. The same rule fits (first in, first out for removals; newest wins
  for steps), but Z2 is a stale closure (`tags.filter(…)`), and the queue fixes it only if the
  parent's commit has landed when the next removal is called. Not verified. Until it is, Z2
  stays one line in the TagGroup page (`setTags((tags) => …)`).
- `details.signal`.

### Breaking changes, size, tests

- Breaking: overlapping actions of one owner are serialised; a replaced single value is never
  passed to the action.
- Size: large. The hook change is about 60 lines, but it makes the burst replay of set-valued
  owners and part of the latest-dispatch guard unnecessary (two actions of one owner are never
  both in flight), and conventions 2.5 shrinks to the rule above.
- Rows: **503 jsdom rows fail** (40 files), 2 browser rows. By title, about 450 are the
  overlap rows of the shared suites ("the latest dispatch wins when resolved first then
  second", "reported once when the older action rejects while the newer is pending", "a burst
  of three", "both actions run"). They pin that both actions are called at once. Most collapse
  into three rows per family: the newer waits, a replaced one is not called, the older one's
  failure rolls nothing back.

## 2. State set before an `await` is held, but only when idle

Asked: is there a version where an action's own first updates are not held, and the app's
`useOptimistic` still works? **No, except "always in the event", which the user decided
against.** The reason, in React's terms:

- An update is held when its lane is the lane of a pending async action.
- An optimistic update ends when the lane it was set in commits.
- Everything set in one synchronous stretch inside a transition gets the same lane.

So "the first `setState` commits before the action ends" and "the `useOptimistic` value set
next to it lasts until the action ends" contradict each other inside a transition. Outside a
transition (the event path) both hold, but then the `setState` is urgent, and content that
loads from it shows its fallback: that is option (b) of the first round.

`zz-329b-item2.test.tsx` pins the four ways to call an action, all as predicted:

| How the action is called | `setStep("preparing")` | App's `useOptimistic` |
| --- | --- | --- |
| In one async transition (today, idle) | held until the end | lasts until the end |
| In a synchronous transition, the `await` in a later one | commits early | **ends early**, with that commit |
| A scope opened first, then the call in a transition | held again | lasts |
| A scope opened first, then the call outside a transition (the event path) | commits at once, **urgent** | lasts |

A library-made optimistic state (plain `useState`, no async transition at all) would free the
first updates, but the app's own `useOptimistic` in the action would then end with the first
commit. That breaks the pattern the vision is built on.

The rule stays. I found no reliable development message either: the library cannot see the
app's `setState` calls.

## 3. A commit action with an invalid value

Recommendation: **when the field is invalid at the commit, the action is not called**, in both
modes.

- **Which fields**: the commit of typed text: `TextField valueCommitAction`, and NumberField's
  typed commit (both of its actions). Not the change actions of other controls: unchecking a
  required Checkbox is a real change that must be saved.
- **Which constraints**: exactly what `details.valid` means today: the native constraints of
  the element (`required`, `pattern`, `minLength`, `type`, `min`, `max`, `step`) and, in a
  Field, `validate`.
- **What the user sees**: what an uncontrolled field shows today. The text stays as a draft,
  the control has `data-unsaved`, the browser's `:user-invalid` matches, and in a Field the
  error shows. Enter again does nothing until the text changes; Escape reverts.
- **Opt-in**: none. An app that wants the value anyway removes the constraint and checks in
  the action, where `details.keepDraft(message)` shows its message.
- **A server-side check**: unchanged. The action runs for a value the browser accepts, and
  refuses with `keepDraft(message)` or by throwing.
- **`details.valid`**: always `true` in a commit action, so it leaves the commit details. It
  stays on the change actions of the other controls, as information.

```tsx
// Before
<TextField required valueCommitAction={async (title, details) => {
  if (!details.valid) return;
  await saveTitle(title);
}} />

// After
<TextField required valueCommitAction={saveTitle} />
```

What gets worse: an autosave that stores invalid drafts on purpose must drop the constraint; a
controlled parent no longer hears an invalid commit; the event log has no entry for it.

What it deletes: the "stateless dispatch" (run the action, write nothing) of
`useControllableAction` and `useStepCommit`, and rules 5, 6, 10 and 11 of conventions 3.3.1,
which become one: an invalid draft is kept and nothing is dispatched.

Breaking: yes (`details.valid` on commit actions; actions that handled invalid text). Size:
small, mostly deletion. Rows: about 53 jsdom (NumberField 26, TextField 16, `details-valid` 8,
event log 3) and 8 browser.

## 4. An async `onOpenChange` shows the popup again

Recommendation: **when the handler of a controlled Root returns a promise, the popup is not
shown again before it settles**, the same wait that step 4 built for `openChangeAction`. It is
15 lines in `notifyClosed`.

```tsx
// Works before and after:
<Popover.Root open={open} openChangeAction={async (o) => { await log(o); setOpen(o); }}>
// Before: comes back for the length of the await. After: stays closed.
<Popover.Root open={open} onOpenChange={async (o) => { await log(o); setOpen(o); }}>
```

Measured in Chromium (`zz-329b-item4.browser.test.tsx`): before, the popup is open again in 18
frames of the 500 ms after Escape; after, in none.

What gets worse: the handler rule "not awaited" gets one exception (still no pending state,
errors still go to `reportError`). A handler whose promise never settles keeps the popup
closed while the parent says open, as an action does. It makes the two props equal when alone,
which is an argument for deprecating `onOpenChange` after the trial.

Breaking: no. Rows: at most 1 (`dialog-close-kept`, row 4; not confirmed as caused by this).

## 5. Old field errors on a reopened dialog form

Recommendation: **a `Form.Root` that mounts with the same result that a Form unmounted with
ignores it until it changes.** "The same" is by identity: the `errors` object, or without one
the `action` function and the `error` string. Only a result of a submission that the unmounted
Form made itself is remembered, so errors passed from elsewhere at mount still show.

Why not "ignore whatever errors a client mount starts with": my first version did that for
any remembered object, and 45 rows of `field-references.test.tsx` failed, because a test file
reuses one constant `errors` object. A real app can do the same. With the narrowing no existing
row fails.

Measured (`zz-329b-item5.test.tsx`, `useActionState` above a conditionally rendered form):
error shown after the failed submit; gone after unmount and mount; shown again after the next
failed submit.

Not covered, and left alone on purpose:
- a `keepMounted` Popup: the form never unmounts, its values stay, and the errors still belong
  to them;
- `errors={{ ...state.errors }}` (a new object every render) cannot be recognised;
- a submission without JavaScript: its errors arrive with hydration, and nothing was unmounted.

What gets worse: a form that is unmounted and mounted for another reason (a tab, a route) with
controlled inputs that kept their values loses its errors, although they still apply.

Breaking: no. Size: small (30 lines). Rows: 0.

## 6. A Button that disables itself while focused

Recommendation: **a Button whose `disabled` turns on while it has focus renders
`aria-disabled` (as `focusableWhenDisabled` does) until focus leaves it, then native
`disabled`.** No prop.

Measured in Chromium and Firefox (`zz-329b-item6.browser.test.tsx`): focus stays on the
Button, `aria-disabled="true"`, clicks cancelled; after Tab it is natively disabled.

```tsx
// Unchanged code; focus no longer falls to <body>.
<Button disabled={saving} action={save}>Save</Button>
```

What gets worse: for that moment `:disabled` does not match (`[data-disabled]` does), and the
Button is still a Tab stop. Two rows pin native `disabled` for a Button that is pending and
then disabled (#158, a `formAction` submitter); the click is still cancelled there.

A finding on the way: `disabled={saving}` with `setSaving(true)` as the first line of the
action never disables the Button when the page is idle. That is item 2 again.

Breaking: only the `:disabled` moment. Size: tiny (15 lines). Rows: 2.

## 7. A development message when a Status replaces loaded content

Recommendation: **no.** A `Grid.Status` (or Tree, Listbox, Combobox, MultiSelect) that mounts
after rows were shown can be detected exactly. Whether it is a mistake cannot:

- a Suspense boundary with a `key` that changes with the page or the filter shows its fallback
  on purpose, and looks the same from the Body;
- a retry after an error does too;
- the library's own event path does it by design (that one could be excluded by the count).

A message that is wrong for a documented React pattern teaches people to ignore the console.
The one-time note of the event path already covers the case the library causes. Not
prototyped.

## Decisions that belong to the user

1. **The queue (item 1).** Actions of one owner run one at a time, a replaced value is never
   sent. It is the largest change here (503 rows) and it changes what "overlap" means in the
   library. The cost to weigh: a newer load starts after the older one ends, and an action
   that never settles blocks its owner.
2. **Whether the queue also covers removals and steps** (`useActionTrigger` owners), which the
   prototype does not; and whether `details.signal` is wanted later as an optimisation.
3. **Invalid commits (item 3)**: no call, no opt-in, `details.valid` removed from commit
   actions. Breaking for apps that save invalid drafts.
4. **Item 2 stays a rule.** Only "always in the event" removes it, which was decided against.
   No new decision unless the user wants to reopen that.
5. Items 4, 5 and 6 are small and not breaking in a way an app would notice; I would take them
   without asking, but 6 changes when `:disabled` matches.
