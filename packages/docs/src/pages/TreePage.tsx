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
        A Tree shows a hierarchy, such as a file browser, a navigation outline or a category picker.
        The user moves with the arrow keys, opens and closes branches, and can select items. It
        follows the WAI-ARIA Tree View pattern, and is one Tab stop.
      </p>
      <p>
        Opening a branch and selecting an item are transitions with optimistic state. The children
        of a branch can load in a <code>{"<Suspense>"}</code> when it opens.
      </p>

      <Example file="TreeFileBrowser.tsx" css="tree.css">
        <TreeFileBrowser />
      </Example>

      <Callout title="Tree or nested details">
        <p>
          A Tree needs JavaScript. For an outline that must work without it, use nested{" "}
          <code>{"<details>"}</code> elements, or a{" "}
          <a href="/components/collapsible">Collapsible</a>, as shown in{" "}
          <a href="#without-javascript">Without JavaScript</a>. For a flat list, use a{" "}
          <a href="/components/listbox">Listbox</a>.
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
          <strong>Nesting in JSX is the hierarchy.</strong> An Item inside the Group of another Item
          is one level deeper. Mark an Item that has, or may have, children with <code>branch</code>
          .
        </li>
        <li>
          <strong>The Row takes the focus</strong>, and its content is the name of the item. The
          Group is next to the Row, not inside it, so the focus ring covers one row only. A Row must
          not contain controls, but the Row itself may be a link.
        </li>
        <li>
          <strong>Indicator opens and closes a branch with the pointer</strong>, for a tree in which
          a press on the Row selects. It is hidden from assistive technology. On an item without
          children it does nothing, but takes the same space, so the rows line up.
        </li>
        <li>
          <strong>Status is the Suspense fallback inside the List or a Group.</strong> While it is
          shown, that container is <code>aria-busy</code>.
        </li>
        <li>
          <strong>Empty goes after the List.</strong> It renders when there is no item and nothing
          is loading.
        </li>
        <li>
          <strong>Indent the rows in your CSS</strong>, with the <code>level</code> of the Row's
          state or with <code>[aria-level]</code>. The library ships no styles.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Opening and closing</h4>
      <p>
        The open branches are a set of Item values, in <code>open</code>, <code>defaultOpen</code>{" "}
        and <code>openChangeAction</code>. A press changes the Row's <code>data-open</code> at once,
        so a chevron turns immediately. The Group and <code>aria-expanded</code> follow when the
        change is committed.
      </p>
      <p>
        If the children suspend, the branch opens when they are ready, and the Row has{" "}
        <code>data-pending</code> until then. To open the branch at once with a loading row, put a{" "}
        <code>{"<Suspense>"}</code> with a <code>Tree.Status</code> fallback inside the Group.
      </p>
      <p>
        The children of a closed branch are not rendered, unless the Group has{" "}
        <code>keepMounted</code>.
      </p>
      <h4>Selection</h4>
      <p>
        By default, <code>selectionMode</code> is <code>{'"none"'}</code>, which suits navigation. A
        click, Enter or Space on the Row of a branch opens or closes it.
      </p>
      <p>
        With <code>{'"single"'}</code> or <code>{'"multiple"'}</code>, the same gestures select the
        item instead, also a branch. The Indicator, the arrow keys and <code>*</code> open and
        close. With <code>{'"multiple"'}</code>, Shift selects a range of the items that are shown,
        across levels, and Ctrl+A selects every enabled item. An item stays selected when its branch
        closes.
      </p>
      <h4>Links</h4>
      <Example file="TreeNavigation.tsx" css="tree.css">
        <TreeNavigation />
      </Example>
      <p>
        A Row may be a link: <code>{'<Tree.Row render={<a href="/docs/intro" />}>'}</code>, or the
        link component of your router. A click, Ctrl+click and Enter do what they do on any link.
        Space follows the link too. A branch that is a link opens through its Indicator and the
        arrow keys.
      </p>
      <p>
        Mark the current page with <code>{'aria-current="page"'}</code>. Use link rows only with{" "}
        <code>{'selectionMode="none"'}</code>. Otherwise, a warning is logged in development.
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
              'No selection, one item (`V | null`) or several (an array, in the order in which they were picked). Fixed at mount: a later change logs an error in development. `value`, `defaultValue` and `valueChangeAction` exist only with `"single"` and `"multiple"`.',
          },
          {
            name: "open",
            type: "readonly V[]",
            description:
              "Controlled open branches. `undefined` means uncontrolled. A value without a branch is kept. `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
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
              "Controlled selection. `null` or `[]` selects nothing, and `undefined` means uncontrolled. A value without an item is kept.",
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
              "ArrowDown on the last item moves to the first, and ArrowUp on the first item to the last. Home, End, PageUp and PageDown never wrap.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The user can open, close, select and follow nothing, but can still focus the List and move in it. Renders `aria-disabled` on the List and on every Row.",
          },
          ...functionProps(
            "TreeRootState",
            "The parts. The function form receives the optimistic state; must not suspend.",
          ).filter((row) => row.name === "children"),
        ]}
      />
      <PartFacts
        state={
          "`TreeRootState` is `{ open, value, pending, disabled }`. `open` and `value` are optimistic. Without a selection, `value` is `undefined`. `pending` is `true` while an action runs, or while the children of an opened branch are loading."
        }
        owned={"none: the Root renders no element (no `ref`, `className`, `style` or `render`)."}
        note={
          "A Tree submits nothing. If a form needs the selection, render your own hidden inputs from `state.value`."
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
        note={"Optional. An `aria-label` on the List names it too."}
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
          "`TreeListState` is `{ empty, pending, disabled }`. `empty` means that there is no item and nothing is loading."
        }
        owned={
          "`id`, `role`, `tabIndex`, `aria-multiselectable`, `aria-labelledby` and `aria-describedby` (both merged with yours), `aria-busy`, `aria-disabled`, `onKeyDown`, `data-empty`, `data-pending`, `data-disabled`."
        }
        note={
          "In development, a List with no accessible name logs a warning. Name it with a `Label`, `aria-label` or `aria-labelledby`."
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
              "Required. The value of this item, unique within the Tree. A duplicate logs an error in development.",
          },
          {
            name: "branch",
            type: "boolean",
            default: "false",
            description:
              "The item has, or may have, children. The library cannot detect this, because the children of a closed branch are not rendered.",
          },
          {
            name: "label",
            type: "string",
            default: "the Row's text",
            description:
              "The text that typeahead matches. Never rendered. The default is the text of the Row without `aria-hidden` content.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The item cannot be opened, closed, selected or followed. The focus and typeahead still reach it. An open branch stays open, so its children can be reached.",
          },
          ...functionProps("TreeItemState", "The Row and, for a branch, the Group."),
          renderProp("div", "TreeItemState"),
        ]}
      />
      <PartFacts
        state={"`TreeItemState` is `{ value, level, branch, disabled }`."}
        owned={'`role="none"`.'}
        note={
          "Style the Row, not the Item, whose element also contains the Group. An Item outside the List logs a warning in development."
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
          "`TreeRowState` is `{ value, level, branch, open, selected, pending, disabled }`. `level` starts at 1. `open` and `selected` are optimistic. `pending` is `true` while this item is being opened or selected. `disabled` includes the Root's."
        }
        owned={
          "`id`, `role`, `tabIndex`, `aria-level`, `aria-expanded` (on a branch), `aria-selected` (with a selection mode), `aria-disabled`, `onClick`, `onMouseDown`, `data-open`, `data-selected`, `data-pending`, `data-disabled`."
        }
        note={
          "Throws outside an Item. A change renders only the Rows that changed, unless the component that renders the Items renders again too. There is no `transition` prop."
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
        state={"`TreeIndicatorState` is `{ open, branch }`. `open` is optimistic."}
        owned={"`aria-hidden`, `onClick` (on a branch), `data-open`."}
        note={
          "Throws outside a Row. A click opens or closes the branch. It never selects the item or follows its link."
        }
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
              'With `true`, the children of a closed branch stay rendered in an `<Activity mode="hidden">`. They keep their state, and their data loads early. The keys skip them.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the Group. A string animates the opens and closes of this branch only. Without the prop, there is no `<ViewTransition>`. See [Transitions & ViewTransition](/concepts/transitions).",
          },
          ...functionProps("TreeGroupState", "The child Items."),
          renderProp("div", "TreeGroupState"),
        ]}
      />
      <PartFacts
        state={
          "`TreeGroupState` is `{ open }`. `open` is `false` only while `keepMounted` hides the Group."
        }
        owned={'`role="group"`, `aria-busy` (while a Status is mounted directly in it).'}
        note={
          "Throws outside an Item. In an Item without `branch`, it renders nothing and logs a warning in development."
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
          '`role`, `data-fsui-status`. Inside the List or a Group, a Status makes that container `aria-busy`. Outside them, it is only a `role="status"` text.'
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
        owned={"`id`."}
        note={
          "Renders when there is no item, no Status is shown and the Tree has hydrated. It then describes the List. An Empty inside the List logs a warning in development."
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
            "On the List and the Label, an open or a selection is pending. On a Row, its own is.",
          ],
          ["`data-disabled`", "List, Label, Row", "Disabled by its own prop or by the Root's."],
          ["`data-empty`", "List", "There is no item and nothing is loading."],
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
            "Focuses the Row that had the focus last, or else the first selected one, or else the first enabled one.",
          ],
          ["Tab / Shift+Tab from a Row", "Focus leaves the Tree."],
          [
            "ArrowDown / ArrowUp",
            "Next or previous item that is shown, across levels and including disabled ones. Wraps with `loop`.",
          ],
          [
            "ArrowRight",
            "On a closed branch, opens it. On an open branch, moves to its first child. ArrowLeft under `rtl`.",
          ],
          [
            "ArrowLeft",
            "On an open branch, closes it. Otherwise, moves to the item one level up. ArrowRight under `rtl`.",
          ],
          ["Home / End", "First / last shown item."],
          ["PageDown / PageUp", "Ten items forward / back, clamped."],
          [
            "Enter, Space",
            'Opens or closes a branch with `selectionMode="none"`. Otherwise, selects the item. On a link Row, follows the link.',
          ],
          ["*", "Opens every closed branch on the level of the focused item, in one dispatch."],
          [
            "Shift + a move key, Shift+Space",
            'With `selectionMode="multiple"`, selects the range from the anchor (the last item that was picked), across levels.',
          ],
          [
            "Ctrl+A / Meta+A",
            'With `selectionMode="multiple"`, selects every enabled item, or deselects them all when all are selected.',
          ],
          [
            "Printable character",
            "Typeahead: moves to the next item that is shown and starts with the text.",
          ],
          ["Escape", "Not handled."],
        ]}
      />
      <ul>
        <li>
          Your own <code>onKeyDown</code> on a Row runs first. Call <code>preventDefault()</code> in
          it to handle a key yourself.
        </li>
        <li>
          If the focused item is removed, the focus moves to the next item on its level, or else to
          the previous one, or else to the item one level up, or else to the List. If a branch
          closes around the focused item, the focus moves to the Row of that branch.
        </li>
        <li>
          Assistive technology hears a change through <code>aria-expanded</code> on the focused Row.
          The browser computes the position and the number of items.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-tree`. An open or a close adds `fsui-tree-open` or `fsui-tree-close`, and a selection adds `fsui-tree-select` or `fsui-tree-deselect`. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The Rows show the optimistic state in `data-open`, `data-selected` and `aria-selected`. A Row has `data-pending` until its change is committed. If an open is rolled back, a selection that is also pending is not affected, and the other way round."
        }
      >
        <h4>What happens when a branch opens</h4>
        <ol>
          <li>
            <strong>
              With a <code>{"<Suspense>"}</code> in the Group:
            </strong>{" "}
            the user presses ArrowRight on "lib". The chevron turns, and the Group opens with the{" "}
            <code>Tree.Status</code> row. When the files have arrived, ArrowRight moves to the first
            one.
          </li>
          <li>
            <strong>
              Without a <code>{"<Suspense>"}</code>:
            </strong>{" "}
            the chevron turns, and the Row has <code>data-pending</code>. The branch opens when its
            children are ready. ArrowLeft in the meantime cancels the open.
          </li>
          <li>
            <strong>
              If <code>openChangeAction</code> rejects
            </strong>
            , the chevron turns back and the branch closes. If the focus was inside, it moves to the
            Row of the branch.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Put the children of a branch in a `<Suspense>` inside its Group, with a `Tree.Status` as its fallback. The Group then opens at once. Without a `<Suspense>`, the branch opens when its children are ready. Items on the top level load in the same way inside the List."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={"None. The library owns the open branches and the selection."}
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has all the items, except those in closed branches. The Rows do nothing yet, except that the pointer can follow a link Row. The List is `aria-busy`.\n\nContent inside a `<Suspense>` hydrates later. Until then, it keeps its server HTML while the user works elsewhere, and only some changes show the fallback instead ([Suspense](/concepts/suspense#selective-hydration))."
        }
      />

      <h3 id="without-javascript">Without JavaScript</h3>
      <Example file="TreeDetailsOutline.tsx" css="tree.css">
        <TreeDetailsOutline />
      </Example>
      <p>
        Nested <code>{"<details>"}</code> elements work before hydration and without JavaScript, and
        a Server Component can render them. Compared with a Tree, there are no arrow keys, and every
        summary is a Tab stop. In return, find-in-page opens a closed section to show a match. A
        screen reader hears disclosures, not a tree.
      </p>
    </DocPage>
  );
}
