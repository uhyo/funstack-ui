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
        A list of options shown in the page, from which the user selects one or several: the
        WAI-ARIA Listbox pattern, the place of a native <code>&lt;select size&gt;</code> or{" "}
        <code>&lt;select multiple&gt;</code>, which cannot be styled in every engine and has no
        range selection or async content. The List is the one Tab stop and hands focus to an option;
        the options take real focus, so the focused one matches <code>:focus-visible</code>. Every
        change is a transition with an optimistic selection.
      </p>

      <Example file="ListboxAssignees.tsx" css="listbox.css">
        <ListboxAssignees />
      </Example>

      <Callout title="Listbox, MultiSelect or CheckboxGroup">
        <p>
          <a href="/components/select">Select</a> and{" "}
          <a href="/components/multi-select">MultiSelect</a> put the same list behind a button in a
          popup. Listbox is the list itself, in the page: it uses the same part names minus{" "}
          <code>Trigger</code>, <code>Value</code> and <code>Popup</code>. It needs JavaScript (the
          options are not focusable before hydration). For a short set of choices that must work
          without JavaScript, use <a href="/components/checkbox-group">CheckboxGroup</a> or{" "}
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
          <code>name</code>. It holds the value, the options' registry and the range anchor.
        </li>
        <li>
          <strong>List is the listbox and the one Tab stop.</strong> Make it scroll with CSS (
          <code>max-block-size</code> and <code>overflow: auto</code>); the library scrolls the
          focused option into view by the smallest amount.
        </li>
        <li>
          <strong>Option takes real focus</strong> on a press, the arrow keys and typeahead. Its
          content must not be interactive: an option's children are presentational.
        </li>
        <li>
          <strong>Status is the Suspense fallback inside the List</strong>: while it is mounted the
          List is <code>aria-busy</code>. <strong>Empty goes after the List</strong> (a listbox may
          own only options and groups) and renders only when no option is mounted and nothing is
          loading.
        </li>
        <li>
          No <code>Separator</code> part (use the standalone{" "}
          <code>&lt;Separator decorative /&gt;</code>) and no <code>active</code> state: style the
          focused option with <code>:focus-visible</code>.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Single and multiple</h4>
      <p>
        Single selection is the default: the value is one string or <code>null</code>. A click,
        Space or Enter on an option that is not selected selects it; on the selected option it does
        nothing, so the user cannot clear a single selection (<code>null</code> comes from your code
        or a form reset). With <code>selectionMode="multiple"</code> (fixed at mount) the value is
        an array in pick order, and a click, Space or Enter toggles one option.{" "}
        <code>details.added</code> and <code>details.removed</code> say what changed.
      </p>
      <Callout title="Renamed: multiple is now selectionMode">
        <p>
          <code>{"<Listbox.Root multiple>"}</code> is now{" "}
          <code>{'<Listbox.Root selectionMode="multiple">'}</code>, the prop every component that
          holds a selection uses. <code>multiple</code> still works in this beta and logs a
          development warning; it is marked deprecated in the types and is removed before 1.0.
        </p>
      </Callout>
      <h4>Ranges</h4>
      <p>
        In multiple mode, a plain toggle sets the <em>anchor</em>. Shift+click, Shift+arrow,
        Shift+Home / End / PageUp / PageDown and Shift+Space then select the options from the anchor
        to the target, in one dispatch; options that left the range since the last Shift gesture are
        deselected again unless they were selected before it. Ctrl+A (Meta+A on macOS) selects every
        enabled option, or deselects them all when all are selected. Disabled options are never
        added or removed.
      </p>
      <Callout title="Controlled and updating after the save? Use the diff">
        <p>
          Overlapping saves can complete out of order. In multiple mode update from{" "}
          <code>added</code> / <code>removed</code> rather than from <code>next</code>, as the
          example above does. A form reset (<code>reason: "platform"</code>) replaces the whole
          value: save its <code>next</code> whole.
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
              '`"multiple"`: several values (an array in pick order) instead of one (`V | null`). Fixed at mount: changing it later logs a development error. It narrows the types of `value`, `defaultValue` and `valueChangeAction`. Renamed: this was the boolean `multiple`, which still works in this beta as a deprecated alias (`multiple` means `selectionMode="multiple"`; `selectionMode` wins when both are given) and logs a development warning; it is removed before 1.0.',
          },
          {
            name: "value",
            type: "V | null, or readonly V[] in multiple mode",
            description:
              "Controlled selection; `null` (or `[]`) selects nothing. undefined means uncontrolled. A value with no mounted option is kept. `V` is the option value type: a declared union you pass is kept, a literal is `string` ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultValue",
            type: "V | null, or readonly V[] in multiple mode",
            default: "null, or []",
            description:
              "Initial selection in uncontrolled mode. The latest one is also what a form reset returns to.",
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
              'Which arrow keys move: Up / Down, or Left / Right (mirrored under `dir="rtl"`). Rendered as `aria-orientation` and `data-orientation` on the List.',
          },
          {
            name: "loop",
            type: "boolean",
            default: "false",
            description:
              "The arrow keys wrap from the last option to the first and back. Home, End and PageUp / PageDown never wrap.",
          },
          {
            name: "name",
            type: "string",
            description:
              "Form participation: one hidden input per selected value (see Forms). Without it nothing is submitted.",
          },
          {
            name: "form",
            type: "string",
            description:
              "The `form` attribute of the hidden inputs and the validity element. Without `name` and `required` there are neither, and the form whose reset the Listbox follows is the List's nearest ancestor `<form>`: `form` then has no effect.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "A value must be selected for the form to submit: the List renders `aria-required` and a hidden validity element (see Forms).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Nothing dispatches, and the hidden inputs are disabled (not submitted). The List stays a Tab stop and the move keys still work, so the options can be read; `aria-disabled` on the List and every Option.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "Nothing dispatches; focus and the move keys work and the value is still submitted. `aria-readonly` and `data-readonly` on the List.",
          },
          ...functionProps(
            "ListboxRootState",
            "The parts. The function form receives the optimistic value; must not suspend.",
          ).filter((row) => row.name === "children"),
        ]}
      />
      <PartFacts
        state={
          "`ListboxRootState` is `{ value, pending, disabled, readOnly }`; `value` is the optimistic selection (`V | null`, or `readonly V[]` in multiple mode); `pending` is true while a `valueChangeAction` dispatched through this Root is in flight."
        }
        owned={"none: the Root renders no element (no `ref`, `className`, `style` or `render`)."}
        note={
          "`name`, `disabled`, `readOnly` and `required` default from an enclosing `Field.Root`."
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
          "Optional: an `aria-label` on the List names it too. Inside a `Field.Root` use `Field.Label` instead; the List is the Field's control."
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
          "`ListboxListState` is `{ empty, pending, disabled, readOnly, invalid, required, orientation }`; `empty`: no option is mounted and nothing is loading; `invalid`: the enclosing `Field.Root` shows an error (`false` outside a Field)."
        }
        owned={
          "`id`, `role=\"listbox\"`, `tabIndex` (`0`; the library writes `-1` while an option has focus, so Shift+Tab leaves), `aria-multiselectable`, `aria-orientation`, `aria-labelledby` (the Label while one is mounted, or the Field's; token-merged), `aria-busy` (while a Status is mounted, and in the server HTML until hydration), `aria-required`, `aria-readonly`, `aria-disabled`, `aria-describedby` (the Empty while it renders, the Field's description and error; token-merged), `onKeyDown`, `data-empty`, `data-orientation`, `data-pending`, `data-disabled`, `data-readonly`, `data-required`. Inside a `Field.Root` also `aria-invalid` and `data-invalid`. `onFocus` and `onBlur` are yours."
        }
        note={
          "With `required` it renders a hidden one-option `<select>` right after itself (the validity element). In development a List with no accessible name (no Label, `Field.Label`, `aria-label` or `aria-labelledby`) logs a warning."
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
              "Required. The value this option stands for; unique within the Listbox (a duplicate logs a development error). Also the fragment of its `id`. `V` is `string` unless you pass a type argument.",
          },
          {
            name: "label",
            type: "string",
            default: "the trimmed textContent",
            description: "The option's text for typeahead. Renders nothing.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "`aria-disabled`: still shown, reached by the move keys and typeahead and focusable (a screen reader user can find it and hear it is unavailable), never selected.",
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
          "`ListboxOptionState` is `{ value, selected, pending, disabled }`; `selected` is optimistic; `pending`: an action is in flight and this option's selection is changing; `disabled`: its own prop or the Root's."
        }
        owned={
          '`id` (from the value), `role="option"`, `tabIndex` (`-1`), `aria-selected` (on every option), `aria-disabled`, `onClick`, `onMouseDown` (a Shift+press starts no text selection), `data-selected`, `data-pending`, `data-disabled`.'
        }
        note={
          "A selection change renders the content of only the options whose state changed, as long as the Options' parent does not re-render with it: every Option re-renders when its own props change. Keep the option list in a component (or `useMemo`) that the selection does not re-render. For lists of several thousand options a toggle still costs time proportional to the list: each Option's thin subscription runs. There is no `transition` prop and no library `<ViewTransition>` per option."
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
          'Group: `role="group"`, `aria-labelledby` while a GroupLabel is mounted (token-merged). GroupLabel: `id`.'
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
          '`role`: `"none"` inside the List, where it marks the List loading (`aria-busy`); `"status"` outside it, where it is a plain hint and marks nothing. `data-fsui-status` inside the List: the marker the library looks for in server HTML.'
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
        owned={
          "`id`. It renders nothing while an option is mounted or a Status is, and before hydration; while it renders, the List's `aria-describedby` names it, so a screen reader user who tabs into the empty List hears the text."
        }
        note={
          "An Empty inside the List logs a development warning: a listbox may own only options and groups."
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
            "`valueChangeAction` is in flight; on an Option, its selection is changing.",
          ],
          ["`data-disabled`", "List, Label, Option", "Disabled by its own prop or the Root's."],
          ["`data-readonly`", "List, Label", "The Root's `readOnly` (or the Field's)."],
          ["`data-empty`", "List", "No option is mounted and nothing is loading."],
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
            "Focus goes to the option that last had it, else the first selected one, else the first enabled one.",
          ],
          ["Tab / Shift+Tab from an option", "Focus leaves the Listbox."],
          [
            "ArrowDown / ArrowUp",
            "Next / previous option (ArrowRight / ArrowLeft when horizontal, mirrored under `rtl`); stays at the end, wraps with `loop`. Disabled options are reached too.",
          ],
          ["Home / End", "First / last option."],
          ["PageDown / PageUp", "Ten options forward / back, clamped."],
          ["Space, Enter", "Pick the focused option. Enter does not submit the form."],
          [
            "Shift + a move key, Shift+Space",
            "Multiple mode: select the range from the anchor. Single: Shift is ignored.",
          ],
          [
            "Ctrl+A / Meta+A",
            "Multiple mode: select all, or deselect all when all are selected. Single: not handled.",
          ],
          ["Printable character", "Typeahead: focus moves to the next match; nothing is selected."],
          ["Escape", "Not handled."],
        ]}
      />
      <ul>
        <li>
          A consumer's <code>onKeyDown</code> on an Option runs first; <code>preventDefault()</code>{" "}
          opts that key out of the Listbox's handling.
        </li>
        <li>
          The library moves focus in three places only: the List handing it to an option, the keys
          above, and when the focused option is removed (to the next option, else the previous, else
          the List, before the next frame).
        </li>
        <li>
          There is no built-in announcement: a toggle changes <code>aria-selected</code> on the
          focused element. A rollback is silent; add an <code>aria-live</code> region if a slow
          action may fail.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-listbox` on every dispatch, plus `fsui-listbox-select` when it selects something (every single-mode dispatch, also one to `null`) and `fsui-listbox-deselect` when a multiple-mode dispatch removes something (a range or a reset can carry both). No part has a `transition` prop."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Options render the optimistic selection: `aria-selected` and `data-selected` flip at once, and the option shows `data-pending` until its change is committed. A rejection rolls back that change only; focus does not move."
        }
      >
        <h4>Walkthrough</h4>
        <ol>
          <li>
            Click Bo: <code>aria-selected="true"</code> at once, <code>data-pending</code> on Bo and
            on the List; <code>valueChangeAction</code> runs with{" "}
            <code>{'{ reason: "activate", added: ["bo"], removed: [] }'}</code>.
          </li>
          <li>Click Cy before it resolves: a second dispatch on top; both are pending.</li>
          <li>
            Bo's save rejects: Bo rolls back, Cy stays, and the error reaches the nearest Error
            Boundary unless <code>details.reject()</code> handled it.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Put the options inside a `<Suspense>` in the List with a `Listbox.Status` fallback: the List is `aria-busy` and `Empty` stays hidden. Focus that arrives while loading waits on the List and moves to the entry option in the commit that brings the options. When the data changes in a transition, the old options stay until the new ones are ready."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'None: the selection lives in the library, and the focused option is the DOM\'s. The only browser path into the value is a form reset, dispatched with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has the listbox, its options and the hidden inputs, so a form posts the server value. The options are not interactive before hydration: no key or click handling. Until hydration, and while a Suspense boundary inside the List still holds server HTML that has not hydrated, the List is `aria-busy` and never `data-empty`, and `Empty` does not render: the server cannot know which options will mount. Such a boundary keeps its server HTML through a pick, a range or a focus move made before it hydrates: the optimistic selection shows at once, and the commit that ends the action (`data-pending` clearing, a rollback) waits until it has hydrated. It shows your fallback instead if you change a context of your own above it, or render the component that creates the `<Suspense>`, outside a transition, or create it in the Root's function `children` ([Suspense](/concepts/suspense#selective-hydration))."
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
          </strong>
          : in multiple mode, one hidden input per selected value in value order (read them with{" "}
          <code>formData.getAll(name)</code>), and one nameless input while nothing is selected.
          Single: one hidden input with the value, nameless while the value is <code>null</code>{" "}
          (nothing is posted).
        </li>
        <li>
          <strong>Form reset</strong> dispatches the target whole with{" "}
          <code>reason: "platform"</code>: uncontrolled, the latest <code>defaultValue</code>;
          controlled, the mount-time <code>value</code>.
        </li>
        <li>
          <strong>
            <code>required</code>
          </strong>{" "}
          means "a value is selected". A hidden validity element after the List blocks the submit
          while the optimistic selection is empty; the browser shows no bubble of its own, so put
          the message in <code>Field.Error</code>. A submit attempt focuses the List, which hands
          focus to an option.
        </li>
        <li>
          <strong>Inside a Field</strong> the List is the control: <code>Field.Label</code> names it
          through <code>aria-labelledby</code> and its click focuses it;{" "}
          <code>aria-describedby</code>, <code>aria-invalid</code> and <code>data-invalid</code>{" "}
          follow the Field. <code>name</code>, <code>disabled</code>, <code>readOnly</code> and{" "}
          <code>required</code> default from the Field.
        </li>
        <li>
          A <code>disabled</code> Listbox is not submitted; a <code>readOnly</code> one is.
        </li>
      </ul>
    </DocPage>
  );
}
