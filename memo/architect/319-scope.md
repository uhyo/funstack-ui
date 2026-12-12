# #319 collection base: survey and scope proposal

Status: **approved by the user on 2026-12-12** (all five recommendations of section 4). The design is
`design/collection.md` (conventions 17) and `design/components/listbox.md`; decisions, the
implementation plan and the test plan are in `design/CHANGELOG.md` ("2026-12-12, #319"). One change
since: TagGroup v1 is a plain list with remove buttons (research 5), without arrow keys between tags.

Original text: proposal for the user's approval. Not a design. Written before the platform research
(`docs/research/collection-base.md`) landed; the points that depend on it are marked **(research)**.

## 1. What exists today

Nine components move focus or an "active" mark between items. They do it in three ways.

| | How items are found | Focus model | Used by |
|---|---|---|---|
| A. Registry | Each Option registers `value → { element, label, disabled }` in a layout effect; order is a DOM sort when needed (`use-option-registry.ts`, `use-listbox-option.ts`) | Virtual: focus stays on the input or trigger, `aria-activedescendant` points at the option (`use-active-option.ts`) | Combobox, Combobox `multiple`, MultiSelect |
| B. DOM query | Nothing registers. Items are read from the DOM at the key press, by role or by focusability (`menu-dom.ts`, `tabsOf`, `collectItems` in `use-roving-focus.ts`) | Real focus. Tabs: `tabIndex` rendered by React. Toolbar, standalone ToggleGroup, Menubar: `tabindex` written to the DOM by the roving engine. Menu: `focus()` on the item | Menu, Menubar, Tabs, Accordion, Toolbar, ToggleGroup |
| C. Native | The browser owns it | The browser's | Select (`<select>`), RadioGroup (native radios), NavigationMenu (plain Tab order) |

What they already share:

- **Values are strings**, unique within a component. Option ids are `prefix + encodeURIComponent(value)`, so they are stable across result sets and across server and client.
- **Selection.** Single: `useControllableAction`. Set-valued: `useMultipleSelection` (a patch reducer over an optimistic set; details carry `added` / `removed`; stacked picks re-base). `useItemOrder` puts a set-valued `value` in document order (CheckboxGroup, ToggleGroup).
- **Keys.** `arrow-keys.ts` (conventions 3.10: orientation, RTL, modifiers, `loop`, disabled items stay reachable), `typeahead.ts` (500 ms prefix buffer; Menu, MultiSelect).
- **Async options.** Options are JSX children; the consumer owns Suspense (conventions 6). Only mounted options are known, so a **label cache** remembers the text of values whose option is not mounted, `Status` / `Empty` parts report loading, and the active option waits while the list loads.
- **SSR.** Registration runs in layout effects, so the server HTML has no active option and no registry; everything the server must render (ids, `aria-selected`, `tabIndex` in Tabs) comes from props and context, never from the registry.

What nothing has yet: a focusable **inline** list (every listbox is inside a popup, with focus elsewhere), range selection (Shift+Arrow, Shift+click, Ctrl+A), hierarchy (levels, expand), two-dimensional navigation, items that are not in the DOM (virtualization).

## 2. What the "collection base" is

**Internal hooks only, in a new `internal/collection/` folder. No public Collection API.** The public surface stays compound parts with JSX children, as everywhere else in the library.

Four pieces, each generalised from code that exists:

1. **Item registry**: model A's registry, with `parent` added (Tree levels, Grid rows and cells). Registered items in document order are the collection.
2. **Focus**: roving tabindex with real DOM focus for inline widgets, driven by the registry. Real focus is needed for cells that hold buttons or inputs, scrolls into view natively, and works with touch screen readers. `aria-activedescendant` stays only where focus must be elsewhere (Combobox, MultiSelect). **(research: AT support of both)**
3. **Navigation**: `arrow-keys.ts` and `typeahead.ts`, plus PageUp / PageDown and a 2D mode for Grid.
4. **Selection**: `useMultipleSelection` plus a range anchor. Selection is a request: `valueChangeAction`, optimistic, `data-pending` on the items a pending change touches.

Rules it must follow (all existing conventions, nothing new): action props and no `on*` for requests (2.1); every change in a transition with optimistic state (2.3, 3.2); focus and the active item are **urgent** state and never wait for an action (2.6); overlapping picks re-base (2.5); `aria-disabled` items stay reachable (3.6, 3.10); the library owns no Suspense boundary (6); server HTML is complete without effects (7); `transition` prop and `fsui-*` transition types (5).

**Existing components.** Combobox and MultiSelect move onto the generalised registry (they already share it; low risk). Menu, Menubar, Tabs, Accordion, Toolbar and ToggleGroup are **not** touched: model B works, is tested in three engines, and gains nothing from registration. Select and RadioGroup stay native.

**Virtualization.** A registry of mounted items cannot know items that are not mounted. First answer: CSS `content-visibility: auto`, which keeps every item in the DOM (so typeahead, Home / End, range selection and `aria-setsize` keep working) **(research)**. True windowing needs a data-driven `items` API; that is the moment to decide on a public Collection API, not now.

## 3. Proposed waves

Order: **Listbox → TagGroup → Tree**, then **Grid** as a second wave. Virtualization and drag and drop get their own issues later.

### 3.1 Listbox (first: smallest, proves registry + roving focus + selection + typeahead)

```tsx
<Listbox.Root multiple value={ids} valueChangeAction={async (next, details) => save(next)} name="people">
  <Listbox.Label>Assignees</Listbox.Label>
  <Listbox.List>
    <Listbox.Group>
      <Listbox.GroupLabel>Team</Listbox.GroupLabel>
      <Listbox.Option value="ann">Ann</Listbox.Option>
    </Listbox.Group>
  </Listbox.List>
</Listbox.Root>
```

- Value: `string | null`, or `string[]` with `multiple` (same as Combobox). `details.added` / `details.removed`.
- Option state: `data-selected`, `data-active`, `data-pending`, `data-disabled`. Form participation through `name` (hidden inputs, as MultiSelect).
- Parts and names mirror MultiSelect minus Trigger and Popup.

### 3.2 TagGroup (second: small, removal is a good optimistic showcase)

```tsx
<TagGroup.Root removeAction={async (value) => removeLabel(value)}>
  <TagGroup.Label>Labels</TagGroup.Label>
  <TagGroup.List>
    {labels.map((l) => (
      <TagGroup.Tag key={l.id} value={l.id}>{l.name}<TagGroup.Remove /></TagGroup.Tag>
    ))}
  </TagGroup.List>
</TagGroup.Root>
```

- The consumer renders the tags; the library holds no list. A removed tag is hidden optimistically while `removeAction` runs and comes back if it rejects.
- Keys: arrows between tags, Backspace / Delete removes, focus moves to the neighbour (the rules of `Combobox.Chips`, which then shares the code).
- No selection in v1: a selectable tag set is ToggleGroup or Listbox.

### 3.3 Tree (third: adds hierarchy and expand; the Suspense showcase)

```tsx
<Tree.Root expanded={open} expandedChangeAction={setOpen} value={file} valueChangeAction={openFile}>
  <Tree.Item value="src">
    <Tree.ItemLabel>src</Tree.ItemLabel>
    <Tree.Group>
      <Suspense fallback={<Spinner />}><Children of="src" /></Suspense>
    </Tree.Group>
  </Tree.Item>
</Tree.Root>
```

- Nesting in JSX is the hierarchy; `aria-level` comes from context, so the server HTML is correct.
- Two states: `expanded` (set of values) and selection (`value`, optional, single or `multiple`).
- Expanding is a transition. Children that load on expand suspend; the item shows `data-pending` and keeps its old state until they are ready, or the consumer's own `<Suspense>` shows a skeleton at once.

### 3.4 Grid (second wave: the largest)

```tsx
<Grid.Root value={rows} valueChangeAction={select} sort={sort} sortChangeAction={async (next) => refetch(next)}>
  <Grid.Header><Grid.Row><Grid.ColumnHeader column="name" sortable>Name</Grid.ColumnHeader></Grid.Row></Grid.Header>
  <Grid.Body>
    <Grid.Row value="1"><Grid.Cell>Ann</Grid.Cell></Grid.Row>
  </Grid.Body>
</Grid.Root>
```

- Native `<table>` elements with `role="grid"` **(research)**. Row selection and sorting are actions: the sort arrow moves at once, the rows keep the old order under `data-pending` until the new data arrives.
- A table with no interaction is not a component: it is a documented native `<table>` pattern, as Fieldset and Input are.

## 4. Questions for the user

**Q1. Public Collection API?**
- (a) Internal hooks only; components take JSX children. **Recommended.** Consistent with every existing component; nothing to keep stable.
- (b) Also a public data-driven API (`items` + a render function, as React Aria). Needed only for true windowing; costs a second way to write every component.

**Q2. Which components, in which order?**
- (a) Listbox → TagGroup → Tree now; Grid as the next wave; virtualization and drag and drop later. **Recommended.**
- (b) All four in one wave. Grid is as large as the other three together and would delay them.
- (c) Grid first. Highest demand, but it would be designing the base against its hardest client.

**Q3. Refactor existing components onto the base?**
- (a) Only Combobox and MultiSelect (they already share the registry). **Recommended.**
- (b) Also Menu, Tabs, Toolbar, ToggleGroup. One model everywhere, but it rewrites stable, cross-engine-tested code for no user-visible gain.
- (c) None; the base is used by new components only. Leaves two copies of the registry.

**Q4. How does a click select in a `multiple` Listbox (and Tree, Grid)?**
- (a) A click or Space toggles that item, as MultiSelect and checkboxes do; Shift+Arrow, Shift+click and Ctrl+A extend. **Recommended.** Works on touch, matches MultiSelect, is the APG's recommended model.
- (b) Desktop file-manager style: a click replaces the selection, Ctrl+click toggles, Shift+click extends.
- (c) Both, behind a prop. More surface; can be added later without breaking (a).

**Q5. Names.** `Listbox`, `TagGroup`, `Tree`, `Grid` **(recommended)**. Alternatives worth a word: `Table` or `DataGrid` instead of `Grid`.
