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
        A Checkbox is a real <code>{'<input type="checkbox">'}</code> that follows the WAI-ARIA
        Checkbox pattern. Like a <a href="/components/switch">Switch</a>, it shows the new state at
        once, carries <code>data-pending</code> while <code>checkedChangeAction</code> runs, and
        works in native forms. It adds an <code>indeterminate</code> state for "select all" boxes.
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
        A Checkbox is one <code>{"<input>"}</code>, with no part for the check mark. You can style
        it in three ways:
      </p>
      <ul>
        <li>
          Draw the check and the dash on the input with <code>appearance: none</code> and{" "}
          <code>::before</code>. Any SVG works through <code>mask-image</code>.
        </li>
        <li>
          Recolour the native box with <code>accent-color</code>.
        </li>
        <li>
          Hide the input with a clip, and style a sibling through <code>label:has(:checked)</code>.
        </li>
      </ul>
      <p>
        The label is your own <code>{"<label>"}</code>.
      </p>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="indeterminate">Indeterminate</h4>
      <p>
        You compute the <code>indeterminate</code> state yourself, so it has a controlled prop and
        no action. For example, a "select all" box is indeterminate when only some rows are
        selected. A click on an indeterminate box dispatches <code>!checked</code>. The usual box,
        unchecked and indeterminate, therefore becomes checked, as in the browser.
      </p>
      <p>In the example above, this happens on a click:</p>
      <ol>
        <li>
          The user clicks the indeterminate "Select all". The browser checks the box and clears the
          dash. The Checkbox dispatches <code>true</code>, and hides the dash as long as the action
          is pending.
        </li>
        <li>
          If the action resolves, you adopt the selection, so <code>checked</code> is{" "}
          <code>true</code> and <code>indeterminate</code> is <code>false</code>.
        </li>
        <li>
          If it rejects, the optimistic value rolls back. Your state still says indeterminate, so
          the dash comes back. To see this, tick "Make the next save fail".
        </li>
      </ol>
      <p>
        Compute the "select all" box from the <em>optimistic</em> selection of the rows, as the
        example does with <code>useOptimistic</code>. It then never claims "all" while a row's
        change is still saving. The same is true of other UI that reads the selection, such as a
        count: see{" "}
        <a href="/concepts/action-props#held-local-state">State that other UI reads at once</a>.
      </p>
      <p>
        <a href="/components/checkbox-group">CheckboxGroup</a> has this pattern built in.
      </p>
      <p>
        Before hydration, an indeterminate box is announced as unchecked. Only JavaScript can set
        the state, and <code>{'aria-checked="mixed"'}</code> is not allowed on a native input.{" "}
        <code>data-indeterminate</code> is in the server HTML, so your CSS can draw the dash from
        the start.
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
              "Initial checked state in uncontrolled mode. A form reset returns to the latest value of this prop.",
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
              'The checkbox stays focusable and is submitted, but the user cannot change it: a click or Space does nothing and dispatches nothing. The `readOnly` of the enclosing `Field.Root` has the same effect. Rendered as `aria-readonly="true"` and `data-readonly`, because HTML has no read-only checkbox. While read-only, `required` is not rendered, so the box never blocks a submission. A click before hydration is undone at mount. `disabled` wins when both are set.',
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
          "`CheckboxState` is `{ checked, indeterminate, pending, disabled, readOnly, invalid }`. `checked` is optimistic. `indeterminate` is `false` while pending. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field."
        }
        owned={
          "`type`, `checked`, `defaultChecked`, `indeterminate` (the property is set), `disabled`, `aria-readonly` (while read-only), `data-checked`, `data-indeterminate`, `data-pending`, `data-disabled`, `data-readonly`; `aria-checked` and `readOnly` are removed, and `required` while read-only; `onChange` is merged, and the handler of a `render` element runs first. Inside a `Field.Root` also `id`, `name`, `required`, `aria-invalid`, `aria-describedby` and `data-invalid`, and `disabled` / `name` / `required` default from the Field."
        }
        note={
          "Other `<input>` props pass through, including `role`. There is no `transition` prop: animate the check with CSS on `:checked`. In development, a checkbox with no accessible name logs a warning. Name it with a `<label>`, `aria-label` or `aria-labelledby`."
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
            "Optimistic checked state. The two always agree, with [one exception in Chromium](#checked-while-indeterminate).",
          ],
          [
            "`data-indeterminate`",
            "Checkbox",
            "`:indeterminate`",
            "The box is indeterminate. It is off while pending. Only the attribute works before hydration. `:indeterminate` also matches radios in an empty group.",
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
      <Callout
        kind="warning"
        id="checked-while-indeterminate"
        title="Chromium and :checked while indeterminate"
      >
        <p>
          Chromium does not match <code>:checked</code> on a box that is both checked and
          indeterminate. Firefox does. If a box can be both at once, select on{" "}
          <code>[data-checked]</code>, as the example stylesheet does. A "select all" box that is
          unchecked and indeterminate avoids the problem.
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
          "`fsui-checkbox`, with `fsui-checkbox-check` or `fsui-checkbox-uncheck`. The Checkbox has no `transition` prop. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "`:checked` and `data-checked` change at the click, and assistive technology hears the new state at once. `data-pending` is on the Checkbox while `checkedChangeAction` runs. Animate the check with CSS on `:checked`."
        }
      >
        <p>
          A Checkbox behaves like a <a href="/components/switch">Switch</a>:
        </p>
        <ul>
          <li>
            If the action rejects, the box shows the old value again, and the error reaches the
            Error Boundary.
          </li>
          <li>If clicks overlap, the latest one wins. The box is never disabled while pending.</li>
          <li>
            <code>details.event.preventDefault()</code> does not veto the change. Use controlled
            mode for that.
          </li>
        </ul>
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
          'The browser changes a native `<input>` before any JavaScript runs. A form reset and clicks before hydration are dispatched with `reason: "platform"`. `indeterminate` is [decided by your code alone](/concepts/browser-owned-state#consumer-owned): the library writes it to the DOM after every commit, except while an action is pending.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'Clicking, Space, labels, `required` and form submission work, because it is a native checkbox. If the user changed the box before hydration, the Checkbox calls `checkedChangeAction` once, with `reason: "platform"`. An indeterminate box is announced as unchecked until hydration.'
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
          Compared with <code>{"<Checkbox>"}</code>, the native input lacks the following:
        </p>
        <ul>
          <li>
            <code>checkedChangeAction</code>, so there is no transition, no{" "}
            <code>data-pending</code> and no rollback.
          </li>
          <li>
            <code>data-checked</code> and <code>data-disabled</code>. Use <code>:checked</code> and{" "}
            <code>:disabled</code>.
          </li>
          <li>React state. A change by the user is only in the DOM.</li>
          <li>
            The integration with <a href="/components/field">Field</a>.
          </li>
          <li>The indeterminate state, which only JavaScript can set.</li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="CheckboxForm.tsx" css="checkbox.css">
        <CheckboxForm />
      </Example>
      <p>
        Without an action, the boxes are native form controls. <code>name</code>, <code>value</code>{" "}
        and <code>required</code> pass through. After a submit attempt, <code>:user-invalid</code>{" "}
        matches a required box that is unchecked. A reset restores <code>defaultChecked</code>, also
        React's automatic reset after the action succeeded.
      </p>
      <ul>
        <li>
          A <strong>form reset</strong> and <strong>clicks before hydration</strong> call{" "}
          <code>checkedChangeAction</code> with <code>{'reason: "platform"'}</code>. In controlled
          mode, your action decides whether to adopt the reset. See{" "}
          <a href="/components/switch#the-platform-paths">Switch</a> for the details.
        </li>
        <li>
          <code>{"checkedChangeAction={serverFn}"}</code> and{" "}
          <code>{"<form action={serverFn}>"}</code> are{" "}
          <a href="/concepts/action-props#form-channel">independent</a>. An indeterminate box still
          posts its value when it is checked.
        </li>
      </ul>
    </DocPage>
  );
}
