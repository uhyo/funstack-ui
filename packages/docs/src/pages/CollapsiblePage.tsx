import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { CollapsibleFilters } from "../examples/CollapsibleFilters.js";
import { CollapsibleReplies } from "../examples/CollapsibleReplies.js";
import { CollapsibleSpoiler } from "../examples/CollapsibleSpoiler.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function CollapsiblePage() {
  return (
    <DocPage
      title="Collapsible"
      description="One disclosure built on <details>/<summary>: no JavaScript when you need no state; actions, optimistic data-open and Suspense-friendly content when you do."
    >
      <p className="page-intro">
        A Collapsible is one region that opens and closes. The Root is a <code>{"<details>"}</code>{" "}
        and the Trigger its <code>{"<summary>"}</code>. It has two modes. If you pass no open props,
        the browser does all the work, and the region opens without JavaScript. If you do, the
        Collapsible holds the open state itself, with an action, optimistic state and content that
        may suspend.
      </p>
      <p>
        For a set of regions with arrow keys, or with only one open at a time, use{" "}
        <a href="/components/accordion">Accordion</a>.
      </p>

      <Example file="CollapsibleSpoiler.tsx" css="collapsible.css">
        <CollapsibleSpoiler />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Collapsible } from "@funstack/ui/collapsible";

<Collapsible.Root>          {/* details: state and the transition */}
  <Collapsible.Trigger>     {/* summary: must be the Root's first child */}
    Advanced options
  </Collapsible.Trigger>
  <Collapsible.Panel>       {/* div: the content */}
    ...
  </Collapsible.Panel>
</Collapsible.Root>`}</CodeBlock>
      <p>
        The Trigger must be the first child of the Root. To open the Collapsible from another place,
        control <code>open</code> (<a href="#recipes">recipe</a>). You can put a heading inside the
        Trigger. If you use <code>render</code>, the Root must still render a{" "}
        <code>{"<details>"}</code> and the Trigger a <code>{"<summary>"}</code>.
      </p>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="two-modes">Two modes</h4>
      <Table
        head={["", "JS-free mode", "Library mode"]}
        rows={[
          [
            "Selected when",
            "Root has none of `open`, `defaultOpen`, `openChangeAction`",
            "Root has any of them (`defaultOpen={false}` included)",
          ],
          ["Open state owner", "the browser", "React (committed state)"],
          ["Initial open", "closed", "`defaultOpen` / `open`"],
          [
            "`data-open`, `data-pending`",
            "not emitted; style with `:open`",
            "emitted (optimistic)",
          ],
          ["Works before hydration", "yes, fully", "yes; reconciled on mount"],
          [
            "`transition` (Root, Panel)",
            "no effect (development warning)",
            "animates the commit that ends an action",
          ],
          ["`state.open`", "`false` (React holds no value)", "optimistic (Panel: committed)"],
        ]}
      />
      <p>
        A Collapsible that starts open is in library mode, because <code>defaultOpen</code> selects
        it. It still opens and closes before hydration. The mode is fixed when the Collapsible
        mounts. See <a href="/concepts/browser-owned-state#two-modes">Browser-owned state</a> for
        the reasoning.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Collapsible.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. undefined means uncontrolled. Selects library mode.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "none (JS-free mode)",
            description:
              "Initial open state in uncontrolled mode. Selects library mode, also when it is `false`.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, CollapsibleOpenChangeDetails>",
            description: (
              <>
                Called with the next open state on every change, inside the Root's transition. Sync,
                async or a Server Function. <code>details.reason</code> (a <code>ChangeReason</code>
                ) is <code>"activate"</code> for the Trigger, or <code>"platform"</code> when the
                browser opened or closed the <code>&lt;details&gt;</code> itself. There is no{" "}
                <code>onOpenChange</code>: every change is a request. Selects library mode.{" "}
                {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'The Trigger gets aria-disabled="true" and never toggles. Enforced by a click handler, so in JS-free mode it does not hold before hydration. A click on it runs no `onClick` ([unavailable parts](/concepts/render#unavailable)).',
          },
          {
            name: "experimental_interpolateSize",
            type: "boolean",
            default: "false",
            description: (
              <>
                Sets <code>interpolate-size: allow-keywords</code> on the{" "}
                <code>&lt;details&gt;</code> so <code>::details-content</code> can transition{" "}
                <code>height</code> to <code>auto</code>. Chromium only today; merged under your{" "}
                <code>style</code>. Both modes.
              </>
            ),
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              'In library mode, the class of the `<ViewTransition>` around the `<details>`. A string animates this Collapsible\'s own opens and closes and its own [mount and unmount](/concepts/transitions#mount-unmount). To animate a controlled change that you make in your own transition, use a map ([recipe](/concepts/transitions#controlled)). End every map with `default: "none"` ([Type maps](/concepts/transitions#type-maps)).',
          },
          ...functionProps(
            "CollapsibleRootState",
            "Content, or a function of the Root's state. The Trigger must come first.",
          ),
          renderProp("details", "CollapsibleRootState"),
        ]}
      />
      <PartFacts
        state={
          "`CollapsibleRootState` is `{ open, pending, disabled }`. `open` is optimistic. In JS-free mode it is always `false`, so style with `:open` instead."
        }
        owned={
          "`open`, `name`, `suppressHydrationWarning`, `data-open`, `data-pending`, `data-disabled`, and `onToggle` in library mode."
        }
      />

      <h4>
        <code>Collapsible.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "CollapsibleTriggerState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp("summary", "CollapsibleTriggerState"),
        ]}
      />
      <PartFacts
        state={"`CollapsibleTriggerState` is the Root's state."}
        owned={
          "`aria-disabled`, `data-open`, `data-pending`, `data-disabled`, and `onClick` in library mode (and when disabled)."
        }
        note={
          "To disable the Trigger, use `disabled` on the Root. There is no `transition` prop: animate `data-open` with CSS. Links and form controls inside the Trigger keep their own behaviour and do not toggle the Collapsible."
        }
      />

      <h4>
        <code>Collapsible.Panel</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "In library mode, the class of the `<ViewTransition>` around the panel's `div`. A string animates content that changes when this Collapsible opens or closes, and the Panel's own [mount and unmount](/concepts/transitions#mount-unmount). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)).",
          },
          ...functionProps(
            "CollapsiblePanelState",
            "Always mounted. In library mode, the function form receives the committed `open`. Use it to mount the content only when the Collapsible is open.",
          ),
          renderProp("div", "CollapsiblePanelState"),
        ]}
      />
      <PartFacts
        state={
          "`CollapsiblePanelState` is `{ open, disabled }`; `open` is committed (`false` in JS-free mode)."
        }
        owned={"`data-disabled`."}
        note={
          "A Panel has no `keepMounted`, because closed content is always in the DOM, where find-in-page can reach it. It has no `data-open` either: select `details:open > .panel`. An open popup inside it is hidden together with it. Which popups come back when it opens again depends on the kind of popup: see [Which popups come back](/components/popover#which-come-back)."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:open`", "Root (`details`)", "Committed open state, both modes."],
          ["`data-open`", "Root, Trigger", "Optimistic open state (library mode only)."],
          ["`data-pending`", "Root, Trigger", "Library mode: an action is in flight."],
          ["`data-disabled`", "Root, Trigger, Panel", "The Root's `disabled` prop."],
          ["`aria-disabled`", "Trigger", '`"true"` when disabled.'],
          ["`::details-content`", "Root", "The native content slot: animate it."],
        ]}
      />
      <CodeBlock language="css">{`.c > summary { list-style: none; }                /* hide the UA marker */
.c > summary::-webkit-details-marker { display: none; }
.c > summary::before { content: "▸" / ""; }  /* empty alt text: not in the name */
.c:open > summary:not([data-pending])::before,
.c > summary[data-open]::before { content: "▾" / ""; }   /* flips at once in library mode */

/* Open/close animation, every engine, both modes */
.c::details-content {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 200ms ease, content-visibility 200ms allow-discrete;
}
.c:open::details-content { grid-template-rows: 1fr; }
.c > .panel { min-height: 0; overflow: hidden; }

@media (prefers-reduced-motion: reduce) {
  .c::details-content { transition: none; }
}`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          ["Enter / Space", "Trigger", "Toggles (native)."],
          ["Tab / Shift+Tab", "anywhere", "The Trigger is a Tab stop; closed content is skipped."],
        ]}
      />
      <ul>
        <li>
          The role and the expanded state of the Trigger are native. The library adds no{" "}
          <code>aria-*</code> except <code>aria-disabled</code>.
        </li>
        <li>
          Assistive technology hears the committed state, because HTML does not allow{" "}
          <code>aria-expanded</code> on a <code>{"<summary>"}</code>. <code>data-open</code> is only
          visual. For a pending state that is announced, render an <code>aria-live</code> region
          from the Trigger's state.
        </li>
        <li>
          The content of the Trigger is its accessible name. If the label changes, as from "Show
          replies" to "Hide replies", a screen reader announces both the new name and the expanded
          state.
        </li>
        <li>A disabled Trigger stays focusable. Focus never moves on open or close.</li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "In library mode, `fsui-collapsible`, with `fsui-collapsible-open` or `fsui-collapsible-close`. JS-free mode has no transitions. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "In library mode, the Root and the Trigger show the optimistic state in `data-open`, and carry `data-pending` while an action runs. The `<details>` element itself, and with it `:open`, follows the committed state. A second click while pending reverses the first.\n\nJS-free mode has no optimistic or pending state."
        }
      >
        <h4 id="async-walkthrough">What happens on a click in library mode</h4>
        <Example file="CollapsibleFilters.tsx" css="collapsible.css">
          <CollapsibleFilters />
        </Example>
        <ol>
          <li>
            The user clicks the Trigger. The chevron turns, because <code>data-open</code> changes
            at once. The Root and the Trigger get <code>data-pending</code>, and{" "}
            <code>{'openChangeAction(true, { reason: "activate" })'}</code> runs.
          </li>
          <li>
            If the save resolves, the <code>{"<details>"}</code> opens, and{" "}
            <code>data-pending</code> goes away.
          </li>
          <li>
            If it rejects, <code>data-open</code> goes back, the content never opens, and the error
            reaches the nearest Error Boundary.
          </li>
        </ol>
        <Callout title="Find-in-page in library mode">
          <p>
            The browser opens a closed Collapsible when find-in-page or a text fragment finds its
            content. The Collapsible dispatches this with <code>{'reason: "platform"'}</code> and
            the <code>toggle</code> event, and the content stays visible while the action runs. If
            you do not adopt the change in controlled mode, it closes again when the action has
            settled. A disabled Collapsible closes again without a dispatch.
          </p>
        </Callout>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "In library mode, a Collapsible whose content suspends stays closed, with its Trigger pending, until the content is ready. To mount the content only when it is open, give the Panel a function child, which receives the committed `open`. The content of the Trigger must not suspend."
        }
      >
        <Example file="CollapsibleReplies.tsx" css="collapsible.css">
          <CollapsibleReplies />
        </Example>
      </BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'In JS-free mode, the browser owns `<details open>`. Style with `:open`, and animate with `::details-content`.\n\nIn library mode, the library owns the open state, but the browser can still change it, for example through find-in-page. The Collapsible dispatches that with `reason: "platform"`. When the action has settled, the DOM shows the committed state.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'In JS-free mode, everything works except `disabled`. In library mode, the Collapsible also opens and closes. When it hydrates and finds a change by the user, it calls `openChangeAction` once, with `reason: "platform"` and no event.'
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4>Remember the open state with a Server Function</h4>
      <CodeBlock>{`// Server Component
import { rememberOpen } from "./actions"; // "use server"

<Collapsible.Root defaultOpen={prefs.filtersOpen} openChangeAction={rememberOpen.bind(null, "filters")}>
  <Collapsible.Trigger>Filters</Collapsible.Trigger>
  <Collapsible.Panel><Filters /></Collapsible.Panel>
</Collapsible.Root>`}</CodeBlock>
      <p>
        Every toggle here waits for the server. If it should not wait, pass a client function that
        calls the Server Function and does not return its promise.
      </p>
      <h4>Open from a control elsewhere</h4>
      <CodeBlock>{`"use client";
const [open, setOpen] = useState(false);

<button type="button" onClick={() => setOpen(true)}>Show details</button>

<Collapsible.Root open={open} openChangeAction={setOpen}>
  <Collapsible.Trigger>Details</Collapsible.Trigger>
  <Collapsible.Panel>...</Collapsible.Panel>
</Collapsible.Root>`}</CodeBlock>
      <p>
        Pass the same setter to the button and to the Collapsible. The Trigger's click and
        find-in-page go through <code>openChangeAction</code>. The other control is your own button,
        so give it <code>aria-expanded</code> and <code>aria-controls</code> if it needs them.
      </p>
      <p>
        Set the state in the button's <code>onClick</code>, which is an{" "}
        <a href="/concepts/action-props#urgent-update">urgent update</a>. The panel then opens even
        while a save is pending elsewhere in the app. A <code>Button</code> with{" "}
        <code>{"action={() => setOpen(true)}"}</code> would wait for that save. The Trigger's own
        toggle also waits, because the Root is controlled: see{" "}
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          Pending actions hold other transitions
        </a>
        .
      </p>
      <h4>Animate the box with ViewTransition</h4>
      <CodeBlock>{`<Collapsible.Root defaultOpen={false} transition="grow">...</Collapsible.Root>`}</CodeBlock>
      <p>
        For one change, use either the <code>transition</code> prop or a CSS transition on{" "}
        <code>::details-content</code>, not both. The content after the Collapsible jumps unless you
        give it a <code>{"<ViewTransition>"}</code> of its own.
      </p>
    </DocPage>
  );
}
