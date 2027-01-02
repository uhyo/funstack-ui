import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { SelectCountry } from "../examples/SelectCountry.js";
import { SelectLoadError } from "../examples/SelectLoadError.js";
import { SelectForm } from "../examples/SelectForm.js";
import { SelectFruit } from "../examples/SelectFruit.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function SelectPage() {
  return (
    <DocPage
      title="Select"
      description="A real <select>, progressively enhanced with customizable select (appearance: base-select): native forms, keyboard and pickers, an async valueChangeAction, optimistic selection and data-pending."
    >
      <p className="page-intro">
        A Select is a real <code>{"<select>"}</code>. The browser provides the picker, the keyboard,
        typeahead, forms and <code>required</code>, also on mobile and before hydration. To style
        the picker, opt in with one CSS declaration, <code>appearance: base-select</code>.
      </p>
      <p>
        The library adds <code>valueChangeAction</code>, which runs in a transition, with optimistic
        feedback and <code>data-pending</code>. It also fixes problems that React has with a{" "}
        <code>{"<select>"}</code>, such as options that load later.
      </p>

      <Example file="SelectFruit.tsx" css="select.css">
        <SelectFruit />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Select } from "@funstack/ui/select";

<Select.Root name="fruit" defaultValue="" required valueChangeAction={saveFruit}> {/* select */}
  <Select.Trigger>                                  {/* button: optional, first child */}
    <Select.Value />                                {/* selectedcontent: the browser fills it */}
  </Select.Trigger>
  <Select.Option value="">Choose a fruit</Select.Option>     {/* option: the placeholder */}
  <Select.Group label="Citrus">                     {/* optgroup */}
    <Select.GroupLabel>Citrus <em>fruits</em></Select.GroupLabel>  {/* legend: optional */}
    <Select.Option value="orange"><Icon aria-hidden /> Orange</Select.Option>
  </Select.Group>
  <Select.Separator />                              {/* hr */}
  <Select.Option value="banana">Banana</Select.Option>
</Select.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>
            Root is the <code>{"<select>"}</code> itself.
          </strong>{" "}
          A <code>render</code> element must also be a <code>{"<select>"}</code>. The browser owns
          the picker and reports nothing when it opens, so there is no <code>open</code> prop. Style
          the open state with <code>:open</code>.
        </li>
        <li>
          <strong>Trigger and Value are optional.</strong> Without them, the browser draws a button
          with the selected option's text. Add them for rich content in the button. The browser
          copies the content of the selected option into <code>Select.Value</code>, so it has no{" "}
          <code>children</code>. The Trigger must be the first child of the Root.
        </li>
        <li>
          <strong>The content of an option must make sense as plain text</strong>, because Firefox
          shows only the text. Give an icon no text, with <code>aria-hidden</code> or{" "}
          <code>{'alt=""'}</code>. Avoid the <code>label</code> attribute: Chromium then announces
          the label, but shows the content.
        </li>
        <li>
          <strong>
            A Group needs a <code>label</code>
          </strong>
          , which native pickers and assistive technology read. For rich content, add a{" "}
          <code>GroupLabel</code> as the first child of the Group, and give it the same text.
        </li>
        <li>
          <strong>There is no part for the picker, the arrow or the check mark.</strong> Style them
          as the pseudo-elements <code>::picker(select)</code>, <code>::picker-icon</code> and{" "}
          <code>::checkmark</code>.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>Select.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              'Controlled value. `undefined` means uncontrolled. `""` selects the placeholder option. `V` is the type of the value: see [Typed values](/concepts/action-details#typed-values).',
          },
          {
            name: "defaultValue",
            type: "V",
            default: "the browser's choice",
            description:
              'Initial value in uncontrolled mode. A form reset returns to the latest value of this prop. Without it, the Select starts with the option that the browser selects, which is an option with `value=""` or the first enabled one. The action is not called for this. Options that load later can change it, until the user picks one.',
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V, SelectValueChangeDetails>",
            description:
              "Runs in the Root's transition when another option is selected. May be a Server Function. If it rejects, the change is undone, and the error goes to the [ActionErrorProvider](/concepts/action-errors). In Firefox and Safari, an arrow key can change the value while the list is closed. Every press then calls the action, and the latest call wins. " +
              ACTION_WAITS,
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`. Never set by the library while pending (a disabled select would also drop out of the form data).",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              'The user cannot change the value, but the Select stays focusable, its picker opens and its value is submitted. All other options are disabled, and nothing dispatches. The `readOnly` of the enclosing `Field.Root` has the same effect. Renders `aria-readonly="true"` and `data-readonly`. `required` is not rendered.',
          },
          {
            name: "name, required, form, autoComplete",
            type: "native",
            description:
              'Plain `<select>` props. With `required`, the placeholder (`value=""`) fails validation.',
          },
          ...functionProps(
            "SelectRootState",
            "The options and the Trigger. The function form receives the optimistic value; must not suspend.",
          ),
          renderProp("select", "SelectRootState"),
        ]}
      />
      <PartFacts
        state={
          "`SelectRootState` is `{ value, pending, disabled, readOnly, invalid }`. `value` is optimistic. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field. All parts except the Option receive this object. Their state types are aliases of it: `SelectTriggerState`, `SelectValueState`, `SelectGroupState`, `SelectGroupLabelState`, `SelectSeparatorState`."
        }
        owned={
          "`value`, `disabled`, `aria-readonly` (while read-only), `onChange`, `data-pending`, `data-disabled`, `data-readonly`; `required` while read-only (not rendered). Inside a `Field.Root` also `id`, `name`, `required`, `aria-invalid`, `aria-describedby` and `data-invalid`."
        }
        note={
          "`multiple` and `size` are not accepted: see [Several values](#several-values). `id`, `aria-*`, `onFocus` and other select props pass through. In development, a Select with no accessible name logs a warning. Name it with a `<label>`, a `Field.Label`, `aria-label` or `aria-labelledby`."
        }
      />
      <p>
        The details of <code>valueChangeAction</code> are <code>SelectValueChangeDetails</code>:{" "}
        <code>{"{ reason, valid, event }"}</code>.
      </p>
      <ul>
        <li>
          <code>reason</code> is <code>{'"activate"'}</code> when the user picked an option.{" "}
          <code>event</code> is then the native <code>change</code> event.
        </li>
        <li>
          <code>reason</code> is <code>{'"platform"'}</code> for a form reset, with the{" "}
          <code>reset</code> event, and for a pick made before hydration, with no event.
        </li>
        <li>
          <code>valid</code> says whether the requested value passes validation: see{" "}
          <a href="/components/field#details-valid">details.valid</a>.
        </li>
      </ul>

      <h4>
        <code>Select.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "SelectRootState",
            "Non-interactive content, usually `<Select.Value />`; a function of the Root's state for a pending indicator.",
          ),
          renderProp("button", "SelectRootState"),
        ]}
      />
      <PartFacts
        state={"`SelectRootState`."}
        owned={
          '`type` (always `"button"`), `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`.'
        }
        note={
          "Must be the first child of the Root. A browser without the styled picker does not show it, so a spinner inside it also needs a style on `select[data-pending]`. The hidden button can fail an automated accessibility check: see [Browser notes](#browser-notes)."
        }
      />

      <h4>
        <code>Select.Value</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("SelectRootState"),
          renderProp("selectedcontent", "SelectRootState"),
        ]}
      />
      <PartFacts
        state={"`SelectRootState`."}
        owned={
          "`children` (none: the browser fills the element), the hydration-related props of that content, and the Root state's `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`."
        }
        note={
          "The browser copies the selected option's content into this part when the selection changes, also before hydration. When React changes that content, for example a count, the library asks the browser to copy it again. Style the copy with `selectedcontent .icon`, not with `option:checked .icon`."
        }
      />

      <h4>
        <code>Select.Option</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required (React cannot infer a value from rich content). Submitted as the form value. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-details#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Native `disabled`: not pickable, skipped by keyboard navigation.",
          },
          ...functionProps("SelectOptionState", "Content, or a function of the option's state."),
          renderProp("option", "SelectOptionState"),
        ]}
      />
      <PartFacts
        state={
          "`SelectOptionState` is `{ value, selected, pending, disabled, readOnly }`. `selected` is optimistic. `pending` is `true` on the option that the user is waiting for. `disabled` includes the `disabled` of the Group and of the Root."
        }
        owned={
          "`value`, `selected` (never rendered), `disabled` (also while the Root is read-only and the option is not selected), `data-selected`, `data-pending`, `data-disabled`, `data-readonly`."
        }
      />

      <h4>
        <code>Select.Group</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "label",
            type: "string",
            description:
              "Required. The `<optgroup label>`, shown by native pickers and read by assistive technology.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Native: disables every option in the group.",
          },
          ...functionProps("SelectRootState", "The GroupLabel and the group's Options."),
          renderProp("optgroup", "SelectRootState", "It must stay an <optgroup>."),
        ]}
      />
      <PartFacts
        state={"`SelectRootState`."}
        owned={
          "`label`, and the Root state's `data-pending`, `data-disabled` (the Root's `disabled`, not the Group's own: the Group's is `:disabled`), `data-readonly`, `data-invalid`."
        }
      />

      <h4>
        <code>Select.GroupLabel</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("SelectRootState", "The rich label."),
          renderProp("legend", "SelectRootState"),
        ]}
      />
      <PartFacts
        state={"`SelectRootState`."}
        owned={"the Root state's `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`."}
      />

      <h4>
        <code>Select.Separator</code>
      </h4>
      <PropsTable
        rows={[...stylingProps("SelectRootState"), renderProp("hr", "SelectRootState")]}
      />
      <PartFacts
        state={"`SelectRootState`."}
        owned={"the Root state's `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`."}
        note={"Takes no children."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Pseudo-class", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Root, Trigger, Value, Group, GroupLabel, Separator",
            "–",
            "`valueChangeAction` is running.",
          ],
          ["`data-pending`", "Option", "–", "The option the in-flight dispatch is selecting."],
          [
            "`data-selected`",
            "Option",
            "`:checked`",
            "Optimistic selection. Identical, because the select renders the optimistic value.",
          ],
          [
            "`data-disabled`",
            "Root, Trigger, Value, Group, GroupLabel, Separator, Option",
            "`:disabled`",
            "Disabled by prop. On an Option, also through its Group, through the Root, or because the Root is read-only and the option is not selected.",
          ],
          [
            "`data-readonly`",
            "Root, Trigger, Value, Group, GroupLabel, Separator, Option",
            "–",
            "The Root's `readOnly` (or the Field's). `:read-only` matches every select, so it tells nothing.",
          ],
          [
            "`data-invalid`",
            "Root, Trigger, Value, Group, GroupLabel, Separator",
            "`:user-invalid` (Root)",
            "Inside a `Field.Root`: the Field shows an error for the select.",
          ],
          [
            "–",
            "Root",
            "`:open`, `:focus-within`",
            "The picker is open. In Chromium, the focus moves to an option while the picker is open, so `select:focus-within` is the safest focus selector.",
          ],
          ["–", "Root", "`:required`, `:user-invalid`, `:valid`", "Platform only."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>
        The browser handles all keys, and browsers differ. The library installs no key handler. In
        every browser, <code>valueChangeAction</code> is called once for each change.
      </p>
      <Table
        head={[
          "Key",
          "Where",
          "Chromium (customizable select)",
          "Firefox, Safari (native)",
          "Dispatches",
        ]}
        rows={[
          [
            "Tab / Shift+Tab",
            "anywhere",
            "Focuses the select; while open, closes without committing and focus returns to the select.",
            "Focuses the select.",
            "no",
          ],
          [
            "Enter / Space / ArrowDown",
            "picker closed",
            "Opens the picker; focus moves to the selected option.",
            "Space / Alt+ArrowDown open the native popup; the arrow keys change the value at once.",
            "Chromium: no. Native: once per arrow press",
          ],
          [
            "Any arrow key / Home / End",
            "picker open",
            "Moves focus between enabled options.",
            "Inside the native popup.",
            "no",
          ],
          [
            "Enter / Space / Click",
            "picker open",
            "Commits the focused option and closes.",
            "Picks it.",
            "once",
          ],
          ["Escape", "picker open", "Closes without committing.", "Closes the native popup.", "no"],
          [
            "A printable character",
            "anywhere",
            "Typeahead. Closed: selects the match at once. Open: moves focus to it.",
            "Typeahead: selects the match.",
            "once per match while closed",
          ],
          [
            "Read-only",
            "anywhere",
            "The picker opens; the other options are disabled, so nothing is committed.",
            "The arrows and typeahead skip the disabled options: the value stays.",
            "no",
          ],
        ]}
      />
      <ul>
        <li>
          Assistive technology hears a <code>combobox</code> with a popup. The content of an option
          is its name, without <code>aria-hidden</code> icons. Name the Select with a{" "}
          <code>{"<label for>"}</code> or <code>aria-label</code>.
        </li>
        <li>
          The library never moves focus. A rollback is silent, so add an <code>aria-live</code>{" "}
          region if a slow action may fail.
        </li>
        <li>
          In Firefox and Safari, each arrow press on a closed native select changes the value. If a
          save need not make the UI wait, do not return its promise:{" "}
          <code>{"(next) => { void save(next); }"}</code>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-select`. No part has a `transition` prop, because the browser draws the picker and the button's content."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The Select shows the optimistic value, in `option:checked` and `data-selected`. `data-pending` is on the Root and the Trigger while `valueChangeAction` runs, and on the Option that is being selected."
        }
      >
        <p>
          In controlled mode, you veto a pick by not adopting the value. The Select shows it while
          the action runs, and then the old option again.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Options can suspend and appear later. The Select then selects the option of its value, without calling the action."
        }
      >
        <h4 id="options-that-load-later">Options that load later</h4>
        <Example file="SelectCountry.tsx" css="select.css">
          <SelectCountry />
        </Example>
        <p>
          Options inside a Suspense boundary can load after the Select. Until they arrive, nothing
          is selected and the button is empty. You can show a disabled option as the fallback, or
          put the whole Select inside the boundary.
        </p>
        <p>
          You cannot load options when the picker opens, because a native select has no event for
          it. Use a <a href="/components/combobox">Combobox</a> for that.
        </p>
        <h4 id="load-errors">If a load fails</h4>
        <p>
          Turn the error into a value, and show the message and a Retry button next to the Select.
          In this example, the first load fails.
        </p>
        <Example file="SelectLoadError.tsx" css="select.css">
          <SelectLoadError />
        </Example>
        <ul>
          <li>
            <strong>
              The <code>catch</code> keeps the Select on screen.
            </strong>{" "}
            Without it, <code>use()</code> throws, and the nearest Error Boundary above replaces the
            Select. If there is none, React removes the whole app.
          </li>
          <li>
            <strong>The message is outside the Select</strong>, because a <code>{"<select>"}</code>{" "}
            can only show options, so neither a fallback nor an Error Boundary inside it can have a
            button. The message and the options read the same promise.
          </li>
          <li>
            <strong>Retry changes the promise in its action.</strong> The button has{" "}
            <code>data-pending</code> until the new load has ended. The focus then moves to the
            Select, because the button goes away.
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The browser owns the open state of the picker. There is no prop, no action and no attribute for it. The browser also selects an option before any JavaScript runs. A form reset and picks before hydration are dispatched with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'Picking, the keyboard, typeahead, `required` and form submission work, because it is a native select. The browser also fills `Select.Value`. If the user changed the value before hydration, the Select calls `valueChangeAction` once, with `reason: "platform"`.'
        }
      >
        <h4>Plain HTML</h4>
        <p>
          If a select only posts with its form, a Server Component can render the native element
          itself, with no library code for it:
        </p>
        <CodeBlock>{`// A Server Component: no import from @funstack/ui.
<label>
  Size
  <select name="size" defaultValue={order.size ?? ""} required>
    <option value="">Choose a size</option>
    <option value="s">Small</option>
    <option value="m">Medium</option>
  </select>
</label>`}</CodeBlock>
        <p>
          The browser still provides picking, the keyboard, typeahead, <code>required</code> and
          submission. The <code>appearance: base-select</code> styles above work here too. Only rich
          content in the button does not: it needs a <code>{"<selectedcontent>"}</code> element,
          which causes a hydration mismatch in plain React. Use <code>Select.Value</code> for that.
        </p>
        <p>
          Compared with <code>Select</code>, the native element lacks the following:
        </p>
        <ul>
          <li>
            An action, so there is no transition, no <code>data-pending</code> and no rollback.
          </li>
          <li>
            Data attributes. Use <code>:open</code>, <code>:disabled</code>, and{" "}
            <code>:checked</code> on options.
          </li>
          <li>React state. A change by the user is only in the DOM.</li>
          <li>Support for options that load later, and for React's form reset.</li>
          <li>
            The integration with <a href="/components/field">Field</a>.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="SelectForm.tsx" css="select.css">
        <SelectForm />
      </Example>
      <ul>
        <li>
          <strong>The value is always a string.</strong> For "nothing chosen", add a first{" "}
          <code>{'<Select.Option value="">'}</code>. With <code>required</code>, the browser rejects
          it with its own message and <code>:user-invalid</code>. Make it <code>disabled</code> so
          that the user cannot pick it again.
        </li>
        <li>
          <strong>A form reset</strong> is one dispatch with <code>{'reason: "platform"'}</code> and
          the <code>reset</code> event. An uncontrolled Select returns to the latest{" "}
          <code>defaultValue</code>, or without one to the option that it started with. For a
          controlled Select, the action receives the value that it had when it mounted, and you
          decide whether to adopt it. A disabled Select is reset too.
        </li>
        <li>
          <strong>A pick before hydration</strong>, or form state that Firefox restored on reload,
          is dispatched once, with no event, when the Select hydrates. Options inside a Suspense
          boundary that hydrates later are checked when they hydrate.
        </li>
      </ul>

      <h4>Server Functions and forms</h4>
      <CodeBlock>{`// Autosave: an action with data-pending, passed directly from a Server Component.
<Select.Root defaultValue={user.country} valueChangeAction={setCountry}>...</Select.Root>

// Native submission: no action on the Select; pending is the form's.
<form action={placeOrder}>
  <Select.Root name="size" defaultValue="" required>...</Select.Root>
  <SubmitButton />
</form>`}</CodeBlock>
      <p>
        The Select's action and the <a href="/concepts/action-props#form-channel">form's action</a>{" "}
        are independent, and you can use both. A Select without an action works before hydration and
        without JavaScript.
      </p>

      <h3 id="styling">Styling</h3>
      <p>
        The library ships no CSS. These styles opt in to the styled picker, and cover the button,
        the picker, its options and an animation. A browser without the styled picker ignores them,
        except for the plain properties on the select.
      </p>
      <CodeBlock language="css">{`/* 1. Opt in to the customizable picker. Two rules: an engine that does not know
      ::picker(select) drops any rule naming it. */
.select { appearance: base-select; }
.select::picker(select) { appearance: base-select; }

/* 2. The button, its content, the arrow. */
.select { border: 1px solid GrayText; border-radius: 6px; padding: 0.4em 0.6em; }
.select::picker-icon { content: "▾"; transition: rotate 120ms; }
.select:open::picker-icon { rotate: 180deg; }
.select[data-pending] { cursor: progress; }
.select[data-pending] selectedcontent { opacity: 0.6; }
.select:user-invalid { border-color: var(--danger); }
selectedcontent .icon { inline-size: 1em; }          /* the copy, not the option */

/* 3. The picker and its options. */
.select::picker(select) { border: 1px solid GrayText; border-radius: 8px; padding: 4px; }
.select option { padding: 0.4em 0.6em; border-radius: 4px; }
.select option:hover, .select option:focus-visible { background: Highlight; color: HighlightText; }
.select option:checked { font-weight: 600; }          /* optimistic: flips on pick, reverts on rejection */
.select option::checkmark { content: "✓"; order: 1; margin-inline-start: auto; }
.select option[data-pending]::after { content: "…"; }
.select option:disabled { opacity: 0.4; }
.select optgroup legend { font-size: 0.85em; color: GrayText; }

/* 4. Open/close animation (Chromium; Safari 27.0 does not animate the picker yet). */
.select::picker(select) {
  opacity: 0;
  transition: opacity 120ms, overlay 120ms allow-discrete, display 120ms allow-discrete;
}
.select:open::picker(select) { opacity: 1; @starting-style { opacity: 0; } }

/* 5. Placement: the browser anchors the picker to the select; override its position. The self-*
   keywords follow the select's own direction (an RTL container too); plain logical ones would
   follow the root's, since the picker is in the top layer. */
.select::picker(select) { position-area: self-block-end span-self-inline-end; position-try-fallbacks: flip-block; }

@media (prefers-reduced-motion: reduce) {
  .select::picker(select), .select::picker-icon { transition: none; }
}`}</CodeBlock>
      <p>
        Tailwind: <code>data-pending:cursor-progress open:ring-2</code> on the Root,{" "}
        <code>checked:font-semibold data-pending:animate-pulse</code> on an Option.
      </p>
      <Callout title="Safari: a Select inside a Popover or Menu">
        <p>
          A WebKit bug (302008) can hang a page that opens a popover with position fallbacks inside
          another popover. The picker of a Select is such a popover. If a Select inside a Popover or
          a Menu misbehaves in Safari, turn off the fallbacks:{" "}
          <code>{".select::picker(select) { position-try-fallbacks: none; }"}</code>.
        </p>
      </Callout>

      <h3 id="browser-notes">Browser notes</h3>
      <Table
        head={["", "Chromium 135+", "Safari 27", "Firefox (default settings)"]}
        rows={[
          ["`appearance: base-select`", "styled picker", "styled picker", "ignored: native select"],
          ["Trigger (`<button>`)", "replaces the UA button", "same", "in the DOM, not shown"],
          ["Value (`<selectedcontent>`)", "filled by the browser", "same", "stays empty"],
          [
            "Rich option content, GroupLabel",
            "rendered",
            "rendered",
            "the option text; the group's `label`",
          ],
          [
            "Value, forms, `required`, reset, actions, pending",
            "identical",
            "identical",
            "identical",
          ],
        ]}
      />
      <p>
        The markup works in every browser, and the styled picker is an opt-in in your CSS. If you
        want to keep the native picker on touch devices, wrap the opt-in in{" "}
        <code>@media (pointer: fine)</code>. For search, free text or loading on open, use a{" "}
        <a href="/components/combobox">Combobox</a>.
      </p>
      <p>
        An accessibility checker such as axe-core can report <code>button-name</code> on the Trigger
        in Firefox. That browser does not show the Trigger, but it is in the DOM with no name.
        Exclude it from the check only in browsers without the styled picker, so that the check
        still covers it elsewhere:
      </p>
      <CodeBlock language="typescript">{`// Playwright with @axe-core/playwright
const customizable = await page.evaluate(() => CSS.supports("appearance", "base-select"));
let axe = new AxeBuilder({ page });
if (!customizable) axe = axe.exclude("select > button"); // Select.Trigger, not shown here
const { violations } = await axe.analyze();`}</CodeBlock>

      <h3 id="not-included">Not included</h3>
      <h4 id="several-values">Several values</h4>
      <p>
        For several values, use <a href="/components/multi-select">MultiSelect</a> or another
        component from the list below. No browser has a styled drop-down for a{" "}
        <code>{"<select multiple>"}</code> yet, so Select does not support <code>multiple</code>: it
        is a type error, and logs a warning in development.
      </p>
      <ul>
        <li>
          A few choices shown in the page: <a href="/components/checkbox-group">CheckboxGroup</a>.
        </li>
        <li>
          A drop-down of choices, the selection summarised in the button:{" "}
          <a href="/components/multi-select">MultiSelect</a>.
        </li>
        <li>
          A searchable list with removable chips:{" "}
          <a href="/components/combobox#multiple">Combobox in multiple mode</a>.
        </li>
      </ul>
    </DocPage>
  );
}
