import { CodeBlock } from "../components/CodeBlock.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { RadioGroupForm } from "../examples/RadioGroupForm.js";
import { RadioGroupRtl } from "../examples/RadioGroupRtl.js";
import { RadioGroupTheme } from "../examples/RadioGroupTheme.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function RadioGroupPage() {
  return (
    <DocPage
      title="RadioGroup"
      description="A radio group of native <input type=radio> in a <fieldset>: native keyboard and forms, an async valueChangeAction, optimistic checked state and data-pending."
    >
      <p className="page-intro">
        A RadioGroup is a <code>{"<fieldset>"}</code> of real <code>{'<input type="radio">'}</code>{" "}
        elements. It follows the WAI-ARIA Radio Group pattern. The browser provides the single Tab
        stop, the arrow keys, forms and validation. The library adds <code>valueChangeAction</code>,
        which runs in a transition, with optimistic feedback and <code>data-pending</code>.
      </p>

      <Example file="RadioGroupTheme.tsx" css="radio-group.css">
        <RadioGroupTheme />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { RadioGroup } from "@funstack/ui/radio-group";

<RadioGroup.Root name="plan" defaultValue="free" valueChangeAction={savePlan}> {/* fieldset */}
  <RadioGroup.Label>Plan</RadioGroup.Label>          {/* legend: optional, first child */}
  <label>
    <RadioGroup.Item value="free" /> Free              {/* input type=radio */}
  </label>
  <label>
    <RadioGroup.Item value="pro" /> Pro
  </label>
</RadioGroup.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>
            Root is a <code>{'<fieldset role="radiogroup">'}</code>.
          </strong>{" "}
          Its <code>{"<legend>"}</code> names it, and its <code>disabled</code> reaches every radio.
          A <code>render</code> element must also be a <code>{"<fieldset>"}</code>.
        </li>
        <li>
          <strong>
            Label is the <code>{"<legend>"}</code>
          </strong>
          , and must be the first child of the Root. Its <code>children</code> function receives the
          Root's state, so it is a good place for a pending indicator.
        </li>
        <li>
          <strong>Item is the radio itself.</strong> There is no Indicator part: style the input
          with <code>appearance: none</code> and <code>::before</code>, or use{" "}
          <code>accent-color</code>. The text of each Item is your own <code>{"<label>"}</code>.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>RadioGroup.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V | null",
            description:
              "Controlled checked value; `null` checks nothing. undefined means uncontrolled. `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
          },
          {
            name: "defaultValue",
            type: "V | null",
            default: "null",
            description:
              "Initial value in uncontrolled mode. A form reset returns to the latest value of this prop. You can leave out both this and `value`: nothing is then checked, as in HTML.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V | null, RadioGroupValueChangeDetails>",
            description: (
              <>
                Runs in the Root's transition whenever the checked radio changes; sync, async or a
                Server Function. Rejections reach the nearest Error Boundary and roll the selection
                back. <code>next</code> is a string for every user interaction; it is{" "}
                <code>null</code> only with <code>reason: "platform"</code>, when a form reset
                empties the group. Every arrow key press dispatches; the latest wins.{" "}
                <code>details.valid</code>: the control would be valid with the requested value (
                <a href="/components/field#details-valid">
                  native constraints and the Field's <code>validate</code>
                </a>
                ); information only, the change is dispatched anyway. {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "name",
            type: "string",
            default: "useId()",
            description:
              "The `name` shared by every radio: the form data key. Pass a real name inside a form you submit. Must be unique within the form.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "Marks every radio `required`, which makes the group required; one checked radio satisfies it.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Renders `<fieldset disabled>`: every radio is disabled, unfocusable and skipped by the arrow keys.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              'The user cannot change the group, but every radio stays focusable and the group is submitted. A click or Space does nothing and dispatches nothing. The arrow keys move focus only. The `readOnly` of the enclosing `Field.Root` has the same effect. Renders `aria-readonly="true"` on the Root and `data-readonly` on every part. `required` is not rendered. A change made before hydration is undone at mount.',
          },
          {
            name: "form",
            type: "string",
            description: "The `form` attribute, applied to the fieldset and to every radio.",
          },
          ...functionProps(
            "RadioGroupRootState",
            "The Label and Items. The function form receives the optimistic value; must not suspend.",
          ),
          renderProp("fieldset", "RadioGroupRootState"),
        ]}
      />
      <PartFacts
        state={
          "`RadioGroupRootState` is `{ value, pending, disabled, invalid, required, readOnly }`. `value` is optimistic. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field. `required` is the prop or the Field's."
        }
        owned={
          '`role` (`"radiogroup"`), `aria-required`, `aria-readonly` (while read-only), `disabled`, `form`, `data-pending`, `data-disabled`, `data-readonly`. Inside a `Field.Root` also `aria-labelledby`, `aria-describedby`, `aria-invalid` and `data-invalid`.'
        }
        note={
          "Other fieldset props pass through, such as `aria-label` for a group without a Label. In development, a group with no accessible name logs a warning. Name it with a `Label`, a `Field.Label`, `aria-label` or `aria-labelledby`. A disabled group is not submitted."
        }
      />

      <h4>
        <code>RadioGroup.Label</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("RadioGroupLabelState", "Content, or a function of the Root's state."),
          renderProp("legend", "RadioGroupLabelState"),
        ]}
      />
      <PartFacts
        state={"`RadioGroupLabelState`, an alias of `RadioGroupRootState`."}
        owned={"none."}
      />

      <h4>
        <code>RadioGroup.Item</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The value this radio checks, unique within the Root; submitted as the form value. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Native `disabled`: unfocusable, skipped by the arrow keys.",
          },
          ...stylingProps("RadioGroupItemState"),
          renderProp(
            "input",
            "RadioGroupItemState",
            'It must keep an `<input>`; the library sets `type="radio"`.',
          ),
        ]}
      />
      <PartFacts
        state={
          "`RadioGroupItemState` is `{ value, checked, pending, disabled, readOnly }`; `checked` is optimistic, `pending` is true on the radio the user is waiting on, and `disabled` includes `Root disabled`."
        }
        owned={
          "`type`, `name`, `value`, `checked`, `defaultChecked` (never rendered), `disabled`, `form`, `required` (not rendered while read-only), `readOnly` (removed), `data-checked`, `data-pending`, `data-disabled`, `data-readonly`; `onChange` is merged, and the handler of a `render` element runs first."
        }
        note={
          "`id` and other input props pass through. `readOnly` belongs to the Root. For one choice that cannot be picked, use `disabled`. There is no `transition` prop: animate the check with CSS on `:checked`."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Pseudo-class", "Meaning"]}
        rows={[
          ["`data-pending`", "Root", "–", "`valueChangeAction` is in flight."],
          [
            "`data-pending`",
            "Item",
            "–",
            "The radio the in-flight dispatch is checking (the optimistic one).",
          ],
          [
            "`data-checked`",
            "Item",
            "`:checked`",
            "Optimistic checked state. Identical, because the DOM holds the optimistic value.",
          ],
          [
            "`data-disabled`",
            "Root, Item",
            "`:disabled`",
            "Disabled by prop; on an Item, by its own prop or `Root disabled`.",
          ],
          [
            "`data-readonly`",
            "Root, Item",
            "–",
            "The Root's `readOnly` (or the Field's). `:read-only` matches every radio, so it tells nothing.",
          ],
          [
            "–",
            "Item",
            "`:required`, `:user-invalid`, `:focus-visible`",
            "Platform only; no attribute.",
          ],
          [
            "–",
            "Item",
            "`:indeterminate`",
            "Every radio of a group with nothing checked (platform).",
          ],
        ]}
      />
      <CodeBlock language="css">{`.radio:checked::before { scale: 1; }   /* flips on click, reverts on rejection */
.radio[data-pending] { animation: pulse 1s infinite alternate; }
.option:has(.radio:checked) { font-weight: 600; }
.group[data-pending] { cursor: progress; }`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>The browser handles all keys. The library installs no key handler.</p>
      <Table
        head={["Key", "Behaviour", "Dispatches"]}
        rows={[
          [
            "Tab / Shift+Tab",
            "Enters the group on the checked radio (the first, with nothing checked) and leaves it on the next press.",
            "no",
          ],
          ["Space", "Checks the focused radio.", "yes"],
          [
            "ArrowDown / ArrowRight",
            "Focuses and checks the next enabled radio, wrapping (not in Safari). Swapped under `direction: rtl` (not in Safari).",
            "yes, once per press",
          ],
          [
            "ArrowUp / ArrowLeft",
            "Focuses and checks the previous enabled radio, wrapping (not in Safari). Swapped under `direction: rtl` (not in Safari).",
            "yes, once per press",
          ],
          ["Enter", "Submits the form (implicit submission).", "no"],
          [
            "Read-only",
            "Space, a click and a label click check nothing; the arrows move focus and check nothing. The checked radio stays the Tab stop.",
            "no",
          ],
        ]}
      />
      <ul>
        <li>
          There is no <code>orientation</code> prop, because native radios respond to all four arrow
          keys in any layout. Home and End do nothing.
        </li>
        <li>
          Safari differs in two ways: the arrow keys do not wrap at the ends of the group, and
          ArrowLeft and ArrowRight do not swap in an RTL page. This is how native radios behave
          there, so the library does not change it. See{" "}
          <a href="/concepts/direction-and-locales#engine-differences">Direction and locales</a>.
        </li>
        <li>
          Assistive technology hears the optimistic state, so a new choice is announced at once. A
          rollback is silent, so add an <code>aria-live</code> region if a slow action may fail.
        </li>
        <li>
          The library never moves focus. After a rollback, focus stays on the radio that the user
          reached, and the checked radio is the Tab stop again.
        </li>
        <li>
          The library sets no <code>aria-checked</code>, which is not allowed on a native input, and
          no <code>tabindex</code>.
        </li>
      </ul>
      <Example file="RadioGroupRtl.tsx" css="radio-group.css">
        <RadioGroupRtl />
      </Example>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-radio-group`. No part has a `transition` prop. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The checked radio is the optimistic value. `data-pending` is on the Root while `valueChangeAction` runs, and on the Item that is being checked. Animate the check with CSS on `:checked`."
        }
      >
        <h4>What happens on a click</h4>
        <ol>
          <li>
            The user clicks Dark. The browser checks it and unchecks the old radio. The group calls{" "}
            <code>{'valueChangeAction("dark", { reason: "activate" })'}</code>, and the Root and the
            Dark radio get <code>data-pending</code>.
          </li>
          <li>
            If the action resolves, an uncontrolled group commits the value, and{" "}
            <code>data-pending</code> goes away.
          </li>
          <li>
            If it rejects, the old radio is checked again, and the error reaches the nearest Error
            Boundary.
          </li>
          <li>
            If the user presses arrow keys quickly, each press dispatches, and only the latest value
            is committed. If a save need not make the UI wait, do not return its promise:{" "}
            <code>{"(next) => { void save(next); }"}</code>.
          </li>
        </ol>
        <p>
          <code>details.event.preventDefault()</code> does not veto the change. To veto, use
          controlled mode and do not <a href="/concepts/action-props#adopt">adopt</a> the value.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={"No content region; nothing the RadioGroup renders suspends."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The browser checks a native radio before any JavaScript runs. A form reset and clicks before hydration are dispatched with `reason: "platform"`, once for the whole group.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'Clicking, Space, arrow keys, labels, `required` and form submission work, because these are native radios. If the user changed the choice before hydration, the group calls `valueChangeAction` once, with `reason: "platform"`.'
        }
      >
        <h4>Plain HTML</h4>
        <p>
          If a group only posts with its form, a Server Component can render the same native markup
          itself, with no library code for it:
        </p>
        <CodeBlock>{`// A Server Component: no import from @funstack/ui.
<fieldset role="radiogroup" aria-required="true">
  <legend>Size</legend>
  <label>
    <input type="radio" name="size" value="s" defaultChecked={order.size === "s"} required /> Small
  </label>
  <label>
    <input type="radio" name="size" value="m" defaultChecked={order.size === "m"} required /> Medium
  </label>
</fieldset>`}</CodeBlock>
        <p>
          The browser still provides the single Tab stop, the arrow keys, <code>required</code> and
          submission. Write the shared <code>name</code> on every radio. For a required group, also
          write <code>required</code> on every radio and <code>{'aria-required="true"'}</code> on
          the fieldset.
        </p>
        <p>
          Compared with <code>RadioGroup</code>, the native markup lacks the following:
        </p>
        <ul>
          <li>
            An action, so there is no transition, no <code>data-pending</code> and no rollback.
          </li>
          <li>
            Data attributes. Use <code>:checked</code> and <code>:disabled</code>.
          </li>
          <li>React state. A change by the user is only in the DOM.</li>
          <li>
            The integration with <a href="/components/field">Field</a>.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="RadioGroupForm.tsx" css="radio-group.css">
        <RadioGroupForm />
      </Example>
      <ul>
        <li>
          With a <code>name</code>, the group posts the checked value. <code>required</code> blocks
          the submit until a radio is checked. After the attempt, every radio matches{" "}
          <code>:user-invalid</code>.
        </li>
        <li>
          <strong>A form reset</strong> is one dispatch for the whole group, with{" "}
          <code>{'reason: "platform"'}</code> and the <code>reset</code> event. An uncontrolled
          group returns to the latest <code>defaultValue</code>, which is the ordered size in this
          example. For a controlled group, the action receives the value that it had when it
          mounted, and you decide whether to adopt it. A disabled group is reset too.
        </li>
        <li>
          <strong>A click before hydration</strong>, or form state that Firefox restored on reload,
          is dispatched once, with no event, when the group hydrates. Items inside a Suspense
          boundary that hydrates later are checked when they hydrate.
        </li>
      </ul>

      <h4>Server Functions and forms</h4>
      <CodeBlock>{`// Autosave: a per-group action with data-pending, passed directly from a Server Component.
<RadioGroup.Root defaultValue={user.plan} valueChangeAction={setPlan}>...</RadioGroup.Root>

// Native submission: no action on the group; pending is the form's.
<form action={placeOrder}>
  <RadioGroup.Root name="size" required>...</RadioGroup.Root>
  <SubmitButton />
</form>`}</CodeBlock>
      <p>
        The group's action and the <a href="/concepts/action-props#form-channel">form's action</a>{" "}
        are independent, and you can use both. A group without an action works before hydration and
        without JavaScript.
      </p>
    </DocPage>
  );
}
