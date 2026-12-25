import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { ListboxAssignees } from "../examples/ListboxAssignees.js";
import { ListboxPlanForm } from "../examples/ListboxPlanForm.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function ListboxPage() {
  return (
    <DocPage
      title="Listbox"
      description="An inline listbox always visible in the page: one Tab stop with real focus on the options, single or multiple selection with Shift and Ctrl+A ranges, typeahead, options that load inside Suspense, an optimistic selection with the option pending, forms, required and Field."
    >
      <p className="page-intro">
        A Listbox is a list of options in the page, from which the user selects one or several. It
        follows the WAI-ARIA Listbox pattern, and replaces a native <code>{"<select size>"}</code>{" "}
        or <code>{"<select multiple>"}</code>. Those cannot be styled in every browser, and have no
        range selection and no async content.
      </p>
      <p>
        The list is one Tab stop, and the arrow keys move between its options. Every change is a
        transition with an optimistic selection.
      </p>

      <Example file="ListboxAssignees.tsx" css="listbox.css">
        <ListboxAssignees />
      </Example>

      <Callout title="Listbox, MultiSelect or CheckboxGroup">
        <p>
          <a href="/components/select">Select</a> and{" "}
          <a href="/components/multi-select">MultiSelect</a> show the same kind of list in a popup
          that a button opens. A Listbox is always visible.
        </p>
        <p>
          A Listbox needs JavaScript. For a short set of choices that must work without it, use a{" "}
          <a href="/components/checkbox-group">CheckboxGroup</a> or a{" "}
          <a href="/components/radio-group">RadioGroup</a>.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Listbox } from "@funstack/ui/listbox";

<Listbox.Root selectionMode="multiple" name="assignees" defaultValue={["ann"]} valueChangeAction={saveAssignees}>
  <Listbox.Label>Assignees</Listbox.Label>                       {/* div */}
  <Listbox.List>                                                  {/* div role=listbox tabindex=0 */}
    <Suspense fallback={<Listbox.Status>Loading…</Listbox.Status>}>
      <People />                                                  {/* use(people) → Listbox.Option list */}
    </Suspense>
  </Listbox.List>
  <Listbox.Empty>Nobody to assign.</Listbox.Empty>                {/* after the List */}
</Listbox.Root>

<Listbox.Option value="ann">Ann</Listbox.Option>                  {/* div role=option tabindex=-1 */}
<Listbox.Group>                                                   {/* div role=group */}
  <Listbox.GroupLabel>Design</Listbox.GroupLabel>
  ...
</Listbox.Group>`}</CodeBlock>
      <ul>
        <li>
          <strong>Root renders no element</strong>, only the hidden inputs when it has a{" "}
          <code>name</code>. It holds the value.
        </li>
        <li>
          <strong>List is the listbox and the one Tab stop.</strong> Make it scroll with CSS (
          <code>max-block-size</code> and <code>overflow: auto</code>). The focused option is
          scrolled into view.
        </li>
        <li>
          <strong>Option takes the focus</strong> on a press, on the arrow keys and through
          typeahead. Style the focused option with <code>:focus-visible</code>. An option must not
          contain controls, because assistive technology reads its content as plain text.
        </li>
        <li>
          <strong>Status is the Suspense fallback inside the List.</strong> While it is shown, the
          List is <code>aria-busy</code>.
        </li>
        <li>
          <strong>Empty goes after the List</strong>, because a listbox may contain only options and
          groups. It renders when there is no option and nothing is loading.
        </li>
        <li>
          <strong>There is no Separator part.</strong> Use <code>{"<Separator decorative />"}</code>
          .
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Single and multiple</h4>
      <p>
        Single selection is the default, and the value is one string or <code>null</code>. A click,
        Space or Enter selects an option. The user cannot clear the selection, so <code>null</code>{" "}
        comes only from your code or from a form reset.
      </p>
      <p>
        With <code>{'selectionMode="multiple"'}</code>, the value is an array, in the order in which
        the user picked the options. A click, Space or Enter toggles one option.{" "}
        <code>details.added</code> and <code>details.removed</code> say what changed.
      </p>
      <Callout title="Renamed: multiple is now selectionMode">
        <p>
          <code>{"<Listbox.Root multiple>"}</code> is now{" "}
          <code>{'<Listbox.Root selectionMode="multiple">'}</code>. <code>multiple</code> still
          works in this beta, but is deprecated and logs a warning in development. It will be
          removed before 1.0.
        </p>
      </Callout>
      <h4>Ranges</h4>
      <p>
        With <code>{'selectionMode="multiple"'}</code>, a click on an option also sets the{" "}
        <em>anchor</em>, the start of a range. Shift with a click, an arrow key, Home, End, PageUp,
        PageDown or Space then selects every option from the anchor to the target, in one dispatch.
        If the user makes the range smaller, the options that leave it return to their earlier
        state.
      </p>
      <p>
        Ctrl+A, or Meta+A on macOS, selects every enabled option. If all are selected, it deselects
        them. Disabled options never change.
      </p>
      <Callout title="Controlled and updating after the save? Use the diff">
        <p>
          If two saves overlap, the older one can finish last. With{" "}
          <code>{'selectionMode="multiple"'}</code>, therefore update your state from{" "}
          <code>added</code> and <code>removed</code>, not from <code>next</code>, as in the example
          above. The exception is a form reset (<code>{'reason: "platform"'}</code>), which replaces
          the whole value: save its <code>next</code> as a whole.
        </p>
      </Callout>

      <h3 id="props">Props</h3>
      <h4>
        <code>Listbox.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "selectionMode",
            type: '"single" | "multiple"',
            default: '"single"',
            description:
              '`"multiple"` allows several values: an array instead of `V | null`. Fixed at mount: a later change logs an error in development. The deprecated boolean `multiple` means the same as `selectionMode="multiple"`.',
          },
          {
            name: "value",
            type: "V | null, or readonly V[] in multiple mode",
            description:
              "Controlled selection. `null` or `[]` selects nothing, and `undefined` means uncontrolled. A value without an option is kept. `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
          },
          {
            name: "defaultValue",
            type: "V | null, or readonly V[] in multiple mode",
            default: "null, or []",
            description:
              "Initial selection in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V | null, ListboxValueChangeDetails>, or ChangeAction<V[], ListboxMultipleValueChangeDetails<V>> in multiple mode",
            description: (
              <>
                Runs in the Root's transition whenever the selection changes; sync, async or a
                Server Function. Rejections reach the nearest Error Boundary and roll that change
                back. <code>details</code> is <code>{"{ reason, valid }"}</code>, plus{" "}
                <code>{"{ added, removed }"}</code> in multiple mode (and the virtual{" "}
                <code>event</code>): <code>reason</code> is <code>"activate"</code> for a pick, a
                range or select-all and <code>"platform"</code> for a form reset; <code>valid</code>
                : the control would be valid with the next value (<code>required</code> and the
                Field's <code>validate</code>, see{" "}
                <a href="/components/field#details-valid">details.valid</a>). {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "orientation",
            type: '"vertical" | "horizontal"',
            default: '"vertical"',
            description:
              'Which arrow keys move the focus: Up and Down, or Left and Right (swapped under `dir="rtl"`). Rendered as `aria-orientation` and `data-orientation` on the List.',
          },
          {
            name: "loop",
            type: "boolean",
            default: "false",
            description:
              "ArrowDown on the last option moves to the first, and ArrowUp on the first option to the last. Home, End, PageUp and PageDown never wrap.",
          },
          {
            name: "name",
            type: "string",
            description:
              "Submits the selection: one hidden input for each selected value (see [Forms](#forms)). Without it, nothing is submitted.",
          },
          {
            name: "form",
            type: "string",
            description:
              "The `id` of the form that the hidden inputs belong to. Without a `name` and without `required`, it has no effect, and the Listbox follows the reset of the form around it.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "A value must be selected before the form can be submitted. Renders `aria-required` on the List. See [Forms](#forms).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The user cannot change the selection, and nothing is submitted. The user can still focus the List and move in it, to read the options. Renders `aria-disabled` on the List and on every Option.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "The user cannot change the selection, but it is still submitted. The focus and the arrow keys work. Renders `aria-readonly` and `data-readonly` on the List.",
          },
          ...functionProps(
            "ListboxRootState",
            "The parts. The function form receives the optimistic value; must not suspend.",
          ).filter((row) => row.name === "children"),
        ]}
      />
      <PartFacts
        state={
          "`ListboxRootState` is `{ value, pending, disabled, readOnly }`. `value` is the optimistic selection. `pending` is `true` while a `valueChangeAction` runs."
        }
        owned={"none: the Root renders no element (no `ref`, `className`, `style` or `render`)."}
        note={
          "`name`, `disabled`, `readOnly` and `required` come from an enclosing `Field.Root` unless you set them."
        }
      />

      <h4>
        <code>Listbox.Label</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("ListboxLabelState", "Content, or a function of the state."),
          renderProp("div", "ListboxLabelState"),
        ]}
      />
      <PartFacts
        state={"`ListboxLabelState` is `{ disabled, readOnly, pending }`, the Root's."}
        owned={
          "`id`, `onClick` (focuses the List), `data-disabled`, `data-readonly`, `data-pending`."
        }
        note={
          "Optional. An `aria-label` on the List names it too. Inside a `Field.Root`, use `Field.Label` instead."
        }
      />

      <h4>
        <code>Listbox.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("ListboxListState", "The options, groups and the Status fallback."),
          renderProp("div", "ListboxListState"),
        ]}
      />
      <PartFacts
        state={
          "`ListboxListState` is `{ empty, pending, disabled, readOnly, invalid, required, orientation }`. `empty` means that there is no option and nothing is loading. `invalid` is `true` while the enclosing `Field.Root` shows an error."
        }
        owned={
          "`id`, `role`, `tabIndex`, `aria-multiselectable`, `aria-orientation`, `aria-labelledby` and `aria-describedby` (both merged with yours), `aria-busy`, `aria-required`, `aria-readonly`, `aria-disabled`, `aria-invalid`, `onKeyDown`, and the data attributes below."
        }
        note={
          "In development, a List with no accessible name logs a warning. Name it with a `Label`, a `Field.Label`, `aria-label` or `aria-labelledby`."
        }
      />

      <h4>
        <code>Listbox.Option</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The value of this option, unique within the Listbox. A duplicate logs an error in development. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "label",
            type: "string",
            default: "the trimmed textContent",
            description: "The text that typeahead matches. Never rendered.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The option is never selected. It is still shown, and the focus and typeahead reach it, so that a screen reader user hears that it is unavailable. Renders `aria-disabled`.",
          },
          ...functionProps(
            "ListboxOptionState",
            "Non-interactive content, or a function of the state.",
          ),
          renderProp("div", "ListboxOptionState"),
        ]}
      />
      <PartFacts
        state={
          "`ListboxOptionState` is `{ value, selected, pending, disabled }`. `selected` is optimistic. `pending` is `true` while an action runs that changes this option. `disabled` includes the Root's `disabled`."
        }
        owned={
          "`id`, `role`, `tabIndex`, `aria-selected`, `aria-disabled`, `onClick`, `onMouseDown`, `data-selected`, `data-pending`, `data-disabled`."
        }
        note={
          "A selection renders only the options that changed. For this, keep the list of options in a component of its own (or in `useMemo`), so that the component that holds the selection does not render them all again. There is no `transition` prop."
        }
      />

      <h4>
        <code>Listbox.Group</code>, <code>Listbox.GroupLabel</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("{}"),
          {
            name: "children",
            type: "ReactNode",
            description: "Options (Group) or the label text (GroupLabel).",
          },
          renderProp("div", "{}"),
        ]}
      />
      <PartFacts
        state={"none (`{}`)."}
        owned={
          "Group: `role`, `aria-labelledby` (the GroupLabel's id, merged with yours). GroupLabel: `id`."
        }
      />

      <h4>
        <code>Listbox.Status</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("ListboxStatusState"),
          { name: "children", type: "ReactNode", description: "The loading text." },
          renderProp("div", "ListboxStatusState"),
        ]}
      />
      <PartFacts
        state={"`ListboxStatusState`: none (`{}`)."}
        owned={
          '`role`, `data-fsui-status`. Inside the List, a Status makes the List `aria-busy`. Outside it, a Status is only a `role="status"` text.'
        }
      />

      <h4>
        <code>Listbox.Empty</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("ListboxEmptyState"),
          { name: "children", type: "ReactNode", description: "The empty text." },
          renderProp("div", "ListboxEmptyState"),
        ]}
      />
      <PartFacts
        state={"`ListboxEmptyState` is `{ empty }` (always `true` while it renders)."}
        owned={"`id`."}
        note={
          "Renders when there is no option, no Status is shown and the Listbox has hydrated. It then describes the List, so a screen reader user who tabs into the empty List hears it. An Empty inside the List logs a warning in development."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-selected`", "Option", "In the optimistic selection."],
          [
            "`data-pending`",
            "List, Label, Option",
            "On the List and the Label, a `valueChangeAction` is running. On an Option, its selection is changing.",
          ],
          ["`data-disabled`", "List, Label, Option", "Disabled by its own prop or by the Root's."],
          ["`data-readonly`", "List, Label", "The Root's `readOnly` (or the Field's)."],
          ["`data-empty`", "List", "There is no option and nothing is loading."],
          ["`data-orientation`", "List", '`"vertical"` or `"horizontal"`.'],
          ["`data-required`", "List", "The Root's `required` (or the Field's)."],
          ["`data-invalid`", "List", "Inside a `Field.Root` that shows an error."],
        ]}
      />
      <CodeBlock language="css">{`.list { max-block-size: 14rem; overflow: auto; }     /* the consumer makes it scroll */
.option:focus-visible { outline: 2px solid; }          /* real focus: no data-active */
.option[data-selected]::before { content: "✓"; }        /* flips on click, reverts on rejection */
.option[data-pending] { cursor: progress; }`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "Tab into the List",
            "Focuses the option that had the focus last, or else the first selected one, or else the first enabled one.",
          ],
          ["Tab / Shift+Tab from an option", "Focus leaves the Listbox."],
          [
            "ArrowDown / ArrowUp",
            "Next or previous option, including disabled ones. ArrowRight and ArrowLeft in a horizontal list. Wraps with `loop`.",
          ],
          ["Home / End", "First / last option."],
          ["PageDown / PageUp", "Ten options forward / back, clamped."],
          ["Space, Enter", "Pick the focused option. Enter does not submit the form."],
          [
            "Shift + a move key, Shift+Space",
            'With `selectionMode="multiple"`, selects the range from the anchor. Otherwise, Shift is ignored.',
          ],
          [
            "Ctrl+A / Meta+A",
            'With `selectionMode="multiple"`, selects all, or deselects all when all are selected.',
          ],
          ["Printable character", "Typeahead: focus moves to the next match; nothing is selected."],
          ["Escape", "Not handled."],
        ]}
      />
      <ul>
        <li>
          Your own <code>onKeyDown</code> on an Option runs first. Call{" "}
          <code>preventDefault()</code> in it to handle a key yourself.
        </li>
        <li>
          If the focused option is removed, the focus moves to the next option, or else to the
          previous one, or else to the List.
        </li>
        <li>
          Assistive technology hears a change through <code>aria-selected</code> on the focused
          option. A rollback is silent, so add an <code>aria-live</code> region if a slow action may
          fail.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-listbox`. It also has `fsui-listbox-select` when something was selected, and `fsui-listbox-deselect` when something was deselected. A range or a form reset can have both. No part has a `transition` prop."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The options show the optimistic selection, in `aria-selected` and `data-selected`. An option has `data-pending` until its change is committed. If the action rejects, only that change is undone, and the focus does not move."
        }
      >
        <h4>What happens on two clicks</h4>
        <ol>
          <li>
            The user clicks Bo. The option is selected at once, and Bo and the List get{" "}
            <code>data-pending</code>. <code>valueChangeAction</code> runs with{" "}
            <code>{'{ reason: "activate", added: ["bo"], removed: [] }'}</code>.
          </li>
          <li>The user clicks Cy before the action resolves. Now both are pending.</li>
          <li>
            If the save of Bo rejects, Bo is deselected again and Cy stays. The error reaches the
            nearest Error Boundary, unless the action called <code>details.reject()</code>.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Put the options in a `<Suspense>` inside the List, with a `Listbox.Status` as its fallback. If the user focuses the List while the options load, the focus moves to an option when they arrive. When the data changes in a transition, the old options stay until the new ones are ready."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'None. The library owns the selection. The exception is a form reset, which is dispatched with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has the options and the hidden inputs, so a form submits the initial value. The user cannot change the selection yet, and the List is `aria-busy`.\n\nContent inside a `<Suspense>` hydrates later. Until then, it keeps its server HTML while the user works elsewhere, and only some changes show the fallback instead ([Suspense](/concepts/suspense#selective-hydration))."
        }
      />

      <h3 id="forms">Forms</h3>
      <Example file="ListboxPlanForm.tsx" css="listbox.css">
        <ListboxPlanForm />
      </Example>
      <ul>
        <li>
          <strong>
            <code>name</code>
          </strong>{" "}
          submits one hidden input for each selected value. With{" "}
          <code>{'selectionMode="multiple"'}</code>, read them with{" "}
          <code>formData.getAll(name)</code>. If nothing is selected, nothing is submitted.
        </li>
        <li>
          <strong>A form reset</strong> is one dispatch with <code>{'reason: "platform"'}</code>. An
          uncontrolled Listbox returns to the latest <code>defaultValue</code>. For a controlled
          one, the action receives the value that it had when it mounted, and you decide whether to
          adopt it.
        </li>
        <li>
          <strong>
            <code>required</code>
          </strong>{" "}
          blocks the submit while nothing is selected, and focuses the List. The browser shows no
          message of its own, so put yours in a <code>Field.Error</code>.
        </li>
        <li>
          <strong>Inside a Field</strong>, the List is the control. <code>Field.Label</code> names
          it, and the Field's description and error describe it. <code>name</code>,{" "}
          <code>disabled</code>, <code>readOnly</code> and <code>required</code> come from the Field
          unless you set them.
        </li>
        <li>
          A <code>disabled</code> Listbox is not submitted; a <code>readOnly</code> one is.
        </li>
      </ul>
    </DocPage>
  );
}
