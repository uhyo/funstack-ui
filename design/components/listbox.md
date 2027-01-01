# Listbox

Status: **accepted** (#319; decided by the user on 2026-12-12 and 2026-12-13); implemented in `packages/ui/src/listbox/` (#319 step 1). The first component on the collection base;
`design/collection.md` (conventions 17) holds the rules it shares with the collections that
follow, and this document does not repeat them.

Inputs: `docs/vision.md`, `design/conventions.md`, `design/collection.md`,
`docs/research/collection-base.md` (sections 1, 2, 6, 8), `design/components/multi-select.md`
(the same listbox inside a popup), the WAI-ARIA APG Listbox pattern, prior art (React Aria
`ListBox`, Base UI, Ariakit, Headless UI `Listbox`).

What it is: a list of options that is always visible, in the page, from which the user selects
one or several. It is the inline counterpart of `Select` (single) and `MultiSelect` (multiple),
the place of a native `<select size>` / `<select multiple>`. The platform's own element cannot
be styled in Firefox and Safari and has no range selection or async content when it can
(research 1), so this is an ARIA listbox on plain elements.

A "section N" below is a section of this document; "17.x" is `design/collection.md`.

## 1. Anatomy

```tsx
import { Listbox } from "@funstack/ui/listbox";

<Listbox.Root selectionMode="multiple" name="assignees" defaultValue={["ann"]} valueChangeAction={saveAssignees}>
  <Listbox.Label>Assignees</Listbox.Label>
  <Listbox.List className="listbox">
    <Suspense fallback={<Listbox.Status>Loading…</Listbox.Status>}>
      <People />   {/* use(people) → <Listbox.Option> list */}
    </Suspense>
  </Listbox.List>
  <Listbox.Empty>Nobody to assign.</Listbox.Empty>
</Listbox.Root>

function People() {
  return use(people).map((p) => (
    <Listbox.Option key={p.id} value={p.id}>{p.name}</Listbox.Option>
  ));
}
```

Single selection is the default; the value is then one string or `null`:

```tsx
<Listbox.Root value={plan} valueChangeAction={async (next) => { await savePlan(next); }}>
  <Listbox.List aria-label="Plan">
    <Listbox.Option value="free">Free</Listbox.Option>
    <Listbox.Option value="pro">Pro</Listbox.Option>
  </Listbox.List>
</Listbox.Root>
```

Rendered HTML (multiple mode, the value is `["ann"]`; ids come from one `useId` in Root):

```html
<input type="hidden" name="assignees" value="ann" />
<div id="_r_1_-label">Assignees</div>
<div id="_r_1_-list" role="listbox" tabindex="0" aria-multiselectable="true"
     aria-labelledby="_r_1_-label" class="listbox">
  <div id="_r_1_-option-ann" role="option" tabindex="-1" aria-selected="true" data-selected="">Ann</div>
  <div id="_r_1_-option-bo" role="option" tabindex="-1" aria-selected="false">Bo</div>
</div>
```

| Part | Element | Role | Renders from | Notes |
| --- | --- | --- | --- | --- |
| `Root` | none; hidden inputs when `name` is given | | optimistic value | Owns `useId`, the value, the registry, the range anchor, the form-reset listener. No `ref`, `className`, `style`. |
| `Label` | `div` | | Root disabled and pending | `id` → the List's `aria-labelledby`. Its click focuses the List (which hands focus to the entry option, 17.4). `data-disabled`, `data-pending`. Optional: `aria-label` on the List works too. |
| `List` | `div` | `listbox` | registry counts, Root state | The container of 17.4: `tabindex="0"`, the key handler, `aria-multiselectable`, `aria-orientation`, `aria-busy` while loading, `data-empty`, `data-orientation`, `data-pending`, `data-disabled`, `data-readonly`. The consumer makes it scroll. With `required` it renders the validity element right after itself (section 7). |
| `Option` | `div` | `option` | optimistic and committed value | `value` required; `label` optional (typeahead text; default the trimmed `textContent`); `disabled` → `aria-disabled`. `tabindex="-1"`, `aria-selected` on every option, `data-selected`, `data-pending`, `data-disabled`. Content must not be interactive (an option's children are presentational). |
| `Group` / `GroupLabel` | `div[role=group]` / `div` | group | | As Combobox: `aria-labelledby` while a GroupLabel is mounted (conventions 1.1.1). |
| `Status` | `div` | `none` inside the List, `status` outside | | Inside the List: the Suspense fallback; marks the list as loading (17.8). Outside the List: a plain hint (`role="status"`, as `Combobox.Status` outside its List) that marks nothing. |
| `Empty` | `div` | | registry counts | Renders its children only when no option is mounted and nothing is loading, never before the first commit (17.9). A sibling of the List, after it (dev warning inside the List). Owns `id`: while it renders, the List's `aria-describedby` names it (section 6). |

Why this shape:

- **The same part names as MultiSelect and Combobox**, minus `Trigger`, `Value` and `Popup`.
  Moving a list between a popup and the page changes the namespace and removes three parts.
- **`Status` is inside the List, `Empty` after it.** There is no Popup to hold them. A listbox
  may own only options and groups, so the Status renders `role="none"`, as `MultiSelect.Status`
  does inside its List: loading is exposed through `aria-busy` (which also exempts the busy
  List from axe's `aria-required-children`). An `Empty` inside the List made axe report
  `aria-required-children` on a List that is not busy (#319), so it is a sibling of the List,
  as section 10 provided: the empty text is plain content after the listbox.
- **No `Separator` part.** A line between groups is the standalone `<Separator decorative />`.
- **No `active` state on an Option** (17.4): style the focused option with `:focus-visible`.

Every part renders exactly one element, except the Root's hidden inputs and the List's validity
element. No part renders a `<ViewTransition>` (17.8).

## 2. States

| State | Owner | Kind | Lane | Notes |
| --- | --- | --- | --- | --- |
| `value` | Root | `V \| null`, or `V[]` in pick order in multiple mode | transition, optimistic | Library-owned. Residual browser path: form reset (`"platform"`). |
| focused option | DOM | | urgent | Real focus (17.4). Not React state. |
| last-focused option, range anchor and base | Root (refs) | | urgent | Internal (17.4 rule 3, 17.6 rule 5). |
| `pending` | Root | the value action is in flight | | On the List and the Label; per option as 17.6 rule 7. |
| `loading` | Root, derived | a `Status` is mounted in the List | | `aria-busy`, hides `Empty`, holds the entry option. |
| typeahead buffer | List (ref) | | | Internal, 500 ms. |

## 3. Props and types

```ts
export interface ListboxValueChangeDetails extends ActionDetails {
  /** The control would be valid holding this value (conventions 2.2, field-form.md 7.5). */
  readonly valid: boolean;
  /**
   * "activate": a pick, a range gesture or select-all (`details.event` is the `keydown` or `click`).
   * "platform": a form reset (`details.event` is the `reset` event).
   */
  readonly reason: ChangeReason;
}
/** In multiple mode. */
export interface ListboxMultipleValueChangeDetails<V extends string = string>
  extends ListboxValueChangeDetails {
  /** Values this dispatch added: one for a toggle, in document order for a range or select-all. */
  readonly added: readonly V[];
  /** Values this dispatch removed, in value order. */
  readonly removed: readonly V[];
}

interface ListboxRootCommonProps {
  /** Arrow keys follow it; rendered as `aria-orientation`. Default `"vertical"`. */
  orientation?: "vertical" | "horizontal";
  /** Wrap from the last option to the first and back. Default `false`. */
  loop?: boolean;
  /** Form participation: hidden inputs with this name (section 7). */
  name?: string;
  form?: string;
  /** A value must be selected for the form to submit. */
  required?: boolean;
  /** Nothing dispatches; the options stay reachable (section 7). */
  disabled?: boolean;
  /** Nothing dispatches; the value is still submitted (conventions 3.6.1). */
  readOnly?: boolean;
}

// `V` as conventions 9.4.1. `selectionMode` is fixed at mount (dev warning when it changes).
// `ListboxRootSingleProps` / `ListboxRootMultipleProps` are the two variants (conventions 9.4).
export type ListboxRootProps<V extends string = string> = ListboxRootCommonProps &
  (
    | {
        /** One value. The default. */
        selectionMode?: "single";
        /** @deprecated Use `selectionMode`. */
        multiple?: false;
        /** Controlled selection; `null`: nothing selected. */
        value?: V | null;
        /** Default `null`. Also the form-reset target (latest value). */
        defaultValue?: V | null;
        valueChangeAction?: ChangeAction<InferredValue<V> | null, ListboxValueChangeDetails>;
        children?: StateValue<ReactNode, ListboxRootState<InferredValue<V> | null>>;
      }
    | {
        selectionMode: "multiple";
        /** @deprecated Use `selectionMode="multiple"`. */
        multiple?: true;
        /** Controlled selection. Duplicates are ignored. */
        value?: readonly V[];
        /** Default `[]`. Also the form-reset target (latest value). */
        defaultValue?: readonly V[];
        /** `next` is the whole intended selection; persist the diff, not `next` (17.6 rule 2). */
        valueChangeAction?: ChangeAction<InferredValue<V>[], ListboxMultipleValueChangeDetails<InferredValue<V>>>;
        children?: StateValue<ReactNode, ListboxRootState<readonly InferredValue<V>[]>>;
      }
  );

export interface ListboxRootState<Value> {
  /** Optimistic selection. Content rendered from it must not suspend. */
  readonly value: Value;
  /** A `valueChangeAction` dispatched through this Root is in flight. */
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
}

export interface ListboxListState {
  readonly empty: boolean;      // no mounted option and not loading (`data-empty`)
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly invalid: boolean;    // the Field shows an error; `false` outside a Field
  readonly required: boolean;
  readonly orientation: "vertical" | "horizontal";
}

export interface ListboxOptionState {
  readonly value: string;
  readonly selected: boolean;   // optimistic
  readonly pending: boolean;    // 17.6 rule 7
  readonly disabled: boolean;   // its own prop or the Root's
}
export interface ListboxOptionProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"div">,
    "id" | "role" | "tabIndex" | "aria-selected" | "onClick" | "className" | "style" | "children"> {
  value: V;
  /** Typeahead text. Default: the trimmed `textContent`. Renders nothing. */
  label?: string;
  disabled?: boolean;
  className?: StateValue<string | undefined, ListboxOptionState>;
  style?: StateValue<CSSProperties | undefined, ListboxOptionState>;
  children?: StateValue<ReactNode, ListboxOptionState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxOptionState>;
}
```

**`selectionMode`** is `"single"` (default) or `"multiple"` (conventions 3.1). **`multiple`,
deprecated**: the boolean it replaced stays through the beta as an alias, exactly as on
`Combobox.Root` (`design/components/combobox.md` 15.2): the mode is `selectionMode ?? (multiple ?
"multiple" : "single")`, read once at mount; the union has a third member with `multiple: true`
required and `selectionMode?: "multiple"`, so `<Listbox.Root multiple>` still compiles; `multiple`
with `selectionMode="single"` is a type error and `selectionMode` wins at runtime; a Root that
receives `multiple` logs one development warning (`Listbox.Root: "multiple" is deprecated. Use
selectionMode="multiple".`).

`List`, `Label`, `Group`, `GroupLabel`, `Status` and `Empty` take the pass-through props of
their element with the function forms of `className`, `style`, `children` and `render`
(conventions 1.2 to 1.5). The List owns `id`, `role`, `tabIndex`, `aria-multiselectable`,
`aria-orientation`, `aria-busy`, `aria-required`, `aria-readonly`, `aria-disabled` and
`onKeyDown`, and token-merges `aria-labelledby` and `aria-describedby`. `onFocus` and `onBlur`
are the consumer's: the focus listeners of 17.4 are native ones on the element. A consumer's
`onKeyDown` on an Option runs first and opts a key out with `preventDefault()` (3.10 rule 2).

There is no `open`, no `inputValue`, no `autoHighlight`, and no `on*` handler: nothing in a
Listbox is a fact the library cannot hold.

## 4. What a pick does

17.6 rules 4 to 8. In this component:

- **Single.** A click, Space or Enter on an option that is not selected dispatches
  `valueChangeAction(value, { reason: "activate" })`. On the selected option it dispatches
  nothing: the user cannot clear a single selection. `null` comes from the consumer or a form
  reset.
- **Multiple.** A click, Space or Enter toggles the option: one dispatch with one value in
  `added` or in `removed`. Shift+arrow, Shift+click, Shift+Space and Ctrl+A / Meta+A are the
  range gestures of 17.6 rule 5.
- `aria-selected` and `data-selected` flip at once (optimistic); the option shows `data-pending`
  until its change is committed. A rejection rolls back that change and nothing else; focus
  does not move.
- A disabled option takes focus (a press, the arrows) and never dispatches.

## 5. Keyboard and focus

Real focus with one Tab stop (17.4). Keys are handled on the List.

| Key | Behaviour | `preventDefault` |
| --- | --- | --- |
| Tab into the List | focus goes to the entry option (17.4 rule 3) | no |
| Tab / Shift+Tab from an option | focus leaves the Listbox | no |
| ArrowDown / ArrowUp (ArrowRight / ArrowLeft when horizontal, mirrored under `rtl`) | next / previous option; stays at the end, wraps with `loop` | yes |
| Home / End | first / last option | yes |
| PageDown / PageUp | ten options forward / back, clamped | yes |
| Space, Enter | pick the focused option (section 4) | yes |
| Shift + a move key, Shift+Space | multiple mode: range (17.6 rule 5). Single: Shift is ignored | yes |
| Ctrl+A / Meta+A | `multiple`: select all, or deselect all when all are selected. Single: not handled | yes in multiple mode |
| Printable character | typeahead: focus moves to the match; nothing is selected | yes |
| Escape | not handled | no |

- A disabled option is reached by every move key (3.10 rule 3). This differs from Combobox and
  MultiSelect, whose arrows skip disabled options: there the active option is a virtual mark
  and a disabled one could not be acted on; here it is real focus, and a screen-reader user
  must be able to find the option and hear that it is unavailable.
- Enter does not submit an enclosing form.
- The library moves focus in three places only: the List handing focus to the entry option,
  the keys above, and the repair when the focused option is removed (17.5).

## 6. ARIA

| Part | Attributes |
| --- | --- |
| List | `role="listbox"`, `id`, `tabindex`, `aria-multiselectable="true"` in multiple mode, `aria-orientation` (also for the default), `aria-labelledby` → the Label id while one is mounted (token-merged with the consumer's), `aria-busy="true"` while loading (and before the first commit, 17.9), `aria-describedby` → the `Empty` id while Empty renders (token-merged with the Field's and the consumer's), `aria-required="true"` with `required`, `aria-readonly="true"`, `aria-disabled="true"`. Dev warning without an accessible name |
| Option | `role="option"`, `id` (from the value), `aria-selected` `"true"` / `"false"` on every option (optimistic), `aria-disabled` |
| Group / GroupLabel | `role="group"` + `aria-labelledby` while a GroupLabel is mounted |
| Label | `id` |

No built-in announcement: a toggle changes `aria-selected` on the focused element.

## 7. Form, `required`, `disabled`, `readOnly`

As MultiSelect (multi-select.md B.10), with the List in the place of the Trigger:

- **`name`.** Multiple: one hidden input per optimistic value in value order, and one nameless
  hidden input while the selection is empty. Single: one hidden input with the value, nameless
  while the value is `null` (nothing is posted, as a `<select size>` with nothing selected).
- **Form reset.** The target is computed in JS (uncontrolled: the latest `defaultValue`;
  controlled: the mount-time `value`) and dispatched whole with `reason: "platform"`.
- **`required`** means "a value is selected". The List renders the hidden one-option
  `<select>` validity element right after itself, with `required` only while the optimistic
  value is empty; its `invalid` is cancelled and a submission attempt focuses the List through
  the Field's first-invalid collector. The message is `Field.Error`'s. In a Field with `validate` or
  a server error the element is there without `required` too, and an invalid pick shows the error
  (multi-select.md B.10). **The List, not the Root, tells the Field that the value changed**
  (`useFieldValueChange`): it renders the element from the store, one render after the Root's commit
  (collection.md 17.11 rule 5), and the Field must not read it before.
- **Inside a `Field.Root`** the List is the control. It is not labelable, so it registers as a
  group control does: `Field.Label` drops `for`, the List takes `aria-labelledby` → the Field
  label, `aria-describedby`, `aria-invalid`, `data-invalid`, and the label's click focuses the
  List. `name`, `disabled`, `readOnly` and `required` default from the Field.
- **`disabled`** (its own or the Field's): `aria-disabled="true"` on the List and
  `data-disabled` on every part. The List stays a Tab stop and the move keys still work, so
  the options can be read (conventions 3.6: a composite keeps a focusable disabled control);
  nothing dispatches. The hidden inputs render `disabled`: a disabled Listbox is not submitted.
- **`readOnly`**: `aria-readonly="true"`, `data-readonly`; focus and move keys work, nothing
  dispatches, the value is submitted, the validity element's `required` is not rendered.

## 8. Async walkthroughs

1. **A toggle with a slow action.** Click "Bo": `aria-selected="true"` at once, `data-pending`
   on Bo and on the List. Click "Cy" before it resolves: selected at once, and its action waits; both
   pending. Bo's action rejects: Bo rolls back, Cy stays and its action is called, the error goes to
   the app's `ActionErrorProvider` unless `details.reject()` handled it (conventions 2.4).
2. **Options that load.** The List mounts with a `Status` as the Suspense fallback:
   `aria-busy`, the List is the Tab stop. The user Tabs in: focus stays on the List. The
   options arrive: focus moves to the entry option in that commit (17.4 rule 4).
3. **The data changes in a transition** (a filter outside the Listbox). The old options stay
   until the new ones are ready (section 6 of the conventions). If the focused option is not in
   the new set, focus moves to the next surviving option, else the previous, else the List
   (17.5). The selection keeps values whose option is gone (17.2 rule 3).
4. **A controlled parent that does not adopt the value.** The optimistic selection reverts when
   the action settles (conventions 3.1); focus does not move.
5. **A range while a toggle is pending.** The range's base is the optimistic selection, so the
   pending toggle is part of it; the two dispatches settle independently.

## 9. Not in v1

- Selection that follows focus, and clearing a single selection by picking it again.
- "Click replaces the selection" (decided, #319).
- Ctrl+Shift+Home / End as separate gestures (Shift+Home / End cover them).
- A two-dimensional (wrapping grid) layout of options.
- `experimental_focusGroup`: the native path gives arrows and Home / End only and needs every
  option at `tabindex="0"` (research 2.2).
- JS windowing, drag and drop (17.8).
- Options with interactive content: that is a Grid row or a TagGroup tag.

## 10. To verify in a browser at implementation

- The focus hand-over from the List (17.4 rule 2) shows `:focus-visible` after Tab and not
  after a press on the List's padding, in the three engines.
- Shift+Tab from an option leaves the Listbox in the three engines (the DOM-written
  `tabindex="-1"` on the List survives a re-render of the List).
- The focus repair of 17.5 runs before paint, with no `focusout` to `<body>` observable by a
  consumer's listener on an ancestor, or, if one is observable, 17.4 rule 7 holds.
- Chromium's `focusout` / `focusin` on a keyed reorder of the focused option changes nothing
  (17.4 rule 7).
- `scrollIntoView({ block: "nearest" })` after `focus({ preventScroll: true })` keeps the page
  still when the option is already in the viewport, in the three engines.
- axe: no `scrollable-region-focusable`, no `aria-required-children` for a loading List
  (`Status` as `role="none"`) or an empty one (`Empty` after the List); if a screen reader
  objects to the Status, it moves outside the List as a sibling and the List keeps
  `aria-busy`.
- VoiceOver (macOS, iOS), NVDA and JAWS: selected state of a focused option in a multiple
  listbox (Chromium 332941738), and the disabled List. A human task.
- 3,000 options: an arrow key renders no option; a toggle renders the content of the toggled
  option only (17.11: options read their state from the Root's store).
- Selective hydration (17.11): a `<Suspense>` inside the List, directly or inside a consumer
  component, keeps its server HTML at hydration and through a pick, a range and a focus move
  made before it hydrates. The commit that ends a pick made then (`data-pending` clearing) waits
  until it has hydrated; the optimistic selection and the undo of a failed pick do not
  (17.11 rule 5).
