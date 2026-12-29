# #329 step 5: inventory and plan

2026-12-29. Base: `dev/329-4` at `c553e0f5` (`298e62b4`, a focus fix, came later and is not in it).
No page was edited. Words are of the Markdown edition without code blocks, except for `SKILL.md`
(`wc -w`, everything).

| | Now | Plan |
| --- | --- | --- |
| `SKILL.md` | 6,099 (5,987 on master) | 3,400 |
| its "Things agents get wrong" | 2,491 | 650 |
| the six concept pages | 17,070 | 9,800 in six pages (one merged, one new) |
| component pages | 115,829 | about 111,500 (only text about this topic) |

## 1. What I ran

Natural code (no `useOptimistic`, no `try`, no `startTransition` unless it is the point), in real
Chromium and Firefox with Playwright, outside `act`, sampled every frame. "Busy" means that another
Button's one-second save is pending. The two engines agreed in every row. WebKit was not run. The
probe files are not committed (scratchpad, `329-5-probes*.tsx`, `329-5-probe-next.*`).

A first version used Testing Library's `render`. Its synchronous `act` stranded React's first
Suspense reveal, and showed fallbacks that a page does not have. The rows below are from the
version with `createRoot`.

| # | Natural code | Result | The rule about it |
| --- | --- | --- | --- |
| A | `Menu.Item action={() => setOpen(true)}` opens a Dialog | opens at once, idle and busy; focus goes in and returns to the Menu Trigger | `render` + `onClick`: **obsolete** |
| B | controlled Dialog with `openChangeAction={setOpen}` alone, or `onOpenChange` alone; Close while busy | closes at once with either | "no `openChangeAction` for an overlay the app opens": **obsolete** |
| CC | controlled Menu, `openChangeAction={setOpen}`, Trigger while busy | opens at once | "an open waits for every pending action": **obsolete** |
| C1 | palette: `valueChangeAction={(c) => { setOpen(false); void run(c).catch(showError); }}` | closes at once, idle and busy | `queueMicrotask`: **obsolete** |
| C2 | the same, but `async` and it awaits the command | idle: closes after the command (600 ms). Busy: closes at once | **still a trap** |
| D | Checkbox: `async (c) => { setSel(…); await save(); }` and a count | idle: the count waits for the save (600 ms). Busy: at once | **still a trap** |
| E | Checkbox: `checkedChangeAction={setSel}` and a count | at once, idle and busy | mirror for local state: **obsolete** |
| F | Tabs with `valueChangeAction` that logs | returns nothing: at once, also busy. Returns the log's promise: the panel waits for it | "never log in an action": **only for a returned promise** |
| G | Tabs: `async (v) => { await save(v); setTab(v); }`, the content loads | Suspense fallback. With `startTransition`: the old content stays | **stays** (React's rule) |
| H, M | the same on a Toggle and on a TagGroup, nothing loads | no flicker | wrapping is **not needed** when nothing loads |
| I | `await save(); refresh()` | fallback. With `startTransition(refresh)`: the old content stays, and another part acts in 50 to 70 ms meanwhile. With `setTimeout` around it: the same | `setTimeout` for the library's parts: **obsolete** |
| X | the same, and the app's own `startTransition` navigation during the save | with `startTransition(refresh)` the navigation waits for the refetch too (1,150 ms); with `setTimeout` it does not (350 ms) | keep in the React Router guide only |
| J | `Button action={() => setPage(page + 1)}` three times quickly, the content loads | idle: one page further. With `(p) => p + 1`: three | **stays** as one line on the Button page (React's stale closure) |
| K | `setStep("Preparing"); await …; setStep("50%")` | idle: "Preparing" never shows, "50%" does. Busy: both show | **still a trap** |
| L | `useOptimistic` with an updater, and the state set too | busy: 2 instead of 1 until the save ends. Idle: right | stays, one sentence in the reference |
| N, BB | controlled: `async (v) => { await save(v); setV(v); }`, the first save finishes last | ends on the **older** value (Tabs, Toggle; CheckboxGroup loses a tick). `startTransition` does not help. Uncontrolled: right. Aborting the older request: right, and nothing reported | **stays**, the worst one |
| Z2 | TagGroup: `await api(id); setTags(tags.filter(…))`, two removals quickly | the first tag comes back for good | the same trap, through a stale closure |
| O | `TextField required` and `NumberField min={1}` with a plain save | saves `""` and `-5` | **stays** |
| P | a plain `throw` in Menu.Item, TextField, Toggle | menu stays open, text kept with `data-unsaved`, Toggle back, each reported once | `try`/`catch`/`reject()` as the normal pattern: **obsolete** |
| P2 | uncontrolled Toggle, error caught, no `reject()` | stays pressed, as if saved | **stays** |
| Q | `async (open) => { await …; setOpen(open); }`, Escape | in `openChangeAction`: stays closed. In `onOpenChange`: the popup comes back for 300 ms, and no message | **stays** for `onOpenChange` only |
| Y, AA | `startTransition(() => setOpen(o))` for a dismissal: Popover with both callbacks, HoverCard with `openChangeAction` | never comes back, idle and busy | "do not wrap it in `startTransition`": **obsolete** |
| R | `useActionState` above the Popup, reopen after an error | the old error shows on the new form | **stays** |
| S | a `useActionState` dispatch as an action prop | works idle; `console.error` names the fix | the message is enough: no rule for newcomers |
| T | the app's own `startTransition(async …)` is pending, then a controlled Toggle | your state waits | reference only |
| U | double click on Save; a Button that disables itself; Combobox "jav" + Enter | one save; focus on `<body>`; nothing picked | guard **obsolete**; the other two stay |
| V | three undo toasts, then a `priority: "high"` error | the error is not shown | stays (known, "Later" item 5) |
| W | busy, content read through `useDeferredValue` | the old content stays | reference only |
| Z | `Dialog.Form action={async …}` that throws, then works, with a double click | stays open with the text, one report; then one entry, closed | guard and `catch`: **obsolete** |

Not run, taken from the tests of steps 1 to 4: Next.js redirects, `AbortError` in every component,
`history.back()`, `reject()` for a dismissal.

## 2. Inventory

Component pages have 199 passages about this topic (keyword search, then read). Those that say the
same thing are one row.

### Concept pages

| Page, section | Words | Do | Why |
| --- | --- | --- | --- |
| Action props: intro, Terms | 390 | shorten | The intro defines an action twice. "Form channel" and "Veto" are needed by few |
| Naming | 232 | shorten | The table of exceptions is reference |
| Signature; Typed values; Several values | 824 | move, shorten | Reference, not concept |
| Requests and facts; controlled text | 523 | shorten to about 120 | One callback is enough (B), so a reader need not sort changes before writing code |
| `details.reason`; `details.valid` | 794 | move, shorten | Reference. `valid` stays as a rule (O) |
| What happens on a click | 279 | shorten | Becomes the main text of the page |
| Without an action prop | 168 | delete, one sentence stays | A synchronous action no longer waits (E, F) |
| After an `await` | 205 | shorten to 90 | G stays. H shows that most code needs nothing |
| Pending actions hold other transitions; What waits | 668 | shorten to 130 | The library avoids it. Left: a fallback may show under a save, and what the library cannot see (T) |
| State that other UI reads at once | 387 | shorten to 110 | E is obsolete, D stays. The `render` + `onChange` fallback goes |
| Return the promise only when… | 110 | shorten to 60 | Still a choice, no longer a defence |
| Start refetches after the action | 88 | delete | I. X moves to the React Router guide |
| Open your own controlled overlay urgently | 260 | delete | A, B, CC |
| Open, close or navigate from another part | 211 | delete, 40 stay under D | A, C1 |
| Keep actions short | 96 | delete | Its reason is gone. The commit actions are on the Slider and NumberField pages |
| Logging without waiting | 261 | delete, 1 sentence stays in the event log | F |
| A failed action is rolled back; `reject()`; `keepDraft()`; Server Function; `valid` | 769 | shorten to 330, on Action errors | P. The contract is said once |
| Overlapping actions | 444 | shorten to 220 | N must be said first: today it comes after the rules for sets |
| Server Functions; form actions; native handlers | 415 | shorten to 180 | Repeats Server Components and Field |
| Action errors: all | 939 | keep, shorten the lists | It is new and right. Next.js needs one line |
| Pending & optimistic: Terms | 342 | shorten | Eight terms before the first statement |
| Where `data-pending` lands | 293 | shorten | "Never for a fact" repeats Browser-owned state |
| A second click while pending | 299 | shorten to 110 | It works by itself (U). "Run" is a prop description |
| Rollback; Assistive technology; Testing | 315 | shorten | Rollback is said on Action errors |
| Suspense: all but late hydration | 650 | merge, shorten | Says the same as "content is committed" |
| Suspense: Boundaries that hydrate late | 204 | move to Server Components | Not for a newcomer |
| Browser-owned state: Requests and facts, with its three subsections | 798 | shorten to 330 | "Pass both props only if" stays. Q stays as one sentence. The URL recipe stays |
| Browser-owned state: Terms | 451 | shorten to 200 | Four of them are used on one or two pages |
| Triggers of a popup, with its five subsections | 573 | move to Popover, shorten | Component facts (editorial rule 1) |
| One Escape; Native inputs; State that only your code decides | 644 | shorten | Not about this round |
| Transitions: Upgrading from beta.3 | 186 | delete | The release notes have it |
| Transitions: urgent update; TanStack Router | 461 | move to a router section, shorten | One router, one version |
| Transitions: Background updates | 340 | shorten to 150 | One rule and two ways out |
| Transitions: the rest | 2,592 | shorten to 2,000 | Not changed by #329 |

### Component pages and guides

| What | Where | Do | Why |
| --- | --- | --- | --- |
| "Controlled, opened by your app / from a menu" | Dialog 203, Popover 165, AlertDialog 198 | shorten to about 50 each | B. `open` + `openChangeAction={setOpen}`, as everywhere |
| Open a dialog from an item | Menu 179 | shorten to 60 | A. `action={() => setOpen(true)}`. C2 is one sentence. The router link stays |
| A command palette | Combobox 432 | shorten to 200 | C1. The Escape part stays |
| "React holds every transition…" | Combobox, Slider, NumberField, Tabs | delete | Said once, on Action props |
| A slow `openChangeAction` | Menu 183, Popover 134, Combobox 123 | shorten to 60 each | The two-callback log goes. One is **wrong now**, see below |
| "What happens on a click" walkthroughs | 15 sections, 2,150 | shorten to about 700 | The same story 15 times. Keep the steps that are special to the component |
| "goes to the ActionErrorProvider" | 57 links | keep one per page | Many pages say it more than once |
| "It is a fact, which `onOpenChange` reports" | the overlay pages | shorten | Say what the user sees and that your callback hears it |
| "When what is around it hides" | Combobox, MultiSelect, HoverCard, NavigationMenu, 370 | shorten to one sentence and the link | Popover has the rule |
| Where the confirmed work goes | AlertDialog 307 | shorten to 160 | A throw does the right thing (P) |
| Undo that fails | Toast | shorten | The same. The "toast then closes" callout becomes one sentence |
| A save that fails | TextField 501, NumberField | shorten to 250 | A throw keeps the text. `keepDraft` is for the Field message |
| A click while pending | Button 255 | shorten to 120 | U |
| The first state of a long action | Button 147 | keep | K |
| Report progress with a plain `setState` | Progress | shorten | K: natural code is right. Only the warning against `startTransition` stays |
| `startTransition` after an `await` | Grid | keep | G |
| `startTransition` after an `await` | TagGroup, TextField, Combobox | delete | H, M: nothing loads |
| Keep `useActionState` inside the Popup | Field | keep, shorten | R |
| `errors` against `error`; changed data always runs | Field | keep | Still a choice; still a surprise |
| "Do not set state after an `await` in `onOpenChange`" | Dialog, Popover | keep once, on Browser-owned state | Q |
| "Do not wrap it in `startTransition`" | HoverCard, Controlled | delete | **Wrong now** (AA) |
| Refetch recipe | React Router guide | keep | X |
| Pass a Server Function or wrap it as `void` | Next.js guide, Server Components, README | shorten | The reason "it holds every transition in the app" is wrong for the library's parts |

### Text that is wrong on this branch

To fix even if nothing else of this plan is taken:

1. Action props, Logging: "Waits behind every pending save" for a Tabs with `track(…)` (F).
2. Menu, A slow `openChangeAction`: "With `open` or an `openChangeAction`, … an open also waits for
   every other pending action" (CC). True only if the action returns a promise.
3. HoverCard, Controlled: the card "may come back" with `startTransition` (AA).
4. Dialog, Popover, AlertDialog: `onOpenChange` recommended for an overlay that the app opens, "so
   that a Close does not wait". `openChangeAction={setOpen}` does not wait either (B).
5. README and SKILL item 17: a Server Function passed directly "holds every other transition in
   the app". The library's parts do not wait.

### SKILL.md, "Things agents get wrong"

| Item | Words | Plan | Do | Why |
| --- | --- | --- | --- | --- |
| 1 no `onClick`, `onChange` | 58 | 35 | shorten | The list of `on*` props is in the index |
| 2 no `startTransition` around it; after an `await` | 159 | 45 | shorten | G and K only |
| 3 a pending save holds every transition | 797 | 60 | delete all but D/C2 and the fallback | A, B, C1, CC, E, F, I. Logging and its privacy rule go to the `EventLogProvider` line |
| 4 a caught error counts as success | 137 | 30 | shorten | P, P2 |
| 5 `details.valid` | 77 | 0 | into the rules | O |
| 6 field errors are for wrong values | 41 | 30 | shorten | |
| 7 `useActionState` inside the Popup | 30 | 20 | keep | R |
| 8 a double click runs once | 101 | 0 | into the rules | U |
| 9 `render`, not `asChild` | 69 | 45 | shorten | |
| 10 functions of state; 11 Panels have no `data-pending` | 47 | 0 | into "Headless" of the model | |
| 12 subpaths | 26 | 0 | into the opening | |
| 13 Combobox Enter | 44 | 30 | keep | U |
| 14 Close with `action` before hydration | 25 | 0 | into 21 | |
| 15 no Error Boundary | 59 | 35 | shorten | |
| 16 no polyfills | 52 | 25 | shorten | |
| 17 Server Functions | 94 | 50 | shorten | |
| 18 no direction provider | 20 | 0 | into the index | |
| 19 Popup after its Trigger, not in a `<p>` | 64 | 35 | shorten | A development message has the detail |
| 20 Vite | 181 | 60 | shorten | The page has the detail |
| 21 before hydration | 146 | 55 | shorten | |
| 22 CSP | 95 | 30 | shorten | |
| 23 typed values | 96 | 40 | shorten | |
| 24 message levels | 68 | 25 | shorten | |
| **Sum** | **2,486** | **650** | | |

Its other parts: Top rules (224), all replaced by section 3. Start here (166), deleted: a file of
3,400 words needs no reading order. Mental model, "Requests and facts" (367) to 90, "`transition`
prop" (335) to 220, the rest (548) to 440.

## 3. The rules that remain

191 words, for a newcomer. It fits, but five of the nine rules are traps (6 to 9, and the
middle of 3).

> 1. A prop named `action` or `fooAction` is called when the user acts. Set state in it, or `await`
>    a save.
> 2. While it runs, the component shows the new value and `data-pending`. Content that loads keeps
>    the old content until the new is ready.
> 3. If it throws, the component goes back, typed text stays, and the error goes to
>    `ActionErrorProvider`. Render one at the root and show a toast there. Do not catch an error only
>    to hide it: a caught error counts as success. To show your own message, catch it and call
>    `details.reject()`.
> 4. A button or form ignores a repeat until its action has finished.
> 5. Control an overlay with `open` and `openChangeAction={setOpen}`.
> 6. In a field that saves itself, save only if `details.valid`.
> 7. State that you set before an `await` may show only when the action ends. If it must show at
>    once, do not await the work, or use `useOptimistic`.
> 8. After an `await`, wrap state that makes content load in `startTransition`.
> 9. If your own state holds the value, an older save that finishes last overwrites a newer one. Let
>    the component hold the value (`defaultValue`), or skip the older result.

Differences from `329-notes.md` 13.5: 6, 7 and 9 are new, because the natural code fails without
them (O, C2 and D, N). Its rule 3 ("your change applies at once, a fallback may show") asks nothing
of the reader and is in the page, not in the rules.

If findings 1 to 3 below are fixed, rules 6, 7 and 9 go (for 9, a development message takes the
place of the rule), and six rules of about 120 words are left.

## 4. Structure

| Page | Now | Plan | Content |
| --- | --- | --- | --- |
| Actions (`/concepts/action-props`, same URL) | 7,124 | 2,200 | The nine rules first, then a short section for each. The only concept page a newcomer must read |
| Action details and types (new, `/concepts/action-details`, under Guides) | – | 1,200 | Signature, typed values, several values, `reason`, `valid`, handler types |
| Action errors | 939 | 1,000 | Plus `reject()` and `keepDraft()`, which leave Action props |
| Pending, optimistic state and Suspense (`/concepts/pending-and-optimistic`) | 1,555 + 854 | 1,300 | One rule: triggers show the request, content shows the result. The Suspense page disappears |
| Transitions & ViewTransition | 3,579 | 2,100 | About animation only |
| Browser-owned state | 3,019 | 2,000 | JS-free mode, dismissals, one callback, Escape |

Sum: 17,070 to 9,800.

- **URLs.** `@see` comments, the skill and other sites link to these pages, so the merged page keeps
  the URL of the page with more links. `/concepts/suspense` needs a redirect (a `_redirects` file
  in the static assets; to be tested on the dev worker) and its `.md` too. Moved anchors
  (`#reject`, `#reason`, `#typed-values`, `#multiple-values`) are updated in the repository;
  `checkLinks` finds the ones I miss.
- **Getting started** gets the root layout with the provider and the toasts, right after the first
  component. Today the provider is one link in a sentence.

### SKILL.md

| Part | Now | Plan |
| --- | --- | --- |
| Frontmatter and opening | 187 | 180 |
| The rules (section 3, plus subpaths and "read the component's page") | 390 (Top rules, Start here) | 260 |
| Mental model | 1,250 | 750 |
| Things agents get wrong | 2,491 | 650 |
| Component index | 1,781 | 1,560 |
| **Sum** | **6,099** | **3,400** |

The index does not shrink by much: Combobox, Grid, Tree, TagGroup and EventLogProvider (875 words)
go to about 550, and the lines about logging and direction come in.

## 5. Examples

**Shared layout.** Today `DemoActionErrors` is a red box that 14 examples import, and the toasts are
a second component. No example shows what an app has. Proposal: one file, `AppRoot.tsx`, with the
`ActionErrorProvider`, `onError={(error) => toast(…)}` and the `Toast.Viewport` inside it. The docs
layout renders it once, around every example. The examples then import nothing for errors, and the
source is shown once, in Getting started and on Action errors.

| Example | Change |
| --- | --- |
| `CheckboxReject`, `ToggleErrors` | Merge into one: the only example of `catch` + `reject()`, on Action errors |
| `ButtonSave` | Drop the third button (`catch`, toast, `reject()`) and the `useOptimistic` call counter |
| `AlertDialogDeleteProject` | Drop `failure`, `try`, `reject()`: throw, and the toast shows above the dialog |
| `TagGroupLabels` | Drop `try`, `reject()`, `message` |
| `NumberFieldQuantity` | Drop the silent `catch`: it hides the failure, which rule 3 forbids. The typed number then stays |
| `CheckboxGroupToppings` | Drop `try`, `error` and the ref. Keep `added` / `removed` |
| `CheckboxSelectAll` | Keep `useOptimistic` (the box is computed from the rows, D). Drop `try`, `error` and the ref. It uses an updater (L): check it during another save |
| `TextFieldNotes` | Keep `keepDraft`: it is the Field message |
| `MenuViewOptions` | Local state needs no save: `checkedChangeAction={setDense}` (E) |
| `ButtonCounter` | Keep: the only `whilePending="run"` |
| `DialogOrders`, `PopoverActions`, `MenuRowActions`, `HoverCardRepos`, `NavigationMenuRecent` | One callback. The readout shows `reason`, which tells the two kinds apart |
| `MenuSlowOpen`, `PopoverSlowOpen`, `ComboboxSlowOpen` | Keep one (Popover), link from the others |
| `HoverCardRepos` | Keep its Error Boundary: the content can fail to load |
| Recipes in Dialog, Popover, AlertDialog, Menu, Combobox | `openChangeAction={setOpen}`, `action={() => setOpen(true)}`, no `queueMicrotask` |

An example whose value is in its own state and saved after an `await` has the trap of N
(`MenuViewOptions`, `NumberFieldQuantity`, the recipes in Typed values and After an `await`). They
become uncontrolled, unless control is their point.

## 6. Library findings, ranked

1. **A controlled value ends on the older save (N, BB, Z2).** Silent, permanent, and it is the code
   that the docs themselves show. Two proposals, not prototyped:
   - `details.signal`, an `AbortSignal` that aborts when a newer dispatch replaces this one.
     `await save(next, { signal })` is then right, and `AbortError` is already not reported (BB,
     abort). For state that is a set, a newer change does not replace an older one, so no abort.
   - A development warning when the controlled value becomes the `next` of a replaced dispatch after
     the newer one has resolved. The component has both facts. It needs no change in the app.
2. **State set before an `await` waits for the action, but only when nothing else is pending (C2, D,
   K).** The palette stays open for the whole command, the count is late, "Preparing…" never shows.
   During another save the same code is right, so the common case is the bad one. It is known from
   329-notes 13.2 point 2: the library cannot know that a promise will come. For the architect: is
   there a version where an action that returned a promise does not hold its own first updates, and
   the app's `useOptimistic` still works? If not, rule 7 stays.
3. **Commit actions run for invalid values (O).** `valueCommitAction={saveTitle}` saves an empty
   required title. "Later" item 7. Skipping the call by default, with an opt-in, removes rule 6.
4. **An `async` `onOpenChange` shows the popup again (Q), with no message.** `openChangeAction` with
   the same function is right. Waiting for its promise in the same way would make the two props
   equal and remove the last sentence about `await` in overlays. At least a development message.
5. **Old form errors on a reopened dialog (R).** A `Form.Root` that mounts on the client could ignore
   the `errors` it is mounted with, until they change. Errors of a submission without JavaScript
   arrive with hydration, so they are not affected. Not prototyped.
6. **A fallback replaces content that was shown (G, I).** React's rule, but a `Grid.Status` or
   `Tree.Status` that comes back after its content could say in development "wrap the update in
   `startTransition`". An app's own fallback cannot be seen.
7. **A caught error commits the new value of an uncontrolled component (P2).** I see no better
   default: the library cannot know that an error was caught.
8. **Already on the list, confirmed here:** focus lost when a focused Button disables itself (U), an
   error toast behind undo toasts (V), Combobox Enter picks nothing without `autoHighlight` (U).
9. **Small:** a `useOptimistic` updater counts twice during another save (L); the app's own
   `startTransition(async …)` still holds a part (T).

## 7. Order of work

1. The five wrong passages, with step 4 or right after it.
2. Decision on findings 1 to 4. The rules are the first thing on the page and in the skill, so
   writing them twice is the waste to avoid.
3. `AppRoot`, then the examples.
4. Actions, Action details, Action errors. Then Pending and Suspense, Browser-owned state,
   Transitions.
5. Component pages, the ten overlays first.
6. `SKILL.md` last, from the finished pages.
