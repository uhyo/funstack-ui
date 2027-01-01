# Tree

Status: **accepted** (#319; decided by the user on 2026-12-15); implemented in `packages/ui/src/tree/` (#319). The third component on the collection base
(`design/collection.md`, conventions 17), after Listbox and TagGroup.

Inputs: `docs/vision.md`, `design/conventions.md` (3.2, 3.7, 5, 6), `design/collection.md`,
`docs/research/collection-base.md` (sections 3, 6, 8, 9), `design/components/listbox.md`, the
WAI-ARIA APG Tree View pattern and its navigation example, prior art (React Aria `Tree`, Ark UI
`TreeView`, Base UI, VS Code's explorer).

What it is: a hierarchy of items the user walks with the arrow keys, opening and closing
branches, optionally selecting items: a file explorer, a navigation outline, a category picker.
There is no native tree element. Nested `<details>` is exposed as disclosures, with no levels
and no arrow keys (research 3.1), so this is an ARIA `tree` on plain elements with real focus.

A "section N" below is a section of this document; "17.x" is `design/collection.md`.

## 1. Anatomy

```tsx
import { Tree } from "@funstack/ui/tree";

<Tree.Root defaultOpen={["src"]} selectionMode="single" value={file} valueChangeAction={openFile}>
  <Tree.Label>Files</Tree.Label>
  <Tree.List className="tree">
    <Tree.Item value="src" branch>
      <Tree.Row><Tree.Indicator />src</Tree.Row>
      <Tree.Group>
        <Tree.Item value="src/index.ts"><Tree.Row>index.ts</Tree.Row></Tree.Item>
        <Tree.Item value="src/lib" branch>
          <Tree.Row><Tree.Indicator />lib</Tree.Row>
          <Tree.Group>
            <Suspense fallback={<Tree.Status>Loading…</Tree.Status>}>
              <Files of="src/lib" />   {/* use(files) → <Tree.Item> list */}
            </Suspense>
          </Tree.Group>
        </Tree.Item>
      </Tree.Group>
    </Tree.Item>
    <Tree.Item value="README.md"><Tree.Row>README.md</Tree.Row></Tree.Item>
  </Tree.List>
</Tree.Root>
```

A tree from data is one recursive component:

```tsx
function Node({ node }: { node: FileNode }) {
  return (
    <Tree.Item value={node.path} branch={node.children !== undefined}>
      <Tree.Row><Tree.Indicator />{node.name}</Tree.Row>
      <Tree.Group>{node.children?.map((child) => <Node key={child.path} node={child} />)}</Tree.Group>
    </Tree.Item>
  );
}
```

Rendered HTML (`src` open, `src/lib` closed, `src/index.ts` selected):

```html
<div id="_r_1_-label">Files</div>
<div role="tree" tabindex="0" aria-labelledby="_r_1_-label" class="tree">
  <div role="none">
    <div role="treeitem" id="_r_1_-item-src" tabindex="-1" aria-level="1" aria-expanded="true"
         aria-selected="false" data-open="">src</div>
    <div role="group">
      <div role="none">
        <div role="treeitem" id="_r_1_-item-src%2Findex.ts" tabindex="-1" aria-level="2"
             aria-selected="true" data-selected="">index.ts</div>
      </div>
      <div role="none">
        <div role="treeitem" id="_r_1_-item-src%2Flib" tabindex="-1" aria-level="2"
             aria-expanded="false" aria-selected="false">lib</div>
        <!-- the Group of a closed branch renders nothing -->
      </div>
    </div>
  </div>
  …
</div>
```

| Part | Element | Role | Renders from | Notes |
| --- | --- | --- | --- | --- |
| `Root` | none | | | Owns `useId`, the open set, the selection, the registry, the range anchor. No `ref`, `className`, `style`. |
| `Label` | `div` | | Root state | `id` → the List's `aria-labelledby`. Its click focuses the List. Optional: `aria-label` on the List works. |
| `List` | `div` | `tree` | registry counts, Root state | The container of 17.4: `tabindex="0"`, the key handler, `aria-multiselectable` with multiple selection, `aria-busy` while loading or not settled, `data-empty`, `data-pending`, `data-disabled`. |
| `Item` | `div` | `none` | | One node: `value` required, `branch` for a node that has or may have children, `label`, `disabled`. Provides its value and level to the parts inside it (17.2 rule 5). Holds the `Row` and, for a branch, the `Group`. |
| `Row` | `div` | `treeitem` | optimistic open and selection; shown open for `aria-expanded` | The focusable element and the item's name. `tabindex="-1"`, `id`, `aria-level`, `aria-expanded` on a branch, `aria-selected` when selection is on, `aria-disabled`, `data-open`, `data-selected`, `data-pending`, `data-disabled`. Content must not be interactive, except that the Row itself may be a link (section 7). |
| `Indicator` | `span` | none (`aria-hidden`) | optimistic open | Inside a `Row`: the chevron. A press on it opens or closes the branch and does nothing else. On a leaf it renders an element with no behaviour, so rows line up. `data-open`. |
| `Group` | `div` | `group` | **shown** (deferred) open | The children of a branch, a sibling after the Row. Renders nothing while the branch is closed; `keepMounted` keeps them in a hidden `<Activity>`. `transition` (section 9). In a leaf Item it renders nothing. |
| `Status` | `div` | `none` | | The Suspense fallback inside the List or a Group; marks that container `aria-busy`. |
| `Empty` | `div` | | registry counts | A sibling after the List; renders when no item is mounted and nothing loads (as `Listbox.Empty`). |

A part that needs its owner throws without it (conventions 1.1): a `Row` or a `Group` outside an
`Item`, an `Indicator` outside a `Row`, any part outside the Root. An `Item` outside the List,
an `Empty` inside it and a `Group` in an Item without `branch` are development warnings.

Why this shape:

- **Nesting in JSX is the hierarchy.** An Item reads its level from context, so `aria-level`
  is in the server HTML and nothing is computed from the DOM.
- **The `treeitem` is the Row, and the Group is its sibling, not its child.** A treeitem's
  name comes from its content. If the Group were inside it, a branch's name would be the text
  of its whole subtree, and its focus ring and hover would cover the subtree. The APG's
  navigation example has the same two elements and ties them with `aria-owns`; that puts the
  group back into the name computation, so this design uses explicit `aria-level` instead.
- **`branch` is a prop, not a second part.** A closed branch has no mounted children, and
  children that load on open do not exist yet, so the library cannot tell a branch from a leaf
  by looking. A prop keeps a recursive component to one shape.
- **`Indicator` is a part** because with selection on, a press on the row selects, and the
  pointer needs its own target to open a branch. It is hidden from assistive technology: the
  Row's `aria-expanded` says the same, and the keyboard has the arrow keys.
- **`div`s, not `ul` / `li`**: the roles replace the list semantics either way, and there is no
  list marker to reset.

## 2. States

| State | Owner | Kind | Lane | Notes |
| --- | --- | --- | --- | --- |
| `open` | Root | the values of the open branches, a set | transition, optimistic | Library-owned. Rows render the optimistic set; Groups render the deferred committed set (conventions 3.2). |
| `value` | Root | none; `V \| null`; or `V[]` in pick order | transition, optimistic | Only with `selectionMode` `"single"` or `"multiple"`. 17.6. |
| focused item | DOM | | urgent | Real focus (17.4). |
| last-focused item, range anchor and base | Root (refs) | | urgent | Internal. |
| `pending` | Root | an open or value action is in flight, or a Group's content is still on its way | | On the List and the Label; per Row as section 3 and 17.6 rule 7. |
| `loading` | per container | a `Status` is mounted in the List or in a Group | | `aria-busy` on that container. |

## 3. Opening and closing

`open` / `defaultOpen` / `openChangeAction`: a set-valued state under the shared rules
(conventions 2.2, 2.5, 3.3), as `Accordion.Root`'s `value`. The word is `open`, the library's
one word for disclosure state (conventions 4.1); the ARIA attribute is `aria-expanded`.

- **A change is a request**: `openChangeAction(next, { added, removed, reason: "activate" })` in
  the Root's transition, awaited; a rejection, or a controlled parent that does not adopt,
  rolls it back.
- **The Row answers at once.** `data-open` and `state.open` are optimistic: the chevron turns
  in the event's commit. They get no view transition; animate them with CSS (conventions 3.2).
- **The Group follows the committed state** through `useDeferredValue`, so its content may
  suspend without a fallback: the branch keeps looking closed, the Row shows `data-pending`,
  and the children appear when they are ready. `aria-expanded` follows the **shown** Group,
  not the optimistic value: assistive technology hears "expanded" when there is something to
  walk into.
- **Children that load.** Two choices, both the consumer's (conventions 6):
  - no boundary: the open waits for the data under `data-pending`;
  - a `<Suspense>` inside the Group with a `Tree.Status` fallback: the Group opens at once,
    `aria-busy`, with the skeleton; the items replace it. This is the one to use when loading
    is slow, because the branch reads as expanded and busy instead of silent.
- **A closed branch's children are not mounted.** `keepMounted` on the Group renders them in
  `<Activity mode="hidden">`: their state survives and React pre-renders them at low priority,
  which also starts their data loading before the user opens the branch (conventions 3.7,
  `boolean` only). Hidden items are not registered (17.3 rule 3).
- **`disabled`** on an Item: the user can neither open nor close it, nor select it. Its Row is
  still reachable. A disabled open branch stays open, so its children stay reachable.

## 4. Selection

`selectionMode` on the Root, fixed at mount:

| `selectionMode` | `value` | Row |
| --- | --- | --- |
| `"none"` (default) | no `value` props | no `aria-selected` |
| `"single"` | `V \| null` | `aria-selected` on every Row |
| `"multiple"` | `readonly V[]`, pick order | the same, and `aria-multiselectable` on the List |

The rules are 17.6, unchanged, over the tree's sequence (the mounted items in document order):

- A **pick** (section 5) selects in single mode and toggles in multiple mode. Branches and
  leaves are picked alike.
- **Ranges cross levels.** Shift+arrow, Shift+click and Shift+Space select every enabled item
  between the anchor and the focused item in document order, whatever their depth. Ctrl+A
  takes every enabled mounted item.
- **Items of a closed branch are not in a range** (they are not mounted), and selecting a
  branch does not select its children.
- **A selected item whose branch closes stays selected** (17.2 rule 3). Nothing marks the
  closed ancestor; a consumer who wants a hint derives it from `state.value`.
- Opening and selecting are independent dispatches with independent rollbacks.

`selectionMode` is the prop of every collection that holds a selection (conventions 3.1).
Listbox and Combobox have `"single"` and `"multiple"`; Tree adds `"none"` and defaults to it,
because a navigation tree selects nothing and its Rows must not say `aria-selected="false"`.
Tree has no `multiple` alias.

## 5. Pointer, keyboard and focus

**The row's own action** (a click on the Row, Enter, Space):

| | Branch | Leaf |
| --- | --- | --- |
| `selectionMode="none"` | open or close it | nothing |
| `"single"`, `"multiple"` | pick it (17.6 rule 4) | pick it |
| the Row is a link (section 7) | the browser follows the link | the same |

A press on the `Indicator` always opens or closes its branch and never picks.

Keys are handled on the List. "Forward" is ArrowRight, ArrowLeft under `rtl`.

| Key | Behaviour |
| --- | --- |
| ArrowDown / ArrowUp | next / previous item of the sequence (17.7; `loop`, default `false`) |
| Forward arrow | closed branch: open it. Open branch with a mounted child: focus the first child. Otherwise nothing |
| Backward arrow | open branch that can close: close it. Otherwise (a closed branch, a leaf, a disabled open branch, a disabled Root): focus the parent item; nothing at the top level |
| Home / End | first / last item of the sequence |
| PageDown / PageUp | ten items, clamped |
| Enter, Space | the row's own action (above) |
| `*` | open every closed, enabled branch among the focused item's siblings, the focused item included: one dispatch; none when nothing is to open |
| Shift + a move key, Shift+Space, Ctrl+A / Meta+A | `"multiple"`: the range gestures of 17.6 rule 5 |
| Printable character (not `*`) | typeahead over the sequence (17.7); it moves focus only |
| Tab / Shift+Tab | leaves the Tree (one Tab stop, 17.4) |
| Escape | not handled |

- "Open" and "closed" in the arrow rows are the **optimistic** state: the Backward arrow on a
  branch whose open is still pending closes it again. Moving into children needs them mounted.
- Every key in the table prevents its default, except Tab, Escape, and Enter on a link Row.
- Disabled items are reached by every move key (3.10 rule 3).

**Focus repair** (17.5). When the focused item leaves the sequence, focus moves before paint
to: its next sibling, else its previous sibling, else its parent item, applying the same from
the parent upward if the parent is gone too; with nothing left, to the List.

- **A branch closes around focus** (a press on an ancestor's Indicator, a controlled parent,
  `*` rolled back): every sibling is gone with it, so focus lands on the closed branch's Row.
- **The consumer removes the focused item**: its next sibling takes focus, as in a file
  explorer.
- An item that comes back takes no focus. Chromium's `focusout` / `focusin` on a keyed reorder
  changes nothing (17.4 rule 7).

## 6. ARIA

| Part | Attributes |
| --- | --- |
| List | `role="tree"`, `tabindex`, `aria-labelledby` → the Label while mounted, `aria-multiselectable="true"` in multiple mode, `aria-busy`, `aria-disabled`. Dev warning without an accessible name |
| Item | `role="none"` |
| Row | `role="treeitem"`, `id` (from the value), `aria-level` (from context, 1-based), `aria-expanded` on a branch (`"true"` / `"false"`, the shown Group), `aria-selected` `"true"` / `"false"` when selection is on (optimistic), `aria-disabled` |
| Group | `role="group"`, `aria-busy="true"` while a `Status` is mounted in it |
| Indicator | `aria-hidden="true"` |
| Status | `role="none"` |

- **No `aria-setsize` / `aria-posinset`.** Every sibling of a shown item is in the DOM, so the
  browser computes them. A consumer who pages a branch's children passes its own on the Row.
- **No `aria-owns`** (section 1).
- No built-in announcement: opening changes `aria-expanded` on the focused Row.

## 7. Links: navigation trees

A Row may be a link: `<Tree.Row render={<a href="/docs/intro" />}>`, or a router's link
component. It is then `a[role=treeitem]`, the APG's navigation tree.

- **Following the link is the browser's.** A click, a middle click, Ctrl+click and Enter do
  what they do on any link; the library handles none of them and neither opens nor picks.
  Space calls the link's `click()`.
- **A branch that is a link** opens and closes through its `Indicator` and the arrow keys.
- The consumer marks the current page with `aria-current="page"` on the Row.
- A link Row is for `selectionMode="none"`; with selection on, a dev warning.
- No other interactive content goes inside a Row: a button there is not exposed as a button.
  Rows with their own actions are a treegrid, which waits for Grid (section 11).

## 8. Server rendering, JS-free

- **Server HTML is complete**: roles, levels, `aria-expanded`, the open branches' children,
  `aria-selected`, one Tab stop. Closed branches' children are not in it.
- **A branch that hydrates late** (a `<Suspense>` in a Group whose content is still loading on
  the client) keeps its server HTML through an open, a close or a pick elsewhere in the tree
  (17.11). Rows and Indicators read the optimistic open set and the selection from the Root's
  store; Groups and `aria-expanded` read the shown set from context, which changes in the open
  action's transition only. That transition, and the one that ends a pick (`data-pending`
  clearing), commits only once the late branch has hydrated; the Row's
  `data-open`, the optimistic selection and the undo of a failed change do not wait (17.11
  rule 5).
- **Before hydration** the List takes focus and nothing else happens (17.9). A pointer can
  follow a link Row; the keyboard cannot reach one, because Rows are `tabindex="-1"`. Stated
  cost of one Tab stop.
- **There is no JS-free Tree.** An outline that must work without JavaScript is nested
  `<details>` (or `Collapsible`): every summary is a Tab stop, find-in-page opens branches, and
  it is exposed as disclosures, which is the honest description of what it then is. The docs
  show it as a recipe next to Tree. It is not a mode of this component, because its markup,
  keyboard model and semantics are all different.
- **Forms.** No `name` in v1. A consumer renders hidden inputs from the Root's `state.value`.

## 9. ViewTransition

`Tree.Group` is a content region and takes `transition` (conventions 5.2), as `Tabs.Panel`
does: its mount and unmount happen in the commit that adopts the deferred open state, which is
a transition for `<ViewTransition>`, so the enter and exit play. This is not the optimistic
commit: the Row's `data-open` flips in the sync lane and never starts a view transition (the
finding of `design/components/tag-group.md` 8), and the Group is not rendered from it.

Rows and Items have no `transition` prop (17.8). Transition types (conventions 5.3):
`fsui-tree` on every dispatch; `fsui-tree-open` / `fsui-tree-close` when `details.added` /
`details.removed` of an open dispatch is not empty; `fsui-tree-select` / `fsui-tree-deselect`
for a value dispatch, as Listbox.

## 10. Props and types

```ts
export interface TreeOpenChangeDetails<V extends string = string> extends ActionDetails {
  readonly reason: ChangeReason;          // "activate"
  readonly added: readonly V[];           // branches this dispatch opened
  readonly removed: readonly V[];         // branches this dispatch closed
}
// TreeValueChangeDetails / TreeMultipleValueChangeDetails<V>: as Listbox's, without `valid`.

// The variants are named as conventions 9.4: Base, then one interface per selectionMode.
export interface TreeRootBaseProps<V extends string = string> {
  /** Controlled open branches. */
  open?: readonly V[];
  /** Default `[]`. */
  defaultOpen?: readonly V[];
  openChangeAction?: ChangeAction<InferredValue<V>[], TreeOpenChangeDetails<InferredValue<V>>>;
  /** Wrap from the last item to the first and back. Default `false`. */
  loop?: boolean;
  /** Nothing dispatches; the items stay reachable. */
  disabled?: boolean;
}

export interface TreeRootNoneProps<V extends string = string> extends TreeRootBaseProps<V> {
  selectionMode?: "none";
  value?: never;
  defaultValue?: never;
  valueChangeAction?: never;
  children?: StateValue<ReactNode, TreeRootState<V, undefined>>;
}
export interface TreeRootSingleProps<V extends string = string> extends TreeRootBaseProps<V> {
  selectionMode: "single";
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<InferredValue<V> | null, TreeValueChangeDetails>;
  children?: StateValue<ReactNode, TreeRootState<V, InferredValue<V> | null>>;
}
export interface TreeRootMultipleProps<V extends string = string> extends TreeRootBaseProps<V> {
  selectionMode: "multiple";
  value?: readonly V[];
  defaultValue?: readonly V[];
  valueChangeAction?: ChangeAction<InferredValue<V>[], TreeMultipleValueChangeDetails<InferredValue<V>>>;
  children?: StateValue<ReactNode, TreeRootState<V, readonly InferredValue<V>[]>>;
}
export type TreeRootProps<V extends string = string> =
  | TreeRootNoneProps<V>
  | TreeRootSingleProps<V>
  | TreeRootMultipleProps<V>;

export interface TreeRootState<V extends string, Value> {
  /** Optimistic open branches. */
  readonly open: readonly V[];
  /** Optimistic selection; `undefined` with `selectionMode="none"`. */
  readonly value: Value;
  readonly pending: boolean;
  readonly disabled: boolean;
}

export interface TreeItemProps<V extends string = string> {  // + the `div` pass-through props
  value: V;
  /** This item has, or may have, children: it renders `aria-expanded` and a `Group`. */
  branch?: boolean;
  /** Typeahead text. Default: the Row's trimmed text, leaving out `aria-hidden` content (the Indicator's chevron). */
  label?: string;
  disabled?: boolean;
}

export interface TreeItemState {   // the Item's own element (`role="none"`): static
  readonly value: string;
  readonly level: number;
  readonly branch: boolean;
  readonly disabled: boolean;
}

export interface TreeRowState {
  readonly value: string;
  readonly level: number;       // 1-based
  readonly branch: boolean;
  readonly open: boolean;       // optimistic; `false` on a leaf
  readonly selected: boolean;   // optimistic; `false` with no selection
  readonly pending: boolean;    // its open or its selection is on its way
  readonly disabled: boolean;
}

export interface TreeGroupState {
  readonly open: boolean;       // shown
}
export interface TreeGroupProps {                            // + the `div` pass-through props
  keepMounted?: boolean;
  transition?: TransitionProp;  // conventions 5.2
}
```

`state.level` is how a stylesheet indents a full-width row: `style={({ level }) => ({
paddingInlineStart: level * 16 })}`, or the `[aria-level="2"]` selector. The library sets no
style and no custom property for it.

## 11. Large trees, and what is not in v1

- **Cost follows what is shown.** Closed branches are not mounted, so a tree of 100,000 nodes
  with a few hundred shown costs a few hundred. An arrow key renders nothing (17.4). Opening or
  selecting renders the Rows it changes only (17.11). The `content-visibility` recipe of 17.8 applies to Rows.
- **Not in v1:**
  - drag and drop, and JS windowing (their own issues, 17.8);
  - a treegrid: rows with buttons, menus or columns (with Grid);
  - selecting a branch together with its children, tri-state branches;
  - selection that follows focus;
  - form participation (`name`, `required`), `readOnly`;
  - an `Empty` per branch; `aria-setsize` for paged children;
  - a JS-free mode (section 8); `experimental_focusGroup` (no tree token, research 2.2).

## 12. Async walkthroughs

1. **Open a branch whose children load, with a `Status`.** Forward arrow on "lib": the chevron
   turns, the Group mounts with the skeleton, `aria-expanded="true"`, `aria-busy` on the
   Group. Forward arrow again: nothing yet (no child). The items arrive; Forward arrow focuses
   the first.
2. **The same with no boundary.** The chevron turns, the Row shows `data-pending`, the branch
   stays closed (`aria-expanded="false"`) until the children are ready, then opens whole.
   Backward arrow meanwhile cancels the open.
3. **`openChangeAction` rejects.** The chevron turns back; if the Group had opened it closes,
   and focus inside it moves to the branch's Row.
4. **Close a branch around focus.** A press on an ancestor's Indicator: the subtree leaves in
   the deferred commit, focus goes to that ancestor's Row in the same commit.
5. **The data changes in a transition** (a rename, a refetch). Old items stay until the new
   ones are ready; a focused item that is gone hands focus to its next sibling.
6. **Select while an open is pending.** Independent dispatches; each settles alone.

## 13. To verify in a browser at implementation

- Chromium, Firefox and WebKit compute the level and the position in set of a Row from the
  `tree` / `none` / `treeitem` + `group` structure with explicit `aria-level` (the
  accessibility tree where it can be read).
- VoiceOver (macOS, iOS), NVDA, JAWS: a branch's name is its Row's text only; level and
  "expanded / collapsed" are spoken; the sibling Group is entered with the arrow keys. A human
  task; if a reader needs `aria-owns` to connect them, the design is amended.
- The focus repair when a Group unmounts, and when it is hidden by `keepMounted`'s
  `<Activity>`, runs before paint in the three engines.
- `Tree.Group transition` plays the enter and the exit on open and close, including on the
  urgent path (no `openChangeAction`).
- A link Row: Enter, click, middle click and Ctrl+click follow the link with no library
  interference; Space follows it.
- axe: `aria-required-children` and `aria-required-parent` pass with the `role="none"` Items
  and a `Status` inside a busy Group.
- 3,000 mounted Rows: an arrow key renders no Row; one open and one pick render only the Rows
  they change.
