import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { NumberFieldField } from "../examples/NumberFieldField.js";
import { NumberFieldFormats } from "../examples/NumberFieldFormats.js";
import { NumberFieldQuantity } from "../examples/NumberFieldQuantity.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function NumberFieldPage() {
  return (
    <DocPage
      title="NumberField"
      description="A text field that holds a number: typed in the user's locale, stepped with keys and press-and-hold buttons, posted as a plain number through a hidden native number input, saved once per gesture with rollback."
    >
      <p className="page-intro">
        A NumberField is a text field for a number. The user types the number as it is written in
        their language, or changes it in steps with the arrow keys or two buttons. A form submits a
        plain number, such as <code>1234.5</code>.
      </p>
      <p>
        <code>NumberField.Input</code> renders <strong>two inputs</strong>. The visible one is a
        text input, which shows the formatted number. After it comes a hidden{" "}
        <code>{'<input type="number">'}</code>, which has the <code>name</code>, <code>min</code>,{" "}
        <code>max</code>, <code>step</code> and <code>required</code>, and which the form submits.
        The browser validates it and writes the error messages.
      </p>
      <p>
        Each change by the user can be saved with an action, with <code>data-pending</code> while
        the save runs and a rollback if it fails.
      </p>

      <Example file="NumberFieldQuantity.tsx" css="number-field.css">
        <NumberFieldQuantity />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { NumberField } from "@funstack/ui/number-field";

<NumberField.Root name="quantity" defaultValue={1} min={1} max={99} locale="en-US"
  valueCommitAction={saveQuantity}>             {/* div role=group, no name of its own */}
  <NumberField.Label>Quantity</NumberField.Label> {/* label for= the visible input */}
  <NumberField.Decrement>−</NumberField.Decrement> {/* button tabindex=-1, named "Decrease Quantity" */}
  <NumberField.Input />                         {/* input type=text + hidden input type=number */}
  <NumberField.Increment>+</NumberField.Increment> {/* button tabindex=-1, named "Increase Quantity" */}
</NumberField.Root>`}</CodeBlock>

      <h3 id="how-it-works">How it works</h3>
      <h4>Two actions: steps and commits</h4>
      <p>
        A NumberField has two actions, because a held button changes the value many times but should
        save it once:
      </p>
      <ul>
        <li>
          A <strong>step</strong> is one change of the value. It calls{" "}
          <code>valueChangeAction</code>.
        </li>
        <li>
          A <strong>commit</strong> ends a change by the user, such as the release of a held button.
          It calls <code>valueCommitAction</code>, which saves the value. It is not React's{" "}
          <a href="/concepts/transitions#commit">render commit</a>.
        </li>
      </ul>
      <Table
        head={["", "valueChangeAction", "valueCommitAction"]}
        rows={[
          [
            "Called",
            'On every step: a typed number when it is committed, each key press, each repeat of a held button and each wheel event. Also for a form reset and a number typed before hydration. It is also called with `reason: "dismiss"` when the saved number comes back: after `details.reject()` in an uncontrolled field, or when a kept draft is dropped.',
            "Once at the end: when the user leaves the field or presses Enter after typing, and at the release of a held button. Also for each key press and each wheel event, a form reset and a number typed before hydration.",
          ],
          [
            "Transition",
            "Each step has its own.",
            "The Root's commit transition, with `useOptimistic`.",
          ],
          [
            "Pending",
            "`data-pending` while the action runs. Without a `valueChangeAction`, a step starts no transition.",
            "`data-pending` on the Root, the Input and the pressed button until the save has settled.",
          ],
          [
            "Uncontrolled state",
            "Not written.",
            "Written when the action resolves. If it fails, the saved number does not change.",
          ],
          [
            "Meant for",
            "Setting your state in controlled mode, a live total, and other cheap synchronous work.",
            "Saving: a Server Function, a fetch, `requestSubmit()`.",
          ],
        ]}
      />
      <Callout title="The save goes in valueCommitAction">
        <p>
          Put the request in <code>valueCommitAction</code>, and keep <code>valueChangeAction</code>{" "}
          cheap, because a held button steps every 60 ms.
        </p>
        <p>
          A typed number and a key press call both actions with the same number. Only a held button
          calls them at different times.
        </p>
      </Callout>
      <ul>
        <li>
          <strong>Typed text is committed on blur and on Enter</strong>, not with every key. On the
          way to <code>123</code>, the texts <code>1</code> and <code>12</code> are not the number
          that the user means. Until the commit, the text is a <strong>draft</strong>. Typing is
          urgent and never waits. A step with a key or a button starts from the draft.
        </li>
        <li>
          <strong>A text that is not a number</strong>, such as <code>abc</code>, is replaced by the
          last number on blur and on Enter, and no action is called. An empty field commits{" "}
          <code>null</code>.
        </li>
        <li>
          <strong>While a button is held or an action runs</strong>, the input shows the new number
          and does not jump back. If a controlled <code>value</code> changes from outside, it shows
          at once, unless the user is in the field with a draft. It also replaces a number that was
          not saved, as in a <a href="/components/text-field#a-value-that-changes">TextField</a>.
        </li>
        <li>
          <strong>When a save fails</strong>, the action chooses what the field shows. If it throws
          or calls <code>details.keepDraft()</code>, the number that the user entered stays, marked
          with <code>data-unsaved</code>. Enter then tries again, and Escape gives up (
          <a href="#a-refused-commit-that-keeps-the-draft">Keep the number after a failed save</a>).{" "}
          <code>details.reject()</code> puts the saved number back. Only a throw goes to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>.
        </li>
        <li>
          <strong>A controlled field</strong> also goes back to the old number if you do not{" "}
          <a href="/concepts/action-props#adopt">adopt</a> the new one, as in the example. In every
          case, tell the user with a toast as well.
        </li>
      </ul>

      <h4>Locales and formats</h4>
      <Example file="NumberFieldFormats.tsx" css="number-field.css">
        <NumberFieldFormats />
      </Example>
      <ul>
        <li>
          <strong>
            <code>format</code>
          </strong>{" "}
          takes <code>Intl.NumberFormatOptions</code>. The <code>style</code> is{" "}
          <code>{'"decimal"'}</code> (the default), <code>{'"percent"'}</code>,{" "}
          <code>{'"currency"'}</code> or <code>{'"unit"'}</code>. You can also set the fraction
          digits, the grouping, the sign and the numbering system. With <code>{'"percent"'}</code>,
          the value is a fraction: <code>0.25</code> shows as <code>25%</code>, and the default{" "}
          <code>step</code> is <code>0.01</code>.
        </li>
        <li>
          <strong>
            Pass a <code>locale</code>.
          </strong>{" "}
          The default is the locale of the runtime, which may differ between your server and the
          browser. If it does not agree with the <code>lang</code> of the page, a warning is logged
          in development. <a href="/concepts/direction-and-locales#locale">Direction and locales</a>{" "}
          shows how to pass the locale of your i18n library in one place.
        </li>
        <li>
          <strong>The user can type everything that the format shows</strong>: the separators and
          digits of the locale, the currency or the unit (<code>€</code>, <code>EUR</code> or{" "}
          <code>euros</code>), and a minus sign or parentheses for a negative number.
        </li>
        <li>
          <strong>A group separator in a wrong place is not accepted.</strong> In English,{" "}
          <code>1,5</code> is not 15, and in German, <code>1.5</code> is not 15. The field goes back
          to the last number instead of taking one that is ten times too large.
        </li>
        <li>
          <strong>The number is rounded to what the field shows.</strong> For example, a euro field
          turns <code>1.999</code> into <code>2</code> and shows <code>2,00 €</code>. The user
          therefore sees what the form submits. Steps are rounded in the same way. For more digits,
          set a higher <code>maximumFractionDigits</code>. <code>{'notation: "compact"'}</code> is
          not supported, because its text cannot be read back, and logs a warning in development.
        </li>
      </ul>

      <h4>Limits: min, max and step</h4>
      <p>
        <strong>A typed number is not corrected.</strong> If it is outside <code>min</code> and{" "}
        <code>max</code> or does not fit a <code>step</code> that you set, it stays as typed. The
        browser reports the error on the visible input, and the form is not submitted until the user
        corrects it. This is how a native number input works. To correct typed numbers, use
        controlled mode and set your state to the corrected number in <code>valueChangeAction</code>
        .
      </p>
      <p>
        <strong>A step always gives a number that fits.</strong> It stays between <code>min</code>{" "}
        and <code>max</code>, and a number between two steps moves to the next one in the direction
        of the step. The steps count from <code>min</code>, or from <code>0</code> without one. For
        example, from <code>0</code> to <code>5</code> by <code>2</code> stops at <code>4</code>. A
        button is <code>disabled</code> when its next step would change nothing.
      </p>
      <p>
        <strong>
          <code>valueCommitAction</code> is never called with an invalid number that the user
          entered.
        </strong>{" "}
        The number stays on screen as a draft instead:
      </p>
      <ul>
        <li>
          The text stays as typed, with the error message and <code>data-unsaved</code>.{" "}
          <code>state.value</code> is still the saved number.
        </li>
        <li>
          The number is saved when the user corrects it and commits, or when it becomes valid
          because something else changed, for example <code>max</code>.
        </li>
        <li>
          Escape, <code>disabled</code> and <code>readOnly</code> show the saved number again.
        </li>
        <li>
          The same holds for a step to a number that the <code>validate</code> of a Field rejects.
        </li>
      </ul>
      <p>
        After a form reset, the field has the reset number, also if it is invalid. An example is a{" "}
        <code>required</code> field that becomes empty. Both actions are then called with{" "}
        <code>details.valid</code> <code>false</code>, and an action that saves can{" "}
        <a href="/concepts/action-details#commit-valid">refuse the number</a>.
      </p>
      <p>
        <code>valueChangeAction</code> is not called with an invalid typed number either. It is
        called for every step, with <code>details.valid</code>. When the field goes back from such a
        step to the saved number, the action is called with that number and{" "}
        <code>{'reason: "dismiss"'}</code>. A total that you calculate in this action is therefore
        always right.
      </p>
      <p>
        <strong>
          Without a <code>step</code>, every number is valid.
        </strong>{" "}
        The keys and the buttons then change the number by <code>1</code>, and the user can still
        type <code>1.5</code>. Set <code>step</code> to accept only the numbers that fit it. The{" "}
        <code>defaultValue</code> must fit it too.
      </p>
      <h4 id="a-refused-commit-that-keeps-the-draft">Keep the number after a failed save</h4>
      <CodeBlock>{`<NumberField.Root
  defaultValue={line.quantity}
  valueCommitAction={async (next, details) => {
    const result = await setQuantity(line.id, next);
    if (!result.ok) {
      toast({ type: "error", title: "Could not update the quantity" });
      details.keepDraft("Not saved. Press Enter to try again.");   // the message: inside a Field
    }
  }}
>`}</CodeBlock>
      <p>
        If <code>valueCommitAction</code> throws or calls <code>details.keepDraft()</code>, the
        number that the user entered stays on screen. This works in controlled and uncontrolled
        mode:
      </p>
      <ul>
        <li>
          <strong>State.</strong> The Root and the Input have <code>data-unsaved</code> instead of{" "}
          <code>data-pending</code>. <code>state.value</code> is the saved number, and{" "}
          <code>state.unsaved</code> is <code>true</code>. A form submits the number on screen.
        </li>
        <li>
          <strong>Try again.</strong> Enter calls both actions with the same number again. Leaving
          the field without an edit does not. A step starts from the number on screen.
        </li>
        <li>
          <strong>Give up.</strong> Escape, <code>disabled</code> and <code>readOnly</code> put the
          saved number back. <code>valueChangeAction</code> is then called with it, with{" "}
          <code>{'reason: "dismiss"'}</code>.
        </li>
        <li>
          <strong>Message.</strong> Inside a Field, <code>keepDraft(message)</code> makes the
          message the error of the field, until the next edit, step or commit. The form can still be
          submitted. Show a toast as well: it tells the user now, and the message is there when they
          come back.
        </li>
      </ul>
      <p>
        The number is not kept if the user is typing again, or if a later commit has started. It is
        also not kept in a controlled field that adopts every step, because your state then already
        has the number.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>NumberField.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "number | null",
            description:
              "Controlled value. `null` is an empty field, and `undefined` means uncontrolled. `NaN` and `Infinity` count as empty, and log a warning in development.",
          },
          {
            name: "defaultValue",
            type: "number | null",
            default: "null",
            description:
              "Initial value in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<number | null, NumberFieldValueChangeDetails>",
            description:
              "Called on every step. Runs in a transition of its own, with `data-pending`. In controlled mode, set your state here. Do not save here, but in `valueCommitAction`. If it returns a promise, it is not called again until that settles, and then with the newest step only. " +
              ACTION_WAITS,
          },
          {
            name: "valueCommitAction",
            type: "ChangeAction<number | null, NumberFieldValueCommitDetails>",
            description:
              "Called once at the end of a change, for example at the release of a held button. Saves the number. Runs in the Root's transition, and the field shows the new number with `data-pending` until the action has settled. If it throws, the error goes to the `ActionErrorProvider`, and the new number stays on screen, not saved. `details.keepDraft(message?)` does the same without a report. `details.reject()` puts the old number back ([Keep the number after a failed save](#a-refused-commit-that-keeps-the-draft)). May be a Server Function. " +
              ACTION_WAITS +
              " The event log has an entry for each commit, [without the number](/concepts/event-log#privacy).",
          },
          {
            name: "min, max",
            type: "number",
            description:
              "The limits. They validate a typed number and stop the steps. Home and End go to them.",
          },
          {
            name: "step",
            type: "number",
            description:
              'The size of a step, counted from `min` or `0`. A typed number must fit it. Without it, a step is `1` (`0.01` for style `"percent"`), and every number is valid.',
          },
          {
            name: "largeStep",
            type: "number",
            default: "10 × step",
            description: "The size of a step with PageUp, PageDown and Shift+Arrow.",
          },
          {
            name: "format",
            type: "Intl.NumberFormatOptions",
            description:
              "How the number is shown and read: `decimal`, `percent`, `currency` or `unit`, fraction digits, grouping, sign and numbering system.",
          },
          {
            name: "locale",
            type: "string | readonly string[]",
            default: "runtime locale",
            description:
              "The BCP 47 language tag for the format. Pass the `lang` of your page. Without it, a warning is logged in development if the locale of the runtime differs from the page.",
          },
          {
            name: "stepOnWheel",
            type: "boolean",
            default: "false",
            description:
              "The mouse wheel steps the number while the input has the focus. The page does not scroll then.",
          },
          {
            name: "name, form",
            type: "string",
            description:
              'Native, on the hidden input. The form submits `String(value)`, or `""` for an empty field. Inside a Field, the default `name` is the Field\'s.',
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Disables both inputs and the buttons. The value is not submitted. An enclosing `<fieldset disabled>` does the same, but does not set `data-disabled` or `state.disabled`. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "Native `readonly` on both inputs. The user cannot edit or step, but can focus the field, and the value is submitted. It is not validated. The buttons are disabled, and every part has `data-readonly`. The `readOnly` of the enclosing `Field.Root` has the same effect. A text that the browser restored on a reload is replaced by the value.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "The field must not be empty. The `required` of the enclosing Field has the same effect.",
          },
          {
            name: "announce",
            type: "(value: number | null, state: NumberFieldState) => string | null",
            default: "state.text",
            description:
              "Returns the text that a screen reader hears after a step: a key press, a wheel event, a click, or the release of a held button. A typed number is not announced. `null` announces nothing.",
          },
          ...functionProps("NumberFieldState", "The parts. The function form receives the state."),
          renderProp("div", "NumberFieldState"),
        ]}
      />
      <PartFacts
        state={
          "`NumberFieldState` is `{ value, text, pending, unsaved, disabled, readOnly, required, invalid }`. `value` is the current number (optimistic), and `text` is the text on screen. `unsaved` is `true` while the field shows a number that a commit did not save. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field. The type is also exported as `NumberFieldRootState`, `NumberFieldInputState` and `NumberFieldLabelState`."
        }
        owned={
          "`role`, `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`, and `data-invalid` inside a Field. The group has no name. You can pass an `aria-label` or `aria-labelledby`."
        }
        note={
          'The details of `valueChangeAction` are `{ reason, source, valid, event }` (`NumberFieldValueChangeDetails`). The details of `valueCommitAction` have the same fields (`NumberFieldValueCommitDetails`).\n\n`reason` is `"activate"` for a change by the user. It is `"platform"` for a form reset and for a number typed before hydration. `valueChangeAction` also has `"dismiss"`, when the old number comes back.\n\n`source` is a `NumberFieldSource`: `"input"`, `"increment"`, `"decrement"`, `"keyboard"` or `"wheel"`. It is `null` if the change does not come from the user.\n\n`valid` is `true` if the field is valid with this number. It is `false` for a step that the `validate` of a Field rejects, and for a form reset to an invalid number ([details.valid](/components/field#details-valid)). `event` can be `undefined`, for example for the repeats of a held button.'
        }
      />

      <h4>
        <code>NumberField.Input</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "hiddenInputRef",
            type: "Ref<HTMLInputElement>",
            description: 'A ref to the hidden `<input type="number">`. `ref` is the visible input.',
          },
          {
            name: "inputMode, autoComplete, autoCorrect, spellCheck, aria-required",
            type: "string, string, string, boolean, boolean",
            default: '"numeric" or "decimal", "off", "off", false, required',
            description:
              'Defaults that you can replace. `inputMode` is `"decimal"` if the format has fractions, or else `"numeric"`.',
          },
          ...functionProps("NumberFieldState").filter((row) => row.name !== "children"),
          renderProp("input", "NumberFieldState"),
        ]}
      />
      <PartFacts
        state={"`NumberFieldState`."}
        owned={
          "On the visible input: `id`, `type`, `value`, `disabled`, `readOnly`, `onChange`, `onKeyDown`, `onBlur`, `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`, `data-locale`. Inside a Field also `aria-invalid`, `aria-describedby` and `data-invalid`. `name`, `min`, `max`, `step` and `required` are props of the Root. There is no `pattern`."
        }
        note={
          "Other input props pass through, such as `placeholder`, `aria-*` and `onFocus`. A `render` element may have the type `text`, `search` or `tel`. A field without an accessible name logs a warning in development. Name it with a `NumberField.Label`, a `Field.Label`, a `<label>`, `aria-label` or `aria-labelledby`."
        }
      />

      <h4>
        <code>NumberField.Increment</code>, <code>NumberField.Decrement</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`. The button is also disabled while the Root is `disabled` or `readOnly`, and when the next step would change nothing. A link or a component `render` gets `aria-disabled="true"` instead. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          {
            name: "aria-label",
            type: "string",
            default: '"Increase" / "Decrease"',
            description:
              'The first word of the button\'s name, in English by default. The label follows it: `aria-label="Erhöhen"` with the label "Menge" gives "Erhöhen Menge". If the button has a text of its own, pass the same text here.',
          },
          {
            name: "aria-labelledby",
            type: "string",
            default: '"<own id> <label id>"',
            description:
              'By default, the button itself and the label of the field, so the name is "Increase Quantity". If you pass your own, the default `aria-label` is dropped. For another word order, pass the full name as `aria-label`, and the `id` of the button as `aria-labelledby`.',
          },
          {
            name: "id",
            type: "string",
            default: "generated per button",
            description: "Your `id` replaces the generated one.",
          },
          ...functionProps("NumberFieldButtonState"),
          renderProp("button", "NumberFieldButtonState"),
        ]}
      />
      <PartFacts
        state={
          "`NumberFieldButtonState` is `{ pending, disabled, readOnly }`. `disabled` is also `true` while the Root is `readOnly`. `pending` is `true` while an action runs that this button started."
        }
        owned={
          "`type`, `tabIndex`, `aria-controls`, `disabled`, `aria-disabled`, `onPointerDown`, `onClick`, `onContextMenu`, `data-pending`, `data-disabled`, `data-readonly`."
        }
      />

      <h4>
        <code>NumberField.Label</code>
      </h4>
      <PropsTable
        rows={[...functionProps("NumberFieldState"), renderProp("label", "NumberFieldState")]}
      />
      <PartFacts
        state={"`NumberFieldState`."}
        owned={"`id`, `htmlFor`, `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`."}
        note={
          "Must stay a `<label>`. It names the visible input, and is also a part of the names of the two buttons."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Root, Label, Input",
            "A `valueChangeAction` or a `valueCommitAction` is running.",
          ],
          [
            "`data-pending`",
            "Increment / Decrement",
            "An action that this button started is running.",
          ],
          [
            "`data-unsaved`",
            "Root, Input",
            "The field shows a number that a commit did not save: it was invalid, or `valueCommitAction` called `details.keepDraft()`. It stays while the user types on. It goes away while a new commit is pending, and when the number is saved or dropped. Only for styling: tell the user in words as well.",
          ],
          [
            "`data-disabled`",
            "every part",
            "Disabled. The buttons also at their limit and while the field is read-only.",
          ],
          [
            "`data-readonly`",
            "every part",
            "The `readOnly` of the Root, or the Field's. Do not use `:read-only`, which matches every element that is not editable.",
          ],
          ["`data-invalid`", "Root, Label, Input", "Inside a Field that shows an error."],
          ["`data-locale`", "Input", "The locale of the text. Used at hydration, not for styling."],
          [
            "`:user-invalid`, `:read-only`, `:disabled`, `:placeholder-shown`",
            "the visible input",
            "The platform's own states.",
          ],
          ["`:active`", "a held button", "No `data-holding`: the platform has it."],
        ]}
      />
      <CodeBlock language="css">{`.number-field { display: inline-grid; grid-template-columns: auto 1fr auto; }
.number-field .input { min-width: 6ch; text-align: end; font-variant-numeric: tabular-nums; }
.number-field .step { inline-size: 2.25rem; }
.number-field .step:disabled { opacity: .4; }
.number-field .input[data-pending] { background-image: var(--spinner); background-repeat: no-repeat; }
.number-field .step[data-pending] { cursor: progress; }
.number-field .input:user-invalid { border-color: var(--danger); }
.number-field[data-invalid] .step { border-color: var(--danger); }
.number-field:has(.input:focus-visible) { outline: 2px solid var(--accent); }`}</CodeBlock>
      <p>
        The buttons appear in the order of your markup. In a right-to-left page, put them in the
        order that you want there. ArrowUp and ArrowDown work the same in both directions. See{" "}
        <a href="/concepts/direction-and-locales">Direction and locales</a>.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "ArrowUp / ArrowDown",
            "Input",
            "One `step` up or down, from the typed number or the current one. An empty field counts as 0.",
          ],
          ["Shift+ArrowUp / Shift+ArrowDown / PageUp / PageDown", "Input", "± `largeStep`."],
          [
            "Home / End",
            "Input",
            "To `min`, or to the largest step up to `max`. Without that limit, the caret moves. Shift+Home and Shift+End always select text.",
          ],
          ["Enter", "Input", "Commits the typed number. Inside a form, also submits the form."],
          [
            "Escape",
            "Input",
            "If the text was edited, puts the number back, and calls no action. A Dialog or Popover around the field stays open, and the next Escape closes it. If the text was not edited, Escape closes the Dialog.",
          ],
          ["Any other key", "Input", "Text editing. Tab leaves the field and the blur commits."],
          [
            "Pointer press",
            "Increment / Decrement",
            "One step at once, then one every 60 ms after 400 ms. One commit at the release.",
          ],
          [
            "Wheel (`stepOnWheel`)",
            "Input",
            "One step for each wheel event, while the input has the focus. Otherwise the page scrolls.",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>Each key press and each wheel event is a step and a commit.</strong> If{" "}
          <code>valueCommitAction</code> is slow, the newest value waits until the running save has
          settled, and the values in between are not saved.
        </li>
        <li>
          <strong>A press on a button does not move the focus.</strong> On a touch screen, it
          therefore opens no keyboard. The buttons are not Tab stops, because the arrow keys do the
          same. A click by assistive technology steps once.
        </li>
        <li>
          <strong>The numeric keyboards of the iPhone have no minus key.</strong> If the user must
          type negative numbers there, pass <code>{'inputMode="text"'}</code>.
        </li>
      </ul>

      <h4>Accessibility</h4>
      <ul>
        <li>
          <strong>The visible input is a plain text field</strong>, without{" "}
          <code>{'role="spinbutton"'}</code>. With this role, VoiceOver announces a wrong value, and
          its gestures change the text. The formatted number is the value of the field, and each
          step is <strong>announced</strong>.
        </li>
        <li>
          <strong>The label is a part of three names</strong>: the input ("Quantity") and the
          buttons ("Decrease Quantity" and "Increase Quantity"). Inside a Field, the{" "}
          <code>Field.Label</code> does the same. If you name the Input with an{" "}
          <code>aria-label</code> instead, the buttons have only their short names, so give them
          full ones, such as <code>{'aria-label="Increase quantity"'}</code>.
        </li>
        <li>
          <strong>In tests, find the input by its role and exact name.</strong> In Testing Library,
          use <code>{'getByRole("textbox", { name: "Quantity" })'}</code>. In Playwright, add{" "}
          <code>exact: true</code>. A query by label (<code>getByLabelText</code> or{" "}
          <code>getByLabel</code>) finds the input and both buttons.
        </li>
        <li>
          <strong>Steps are announced</strong> with the formatted number, such as{" "}
          <code>{'"1,50 €"'}</code> or <code>{'"50%"'}</code>. To change the text, pass{" "}
          <code>announce</code> to the Root.
        </li>
        <li>
          <strong>
            There is no <code>aria-roledescription</code>
          </strong>
          , because it would replace "edit text", which tells the user that they can type.
        </li>
        <li>
          <strong>The hidden input is hidden from assistive technology too.</strong> When the
          browser finds an error, the visible input gets the focus and the message.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "A step has `fsui-number-field` and `fsui-number-field-change`. A commit has `fsui-number-field` and `fsui-number-field-commit`. There is no `transition` prop. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Typing is urgent, and the typed number is committed on blur and on Enter. The input shows the new number while a button is held or an action runs.\n\nThe Root, the Label and the Input have `data-pending` while a `valueChangeAction` or a `valueCommitAction` runs, and so does the button that started it."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={"None. A NumberField has no content that can suspend."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The browser resets the hidden input with the form. Both actions are then called once with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The user can type before hydration, but the buttons do nothing yet. At hydration, a typed number is kept, and both actions are called once with `reason: "platform"`. A form that is submitted earlier has the default value. For a number field without JavaScript, see [Plain HTML](#plain-html).'
        }
      >
        <h4 id="plain-html">Plain HTML</h4>
        <p>
          For a number field that works without JavaScript, use a native number input. A Server
          Component can render it:
        </p>
        <CodeBlock>{`// A Server Component: no import from @funstack/ui.
<label>
  Quantity
  <input type="number" name="quantity" min={1} max={99} step={1} defaultValue={cart.quantity} />
</label>`}</CodeBlock>
        <p>
          The browser steps the number with the arrow keys, validates <code>min</code>,{" "}
          <code>max</code> and <code>step</code>, and submits it. Compared with a NumberField, you
          do not get:
        </p>
        <ul>
          <li>
            A format, such as a currency or a percentage, and numbers typed as in the user's
            language.
          </li>
          <li>Buttons that repeat while they are held, and the announcement of each step.</li>
          <li>
            Actions, so there is no save with <code>data-pending</code> and rollback.
          </li>
          <li>
            Data attributes and the integration with <a href="#inside-a-field">Field</a>.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <ul>
        <li>
          <strong>The form submits a plain number</strong> (<code>quantity=12</code> or{" "}
          <code>price=12.5</code>), never the formatted text. An empty field submits{" "}
          <code>{'""'}</code>, and a disabled one nothing.
        </li>
        <li>
          <strong>The form submits the number that the field shows, or it is not submitted.</strong>{" "}
          This is also true while the user is typing, for example when Ctrl+S or an autosave calls{" "}
          <code>requestSubmit()</code>. The actions are then called as after Enter, but the text
          stays as it was typed until the user leaves the field. A text that is not a number blocks
          the form. Do not save at every key: on the way to <code>123</code>, this saves{" "}
          <code>1</code> and <code>12</code>.
        </li>
        <li>
          <strong>A number that the browser fills in</strong> while the user is not in the field is
          committed at once.
        </li>
        <li>
          <strong>A form reset</strong> puts the number back and drops typed text. An uncontrolled
          field returns to the latest <code>defaultValue</code>. For a controlled one, the actions
          receive the <code>value</code> that it had when it mounted. Both actions are called once
          with <code>{'reason: "platform"'}</code>.
        </li>
        <li>
          <strong>A number typed before hydration</strong> is kept. It is read in the locale of the
          server, which the user saw. If the field still has the focus at hydration, the number is
          committed when the user leaves the field or presses Enter.
        </li>
        <li>
          <strong>
            An <code>onChange</code> on the form
          </strong>{" "}
          is called only for typing, not for steps.
        </li>
      </ul>

      <h3 id="recipes">Recipes</h3>
      <h4 id="inside-a-field">Inside a Field</h4>
      <Example file="NumberFieldField.tsx" css="number-field.css">
        <NumberFieldField />
      </Example>
      <ul>
        <li>
          <strong>
            The visible input takes the place of <code>Field.Control</code>.
          </strong>{" "}
          The label, the description and the error of the Field belong to it, and it gets the focus
          when a submit is blocked. The <code>Field.Label</code> is also a part of the{" "}
          <a href="#keyboard-and-aria">names of the buttons</a>.
        </li>
        <li>
          <strong>The validity comes from the hidden input.</strong> In the function{" "}
          <code>children</code> of a <code>Field.Error</code>, you can use{" "}
          <code>validity.stepMismatch</code>, <code>rangeUnderflow</code>,{" "}
          <code>rangeOverflow</code> and <code>valueMissing</code>.
        </li>
        <li>
          <strong>
            <code>validate</code> receives the committed number
          </strong>{" "}
          as a string, never a text that the user is still typing. <code>Number(value)</code> is
          therefore safe.
        </li>
        <li>
          <strong>A step or a typed commit counts as an edit</strong>: <code>validate</code> runs,
          and a server error goes away. After a rollback or a form reset, only <code>validate</code>{" "}
          runs.
        </li>
        <li>
          <strong>
            The <a href="/concepts/action-props#form-channel">two pending states</a> are separate.
          </strong>{" "}
          The NumberField has <code>data-pending</code> for its own save, and the parts of the Field
          have it for the submission of the form.
        </li>
      </ul>
      <CodeBlock>{`// A Server Function as the save, straight from a Server Component:
<NumberField.Root defaultValue={line.quantity} min={1} locale="en-US" valueCommitAction={saveQuantity}>…</NumberField.Root>`}</CodeBlock>
    </DocPage>
  );
}
