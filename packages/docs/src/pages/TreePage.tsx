import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { TreeDetailsOutline } from "../examples/TreeDetailsOutline.js";
import { TreeFileBrowser } from "../examples/TreeFileBrowser.js";
import { TreeNavigation } from "../examples/TreeNavigation.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function TreePage() {
  return (
    <DocPage
      title="Tree"
      description="A hierarchy the user walks with the arrow keys: a file browser, a navigation outline, a category picker. One Tab stop with real focus, branches that open optimistically and load their children inside Suspense, no selection, single or multiple selection with ranges across levels, link rows, and a ViewTransition per branch."
    >
      <p className="page-intro">
        A hierarchy of items the user walks with the arrow keys, opening and closing branches and
        optionally selecting items: the WAI-ARIA Tree View pattern. There is no native tree element,
        so this is an ARIA <code>tree</code> on plain elements with real focus: the List is the one
        Tab stop and hands focus to a Row. Opening a branch and selecting are transitions with
        optimistic state, and a branch's children can load inside <code>Suspense</code> when it
        opens.
      </p>

      <Example file="TreeFileBrowser.tsx" css="tree.css">
        <TreeFileBrowser />
      </Example>

      <Callout title="Tree or nested details">
        <p>
          A tree needs JavaScript: before hydration its rows cannot be reached with the keyboard. An
          outline that must work without JavaScript is nested <code>&lt;details&gt;</code> (or{" "}
          <a href="/components/collapsible">Collapsible</a>), shown in{" "}
          <a href="#without-javascript">Without JavaScript</a> below. Every summary is then a Tab
          stop, find-in-page opens branches, and assistive technology hears disclosures, not a tree.
          For a flat list use <a href="/components/listbox">Listbox</a>.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Tree } from "@funstack/ui/tree";

<Tree.Root selectionMode="single" defaultOpen={["src"]} valueChangeAction={openFile}>
  <Tree.Label>Files</Tree.Label>                                {/* div */}
  <Tree.List>                                                    {/* div role=tree tabindex=0 */}
    <Tree.Item value="src" branch>                               {/* div role=none */}
      <Tree.Row>                                                 {/* div role=treeitem tabindex=-1 */}
        <Tree.Indicator>›</Tree.Indicator>                       {/* span aria-hidden */}
        src
      </Tree.Row>
      <Tree.Group>                                               {/* div role=group, a sibling of the Row */}
        <Suspense fallback={<Tree.Status>Loading…</Tree.Status>}>
          <Children folder="src" />                              {/* more Tree.Item */}
        </Suspense>
      </Tree.Group>
    </Tree.Item>
  </Tree.List>
  <Tree.Empty>No files.</Tree.Empty>                             {/* after the List */}
</Tree.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Nesting in JSX is the hierarchy.</strong> An Item reads its level from the Item
          around it, so <code>aria-level</code> is in the server HTML. A recursive component keeps
          one shape: mark an Item that has, or may have, children with <code>branch</code>.
        </li>
        <li>
          <strong>The Row is the treeitem</strong>: the focusable element and the item's name. The
          Group is its sibling, not its child, so a branch's name is its own text and its focus ring
          covers its own row. Row content must not be interactive, except that the Row itself may be
          a link.
        </li>
        <li>
          <strong>Indicator is the pointer's way to open and close</strong> when a press on the Row
          selects. It is hidden from assistive technology (the Row's <code>aria-expanded</code> says
          the same). On a leaf it renders an element with no behaviour, so rows line up.
        </li>
        <li>
          <strong>Status is the Suspense fallback inside the List or a Group</strong>: that
          container is <code>aria-busy</code> while it is mounted.{" "}
          <strong>Empty goes after the List</strong> and renders only when no item is mounted and
          nothing is loading.
        </li>
        <li>
          Indent with the Row's <code>level</code> (its state) or <code>[aria-level]</code>: the
          library sets no style.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Opening and closing</h4>
      <p>
        The open branches are a set of Item values (<code>open</code> / <code>defaultOpen</code> /{" "}
        <code>openChangeAction</code>). Rows render it optimistically: <code>data-open</code> flips
        at the press, so a chevron turns at once. Groups render the committed set, and the Row's{" "}
        <code>aria-expanded</code> follows the Group. So children that suspend with no boundary keep
        the branch closed under the Row's <code>data-pending</code> until they are ready, then the
        branch opens whole; a <code>Suspense</code> with a <code>Tree.Status</code> fallback inside
        the Group opens it at once with the loading row instead. A closed branch's children are not
        rendered (<code>keepMounted</code> keeps them in a hidden <code>&lt;Activity&gt;</code>).
      </p>
      <h4>Selection</h4>
      <p>
        <code>selectionMode</code> is <code>"none"</code> by default: a navigation tree, with no{" "}
        <code>aria-selected</code> at all, where a click, Enter or Space on a branch's Row opens or
        closes it. With <code>"single"</code> or <code>"multiple"</code> (fixed at mount) the same
        gestures select the item, a branch included, and do not open it: the Indicator, the arrow
        keys and <code>*</code> open. In multiple mode Shift ranges run over the shown items across
        levels, as the user sees them; Ctrl+A selects every enabled mounted item. A selected item
        stays selected when its branch closes.
      </p>
      <h4>Links</h4>
      <Example file="TreeNavigation.tsx" css="tree.css">
        <TreeNavigation />
      </Example>
      <p>
        A Row may be a link: <code>{'<Tree.Row render={<a href="/docs/intro" />}>'}</code>, or your
        router's link component. Following it is the browser's: a click, a middle click, Ctrl+click
        and Enter do what they do on any link, and the library neither opens nor selects. Space
        clicks it. A branch that is a link opens and closes through its Indicator and the arrow
        keys. Mark the current page with <code>aria-current="page"</code>. Link rows are for{" "}
        <code>selectionMode="none"</code>; with selection on a development warning is logged.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Tree.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "selectionMode",
            type: '"none" | "single" | "multiple"',
            default: '"none"',
            description:
              'No selection, one item (`V | null`) or several (an array in pick order). Fixed at mount: changing it later logs a development error. It narrows the types of `value`, `defaultValue` and `valueChangeAction`, which exist only with `"single"` and `"multiple"`.',
          },
          {
            name: "open",
            type: "readonly V[]",
            description:
              "Controlled open branches. undefined means uncontrolled. A value with no mounted branch is kept. `V` is the item value type: a declared union you pass is kept, a literal is `string` ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultOpen",
            type: "readonly V[]",
            default: "[]",
            description: "Initial open branches in uncontrolled mode.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<V[], TreeOpenChangeDetails<V>>",
            description: (
              <>
                Runs in the Root's transition whenever the user opens or closes branches; sync,
                async or a Server Function. Rejections reach the nearest Error Boundary and roll
                that change back. <code>details</code> is{" "}
                <code>{"{ reason, added, removed }"}</code> (and the virtual <code>event</code>):{" "}
                <code>reason</code> is <code>"activate"</code>; <code>added</code> /{" "}
                <code>removed</code> are the branches this dispatch opened and closed (
                <code>*</code> opens several at once). Persist the diff, not <code>next</code>.{" "}
                {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "value",
            type: 'V | null ("single"), or readonly V[] ("multiple")',
            description:
              "Controlled selection; `null` (or `[]`) selects nothing. undefined means uncontrolled. A value with no mounted item is kept.",
          },
          {
            name: "defaultValue",
            type: 'V | null ("single"), or readonly V[] ("multiple")',
            default: "null, or []",
            description: "Initial selection in uncontrolled mode.",
          },
          {
            name: "valueChangeAction",
            type: 'ChangeAction<V | null, TreeValueChangeDetails> ("single"), or ChangeAction<V[], TreeMultipleValueChangeDetails<V>> ("multiple")',
            description: (
              <>
                Runs in the Root's transition whenever the selection changes. Rejections reach the
                nearest Error Boundary and roll that change back. <code>details</code> is{" "}
                <code>{"{ reason }"}</code>, plus <code>{"{ added, removed }"}</code> in multiple
                mode: <code>reason</code> is <code>"activate"</code> for a pick, a range or
                select-all. There is no <code>valid</code>: a Tree is not a form control.{" "}
                {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "loop",
            type: "boolean",
            default: "false",
            description:
              "ArrowDown / ArrowUp wrap from the last item to the first and back. Home, End and PageUp / PageDown never wrap.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Nothing dispatches: no open, no close, no pick, and a link Row stops navigating (its click is cancelled, as on a disabled Item's link Row). The List stays a Tab stop and the move keys still work; `aria-disabled` on the List and every Row.",
          },
          ...functionProps(
            "TreeRootState",
            "The parts. The function form receives the optimistic state; must not suspend.",
          ).filter((row) => row.name === "children"),
        ]}
      />
      <PartFacts
        state={
          "`TreeRootState` is `{ open, value, pending, disabled }`; `open` is the optimistic open set; `value` the optimistic selection (`V | null`, `readonly V[]`, or `undefined` with no selection); `pending` is true while an open or a selection is on its way: an `openChangeAction` or `valueChangeAction` dispatched through this Root is in flight, or an opened Group's content is still arriving (also with no `openChangeAction`, when the children suspend)."
        }
        owned={"none: the Root renders no element (no `ref`, `className`, `style` or `render`)."}
        note={
          "No `name`: a Tree submits nothing. Render your own hidden inputs from `state.value` if a form needs it."
        }
      />

      <h4>
        <code>Tree.Label</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("TreeLabelState", "Content, or a function of the state."),
          renderProp("div", "TreeLabelState"),
        ]}
      />
      <PartFacts
        state={"`TreeLabelState` is `{ disabled, pending }`, the Root's."}
        owned={"`id`, `onClick` (focuses the List), `data-disabled`, `data-pending`."}
        note={"Optional: an `aria-label` on the List names it too."}
      />

      <h4>
        <code>Tree.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("TreeListState", "The top-level Items and the Status fallback."),
          renderProp("div", "TreeListState"),
        ]}
      />
      <PartFacts
        state={
          "`TreeListState` is `{ empty, pending, disabled }`; `empty`: no item is mounted and nothing is loading."
        }
        owned={
          '`id`, `role="tree"`, `tabIndex` (`0`; the library writes `-1` while a Row has focus, so Shift+Tab leaves), `aria-multiselectable`, `aria-labelledby` (the Label while one is mounted; token-merged), `aria-describedby` (the Empty while it renders; token-merged), `aria-busy` (while a Status is mounted directly in the List, and in the server HTML until hydration), `aria-disabled`, `onKeyDown`, `data-empty`, `data-pending`, `data-disabled`. `onFocus` and `onBlur` are yours.'
        }
        note={
          "In development a List with no accessible name (no Label, `aria-label` or `aria-labelledby`) logs a warning."
        }
      />

      <h4>
        <code>Tree.Item</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The value this item stands for; unique within the Tree (a duplicate logs a development error). Also the fragment of its Row's `id`.",
          },
          {
            name: "branch",
            type: "boolean",
            default: "false",
            description:
              "The item has, or may have, children: its Row renders `aria-expanded` and its Group renders them. A closed or not yet loaded branch has no children to detect, so this is a prop.",
          },
          {
            name: "label",
            type: "string",
            default: "the Row's text",
            description:
              "The item's text for typeahead. Renders nothing. The default leaves out `aria-hidden` content such as the Indicator.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Neither opened, closed nor selected; still reached by the move keys and typeahead and focusable (`aria-disabled`). An open disabled branch stays open, so its children stay reachable. A disabled link Row does not navigate.",
          },
          ...functionProps("TreeItemState", "The Row and, for a branch, the Group."),
          renderProp("div", "TreeItemState"),
        ]}
      />
      <PartFacts
        state={
          "`TreeItemState` is `{ value, level, branch, disabled }`: static, so the Item does not re-render when the open set or the selection changes."
        }
        owned={'`role="none"`.'}
        note={
          "An Item outside the List logs a development warning. The Item's element holds its Row and Group; style the Row, not the Item."
        }
      />

      <h4>
        <code>Tree.Row</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("TreeRowState", "Non-interactive content, or a function of the state."),
          renderProp(
            "div",
            "TreeRowState",
            "`render={<a href />}` (or a router link) makes a link Row.",
          ),
        ]}
      />
      <PartFacts
        state={
          "`TreeRowState` is `{ value, level, branch, open, selected, pending, disabled }`; `level` is 1-based; `open` and `selected` are optimistic (`false` on a leaf, and with no selection); `pending`: its open or its selection is on its way; `disabled`: its Item's or the Root's."
        }
        owned={
          '`id` (from the value), `role="treeitem"`, `tabIndex` (`-1`), `aria-level`, `aria-expanded` (on a branch: whether its Group is shown), `aria-selected` (on every Row when selection is on), `aria-disabled`, `onClick`, `onMouseDown` (a Shift+press starts no text selection), `data-open`, `data-selected`, `data-pending`, `data-disabled`.'
        }
        note={
          "Required inside an Item (it throws without one). A change renders the content of only the Rows whose state changed, as long as the Items' parent does not re-render with it. There is no `transition` prop on Rows or Items."
        }
      />

      <h4>
        <code>Tree.Indicator</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("TreeIndicatorState", "The chevron, or a function of the state."),
          renderProp("span", "TreeIndicatorState"),
        ]}
      />
      <PartFacts
        state={
          "`TreeIndicatorState` is `{ open, branch }`; `open` is the optimistic open state of its branch."
        }
        owned={
          "`aria-hidden`, `onClick` (on a branch: opens or closes it, never selects, and a link Row's link is not followed), `data-open`."
        }
        note={"Required inside a Row (it throws without one)."}
      />

      <h4>
        <code>Tree.Group</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              '`true`: a closed branch\'s children stay rendered inside `<Activity mode="hidden">`: their state survives, React pre-renders them at low priority (which starts their data loading), and they are not items (keys skip them) until shown.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "Wraps the Group in a `<ViewTransition>`. A string animates this branch's own opens and closes: the Group's enter and exit, in the commit that shows or hides it (also with no `openChangeAction`, and when a controlled parent opens it). Without the prop no boundary is rendered. See [Transitions & ViewTransition](/concepts/transitions).",
          },
          ...functionProps("TreeGroupState", "The child Items."),
          renderProp("div", "TreeGroupState"),
        ]}
      />
      <PartFacts
        state={
          "`TreeGroupState` is `{ open }`: the branch is shown (`false` only while `keepMounted` hides it)."
        }
        owned={'`role="group"`, `aria-busy` (while a Status is mounted directly in it).'}
        note={
          "Required inside an Item (it throws without one); in an Item without `branch` it renders nothing and logs a development warning."
        }
      />

      <h4>
        <code>Tree.Status</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("TreeStatusState"),
          { name: "children", type: "ReactNode", description: "The loading text." },
          renderProp("div", "TreeStatusState"),
        ]}
      />
      <PartFacts
        state={"`TreeStatusState`: none (`{}`)."}
        owned={
          '`role`: `"none"` inside the List or a Group, where it marks that container loading (`aria-busy`); `"status"` outside the List, where it is a plain hint and marks nothing. `data-fsui-status` inside the List: the marker the library looks for in server HTML.'
        }
      />

      <h4>
        <code>Tree.Empty</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("TreeEmptyState"),
          { name: "children", type: "ReactNode", description: "The empty text." },
          renderProp("div", "TreeEmptyState"),
        ]}
      />
      <PartFacts
        state={"`TreeEmptyState` is `{ empty }` (always `true` while it renders)."}
        owned={
          "`id`. It renders nothing while an item is mounted or a Status is, and before hydration; while it renders, the List's `aria-describedby` names it."
        }
        note={
          "An Empty inside the List logs a development warning: a tree owns only items and groups."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-open`", "Row, Indicator", "The branch is open (optimistic)."],
          ["`data-selected`", "Row", "In the optimistic selection."],
          [
            "`data-pending`",
            "List, Label, Row",
            "An open or a selection is on its way (an action in flight, or an opened Group's content still arriving); on a Row, its own.",
          ],
          ["`data-disabled`", "List, Label, Row", "Disabled by its own prop or the Root's."],
          ["`data-empty`", "List", "No item is mounted and nothing is loading."],
        ]}
      />
      <CodeBlock language="css">{`.row { padding-inline-start: calc((var(--level, 1) - 1) * 1rem); }
.row[aria-level="2"] { --level: 2; }                     /* or style={({ level }) => ...} */
.row:focus-visible { outline: 2px solid; }               /* real focus: no data-active */
.chevron[data-open] { rotate: 90deg; }                   /* turns at the press */
.row[data-pending] { cursor: progress; }                 /* children on their way */`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "Tab into the List",
            "Focus goes to the Row that last had it, else the first selected one, else the first enabled one.",
          ],
          ["Tab / Shift+Tab from a Row", "Focus leaves the Tree."],
          [
            "ArrowDown / ArrowUp",
            "Next / previous shown item, across levels; stays at the end, wraps with `loop`. Disabled items are reached too.",
          ],
          [
            "ArrowRight",
            "Closed branch: open it. Open branch: focus its first child (nothing while its children are loading). Leaf: nothing. ArrowLeft under `rtl`.",
          ],
          [
            "ArrowLeft",
            "Open branch: close it. Otherwise: focus the parent item; nothing at the top level. ArrowRight under `rtl`.",
          ],
          ["Home / End", "First / last shown item."],
          ["PageDown / PageUp", "Ten items forward / back, clamped."],
          [
            "Enter, Space",
            "The row's own action: open or close a branch with `selectionMode=\"none\"`, otherwise pick the item. On a link Row Enter is the browser's and Space clicks the link.",
          ],
          [
            "*",
            "Open every closed, enabled branch among the focused item's siblings (itself included), in one dispatch.",
          ],
          [
            "Shift + a move key, Shift+Space",
            "Multiple mode: select the range from the anchor, across levels.",
          ],
          [
            "Ctrl+A / Meta+A",
            "Multiple mode: select every enabled mounted item, or deselect them all when all are selected.",
          ],
          [
            "Printable character",
            "Typeahead over the shown items: focus moves; nothing is selected.",
          ],
          ["Escape", "Not handled."],
        ]}
      />
      <ul>
        <li>
          A consumer's <code>onKeyDown</code> on a Row runs first; <code>preventDefault()</code>{" "}
          opts that key out of the Tree's handling.
        </li>
        <li>
          When the focused item leaves (its branch closed around it, or your data removed it), focus
          moves before the next frame to its next sibling, else its previous sibling, else its
          parent, else the List. A branch closing around focus therefore leaves focus on that
          branch's Row.
        </li>
        <li>
          No <code>aria-setsize</code> / <code>aria-posinset</code>: every sibling of a shown item
          is in the DOM, so the browser computes them. No built-in announcement: opening changes{" "}
          <code>aria-expanded</code> on the focused Row.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-tree` on every dispatch; `fsui-tree-open` / `fsui-tree-close` when an open dispatch opens / closes something; `fsui-tree-select` / `fsui-tree-deselect` for a selection dispatch, as Listbox. A Group's string `transition` is keyed on its own branch, so opening one branch animates that branch's Group only."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Rows render the optimistic open set and selection: `data-open`, `data-selected` and `aria-selected` flip at once, and the Row shows `data-pending` until its change is committed and, for an open, its Group is shown. Opening and selecting are independent dispatches with independent rollbacks."
        }
      >
        <h4>Walkthrough</h4>
        <ol>
          <li>
            ArrowRight on "lib", whose children load with a <code>Tree.Status</code> boundary: the
            chevron turns, the Group opens with the loading row, <code>aria-expanded="true"</code>,{" "}
            <code>aria-busy</code> on the Group. ArrowRight again does nothing yet; once the files
            arrive it focuses the first.
          </li>
          <li>
            The same with no boundary: the chevron turns, the Row shows <code>data-pending</code>{" "}
            and the branch stays closed until its children are ready. ArrowLeft meanwhile cancels
            the open.
          </li>
          <li>
            <code>openChangeAction</code> rejects: the chevron turns back; a Group that had opened
            closes, and focus inside it moves to the branch's Row.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Put a branch's children inside a `<Suspense>` in its Group with a `Tree.Status` fallback: the Group opens at once and is `aria-busy`. Without a boundary of your own the branch stays closed under `data-pending` until the children are ready. Top-level items load the same way inside the List. With `keepMounted`, React pre-renders a closed branch's children at low priority, which starts their loading early."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "None: the open set and the selection live in the library, and the focused Row is the DOM's."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML is complete: roles, levels, `aria-expanded`, the open branches' children, `aria-selected`, one Tab stop. The Rows are not interactive before hydration (a pointer can follow a link Row; the keyboard cannot reach one). Until hydration, and while a Suspense boundary inside the List or a Group still holds server HTML that has not hydrated, the List is `aria-busy` and never `data-empty`. Such a boundary keeps its server HTML through an open, a close or a pick elsewhere in the tree: the Row's `data-open` and the optimistic selection show at once; the commit that ends the action (the Group opening, `data-pending` clearing, a rollback) waits until it has hydrated. It shows your fallback instead if you change a context of your own above it, or render the component that creates the `<Suspense>`, outside a transition, or create it in the Root's function `children` ([Suspense](/concepts/suspense#selective-hydration))."
        }
      />

      <h3 id="without-javascript">Without JavaScript</h3>
      <Example file="TreeDetailsOutline.tsx" css="tree.css">
        <TreeDetailsOutline />
      </Example>
      <p>
        There is no JavaScript-free Tree. An outline that must work before or without JavaScript is
        nested <code>&lt;details&gt;</code>, a Server Component with no client code: every summary
        is a Tab stop, there are no levels and no arrow keys, and find-in-page opens a closed
        section to show a match. It is exposed as disclosures, which is what it then is.
      </p>
    </DocPage>
  );
}
