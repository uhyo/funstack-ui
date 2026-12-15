# #319: one way to say "one or many" (exploration for the user)

Question: Tree needs three selection modes (none, single, multiple). The proposed
`selectionMode` on Tree would sit beside `multiple` on Listbox and Combobox and `exclusive` on
Accordion and ToggleGroup. Should the existing components change so that the library says this
one way? Breaking changes are acceptable in the beta if documented.

## 1. What exists today

The rule (conventions 3.1): *a component that holds one value or a set has one boolean for the
mode it does not default to, in the platform's word; two modes that need a different anatomy
are two components.*

| Component | State | Default | How the other mode is chosen |
| --- | --- | --- | --- |
| `Accordion.Root` | which items are open | many | `exclusive` → one (`string \| null`) |
| `ToggleGroup.Root` | which items are pressed | many | `exclusive` → one |
| `Combobox.Root` | selection | one | `multiple` → `string[]` |
| `Listbox.Root` | selection | one | `multiple` → `string[]` |
| `Select` / `MultiSelect` | selection | | two components (native `<select>` vs a JS listbox) |
| `RadioGroup` / `CheckboxGroup` | checked | | two components (radios vs checkboxes) |
| `Menu.RadioGroup` / `Menu.CheckboxItem` | checked | | two parts |
| `Tabs.Root` | selected tab | one | no other mode |
| `TagGroup` | none | | no selection in v1 |
| `Tree.Root` (proposed) | selection, plus open branches | **none** | needs three modes |
| `Grid` (next wave) | selected rows | none | will need three modes |

Two different things hide in "one or many":

- **Selection**: the user picks items out of a collection; `aria-selected`; the `value` is what
  is selected. Combobox, Listbox, Tree, Grid.
- **Independent on/off items**: each item has its own state (open, pressed) and the only
  question is whether turning one on turns the others off. Accordion, ToggleGroup. "No
  selection" has no meaning here.

Only the first group has, or will have, a third mode.

## 2. Options

### A. Keep the flags; Tree alone gets `selectionMode`

```tsx
<Listbox.Root multiple>            <Combobox.Root multiple>
<Tree.Root selectionMode="multiple">   {/* "none" default, "single" */}
<Accordion.Root exclusive>         <ToggleGroup.Root exclusive>
```

- Rule: unchanged, plus "a component with three modes names the mode".
- Migration: none. No breaking change.
- For: `multiple` is HTML's word and what Base UI, Headless UI and MUI use; nothing shipped changes.
- Against: Listbox and Tree are siblings on the same base and spell the same mode two ways.
  Grid will be the second exception.

(A variant, Tree with `selectable` + `multiple` booleans, keeps the flag rule but allows the
meaningless `multiple` without `selectable` and needs a three-way union over two optional
booleans. Not recommended, and the user prefers the union.)

### B. `selectionMode` wherever the state is a selection; `exclusive` stays

```tsx
<Listbox.Root selectionMode="multiple">     {/* "single" default */}
<Combobox.Root selectionMode="multiple">    {/* "single" default */}
<Tree.Root selectionMode="multiple">        {/* "none" default, "single" */}
<Grid.Root selectionMode="multiple">        {/* "none" default, "single"; next wave */}
<Accordion.Root exclusive>  <ToggleGroup.Root exclusive>   {/* unchanged */}
```

| Component | Values | Default | `value` type |
| --- | --- | --- | --- |
| `Listbox.Root`, `Combobox.Root` | `"single" \| "multiple"` | `"single"` | `V \| null` / `readonly V[]` |
| `Tree.Root`, `Grid.Root` | `"none" \| "single" \| "multiple"` | `"none"` | no value props / `V \| null` / `readonly V[]` |

- Rule, rewritten: *a collection that holds a selection names its mode with `selectionMode`,
  fixed at mount, and the value type is a union discriminated on it. A group of independent
  on/off items (Accordion, ToggleGroup) has `exclusive`. Two anatomies are two components*
  (unchanged: Select / MultiSelect, RadioGroup / CheckboxGroup).
- Variant type names (9.4) stay: `ListboxRootSingleProps`, `ListboxRootMultipleProps`,
  `ComboboxRootSingleProps`, `ComboboxRootMultipleProps`; Tree adds `TreeRootNoneProps`.
- Migration (mechanical): the prop and the union's discriminant in two Roots; about 75 call
  sites in tests, docs examples and the playground (Combobox about 40, Listbox about 35);
  the Combobox and Listbox docs pages and the agent skill; `combobox.md` 15, `listbox.md`,
  conventions 3.1 and 9.4.1, `collection.md` 17.6. Internals keep their boolean. About one
  developer session plus review.
- Breaking for users: `<Combobox.Root multiple>` and `<Listbox.Root multiple>` become
  `selectionMode="multiple"`. A type error at every call site (the old prop no longer exists),
  and a development warning that names the new prop for untyped code. Nothing else changes:
  values, actions, details, data attributes.
- For: one word for one concept across every collection, present and planned; the boundary is
  easy to state (is the state a selection?); the modes read the same in Listbox, Tree and Grid;
  React Aria users know the name.
- Against: `multiple` on a combobox is the more familiar spelling and echoes `<select multiple>`;
  on Listbox and Combobox the prop has only two values, so it is a boolean written longer;
  defaults still differ by pattern (`"single"` vs `"none"`).

(A narrower B, Listbox / Tree / Grid only with Combobox keeping `multiple`, breaks less but
splits Listbox from Combobox and MultiSelect, which the docs present as the same listbox in
and out of a popup. Not recommended.)

### C. One mode prop on every component that holds one or many

```tsx
<Listbox.Root mode="multiple">   <Combobox.Root mode="multiple">   <Tree.Root mode="multiple">
<Accordion.Root mode="single">   <ToggleGroup.Root mode="single">   {/* replaces `exclusive` */}
```

- The name cannot be `selectionMode`: an accordion's open items and a toggle group's pressed
  buttons are not a selection. It would be a neutral word (`mode`, or Radix's `type`).
- Rule: replaced by "every one-or-many component has `mode`; the default is the pattern's".
- Migration: B plus Accordion and ToggleGroup (about 65 more call sites, two more docs pages,
  two design documents, `AccordionRootExclusiveProps` → `…SingleProps`).
- Breaking for users: B plus `exclusive` → `mode="single"`.
- For: one prop to learn.
- Against: the same prop would default to `"multiple"` on Accordion, `"single"` on Listbox and
  `"none"` on Tree, so reading a call site still needs the component's default; `"none"` is
  meaningless on four of the six; a neutral name says less than either `selectionMode` or
  `exclusive`; it gives up `exclusive`, which is the platform's own word for `<details name>`
  groups and what Accordion is built on.

## 3. Recommendation: B

- It makes the concept that actually has three modes (selection) consistent everywhere it
  exists, including the next wave's Grid, with one breaking rename in two components.
- It leaves Accordion and ToggleGroup alone for a reason that can be stated in one sentence,
  rather than as an exception: their items are not selected, they are open or pressed.
- C buys a uniform prop name but not uniform meaning or defaults.
- A is the right choice only if not breaking `multiple` outweighs consistency.

If B: do the rename as its own small step **before** Tree is implemented (Tree then follows the
rule from its first release), in one release, with a "Breaking" note in the release notes and a
development warning for the old prop kept for the rest of the beta.
