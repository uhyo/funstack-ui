import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { TabsSaved } from "../examples/TabsSaved.js";
import { TabsSuspending } from "../examples/TabsSuspending.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function TabsPage() {
  return (
    <DocPage
      title="Tabs"
      description="Tabs with optimistic selection, committed panels that may suspend, automatic or manual activation, an anchor-positioned indicator, and find-in-page support."
    >
      <p className="page-intro">
        The WAI-ARIA Tabs pattern. Tabs and the indicator show the optimistic selection; panels show
        the committed one, so a panel that suspends keeps the current panel on screen while the
        selected tab shows <code>data-pending</code>.
      </p>

      <Example file="TabsSuspending.tsx" css="tabs.css">
        <TabsSuspending />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Tabs } from "@funstack/ui/tabs";

<Tabs.Root defaultValue="general">          {/* div: state, transition, ids */}
  <Tabs.List aria-label="Settings">         {/* div[role=tablist]: arrow keys */}
    <Tabs.Tab value="general">General</Tabs.Tab>   {/* button[role=tab] */}
    <Tabs.Tab value="billing">Billing</Tabs.Tab>
    <Tabs.Indicator />                      {/* span: optional marker, after the Tabs */}
  </Tabs.List>
  <Tabs.Panel value="general">...</Tabs.Panel>     {/* div[role=tabpanel] */}
  <Tabs.Panel value="billing">...</Tabs.Panel>
</Tabs.Root>`}</CodeBlock>
      <p>
        The Indicator ships no styles and is an empty span. The library sets its{" "}
        <code>position-anchor</code> to the selected Tab; your CSS positions it against that Tab
        with CSS Anchor Positioning. The least CSS for an underline (class names are yours):
      </p>
      <CodeBlock language="css">{`.list { position: relative; display: flex; }
.indicator { position: absolute; bottom: 0; left: anchor(left); width: anchor-size(width);
             height: 3px; background: royalblue; }`}</CodeBlock>
      <p>
        Ids and <code>aria-controls</code> / <code>aria-labelledby</code> are wired from{" "}
        <code>value</code>; Tabs and Panels do not need to be registered or kept in the same order.
        A Tab names its Panel in <code>aria-controls</code> only while that Panel is mounted: an
        unselected Panel is not rendered by default, and during a pending switch the newly selected
        Tab names its Panel from the commit that mounts it. Give the List an accessible name (
        <code>aria-label</code> or <code>aria-labelledby</code>).
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Tabs.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V | null",
            description:
              "Controlled selected value. null selects nothing; undefined means uncontrolled. `V` is the item value type: a declared union you pass is kept, a literal is `string` ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultValue",
            type: "V | null",
            default: "null",
            description:
              "Initial value in uncontrolled mode. A development warning fires when neither value nor defaultValue is passed; pass defaultValue={null} to start empty on purpose.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V, TabsValueChangeDetails>",
            description: (
              <>
                Runs inside the Root's transition whenever a tab is selected. Sync or async;
                rejections reach the nearest Error Boundary and roll the selection back.{" "}
                <code>details.reason</code> (a <code>ChangeReason</code>) is <code>"activate"</code>{" "}
                (click, Enter/Space, or focus in automatic mode) or <code>"platform"</code>{" "}
                (find-in-page revealed a <code>keepMounted="until-found"</code> panel;{" "}
                <code>event</code> is the <code>beforematch</code> event). {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "orientation",
            type: '"horizontal" | "vertical"',
            default: '"horizontal"',
            description: "Layout and arrow-key axis.",
          },
          {
            name: "activationMode",
            type: '"automatic" | "manual"',
            default: '"automatic"',
            description:
              "automatic: selection follows focus. manual: arrow keys only move focus; Enter, Space or click selects.",
          },
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description: "Whether arrow keys wrap from the last tab to the first.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Disables every Tab (still focusable, never dispatches). A click on a disabled control runs no `onClick`, a `render` element's included ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps("TabsRootState"),
          renderProp("div", "TabsRootState"),
        ]}
      />
      <PartFacts
        state={
          "`TabsRootState` is `{ value, pending, orientation, disabled }`; `value` is the optimistic selection."
        }
        owned={"`data-pending`, `data-orientation`, `data-disabled`."}
      />

      <h4>
        <code>Tabs.List</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "experimental_focusGroup",
            type: "boolean",
            default: "false",
            description: (
              <>
                Renders <code>focusgroup="tablist … nomemory"</code> and{" "}
                <code>focusgroupstart</code> on the selected tab; where the browser implements it
                (Chromium), the browser handles arrow keys, Home and End, and unselected tabs drop{" "}
                <code>tabindex="-1"</code> after hydration (Chromium leaves negative-tabindex
                elements out of the focusgroup). The JS path stays active elsewhere.
              </>
            ),
          },
          ...functionProps("TabsListState"),
          renderProp("div", "TabsListState"),
        ]}
      />
      <PartFacts
        state={"`TabsListState` is `{ orientation, disabled }`."}
        owned={
          '`role` (`"tablist"`), `aria-orientation`, `tabIndex`, `onKeyDown`, `onFocus`, `focusgroup` (the token list with the flag, removed otherwise), `data-orientation`, `data-disabled`.'
        }
      />

      <h4>
        <code>Tabs.Tab</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The value this tab selects; unique within the Root. `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Focusable but inert: aria-disabled=\"true\", never dispatches. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps("TabsTabState", "Rendered from optimistic state; must not suspend."),
          renderProp("button", "TabsTabState"),
        ]}
      />
      <PartFacts
        state={"`TabsTabState` is `{ value, selected, pending, disabled, orientation }`."}
        owned={
          '`role` (`"tab"`), `type` (on a `<button>`), `id`, `aria-selected`, `aria-controls` (token-merged; the Panel id only while a Panel with that `value` is mounted), `aria-disabled`, `tabIndex`, `focusgroupstart` (on the selected Tab with the flag, removed otherwise), `onClick`, `onKeyDown`, `onFocus`, `data-selected`, `data-pending`, `data-disabled`, `data-orientation`, and `anchor-name` in `style` for the Indicator (your `style` wins).'
        }
        note={
          "No `transition` prop: everything a Tab renders is optimistic. Animate the selection with a CSS `transition` on `[data-selected]`; to animate a tab's content when the action settles, wrap it in your own `<ViewTransition>` keyed on `fsui-tabs`."
        }
      />

      <h4>
        <code>Tabs.Panel</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The tab this panel belongs to. `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "keepMounted",
            type: 'boolean | "until-found"',
            default: "false",
            description: (
              <>
                <code>false</code>: hidden panels are not rendered. <code>true</code>: rendered
                inside <code>&lt;Activity mode="hidden"&gt;</code> (DOM and state kept, effects
                stopped, not in server HTML); a popup open inside leaves the screen with the panel,
                still open and with no <code>onOpenChange</code>, and is shown again without moving
                focus when the tab is selected again (a modal Dialog takes focus); a popup held open
                by focus or the pointer (a Menu, a Combobox or MultiSelect listbox, a NavigationMenu
                panel, a HoverCard) closes instead, with a <code>"dismiss"</code> (
                <a href="/components/popover#which-come-back">Which popups come back</a>).{" "}
                <code>"until-found"</code>: rendered with <code>hidden="until-found"</code> (in the
                server HTML as plain <code>hidden</code>, upgraded after hydration; effects live);
                find-in-page or a text fragment selects the tab. A popup open inside leaves the
                screen and comes back with the panel in both modes, by the same rule.
              </>
            ),
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              'The class of the Panel\'s `<ViewTransition>`; without it no boundary is rendered. A string animates this Tabs\' own switches and the Panel\'s own mount, unmount and `<Activity>` reveal (whatever caused them; [only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)); not another Tabs, not an unrelated transition, not content that changes inside. A controlled `value` you change in your own transition needs a map keyed on `fsui-tabs` plus `addTransitionType("fsui-tabs")` ([recipe](/concepts/transitions#controlled)) for a `keepMounted="until-found"` Panel. A type map is React\'s: it names every Panel that has it and that a commit with its types reaches, and each plays the class; end it with `default: "none"` ([Type maps](/concepts/transitions#type-maps)).',
          },
          ...functionProps("TabsPanelState"),
          renderProp("div", "TabsPanelState"),
        ]}
      />
      <PartFacts
        state={
          "`TabsPanelState` is `{ value, selected, orientation, disabled }`; `selected` is committed, `disabled` is the Root's."
        }
        owned={
          '`role` (`"tabpanel"`), `id`, `aria-labelledby` (token-merged), `hidden`, `data-selected`, `data-orientation`, `data-disabled`.'
        }
        note={
          "Panels get `tabIndex={0}` by default (APG); pass `tabIndex={-1}` when the panel starts with focusable content."
        }
      />

      <h4>
        <code>Tabs.Indicator</code>
      </h4>
      <PropsTable
        rows={[...functionProps("TabsIndicatorState"), renderProp("span", "TabsIndicatorState")]}
      />
      <PartFacts
        state={
          "`TabsIndicatorState` is `{ value, selected, pending, orientation }`; `selected` is `value !== null`."
        }
        owned={
          "`aria-hidden`, `hidden`, `data-selected`, `data-pending`, `data-orientation`, and `position-anchor` in `style`."
        }
        note={
          "A decorative span that follows the optimistic tab. Give it `position: absolute` and `anchor()` insets in CSS, and a CSS `transition` on them to slide. It must come after the Tabs inside the List."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Root",
            "A selection is in flight (including a suspending panel's wait).",
          ],
          ["`data-pending`", "Tab", "This tab is the one the user is waiting on."],
          ["`data-pending`", "Indicator", "Mirrors the Root."],
          ["`data-selected`", "Tab, Indicator", "Optimistic selection (immediate)."],
          ["`data-selected`", "Panel", "Committed selection (relevant with `keepMounted`)."],
          ["`data-disabled`", "Root, List, Tab, Panel", "Disabled by prop or by the Root."],
          ["`data-orientation`", "every part", '`"horizontal"` or `"vertical"`.'],
          ["`aria-selected`", "Tab", "Optimistic selection."],
          ["`aria-disabled`", "Tab", '`"true"` when disabled (still focusable).'],
        ]}
      />
      <CodeBlock language="css">{`.tab[data-selected] { color: var(--accent); }
.tab[aria-disabled="true"] { opacity: 0.4; }
.tabs[data-pending] .panel { opacity: 0.6; transition: opacity 150ms 150ms; }
.indicator { position: absolute; left: anchor(left); width: anchor-size(width); transition: left 200ms, width 200ms; }`}</CodeBlock>
      <p>
        The Indicator is an empty <code>&lt;span&gt;</code>: without <code>anchor-size()</code> (or
        another width) it has no width and draws nothing. In development an absolutely positioned
        Indicator with no width or height logs a <code>console.warn</code> naming the fix.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "ArrowRight / ArrowLeft",
            "Tab, horizontal list",
            "Next / previous Tab (swapped under `direction: rtl`); wraps if `loop`.",
          ],
          ["ArrowDown / ArrowUp", "Tab, vertical list", "Next / previous Tab; wraps if `loop`."],
          ["Home / End", "Tab", "First / last Tab, disabled or not."],
          [
            "Any of these with Alt, Ctrl or Meta, or already default-prevented",
            "Tab",
            "Not handled: the key is the browser's.",
          ],
          [
            "Enter / Space",
            "Tab",
            "Selects the focused Tab (the only way to select by keyboard in manual mode).",
          ],
          [
            "Tab",
            "Tab",
            "Leaves the list: the selected Tab is the only Tab stop (roving `tabindex`), and the Panel is next.",
          ],
        ]}
      />
      <ul>
        <li>
          In automatic mode, moving focus between tabs selects. Focus entering the list from outside
          never selects.
        </li>
        <li>
          Disabled tabs are focusable with arrow keys (<code>aria-disabled</code>), but never
          selected.
        </li>
        <li>
          With no selection (<code>null</code>, or a value that matches no tab), the List itself is
          the Tab stop and hands focus to the first enabled tab.
        </li>
        <li>
          <code>aria-selected</code> follows the optimistic selection. <code>aria-orientation</code>{" "}
          is always set on the List.
        </li>
        <li>
          Key presses with Alt, Ctrl or Meta are left to the browser, and so is a key your own{" "}
          <code>onKeyDown</code> on a Tab prevented.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-tabs` plus `fsui-tabs-next` or `fsui-tabs-prev`: the DOM order of the new tab relative to the committed one. Only `fsui-tabs` when the order cannot be determined (no committed tab, or a value with no rendered Tab). These types are public API: key a `transition` map on them, and add them with `addTransitionType` for a controlled change ([Transitions](/concepts/transitions#controlled)). A string `transition` is keyed on an internal per-instance type instead, which this component's own dispatch adds."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Tab and Indicator show the optimistic selection (`aria-selected`, `data-selected`); Panels show the committed one. `data-pending` is on the Root, on the Tab that is the optimistic selection, and mirrored on the Indicator; never on a Panel."
        }
      >
        <h4>Walkthrough</h4>
        <Example file="TabsSaved.tsx" css="tabs.css">
          <TabsSaved />
        </Example>
        <ol>
          <li>
            Select Billing: the tab and indicator move immediately, the Root and the Billing tab get{" "}
            <code>data-pending</code>, the Profile panel stays.
          </li>
          <li>
            The save resolves: the Billing panel replaces Profile in one commit, sliding by the{" "}
            <code>fsui-tabs-next</code> type.
          </li>
          <li>
            The save rejects: the selection rolls back to the committed tab and the error reaches
            the Error Boundary.
          </li>
          <li>
            Selecting another tab while one is pending replaces the intent; clicking the committed
            tab again is a real dispatch that cancels the pending switch.
          </li>
        </ol>
        <Callout title="Automatic activation and slow actions">
          <p>
            With <code>activationMode="automatic"</code>, every arrow key press dispatches. Prefer{" "}
            <code>"manual"</code> when the action awaits a server round trip, or do not return the
            promise (<code>{"(next) => { void save(next); }"}</code>).
          </p>
        </Callout>
        <p>
          Without a <code>valueChangeAction</code> (uncontrolled), a switch does not wait for an
          action pending elsewhere in the app: the Tab moves at once and the Panel follows in a
          deferred render, which still keeps the old Panel while the new one suspends. With a{" "}
          <code>valueChangeAction</code>, or controlled, a switch also waits for any other action
          pending in the app: the Tab moves at once, the Root shows <code>data-pending</code>, and
          the Panel switches when that action settles. See{" "}
          <a href="/concepts/action-props#pending-actions-hold-transitions">
            Pending actions hold other transitions
          </a>
          .
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "A newly selected Panel that suspends keeps the current Panel on screen until it is ready, while the new Tab is already selected and pending. A `<Suspense>` inside the Panel shows its fallback instead. Tab content must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'Selection is library-owned. With `keepMounted="until-found"`, find-in-page or a text fragment can reveal a hidden panel; that is dispatched with `reason: "platform"`, and if a controlled parent refuses, the panel is hidden again once the action settles.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'Markup and ARIA. With `keepMounted="until-found"`, hidden panels are in the HTML (as plain `hidden`; find-in-page reaches them after hydration). Switching tabs needs JavaScript.'
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4 id="router">Controlled by a router</h4>
      <CodeBlock>{`// \`section\` comes from the URL; navigating is the state update.
<Tabs.Root value={section} valueChangeAction={(next) => navigate(\`/settings/\${next}\`)}>
  ...
</Tabs.Root>`}</CodeBlock>
      <p>
        A controlled <code>value</code> that matches no tab is allowed (a sub-route without a tab):
        nothing is selected and a development warning explains it.
      </p>
      <p>
        Whether the Panel&apos;s <code>transition</code> animates a switch, and whether a pending
        action holds it, depends on how the router renders a navigation. A router that keeps its
        state in an external store (TanStack Router) renders every navigation urgently: the Tab
        switches in a synchronous commit and the Panel in the deferred render that follows, and
        nothing holds either. The deferred commit starts a view transition around the Panel switch,
        but its types are not reliable: none for Back and Forward, and for a click only sometimes
        the direction. A class on the map&apos;s <code>default</code> animates every switch; a map
        keyed on the direction types alone animates nothing dependable. With such a router, use a{" "}
        <code>default</code> class, leave <code>transition</code> off the Panels, or mirror the
        value into React state (
        <a href="/concepts/transitions#tanstack-router">Worked example: TanStack Router</a>).
      </p>
      <p>
        React Router 8 hands a navigation&apos;s new route to React in <code>startTransition</code>{" "}
        unless the router has <code>{"useTransitions={false}"}</code> (
        <a href="/concepts/react-router#use-transitions">React Router</a>). With the prop left out
        or <code>true</code>, the Tab shows the new value at once with <code>data-pending</code>,
        and the Panel switches when the new route renders, which a save pending elsewhere holds.
      </p>
      <h4>Tabs as links</h4>
      <CodeBlock>{`<Tabs.Tab value="docs" render={<a href="/docs" />}>Docs</Tabs.Tab>`}</CodeBlock>
      <h4>Preserved panels and find-in-page</h4>
      <CodeBlock>{`{/* The draft survives switching tabs. */}
<Tabs.Panel value="editor" keepMounted>
  <DraftEditor />
</Tabs.Panel>

{/* In the server HTML and found by Ctrl+F; finding text selects the tab. */}
<Tabs.Panel value="changelog" keepMounted="until-found">
  <Changelog />
</Tabs.Panel>`}</CodeBlock>
    </DocPage>
  );
}
