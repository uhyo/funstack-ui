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
        A list of tags that belong to something (the labels of an issue, the recipients of a
        message, the filters applied to a table), where the user can remove some or all of them. It
        is a plain <code>&lt;ul&gt;</code>: every tag is an <code>&lt;li&gt;</code> and its remove
        control a real <code>&lt;button&gt;</code>, so there is no composite widget to learn. Your
        app holds the tags; a press on a remove button hides the tag at once and runs your{" "}
        <code>removeAction</code> in a transition.
      </p>

      <Example file="TagGroupLabels.tsx" css="tag-group.css">
        <TagGroupLabels />
      </Example>

      <Callout title="TagGroup or Combobox in multiple mode">
        <p>
          To let the user <em>add</em> tags (pick from a list, or type free text), use{" "}
          <a href="/components/combobox">Combobox</a> with <code>selectionMode="multiple"</code>:
          its chips are the selection of the input, with one Tab stop and the arrow keys between
          them. TagGroup shows tags that come from elsewhere and removes them; it holds no value and
          renders no hidden inputs.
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
          <strong>Root renders no element.</strong> It knows which tags are mounted and which are
          being removed; it holds no list of values.
        </li>
        <li>
          <strong>List is the list</strong>, never a Tab stop: its <code>tabindex="-1"</code> makes
          it the place focus waits when the last removable tag goes.
        </li>
        <li>
          <strong>Tag content is yours</strong>: text, a colour dot, a link (
          <code>&lt;a href&gt;</code>, its own Tab stop), a menu trigger. A tag without a{" "}
          <code>Remove</code> cannot be removed by the user.
        </li>
        <li>
          <strong>Remove needs a name.</strong> The library ships no "Remove" text: give it{" "}
          <code>{"aria-label={`Remove ${name}`}"}</code> (a development warning without one).
        </li>
        <li>
          <strong>Empty goes after the List</strong> (a <code>&lt;ul&gt;</code> holds only its
          items) and renders when no tag is mounted.
        </li>
        <li>
          <strong>Your own items may sit in the List</strong>: an <code>&lt;li&gt;</code> with an
          "Add label" button or a "+3 more" link. They are not tags: the library never removes or
          focuses them, and a List that holds only them is empty (<code>Empty</code> renders).
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Removing</h4>
      <p>
        A press on a Remove (click, Enter or Space) announces the removal, hides the tag in the same
        commit and calls <code>removeAction(value, details)</code> in the Root's transition. Update
        your data inside the action, in its transition: a state setter in{" "}
        <code>startTransition</code> after the <code>await</code>, or a Server Function that
        revalidates. When the action settles the tag is no longer hidden by the library, so:
      </p>
      <ul>
        <li>
          <strong>Your data dropped the tag</strong>: it never shows again.
        </li>
        <li>
          <strong>The action rejected</strong> (or called <code>details.reject()</code>): the tag
          shows again in its place, remounted (state inside it is lost). A thrown error reaches the
          nearest Error Boundary, unless a later removal started before it settled: then it goes to{" "}
          <code>reportError</code> (
          <a href="/concepts/action-props#overlapping-actions">the latest intent wins</a>
          ). <code>details.reject()</code> reaches neither, so show your own message.
        </li>
        <li>
          <strong>The action resolved but your data still has the tag</strong>: it shows again. The
          library does not own the list.
        </li>
      </ul>
      <p>
        Removals overlap freely: each hides its own tag. React holds overlapping actions together,
        so a failed one's tag returns when the last of them settles.
      </p>
      <h4>Focus</h4>
      <p>
        When the tag that holds focus goes (its Remove, or a link inside it), focus moves before the
        next frame to the Remove of the next tag, else of the previous one, else to the List. Tags
        without a Remove and disabled Removes are skipped. The focus ring follows: shown after Enter
        or Space, not after a click. If focus was elsewhere (Safari does not focus a button on
        click), nothing moves. A tag that comes back does not take focus. Tab from the List goes on
        to what follows it.
      </p>
      <h4>Announcement</h4>
      <p>
        The removal is announced on the List with <code>ariaNotify()</code> when the user presses
        the button: <code>"bug removed"</code>, then the screen reader reads the Remove that now has
        focus. The text is the Tag's <code>label</code>, else its text without the Remove and
        without <code>aria-hidden</code> content. Change it with <code>announceRemoved</code>, or
        return <code>null</code> to announce nothing. A removal your app makes itself, and a tag
        coming back, announce nothing.
      </p>
      <h4 id="view-transition">Animating tags</h4>
      <p>
        No part has a <code>transition</code> prop. Wrap each Tag in a keyed{" "}
        <code>&lt;ViewTransition&gt;</code> of your own: it stays mounted while the Tag renders
        nothing, so a tag that comes back after a failed removal, a new tag and a tag your app drops
        in a transition animate. The removal itself does not animate: React renders the optimistic
        hide outside a transition, which starts no view transition.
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
              "Runs in the Root's transition when the user presses a Remove; sync, async or a Server Function. `value` is the Tag's `value`; `V` is inferred from the parameter (`(id: LabelId) => …`), else `string`. The tag is hidden until the action settles; update your data inside it. A rejection shows the tag again; the error reaches the nearest Error Boundary, or `reportError` when a later removal superseded this one ([overlapping actions](/concepts/action-props#overlapping-actions)); `details.reject()` shows it again silently. `details` has only the virtual `event`. Without it a press does nothing (development warning on each Remove).",
          },
          {
            name: "announceRemoved",
            type: "(labels: readonly string[], state: TagGroupRootState) => string | null",
            default: '`${labels.join(", ")} removed`',
            description:
              "The announcement of a removal, made on the List when the user presses a Remove. `labels` holds the removed tag's text; `state` is the Root's state before this removal (`state.removing` does not list it yet). `null` announces nothing.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Every Remove is natively disabled and nothing dispatches; `data-disabled` on every part.",
          },
          ...functionProps("TagGroupRootState", "The parts, or a function of the state.").filter(
            (row) => row.name === "children",
          ),
        ]}
      />
      <PartFacts
        state={
          "`TagGroupRootState` is `{ removing, pending, disabled }`; `removing`: the values whose removal is in flight (their Tags are hidden), in the order they were removed; `pending`: a `removeAction` dispatched through this Root is in flight."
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
        note={
          "Optional: the List names it through `aria-labelledby` while it is mounted (and in the server HTML). An `aria-label` on the List works too, and a list needs no name."
        }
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
          "`TagGroupListState` is `{ empty, pending, disabled }`; `empty`: no Tag is mounted (never in the server HTML)."
        }
        owned={
          "`tabIndex` (`-1`), `aria-labelledby` (the Label while one is mounted) and `aria-describedby` (the Empty while it renders), both token-merged with yours, `data-empty`, `data-pending`, `data-disabled`."
        }
        note={
          "A `render` element other than `<ul>` or `<ol>` logs a development warning. The removal announcement is made on this element."
        }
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
              "Required. The value `removeAction` receives; unique within the TagGroup (a duplicate logs a development error). `V` is inferred from it and types the state.",
          },
          {
            name: "label",
            type: "string",
            default: "the tag's text",
            description:
              "The text announced when this tag is removed. Renders nothing. Without it, the tag's text nodes, skipping the Remove and `aria-hidden` content.",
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
        state={
          "`TagGroupTagState` is `{ value, disabled }`; `disabled`: its own prop or the Root's."
        }
        owned={"`data-disabled`."}
        note={
          "Renders nothing while its removal is in flight. A removal re-renders no other tag's content, as long as the Tags' parent does not re-render with it. No `transition` prop: see [Animating tags](#view-transition). A Tag outside a List, or rendered as another element than `<li>`, logs a development warning."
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
        state={"`TagGroupRemoveState` is `{ disabled }`: its own prop, the Tag's or the Root's."}
        owned={
          '`type="button"`, `disabled` (`aria-disabled` for a link or component `render`), `onClick`, `data-disabled`.'
        }
        note={
          "Needs an accessible name (`aria-label`); a development warning without one or under a Root without `removeAction`. Throws outside a Tag."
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
          "Renders when no Tag is mounted (a tag being removed is not), and never before hydration. While it renders it describes the List (`aria-describedby`), so focus waiting on the empty List after the last removal hears it. An Empty inside the List logs a development warning."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-pending`", "List, Label", "A `removeAction` is in flight."],
          [
            "`data-disabled`",
            "List, Label, Tag, Remove",
            "Disabled: the Root's on every part; a Tag's on it and its Remove; a Remove's own.",
          ],
          ["`data-empty`", "List", "No Tag is mounted."],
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
            "To the next / previous Remove (and whatever else the tags contain).",
          ],
          ["Enter, Space on a Remove", "Remove the tag."],
          ["Arrow keys, Delete, Backspace", "Not handled."],
        ]}
      />
      <ul>
        <li>
          No roles: the <code>&lt;ul&gt;</code> and <code>&lt;li&gt;</code> are a list and its items
          to every screen reader, and the Remove is a button.
        </li>
        <li>
          Each Remove is a Tab stop, so a long list of removable tags is slow to Tab through. The
          arrow-key shape (one Tab stop, selectable tags) is an ARIA grid and is not offered yet.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-tag-group` and `fsui-tag-group-remove` on every `removeAction` dispatch, for your own `<ViewTransition>` boundaries. No part has a `transition` prop."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The removed tag is hidden at once (`state.removing` lists it) and the List and the Label show `data-pending` until the action settles. Nothing is disabled while pending: other tags can be removed. A rejection brings the tag back, without moving focus or announcing it."
        }
      >
        <h4>Walkthrough</h4>
        <ol>
          <li>
            Enter on "Remove bug": "bug removed" is announced, the tag is gone, focus is on "Remove
            docs", the List shows <code>data-pending</code>.
          </li>
          <li>
            The action awaits the server and drops "bug" from your state in a transition; the
            transition ends and nothing visible changes.
          </li>
          <li>
            Had it failed: "bug" is back in its place, focus stays on "Remove docs", and the Error
            Boundary (or your <code>details.reject()</code> path) reports it.
          </li>
          <li>
            If the action refetches the tags instead and they suspend, the refetch is part of the
            action's transition: the old tags stay, "bug" still hidden, and no fallback shows until
            the new list is ready.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Tags that load go behind your `<Suspense>` around the List and the Empty, with the fallback outside the list (a `<ul>` holds only `<li>` items). When the data changes in a transition, the old tags stay until the new ones are ready."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={"None: the tags are your data, and the library holds only the removals in flight."}
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML is complete: the list, the tags and their buttons. A Remove does nothing before hydration. Until hydration, and while a Suspense boundary inside the List still holds server HTML, the List is never `data-empty` and `Empty` does not render. Such a boundary keeps its server HTML through a removal elsewhere: the tag is hidden at once, and a tag whose removal is rejected comes back once the boundary has hydrated. It shows your fallback instead if you change a context of your own above it, or render the component that creates the `<Suspense>`, outside a transition, or create it in the Root's function `children` ([Suspense](/concepts/suspense#selective-hydration))."
        }
      />

      <h3 id="forms">Forms</h3>
      <p>
        TagGroup renders no hidden inputs: it does not hold the values. A tag that belongs to a form
        renders its own <code>{'<input type="hidden" name="labels" value={label.id} />'}</code>{" "}
        inside the Tag; it leaves the form with the tag while the removal runs, and comes back with
        it.
      </p>
    </DocPage>
  );
}
