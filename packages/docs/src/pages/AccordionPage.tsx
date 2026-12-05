import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { AccordionFaq } from "../examples/AccordionFaq.js";
import { AccordionThreads } from "../examples/AccordionThreads.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function AccordionPage() {
  return (
    <DocPage
      title="Accordion"
      description="An accordion built on <details>/<summary>: no JavaScript when you need no state; actions, optimistic data-open and Suspense-friendly panels when you do."
    >
      <p className="page-intro">
        Built on <code>&lt;details&gt;</code> and <code>&lt;summary&gt;</code>. Without value props
        its behaviour needs no JavaScript (the parts still ship as client modules; see{" "}
        <a href="/concepts/server-components">Server Components</a>); with them it becomes a regular{" "}
        <a href="/concepts/pending-and-optimistic#state-owner">state owner</a> with actions,
        optimistic <code>data-open</code> and Suspense-friendly panels.
      </p>
      <p>
        For one disclosure on its own, use <a href="/components/collapsible">Collapsible</a>: the
        same <code>&lt;details&gt;</code> base without the wrapper, with its own <code>open</code> /{" "}
        <code>openChangeAction</code>. An <code>Accordion.Item</code> outside any Root still works
        as a JS-free disclosure, but it has no library mode.
      </p>

      <Example file="AccordionFaq.tsx" css="accordion.css">
        <AccordionFaq />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Accordion } from "@funstack/ui/accordion";

<Accordion.Root>                     {/* div: state, keyboard navigation */}
  <Accordion.Item value="shipping">  {/* details */}
    <Accordion.Trigger>              {/* summary: must be the Item's first child */}
      <h3>Shipping</h3>
    </Accordion.Trigger>
    <Accordion.Panel>                {/* div: the content */}
      We ship worldwide.
    </Accordion.Panel>
  </Accordion.Item>
</Accordion.Root>`}</CodeBlock>
      <p>
        There is no Header part: the only valid place for a heading is inside the{" "}
        <code>&lt;summary&gt;</code>, so put it in the Trigger. If you use <code>render</code>, the
        Item must still render a <code>&lt;details&gt;</code> and the Trigger a{" "}
        <code>&lt;summary&gt;</code> (development warning otherwise).
      </p>

      <h3 id="how-it-works">How it works</h3>
      <h4>Two modes</h4>
      <Table
        head={["", "JS-free mode", "Library mode"]}
        rows={[
          [
            "Selected when",
            "Root has none of `value`, `defaultValue`, `valueChangeAction`",
            "Root has any of them",
          ],
          ["Open state owner", "the browser", "React (committed state)"],
          ["Initial open", "`Item defaultOpen`", "`Root defaultValue` / `value`"],
          ["`exclusive`", "native `<details name>` group", "the library keeps at most one value"],
          [
            "`data-open`, `data-pending`",
            "not emitted; style with `:open`",
            "emitted (optimistic)",
          ],
          ["Works before hydration", "yes, fully", "yes; reconciled on mount"],
          [
            "`transition` (Item, Panel)",
            "no effect (development warning)",
            "animates the commit that ends an action",
          ],
          ["`state.open`", "`false` (React holds no value)", "optimistic (Panel: committed)"],
        ]}
      />
      <p>
        See <a href="/concepts/browser-owned-state">Browser-owned state</a> for the reasoning.
        Switching modes after mount is not supported.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Accordion.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "exclusive",
            type: "boolean",
            default: "false",
            description:
              "At most one item open. Also decides the value type: `V | null` when exclusive, `V[]` otherwise. Fixed at mount: a later change is ignored (development warning).",
          },
          {
            name: "value",
            type: "readonly V[]  |  V | null (exclusive)",
            description:
              "Controlled open items. undefined means uncontrolled; [] or null means none open. Selects library mode. `V` is the item value type: a declared union you pass is kept, a literal is `string` ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultValue",
            type: "readonly V[]  |  V | null (exclusive)",
            description: "Initial open items in uncontrolled library mode. Selects library mode.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V[] | V | null, AccordionValueChangeDetails<V>>",
            description: (
              <>
                Called with the next open items on every change, inside the Root's transition. Sync,
                async or a Server Function. <code>details</code>: <code>reason</code> (a{" "}
                <code>ChangeReason</code>; Accordion dispatches <code>"activate"</code> or{" "}
                <code>"platform"</code>), <code>added</code> (the items the change opened) and{" "}
                <code>removed</code> (the items it closed), the diff every set-valued component
                reports, in document order. With <code>exclusive</code>, opening B while A is open
                is <code>added: ["b"]</code>, <code>removed: ["a"]</code>. In multiple mode the
                array lists items in document order. Selects library mode. {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Disables every item: Triggers get aria-disabled="true" and never toggle. A click on a disabled control runs no `onClick`, a `render` element\'s included ([unavailable parts](/concepts/render#unavailable)).',
          },
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description:
              "ArrowDown on the last Trigger moves to the first and ArrowUp on the first to the last. With false the arrows stop at the ends.",
          },
          {
            name: "experimental_interpolateSize",
            type: "boolean",
            default: "false",
            description: (
              <>
                Sets <code>interpolate-size: allow-keywords</code> on the root so{" "}
                <code>::details-content</code> can transition <code>height</code> to{" "}
                <code>auto</code>. Chromium only today; merged under your <code>style</code>.
              </>
            ),
          },
          ...functionProps("AccordionRootState"),
          renderProp("div", "AccordionRootState"),
        ]}
      />
      <PartFacts
        state={
          "`AccordionRootState` is `{ value, pending, disabled }`; `value` is the optimistic open items in document order, always an array (one entry at most with `exclusive`), and `[]` in JS-free mode."
        }
        owned={"`onKeyDown`, `data-pending`, `data-disabled`."}
      />

      <h4>
        <code>Accordion.Item</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required in both modes. Identifies the item in the Root's value. `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "false",
            description:
              "JS-free mode only: renders the initial open attribute. Ignored in library mode (development warning).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The Trigger gets aria-disabled and never toggles. Enforced by a click handler, so in JS-free mode it does not hold before hydration. A click on a disabled control runs no `onClick`, a `render` element's included ([unavailable parts](/concepts/render#unavailable)).",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              'Library mode only. The class of the `<ViewTransition>` around the `<details>`. A string animates this item\'s own opens and closes (the commit that ends the action) and its own mount and unmount ([only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)); the other items are not named and cross-fade with the page. To make them slide, give every Item the map `{ "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" }` and keep the string on the Panel ([recipe](/concepts/transitions#siblings)). A controlled `value` you change in your own transition needs a map keyed on `fsui-accordion-open` / `-close` plus `addTransitionType`. A type map is React\'s: it names every Item that has it and that a commit with its types reaches, and each plays the class; end it with `default: "none"` ([Type maps](/concepts/transitions#type-maps)).',
          },
          ...functionProps("AccordionItemState"),
          renderProp("details", "AccordionItemState"),
        ]}
      />
      <PartFacts
        state={
          "`AccordionItemState` is `{ value, open, pending, disabled }`; `open` is optimistic, and `false` in JS-free mode (the browser owns it and React holds no value; style with `:open`)."
        }
        owned={
          "`open`, `name`, `suppressHydrationWarning`, `data-open`, `data-pending`, `data-disabled`, and `onToggle` in library mode."
        }
      />

      <h4>
        <code>Accordion.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "AccordionTriggerState",
            "Rendered from optimistic state; must not suspend. A heading inside is recommended.",
          ),
          renderProp("summary", "AccordionTriggerState"),
        ]}
      />
      <PartFacts
        state={"`AccordionTriggerState` is the Item's state."}
        owned={
          "`aria-disabled`, `data-open`, `data-pending`, `data-disabled`, and `onClick` in library mode (and on disabled items)."
        }
        note={
          "Links and form controls inside the summary keep their own behaviour and do not toggle the item. No `transition` prop: everything the Trigger renders is optimistic, and the Item's boundary covers it; animate `data-open` with CSS. Use `disabled` on the Item or Root, not `aria-disabled`."
        }
      />

      <h4>
        <code>Accordion.Panel</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "Library mode only. The class of the `<ViewTransition>` around the panel's `div`. A string animates content that mounts or changes in this item's own opens and closes, and the Panel's own mount and unmount ([only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)); a control inside the Panel and another item's change start none. A type map is React's: it names every Panel that has it and that a commit with its types reaches, and each plays the class; end it with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)).",
          },
          ...functionProps(
            "AccordionPanelState",
            "Always mounted. The function form receives committed open: use it to mount content lazily.",
          ),
          renderProp("div", "AccordionPanelState"),
        ]}
      />
      <PartFacts
        state={
          "`AccordionPanelState` is `{ value, open, disabled }`; `open` is committed (`false` in JS-free mode)."
        }
        owned={"`data-disabled`."}
        note={
          'Panels have no `keepMounted`: closed content is always in the DOM, which keeps it searchable. A popup open inside a panel that closes (a Popover, Dialog) leaves the screen with it, still open and with no `onOpenChange`, and is shown again without moving focus when the panel opens (a modal Dialog takes focus); a popup held open by focus or the pointer (a Menu, a Combobox or MultiSelect listbox, a NavigationMenu panel, a HoverCard) closes instead, with a `"dismiss"` ([Which popups come back](/components/popover#which-come-back)); one open on mount inside a closed panel is shown when the panel opens. A popup in JS-free mode inside it is closed with it.'
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:open`", "Item (`details`)", "Committed open state, both modes."],
          ["`data-open`", "Item, Trigger", "Optimistic open state (library mode only)."],
          ["`data-pending`", "Root", "An action is in flight."],
          ["`data-pending`", "Item, Trigger", "This item's open state is changing."],
          ["`data-disabled`", "Root, Item, Trigger, Panel", "Disabled by prop or by the Root."],
          ["`aria-disabled`", "Trigger", '`"true"` when disabled.'],
          ["`::details-content`", "Item", "The native content slot: animate it."],
        ]}
      />
      <CodeBlock language="css">{`.trigger { list-style: none; }                 /* hide the UA marker */
.trigger::-webkit-details-marker { display: none; }
.trigger::before { content: "▸" / ""; }  /* empty alt text: not in the name */
.item:open > .trigger:not([data-pending])::before,
.trigger[data-open]::before { content: "▾" / ""; }  /* flips at once in library mode */

/* Open/close animation, every engine, both modes */
.item::details-content {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 200ms ease, content-visibility 200ms allow-discrete;
}
.item:open::details-content { grid-template-rows: 1fr; }
.panel { min-height: 0; overflow: hidden; }

@media (prefers-reduced-motion: reduce) {
  .item::details-content { transition: none; }
}`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          ["Enter / Space", "Trigger", "Toggles the Item (native)."],
          ["Tab / Shift+Tab", "anywhere", "Every Trigger is a Tab stop."],
          [
            "ArrowDown / ArrowUp",
            "Trigger",
            "Next / previous Trigger in the same Root, disabled ones included; wraps if `loop`.",
          ],
          ["Home / End", "Trigger", "First / last Trigger, disabled or not."],
          [
            "Any of these with Alt, Ctrl or Meta, or already default-prevented",
            "Trigger",
            "Not handled: the key is the browser's (Ctrl+Home scrolls the page).",
          ],
        ]}
      />
      <ul>
        <li>
          The summary's disclosure role and expanded state are native. No <code>aria-*</code> is
          added except <code>aria-disabled</code>.
        </li>
        <li>
          HTML forbids <code>aria-expanded</code> on a summary, so assistive technology hears the
          committed state; <code>data-open</code> is visual only. For an audible pending state,
          render an <code>aria-live</code> region from the Trigger's state.
        </li>
        <li>
          Disabled Triggers stay focusable and the arrow keys reach them, so they are announced as
          unavailable. Focus never moves on open or close.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "Library mode: `fsui-accordion`, plus `fsui-accordion-open` when the change opened an item (`details.added` is non-empty) and `fsui-accordion-close` when it closed one (`details.removed` is non-empty); an exclusive switch carries both. JS-free mode starts no transitions. These types are public API: key a `transition` map on them, and add them with `addTransitionType` for a controlled change ([Transitions](/concepts/transitions#controlled)). A string `transition` is keyed on an internal per-instance type instead, which this component's own dispatch adds."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Library mode: the Item and Trigger show the optimistic open state (`data-open`) and `data-pending` while their open state is changing; the Root carries `data-pending` while an action is in flight. The `<details>` element (`:open`, and what assistive technology hears) and the Panel's function child follow the committed state. JS-free mode has no optimistic or pending state."
        }
      >
        <h4 id="async-walkthrough">Walkthrough (library mode)</h4>
        <Example file="AccordionThreads.tsx" css="accordion.css">
          <AccordionThreads />
        </Example>
        <ol>
          <li>
            Click a Trigger: the click is intercepted, the chevron flips (<code>data-open</code>),
            the item and Trigger get <code>data-pending</code>, and{" "}
            <code>
              valueChangeAction(next, {'{ reason: "activate", added: [item], removed: [] }'})
            </code>{" "}
            runs.
          </li>
          <li>
            The commit renders the Panel's function child with <code>open: true</code>; the replies
            suspend, so React holds the commit. The <code>&lt;details&gt;</code> stays closed.
          </li>
          <li>
            The data arrives: the item opens with its content in one commit, and{" "}
            <code>data-pending</code> goes.
          </li>
          <li>
            If the action rejects, <code>data-open</code> reverts, the item never opens, and the
            error goes to the nearest Error Boundary.
          </li>
        </ol>
        <Callout title="Find-in-page in library mode">
          <p>
            The browser opens a closed item when find-in-page or a text fragment matches its
            content. The Accordion dispatches that as <code>reason: "platform"</code> with the{" "}
            <code>toggle</code> event. If a controlled parent does not adopt the change, the item is
            closed again when the action settles. Disabled items are re-closed without dispatching.
            A reveal while the item's close is pending is dispatched too; a match in content that is
            still open while its close is pending changes nothing the browser reports, so the close
            commits and hides it.
          </p>
        </Callout>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "The Panel is always mounted; its function child receives the committed `open`, which is how you mount content lazily. If that content suspends, the item stays closed with the Trigger pending until the content is ready, then opens. Trigger content must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'JS-free mode: the browser owns every `<details open>`, and `exclusive` is the native `name` group; style with `:open` and animate with `::details-content`. Library mode: open state is library-owned, but the browser can still open a closed item (find-in-page, a text fragment, a click before hydration). That is dispatched with `reason: "platform"`, and the committed state is re-applied once the action settles.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'JS-free mode: everything: open and close, Enter and Space, the `exclusive` group (`<details name>`), find-in-page, CSS animation. Hydration only adds arrow-key navigation and `disabled`. Library mode: the native toggle; items opened before hydration are reconciled on mount with one `valueChangeAction` call (`reason: "platform"`).'
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4>Persist open sections with a Server Function</h4>
      <CodeBlock>{`// Server Component
<Accordion.Root defaultValue={user.openSections} valueChangeAction={saveOpenSections}>
  ...
</Accordion.Root>`}</CodeBlock>
      <h4>Animate item boxes with ViewTransition</h4>
      <CodeBlock>{`<Accordion.Root exclusive defaultValue={null} valueChangeAction={save}>
  <Accordion.Item value="a" transition="grow">...</Accordion.Item>
</Accordion.Root>`}</CodeBlock>
      <p>
        Use either the <code>transition</code> prop or a <code>::details-content</code> CSS
        transition for a given change, not both. The string animates the item that opened or closed
        only: the items below it are not named and cross-fade to their new place with the page.
      </p>
      <h4 id="move-siblings">Slide the other items with the change</h4>
      <p>
        To make the items below travel, name every Item with a map that uses <code>"auto"</code>{" "}
        (the browser&apos;s move and resize) and keep the string on the Panel, which animates the
        changed item&apos;s content alone:
      </p>
      <CodeBlock>{`const move = { "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" };

<Accordion.Item value="a" transition={move}>
  <Accordion.Trigger>Shipping</Accordion.Trigger>
  <Accordion.Panel transition="fade">...</Accordion.Panel>
</Accordion.Item>`}</CodeBlock>
      <p>
        A map with a class of your own that has motion makes every Item play it, changed or not, so
        keep maps to <code>"auto"</code> here. Every named Item takes no clicks while the view
        transition runs (<a href="/concepts/transitions#input">Input during a view transition</a>).
      </p>
    </DocPage>
  );
}
