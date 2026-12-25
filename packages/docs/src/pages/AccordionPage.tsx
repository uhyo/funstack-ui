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
        An Accordion is a set of items that open and close, built on <code>{"<details>"}</code> and{" "}
        <code>{"<summary>"}</code>. It has two modes. If you pass no value props, the browser does
        all the work, and the items open without JavaScript. If you do, the Accordion holds the open
        state itself, with an action, optimistic state and content that may suspend.
      </p>
      <p>
        For a single item, use <a href="/components/collapsible">Collapsible</a>.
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
        Put a heading inside the Trigger, because a <code>{"<summary>"}</code> is the only valid
        place for it. If you use <code>render</code>, the Item must still render a{" "}
        <code>{"<details>"}</code> and the Trigger a <code>{"<summary>"}</code>.
      </p>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="two-modes">Two modes</h4>
      <Table
        head={["", "JS-free mode", "Library mode"]}
        rows={[
          [
            "Selected when",
            "Root has none of `value`, `defaultValue`, `valueChangeAction`",
            "Root has any of them",
          ],
          ["Open state owner", "the browser", "React (committed state)"],
          ["Which item is open at first", "`Item defaultOpen`", "`Root defaultValue` / `value`"],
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
        The mode is fixed when the Accordion mounts. See{" "}
        <a href="/concepts/browser-owned-state#two-modes">Browser-owned state</a> for the reasoning.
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
              "At most one item is open. The value is then `V | null` instead of `V[]`. Fixed at mount.",
          },
          {
            name: "value",
            type: "readonly V[]  |  V | null (exclusive)",
            description:
              "Controlled open items. `[]` or `null` means that none is open. Selects library mode. `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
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
              'Disables every item: Triggers get aria-disabled="true" and never toggle. A click on it runs no `onClick` ([unavailable parts](/concepts/render#unavailable)).',
          },
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description:
              "ArrowDown on the last Trigger moves to the first, and ArrowUp on the first to the last. With `false`, the arrow keys stop at the ends.",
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
          "`AccordionRootState` is `{ value, pending, disabled }`. `value` is the optimistic list of open items, in document order. It is always an array, also with `exclusive`. In JS-free mode it is `[]`."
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
              "Required in both modes. Identifies the item in the Root's value. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "false",
            description:
              "In JS-free mode, whether the item starts open. Ignored in library mode, with a warning in development.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The Trigger gets aria-disabled and never toggles. Enforced by a click handler, so in JS-free mode it does not hold before hydration. A click on it runs no `onClick` ([unavailable parts](/concepts/render#unavailable)).",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              'In library mode, the class of the `<ViewTransition>` around the `<details>`. A string animates this item\'s own opens and closes and its own [mount and unmount](/concepts/transitions#mount-unmount). To make the other items slide too, use [the recipe](#move-siblings). To animate a controlled change that you make in your own transition, use a map ([recipe](/concepts/transitions#controlled)). End every map with `default: "none"` ([Type maps](/concepts/transitions#type-maps)).',
          },
          ...functionProps("AccordionItemState"),
          renderProp("details", "AccordionItemState"),
        ]}
      />
      <PartFacts
        state={
          "`AccordionItemState` is `{ value, open, pending, disabled }`. `open` is optimistic. In JS-free mode it is always `false`, so style with `:open` instead."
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
          "Links and form controls inside the Trigger keep their own behaviour and do not toggle the item. To disable a Trigger, use `disabled` on the Item or the Root. There is no `transition` prop: animate `data-open` with CSS."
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
              "In library mode, the class of the `<ViewTransition>` around the panel's `div`. A string animates content that changes when this item opens or closes, and the Panel's own [mount and unmount](/concepts/transitions#mount-unmount). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)).",
          },
          ...functionProps(
            "AccordionPanelState",
            "Always mounted. The function form receives the committed `open`. Use it to mount the content only when the item is open.",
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
          "A Panel has no `keepMounted`, because closed content is always in the DOM, where find-in-page can reach it. An open popup inside it is hidden together with it. Which popups come back when it opens again depends on the kind of popup: see [Which popups come back](/components/popover#which-come-back)."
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
            "Not handled: the key is the browser's. For example, Ctrl+Home scrolls the page.",
          ],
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
          A disabled Trigger stays focusable, and the arrow keys reach it, so it is announced as
          unavailable. Focus never moves when an item opens or closes.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "In library mode, `fsui-accordion`, with `fsui-accordion-open` if an item opened and `fsui-accordion-close` if one closed. With `exclusive`, one change can have both. JS-free mode has no transitions. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "In library mode, the Item and the Trigger show the optimistic state in `data-open`, and carry `data-pending` while it is changing. The Root carries `data-pending` while an action runs. The `<details>` element itself, and with it `:open`, follows the committed state.\n\nJS-free mode has no optimistic or pending state."
        }
      >
        <h4 id="async-walkthrough">What happens on a click in library mode</h4>
        <Example file="AccordionThreads.tsx" css="accordion.css">
          <AccordionThreads />
        </Example>
        <ol>
          <li>
            The user clicks a Trigger. The chevron turns, because <code>data-open</code> changes at
            once. The Item and the Trigger get <code>data-pending</code>, and{" "}
            <code>
              {'valueChangeAction(next, { reason: "activate", added: [item], removed: [] })'}
            </code>{" "}
            runs.
          </li>
          <li>
            The Panel's function child renders with <code>open: true</code>. In this example its
            content suspends, so the item stays closed.
          </li>
          <li>
            When the data arrives, the item opens with its content, and <code>data-pending</code>{" "}
            goes away.
          </li>
          <li>
            If the action rejects, <code>data-open</code> goes back, the item never opens, and the
            error reaches the nearest Error Boundary.
          </li>
        </ol>
        <Callout title="Find-in-page in library mode">
          <p>
            The browser opens a closed item when find-in-page or a text fragment finds its content.
            The Accordion dispatches this with <code>{'reason: "platform"'}</code> and the{" "}
            <code>toggle</code> event. If you do not adopt the change in controlled mode, the item
            closes again when the action has settled. A disabled item closes again without a
            dispatch.
          </p>
        </Callout>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "In library mode, an item whose content suspends stays closed, with its Trigger pending, until the content is ready. To mount the content only when the item is open, give the Panel a function child, which receives the committed `open`. The content of a Trigger must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'In JS-free mode, the browser owns every `<details open>`, and `exclusive` uses the native `name` attribute. Style with `:open`, and animate with `::details-content`.\n\nIn library mode, the library owns the open state, but the browser can still open an item, for example through find-in-page. The Accordion dispatches that with `reason: "platform"`. When the action has settled, the DOM shows the committed state.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'In JS-free mode, everything works except arrow keys and `disabled`. In library mode, items also open and close. When the Accordion hydrates, it calls `valueChangeAction` once for the items that the user changed, with `reason: "platform"`.'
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
        For one change, use either the <code>transition</code> prop or a CSS transition on{" "}
        <code>::details-content</code>, not both. A string animates only the item that opened or
        closed. The items below it cross-fade to their new place with the page.
      </p>
      <h4 id="move-siblings">Slide the other items with the change</h4>
      <p>
        To make the items below slide, give every Item a map with <code>{'"auto"'}</code>, which is
        the browser's own move and resize. Keep the string on the Panel, where it animates only the
        content of the changed item:
      </p>
      <CodeBlock>{`const move = { "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" };

<Accordion.Item value="a" transition={move}>
  <Accordion.Trigger>Shipping</Accordion.Trigger>
  <Accordion.Panel transition="fade">...</Accordion.Panel>
</Accordion.Item>`}</CodeBlock>
      <p>
        Do not use a class with motion of your own in the Item's map, because every Item would play
        it, also those that did not change. While the animation runs, the Items{" "}
        <a href="/concepts/transitions#input">take no clicks</a>.
      </p>
    </DocPage>
  );
}
