import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ProgressForm } from "../examples/ProgressForm.js";
import { ProgressJobs } from "../examples/ProgressJobs.js";
import { ProgressUpload } from "../examples/ProgressUpload.js";
import { functionProps, renderProp } from "./shared-props.js";

const partProps = (element: string) => [
  ...functionProps("ProgressState"),
  renderProp(element, "ProgressState"),
];

export function ProgressPage() {
  return (
    <DocPage
      title="Progress"
      description="A progress bar on div[role=progressbar]: the display of someone else's action, correct in every lane, localised aria-valuetext, and a Root that is itself a Server Component."
    >
      <p className="page-intro">
        A Progress is a progress bar, and follows the WAI-ARIA <code>progressbar</code> role. It
        only displays a value. It has no action, no pending state and no optimistic state of its
        own, because it reports on <em>another</em> action, such as an upload.
      </p>
      <p>
        It has no behaviour, so a Server Component can render it (see{" "}
        <a href="#server-components">Server Components</a>).
      </p>

      <Example file="ProgressUpload.tsx" css="progress.css">
        <ProgressUpload />
      </Example>

      <Callout kind="warning" title="Report progress with a plain setState, not startTransition">
        <p>
          Usually, you wrap updates in <code>startTransition</code>. A value that reports on a{" "}
          <strong>pending action</strong> is the exception. React holds every transition until the
          pending action has settled, so the bar would stay at 0% and jump to 100% at the end. A
          plain <code>setState</code> after an <code>await</code> in the action is an urgent update,
          and renders at once:
        </p>
        <CodeBlock>{`startUpload(async () => {
  for await (const sent of upload(file)) setSent(sent);                       // renders at once
  // for await (const sent of upload(file)) startTransition(() => setSent(sent)); // held: 0% … 100%
});`}</CodeBlock>
        <p>
          A <code>setState</code> before the first <code>await</code> of the action is part of the
          transition, so it is held too. If the upload does not start at 0, set the first value
          before you call the action. For a state that exists only while the action runs, such as a
          "Preparing…" label, see{" "}
          <a href="/components/button#first-state">The first state of a long action</a>.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Progress } from "@funstack/ui/progress";

<Progress.Root value={uploaded} max={file.size} format={{ style: "unit", unit: "megabyte" }}>
  <Progress.Label>Uploading {file.name}</Progress.Label>  {/* span[id]; the Root references it */}
  <Progress.Value />                                    {/* span[aria-hidden]: "3.2 MB" */}
  <Progress.Track>                                      {/* div: the rail */}
    <Progress.Indicator />                              {/* span: the fill, sized by your CSS */}
  </Progress.Track>
</Progress.Root>

// A spinner: indeterminate (no value), named by aria-label, no parts needed.
<Progress.Root aria-label="Loading messages" className="spinner" />`}</CodeBlock>
      <p>
        The parts ship no styles, so the bar is invisible until your CSS sizes the Indicator from{" "}
        <code>--progress-value</code>. This is the least CSS for a bar, with class names of your
        own:
      </p>
      <CodeBlock language="css">{`.track { block-size: 8px; background: #ddd; }
.fill  { display: block; block-size: 100%; inline-size: var(--progress-value, 0%); background: royalblue; }`}</CodeBlock>
      <ul>
        <li>
          <strong>
            The Root is a <code>{'<div role="progressbar">'}</code>
          </strong>
          , not a native <code>{"<progress>"}</code>, which cannot be styled the same way in every
          browser. Assistive technology treats both alike.
        </li>
        <li>
          <strong>
            <code>value</code> is optional.
          </strong>{" "}
          Without a value, or with <code>null</code>, the bar is indeterminate. To switch, pass a
          number: <code>{"value={total === null ? null : done}"}</code>.
        </li>
        <li>
          <strong>
            <code>max</code> defaults to 100.
          </strong>{" "}
          For the native element, it is 1. A value outside the range is moved to its edge.
        </li>
        <li>
          <strong>Your CSS draws the bar</strong> from <code>--progress-value</code>, a percentage
          on the Root. Use it for a width, a <code>scale</code>, a <code>conic-gradient</code> or an
          SVG stroke (see <code>progress.css</code> above).
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>Progress.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "number | null",
            default: "null",
            description:
              "The current value, clamped to `[min, max]`. Without it, or with `null`, the bar is indeterminate. A value that is not a finite number has the same effect, and logs a warning in development.",
          },
          { name: "min", type: "number", default: "0", description: "The start of the range." },
          {
            name: "max",
            type: "number",
            default: "100",
            description:
              "The end of the range. The default differs from the native `<progress>`, where it is 1. If `max <= min`, the bar shows 0%, and a warning is logged in development.",
          },
          {
            name: "format",
            type: "Intl.NumberFormatOptions",
            default: '{ style: "percent" }',
            description:
              'The format of `aria-valuetext` and `Progress.Value`. A `percent` style formats the **fraction** of the range. Any other style formats the **value**: `{ style: "unit", unit: "megabyte" }` gives "3.2 MB".',
          },
          {
            name: "locale",
            type: "string | readonly string[]",
            default: "the runtime's",
            description:
              "A BCP 47 tag, or a list of tags, for `Intl.NumberFormat`. If a Client Component renders the bar and you use server rendering, pass it, so that the server and the browser render the same text. See [Direction and locales](/concepts/direction-and-locales).",
          },
          {
            name: "getAriaValueText",
            type: "(value: number | null, state: ProgressState) => string | null | undefined",
            description:
              "Returns the `aria-valuetext`. Receives the clamped value (`null` while indeterminate) and the state. `null` or `undefined` renders none. The default is `formattedValue`. A Server Component that renders the Root may pass it.",
          },
          ...functionProps("ProgressState"),
          renderProp("div", "ProgressState"),
        ]}
      />
      <PartFacts
        state={
          "`ProgressState`, which every part receives. Its fields are listed under State below."
        }
        owned={
          "`role`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `aria-labelledby` (your ids, then the Label's), `data-indeterminate`, `data-complete`, and `--progress-value` in `style`, where your own value wins."
        }
        note={"Everything else passes through to the `div`."}
      />
      <h4>
        <code>Progress.Track</code>, <code>Progress.Indicator</code>, <code>Progress.Label</code>
      </h4>
      <p>
        A <code>div</code> and two <code>span</code>s, with the data attributes of the state. The
        Label names the bar.
      </p>
      <PropsTable rows={partProps("div | span")} />
      <PartFacts
        state={"`ProgressState`."}
        owned={"`data-indeterminate` and `data-complete` on each part, and `id` on the Label."}
      />
      <h4>
        <code>Progress.Value</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "ProgressState",
            "Default: `state.formattedValue` (nothing while indeterminate), or a function of the state.",
          ),
          renderProp("span", "ProgressState"),
          {
            name: "aria-hidden",
            type: "boolean",
            default: "true",
            description:
              "Hidden from assistive technology by default, because `aria-valuetext` on the Root has the same text. Pass `false` if you render something else.",
          },
        ]}
      />
      <PartFacts
        state={"`ProgressState`."}
        owned={
          '`data-indeterminate`, `data-complete`. `aria-hidden="true"` is a default, not owned.'
        }
      />

      <h4>State</h4>
      <Table
        head={["Field", "Type", "Meaning"]}
        rows={[
          [
            "`value`",
            "`number | null`",
            "The value, clamped to `[min, max]`. `null` while indeterminate.",
          ],
          ["`min`, `max`", "`number`", "The range."],
          ["`percentage`", "`number | null`", "0 to 100; `null` while indeterminate."],
          [
            "`formattedValue`",
            "`string | null`",
            "The `Intl.NumberFormat` text (what `Progress.Value` shows).",
          ],
          ["`valueText`", "`string | null`", "What `aria-valuetext` carries."],
          ["`indeterminate`", "`boolean`", "`value` is `null`."],
          ["`complete`", "`boolean`", "The clamped value reached `max`."],
        ]}
      />
      <p>Every part receives the same state object.</p>

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-indeterminate`", "every part", "`value` is `null`."],
          ["`data-complete`", "every part", "The clamped value reached `max`."],
          [
            "`--progress-value`",
            "Root (inherited)",
            "The percentage, `0%` to `100%`. Absent while indeterminate.",
          ],
        ]}
      />
      <p>
        To select a bar in progress, use{" "}
        <code>:not([data-indeterminate]):not([data-complete])</code>. To animate the bar, register{" "}
        <code>--progress-value</code> with <code>@property</code> and <code>inherits: true</code>,
        and set a <code>transition</code> for it on the Root. The recipes in{" "}
        <code>progress.css</code> also have styles for reduced motion.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <h4>Labelling</h4>
      <p>
        A progress bar needs an accessible name. Render a <code>Progress.Label</code>, or pass{" "}
        <code>aria-label</code> or <code>aria-labelledby</code> to the Root. There is no warning for
        a missing name. A <code>{"<label for>"}</code> does not work, because the Root is not a form
        control.
      </p>
      <p>
        <strong>Next to a Field's control</strong>, a Progress keeps its own name, because it is not
        a form control. For the strength of a password, see <a href="/components/meter">Meter</a>.
      </p>

      <h4>What assistive technology hears</h4>
      <ul>
        <li>For the upload above: "Uploading report.pdf, progress bar, 3.2 megabytes".</li>
        <li>
          For an indeterminate bar: the name, the role and "busy" or "indeterminate". For your own
          words, pass <code>{'getAriaValueText={(v) => v === null ? "Connecting" : null}'}</code>.
        </li>
        <li>
          Changes of the value are <strong>not announced</strong>. Report the end with a toast or a
          live region from the last line of the action.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "None, and no part has a `transition` prop. The value changes when your own state changes."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={"None. A Progress only displays a value."}
      />

      <BehaviourSection id="suspense" summary={"A Progress works as a Suspense fallback."} />

      <BehaviourSection id="browser-owned-state" summary={"None."} />

      <BehaviourSection
        id="before-hydration"
        summary={
          "Everything works, because there is no behaviour. The HTML has the values and the data attributes, so your CSS draws the bar from the first paint."
        }
      >
        <h4 id="server-components">Server Components</h4>
        <p>
          <code>Progress.Root</code> has no <code>{'"use client"'}</code>, so a Server Component can
          render it on the server. You can then pass functions to the Root, such as{" "}
          <code>getAriaValueText</code>, <code>children</code> and <code>render</code>.
        </p>
        <p>
          The other parts are Client Components, so a Server Component cannot pass functions to
          them. To format the content of a part, use the Root's <code>children</code> function.
        </p>

        <h4>From a Server Component</h4>
        <p>
          This example is a Server Component. <code>Progress.Root</code> ran on the server, once,
          with its <code>getAriaValueText</code> function and its number formatting. None of that
          code is sent to the browser.
        </p>
        <Example file="ProgressJobs.tsx" css="progress.css">
          <ProgressJobs />
        </Example>
      </BehaviourSection>

      <h3 id="recipes">Recipes</h3>
      <h4>Busy while a form submits</h4>
      <p>
        An indeterminate bar that <code>Form.Root</code>'s <code>children</code> function shows
        while the form submits. Put <code>aria-busy</code> on the region that is being replaced, not
        on the bar, and point its <code>aria-describedby</code> at the bar. A Progress inside a form
        does not follow the form's status by itself.
      </p>
      <Example file="ProgressForm.tsx" css="progress.css">
        <ProgressForm />
      </Example>

      <h3 id="browser-notes">Browser notes</h3>
      <h4>Not in this version</h4>
      <ul>
        <li>
          A <code>transition</code> prop. The fill animates with CSS. To animate the replacement of
          a finished bar, use your own <code>{"<ViewTransition>"}</code>.
        </li>
        <li>
          Circular parts (use a <code>conic-gradient</code> with <code>--progress-value</code>, or
          SVG through <code>render</code>), a native <code>{"<progress>"}</code>, and a connection
          to a Field.
        </li>
      </ul>
    </DocPage>
  );
}
