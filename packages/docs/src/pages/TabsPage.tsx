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
        A Tabs shows one of several panels, and follows the WAI-ARIA Tabs pattern. The tabs show the
        optimistic selection, so a click takes effect at once. The panels show the committed one. If
        a panel suspends, the current panel stays on screen while the new tab shows{" "}
        <code>data-pending</code>.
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
        The Indicator is an empty span without styles. The library anchors it to the selected Tab,
        and your CSS places it there with CSS Anchor Positioning. This is the least CSS for an
        underline, with class names of your own:
      </p>
      <CodeBlock language="css">{`.list { position: relative; display: flex; }
.indicator { position: absolute; bottom: 0; left: anchor(left); width: anchor-size(width);
             height: 3px; background: royalblue; }`}</CodeBlock>
      <p>
        Give the List an accessible name with <code>aria-label</code> or{" "}
        <code>aria-labelledby</code>. The library connects each Tab to its Panel through{" "}
        <code>value</code>, so you need not keep them in the same order. A Tab names its Panel in{" "}
        <code>aria-controls</code> only while that Panel is mounted.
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
              "Controlled selected value. null selects nothing; undefined means uncontrolled. `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
          },
          {
            name: "defaultValue",
            type: "V | null",
            default: "null",
            description:
              "Initial value in uncontrolled mode. To start with nothing selected, pass `null`. In development, a Tabs with neither `value` nor `defaultValue` logs a warning.",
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
              "With `automatic`, moving focus with an arrow key selects the tab. With `manual`, arrow keys only move focus, and Enter, Space or a click selects.",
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
              "Disables every Tab (still focusable, never dispatches). A click on it runs no `onClick` ([unavailable parts](/concepts/render#unavailable)).",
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
              "Required. The value this tab selects; unique within the Root. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Focusable but inert: aria-disabled="true", never dispatches. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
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
          "There is no `transition` prop, because everything that a Tab renders is optimistic. Animate the selection with a CSS `transition` on `[data-selected]`. To animate what changes when the action ends, wrap the content of the Tab in your own `<ViewTransition>` with a map on `fsui-tabs`."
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
              "Required. The tab this panel belongs to. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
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
              "The class of the Panel's `<ViewTransition>`. A string animates the switches of this Tabs and the Panel's own [mount and unmount](/concepts/transitions#mount-unmount). To animate a controlled change that you make in your own transition, use a map ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)).",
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
          "A Panel has `tabIndex={0}` by default. Pass `tabIndex={-1}` if it starts with focusable content."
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
          "A decorative span that follows the optimistic tab. Give it `position: absolute` and `anchor()` insets in CSS. A CSS `transition` on the insets makes it slide. It must come after the Tabs inside the List."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-pending`", "Root", "An action is running, or a panel is suspending."],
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
        An Indicator needs a width or a height, for example from <code>anchor-size()</code>. Without
        one, it draws nothing. In development, the library logs a warning.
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
            'Selects the focused Tab. With `activationMode="manual"`, this is the only way to select with the keyboard.',
          ],
          [
            "Tab",
            "Tab",
            "Leaves the list for the Panel. The selected Tab is the only Tab stop of the list.",
          ],
        ]}
      />
      <ul>
        <li>
          With <code>{'activationMode="automatic"'}</code>, moving focus between tabs selects. Focus
          that enters the list from outside never does.
        </li>
        <li>
          Disabled tabs are focusable with arrow keys (<code>aria-disabled</code>), but never
          selected.
        </li>
        <li>
          If nothing is selected, the List itself is the Tab stop, and passes the focus to the first
          enabled tab.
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
          "`fsui-tabs`, with `fsui-tabs-next` or `fsui-tabs-prev` for the direction from the committed tab to the new one, in DOM order. There is no direction if no tab was selected before. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The Tab and the Indicator show the optimistic selection, and the Panels show the committed one. `data-pending` is on the Root, on the Tab that the user is waiting for, and on the Indicator. It is never on a Panel."
        }
      >
        <h4>What happens on a switch</h4>
        <Example file="TabsSaved.tsx" css="tabs.css">
          <TabsSaved />
        </Example>
        <ol>
          <li>
            The user selects Billing. The tab and the indicator change at once, and the Root and the
            Billing tab get <code>data-pending</code>. The Profile panel stays.
          </li>
          <li>
            If the save resolves, the Billing panel replaces the Profile panel in one commit, and
            slides because of the <code>fsui-tabs-next</code> type.
          </li>
          <li>
            If the save rejects, the selection goes back to the committed tab, and the error reaches
            the Error Boundary.
          </li>
          <li>
            If the user selects another tab in the meantime, the latest one wins. A click on the
            committed tab cancels the pending switch.
          </li>
        </ol>
        <Callout title="Automatic activation and slow actions">
          <p>
            With <code>{'activationMode="automatic"'}</code>, every arrow key press runs the action.
            If the action waits for a server, use <code>{'"manual"'}</code>, or do not return the
            promise: <code>{"(next) => { void save(next); }"}</code>.
          </p>
        </Callout>
        <p>Whether a switch waits for other pending actions in the app depends on the props:</p>
        <ul>
          <li>
            <strong>
              Uncontrolled, without a <code>valueChangeAction</code>
            </strong>
            : it does not wait.
          </li>
          <li>
            <strong>
              Controlled, or with a <code>valueChangeAction</code>
            </strong>
            : the Tab changes at once, but the Panel switches only when all pending actions have
            settled. The Root has <code>data-pending</code> until then.
          </li>
        </ul>
        <p>
          See{" "}
          <a href="/concepts/action-props#pending-actions-hold-transitions">
            Pending actions hold other transitions
          </a>
          .
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "If a newly selected Panel suspends, the current Panel stays on screen until the new one is ready. To show a fallback instead, put a `<Suspense>` inside the Panel. The content of a Tab must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The library owns the selection. With `keepMounted="until-found"`, the browser\'s find-in-page can reveal a hidden panel. The Tabs dispatches that with `reason: "platform"`. If you do not adopt it in controlled mode, the panel is hidden again.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The markup and ARIA are there, but switching tabs needs JavaScript. With `keepMounted="until-found"`, the hidden panels are in the HTML, and find-in-page reaches them after hydration.'
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4 id="router">Controlled by a router</h4>
      <CodeBlock>{`// \`section\` comes from the URL; navigating is the state update.
<Tabs.Root value={section} valueChangeAction={(next) => navigate(\`/settings/\${next}\`)}>
  ...
</Tabs.Root>`}</CodeBlock>
      <p>
        A controlled <code>value</code> may match no tab, for example on a sub-route without one.
        Nothing is then selected, and a warning is logged in development.
      </p>
      <p>Whether a switch animates depends on how your router renders a navigation.</p>
      <p>
        <strong>React Router</strong> renders it in a transition. The Tab changes at once with{" "}
        <code>data-pending</code>, and the Panel switches when the new route renders. A pending
        action elsewhere holds it. This is different with <code>{"useTransitions={false}"}</code>:
        see <a href="/concepts/react-router#use-transitions">React Router</a>.
      </p>
      <p>
        <strong>TanStack Router</strong> renders it urgently, because its state is outside React. A
        pending action does not hold the switch, but the{" "}
        <a href="/concepts/transitions#transition-types">transition types</a> are not reliable. Use
        a class on the <code>default</code> entry of the map, leave <code>transition</code> off the
        Panels, or copy the value into React state: see{" "}
        <a href="/concepts/transitions#tanstack-router">the worked example</a>.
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
