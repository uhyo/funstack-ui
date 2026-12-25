import { CodeBlock } from "../components/CodeBlock.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { SeparatorLayout } from "../examples/SeparatorLayout.js";
import { renderProp, stylingProps } from "./shared-props.js";

export function SeparatorPage() {
  return (
    <DocPage
      title="Separator"
      description="A line between two pieces of content: an hr with aria-orientation and data-orientation, a decorative mode, and a component that is itself a Server Component."
    >
      <p className="page-intro">
        A Separator is a line between two pieces of content. Compared with a bare{" "}
        <code>{"<hr>"}</code>, it adds a vertical orientation and a decorative mode. It has no state
        and no action. It has no <code>{'"use client"'}</code>, so a Server Component can render it
        on the server.
      </p>

      <Example file="SeparatorLayout.tsx" css="separator.css">
        <SeparatorLayout />
      </Example>
      <p>
        This example is a Server Component, and so is <code>Separator</code>. The{" "}
        <code>className</code> function ran on the server.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Separator } from "@funstack/ui/separator";

<article>…</article>
<Separator />                                     {/* hr role="separator" aria-orientation="horizontal" */}
<article>…</article>

<nav aria-label="Breadcrumb">
  <a href="/">Home</a>
  <Separator orientation="vertical" decorative /> {/* hr role="none" data-orientation="vertical" data-decorative */}
  <a href="/docs">Docs</a>
</nav>`}</CodeBlock>
      <p>
        A Separator renders an <code>{"<hr>"}</code>, which cannot have <code>children</code>. It
        writes its role itself, so a <code>render</code> element with another tag is a separator
        too.
      </p>

      <h3 id="props">Props</h3>
      <PropsTable
        rows={[
          {
            name: "orientation",
            type: '"horizontal" | "vertical"',
            default: '"horizontal"',
            description:
              "The direction of the line itself. For example, a vertical separator sits between things in a row. Rendered as `aria-orientation` and `data-orientation`.",
          },
          {
            name: "decorative",
            type: "boolean",
            default: "false",
            description:
              'A visual line with no meaning. Set it for a line that only tidies a row or a list. Leave it `false` for a break that you would describe to a reader, such as "the comments start here".',
          },
          ...stylingProps("SeparatorState"),
          {
            ...renderProp("hr", "SeparatorState"),
            description:
              "Replaces the `<hr>` (element form), or takes over the rendering (function form). The part writes the role, so any element is a separator (or, with `decorative`, none).",
          },
        ]}
      />
      <PartFacts
        state={
          '`SeparatorState` is `{ orientation, decorative }`, the two props (`orientation` defaults to `"horizontal"`).'
        }
        owned={
          '`role` in both modes (`"separator"`, or `"none"` while `decorative`; either wins over a `render` element\'s own), `aria-orientation`, `data-orientation`, `data-decorative`.'
        }
        note={"Every other `<hr>` prop passes through."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-orientation`",
            "Separator",
            '`"horizontal"` or `"vertical"`, always (decorative too).',
          ],
          ["`aria-orientation`", "Separator", "The same value; absent while `decorative`."],
          ["`data-decorative`", "Separator", "Present while `decorative` (`state.decorative`)."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Case", "Rendered", "Announced"]}
        rows={[
          ["default", "`hr[role=separator][aria-orientation=horizontal]`", "separator"],
          [
            '`orientation="vertical"`',
            "`hr[role=separator][aria-orientation=vertical]`",
            "separator, vertical where the screen reader says so",
          ],
          ["`decorative`", "`hr[role=none][data-decorative]`", "nothing"],
        ]}
      />
      <ul>
        <li>Not focusable, no keyboard interaction, in every case.</li>
        <li>
          Inside a <a href="/components/menu">Menu</a>, a <a href="/components/toolbar">Toolbar</a>{" "}
          or a <a href="/components/select">Select</a>, use <code>Menu.Separator</code>,{" "}
          <code>Toolbar.Separator</code> (it takes the orientation perpendicular to the
          toolbar&apos;s) or <code>Select.Separator</code>.
        </li>
        <li>
          Inside a listbox, such as a <a href="/components/combobox">Combobox</a> or a{" "}
          <a href="/components/multi-select">MultiSelect</a>, use{" "}
          <code>{"<Separator decorative />"}</code>. ARIA does not allow a separator with a meaning
          there.
        </li>
        <li>
          For a line with a word in it, such as "or", use <code>{"render={<div>or</div>}"}</code>.
          The word is not announced, so do not use it for anything that matters.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={"None: the separator never changes on its own, and it takes no `transition` prop."}
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={"None: no state, no action, nothing pending."}
      />

      <BehaviourSection
        id="suspense"
        summary={"Nothing specific: the separator renders no content region."}
      />

      <BehaviourSection id="browser-owned-state" summary={"None."} />

      <BehaviourSection
        id="before-hydration"
        summary={
          "Everything works, because there is no behaviour. If a Server Component renders it, it runs once, on the server."
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4>CSS</h4>
      <p>
        The library ships no CSS. An <code>&lt;hr&gt;</code> has user-agent margins, a border and a
        border-derived height, so reset them:
      </p>
      <CodeBlock language="css">{`.separator { margin: 0; border: 0; background: var(--line); flex: none; }
.separator[data-orientation="horizontal"] { block-size: 1px; inline-size: 100%; }
.separator[data-orientation="vertical"]   { inline-size: 1px; align-self: stretch; }`}</CodeBlock>
      <p>
        Tailwind: <code>data-[orientation=horizontal]:h-px data-[orientation=vertical]:w-px</code>.
      </p>
      <h4>Inside a Toolbar</h4>
      <p>
        Use <code>Toolbar.Separator</code> inside a Toolbar. A plain <code>Separator</code> does not
        know the Toolbar's orientation, so it stays horizontal unless you set{" "}
        <code>orientation</code>.
      </p>
    </DocPage>
  );
}
