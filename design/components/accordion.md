# Accordion

Status: **accepted**, implemented. History (conventions feedback, implementation notes, the
test plan): `design/CHANGELOG.md`, parts "accordion.md". Follows `design/conventions.md`; where
this document and the conventions disagree, the conventions win.

Inputs: `docs/vision.md`, `design/conventions.md`, `docs/research/react-async-apis.md`,
`docs/research/modern-platform-survey.md` (details/summary, `name`, `::details-content`, `:open`,
find-in-page, `interpolate-size`, `@starting-style`), probes in `memo/architect/accordion-notes.md`.

## Summary

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Primitive | `<details>`/`<summary>`. `Accordion.Item` is the `<details>`, `Accordion.Trigger` the `<summary>`, `Accordion.Panel` a `<div>` inside. No `Header` part: a heading goes *inside* the Trigger (`<summary><h3>`), the only valid place. |
| 2 | Two modes, one anatomy | **JS-free mode** (Root has none of `value`/`defaultValue`/`valueChangeAction`): the browser owns `open`, no handler runs on toggle, `exclusive` renders `name`. **Library mode** (any of the three present): the library intercepts the summary click (`preventDefault`), `open` is driven by React committed state inside a transition, triggers render optimistic `data-open`, `valueChangeAction` is awaited. |
| 3 | Value type | Discriminated on `exclusive`: `exclusive` → `string \| null`; otherwise `string[]` (the flag names the non-default mode, conventions 3.1). `details` is the set diff `{ reason, added, removed }` in both modes (conventions 2.2); in exclusive mode `removed` names the item the change closed implicitly. |
| 4 | Pending UI | Trigger and Item: `data-open` (optimistic) and `data-pending`. The `<details open>` attribute, `:open`, `::details-content` and the native marker follow committed state. Consumers draw their own chevron from `data-open`. |
| 5 | Platform-initiated opens | Find-in-page and text fragments open a closed `<details>` natively in all engines. Library mode listens to `toggle`, dispatches `valueChangeAction` with `reason: "platform"`, and re-applies committed state to the DOM once the action settles. No `hidden="until-found"` needed. |
| 6 | Animation | CSS on `::details-content` (`@starting-style`, `transition-behavior: allow-discrete`, grid-rows or `interpolate-size`) in both modes. `transition` prop (`<ViewTransition>`) on Item and Panel in library mode, not on Trigger (all optimistic, conventions 5.1) (types `fsui-accordion-open` / `-close`), animating only the settling commit (layout/cross-fade of the whole list); the optimistic `data-open` flip is a CSS transition; not both on the same change. No `keepMounted`: `<details>` keeps content mounted and auto-opens on find-in-page natively. `experimental_interpolateSize` on Root. |
| 7 | Keyboard | Enter/Space native on `<summary>`. Up/Down/Home/End between triggers is implemented by Root in both modes (APG: optional; we ship it), under the rules of conventions 3.10: disabled (`aria-disabled`) triggers are in the sequence, keys with Alt / Ctrl / Meta are the browser's, `loop` (default `true`). No `focusgroup` flag (it would collapse the Tab stops). |
| 8 | RSC | All four parts are `"use client"` files (Flight cannot read context in a Server Component). A Server Component renders them freely; JS-free mode needs no interaction JS, works before hydration and with JS off, but the parts' code is in the client bundle. One anatomy: "JS-free" means no behaviour JS and works without hydration; a directive-free `@funstack/ui/accordion/native` is a recorded, unscheduled plan (conventions 7.3). |

---

## 1. Anatomy

```tsx
import { Accordion } from "@funstack/ui/accordion";

<Accordion.Root>                       {/* div; owns state, context, keyboard navigation */}
  <Accordion.Item value="shipping">    {/* details */}
    <Accordion.Trigger>               {/* summary; MUST be the first child of Item */}
      <h3>Shipping</h3>
    </Accordion.Trigger>
    <Accordion.Panel>                 {/* div; the content region */}
      We ship worldwide.
    </Accordion.Panel>
  </Accordion.Item>
</Accordion.Root>
```

| Part | Element | Role (native) | Library state rendered |
| --- | --- | --- | --- |
| `Root` | `div` | none | `data-pending`, `data-disabled`; `state.value` (optimistic) |
| `Item` | `details` | `group` | `data-open` (optimistic), `data-pending`, `data-disabled`; `open` attribute (committed, library mode) |
| `Trigger` | `summary` | disclosure button (engine-specific role; expanded state derived from `details.open`) | `data-open` (optimistic), `data-pending`, `data-disabled`, `aria-disabled` |
| `Panel` | `div` | none | `data-disabled` |

Why these four and not more:

- **`Panel` exists** even though `<details>` would accept bare content after the summary. It is
  the content region of the state model (committed `open` in its function props, which is how a
  consumer mounts content lazily, section 4.4), it carries the `<ViewTransition>` for content
  changes, and it is the element consumers style; `::details-content` is a pseudo-element with
  engine quirks (Safari cannot chain pseudo-elements after it).
- **No `Header` part.** The APG wants `<h3><button>`; with `<details>` the button is the
  `<summary>`, and `<summary>` must be the first child of `<details>`, so the only valid nesting is
  the heading *inside* the summary (`<summary><h3>…</h3></summary>`, allowed by the content model:
  phrasing content or one heading). A part that renders `<h3>` inside the summary would be a plain
  element with a long name. The Trigger docs recommend the heading; see section 7 for how AT
  exposes it.
- **`Root` renders a `div`** (not nothing): keyboard navigation and `interpolate-size`
  inheritance need an element, and consumers always want a wrapper to style anyway.

Element constraints for `render`: Item must render a `<details>` and Trigger a `<summary>`; any
other element breaks the platform semantics. The element form is accepted (so a consumer can pass
`<details className="card">`), the function form receives props to spread; the library warns in
development when the mounted element's `tagName` is not `DETAILS` / `SUMMARY`. The click rule
of the Trigger and these element checks are shared with Collapsible
(`internal/details-summary.ts`).

**An Item outside any Root** keeps working as a JS-free disclosure (the browser owns `open`,
`defaultOpen` renders the initial attribute). It is not the documented way to write one
disclosure: the docs point to `Collapsible` (`design/components/collapsible.md`), which also
has a library mode.

---

## 2. The two modes

The central tension: `<details>` toggles itself (browser-owned `open`), while the library wants
state changes to be transitions with optimistic feedback (library-owned). One anatomy, two modes,
chosen by the Root's props:

| | JS-free mode | Library mode |
| --- | --- | --- |
| Selected when | Root has none of `value`, `defaultValue`, `valueChangeAction` | Root has any of them |
| `open` owner | Browser | React committed state |
| Summary click | Native activation | `preventDefault`; dispatch inside the Root's transition |
| Initial open | `<Accordion.Item defaultOpen>` → `open` attribute | `defaultValue` / `value` on Root |
| Exclusivity | `exclusive` → `name` attribute on each `<details>` | `exclusive` → library computes a single value; **no `name`** (one writer only) |
| `data-open`, `data-pending` | never emitted (use `:open`) | emitted |
| `valueChangeAction` | n/a | awaited; may be a Server Function |
| Works before hydration | yes | yes, natively; the library reconciles on mount (2.3) |
| Transition / ViewTransition | none (browser performs the toggle) | yes |

Switching modes after mount is unsupported (dev warning), like controlled/uncontrolled. So is
changing `exclusive` after mount (dev warning; the Root keeps the mode it mounted with).

### 2.1 JS-free mode

The parts render markup and nothing else runs on toggle (under an `EventLogProvider` each
Item logs its toggles as facts and still writes no state: conventions 16.8). The browser handles click, Enter, Space,
`name` exclusivity, find-in-page, `::details-content`, `:open`.

```tsx
<Accordion.Root exclusive>
  <Accordion.Item value="a" defaultOpen>
    <Accordion.Trigger><h3>What is FUNSTACK?</h3></Accordion.Trigger>
    <Accordion.Panel>A family of libraries.</Accordion.Panel>
  </Accordion.Item>
  <Accordion.Item value="b">
    <Accordion.Trigger><h3>Is it free?</h3></Accordion.Trigger>
    <Accordion.Panel>Yes.</Accordion.Panel>
  </Accordion.Item>
</Accordion.Root>
```

renders

```html
<div>
  <details name="_r_1_" open>
    <summary><h3>What is FUNSTACK?</h3></summary>
    <div>A family of libraries.</div>
  </details>
  <details name="_r_1_">
    <summary><h3>Is it free?</h3></summary>
    <div>Yes.</div>
  </details>
</div>
```

What still runs JS in this mode, after hydration: `disabled` (a `preventDefault` on the summary
click, section 6) and arrow-key navigation (section 7). Neither changes state.

`exclusive` here is the platform's exclusive group. Trade-off (from the survey): single-open
accordions make the user lose context when another panel closes, and the APG does not require
exclusivity, so it is opt-in. A second, platform-level caveat: when several `<details>` in one
`name` group carry `open` in the HTML, the browser keeps only the first in source order.

### 2.2 Library mode

Any of `value`, `defaultValue`, `valueChangeAction` on Root turns the Accordion into a normal
FUNSTACK state owner: `useControllableAction` from the conventions, with a set-valued reducer in
multiple mode and none in exclusive mode (4.1).

```tsx
// Uncontrolled, async: the panel opens when the action resolves.
<Accordion.Root defaultValue={[]} valueChangeAction={async (next) => { await savePrefs(next); }}>

// Controlled, local state: sync prefix, a Transition update.
<Accordion.Root exclusive value={open} valueChangeAction={(next) => { setOpen(next); }}>

// Controlled, server-backed: update on success, re-wrapped after the await.
<Accordion.Root
  exclusive
  value={open}
  valueChangeAction={async (next) => {
    await save(next);
    startTransition(() => setOpen(next)); // required after an await
  }}
>
```

Caveat for **multiple mode**: `next` is the whole set, and a parent that writes `setOpen(next)`
after its own `await` lands those writes in *completion* order, so two overlapping actions (open
A, then open B) can end with the slower one's stale set winning and a change lost. Prefer a
functional update keyed by the item that changed, or stay uncontrolled (where the Root commits
the changes whose actions resolved, 4.1). For the same reason an action in multiple mode should
persist `details.added` / `details.removed`, not `next`: `next` is the intended set and can
contain an earlier change whose action fails later (conventions 2.5):

```tsx
valueChangeAction={async (_next, details) => {
  await save({ opened: details.added, closed: details.removed });
  startTransition(() =>
    setOpen((prev) => [...prev.filter((v) => !details.removed.includes(v)), ...details.added]),
  );
}}
```

The same function works on a ToggleGroup, a CheckboxGroup or a MultiSelect: every set-valued
component reports the same diff.

How the click is intercepted. The `<summary>` activation behaviour (toggle `open`) runs after the
`click` event finishes dispatching and only if the event was not cancelled. Enter and Space on a
focused summary synthesize that same `click`. So one handler covers mouse, touch and keyboard, in
all three engines and in jsdom (verified):

```tsx
// inside AccordionTrigger (library mode)
onClick={(event) => {
  if (isNestedInteractive(event)) return;      // a link inside the summary: native rule, no toggle
  event.preventDefault();                       // the browser does not touch `open`
  if (disabled) return;
  item.dispatch(!item.optimisticOpen, { event: event.nativeEvent, reason: "activate" });
}}
```

and the Root's dispatch is the conventions' shape:

```ts
startOwnTransition(async () => {
  addTransitionType("fsui-accordion");
  if (details.added.length > 0) addTransitionType("fsui-accordion-open");
  if (details.removed.length > 0) addTransitionType("fsui-accordion-close"); // an exclusive switch adds both
  setOptimistic({ value: item, open });         // multiple: reducer add/remove; exclusive: `next`
  await valueChangeAction?.(next, details);
  // exclusive (no reducer): the latest dispatch commits `next`
  if (!isControlled && id === latest.current) startTransition(() => setInternal(next));
  // multiple (reducer): the resolved dispatches are replayed when the last one settles (4.1)
});
```

`next` is computed from the **optimistic** set, not the committed one: opening B while A is
optimistically open means "both open" in multiple mode and "B" in exclusive mode. That is what the
user sees and intends.

What the user sees while the action is pending (the precise answer the issue asks for):

| Surface | Reads | During pending (opening "a") |
| --- | --- | --- |
| `Trigger` `data-open`, `data-pending`, `state.open` | optimistic | present |
| `Item` `data-open`, `data-pending`, `state.open` | optimistic | present |
| `Item` `open` attribute, `:open`, `::details-content`, native `::marker` triangle | committed | unchanged (closed) |
| `Panel` `state.open`, visibility | committed | unchanged (closed) |
| AT expanded state (from `details.open`) | committed | unchanged |
| `Root` `data-pending` | transition | present |

So a consumer who styles the triangle with the UA marker sees it flip only on commit; a consumer
who hides the marker and draws a chevron from `[data-open]` (the documented way, section 8) gets
immediate feedback, plus a `[data-pending]` spinner if they want one. Content never appears before
the action resolves and its render commits. This is the same split as Tabs ("triggers optimistic,
content committed") and for the same reason: committed state is what may suspend.

The `open` attribute is written by React (`<details open={committedOpen}>`). React compares with
its previous *prop*, not the DOM, which matters in 2.3.

### 2.3 Platform-initiated changes in library mode

Three things change `details.open` without a click the library intercepted:

1. **Find-in-page / text fragments.** All three engines open a closed `<details>` whose content
   matches (Firefox before 148 and Safari 26.2 do not scroll to the match). No `hidden="until-found"`
   and no `beforematch` are involved for `<details>`; the browser flips `open` and fires `toggle`.
2. **Clicks before hydration.** SSR output is a working `<details>`; a click before React attaches
   handlers toggles natively.
3. **Consumer DOM access** (`ref.current.open = true`). Unsupported but handled the same way.

Handling, in `Item`:

```tsx
<details
  open={committedOpen}
  onToggle={(event) => {
    const el = event.currentTarget;
    if (isEcho(el)) return;                                // `open` is the value the library last wrote or saw
    noteOpen(el);                                          // a platform change: now known
    root.dispatchFromDom({ event: event.nativeEvent, reason: "platform", item: value, open: el.open });
  }}
/>
```

**Telling the library's own write from the browser's.** Writing `open` fires `toggle` too, so
the handler must drop the library's own writes. They are recognised by their source
(conventions 3.5): for each `<details>` the library keeps the **known value**, the last `open`
it wrote to the element or read from it, and a `toggle` whose `details.open` equals the known
value is an echo. The known value is set:

- when the element is attached and at mount reconciliation: the DOM value read then;
- in the commit that changes the item's committed `open` (React wrote the attribute): the
  committed value, in a layout effect;
- by the re-apply write below and by the write that puts a disabled item back: the value
  written;
- by every `toggle` that is not an echo: `details.open`.

"`details.open` equals committed" is not the test. While a close is pending, a script that
closes the element and a find-in-page that re-opens it bring the DOM back to the committed
value in two events; the second is a platform change that the pending close would hide, and it
is dispatched (it differs from the intended value). "Equals the intended value" is not the
test either: a click handled in the task between the library's commit and that commit's
`toggle` changes the intended value, and the echo would be dispatched as a platform change
that undoes the click. The helpers (`isEcho`, `noteOpen`, the recording write) are in
`internal/details-summary.ts`, shared with Collapsible.

One case stays invisible: a find-in-page match inside content that is **still open** while its
close is pending changes nothing in the DOM and fires no event, so the close commits and hides
the match. A pending close is a request that was made before the search.

`dispatchFromDom` computes `next` from the **optimistic (last-dispatched) set**, not from DOM
state: the DOM lacks pending optimistic opens, so reading it would silently drop an in-flight
click. The toggled item is added to or removed from that set; in multiple mode `next` is kept in
**document order**; exclusive mode takes the toggled item if it is now open, else the first open
item in document order (so a find-in-page reveal wins over an item that was already open;
walkthrough 9.6). It skips the dispatch if `next` already equals the optimistic value, and
otherwise runs the normal dispatch with `reason: "platform"`.

The DOM is read only for **mount reconciliation**, and only once: a Root layout effect at mount
compares every registered item's `open` with the initial value and, if they differ (clicks before
hydration), issues a single dispatch with `reason: "platform"` and `event: undefined`, so several
pre-hydration clicks yield one dispatch rather than one per item. `<details>` carries
`suppressHydrationWarning` in both modes because the server-rendered `open` may legitimately
differ from the client's first render after such clicks. After mount, a layout effect in Item
re-applies committed state once the Root is no longer pending:

```ts
useLayoutEffect(() => {
  if (!root.pending && ref.current && ref.current.open !== committedOpen) {
    writeOpen(ref.current, committedOpen);   // records the known value; the `toggle` is an echo
  }
}, [committedOpen, root.pending]);
```

Observable behaviour: the content the browser revealed stays visible while the action runs
(the Trigger shows `data-pending`); if the parent accepts, the DOM already matches; if the parent
ignores or the action rejects, the panel closes again when the transition ends. This is the
conventions' browser-owned rule ("re-applied after the action resolves; it follows the browser, it
does not gate it") applied to the one browser-owned path that remains in library mode.

The same effect reconciles pre-hydration clicks on mount, so `valueChangeAction` can be called
once right after hydration with `reason: "platform"` and `details.event` being the `toggle` event
or `undefined` (mount reconciliation). Documented on the prop.

Read `details.open` in the handler, never `ToggleEvent.newState`: `toggle` is coalesced (two
flips in one task fire once with the final state) and jsdom dispatches a plain `Event`.

---

## 3. Props

### 3.1 `Accordion.Root`

```ts
// `V` is the item value type (conventions 9.4.1): inferred from `value`, `defaultValue` or the
// action's parameter, `string` otherwise. The function forms of `className`, `style`,
// `children` and `render` receive `AccordionRootState<InferredValue<V>>`. An empty array literal infers nothing,
// so the output positions name `InferredValue<V>` (`string` then).
// Three public signatures (exclusive, multiple, the union): conventions 9.4.1.
// `Accordion.Item` is generic the same way; `Trigger` and `Panel` see `string`.
export interface AccordionRootBaseProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"div">, "onKeyDown" | "className" | "style" | "children"> {
  /** Disables every item. */
  disabled?: boolean;
  /** ArrowDown on the last trigger goes to the first, and ArrowUp on the first to the last (conventions 3.10). Default `true`. */
  loop?: boolean;
  /** Renders `interpolate-size: allow-keywords` on the root so `::details-content` can animate to `height: auto`. Chromium only today. */
  experimental_interpolateSize?: boolean;
  className?: StateValue<string | undefined, AccordionRootState>;
  style?: StateValue<CSSProperties | undefined, AccordionRootState>;
  children?: StateValue<ReactNode, AccordionRootState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, AccordionRootState>;
}

export interface AccordionRootMultipleProps<V extends string = string> extends AccordionRootBaseProps<V> {
  exclusive?: false;
  value?: readonly V[];
  defaultValue?: readonly V[];
  valueChangeAction?: ChangeAction<InferredValue<V>[], AccordionValueChangeDetails<InferredValue<V>>>;
}

export interface AccordionRootExclusiveProps<V extends string = string> extends AccordionRootBaseProps<V> {
  /** At most one item open. JS-free mode: `name` on each details. Library mode: value is a single id or null. */
  exclusive: true;
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V | null, AccordionValueChangeDetails<V>>;
}

export type AccordionRootProps<V extends string = string> = AccordionRootMultipleProps<V> | AccordionRootExclusiveProps<V>;

export interface AccordionRootState<V extends string = string> {
  /** The optimistic set of open items, always an array (one entry at most with `exclusive`), in document order. `[]` in JS-free mode. */
  readonly value: readonly V[];
  readonly pending: boolean;
  readonly disabled: boolean;
}

export interface AccordionValueChangeDetails<V extends string = string> extends ActionDetails {
  /** Library-wide vocabulary (conventions 2.2). "activate": the user activated a Trigger. "platform": the browser changed `open` (find-in-page, pre-hydration click). */
  readonly reason: ChangeReason; // shared public type, conventions 2.2
  /** The items this change opened. */
  readonly added: readonly V[];
  /** The items this change closed. With `exclusive`, the item that closed because another opened is listed here. */
  readonly removed: readonly V[];
}
```

**`details` is the set diff of conventions 2.2**, the shape of every set-valued component
(CheckboxGroup, ToggleGroup, MultiSelect), and it has no other field for the changed item.

| Change | `added` | `removed` |
| --- | --- | --- |
| Open B (multiple, or exclusive with nothing open) | `["b"]` | `[]` |
| Close B | `[]` | `["b"]` |
| Exclusive, A open, open B | `["b"]` | `["a"]` |
| Mount reconciliation after several clicks before hydration | every item now open that was not | every item now closed that was open |

`added` and `removed` are computed against the **optimistic** set at dispatch time, as `next`
is, and are in document order. The three base and variant interfaces are exported (conventions
9.4). `state.value` on the Root has ToggleGroup's shape: always an array, whatever the mode, so
one function of state serves both.

**No `deselectable`** (ToggleGroup's prop for "an exclusive group may be empty", default
`true`): a native `name` group can always be closed by the user in JS-free mode, so a `false`
could not hold before hydration.

Value type decision. The alternative, `string[]` always with `exclusive` restricting the length,
is simpler internally (Base UI does this) but reads worse at the call site for the most common
accordion (a FAQ): `value={[open]}` / `value[0] ?? null`. The discriminated union costs one
internal normalisation (`string | null` ⇄ one-element array) and gives `useState<string | null>`
setters that plug straight into `valueChangeAction`. "None open" is `[]` or `null`, never
`undefined` (conventions 3.1).

### 3.2 `Accordion.Item`

```ts
export interface AccordionItemProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"details">, "open" | "name" | "onToggle" | "className" | "style" | "children"> {
  /** Identifies the item in `value`. Required in both modes for one markup shape. */
  value: V;
  /** JS-free mode only: initial `open` attribute. Ignored (dev warning) in library mode; use Root `defaultValue`. */
  defaultOpen?: boolean;
  disabled?: boolean;
  /** Library mode only. The class of the `<ViewTransition>` around the details. A string animates this item's own opens and closes that the library dispatched, and its mount and unmount; a map is React's and names every Item that has it (conventions 5.1). */
  transition?: ViewTransitionClass;
  className?: StateValue<string | undefined, AccordionItemState>;
  style?: StateValue<CSSProperties | undefined, AccordionItemState>;
  children?: StateValue<ReactNode, AccordionItemState>;
  render?: RenderProp<ComponentPropsWithRef<"details">, AccordionItemState>;
}

export interface AccordionItemState<V extends string = string> {
  readonly value: V;
  /** Optimistic open state. `false` in JS-free mode: the browser owns it and React holds no value (conventions 4.1 rule 3); style with `:open`. */
  readonly open: boolean;
  readonly pending: boolean;
  readonly disabled: boolean;
}
```

`open`, `name` and `onToggle` are owned by the library in at least one mode, so they are removed
from the type in both (conventions 1.5). `defaultOpen` is the JS-free spelling of initial state
because `open` would read as controlled to a React developer.

### 3.3 `Accordion.Trigger`

```ts
export interface AccordionTriggerProps
  extends Omit<ComponentPropsWithRef<"summary">, "onClick" | "aria-disabled" | "className" | "style" | "children"> {
  className?: StateValue<string | undefined, AccordionTriggerState>;
  style?: StateValue<CSSProperties | undefined, AccordionTriggerState>;
  children?: StateValue<ReactNode, AccordionTriggerState>;
  render?: RenderProp<ComponentPropsWithRef<"summary">, AccordionTriggerState>;
}

export type AccordionTriggerState = AccordionItemState; // same object: the trigger is the item's control
```

No `disabled` on Trigger: an item is disabled, not its summary (Item or Root carry the prop).
Content rendered from `children(state)` must not suspend (conventions 3.2).

### 3.4 `Accordion.Panel`

```ts
export interface AccordionPanelProps
  extends Omit<ComponentPropsWithRef<"div">, "className" | "style" | "children"> {
  transition?: ViewTransitionClass;
  className?: StateValue<string | undefined, AccordionPanelState>;
  style?: StateValue<CSSProperties | undefined, AccordionPanelState>;
  children?: StateValue<ReactNode, AccordionPanelState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, AccordionPanelState>;
}

export interface AccordionPanelState {
  readonly value: string;
  /** Committed open state. `false` in JS-free mode (conventions 4.1 rule 3). */
  readonly open: boolean;
  readonly disabled: boolean;
}
```

Panel has no `pending` (conventions 4.3) and no `data-open`: its visibility is the parent's
`open` attribute, selectable as `details:open > .panel` in both modes.

---

## 4. State model

| State | Owner | Library-owned or browser-owned | Where it shows |
| --- | --- | --- | --- |
| `value` (set of open items) | Root | **Library-owned** in library mode; **browser-owned** (`details.open` per item) in JS-free mode | committed: `open` attribute, Panel state; optimistic: Trigger/Item `data-open` |
| `pending` | Root `useTransition` | library | `data-pending` on Root, on Items/Triggers whose optimistic open differs from committed |
| `disabled` | Root / Item prop | library (prop) | `data-disabled`, `aria-disabled` on Trigger |
| focus position | browser | browser | `:focus-visible` |

### 4.1 Reducer

**Multiple mode** passes a reducer keyed by item to `useControllableAction` (conventions 3.4):

```ts
type Patch = { value: string; open: boolean };
function reduce(set: ReadonlySet<string>, patch: Patch, exclusive: boolean): ReadonlySet<string> {
  if (!patch.open) { const next = new Set(set); next.delete(patch.value); return next; }
  return exclusive ? new Set([patch.value]) : new Set(set).add(patch.value);
}

// Root, multiple mode only
// a click or a find-in-page reveal is one item's change: one entry in `added` or in `removed`
reducer: (prev, _next, details) =>
  details.added.length > 0
    ? reduce(prev, { value: details.added[0], open: true }, false)
    : reduce(prev, { value: details.removed[0], open: false }, false),

// mount reconciliation (2.3): adopted whole, bypassing the reducer
dispatch(next, details, { whole: true });
```

The reducer does two jobs (conventions 3.3, #150):

- **Optimistic re-base.** Stacked patches re-base onto a changed committed set.
- **The uncontrolled commit.** Each dispatch is one item's change. When the last overlapping
  dispatch settles, the dispatches whose actions **resolved** are replayed with the reducer onto
  the committed set, in dispatch order; a rejected one leaves no trace. Open A (its action
  rejects), open B (resolves): the Accordion ends with B open only, although B's action was
  called with `["a", "b"]`. Before #150 the latest dispatch's `next` was committed, which kept A
  open (hidden then by the Error Boundary that a superseded rejection used to reach).

The **mount reconciliation** dispatch (2.3: `reason: "platform"`, no event) carries all
pre-hydration clicks as one `next` (its `details.added` / `details.removed` list every item
that differs from the initial value), so it is
dispatched with the internal `whole` option of `useControllableAction`'s `dispatch`: its `next`
bypasses the reducer, in the optimistic step and in the uncontrolled replay (#153; before, the
reducer recognised it as "`reason: "platform"` without an event", which rested on which platform
paths happen to pass an event). It cannot sit in a burst behind a click whose action later
rejects: it runs from the Root's mount layout effect, the Root's first possible dispatch, and again only when
an `<Activity>` re-shows the Root, where a pending click's item already has DOM `open` equal to
the intended value and nothing is dispatched. A find-in-page reveal (`reason: "platform"` with
the `toggle` event) is one item's change and is replayed like a click.

**Exclusive mode passes no reducer.** The state is single-valued: the optimistic value is the
dispatched `next` (which `reduce(..., exclusive = true)` computed at dispatch time, from the
intended set), and the latest dispatch commits it, exactly like Tabs. A patch reducer would be
wrong here: open B (rejects), then close B (resolves) would replay "remove B" onto the committed
`{a}` and re-open A, although the user's last intent, and the value the resolved action was
called with, is `null` (review finding 1 of #150). **`exclusive` is fixed at mount**, like
ToggleGroup's mode (#153): the Root keeps the value of its first render (`useState`), for the
reducer, the value shape handed to `valueChangeAction` and the static `name`; a later change
warns in development and is ignored (it would change the value's type).

The order problem one might expect in multiple mode (A then
B dispatched, B commits first, A's older patch re-applies on top of B's commit) does not occur:
B's post-await commit is a transition update inside an async-action scope and is held until A
settles too (`react-async-apis.md` §2, entanglement case 2), so patches are reverted together.
Worth one browser check during implementation (`memo/architect/accordion-notes.md`).

### 4.2 Per-item pending

`item.pending = root.pending && item.optimisticOpen !== item.committedOpen`. Consequences:

- Opening A: A pending. Exclusive mode, A open, click B: A (closing) and B (opening) both pending.
- Click A to open, click A again before it resolves: optimistic equals committed, A is no longer
  pending though Root still is. Latest intent ("no change") wins when the second action commits.

### 4.3 Error, rollback, veto

Unchanged from the conventions: a rejected action reaches the Error Boundary nearest the Root
(a superseded one, an older action when a newer dispatch exists, is passed to `reportError`
instead, conventions 2.4);
optimistic state reverts; uncontrolled committed state was never written for it. In both cases the
`open` attribute never changed, so there is nothing to revert in the DOM. The one DOM-side
rollback is the platform path (2.3): a find-in-page open that the parent refuses is closed by the
layout effect when the transition ends.

### 4.4 Content and Suspense

`<details>` keeps closed content in the DOM (`::details-content` is `content-visibility: hidden`).
That is the point of the primitive: closed answers are server-rendered, indexable, and found by
find-in-page. So **Panel children are always mounted** and the library adds no `<Activity>` or
unmount prop in v0.

No `keepMounted` prop, deliberately. Tabs offers `keepMounted: boolean | "until-found"` because a
`tabpanel` is a plain `div` that the library must hide, and `hidden="until-found"` needs the
`tabs/use-until-found.ts` hook (ref-based attribute upgrade plus a `beforematch` listener) to
keep find-in-page working. `<details>` gives both halves natively: closed content is kept in the
DOM under `content-visibility: hidden`, and the browser opens the item itself on a find-in-page
match (then fires `toggle`, section 2.3). The until-found hook is therefore moot here, and the
`"always mounted"` default is the only mode. Should a future need for `<Activity>`-style
unmounting appear, the prop must reuse the Tabs shape and name.

The Suspense-native path is the Panel's function form on committed state:

```tsx
<Accordion.Panel>{({ open }) => open && <Comments postId={id} />}</Accordion.Panel>
```

Click → optimistic `data-open` on the trigger → committed `open` flips inside the transition →
`<Comments>` mounts and suspends → because the update is a transition and the boundary above is
already revealed, React keeps the panel closed and the trigger `data-pending` until the data
arrives, then commits `open` and the content in one paint. A `<Suspense>` placed *inside* the
Panel shows its fallback immediately instead (the consumer's choice, conventions 6). The
trade-off of lazy mounting is explicit: that content is not in the HTML and not searchable until
opened.

**A popup open inside a Panel that closes.** A closed `<details>` stops rendering its content
but takes nothing out of the top layer: a Popover, Menu, Combobox listbox or Dialog open inside
would stay there, invisible, taking the next Escape or outside press, and a modal Dialog would
keep the page inert. The Panel is therefore a layer (conventions 3.9.16; `nested-popups.md` 4), in both modes: when the item closes, the library popups shown inside it
leave the top layer, each by the one test of 3.9.16.1. A Popover or a
Dialog steps out, open in state and reported to nobody, and when the item opens again it is
shown again without moving focus (a modal Dialog takes focus). A Menu, a Combobox or
MultiSelect listbox, a NavigationMenu panel or a HoverCard closes,
`onOpenChange(false, { reason: "dismiss" })`, and stays closed. A popup that is `defaultOpen`
inside a closed item is shown when the item opens. A popup in JS-free mode is hidden with the
item and stays closed.

---

## 5. Keyboard and focus

| Key | Behaviour | Who |
| --- | --- | --- |
| Enter, Space on Trigger | toggle (JS-free: native; library: synthesized click → intercepted) | browser |
| Tab / Shift+Tab | moves between triggers and any focusable content; every trigger is a Tab stop (APG) | browser |
| ArrowDown / ArrowUp | focus next / previous trigger in the same Root, disabled ones included; wraps at the ends unless `loop={false}` | Root |
| Home / End | first / last trigger, disabled or not | Root |
| any of the four with Alt, Ctrl or Meta, or already `defaultPrevented` | not handled (Ctrl+Home scrolls the page) | browser |

Arrow navigation is optional in the APG; the library ships it because every prior-art accordion
does and consumers expect it. It is implemented once, on the Root's `div` `onKeyDown`, against a
registry of Trigger elements that Items register through context (sorted by
`compareDocumentPosition` on use, so wrappers between Root and Item and nested accordions are
fine; a nested Root stops propagation for the keys it handles). It follows the library's one
rule for arrow keys between items (conventions 3.10), through the shared helpers of
`internal/arrow-keys.ts` (`isPlainKey`, `focusWithRing`): a **disabled trigger is in the
sequence**, because it is `aria-disabled` and focusable, so a keyboard user reaches it exactly
as Tab does and as in Tabs, a Toolbar and a menu; a key with a modifier or one a consumer's
`onKeyDown` prevented is left alone; `loop` (default `true`) decides the wrap. Vertical only in
v0; an `orientation` prop can be added when a horizontal accordion is designed, and the Root
renders no `aria-orientation` (a `div` with no role has none).

`experimental_focusGroup` is **not** offered. `focusgroup` collapses its participants to a single
Tab stop with arrow keys inside, which is the Tabs/Toolbar model; the APG accordion wants each
header to be a Tab stop. The two are incompatible, so the flag has no correct meaning here.

Focus never moves on open/close. Disabled triggers stay focusable (`aria-disabled`) and
reachable with the arrows, matching Tabs and keeping them perceivable to AT.

---

## 6. `disabled`

`<details>` and `<summary>` have no native `disabled`. The design:

- `Root disabled` or `Item disabled` → Trigger renders `aria-disabled="true"` (allowed on
  `<summary>` by ARIA in HTML) and `data-disabled`; Item and Panel render `data-disabled`.
- The Trigger's click handler calls `preventDefault()` and does not dispatch. This is the one JS
  behaviour that also runs in JS-free mode, and the one thing in JS-free mode that does not work
  before hydration or with JS off (a disabled item can then be toggled). Documented on the prop.
  Alternatives considered: `inert` (hides the header from AT, unacceptable), `tabindex="-1"` plus
  `pointer-events: none` (still toggles via focus from a nested element; not a real guard).
- In library mode the platform path (2.3) ignores a disabled item: a find-in-page reveal of a
  disabled item's content is re-closed when the transition ends, without dispatching.
  Trade-off accepted: the user searched for text they cannot open; the alternative (letting the
  browser override `disabled`) makes `disabled` meaningless.

---

## 7. Accessibility

- `<details>` → role `group`; `<summary>` → the engine's disclosure control with expanded/collapsed
  state derived from `open`. No ARIA is added except `aria-disabled` (section 6). No `id` wiring:
  the summary/content relationship is native, so the library does not need `aria-controls`,
  `aria-labelledby` or `useId` for the panel. `useId` is used only for the `name` group in
  JS-free exclusive mode.
- **Optimistic state is not exposed to AT.** ARIA in HTML forbids `aria-expanded` on a summary
  (allowed: global attributes, `aria-disabled`, `aria-haspopup`), so the trigger cannot announce
  the optimistic value the way Toggle's `aria-pressed` does. AT hears the committed state. For a
  fast action that is a non-issue; for a slow one the user hears nothing until the content lands,
  and `data-pending` styling is visual only. Consumers who need an audible pending state can add
  an `aria-live` region in the Trigger's `children` function. Deviation from conventions 3.2,
  forced by the platform.
- **Heading inside the Trigger.** `<summary><h3>…</h3></summary>` is valid HTML. Exposure varies:
  VoiceOver exposes and navigates to the heading, JAWS historically did not (2018 test), and the
  2026 state is unverified. Because the disclosure semantics are native regardless, the heading is
  an enhancement for heading navigation, recommended in the docs, and must be checked with NVDA,
  JAWS and VoiceOver in the example app before the component leaves "proposed".
- `<details>` accepts no `role` override, so an APG "region" per panel is not available; the
  APG lists it as optional.
- Reduced motion: every CSS example below carries the `prefers-reduced-motion` block.

---

## 8. Styling and animation

The library ships no CSS. The hooks are, in both modes:

```css
.item { border-block-end: 1px solid var(--line); }
.trigger { list-style: none; cursor: pointer; }      /* hides the UA marker */
.trigger::-webkit-details-marker { display: none; }  /* older WebKit; harmless elsewhere */
.trigger::after { content: "▸"; }
.item:open > .trigger::after { content: "▾"; }       /* committed, both modes */
```

Library mode adds optimistic and pending hooks:

```css
.item:open > .trigger:not([data-pending])::after,
.trigger[data-open]::after { content: "▾"; }         /* flips immediately on click; `:open` alone
                                                        still matches during a pending close */
.trigger[data-pending] { cursor: progress; }
.root[data-pending] .panel { opacity: 0.6; }
.trigger[data-disabled] { color: GrayText; }
```

### 8.1 Open/close animation in CSS (both modes)

```css
.item::details-content {
  display: grid;                       /* grid-rows trick: animates to the content's height */
  grid-template-rows: 0fr;
  transition: grid-template-rows 200ms ease, content-visibility 200ms allow-discrete;
}
.item:open::details-content { grid-template-rows: 1fr; }
.panel { min-height: 0; overflow: hidden; }   /* the grid item */

@media (prefers-reduced-motion: reduce) {
  .item::details-content { transition: none; }
}
```

This runs whether `open` was flipped by the browser (JS-free) or by React (library mode); CSS
does not care who set the attribute. `@starting-style` is not needed for the grid form because
the element is never inserted, only shown; it is needed if the consumer animates `opacity` from a
closed state on first open in the same way popovers do:

```css
.item::details-content { opacity: 1; transition: opacity 200ms, content-visibility 200ms allow-discrete; }
.item:not(:open)::details-content { opacity: 0; }
@starting-style { .item:open::details-content { opacity: 0; } }
```

Safari cannot chain pseudo-elements after `::details-content` (WebKit bug 283446), which is one
more reason the Panel is a real element.

### 8.2 `experimental_interpolateSize` (Root)

```tsx
<Accordion.Root experimental_interpolateSize>
```

renders `style="interpolate-size: allow-keywords"` on the Root `div` (merged with the consumer's
`style`, consumer wins on conflict). The property is inherited, so every `::details-content`
below can then transition `height` to `auto`:

```css
.item::details-content { height: 0; overflow: hidden; transition: height 200ms, content-visibility 200ms allow-discrete; }
.item:open::details-content { height: auto; }
```

Chromium only (Safari TP 254 has it, Firefox has a positive position and no implementation). In
other engines the declaration is ignored and the height jumps, so the flag is documented as
"Chromium-only polish; use the grid form above for a cross-engine animation". The flag is on Root
rather than Panel (where the conventions' table sketched it) because `::details-content` is a
pseudo-element of the `<details>`; a declaration on its child Panel can never reach it, and one
inherited declaration on the Root covers every item.

### 8.3 `transition` (ViewTransition, library mode only)

Item and Panel each render a `<ViewTransition>` as the outermost
node of their output **only when `transition` is given** (conventions 5.1, #35; the Item's
boundary wraps the `<details>`, the Panel's wraps its `<div>`; neither adds DOM). A string is
keyed on the item's instance type, which the Root's dispatch adds for each item in
`details.added` and `details.removed` (conventions 5.1, "The string is a type map", #242). An expanded Item at rest starts no view transition for an unrelated commit,
and a control inside its Panel (a Slider step, a Combobox keystroke) does not cross-fade the
item. **Siblings are not named by a string**: only the items that opened or closed play the
class, whatever it is (a slide is safe). The items below cross-fade to their new place with
React's root cross-fade, or jump if the page switched it off. To move them, put a map with
`"auto"` on every Item and keep the string on the Panel (conventions 5.1 has the snippet):
every Item is then named in each accordion commit, moved ones travel, unmoved ones show
nothing, and all of them take no pointer input while it runs. A map with a class that has
motion makes every Item play it, changed or not (react-dom 19.3.1 keeps the class on unchanged
boundaries once one boundary changed size). A controlled `value` the parent changes in its own
transition needs a map keyed on `fsui-accordion-open` / `-close` and `addTransitionType` in
that transition. The Trigger
has no `transition` prop and no boundary: everything it renders is optimistic. Static mode
renders no boundary at all. Without the prop a Panel mounting in a transition, or an Item inserted
by an action, starts no document view transition; with it, every such mount runs the page
cross-fade (see the conventions for the consumer-side CSS). Transition types per the conventions
(5.3: an `open` state's kinds are `open` / `close`, as on every overlay and on Collapsible):
`fsui-accordion`, `fsui-accordion-open` (the dispatch opened an item), `fsui-accordion-close`
(it closed one; an exclusive switch from A to B carries both).

**Only the settling commit animates** (conventions 5.1). The optimistic flip of `data-open` on
Trigger and Item is a sync-lane commit and never starts a view transition, on click or on
rollback; it is a CSS job:

```css
.trigger::after { transition: rotate 150ms; }
.trigger[data-open]::after { rotate: 90deg; }
```

What `<ViewTransition>` sees is the transition-lane commit that ends the action: the `open`
attribute flip on the Item (Item boundary: `update`, the box grows or shrinks), the Panel content
that mounts or changes in that commit (Panel boundary). `pending` leaving on the Trigger is
inside the Item's boundary and updates with it.

```tsx
<Accordion.Item value="a" transition="fsui-grow">
```

```css
::view-transition-group(.fsui-grow) { animation-duration: 200ms; }   /* size + position of the item box */
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}
```

What `<ViewTransition>` adds over the CSS in 8.1, and when to use which:

- CSS on `::details-content` animates the **panel's own height** and runs in both modes. It is the
  default recommendation.
- `transition` on Items animates **each item's box as a whole**, so the items below the opening one
  slide instead of jumping, and (exclusive mode) the closing and opening items animate in the same
  snapshot. CSS cannot move siblings. (A rejected action has nothing to animate at the Item level:
  the `open` attribute never changed; only the Trigger's `data-open` snaps back, by CSS.)
- Do not combine both for the same change: the ViewTransition snapshots the "new" state at the
  moment the attribute flips, which is the start of the CSS transition, so the panel would appear
  collapsed in the new snapshot and then pop. Either `::details-content` transitions **or**
  `transition` on the Item, per project.
- In JS-free mode the prop is accepted and does nothing (the browser performs the toggle outside
  any React transition, conventions 3.5); a dev warning says so.

Whether React fires `update` on a sibling Item's boundary purely because its position changed
("due to an immediate sibling" in the docs) is unverified; the example app must confirm before the
docs promise sliding siblings.

---

## 9. Async walkthroughs (library mode)

Setup: exclusive, uncontrolled, `defaultValue={null}`, `valueChangeAction={async (next) => { await save(next); }}`.

1. **Action resolves.** Click A → `preventDefault` → dispatch: types added, optimistic `{a}`,
   `save("a")` awaited. Same tick: A's Trigger/Item get `data-open` + `data-pending`, Root
   `data-pending`; `<details>` still closed. Resolve → `startTransition(() => setInternal("a"))`
   → commit: `open` attribute set, `::details-content` CSS transition runs (or, with `transition`
   on the Item, this transition-lane commit is the one the ViewTransition animates), `data-pending`
   gone, Panel `state.open` true. The earlier `data-open` flip on the Trigger was a sync-lane
   commit: CSS only.
2. **Action rejects.** Same as 1 until the rejection. The error propagates to the Error Boundary
   nearest the Root; optimistic `{a}` reverts; `setInternal` never ran; the `<details>` never
   opened, so there is no DOM to roll back. Caught-inside variant: resolves, commits `"a"`.
3. **Overlapping clicks on two items, exclusive.** A open (committed). Click B: `next = "b"`,
   optimistic `{b}`; A and B both `data-pending`, A loses `data-open`, B gains it. Before B's
   action settles, click C: `next = "c"` from the optimistic set, optimistic `{c}`; B loses
   `data-open`. B resolves first: not the latest dispatch, no commit (its post-await write is also
   held by the async-action scope). C resolves: commit `"c"`, DOM: A closes, C opens in one commit.
   `valueChangeAction` was called twice (`"b"`, `"c"`), as it must be; consumers who need the
   stale call to be harmless make it idempotent or abort it (conventions 2.5).
4. **Controlled parent ignores the change.** `value={null}` fixed, action resolves without
   `setOpen`. Optimistic shows A open while pending; on settle, optimistic reverts to `null`, the
   `<details>` never opened. The trigger flips back; nothing else moves.
5. **Panel content suspends.** `<Accordion.Panel>{({open}) => open && <Comments/>}</Accordion.Panel>`,
   sync action. Click → optimistic `data-open` → committed flips inside the transition → Comments
   suspends → the already-revealed boundary above does not show its fallback; the `<details>`
   stays closed (the committed render has not committed) and Root/Trigger stay `data-pending` →
   data arrives → `open` and content commit together.
6. **Find-in-page opens B while A is open (exclusive, controlled, parent accepts).** Browser sets
   `B.open = true` (no `name`, so A stays open in the DOM) → `toggle` on B → `dispatchFromDom`:
   DOM shows A and B open. Picking the first open item in document order would give A, equal to
   the current value → no dispatch, and the layout effect would close what the user just searched
   for. Hence the rule in 2.3: the **toggled** item wins when it is open (`next = "b"`), otherwise
   the first open item. Dispatch `"b"` with `reason: "platform"`,
   `added: ["b"]`, `removed: ["a"]` → parent sets `"b"` → commit: A closes, B stays open. Parent refuses
   → B is re-closed by the layout effect when the transition ends.

---

## 10. Call-site examples

### 10.1 Server Component, JS-free, exclusive

```tsx
// app/faq.tsx — a Server Component. No interaction JS runs; the parts hydrate as small client components.
import { Accordion } from "@funstack/ui/accordion";

export async function Faq() {
  const items = await loadFaq();
  return (
    <Accordion.Root exclusive className="faq">
      {items.map((item) => (
        <Accordion.Item key={item.id} value={item.id} className="faq-item">
          <Accordion.Trigger className="faq-q"><h3>{item.question}</h3></Accordion.Trigger>
          <Accordion.Panel className="faq-a"><Markdown source={item.answer} /></Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
```

`Markdown` stays a Server Component: its output is passed to the client Panel as `children`.
Function-valued `className`/`style`/`children`/`render` cannot be passed from a Server Component
(not serializable); use plain values there.

### 10.2 Server Component, library mode with a Server Function

```tsx
// app/settings-sections.tsx — Server Component
import { Accordion } from "@funstack/ui/accordion";
import { rememberOpenSections } from "./actions"; // "use server"

export function SettingsSections({ open }: { open: string[] }) {
  return (
    <Accordion.Root value={open} valueChangeAction={rememberOpenSections}>
      …
    </Accordion.Root>
  );
}
```

Every open waits for the server round trip and the trigger shows `data-pending` meanwhile; the
`value` updates when the Server Function's revalidation re-renders the page. Right for persisted
preferences, wrong for a FAQ (use 10.1).

### 10.3 Client Component, controlled, lazy content, ViewTransition

```tsx
"use client";
import { startTransition, useState } from "react";
import { Accordion } from "@funstack/ui/accordion";

export function Threads({ threads }) {
  const [open, setOpen] = useState<string[]>([]);
  return (
    <Accordion.Root value={open} valueChangeAction={(next) => { setOpen(next); }}>
      {threads.map((t) => (
        <Accordion.Item key={t.id} value={t.id} transition="fsui-grow">
          <Accordion.Trigger>
            {({ open, pending }) => (
              <>
                <h3>{t.title}</h3>
                <Chevron open={open} />
                {pending && <Spinner aria-hidden />}
              </>
            )}
          </Accordion.Trigger>
          <Accordion.Panel>{({ open }) => open && <Replies threadId={t.id} />}</Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
```

`Replies` reads a cached promise with `use()`; the trigger spins until the replies are ready,
then the item grows. No `Suspense` fallback flashes because the update is a transition.

### 10.4 Disabled item and Tailwind

```tsx
<Accordion.Item value="billing" disabled className="data-disabled:opacity-50">
  <Accordion.Trigger className="data-open:font-semibold data-pending:animate-pulse">Billing</Accordion.Trigger>
  <Accordion.Panel>Unavailable on this plan.</Accordion.Panel>
</Accordion.Item>
```

---

## 11. Test plan

Moved to `design/CHANGELOG.md` (part "accordion.md"). Not part of the contract: the code and the tests are the reference.

## 12. Implementation notes

Moved to `design/CHANGELOG.md` (part "accordion.md"). Not part of the contract: the code and the tests are the reference.
