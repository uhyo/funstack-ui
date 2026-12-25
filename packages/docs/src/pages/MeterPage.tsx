import { CodeBlock } from "../components/CodeBlock.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { MeterStorage } from "../examples/MeterStorage.js";
import { MeterStrength } from "../examples/MeterStrength.js";
import { functionProps, renderProp } from "./shared-props.js";

export function MeterPage() {
  return (
    <DocPage
      title="Meter"
      description="A gauge on div[role=meter] with the platform's low / high / optimum regions, localised aria-valuetext, and a Root that is itself a Server Component."
    >
      <p className="page-intro">
        A Meter shows a measurement within a known range, such as the storage used, the strength of
        a password or a battery level. It follows the WAI-ARIA <code>meter</code> role. It has the
        same parts as <a href="/components/progress">Progress</a>, and adds <strong>regions</strong>
        : <code>low</code>, <code>high</code> and <code>optimum</code> decide whether the value is
        good, not so good, or bad.
      </p>

      <Example file="MeterStorage.tsx" css="meter.css">
        <MeterStorage />
      </Example>
      <p>
        This example is a Server Component, and so is <code>Meter.Root</code>. The region, the text
        and the <code>getAriaValueText</code> function were computed on the server.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Meter } from "@funstack/ui/meter";

<Meter.Root value={used} max={quota} low={quota * 0.7} high={quota * 0.9} optimum={0}
            format={{ style: "unit", unit: "gigabyte", maximumFractionDigits: 1 }}>
  <Meter.Label>Storage</Meter.Label>
  <Meter.Value>{({ formattedValue, max }) => \`\${formattedValue} of \${max} GB\`}</Meter.Value>
  <Meter.Track>
    <Meter.Indicator />
  </Meter.Track>
</Meter.Root>`}</CodeBlock>
      <p>
        <code>value</code> is <strong>required</strong>, because a meter is never indeterminate. A
        value that is not a finite number is shown as <code>min</code>, and logs a warning in
        development.
      </p>
      <p>
        In a Server Component, pass functions to the Root only, because the other parts are Client
        Components. To format the content of a part, use the Root's <code>children</code> function,
        as the storage example does (see{" "}
        <a href="/components/progress">Progress, Server Components</a>).
      </p>

      <h3 id="how-it-works">How it works</h3>
      <h4>Regions</h4>
      <p>
        The defaults are those of HTML: <code>low</code> is <code>min</code>, <code>high</code> is{" "}
        <code>max</code>, and <code>optimum</code> is the midpoint. With them, every value is in the{" "}
        <code>optimum</code> region. A boundary outside the range is moved to its edge, and{" "}
        <code>high</code> is never below <code>low</code>.
      </p>
      <Table
        head={["Where optimum is", "value", "data-region"]}
        rows={[
          ["`optimum < low` (lower is better)", "`value <= low`", "`optimum`"],
          ["", "`low < value <= high`", "`suboptimum`"],
          ["", "`high < value`", "`even-less-good`"],
          ["`high < optimum` (higher is better)", "`high <= value`", "`optimum`"],
          ["", "`low <= value < high`", "`suboptimum`"],
          ["", "`value < low`", "`even-less-good`"],
          ["`low <= optimum <= high` (the middle is best)", "`low <= value <= high`", "`optimum`"],
          ["", "otherwise", "`suboptimum` (never `even-less-good`)"],
        ]}
      />
      <p>
        The names are Chromium's, as in <code>::-webkit-meter-optimum-value</code>. Firefox's native{" "}
        <code>{"<meter>"}</code> treats a value exactly on a boundary differently.
      </p>
      <p>
        The default <code>aria-valuetext</code> does not mention the region. If it matters, say it
        with <code>getAriaValueText</code>, as the storage example does ("4.6 GB, almost full").
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Meter.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "number",
            description: "Required. Clamped to `[min, max]`.",
          },
          { name: "min", type: "number", default: "0", description: "The start of the range." },
          {
            name: "max",
            type: "number",
            default: "100",
            description:
              "The end of the range. The default differs from the native `<meter>`, where it is 1. If `max <= min`, the meter shows 0%, and a warning is logged in development.",
          },
          {
            name: "low",
            type: "number",
            default: "min",
            description:
              "The upper end of the low part of the range. If it is not a finite number, the default applies.",
          },
          {
            name: "high",
            type: "number",
            default: "max",
            description:
              "The lower end of the high part of the range. If it is not a finite number, the default applies.",
          },
          {
            name: "optimum",
            type: "number",
            default: "(min + max) / 2",
            description:
              "The best value. It decides which part of the range is `optimum`. If it is not a finite number, the default applies.",
          },
          {
            name: "format",
            type: "Intl.NumberFormatOptions",
            default: '{ style: "percent" }',
            description:
              "As on [Progress](/components/progress): the percent style formats the fraction, and any other style formats the value.",
          },
          {
            name: "locale",
            type: "string | readonly string[]",
            default: "the runtime's",
            description:
              "BCP 47 tag, or a preference list of tags, for `Intl.NumberFormat`. Pass it when a client component is server-rendered; see [Direction and locales](/concepts/direction-and-locales).",
          },
          {
            name: "getAriaValueText",
            type: "(value: number, state: MeterState) => string | null | undefined",
            description:
              "Returns the `aria-valuetext`. `null` or `undefined` renders none. The default is `formattedValue`.",
          },
          ...functionProps("MeterState"),
          renderProp("div", "MeterState"),
        ]}
      />
      <PartFacts
        state={"`MeterState`, which every part receives. Its fields are listed under State below."}
        owned={
          "`role`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `aria-labelledby` (your ids, then the Label's), `data-region`, and the `--meter-*` custom properties in `style`, where your own values win."
        }
      />
      <h4>
        <code>Meter.Track</code>, <code>Meter.Indicator</code>, <code>Meter.Label</code>,{" "}
        <code>Meter.Value</code>
      </h4>
      <p>
        As on Progress, with <code>MeterState</code>. <code>Meter.Value</code> shows{" "}
        <code>formattedValue</code> by default and is <code>aria-hidden</code> unless you pass{" "}
        <code>aria-hidden={"{false}"}</code>.
      </p>
      <PropsTable rows={[...functionProps("MeterState"), renderProp("div | span", "MeterState")]} />
      <PartFacts
        state={"`MeterState`."}
        owned={"`data-region` on each part, and `id` on the Label."}
      />

      <h4>State</h4>
      <Table
        head={["Field", "Type", "Meaning"]}
        rows={[
          ["`value`", "`number`", "Clamped to `[min, max]`."],
          ["`min`, `max`", "`number`", "The range."],
          ["`low`, `high`, `optimum`", "`number`", "After the defaults and clamping."],
          ["`percentage`", "`number`", "0 to 100."],
          ["`formattedValue`", "`string`", "The `Intl.NumberFormat` text."],
          ["`valueText`", "`string | null`", "What `aria-valuetext` carries."],
          ["`region`", '`"optimum" | "suboptimum" | "even-less-good"`', "See Regions."],
        ]}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-region`", "every part", "`optimum`, `suboptimum` or `even-less-good`."],
          ["`--meter-value`", "Root (inherited)", "The percentage."],
          [
            "`--meter-low`, `--meter-high`, `--meter-optimum`",
            "Root (inherited)",
            "The boundaries as percentages, for drawing the zones.",
          ],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>
        A meter must have a name, from a <code>Meter.Label</code> or an <code>aria-label</code>.
        Screen readers support the <code>meter</code> role less evenly than <code>progressbar</code>
        . Changes of the value are not announced.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "None, and no part has a `transition` prop. The value changes when your own state changes."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={"None. A Meter only displays a value."}
      />

      <BehaviourSection id="suspense" summary={"Nothing special. A Meter does not suspend."} />

      <BehaviourSection id="browser-owned-state" summary={"None."} />

      <BehaviourSection
        id="before-hydration"
        summary={
          "Everything works, because there is no behaviour. The HTML has the values and the data attributes, so your CSS draws the bar from the first paint. The Root is a Server Component."
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4>Next to a Field's control</h4>
      <p>
        A Meter is not a form control, so a Field does not connect to it. Put it next to the
        control, with its own <code>Meter.Label</code>. To describe the control with the meter's
        text, give <code>Meter.Value</code> an <code>id</code> and add it to the control's{" "}
        <code>aria-describedby</code>. Do not use a <code>Field.Root</code> for a Meter alone.
      </p>
      <Example file="MeterStrength.tsx" css="meter.css">
        <MeterStrength />
      </Example>
    </DocPage>
  );
}
