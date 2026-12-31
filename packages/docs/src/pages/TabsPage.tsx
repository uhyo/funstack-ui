import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { TabsForm } from "../examples/TabsForm.js";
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
              "Controlled selected value. `null` selects nothing, and `undefined` means uncontrolled. `V` is the type of the value: see [Typed values](/concepts/action-details#typed-values).",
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
            description:
              'Runs in the Root\'s transition when another tab is selected. If it rejects, the change is undone, and the error goes to the [ActionErrorProvider](/concepts/action-errors). `details.reason` is `"activate"` for a click, a key, or the focus in automatic mode. It is `"platform"` when the browser\'s find-in-page showed a panel with `keepMounted="until-found"`, and when [an error is in a hidden panel](#form-around). ' +
              ACTION_WAITS,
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
            description:
              "Lets the browser move the focus with the arrow keys, Home and End, through the `focusgroup` attribute. Works in Chromium. In other browsers, the library does it.",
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
              "Required. The value this tab selects; unique within the Root. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-details#typed-values)).",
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
          '`role` (`"tab"`), `type` (on a `<button>`), `id`, `aria-selected`, `aria-controls` (merged with yours; the Panel id only while a Panel with that `value` is mounted), `aria-disabled`, `tabIndex`, `focusgroupstart` (on the selected Tab with the flag, removed otherwise), `onClick`, `onKeyDown`, `onFocus`, `data-selected`, `data-pending`, `data-disabled`, `data-orientation`, and `anchor-name` in `style` for the Indicator (your `style` wins).'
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
              "Required. The tab this panel belongs to. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-details#typed-values)).",
          },
          {
            name: "keepMounted",
            type: 'boolean | "until-found"',
            description:
              'What happens to the panel while its tab is not selected. Without this prop, the panel is mounted when its tab is first selected, and then stays mounted in a hidden `<Activity>`, with its state ([Panels keep their content](#kept-panels)). With `true`, it is also mounted before its tab is selected. With `false`, it is unmounted each time. With `"until-found"`, it is in the server HTML, its effects stay active, and the browser\'s find-in-page can select its tab.',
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
          '`role` (`"tabpanel"`), `id`, `aria-labelledby` (merged with yours), `hidden`, `data-selected`, `data-orientation`, `data-disabled`.'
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
          ["`data-selected`", "Panel", "Committed selection. A hidden panel does not have it."],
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
        <Example file="TabsSaved.tsx" css="tabs.css">
          <TabsSaved />
        </Example>
        <p>
          The tab and the indicator change at once. The Panel follows when the save has resolved. If
          the user selects another tab in the meantime, that tab is saved next. Until that save has
          resolved, the Panel of an earlier tab stays under the newly selected tab.
        </p>
        <Callout title="Automatic activation and slow actions">
          <p>
            With <code>{'activationMode="automatic"'}</code>, every arrow key press runs the action.
            If the action waits for a server, use <code>{'"manual"'}</code>, or do not return the
            promise: <code>{"(next) => { void save(next); }"}</code>.
          </p>
        </Callout>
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
      <p>
        If every Panel renders the <code>{"<Outlet />"}</code> of your router, pass{" "}
        <code>{"keepMounted={false}"}</code> to them. A hidden Panel would otherwise render the new
        route a second time.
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
      <h4 id="kept-panels">Panels keep their content</h4>
      <p>
        <strong>A panel stays mounted after its tab was selected once.</strong> When the user comes
        back, they find what they left: typed text, unsaved changes and the state of your
        components. React hides the panel with an <code>{"<Activity>"}</code>:
      </p>
      <ul>
        <li>
          <strong>Your effects stop.</strong> The cleanup of each effect runs when the tab is left,
          and the effect runs again when the user comes back. The state stays, so a data request
          that was made once is not made again.
        </li>
        <li>
          <strong>
            A <code>{"<video>"}</code> goes on playing.
          </strong>{" "}
          Pause it in the cleanup of a layout effect, or pass <code>{"keepMounted={false}"}</code>.
        </li>
        <li>
          <strong>The server HTML has only the selected panel</strong>, except for panels with{" "}
          <code>{'keepMounted="until-found"'}</code>.
        </li>
        <li>
          <strong>Typed text is saved as usual.</strong> A click on another tab moves the focus out
          of a TextField, which then saves. If that save fails after the panel is hidden, the text
          and the message are there when the user comes back.
        </li>
        <li>
          <strong>An action goes on while its panel is hidden</strong>, and the user can come back
          at any time. The exception is a transition that your own code starts in a hidden panel,
          for example from a timer: the other panel then stays until that transition ends. Pass{" "}
          <code>{"keepMounted={false}"}</code> to avoid this.
        </li>
        <li>
          <strong>Ids and radio names must be unique across the panels that stay mounted.</strong>{" "}
          If two of them use the same <code>id</code>, a label can focus the wrong input. Native
          radio buttons of one form with the same <code>name</code> are one group, also in different
          panels.
        </li>
        <li>
          <strong>A popup leaves the screen with its panel.</strong> Which popups come back depends
          on the kind of popup (
          <a href="/components/popover#which-come-back">Which popups come back</a>).
        </li>
      </ul>
      <p>The prop is for the panels that need something else:</p>
      <CodeBlock>{`{/* Starts from nothing at each visit. */}
<Tabs.Panel value="wizard" keepMounted={false}>
  <Wizard />
</Tabs.Panel>

{/* Loads before the first visit. */}
<Tabs.Panel value="comments" keepMounted>
  <Suspense fallback={<p>Loading...</p>}>
    <Comments />
  </Suspense>
</Tabs.Panel>

{/* In the server HTML and found by Ctrl+F; finding text selects the tab. */}
<Tabs.Panel value="changelog" keepMounted="until-found">
  <Changelog />
</Tabs.Panel>`}</CodeBlock>

      <h4 id="loading-in-a-hidden-panel">Data that loads in a hidden panel</h4>
      <p>
        <strong>
          Wrap content that loads data in a <code>{"<Suspense>"}</code> inside its panel
        </strong>{" "}
        if it can load while the panel is hidden. For example, the <code>keepMounted</code> panel
        above loads before the first visit.
      </p>
      <p>
        <strong>Without it, React can report an error if the Tabs is removed too early.</strong>{" "}
        This happens when the Tabs leaves the page while the hidden panel is still loading, or while
        a transition that started in the hidden panel is still running. The error is a{" "}
        <code>TypeError</code> in an <code>unhandledrejection</code> event on <code>window</code>,
        so an error reporting service may show it. Nothing on the page breaks.
      </p>

      <h4 id="form-around">A form over several tabs</h4>
      <Example file="TabsForm.tsx" css="tabs.css">
        <TabsForm />
      </Example>
      <p>
        <strong>The controls of a hidden panel are part of the form around the Tabs.</strong> They
        are submitted, and they are validated:
      </p>
      <ul>
        <li>
          <strong>A panel that was never mounted has no controls.</strong> Its fields are not
          submitted, and its <code>required</code> fields do not block. Pass{" "}
          <code>keepMounted</code> to every panel if the form needs all of them.
        </li>
        <li>
          <strong>
            The <code>validate</code> of a hidden Field runs too.
          </strong>{" "}
          It can compare fields of different tabs.
        </li>
        <li>
          <strong>An error brings its tab back.</strong> If the user submits and the first invalid
          control is in a hidden panel, the Tabs selects that tab and the control gets the focus.
          The same happens for the first field with an error in the <code>errors</code> of a{" "}
          <a href="/components/field">Form.Root</a>.
        </li>
        <li>
          <strong>
            This calls <code>valueChangeAction</code>
          </strong>{" "}
          with <code>{'reason: "platform"'}</code>. A controlled Tabs must follow it. Otherwise the
          form is blocked and the user does not see why.
        </li>
        <li>
          <strong>A reset starts the hidden panels again</strong>, because it unmounts them. This
          includes the reset of a <code>Form.Root</code> after a success. All state in them is lost,
          not only the values of the controls.
        </li>
        <li>
          <strong>
            A control that is tied to the form by its <code>form</code> attribute is not reset
          </strong>{" "}
          while its panel is hidden, if the Tabs is outside that form. It is submitted with its old
          value until the user comes back to its tab.
        </li>
        <li>
          <strong>
            <code>keepMounted</code> fields are not in the server HTML.
          </strong>{" "}
          If the form must work before hydration, pass <code>{'keepMounted="until-found"'}</code>.
        </li>
      </ul>
      <h4 id="submission-waits">A submission waits for the hidden panels</h4>
      <p>
        <strong>React updates a hidden panel later than the rest of the page.</strong> So that the
        form never sends the fields of the previous record, the Tabs holds a submission until its
        hidden panels are up to date. Usually this takes less than a tenth of a second. The Tabs and
        a <code>Form.Root</code> around it have <code>data-pending</code> meanwhile.
      </p>
      <p>
        <strong>A submission is what the browser calls one:</strong> a press of a submit button,
        Enter in a field, or <code>form.requestSubmit()</code>. It does not matter whether the form
        is a <code>Form.Root</code> or a <code>{"<form>"}</code>. A <code>Button</code> with an{" "}
        <code>action</code> and <code>form.submit()</code> are not submissions, and they do not
        wait.
      </p>
      <ul>
        <li>
          <strong>
            <code>onSubmit</code> and the form's action run a little after the click.
          </strong>{" "}
          Further presses during the wait are ignored. If the Tabs has no hidden panel, nothing
          waits.
        </li>
        <li>
          <strong>A hidden panel that is loading delays the submission</strong> until the data is
          there. The same is true for an action that is still running in it. To submit without the
          loading fields, wrap them in a <code>{"<Suspense>"}</code>.
        </li>
        <li>
          <strong>Code that reads the form at another time does not wait.</strong> For example,{" "}
          <code>new FormData(form)</code> in a click handler can see old values in a hidden panel.
        </li>
        <li>
          <strong>The effects of a hidden panel run once at each submission</strong> if the panel
          has controls of the form. They are cleaned up right after it, and nothing of the panel is
          seen. An effect of your own that opens something, such as a toast, does so then. Popups of
          this library stay closed.
        </li>
        <li>
          <strong>
            Text from an external store can stay old in a hidden panel without controls
          </strong>{" "}
          until the user comes back to its tab. An external store is one that is read with{" "}
          <code>useSyncExternalStore</code>. Controls that show its values are submitted with the
          current ones.
        </li>
        <li>
          <strong>
            <code>form.requestSubmit()</code> can be refused for an old value
          </strong>{" "}
          if a field in a hidden panel was invalid and has just become valid. Its tab opens, and the
          next submission works. The same is true for Enter in a form without a submit button. A
          press of a submit button does not have this limit.
        </li>
        <li>
          <strong>
            A <code>{"<Suspense>"}</code> around the Tabs can show its fallback during a submission
          </strong>{" "}
          if the new value of an external store makes a hidden panel load data. With a{" "}
          <code>{"<Suspense>"}</code> inside the panel, the submission does not wait for that data:
          a field that is loading again is sent with the value it had before.
        </li>
      </ul>
    </DocPage>
  );
}
