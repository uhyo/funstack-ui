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
        A group of checkboxes sharing one value, a set of strings: a <code>&lt;fieldset&gt;</code>{" "}
        of real <code>&lt;input type="checkbox"&gt;</code> elements with a shared <code>name</code>.
        The platform supplies the keyboard, labels, forms and validation. The library adds the
        set-valued state changed through <code>valueChangeAction</code> in a transition (optimistic,
        with <code>data-pending</code>), a mixed-state <strong>Parent</strong> box that checks or
        unchecks a subset (the WAI-ARIA "select all"), and an "at least one" <code>required</code>.
      </p>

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
            Root is a <code>&lt;fieldset&gt;</code>
          </strong>{" "}
          with its native role <code>group</code>: the legend names it, <code>disabled</code>{" "}
          reaches every box natively, and it finds the form for resets. A <code>render</code>{" "}
          element must stay a <code>&lt;fieldset&gt;</code>.
        </li>
        <li>
          <strong>
            Label is the <code>&lt;legend&gt;</code>
          </strong>{" "}
          and must be the Root's first child. Its function children receive the Root's state.
        </li>
        <li>
          <strong>Item is one checkbox</strong> of the group: checked while its <code>value</code>{" "}
          is in the set. A plain <code>Checkbox</code> inside the Root is not a member; membership
          is explicit through <code>Item</code>.
        </li>
        <li>
          <strong>Parent is a "select all" box</strong> over the <code>values</code> you give it:
          checked when all are, mixed when some are, and its click sets them all. It has no{" "}
          <code>name</code>, so it is never submitted. Several Parents may share a group, one per
          section; one listing every value acts as a grand-parent.
        </li>
        <li>
          No Indicator part: style the inputs (the example uses <code>appearance: none</code> and{" "}
          <code>::before</code>, see the Checkbox page) or use <code>accent-color</code>.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>The value is a set</h4>
      <p>
        <code>value</code> and <code>defaultValue</code> are <code>readonly string[]</code>, so a{" "}
        <code>useState&lt;string[]&gt;</code> setter plugs in, and so does an <code>as const</code>{" "}
        list. Order does not matter and duplicates are ignored. <code>next</code> is a fresh array
        in the document order of the Items (what <code>formData.getAll(name)</code> returns);
        compare it as a set. <code>details.added</code> and <code>details.removed</code> say what
        changed: one value for an Item click, a whole subset for a Parent click, the diff for a form
        reset. A value with no Item is kept through clicks and never submitted.
      </p>
      <Callout title="Controlled and updating after the save? Use the diff">
        <p>
          Two overlapping saves can complete out of order, and <code>setValue(next)</code> after the{" "}
          <code>await</code> would then land the older whole set last. Update from{" "}
          <code>added</code> / <code>removed</code> instead:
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
          Uncontrolled groups need none of this: once every overlapping save has settled, the group
          commits each change whose save resolved, in click order, and leaves out one whose save
          rejected.
        </p>
        <p>
          One exception, in both modes: a form reset (<code>reason: "platform"</code> with{" "}
          <code>details.event?.type === "reset"</code>) replaces the whole value, so save its{" "}
          <code>next</code> whole. Its <code>added</code> / <code>removed</code> are only the diff
          from what was intended and can be empty, for example when a pending uncheck is reset away.
          If your saves must not overlap at all, queue them with React's{" "}
          <a href="https://react.dev/reference/react/useActionState">
            <code>useActionState</code>
          </a>{" "}
          and call its dispatch from the action.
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
              "Controlled checked values; `[]` checks nothing. undefined means uncontrolled. Order is not significant; duplicates are ignored. `V` is the item value type: a declared union you pass is kept, a literal is `string` ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultValue",
            type: "readonly V[]",
            default: "[]",
            description:
              "Initial values in uncontrolled mode. Also what a form reset returns to: the latest value is mirrored into the boxes' `defaultChecked`.",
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
            description:
              "At least one enabled Item must be checked: every Item is rendered `required` while no enabled Item is checked, none once one is (see Forms).",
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
              'The checked boxes stay as they are, or the enclosing `Field.Root`\'s: every Item and Parent stays focusable and the group is submitted, but no click, Space or label toggles a box (each click is cancelled, so no `input` or `change` fires) and nothing dispatches; a Parent\'s checked / mixed state still follows the set. Renders `aria-readonly="true"` on every Item and Parent (the `group` role has no such state) and `data-readonly` on every part; the computed "at least one" `required` is not rendered. Boxes clicked before hydration are put back at mount.',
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
          "`CheckboxGroupRootState` is `{ value, pending, disabled, invalid, required, readOnly }`; `value` is the optimistic set as an array in the Items' document order as of the Root's last render (Items reordered by a component that re-renders without the Root are picked up at its next render; `next` always reads the current order); `invalid` is `true` while the enclosing `Field.Root` shows an error (`data-invalid`), `false` outside a Field; `required` is the prop or the Field's."
        }
        owned={
          "`disabled`, `form`, `data-pending`, `data-disabled`, `data-readonly`; no `role` is written. Inside a `Field.Root` also `aria-labelledby`, `aria-describedby`, `aria-invalid` and `data-invalid`."
        }
        note={
          "Other fieldset props pass through (`aria-label` for a group without a Label, for example). In development a group with no accessible name (no `Label`, `Field.Label`, `aria-label` or `aria-labelledby`) logs a warning. A disabled group (its own prop or the Field's) is not submitted."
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
              "Required. The value this box contributes when checked; unique within the Root. Submitted as the form value. `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`: unfocusable, never dispatches, not validated. A Parent leaves it alone, and checked it does not satisfy `required`.",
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
          "`CheckboxGroupItemState` is `{ value, checked, pending, disabled, readOnly }`; `checked` is optimistic; `pending` is true while an action is in flight and this box's optimistic state differs from the committed one (click a box twice quickly and it is not pending, the Root still is); `disabled` includes `Root disabled`."
        }
        owned={
          "`type`, `name`, `value`, `checked`, `defaultChecked` (never rendered), `disabled`, `form`, `required` (computed by the Root; not rendered while read-only), `aria-readonly` (the Root's read-only), `data-checked`, `data-pending`, `data-disabled`, `data-readonly`; `aria-checked` and `readOnly` are removed; `onChange` is merged. Inside a `Field.Root` also `aria-invalid`."
        }
        note={
          '`id`, `role` and other input props pass through. There is no per-Item `required`: use a plain `Checkbox` for "this box must be checked". `readOnly` is not accepted (a type error: it belongs to the Root) and there is no `transition` prop: animate the check with CSS on `:checked`.'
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
              "Required. The values this Parent controls, usually every Item's value. Values whose Items are disabled are left alone (see Click cycle); values with no Item are still added and removed. `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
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
          "`CheckboxGroupParentState` is `{ values, checked, indeterminate, pending, disabled, readOnly }`; `checked`: every value is in the optimistic set (false for empty `values`); `indeterminate`: some but not all, never together with `checked`, and, unlike a plain Checkbox, not hidden while pending (it is derived from the optimistic set, so the DOM property, the attribute and `:indeterminate` always agree); `pending`: an action is in flight and one of its values is changing."
        }
        owned={
          '`type`, `checked`, `defaultChecked`, `indeterminate` (the property is set), `disabled`, `autoComplete` (`"off"`: it is not a value, so a browser restoring form state on reload must not restore it), `aria-readonly` (while the Root is read-only), `data-checked`, `data-indeterminate`, `data-pending`, `data-disabled`, `data-readonly`; `name`, `value`, `form`, `required`, `readOnly` and `aria-checked` are removed; `onChange` is merged.'
        }
        note={
          "Other props pass through, such as `aria-controls` with the ids of the boxes it controls (as in the example above). `readOnly` is not accepted (a type error: it is the Root's) and there is no `transition` prop."
        }
      />

      <h4>Click cycle</h4>
      <p>The Parent follows the WAI-ARIA APG mixed-state checkbox example:</p>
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
        The remembered combination is the last partial one the group <em>committed</em> (the
        mount-time value counts), never a state that was only pending and then rolled back. From
        "none", a user who wants "all" after a remembered combination clicks twice.
      </p>
      <p>
        <strong>Disabled Items are left alone.</strong> "Its values" above are the values whose
        Items are enabled: a click never checks or unchecks a disabled Item (its own{" "}
        <code>disabled</code> prop), and the checked / mixed / unchecked state is derived without
        them, so a Parent shows checked when every enabled Item is, whatever the disabled ones hold.
        Values with no Item count as enabled. When every value has only disabled Items, the Parent
        acts on all of them; disable the Parent to make it inert. <code>Root disabled</code>{" "}
        disables everything and does not change the derivation. The server cannot know which Items
        are disabled, so the server-rendered Parent counts them until the Items hydrate.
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
      <p>Everything here is the browser's; the library installs no key handler.</p>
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
          The fieldset is a <code>group</code> named by its legend, as the APG advises for related
          checkboxes. The Parent's mixed state reaches assistive technology through the{" "}
          <code>indeterminate</code> property (exposed as <code>aria-checked="mixed"</code>), set
          after hydration.
        </li>
        <li>
          ARIA does not allow <code>aria-required</code> on role <code>group</code>, so a required
          group is not announced as such on the fieldset: say it in the Label ("choose at least
          one") or through <code>aria-describedby</code> on the Root. While no enabled box is
          checked, every box carries native <code>required</code>, which engines expose differently
          (Chromium's accessibility tree marks the boxes invalid, not required), so the Label or
          description is the reliable announcement.
        </li>
        <li>
          The checked state assistive technology reads is the optimistic one. A rollback is silent;
          add an <code>aria-live</code> region if a slow action may fail. The library never moves
          focus.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-checkbox-group`, plus `fsui-checkbox-group-check` when a dispatch checks something and `fsui-checkbox-group-uncheck` when it unchecks something (a reset can carry both). No part has a `transition` prop: a consumer's own `<ViewTransition>` keys a type map on them."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Items and the Parent render the optimistic set into their native inputs. `data-pending` is on the Root while `valueChangeAction` is in flight, and on each Item (or Parent) whose state is changing."
        }
      >
        <h4>Walkthrough</h4>
        <ol>
          <li>
            Click Ham: the browser checks it; the group dispatches{" "}
            <code>
              valueChangeAction(["cheese", "ham"],{" "}
              {'{ reason: "activate", added: ["ham"], removed: [] }'})
            </code>{" "}
            in the Root's transition. The Root and the Ham box get <code>data-pending</code>; a
            Parent over both values shows checked at once.
          </li>
          <li>Resolve: the set is committed (uncontrolled) and the attributes go.</li>
          <li>
            Reject: the optimistic set reverts, React writes <code>checked</code> back, the Parent
            returns to mixed, and the error reaches the nearest Error Boundary.
          </li>
          <li>
            Clicks while a save is pending stack: each dispatch is computed from what the user sees.
            Uncontrolled, once every save has settled, the changes whose saves resolved are
            committed in click order. An earlier click whose save rejected is left out, and its
            error goes to <code>reportError</code> rather than the Error Boundary (see{" "}
            <a href="/concepts/action-props#overlapping-actions">Overlapping actions</a>).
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
          'Native checkboxes: the browser flips them before any JavaScript runs. A form reset and clicks before hydration are dispatched with `reason: "platform"`, once per group. The Parent\'s mixed state is derived and mirrored to the DOM property.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'Native checkboxes: clicking, Space, labels, `required` and form submission work. On hydration a changed value is reconciled with one `valueChangeAction` call (`reason: "platform"`). A mixed Parent is drawn from `data-indeterminate` but announced as unchecked until hydration; a Parent clicked before hydration counts as "check all" of its values. A required group keeps the server\'s `required` attributes until hydration.'
        }
      />

      <h3 id="forms">Forms</h3>
      <Example file="CheckboxGroupForm.tsx" css="checkbox-group.css">
        <CheckboxGroupForm />
      </Example>
      <ul>
        <li>
          With a real <code>name</code>, every checked Item posts <code>name=value</code>; read them
          with <code>formData.getAll(name)</code>. Parents post nothing.
        </li>
        <li>
          <strong>
            <code>required</code> means "at least one"
          </strong>
          . HTML has no group constraint, so the Root renders native <code>required</code> on every
          Item while no enabled Item is checked (following the optimistic state) and on none once
          one is. A checked disabled Item and a value with no Item do not count: neither is
          submitted. Validation, the browser's localised message and <code>:user-invalid</code> stay
          native; the message reads "check this box". Disabled boxes are not validated, so a
          disabled group never blocks a submit.
        </li>
        <li>
          Before hydration the attribute is whatever the server rendered, and the server cannot know
          which values have an enabled Item, so it counts any checked value. In an empty required
          group every box is required, so a user who checks one box and submits before hydration is
          still blocked by another box until hydration (over-blocking). A group whose only checked
          values are disabled Items or have no Item renders no <code>required</code> on the server,
          so a submit before hydration is not blocked (under-blocking, until hydration); validate on
          the server as well.
        </li>
        <li>
          <strong>Form reset</strong> (the Reset button, <code>form.reset()</code>, or React's
          automatic reset after the action succeeds) is one dispatch for the whole group, with{" "}
          <code>reason: "platform"</code>, the <code>reset</code> event, and the diff in{" "}
          <code>added</code> / <code>removed</code>. Uncontrolled, the target is the latest{" "}
          <code>defaultValue</code>, and the reset replaces the value whole: it is dispatched even
          with an empty diff while a change is still pending, so a pending change that fails later
          cannot bring its box back after the reset. Controlled, the mount-time values are offered
          to the parent.
        </li>
        <li>
          <strong>Clicks before hydration</strong> work natively, on Items and on Parents. On
          hydration the Root dispatches once for everything it finds changed, with no event; a
          Parent clicked before hydration counts as "check all" (or "uncheck all") of its enabled
          values. The order of those clicks is not preserved: a Parent click is applied after the
          Items' state is read, so an Item clicked after the Parent before hydration is overridden
          by the Parent. Items that hydrate later, inside a Suspense boundary, are reconciled when
          they do; unlike RadioGroup, a group split across Suspense boundaries works. Firefox
          restores the Items' checked state on reload, which is reconciled the same way; the Parent
          is never restored (<code>autocomplete="off"</code>), so a restore cannot be taken for a
          Parent click.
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
        The <a href="/concepts/action-props#form-channel">two channels</a> are independent and may
        be combined. An action-less group is a working set of native checkboxes before hydration and
        with JavaScript off; the Parent's cascade and the dynamic <code>required</code> need
        hydration.
      </p>
      <p>
        Transition types: every dispatch adds <code>fsui-checkbox-group</code>, plus{" "}
        <code>fsui-checkbox-group-check</code> when it checks something and{" "}
        <code>fsui-checkbox-group-uncheck</code> when it unchecks something (a reset can carry
        both).
      </p>
    </DocPage>
  );
}
