import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { ACTION_WAITS, renderProp, stylingProps } from "./shared-props.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { CheckboxForm } from "../examples/CheckboxForm.js";
import { CheckboxSelectAll } from "../examples/CheckboxSelectAll.js";

export function CheckboxPage() {
  return (
    <DocPage
      title="Checkbox"
      description="A native <input type=checkbox> with an async checkedChangeAction, optimistic checked state, a controlled indeterminate state and native form participation."
    >
      <p className="page-intro">
        A checkbox (WAI-ARIA Checkbox pattern, two-state and mixed). It renders a real{" "}
        <code>&lt;input type="checkbox"&gt;</code> and behaves like{" "}
        <a href="/components/switch">Switch</a>: optimistic <code>checked</code> in the DOM,{" "}
        <code>data-pending</code> while <code>checkedChangeAction</code> runs, native forms. It adds
        a controlled <code>indeterminate</code> state for "select all" parents.
      </p>

      <Example file="CheckboxSelectAll.tsx" css="checkbox.css">
        <CheckboxSelectAll />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Checkbox } from "@funstack/ui/checkbox";

<label>
  <Checkbox defaultChecked={task.done} checkedChangeAction={setDone} />
  Done
</label>`}</CodeBlock>
      <p>
        One plain component rendering one <code>&lt;input&gt;</code>. No Indicator part: draw the
        check and the dash on the input with <code>appearance: none</code> and <code>::before</code>{" "}
        (any SVG works through <code>mask-image</code>), use <code>accent-color</code> to recolour
        the native box, or hide the input with a clip and style a sibling through{" "}
        <code>label:has(:checked)</code>. The label is your own <code>&lt;label&gt;</code>.
      </p>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="indeterminate">Indeterminate</h4>
      <p>
        Mixed is derived state: a "select all" parent computes it from its rows, which is why it is
        controlled-only and has no action. Clicking a mixed box dispatches <code>!checked</code>, so
        the usual unchecked + mixed box becomes checked (the APG's mixed to checked), exactly what
        the browser does to the DOM.
      </p>
      <ol>
        <li>
          Click the mixed "Select all": the browser checks the box and clears its{" "}
          <code>indeterminate</code> property. The Checkbox dispatches <code>true</code> and, while
          pending, renders <code>indeterminate && !pending</code>: the attribute, the property and{" "}
          <code>:indeterminate</code> all agree that the dash is gone.
        </li>
        <li>
          Resolve: the parent adopts the selection, so <code>checked</code> is <code>true</code> and{" "}
          <code>indeterminate</code> <code>false</code>.
        </li>
        <li>
          Reject (tick "Make the next save fail"): the optimistic value reverts and, since the
          parent still says mixed, the dash comes back on settle.
        </li>
      </ol>
      <p>
        In the example the parent box derives from the rows' <em>optimistic</em> selection (
        <code>useOptimistic</code>), so it never claims "all" while a row's uncheck is still saving.
        Anything else that reads a selection set from <code>checkedChangeAction</code> (a count, a
        bulk action) should read the optimistic selection too, or it lags while any action is
        pending (
        <a href="/concepts/action-props#held-local-state">State that other UI reads at once</a>).
        For a group with a select-all parent, use{" "}
        <a href="/components/checkbox-group">CheckboxGroup</a>, which packages this pattern.
      </p>
      <p>
        Before hydration the DOM property cannot be set, and <code>aria-checked="mixed"</code> is
        forbidden on native inputs, so a mixed box is announced as unchecked until hydration.{" "}
        <code>data-indeterminate</code> is in the server HTML, so CSS can draw the dash from the
        start.
      </p>

      <h3 id="props">Props</h3>
      <PropsTable
        rows={[
          {
            name: "checked",
            type: "boolean",
            description: "Controlled checked state. undefined means uncontrolled.",
          },
          {
            name: "defaultChecked",
            type: "boolean",
            default: "false",
            description:
              "Initial checked state in uncontrolled mode. Also what a form reset returns to: the latest value is mirrored into the input's `defaultChecked`.",
          },
          {
            name: "indeterminate",
            type: "boolean",
            default: "false",
            description: (
              <>
                Controlled-only mixed state, derived by the parent from other state. No{" "}
                <code>defaultIndeterminate</code>, no action. Rendered as the DOM property,{" "}
                <code>:indeterminate</code> and <code>data-indeterminate</code>, except while an
                action is pending. Does not change what the form submits.
              </>
            ),
          },
          {
            name: "checkedChangeAction",
            type: "ChangeAction<boolean, CheckboxCheckedChangeDetails>",
            description: (
              <>
                Called with the next checked state on every change, inside the Checkbox's
                transition. Sync, async or a Server Function; rejections reach the nearest Error
                Boundary. <code>details.reason</code>: <code>"activate"</code> (the native{" "}
                <code>click</code>) or <code>"platform"</code> (a form reset with the{" "}
                <code>reset</code> event, or a change found at hydration with no event).{" "}
                <code>details.valid</code>: the control would be valid with the requested value (
                <a href="/components/field#details-valid">
                  native constraints and the Field's <code>validate</code>
                </a>
                ); information only, the change is dispatched anyway. {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`, or the enclosing `Field.Root`'s; never dispatches. A disabled checkbox is not submitted.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "The library's read-only, or the enclosing `Field.Root`'s: the checkbox stays focusable and submitted, and a click, Space or a label click changes nothing (the click is cancelled, so no `input` or `change` fires) and dispatches nothing. Rendered as `aria-readonly=\"true\"` and `data-readonly`, never the HTML attribute (which does not apply to a checkbox input). Native `required` is not rendered while read-only, so a locked box never blocks a submission. A click made before hydration is undone at mount. `disabled` wins when both are set.",
          },
          {
            name: "value",
            type: "string",
            default: '"on"',
            description: "Submitted with the form when checked (platform default).",
          },
          ...stylingProps("CheckboxState"),
          renderProp(
            "input",
            "CheckboxState",
            'It must keep an `<input type="checkbox">`; a custom component must forward `ref` to it (the `indeterminate` property is set through the ref).',
          ),
        ]}
      />
      <PartFacts
        state={
          "`CheckboxState` is `{ checked, indeterminate, pending, disabled, readOnly, invalid }`; `checked` is optimistic, `indeterminate` is already `indeterminate && !pending`, and `invalid` is `true` while the enclosing `Field.Root` shows an error (`data-invalid`), `false` outside a Field."
        }
        owned={
          "`type`, `checked`, `defaultChecked`, `indeterminate` (the property is set), `disabled`, `aria-readonly` (while read-only), `data-checked`, `data-indeterminate`, `data-pending`, `data-disabled`, `data-readonly`; `aria-checked` and `readOnly` are removed, and `required` while read-only; `onChange` is merged (a `render` element's own handler runs first). Inside a `Field.Root` also `id`, `name`, `required`, `aria-invalid`, `aria-describedby` and `data-invalid`, and `disabled` / `name` / `required` default from the Field."
        }
        note={
          "Other `<input>` props pass through, including `role`. `readOnly` is the library's prop (above), not the HTML attribute. There is no `transition` prop: animate the check with CSS on `:checked`. In development a checkbox with no accessible name (no `<label>`, `aria-label` or `aria-labelledby`) logs a warning."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Pseudo-class", "Meaning"]}
        rows={[
          [
            "`data-checked`",
            "Checkbox",
            "`:checked`",
            "Optimistic checked state. Identical, with one engine exception (below).",
          ],
          [
            "`data-indeterminate`",
            "Checkbox",
            "`:indeterminate`",
            "Mixed state, suspended while pending. Only the attribute works before hydration; `:indeterminate` also matches radios in an empty group.",
          ],
          ["`data-pending`", "Checkbox", "–", "`checkedChangeAction` is in flight."],
          [
            "`data-disabled`",
            "Checkbox",
            "`:disabled`",
            "The `disabled` prop (or the Field's). Only `:disabled` also sees `<fieldset disabled>`.",
          ],
          [
            "`data-readonly`",
            "Checkbox",
            "–",
            "The `readOnly` prop (or the Field's). `:read-only` always matches a checkbox input, so it tells nothing.",
          ],
          [
            "`data-invalid`",
            "Checkbox",
            "`:user-invalid`",
            "Inside a `Field.Root`: the Field shows an error for the checkbox.",
          ],
          ["–", "Checkbox", "`:required`, `:focus-visible`", "Platform only; no attribute."],
        ]}
      />
      <Callout kind="warning" title="Chromium and :checked while indeterminate">
        <p>
          Chromium does not match <code>:checked</code> on a box that is both checked and
          indeterminate (Firefox does). If a box can be <code>checked</code> and{" "}
          <code>indeterminate</code> at once, select on <code>[data-checked]</code>, as the example
          stylesheet does. The recommended "select all" representation is unchecked + mixed, which
          avoids the case.
        </p>
      </Callout>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          ["Space", "Toggles; a mixed box becomes checked (native)."],
          ["Click (the box or its label)", "Toggles (native)."],
          ["Enter", "Does not toggle; may submit the form."],
          ["Tab", "Focusable unless disabled (read-only included)."],
          [
            "Read-only",
            "Space, a click and a label click change nothing and fire no `input` / `change`; focus stays.",
          ],
        ]}
      />
      <ul>
        <li>
          Native role and state; the library adds no <code>role</code> and never sets{" "}
          <code>aria-checked</code>. The mixed state reaches assistive technology through the DOM
          property, after hydration.
        </li>
        <li>
          The checked state AT reads is the optimistic one, so the change is heard at once. Keep the
          label stable.
        </li>
        <li>
          <code>required</code> applies to one checkbox; there is no native "at least one of these"
          constraint.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-checkbox` plus `fsui-checkbox-check` or `fsui-checkbox-uncheck`. There is no `transition` prop: a consumer's own `<ViewTransition>` keys a type map on them."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The native input renders the optimistic state, so `:checked` and `data-checked` change at the click and assistive technology hears it at once. `data-pending` is on the Checkbox while `checkedChangeAction` is in flight. Animate the check with CSS on `:checked`; your own `<ViewTransition>` around content next to the Checkbox can animate the commit that ends the action."
        }
      >
        <p>
          Exactly as <a href="/components/switch">Switch</a>: the DOM shows the optimistic value (
          <a href="/concepts/browser-owned-state#native-inputs">Native inputs</a>), a rejection
          writes the old value back and reaches the Error Boundary, the latest of overlapping clicks
          wins, the box is never disabled while pending, and{" "}
          <code>details.event.preventDefault()</code> is not a veto (use controlled mode).
        </p>
        <CodeBlock>{`// Autosave with a Server Function, from a Server Component
<Checkbox
  defaultChecked={task.done}
  checkedChangeAction={setDone.bind(null, task.id)}
  aria-label={\`Done: \${task.title}\`}
/>`}</CodeBlock>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={"No content region; nothing the Checkbox renders suspends."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'A native `<input>`: the browser flips it before any JavaScript runs. A form reset and clicks before hydration are dispatched with `reason: "platform"`. `indeterminate` is consumer-owned and mirrored: the library writes the DOM property after every commit and stops while an action is pending, because the browser clears it on the click.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'A native checkbox: clicking, Space, labels, `required` and form submission work. On hydration a changed value is reconciled with one `checkedChangeAction` call (`reason: "platform"`). An `indeterminate` box is drawn from `data-indeterminate` but announced as unchecked until hydration.'
        }
      >
        <h4>Plain HTML</h4>
        <p>
          If a checkbox only posts with its form, a Server Component can render the native input
          itself, with no library code for it:
        </p>
        <CodeBlock>{`// A Server Component: no import from @funstack/ui.
<label>
  <input type="checkbox" name="terms" value="accepted" required />
  I accept the terms
</label>`}</CodeBlock>
        <p>
          Compared with <code>&lt;Checkbox&gt;</code>, it has no <code>checkedChangeAction</code>,
          so no transition, <code>data-pending</code> or rollback on rejection; no{" "}
          <code>data-checked</code> / <code>data-disabled</code> (use <code>:checked</code> and{" "}
          <code>:disabled</code>); no React state that tracks it (clicks before hydration and form
          resets live only in the DOM); and no <a href="/components/field">Field</a> integration. It
          cannot be mixed: <code>indeterminate</code> is a DOM property with no HTML attribute, so
          only script can set it.
        </p>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="CheckboxForm.tsx" css="checkbox.css">
        <CheckboxForm />
      </Example>
      <p>
        Without change actions the boxes are native form controls: <code>name</code>,{" "}
        <code>value</code> and <code>required</code> pass through, <code>:user-invalid</code> marks
        the unchecked required box after a submit attempt, and a reset (the Reset button, or React's
        automatic reset after the action succeeds) restores <code>defaultChecked</code>.
      </p>
      <ul>
        <li>
          <strong>Form reset</strong> and <strong>clicks before hydration</strong> are the two
          <a href="/concepts/browser-owned-state#platform-path">platform paths</a>. Both call{" "}
          <code>checkedChangeAction</code> with <code>reason: "platform"</code>; a controlled parent
          is offered the reset value and decides. Details on the{" "}
          <a href="/components/switch">Switch</a> page.
        </li>
        <li>
          <code>checkedChangeAction={"{serverFn}"}</code> and{" "}
          <code>&lt;form action={"{serverFn}"}&gt;</code> are{" "}
          <a href="/concepts/action-props#form-channel">independent channels</a>. A mixed box still
          posts its value when checked.
        </li>
      </ul>
    </DocPage>
  );
}
