import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { TagGroupLabels } from "../examples/TagGroupLabels.js";
import { functionProps, renderProp } from "./shared-props.js";

export function TagGroupPage() {
  return (
    <DocPage
      title="TagGroup"
      description="A list of tags your app owns (labels, recipients, applied filters), each removable with its own button: an optimistic removal through a removeAction, focus moved to the next tag, the removal announced, and the tag back in its place when the action fails."
    >
      <p className="page-intro">
        A TagGroup is a list of tags that the user can remove, such as the labels of an issue, the
        recipients of a message or the filters of a table. It is a plain <code>{"<ul>"}</code>, and
        every tag has a real <code>{"<button>"}</code> that removes it.
      </p>
      <p>
        Your app holds the tags. When the user presses a remove button, the tag disappears at once,
        and your <code>removeAction</code> runs in a transition.
      </p>

      <Example file="TagGroupLabels.tsx" css="tag-group.css">
        <TagGroupLabels />
      </Example>

      <Callout title="TagGroup or Combobox in multiple mode">
        <p>
          If the user should also <em>add</em> tags, use a{" "}
          <a href="/components/combobox">Combobox</a> with <code>{'selectionMode="multiple"'}</code>
          . A TagGroup only shows tags that come from elsewhere, and removes them.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { TagGroup } from "@funstack/ui/tag-group";

<TagGroup.Root removeAction={async (id) => { await removeLabel(issueId, id); }}>
  <TagGroup.Label>Labels</TagGroup.Label>                       {/* div */}
  <TagGroup.List>                                                {/* ul tabindex=-1 */}
    {labels.map((label) => (
      <TagGroup.Tag key={label.id} value={label.id}>             {/* li */}
        {label.name}
        <TagGroup.Remove aria-label={\`Remove \${label.name}\`}>×</TagGroup.Remove> {/* button */}
      </TagGroup.Tag>
    ))}
  </TagGroup.List>
  <TagGroup.Empty>No labels yet.</TagGroup.Empty>               {/* after the List */}
</TagGroup.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Root renders no element.</strong> It knows which tags are being removed, but holds
          no list of values.
        </li>
        <li>
          <strong>List is the list.</strong> It is not a Tab stop. When the last tag is removed, it
          receives the focus.
        </li>
        <li>
          <strong>The content of a Tag is yours</strong>: text, a colour dot, a link or a menu
          trigger. A Tag without a <code>Remove</code> cannot be removed by the user.
        </li>
        <li>
          <strong>Remove needs a name</strong>, such as <code>{"aria-label={"}</code>Remove ${"{"}
          name{"}"}
          <code>{"}"}</code>. Without one, a warning is logged in development.
        </li>
        <li>
          <strong>Empty goes after the List</strong>, because a <code>{"<ul>"}</code> may contain
          only items. It renders when there is no tag.
        </li>
        <li>
          <strong>Your own items may be in the List</strong>, such as an <code>{"<li>"}</code> with
          an "Add label" button. They are not tags, so a List that has only them is empty.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Removing</h4>
      <p>
        When the user presses a Remove, the tag disappears and{" "}
        <code>removeAction(value, details)</code> runs. Update your data inside this action: call
        your state setter in <code>startTransition</code> after the <code>await</code>, or use a
        Server Function that revalidates. What happens when the action settles depends on the
        result:
      </p>
      <ul>
        <li>
          <strong>Your data no longer has the tag.</strong> It never shows again.
        </li>
        <li>
          <strong>The action rejected.</strong> The tag shows again in its place, and the error
          reaches the nearest Error Boundary. If the user has started another removal since, the
          error goes to <code>reportError</code> instead (
          <a href="/concepts/action-props#overlapping-actions">the latest intent wins</a>). If you
          called <code>details.reject()</code>, the error goes to neither, so show your own message.
        </li>
        <li>
          <strong>The action resolved, but your data still has the tag.</strong> It shows again,
          because the library does not own the list.
        </li>
      </ul>
      <p>
        A tag that shows again is mounted again, so React state inside it is lost. Keep state that
        must survive outside the Tag.
      </p>
      <p>
        The user can remove several tags without waiting. A tag whose removal failed shows again
        when all of the removals have settled.
      </p>
      <h4>Focus</h4>
      <p>
        If the removed tag had the focus, the focus moves to the Remove of the next tag, or else of
        the previous one, or else to the List. Tags without an enabled Remove are skipped. If the
        focus was elsewhere, it does not move, and a tag that comes back does not take it.
      </p>
      <h4>Announcement</h4>
      <p>
        When the user removes a tag, a screen reader hears "bug removed", and then the name of the
        button that now has the focus. The text is the Tag's <code>label</code>, or else its content
        without the Remove. Change it with <code>announceRemoved</code>, or return <code>null</code>{" "}
        to announce nothing.
      </p>
      <p>A removal by your own code is not announced, and neither is a tag that comes back.</p>
      <h4 id="view-transition">Animating tags</h4>
      <p>
        No part has a <code>transition</code> prop. To animate the tags, wrap each Tag in your own{" "}
        <code>{"<ViewTransition>"}</code> with a <code>key</code>. A new tag, a tag that comes back,
        and a tag that your app removes in a transition then animate. The removal by the user does
        not, because an <a href="/concepts/transitions#what-animates-when">optimistic change</a>{" "}
        starts no view transition.
      </p>
      <CodeBlock>{`{labels.map((label) => (
  <ViewTransition key={label.id} enter="tag-in" exit="tag-out">
    <TagGroup.Tag value={label.id}>…</TagGroup.Tag>
  </ViewTransition>
))}`}</CodeBlock>

      <h3 id="props">Props</h3>
      <h4>
        <code>TagGroup.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "removeAction",
            type: "Action<[value: V, details: TagGroupRemoveDetails & Rejectable]>",
            description:
              "Runs when the user presses a Remove. Sync, async or a Server Function. `value` is the Tag's `value`, whose type comes from your parameter, as in `(id: LabelId) => …`. The tag is hidden until the action settles, so update your data inside it. If the action rejects or calls `details.reject()`, the tag shows again. Without this prop, a press does nothing, and a warning is logged in development.",
          },
          {
            name: "announceRemoved",
            type: "(labels: readonly string[], state: TagGroupRootState) => string | null",
            default: '`${labels.join(", ")} removed`',
            description:
              "Returns the text that a screen reader hears when the user removes a tag. `labels` has the text of the removed tag, and `state` is the Root's state before the removal. `null` announces nothing.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Disables every Remove. Renders `data-disabled` on every part.",
          },
          ...functionProps("TagGroupRootState", "The parts, or a function of the state.").filter(
            (row) => row.name === "children",
          ),
        ]}
      />
      <PartFacts
        state={
          "`TagGroupRootState` is `{ removing, pending, disabled }`. `removing` has the values that are being removed, in order. `pending` is `true` while a `removeAction` runs."
        }
        owned={"none: the Root renders no element (no `ref`, `className`, `style` or `render`)."}
      />

      <h4>
        <code>TagGroup.Label</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("TagGroupLabelState", "Content, or a function of the state."),
          renderProp("div", "TagGroupLabelState"),
        ]}
      />
      <PartFacts
        state={"`TagGroupLabelState` is `{ pending, disabled }`, the Root's."}
        owned={"`id`, `data-pending`, `data-disabled`."}
        note={"Optional. It names the List. An `aria-label` on the List works too."}
      />

      <h4>
        <code>TagGroup.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("TagGroupListState", "The Tags, or a function of the state."),
          renderProp("ul", "TagGroupListState", "Keep a `<ul>` or an `<ol>`."),
        ]}
      />
      <PartFacts
        state={
          "`TagGroupListState` is `{ empty, pending, disabled }`. `empty` means that there is no Tag. It is always `false` in the server HTML."
        }
        owned={
          "`tabIndex`, `aria-labelledby` and `aria-describedby` (both merged with yours), `data-empty`, `data-pending`, `data-disabled`."
        }
        note={"A `render` element other than a `<ul>` or `<ol>` logs a warning in development."}
      />

      <h4>
        <code>TagGroup.Tag</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The value that `removeAction` receives, unique within the TagGroup. A duplicate logs an error in development.",
          },
          {
            name: "label",
            type: "string",
            default: "the tag's text",
            description:
              "The text that is announced when this tag is removed. Never rendered. The default is the text of the tag, without the Remove and without `aria-hidden` content.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Its Remove is disabled.",
          },
          ...functionProps("TagGroupTagState", "The tag's content and its Remove."),
          renderProp("li", "TagGroupTagState", "Keep an `<li>`."),
        ]}
      />
      <PartFacts
        state={"`TagGroupTagState` is `{ value, disabled }`. `disabled` includes the Root's."}
        owned={"`data-disabled`."}
        note={
          "Renders nothing while it is being removed. The other tags do not render again, unless the component that renders them does. A Tag must be an `<li>` inside the List. Otherwise, a warning is logged in development. For animations, see [Animating tags](#view-transition)."
        }
      />

      <h4>
        <code>TagGroup.Remove</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Natively disabled. It also is when its Tag or the Root is disabled.",
          },
          ...functionProps(
            "TagGroupRemoveState",
            'Usually an icon ("×"); never part of the announced text.',
          ),
          renderProp("button", "TagGroupRemoveState", "Keep a `<button>`."),
        ]}
      />
      <PartFacts
        state={"`TagGroupRemoveState` is `{ disabled }`, which includes the Tag's and the Root's."}
        owned={
          '`type="button"`, `disabled` (`aria-disabled` for a link or component `render`), `onClick`, `data-disabled`.'
        }
        note={
          "Needs an accessible name (`aria-label`). Without one, a warning is logged in development. Throws outside a Tag."
        }
      />

      <h4>
        <code>TagGroup.Empty</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("TagGroupEmptyState", "The empty text, or a function of the state."),
          renderProp("div", "TagGroupEmptyState"),
        ]}
      />
      <PartFacts
        state={"`TagGroupEmptyState` is `{ empty }` (always `true` while it renders)."}
        owned={"`id`."}
        note={
          "Renders when there is no Tag, and never before hydration. It describes the List, so a screen reader reads it when the focus moves to the empty List. An Empty inside the List logs a warning in development."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-pending`", "List, Label", "A `removeAction` is running."],
          [
            "`data-disabled`",
            "List, Label, Tag, Remove",
            "Disabled by its own prop, by the Tag's or by the Root's.",
          ],
          ["`data-empty`", "List", "There is no Tag."],
        ]}
      />
      <CodeBlock language="css">{`.tags:focus-visible { outline: 2px solid; }   /* focus waits here when the last tag went */
.tags[data-pending] { cursor: progress; }
.tag-remove:focus-visible { outline: 2px solid; }`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "Tab / Shift+Tab",
            "Moves to the next or previous Remove, and to other controls in the tags.",
          ],
          ["Enter, Space on a Remove", "Remove the tag."],
          ["Arrow keys, Delete, Backspace", "Not handled."],
        ]}
      />
      <ul>
        <li>There are no extra roles. A screen reader hears a list, its items and buttons.</li>
        <li>
          Each Remove is a Tab stop, so a long list is slow to pass with Tab. A version with arrow
          keys is not offered yet.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-tag-group` and `fsui-tag-group-remove`. No part has a `transition` prop. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The removed tag is hidden at once. The List and the Label have `data-pending` until the action settles. The user can remove other tags in the meantime."
        }
      >
        <h4>What happens on a removal</h4>
        <ol>
          <li>
            The user presses Enter on "Remove bug". A screen reader hears "bug removed", the tag
            disappears, and the focus moves to "Remove docs". The List shows{" "}
            <code>data-pending</code>.
          </li>
          <li>
            If the action resolves and has removed "bug" from your state, nothing visible changes
            any more.
          </li>
          <li>
            If it fails, "bug" shows again in its place. The focus stays on "Remove docs". The error
            reaches the Error Boundary, or your code shows a message after{" "}
            <code>details.reject()</code>.
          </li>
          <li>
            If the action loads the tags again and they suspend, the old tags stay, without "bug",
            until the new list is ready. No fallback shows.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "If the tags load, put a `<Suspense>` around the List and the Empty. When the data changes in a transition, the old tags stay until the new ones are ready."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "None. The tags are your data, and the library only knows which ones are being removed."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has the list, the tags and their buttons. A Remove does nothing yet, and `Empty` does not render.\n\nContent inside a `<Suspense>` hydrates later. Until then, it keeps its server HTML while the user works elsewhere, and only some changes show the fallback instead ([Suspense](/concepts/suspense#selective-hydration))."
        }
      />

      <h3 id="forms">Forms</h3>
      <p>
        A TagGroup submits nothing, because it does not hold the values. To submit a tag, render
        your own <code>{'<input type="hidden" name="labels" value={label.id} />'}</code> inside the
        Tag. It disappears with the tag.
      </p>
    </DocPage>
  );
}
