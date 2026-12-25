import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { CheckboxGroupForm } from "../examples/CheckboxGroupForm.js";
import { CheckboxGroupToppings } from "../examples/CheckboxGroupToppings.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function CheckboxGroupPage() {
  return (
    <DocPage
      title="CheckboxGroup"
      description="A group of native <input type=checkbox> in a <fieldset> with a set value, a mixed-state select-all Parent, group-level required, an async valueChangeAction and data-pending."
    >
      <p className="page-intro">
        A CheckboxGroup is a set of checkboxes that share one value, which is a set of strings. It
        is a <code>{"<fieldset>"}</code> of real <code>{'<input type="checkbox">'}</code> elements,
        so the browser provides the keyboard, labels, forms and validation. The library adds three
        things:
      </p>
      <ul>
        <li>
          One action for the whole set, <code>valueChangeAction</code>, with optimistic state and{" "}
          <code>data-pending</code>.
        </li>
        <li>
          A <strong>Parent</strong> box that checks or unchecks several items at once ("select
          all").
        </li>
        <li>
          A <code>required</code> that means "at least one".
        </li>
      </ul>

      <Example file="CheckboxGroupToppings.tsx" css="checkbox-group.css">
        <CheckboxGroupToppings />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { CheckboxGroup } from "@funstack/ui/checkbox-group";

<CheckboxGroup.Root name="toppings" defaultValue={["cheese"]} valueChangeAction={saveToppings}> {/* fieldset */}
  <CheckboxGroup.Label>Toppings</CheckboxGroup.Label>   {/* legend: optional, first child */}
  <label>
    <CheckboxGroup.Parent values={["cheese", "ham"]} /> All toppings  {/* mixed-state box */}
  </label>
  <label>
    <CheckboxGroup.Item value="cheese" /> Cheese          {/* input type=checkbox */}
  </label>
  <label>
    <CheckboxGroup.Item value="ham" /> Ham
  </label>
</CheckboxGroup.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>
            Root is a <code>{"<fieldset>"}</code>
          </strong>{" "}
          with the native role <code>group</code>. Its <code>{"<legend>"}</code> names it, and its{" "}
          <code>disabled</code> reaches every box. A <code>render</code> element must also be a{" "}
          <code>{"<fieldset>"}</code>.
        </li>
        <li>
          <strong>
            Label is the <code>{"<legend>"}</code>
          </strong>
          , and must be the first child of the Root. Its <code>children</code> function receives the
          Root's state.
        </li>
        <li>
          <strong>Item is one checkbox</strong> of the group. It is checked while its{" "}
          <code>value</code> is in the set. A plain <code>Checkbox</code> inside the Root does not
          belong to the group.
        </li>
        <li>
          <strong>Parent is a "select all" box</strong> for the <code>values</code> that you give
          it. It is checked when all of them are, and mixed when only some are. It has no{" "}
          <code>name</code>, so it is never submitted. A group can have several Parents, for example
          one per section.
        </li>
        <li>
          <strong>There is no Indicator part.</strong> Style the inputs, as on the{" "}
          <a href="/components/checkbox#anatomy">Checkbox</a> page.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>The value is a set</h4>
      <p>
        <code>value</code> and <code>defaultValue</code> are arrays, but the group treats them as
        sets: the order does not matter, and duplicates are ignored. The <code>next</code> value is
        always a new array, in the document order of the Items.
      </p>
      <p>
        <code>details.added</code> and <code>details.removed</code> say what changed. A click on an
        Item changes one value, and a click on a Parent can change several.
      </p>
      <p>A value that no Item has stays in the set when the user clicks, but is never submitted.</p>
      <Callout title="Controlled and updating after the save? Use the diff">
        <p>
          If two saves overlap, the older one can finish last. A <code>setValue(next)</code> after
          the <code>await</code> would then put the older set back. Update from <code>added</code>{" "}
          and <code>removed</code> instead:
        </p>
        <CodeBlock>{`valueChangeAction={async (next, { added, removed }) => {
  await save(added, removed);
  startTransition(() =>
    setToppings((prev) => [
      ...prev.filter((v) => !removed.includes(v)),
      ...added.filter((v) => !prev.includes(v)),
    ]),
  );
}}`}</CodeBlock>
        <p>
          An uncontrolled group handles this itself. When every overlapping save has settled, it
          commits each change whose save resolved, and leaves out one whose save rejected.
        </p>
        <p>
          The exception is a form reset, which replaces the whole value. Check for{" "}
          <code>{'details.event?.type === "reset"'}</code>, and save <code>next</code> as a whole.
          In that case, <code>added</code> and <code>removed</code> can even be empty.
        </p>
        <p>
          If your saves must not overlap at all, use React's{" "}
          <a href="https://react.dev/reference/react/useActionState">
            <code>useActionState</code>
          </a>{" "}
          and call its dispatch function from the action:
        </p>
        <CodeBlock>{`valueChangeAction={async (next, details) => {
  if (details.reason === "platform" && details.event?.type === "reset") await saveAll(next);
  else await save(details.added, details.removed);
}}`}</CodeBlock>
      </Callout>

      <h3 id="props">Props</h3>
      <h4>
        <code>CheckboxGroup.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "readonly V[]",
            description:
              "Controlled checked values; `[]` checks nothing. undefined means uncontrolled. Order is not significant; duplicates are ignored. `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
          },
          {
            name: "defaultValue",
            type: "readonly V[]",
            default: "[]",
            description:
              "Initial values in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V[], CheckboxGroupValueChangeDetails<V>>",
            description: (
              <>
                Runs in the Root's transition whenever the set changes; sync, async or a Server
                Function. Rejections reach the nearest Error Boundary and roll the change back.{" "}
                <code>details</code> is <code>{"{ reason, added, removed, valid }"}</code> (plus the
                virtual <code>event</code>): <code>reason</code> is <code>"activate"</code> for an
                Item or Parent click and <code>"platform"</code> for a form reset or a change found
                at hydration; <code>valid</code>: the group would be valid with the next set
                (&quot;at least one&quot; and the Field's <code>validate</code>, see{" "}
                <a href="/components/field#details-valid">details.valid</a>). {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "name",
            type: "string",
            default: "useId()",
            description:
              "The `name` shared by every Item: the form data key (`formData.getAll(name)`). Pass a real name inside a form you submit.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description: "At least one enabled Item must be checked. See [Forms](#forms).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Renders `<fieldset disabled>`: every Item and Parent is disabled and unfocusable.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              'The user cannot change the group, but every box stays focusable and the group is submitted. A click or Space does nothing and dispatches nothing. A Parent still shows its state. The `readOnly` of the enclosing `Field.Root` has the same effect. Renders `aria-readonly="true"` on every Item and Parent, and `data-readonly` on every part. `required` is not rendered. A change made before hydration is undone at mount.',
          },
          {
            name: "form",
            type: "string",
            description: "The `form` attribute, applied to the fieldset and to every Item.",
          },
          ...functionProps(
            "CheckboxGroupRootState",
            "The Label, Parents and Items. The function form receives the optimistic value; must not suspend.",
          ),
          renderProp("fieldset", "CheckboxGroupRootState"),
        ]}
      />
      <PartFacts
        state={
          "`CheckboxGroupRootState` is `{ value, pending, disabled, invalid, required, readOnly }`. `value` is the optimistic set, as an array in the document order of the Items. If you reorder Items without rendering the Root, this order is updated at the Root's next render. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field. `required` is the prop or the Field's."
        }
        owned={
          "`disabled`, `form`, `data-pending`, `data-disabled`, `data-readonly`; no `role` is written. Inside a `Field.Root` also `aria-labelledby`, `aria-describedby`, `aria-invalid` and `data-invalid`."
        }
        note={
          "Other fieldset props pass through, such as `aria-label` for a group without a Label. In development, a group with no accessible name logs a warning. Name it with a `Label`, a `Field.Label`, `aria-label` or `aria-labelledby`. A disabled group is not submitted."
        }
      />

      <h4>
        <code>CheckboxGroup.Label</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "CheckboxGroupLabelState",
            "Content, or a function of the Root's state.",
          ),
          renderProp("legend", "CheckboxGroupLabelState"),
        ]}
      />
      <PartFacts
        state={"`CheckboxGroupLabelState`, an alias of `CheckboxGroupRootState`."}
        owned={"none."}
      />

      <h4>
        <code>CheckboxGroup.Item</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The value this box contributes when checked; unique within the Root. Submitted as the form value. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`: the box cannot be focused or changed. A click on a Parent does not change it. A checked but disabled Item does not satisfy `required`.",
          },

          ...stylingProps("CheckboxGroupItemState"),
          renderProp(
            "input",
            "CheckboxGroupItemState",
            'It must keep an `<input>`; the library sets `type="checkbox"`.',
          ),
        ]}
      />
      <PartFacts
        state={
          "`CheckboxGroupItemState` is `{ value, checked, pending, disabled, readOnly }`. `checked` is optimistic. `pending` is `true` while an action runs and this box differs from its committed state. `disabled` includes the Root's `disabled`."
        }
        owned={
          "`type`, `name`, `value`, `checked`, `defaultChecked` (never rendered), `disabled`, `form`, `required` (computed by the Root; not rendered while read-only), `aria-readonly` (the Root's read-only), `data-checked`, `data-pending`, `data-disabled`, `data-readonly`; `aria-checked` and `readOnly` are removed; `onChange` is merged. Inside a `Field.Root` also `aria-invalid`."
        }
        note={
          "`id`, `role` and other input props pass through. An Item has no `required` and no `readOnly`, because both belong to the Root. For a box that must be checked, use a plain `Checkbox`. There is no `transition` prop: animate the check with CSS on `:checked`."
        }
      />

      <h4>
        <code>CheckboxGroup.Parent</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "values",
            type: "readonly V[]",
            description:
              "Required. The values that this Parent controls, usually those of all Items. It leaves a value alone if its Item is disabled (see [Click cycle](#click-cycle)). Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Native `disabled`: unfocusable, never dispatches.",
          },

          ...stylingProps("CheckboxGroupParentState"),
          renderProp(
            "input",
            "CheckboxGroupParentState",
            'It must keep an `<input>`; the library sets `type="checkbox"`.',
          ),
        ]}
      />
      <PartFacts
        state={
          "`CheckboxGroupParentState` is `{ values, checked, indeterminate, pending, disabled, readOnly }`. `checked` means that every value is in the optimistic set, and `indeterminate` that only some are. Unlike a plain Checkbox, a Parent can be indeterminate while pending. `pending` is `true` while an action runs that changes one of its values."
        }
        owned={
          '`type`, `checked`, `defaultChecked`, `indeterminate` (the property is set), `disabled`, `autoComplete` (`"off"`: it is not a value, so a browser restoring form state on reload must not restore it), `aria-readonly` (while the Root is read-only), `data-checked`, `data-indeterminate`, `data-pending`, `data-disabled`, `data-readonly`; `name`, `value`, `form`, `required`, `readOnly` and `aria-checked` are removed; `onChange` is merged.'
        }
        note={
          "Other props pass through, such as `aria-controls` with the ids of the boxes. `readOnly` belongs to the Root. There is no `transition` prop."
        }
      />

      <h4 id="click-cycle">Click cycle</h4>
      <p>
        What a click on a Parent does depends on the state it shows. This follows the mixed-state
        checkbox example of the WAI-ARIA APG:
      </p>
      <Table
        head={["Parent shows", "Click", "details"]}
        rows={[
          ["mixed", "Checks every value.", "`added`: the missing values"],
          ["checked", "Unchecks every value.", "`removed`: all its values"],
          [
            "unchecked, after a partial combination was saved",
            "Restores that combination.",
            "`added`: the remembered values",
          ],
          ["unchecked, no saved partial", "Checks every value.", "`added`: all its values"],
        ]}
      />
      <p>
        The combination that comes back is the last partial one that the group <em>committed</em>,
        including the one at mount. A state that was only pending and then rolled back does not
        count. If there is such a combination, a user who wants to check everything clicks twice.
      </p>
      <p>
        <strong>A Parent leaves disabled Items alone.</strong> A click never changes an Item with
        its own <code>disabled</code> prop. The Parent's state ignores such Items too, so it is
        checked when every enabled Item is. If all of its Items are disabled, the Parent acts on all
        of them, so disable the Parent as well.
      </p>
      <p>
        The server cannot know which Items are disabled. Until hydration, the Parent's state
        therefore includes them.
      </p>

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Pseudo-class", "Meaning"]}
        rows={[
          ["`data-pending`", "Root", "–", "`valueChangeAction` is in flight."],
          [
            "`data-pending`",
            "Item, Parent",
            "–",
            "An action is in flight and this box's (or one of the Parent's values') state is changing.",
          ],
          [
            "`data-checked`",
            "Item, Parent",
            "`:checked`",
            "Optimistic checked state; the DOM holds it.",
          ],
          [
            "`data-indeterminate`",
            "Parent",
            "`:indeterminate`",
            "Some but not all of its values are checked. The attribute also works before hydration.",
          ],
          [
            "`data-disabled`",
            "Root, Item, Parent",
            "`:disabled`",
            "Disabled by prop; on an Item or Parent, by its own prop or `Root disabled`.",
          ],
          [
            "`data-readonly`",
            "Root, Item, Parent",
            "–",
            "The Root's `readOnly` (or the Field's). `:read-only` matches every checkbox, so it tells nothing.",
          ],
          [
            "–",
            "Item",
            "`:required`, `:user-invalid`, `:focus-visible`",
            "Platform only; no attribute.",
          ],
        ]}
      />
      <CodeBlock language="css">{`.box:checked::before { scale: 1; }      /* flips on click, reverts on rejection */
.box[data-indeterminate]::before { /* the dash */ }
.box[data-pending] { animation: pulse 1s infinite alternate; }
.group[data-pending] { cursor: progress; }
.group:has(.box:user-invalid) legend { color: red; }  /* empty required group after a submit */`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>The browser handles all keys. The library installs no key handler.</p>
      <Table
        head={["Key", "Behaviour", "Dispatches"]}
        rows={[
          [
            "Tab / Shift+Tab",
            "Every enabled Item and Parent is a Tab stop, in document order.",
            "no",
          ],
          ["Space", "Toggles the focused box (a Parent follows the click cycle).", "yes"],
          [
            "Read-only",
            "Space, a click and a label click toggle nothing; Tab still visits every box.",
            "no",
          ],
          ["Enter", "Submits the form (implicit submission).", "no"],
          [
            "Any arrow key / Home / End",
            "Nothing (the APG defines no arrow keys for checkboxes).",
            "–",
          ],
        ]}
      />
      <ul>
        <li>
          The fieldset is a <code>group</code> that its legend names. The Parent's mixed state
          reaches assistive technology through the native <code>indeterminate</code> property, after
          hydration.
        </li>
        <li>
          A required group is not reliably announced as required, because ARIA does not allow{" "}
          <code>aria-required</code> on a <code>group</code>. Say it in the Label, for example
          "Choose at least one", or in a description that <code>aria-describedby</code> on the Root
          names.
        </li>
        <li>
          Assistive technology hears the optimistic state. A rollback is silent, so add an{" "}
          <code>aria-live</code> region if a slow action may fail. The library never moves focus.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-checkbox-group`. It also has `fsui-checkbox-group-check` when something was checked, and `fsui-checkbox-group-uncheck` when something was unchecked. A form reset can have both. No part has a `transition` prop. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The Items and the Parent show the optimistic set. `data-pending` is on the Root while `valueChangeAction` runs, and on each Item or Parent whose state is changing."
        }
      >
        <h4>What happens on a click</h4>
        <ol>
          <li>
            The user clicks Ham, and the browser checks it. The group calls{" "}
            <code>
              {
                'valueChangeAction(["cheese", "ham"], { reason: "activate", added: ["ham"], removed: [] })'
              }
            </code>
            . The Root and the Ham box get <code>data-pending</code>. A Parent for both values is
            checked at once.
          </li>
          <li>
            If the action resolves, an uncontrolled group commits the set, and{" "}
            <code>data-pending</code> goes away.
          </li>
          <li>
            If it rejects, the box is unchecked again, the Parent is mixed again, and the error
            reaches the nearest Error Boundary.
          </li>
          <li>
            If the user clicks while a save is pending, the next set is computed from what the user
            sees. When every save has settled, an uncontrolled group commits the changes whose saves
            resolved. The error of an earlier click goes to <code>reportError</code>: see{" "}
            <a href="/concepts/action-props#overlapping-actions">Overlapping actions</a>.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={"No content region; nothing the group renders suspends."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The browser changes native checkboxes before any JavaScript runs. A form reset and clicks before hydration are dispatched with `reason: "platform"`, once for the whole group. The library computes the Parent\'s mixed state and writes it to the DOM.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'Clicking, Space, labels, `required` and form submission work, because these are native checkboxes. If the user changed something before hydration, the group calls `valueChangeAction` once, with `reason: "platform"`. A mixed Parent is announced as unchecked until hydration, although CSS can draw it from `data-indeterminate`.'
        }
      />

      <h3 id="forms">Forms</h3>
      <Example file="CheckboxGroupForm.tsx" css="checkbox-group.css">
        <CheckboxGroupForm />
      </Example>
      <ul>
        <li>
          With a <code>name</code>, every checked Item posts <code>name=value</code>. Read them with{" "}
          <code>formData.getAll(name)</code>. A Parent posts nothing.
        </li>
        <li>
          <strong>
            <code>required</code> means "at least one".
          </strong>{" "}
          HTML has no such constraint for a group, so the Root makes every Item{" "}
          <code>required</code> while no enabled Item is checked. The browser's own message
          therefore reads "check this box". A disabled Item does not count, because it is not
          submitted, and a disabled group never blocks a submit.
        </li>
        <li>
          <strong>
            Validate <code>required</code> on the server too.
          </strong>{" "}
          Before hydration, the <code>required</code> attributes stay as the server rendered them,
          which can be wrong in two ways. A user who checks one box before hydration can still be
          blocked by another box. A group in which only disabled Items are checked is not blocked at
          all.
        </li>
        <li>
          <strong>A form reset</strong> is one dispatch for the whole group, with{" "}
          <code>{'reason: "platform"'}</code> and the <code>reset</code> event. An uncontrolled
          group returns to the latest <code>defaultValue</code>, and a change that was still pending
          cannot come back afterwards. For a controlled group, the action receives the value that it
          had when it mounted, and you decide whether to adopt it.
        </li>
        <li>
          <strong>Clicks before hydration</strong> work on Items and on Parents. The Root then
          dispatches once for all the changes, with no event. A click on a Parent is applied last,
          so it overrides a later click on an Item. Items inside a Suspense boundary that hydrates
          later are handled when they hydrate.
        </li>
      </ul>

      <h4>Server Functions and forms</h4>
      <CodeBlock>{`// Autosave: a per-group action with data-pending, passed directly from a Server Component.
// details ({ reason, added, removed }) is serialisable.
<CheckboxGroup.Root defaultValue={order.toppings} valueChangeAction={saveToppings}>...</CheckboxGroup.Root>

// Native submission: no action on the group; pending is the form's.
<form action={createOrder}>
  <CheckboxGroup.Root name="toppings" required>...</CheckboxGroup.Root>
  <SubmitButton />
</form>`}</CodeBlock>
      <p>
        The group's action and the <a href="/concepts/action-props#form-channel">form's action</a>{" "}
        are independent, and you can use both. A group without an action works before hydration and
        without JavaScript, except for its Parent boxes and the changing <code>required</code>.
      </p>
    </DocPage>
  );
}
