# #267: two API questions (2026-12-25). Proposals, nothing changed

Source: issue #267 (the user's feedback on the docs). B is the `"platform"` reason for a change
found at mount; C is arrays versus `Set` for multiple values. No rule or code was changed.

## B. `reason: "platform"` for a change made before hydration

### What the user said

The Action props page says `"platform"` is "never a direct user interaction", and in the same
sentence lists "an interaction before hydration found on mount". A click before hydration is a
user interaction; the library only missed the event. Preferred: report it as `"activate"`.
Otherwise: explain it better.

### What the library can know at mount

At mount the library sees a DOM state that differs from the committed state. It has no event.
The causes it cannot tell apart:

| Component | State found | Possible causes |
| --- | --- | --- |
| The overlays that render native invoker markup on the server (overlay-open-state.md 3.9.12: Dialog, AlertDialog, Drawer, Popover, NavigationMenu; the per-component list was not re-checked) | The popup is open | A press on the native invoker (`popovertarget`, `commandfor`); in Chromium also hover or focus on an `interestfor` trigger. No browser feature opens a popover or dialog by itself, so this is always the user. |
| Accordion, Collapsible (`<details>`) | An item is open or closed | A click on the `<summary>`; a URL fragment or text fragment that points into a closed `<details>` (the browser opens it while loading, before any script); find-in-page. |
| Checkbox, Switch, RadioGroup, CheckboxGroup | `checked` | A click, a label click, a key; the browser restoring form state. |
| Select | The selected option | The picker; restored form state; autofill (country and state selects). |
| TextField, NumberField, Combobox, OTPField | Text in the input | Typing; autofill or a password manager; restored form state; an SMS code offered by the keyboard. |
| Slider | The range's value | A drag or key; restored form state. |

Measured today (Playwright, a static page, no script on it):

- A closed `<details>` is open after loading `page.html#id-inside-it` and after
  `page.html#:~:text=...`, in Chromium and Firefox.
- Firefox keeps a checked checkbox and typed text across a reload. Chromium does not on reload.
- Chromium shows both again after going back to the page. Not separated: this may be the
  back/forward cache (no hydration then) rather than form restoration.
- WebKit could not be run on this machine. Autofill was not tested (assumed).

So only the overlays are certain to be the user. For every form control and for `<details>`,
"the user did it" is a guess that is wrong for a reload in Firefox, for autofill and for a deep
link.

### What `reason` is used for

- In the library: almost nothing. `use-step-commit.ts` treats only `"activate"` as an edit
  (the typed-draft rules, conventions 3.3.1 rule 8) and NumberField announces a stepped value
  only for `"activate"`. View transition types do not depend on `reason`. Veto, rollback and
  controlled mode do not depend on it.
- Types: `details.event` is already `Event | undefined`, so no type changes either way. The
  documentation promises more than the type: "`activate`: `event` is the native event".
- In apps: `reason` is how an action tells "the user asked for this here and now" from the
  rest (skip a confirmation, count a click, move focus, show a toast).

### What `"activate"` at mount would change

- An action written as `if (reason === "activate") track(...)` or "ask before unchecking" would
  run on a Firefox reload, on autofill and on a deep link, with no user gesture in this page
  load.
- `"activate"` would sometimes come with `event: undefined`. Today a consumer can rely on an
  event for `"activate"` (not in the type, but in every doc).
- For the text controls the draft rules read `"activate"` as "the user is editing"; the mount
  path would need its own flag to keep today's behaviour.

### Options

1. **Keep `"platform"`, define it by what the library saw (recommended).** `"platform"` means:
   the browser's state changed and no event of that change reached the library. The cause may
   be the browser (find-in-page, a form reset, restored form state, autofill, a URL fragment)
   or the user before the page was interactive. Remove "never a user gesture" from conventions
   2.2, the `ChangeReason` JSDoc and the docs page, since it is false. One reason for one
   situation; no behaviour change.
2. **`"activate"` where it is certain, `"platform"` elsewhere.** The overlays report
   `"activate"` with `event: undefined`; form controls and `<details>` stay `"platform"`. True
   in every case, but "before hydration" then has two answers, and the reader has to learn
   which components are which. The gain is small: an open has nothing to confirm or count.
3. **`"activate"` for every change found at mount.** What the user asked for. Wrong whenever
   the browser made the change (table above).
4. **A fifth reason** (`"hydrate"`): precise, but every consumer `switch` on `reason` grows a
   case that should behave as `"platform"` does.

Recommendation: 1. The mistake is in the sentence, not in the value: `reason` cannot say who
caused a change the library never saw, so it should say what the library knows.

Proposed wording for the docs and the JSDoc:

> `"platform"`: the state changed in the browser and the library saw no event for it. That is a
> change the browser made (find-in-page, a form reset, restored or autofilled form state, a link
> into a closed section) and also anything the user did before the page was hydrated: the
> library finds the result when it mounts and cannot tell which it was. `details.event` is the
> platform's event, or `undefined` at mount.

```tsx
<Checkbox
  checkedChangeAction={async (next, { reason }) => {
    // "activate": a click or key press on this checkbox, in this page.
    // "platform": the box was already changed when the page became interactive
    //             (a click before hydration, or the browser restoring the form), or a form reset.
    if (reason === "activate") track("newsletter", next);
    await save(next);
  }}
/>
```

## C. Arrays or `Set` for multiple values

### Where a multiple value exists today

| Component | Props | Emitted order today | Is the order visible? |
| --- | --- | --- | --- |
| Accordion (not `exclusive`) | `value` | Document order of the Items | No |
| ToggleGroup (not `exclusive`) | `value` | Document order | No |
| CheckboxGroup | `value`, `CheckboxGroup.Parent` `values` | Document order (as native checkboxes post) | In `FormData.getAll(name)` |
| Listbox (`multiple`) | `value` | Pick order (collection.md 17.6 rule 3) | In a summary the app renders |
| Combobox (`multiple`) | `value` | Pick order | Yes: chip order, hidden inputs, `FormData.getAll(name)` |
| MultiSelect | `value` | Pick order | Yes: the Trigger's text, hidden inputs |
| Tree | `value`, `open` | Pick order (`value`); `open` not checked | No |
| Grid | `value` | Pick order | No |

All are `readonly V[]` in, a fresh `V[]` out, with `details.added` / `details.removed` as
arrays. The library compares by set equality everywhere and holds a `ReadonlySet` inside.
Slider's several thumbs are a tuple, not a set, and are out of scope.

### Findings

- **A `Set` does not remove the order question.** A JavaScript `Set` iterates in insertion
  order, and the order is still seen wherever the app renders the value (`[...value].map`) or
  the form posts it. Server and client must render the same order, so "unspecified" is not
  available. The library would still have to state an order per component. What a `Set` does
  remove: duplicates, and the idea that order is part of equality.
- **Order carries meaning in two components** (Combobox chips, MultiSelect's Trigger) and
  reaches the server in three (those two and CheckboxGroup). A `Set` type on those says
  "unordered" about something the user can see.
- **React serialises `Set`** in both directions. Checked with `react-server-dom` 19.3.1 (the
  copy in `@vitejs/plugin-rsc`): a `Set` prop renders as `"$W1"` and a `Set` argument survives
  `encodeReply` / `decodeReply` as a `Set`.
- **JSON does not.** `JSON.stringify({ ids: new Set(["a"]) })` is `{"ids":{}}`, with no error
  and no type error. Same for `localStorage`, URL state and `fetch` bodies. The library tells
  consumers to persist `details.added` / `details.removed`; as Sets those would be lost
  silently on every path that is not a Server Function.
- **Equality and optimistic state: no difference.** `useState` and `useOptimistic` compare by
  identity for both. An inline `value={new Set([...])}` is a new object every render, as
  `value={[...]}` is, so the library needs its content key either way.
- **Call sites.** `defaultValue={["a", "b"]}` becomes `defaultValue={new Set(["a", "b"])}`
  unless arrays are still accepted. Rendering needs `[...value].map(...)`. Membership becomes
  `value.has(x)`. Applying a diff becomes `prev.difference(removed).union(added)` (ES2025 Set
  methods, in every current engine and in the repo's `lib`), which reads well.
- **Speed at 3,000 items** (Node, measured): asking "is this row selected?" for each of 3,000
  rows costs 15.9 ms with `includes` and 0.2 ms with `has`. This is the one real gain, and it
  is in consumer code; inside the library the conversions cost 0.01 to 0.2 ms per dispatch.
- **Accepting `Iterable<V>` is a trap.** A string is an `Iterable<string>`, so `value="abc"`
  would type-check as a multiple value and the single / multiple unions (`V | null` against
  the multiple type) would stop discriminating. An input type has to name its shapes:
  `readonly V[] | ReadonlySet<V>`.
- **Prior art.** React Aria accepts `Iterable<Key>` and emits `Set<Key>` (plus `"all"`). Radix,
  Base UI and Ark use arrays.

### Options

1. **Keep arrays in and out; state one order rule (recommended).**
2. **Arrays or Sets in, Sets out, in all eight components** (React Aria's model; strongest
   alternative). `value?: readonly V[] | ReadonlySet<V>`; `next`, `state.value`,
   `details.added` and `details.removed` are Sets. Breaking for every `valueChangeAction` of a
   multiple value.
3. **Sets where order has no meaning, arrays where it has.** Rejected: Listbox and Combobox in
   the same mode would differ, which breaks "one shape per concept".
4. **Arrays or Sets in, arrays out.** Not breaking, but gains nothing the user asked for.

Recommendation: 1. One shape has to serve all eight components, and only an ordered shape is
true for the ones whose order the user sees. An array also survives JSON, which most apps still
use to save. The question the user raised is then answered directly, by one sentence in the
conventions: *the order of a multiple value is never part of its meaning to the library
(comparisons are set comparisons, duplicates are ignored); the array the library emits is in
document order for items that are form controls or independent toggles, and in pick order for a
selection.* If the user prefers one order everywhere, pick order is the candidate (it needs no
DOM read), at the cost of CheckboxGroup's `next` no longer matching `FormData.getAll`.

Before / after for option 2, so the trade is visible:

```tsx
// Today (and option 1)
const [toppings, setToppings] = useState<readonly string[]>(["olive"]);
<CheckboxGroup.Root
  value={toppings}
  valueChangeAction={async (next, { added, removed }) => {
    await fetch("/api/toppings", { method: "PATCH", body: JSON.stringify({ added, removed }) });
    startTransition(() =>
      setToppings((prev) => [...prev.filter((v) => !removed.includes(v)), ...added]),
    );
  }}
/>;
{toppings.includes("olive") && <OliveNote />}
<Combobox.Chips>{(value) => value.map((v) => <Combobox.Chip key={v} value={v} />)}</Combobox.Chips>
```

```tsx
// Option 2
const [toppings, setToppings] = useState<ReadonlySet<string>>(new Set(["olive"]));
<CheckboxGroup.Root
  value={toppings}
  valueChangeAction={async (next, { added, removed }) => {
    // JSON.stringify({ added, removed }) would send {"added":{},"removed":{}}
    await fetch("/api/toppings", {
      method: "PATCH",
      body: JSON.stringify({ added: [...added], removed: [...removed] }),
    });
    startTransition(() => setToppings((prev) => prev.difference(removed).union(added)));
  }}
/>;
{toppings.has("olive") && <OliveNote />}
<Combobox.Chips>{(value) => [...value].map((v) => <Combobox.Chip key={v} value={v} />)}</Combobox.Chips>
```

Migration for option 2, if chosen: one beta release, all eight components at once; arrays stay
accepted as input, so `defaultValue={[...]}` keeps compiling; `next.length`, `.includes` and
`.map` become type errors that point at each site; `JSON.stringify(next)` does not, and needs a
release note of its own.

### Verified and assumed

- Verified: the component list and order rules (design docs and `packages/ui/src` types); Flight
  round trips; the JSON result; the timings; Set methods present in Node and in the repo's
  TypeScript `lib` (`ESNext`).
- Assumed: React Aria's types (from memory, not looked up today); Tree `open`'s emitted order.
