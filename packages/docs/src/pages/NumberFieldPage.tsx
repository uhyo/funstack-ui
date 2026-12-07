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
        A number field: the user types in their locale's notation, steps with the keys or two
        buttons, and the form posts a machine number. The platform's{" "}
        <code>&lt;input type="number"&gt;</code> cannot be the visible control (it cannot format, it
        localises by the browser's language rather than the page's, and it is a text field to
        VoiceOver anyway), so <code>NumberField.Input</code> renders <strong>two inputs</strong>: a
        visible <code>type="text"</code> input the user edits, and right after it a visually hidden
        native <code>type="number"</code> input that carries <code>name</code>, <code>min</code> /{" "}
        <code>max</code> / <code>step</code> / <code>required</code>, the posted value, the form
        reset and the browser's own constraint messages. The library adds the asynchronous half: the
        typed text is urgent, a <strong>step</strong> is a transition, and each{" "}
        <strong>gesture</strong> is one commit with <code>data-pending</code> and a rollback if the
        save fails.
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
        A <strong>step</strong> is one value change; a <strong>commit</strong> here is the gesture's
        save through <code>valueCommitAction</code>, not React's{" "}
        <a href="/concepts/transitions#commit">render commit</a>.
      </p>
      <Table
        head={["", "valueChangeAction", "valueCommitAction"]}
        rows={[
          [
            "Called",
            'On every step: the parsed text at its commit, each key press, each tick of a held button, each wheel event, a form reset, text found at hydration, and the revert after a failed save (`reason: "dismiss"`, uncontrolled).',
            "Once per gesture: a typed text's blur or Enter, a held button's release, each key press, each wheel event, a form reset, text found at hydration.",
          ],
          [
            "Lane",
            "A transition of its own: a controlled parent's `setValue(next)` in the synchronous prefix renders interruptibly.",
            "The Root's commit transition, with `useOptimistic`.",
          ],
          [
            "Pending",
            "`data-pending` while a step is in flight. Without a `valueChangeAction` a step starts no transition.",
            "`data-pending` on the Root, the Input and the pressed button until the save settles.",
          ],
          [
            "Uncontrolled state",
            "Not written.",
            "Written when it resolves; reverts to the value before the gesture if it rejects.",
          ],
          [
            "Meant for",
            "Adopting the value in a controlled parent, a live total, cheap synchronous work.",
            "Saving: a Server Function, a fetch, `requestSubmit()`.",
          ],
        ]}
      />
      <Callout title="The save goes in valueCommitAction">
        <p>
          A held button steps every 60 ms, and an awaited action holds every transition in the app (
          <a href="/concepts/action-props#pending-actions-hold-transitions">Action props</a>). Keep{" "}
          <code>valueChangeAction</code> cheap and put the network call in{" "}
          <code>valueCommitAction</code>, which runs once per gesture. A typed value and a key press
          fire both, with the same value; only a held button separates them.
        </p>
      </Callout>
      <ul>
        <li>
          <strong>Typed text is committed on blur and on Enter, never per keystroke.</strong>{" "}
          <code>-</code>, <code>1,</code> and <code>12</code> on the way to <code>123</code> are not
          the number the user means. The draft is internal, urgent state: typing never waits for a
          transition. A step (a key, a button) parses an open draft first.
        </li>
        <li>
          Text that does not parse (<code>abc</code>, <code>1,5</code> in English) reverts to the
          committed value's text with no dispatch. An empty field commits <code>null</code>.
        </li>
        <li>
          The input shows the value the gesture reached while a button is held, a step waits for its
          commit, or anything is in flight, so it never snaps back between ticks. A controlled value
          that changes from outside shows at once, unless the user has a draft open: the draft wins
          until it is committed.
        </li>
        <li>
          A save that fails is the commit action's choice. <code>details.keepDraft()</code> keeps
          what the user entered: the text stays as an unsaved draft (<code>data-unsaved</code>),
          Enter tries again and Escape gives up (
          <a href="#a-refused-commit-that-keeps-the-draft">below</a>). <code>details.reject()</code>{" "}
          rolls the text and the hidden input back to the saved number, and a throw does the same
          through the nearest Error Boundary above the Root. A controlled parent that does not adopt
          gets the rollback too, as the example does. Tell the user with a toast as well.
        </li>
      </ul>

      <h4>Locales and formats</h4>
      <Example file="NumberFieldFormats.tsx" css="number-field.css">
        <NumberFieldFormats />
      </Example>
      <ul>
        <li>
          <code>format</code> is <code>Intl.NumberFormatOptions</code>: <code>style</code>{" "}
          <code>"decimal"</code> (default), <code>"percent"</code> (the value is a fraction,{" "}
          <code>0.25</code> shows <code>25%</code>; default <code>step</code> <code>0.01</code>),{" "}
          <code>"currency"</code> and <code>"unit"</code>, plus fraction digits, grouping, sign
          display and numbering system.
        </li>
        <li>
          <strong>
            Pass <code>locale</code>
          </strong>
          . The default is the runtime's locale (on the server and in the browser alike); a
          development warning fires when the page's <code>lang</code> disagrees and no{" "}
          <code>locale</code> was given. There is no locale provider:{" "}
          <a href="/concepts/direction-and-locales#locale">Direction and locales</a> shows how to
          pass your i18n library's locale once.
        </li>
        <li>
          The parser accepts what the formatter produces: the locale's decimal and group separators
          and digits (Arabic-Indic, Devanagari, full-width), the currency or unit in any spelling (
          <code>€</code>, <code>EUR</code>, <code>euros</code>), a leading or trailing minus, U+2212
          and accounting parentheses. <strong>Grouping is strict</strong>: a group separator must
          sit before the decimal separator and be followed by a whole group, so <code>1,5</code> in
          English is not 15 and <code>1.5</code> in German is not 15; the text reverts instead of
          silently becoming ten times larger.
        </li>
        <li>
          The committed value is <strong>rounded to what the text shows</strong> (the format's
          maximum fraction digits): <code>1.999</code> in a euro field commits <code>2</code> and
          shows <code>2,00 €</code>, so what the user sees is what the form posts. Stepped values
          are rounded the same way (a <code>step</code> finer than the format cannot post a digit
          the text hides). Set <code>maximumFractionDigits</code> higher for more precision.{" "}
          <code>notation: "compact"</code> cannot be parsed back and logs a development warning.
        </li>
      </ul>

      <h4>Constraints: not clamped, reported</h4>
      <p>
        Like a native number input, a <strong>typed</strong> value is neither clamped to{" "}
        <code>min</code> / <code>max</code> nor snapped to <code>step</code>: it stays as typed, the
        hidden input reports <code>rangeUnderflow</code>, <code>rangeOverflow</code> or{" "}
        <code>stepMismatch</code>, the browser's localised message is mirrored onto the visible
        input, and the form does not submit until it is fixed. <strong>Stepping</strong> does clamp
        and snap, with the HTML <code>stepUp()</code> rules: an off-grid value snaps in the
        direction of the step, the step base is <code>min</code> (else <code>0</code>; give{" "}
        <code>min</code> when the grid matters), and a button is <code>disabled</code> when its next
        step would change nothing (judged from the draft while one is open; an unreachable{" "}
        <code>max</code> stays unreachable: <code>0</code>–<code>5</code> by <code>2</code> stops at{" "}
        <code>4</code>). To clamp typed values, do it in a controlled parent's{" "}
        <code>valueChangeAction</code>. The actions are told: <code>details.valid</code> is{" "}
        <code>false</code> for such a value, so an action that must not save it returns early (
        <code>{"if (!details.valid) return;"}</code>; see{" "}
        <a href="/components/field#details-valid">details.valid</a>).
      </p>
      <p>
        <strong>An invalid typed value stays a draft</strong> (uncontrolled). Both actions are
        called with <code>valid: false</code> and <code>data-pending</code> shows, but nothing is
        written: the text stays as typed (not re-formatted), <code>state.value</code> is still the
        saved number, and the hidden input holds the typed number for as long as the draft is kept,
        so the mirrored message, <code>:user-invalid</code>, a Field's error and a form submission
        all follow the text on screen. A second blur or Enter on the unchanged text calls nothing.
        Escape shows the saved number again; a step starts from the typed number and replaces it; a
        valid typed value commits normally; a form reset, <code>disabled</code> or{" "}
        <code>readOnly</code> drops it. A later save that fails rolls back to the{" "}
        <strong>saved</strong> number, never to the invalid one. If the commit action rejects the
        invalid commit itself (a throw, or <code>return details.reject()</code>), the draft is
        dropped and the saved number shows. <code>valueChangeAction</code> heard the typed number,
        so it always ends on the shown one: when the kept draft ends by Escape, by{" "}
        <code>disabled</code> / <code>readOnly</code>, by a form reset to the shown number or by
        that rejection, it hears one <code>"dismiss"</code> carrying the shown number; an edit sends
        none, and a step reports itself. Steps have no draft and are written as before. A form reset
        is written whatever its validity. Controlled, nothing of this applies: the draft is cleared
        and the parent decides. From the settle of that commit the Root and the Input carry{" "}
        <code>data-unsaved</code>.
      </p>
      <h4 id="a-refused-commit-that-keeps-the-draft">A refused commit that keeps the draft</h4>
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
        When the latest commit's action calls <code>details.keepDraft()</code> and the user has not
        started typing again, controlled or not: the gesture's text stays on screen as a draft
        (formatted, as it showed while the save ran: typed <code>12.0</code> comes back as{" "}
        <code>12</code>), <code>state.value</code> is the saved number and{" "}
        <code>state.unsaved</code> is <code>true</code>, so the Root and the Input lose{" "}
        <code>data-pending</code> and carry <code>data-unsaved</code>. The hidden input holds the
        draft's number, so a form posts it. Enter on the unchanged text tries again (one step and
        one commit); a blur dispatches nothing. A step uses the draft as its base. Escape, a form
        reset, <code>disabled</code> or <code>readOnly</code> end it, and{" "}
        <code>valueChangeAction</code>, which heard the draft's number and no <code>"dismiss"</code>{" "}
        at the refusal, then hears one <code>"dismiss"</code> with the shown number. A parent that
        adopts every step already holds the number, so the field is not <code>data-unsaved</code>{" "}
        there and shows no message. Inside a Field, <code>keepDraft(message)</code> makes the
        message the field's error until the next edit, step or commit, or the end of the draft, and
        only while the field is <code>data-unsaved</code>; it is not a constraint and the form still
        submits. Say it in a toast as well: the message is read when the user comes back, the toast
        tells them now.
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
              "Controlled value; `null` is empty, `undefined` uncontrolled. `NaN` / `Infinity` are treated as empty (development warning).",
          },
          {
            name: "defaultValue",
            type: "number | null",
            default: "null",
            description:
              "Initial value in uncontrolled mode; also the form-reset target (the latest value).",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<number | null, NumberFieldValueChangeDetails>",
            description:
              "Runs in the Root's step transition on every step. Awaited; `data-pending` meanwhile. Adopt the value here in a controlled parent. Not the place for a save. " +
              ACTION_WAITS,
          },
          {
            name: "valueCommitAction",
            type: "ChangeAction<number | null, NumberFieldValueCommitDetails>",
            description:
              "Runs in the Root's commit transition once per gesture. Awaited; the field keeps the gesture's value with `data-pending` until it settles. Uncontrolled, the value is committed when it resolves and reverts when it rejects. `details.keepDraft(message?)` keeps the gesture's text as an unsaved draft instead ([A refused commit that keeps the draft](#a-refused-commit-that-keeps-the-draft)); `details.reject()` reverts. May be a Server Function. " +
              ACTION_WAITS,
          },
          {
            name: "min, max",
            type: "number",
            description:
              "Native constraints on the hidden input, and the bounds of stepping. Home / End go to them when set.",
          },
          {
            name: "step",
            type: "number",
            default: '1 (0.01 for style "percent")',
            description: "Native `step` and the stepping grid from `min` (else 0).",
          },
          {
            name: "largeStep",
            type: "number",
            default: "10 × step",
            description: "PageUp / PageDown and Shift+Arrow.",
          },
          {
            name: "format",
            type: "Intl.NumberFormatOptions",
            description:
              "How the text is formatted and parsed: `decimal`, `percent`, `currency`, `unit`, fraction digits, grouping, sign display, numbering system.",
          },
          {
            name: "locale",
            type: "string | readonly string[]",
            default: "runtime locale",
            description:
              "BCP 47 tag(s) for formatting and parsing. Pass the page's `lang` (development warning when it disagrees and this is absent).",
          },
          {
            name: "stepOnWheel",
            type: "boolean",
            default: "false",
            description:
              "Step with the mouse wheel while the input is focused (a native non-passive listener; the page does not scroll then).",
          },
          {
            name: "name, form",
            type: "string",
            description:
              'On the hidden number input, which posts `String(value)` (`""` when empty). `name` defaults to the Field\'s.',
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Disables both inputs (not submitted) and the buttons. An ancestor `<fieldset disabled>` does the same (the buttons ignore the pointer too), but `data-disabled` and `state.disabled` stay this prop's. A click on a disabled control runs no `onClick`, a `render` element's included ([unavailable parts](/concepts/render#unavailable)).",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "Native `readonly` on both inputs, or the enclosing `Field.Root`'s: no stepping (keys and wheel inert), the buttons disabled, `data-readonly` on every part. The value is focusable and submitted, and the platform bars it from validation. Text the browser restored at hydration is put back, not committed.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description: "On the hidden input: an empty field is `valueMissing`. Or the Field's.",
          },
          {
            name: "announce",
            type: "(value: number | null, state: NumberFieldState) => string | null",
            default: "state.text",
            description:
              "What is announced after a key press, a wheel event, a click activation and a hold's release (not per tick, not for typed text). `null` announces nothing.",
          },
          ...functionProps("NumberFieldState", "The parts. The function form receives the state."),
          renderProp("div", "NumberFieldState"),
        ]}
      />
      <PartFacts
        state={
          "`NumberFieldState` (every part but the buttons; aliased as `NumberFieldRootState`, `NumberFieldInputState` and `NumberFieldLabelState`) is `{ value, text, pending, unsaved, disabled, readOnly, required, invalid }`; `value` is the shown value (the gesture's while one is open or in flight) and `text` the shown text (the draft while editing); `unsaved` is `true` while `text` is a draft a commit left unsaved (invalid, or `details.keepDraft()`; `data-unsaved` on the Root and the Input); `invalid` is `true` while the enclosing `Field.Root` shows an error (`data-invalid` on the Root and the Input), `false` outside a Field."
        }
        owned={
          '`role` (`"group"`), `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`, `data-invalid` (inside a Field). The group has no name of its own; your `aria-label` or `aria-labelledby` passes through.'
        }
        note={
          'Details are `{ reason, source, valid, event }`, typed `NumberFieldValueChangeDetails` for `valueChangeAction` and `NumberFieldValueCommitDetails` for `valueCommitAction` (never `"dismiss"`): `reason` is `"activate"`, `"platform"` (a form reset, text found at hydration) or `"dismiss"` (the revert after a failed save, steps only); `source` is a `NumberFieldSource` (`"input"`, `"increment"`, `"decrement"`, `"keyboard"`, `"wheel"`), or `null` on platform paths and the revert; `valid` is whether the field would be valid holding the value (`required`, `min`, `max`, `step` and the Field\'s `validate`: a typed `0` with `min={1}` is dispatched with `valid: false`; see [details.valid](/components/field#details-valid)); `event` is the DOM event, and `undefined` for the repeats of a held button, a hold that ended at its bound, hydration and the revert. There is no `transition` prop on any part; the dispatches carry the types `fsui-number-field` plus `fsui-number-field-change` (step) or `fsui-number-field-commit` (gesture) for your own boundaries.'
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
            description:
              'The hidden native `<input type="number">` rendered after the visible input (`ref` is the visible one).',
          },
          {
            name: "inputMode, autoComplete, autoCorrect, spellCheck",
            type: "string, string, string, boolean",
            default: '"numeric" or "decimal", "off", "off", false',
            description:
              '`inputMode` is `"decimal"` when fractions are allowed, else `"numeric"`. Defaults your own prop replaces.',
          },
          ...functionProps("NumberFieldState").filter((row) => row.name !== "children"),
          renderProp("input", "NumberFieldState"),
        ]}
      />
      <PartFacts
        state={"`NumberFieldState`."}
        owned={
          "on the visible input: `id`, `type` (`text`, or `search` / `tel` from a `render` element; a `number` element logs a warning), `value`, `disabled`, `readOnly`, `onChange`, `onKeyDown`, `onBlur`, `aria-invalid` and `aria-describedby` (inside a Field), `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`, `data-invalid`. `name`, `min`, `max`, `step`, `required` and `pattern` are not props: constraints live on the hidden input."
        }
        note={
          "`placeholder`, `aria-*`, `onFocus`, `onPaste`, `onCompositionStart` / `onCompositionEnd` and the rest pass through. A constraint on the visible input would make it invalid for a reason nobody reports. In development an Input with no accessible name (no `NumberField.Label`, `Field.Label`, `<label>`, `aria-label` or `aria-labelledby`) logs a warning."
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
              "Also disabled by the Root's `disabled` / `readOnly`, and when the next step would change nothing. Native `disabled` on a `<button>`; with a link or component `render`, `aria-disabled=\"true\"` instead, in all three cases. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
          },
          {
            name: "aria-label",
            type: "string",
            default: '"Increase" / "Decrease"',
            description:
              'The built-in English word. Your `aria-label` replaces the word and keeps the label: `aria-label="Erhöhen"` next to a "Menge" label gives "Erhöhen Menge". Pass the same text as `aria-label` to let a text child name the button.',
          },
          {
            name: "aria-labelledby",
            type: "string",
            default: '"<own id> <label id>"',
            description:
              'The button itself, then `NumberField.Label` (while one is mounted) and the Field\'s label (while a `Field.Label` is mounted), so the name is "Increase Quantity" (with both labels, both texts: "Increase Qty Quantity"). Not rendered outside a Field when no `NumberField.Label` is mounted. Before hydration only the Field\'s label is referenced (the server HTML references it whether or not a `Field.Label` is rendered; hydration drops it when none is); `NumberField.Label` joins at hydration. Yours replaces the whole and drops the default `aria-label`: for another word order, pass the full text as `aria-label` and `aria-labelledby` set to the button\'s own `id`.',
          },
          {
            name: "id",
            type: "string",
            default: "generated per button",
            description:
              "Yours replaces it and is used in the self-reference of `aria-labelledby`.",
          },
          ...functionProps("NumberFieldButtonState"),
          renderProp("button", "NumberFieldButtonState"),
        ]}
      />
      <PartFacts
        state={
          "`NumberFieldButtonState` is `{ pending, disabled, readOnly }` (`disabled` includes the Root's `readOnly`); `pending` is true while the latest step or commit came from this button and is in flight."
        }
        owned={
          '`type` (`"button"`, on a `<button>` only), `tabIndex` (`-1`), `aria-controls`, `disabled`, `aria-disabled` (link or component `render`), `onPointerDown`, `onClick`, `onContextMenu`, `data-pending`, `data-disabled`, `data-readonly`.'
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
          "Must stay a `<label>`: it names the visible input through `for`, and the Increment and Decrement buttons add its id to their `aria-labelledby`."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Root, Label, Input",
            "A step (with a `valueChangeAction`) or commit is in flight.",
          ],
          [
            "`data-pending`",
            "Increment / Decrement",
            "The latest step or commit came from this button and is in flight.",
          ],
          [
            "`data-unsaved`",
            "Root, Input",
            "The input shows a draft a commit left unsaved: the typed value was invalid, or `valueCommitAction` called `details.keepDraft()`. Stays while the user types on; leaves when the value is saved, reverted or dropped, and while a new commit is pending. Styling only: say it in words as well.",
          ],
          [
            "`data-disabled`",
            "every part",
            "Disabled (the buttons also at their bound and when read-only).",
          ],
          [
            "`data-readonly`",
            "every part",
            "The Root's `readOnly`, or the Field's. Unlike `:read-only`, it reaches the Root, the Label and the buttons.",
          ],
          ["`data-invalid`", "Root, Label, Input", "Inside a Field that shows an error."],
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
        The buttons' order is your markup's: an RTL page places <code>Decrement</code> first in
        source if it wants it at the inline start. Direction never changes the keys (ArrowUp /
        ArrowDown only) and the locale never sets the direction; see{" "}
        <a href="/concepts/direction-and-locales">Direction and locales</a>.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "ArrowUp / ArrowDown",
            "Input",
            "± step from the parsed draft or the shown value (empty counts as 0), snapped and clamped.",
          ],
          ["Shift+ArrowUp / Shift+ArrowDown / PageUp / PageDown", "Input", "± `largeStep`."],
          [
            "Home / End",
            "Input",
            "`min` / the largest step at or below `max`, only when that bound is set; otherwise the caret moves. Shift+Home / Shift+End always select text.",
          ],
          [
            "Enter",
            "Input",
            "Commits the draft. Not prevented: inside a form with a submit button the implicit submission follows and posts the committed value.",
          ],
          [
            "Escape",
            "Input",
            "With an edited draft (its text differs from the value's): the draft is dropped and the value's text shows again. Nothing is dispatched, and the key is consumed, so an enclosing Dialog or Popover stays open; the next Escape closes it. With no edited draft: not handled.",
          ],
          ["Any other key", "Input", "Text editing. Tab leaves the field and the blur commits."],
          [
            "Pointer press",
            "Increment / Decrement",
            "One step at once, then a repeat after 400 ms and every 60 ms while held; one commit at the release.",
          ],
          [
            "Wheel (`stepOnWheel`)",
            "Input",
            "One step per wheel event while the input is focused; unfocused, the page scrolls.",
          ],
        ]}
      />
      <ul>
        <li>
          Each key press, wheel event and click activation is its own gesture: a step and a commit.
          With a slow <code>valueCommitAction</code> a wheel flick is several commits; the latest
          wins.
        </li>
        <li>
          A press on a button is <code>preventDefault()</code>ed: focus stays where it was (the
          library never moves it), a touch opens no keyboard, and no text is selected. The buttons
          are not Tab stops (<code>tabindex="-1"</code>, as the APG asks); a click with no pointer
          (assistive technology) steps once.
        </li>
        <li>
          The iPhone's numeric keypads have no minus key; pass <code>inputMode="text"</code> when
          negatives must be typed there.
        </li>
      </ul>

      <h4>Accessibility</h4>
      <ul>
        <li>
          <strong>
            No <code>role="spinbutton"</code>.
          </strong>{" "}
          On a text input VoiceOver announces the wrong value for a spinbutton and its gestures
          rewrite the text, so the visible input is a plain textbox (as in React Aria and Base UI).
          The formatted text is its value, the buttons' names say what they change, and each step is{" "}
          <strong>announced</strong>.
        </li>
        <li>
          <strong>The label is part of three names</strong>: the visible input's ("Quantity") and
          the buttons' ("Decrease Quantity", "Increase Quantity", through{" "}
          <code>aria-labelledby</code> pointing at the button itself and then the label, as React
          Aria does). Inside a Field, <code>Field.Label</code> plays the label's part. The Root
          group has no name, so the label is read once on entering the field, and browse mode still
          tells a screen-reader user what each button changes. Without any label (an Input named by{" "}
          <code>aria-label</code>), the buttons keep the short names; pass full ones (
          <code>aria-label="Increase quantity"</code>). In tests, find the input by role and exact
          name: Testing Library's <code>{'getByRole("textbox", { name: "Quantity" })'}</code>, or
          Playwright's <code>{'getByRole("textbox", { name: "Quantity", exact: true })'}</code>{" "}
          (Playwright matches names by substring otherwise). A query by label (Testing Library's{" "}
          <code>getByLabelText</code>, Playwright's <code>getByLabel</code>) finds the input and
          both buttons.
        </li>
        <li>
          <strong>Announcements</strong> go through <code>ariaNotify()</code> on the input (every
          supported browser has it; no live region is rendered). The default is the formatted text (
          <code>"2"</code>, <code>"1,50 €"</code>, <code>"50%"</code>); override with{" "}
          <code>announce</code>.
        </li>
        <li>
          <strong>
            No <code>aria-roledescription</code>
          </strong>
          : it would replace "edit text", the cue that the field takes typing. Pass one through{" "}
          <code>NumberField.Input</code> if you want it.
        </li>
        <li>
          The hidden number input is <code>aria-hidden</code> and unfocusable; its{" "}
          <code>invalid</code> event is always cancelled, so the browser reports on (and focuses)
          the visible input, which mirrors its <code>validationMessage</code>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "A step: `fsui-number-field` plus `fsui-number-field-change`. A gesture's save (`valueCommitAction`): `fsui-number-field` plus `fsui-number-field-commit`. No part takes a `transition` prop; use the types in your own boundaries."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Typed text is an internal urgent draft, committed on blur and Enter. The input shows the value the gesture reached while a button is held, a step waits for its commit, or anything is in flight. `data-pending` is on the Root, Label and Input while a step (with a `valueChangeAction`) or commit is in flight, and on the Increment or Decrement button it came from."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={"Nothing specific: the NumberField renders no content region."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The hidden input's form reset is the browser's; the library then dispatches one step and one commit with `reason: \"platform\"`."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The text can be typed; at hydration a parsable change is adopted with one `"platform"` step and commit. A form submitted before hydration posts the default value; the buttons do nothing yet. For a number field that needs no JavaScript, see [Plain HTML](#plain-html).'
        }
      >
        <h4 id="plain-html">Plain HTML</h4>
        <p>
          A native number input is the JS-free number field. A Server Component can render it with
          no library code, and it works before hydration and without it:
        </p>
        <CodeBlock>{`// A Server Component: no import from @funstack/ui.
<label>
  Quantity
  <input type="number" name="quantity" min={1} max={99} step={1} defaultValue={cart.quantity} />
</label>`}</CodeBlock>
        <p>
          The browser steps it with ArrowUp / ArrowDown, validates <code>min</code>,{" "}
          <code>max</code> and <code>step</code> (<code>:user-invalid</code>) and posts the number.
          Compared with <code>NumberField</code>, it gives up what the component is for: no{" "}
          <code>format</code> (currency, percent, units, grouping), no parsing of the user's locale,
          no Increment / Decrement parts with press-and-hold, and no announcement of each step. It
          also has no <code>valueChangeAction</code> / <code>valueCommitAction</code> (no single
          save per gesture with rollback, no <code>data-pending</code>), no data attributes, and no{" "}
          <a href="#inside-a-field">Field</a> integration.
        </p>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <ul>
        <li>
          The hidden input posts <code>String(value)</code> (<code>quantity=12</code>,{" "}
          <code>price=12.5</code>), <code>""</code> when empty, nothing when disabled; the text is
          never posted.
        </li>
        <li>
          <strong>Form reset</strong> is the platform's for the hidden input (its{" "}
          <code>defaultValue</code> is the reset target: the latest <code>defaultValue</code>{" "}
          uncontrolled, the mount-time value controlled); the library then dispatches one step and
          one commit with <code>reason: "platform"</code> and clears an open draft.
        </li>
        <li>
          <strong>Before hydration</strong> the text can be typed; at hydration a parsable change is
          adopted with one <code>"platform"</code> step and commit (or kept as the draft while the
          input is still focused). A form submitted before hydration posts the default value; the
          buttons do nothing yet. For a number field that needs no JavaScript at all, see{" "}
          <a href="#plain-html">Plain HTML</a>.
        </li>
        <li>
          A step writes the hidden input by script, so a <code>&lt;form onChange&gt;</code> listener
          hears typed edits only.
        </li>
      </ul>

      <h3 id="recipes">Recipes</h3>
      <h4 id="inside-a-field">Inside a Field</h4>
      <Example file="NumberFieldField.tsx" css="number-field.css">
        <NumberFieldField />
      </Example>
      <ul>
        <li>
          The visible input is the Field's control: it takes the Field's id (so{" "}
          <code>Field.Label</code>'s <code>for</code> names it), its description and error, and the
          focus of a blocked submission. <code>Field.Label</code> also completes the buttons' names
          (<a href="#keyboard-and-aria">"Increase Quantity"</a>).
        </li>
        <li>
          The validity is the <strong>hidden input's</strong>: <code>Field.Error</code>'s function{" "}
          <code>children</code> sees <code>validity.stepMismatch</code>, <code>rangeUnderflow</code>
          , <code>rangeOverflow</code> and <code>valueMissing</code>, and the Field writes{" "}
          <code>validate</code>'s message and server errors there, mirrored onto the visible input.
        </li>
        <li>
          <code>name</code> and <code>required</code> go to the hidden input, <code>disabled</code>{" "}
          to both inputs and the buttons. <code>validate</code> receives <code>String(number)</code>{" "}
          (the committed value, not the draft), so <code>Number(value)</code> is safe.
        </li>
        <li>
          A step or a typed commit counts as an edit (it re-runs <code>validate</code> and dismisses
          a server error); a rollback or a form reset re-runs <code>validate</code> only.
        </li>
        <li>
          The <a href="/concepts/action-props#form-channel">two channels</a> stay separate: the
          field's own save is its <code>data-pending</code>, the form's submission is the Field's.
        </li>
      </ul>
      <CodeBlock>{`// A Server Function as the save, straight from a Server Component:
<NumberField.Root defaultValue={line.quantity} min={1} locale="en-US" valueCommitAction={saveQuantity}>…</NumberField.Root>`}</CodeBlock>
    </DocPage>
  );
}
