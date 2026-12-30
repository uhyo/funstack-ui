import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { OTPFieldAutoSubmit } from "../examples/OTPFieldAutoSubmit.js";
import { OTPFieldVerify } from "../examples/OTPFieldVerify.js";
import { functionProps, renderProp, stylingProps } from "./shared-props.js";

export function OTPFieldPage() {
  return (
    <DocPage
      title="OTPField"
      description="A field for a one-time code: one input with autocomplete one-time-code drawn as a row of boxes, a filter that drops characters that do not belong to a code, and a completeAction that runs when the code is complete, with data-pending."
    >
      <p className="page-intro">
        An OTPField is a field for a short code that the user received elsewhere, such as a code
        from an SMS or an email, or the six digits of an authenticator app. It looks like a row of
        boxes, but it is <strong>one text input</strong> with{" "}
        <code>{'autocomplete="one-time-code"'}</code>. Typing, paste, the SMS suggestion of the
        keyboard and password managers therefore work as in any input.
      </p>
      <p>
        The library draws the boxes and drops characters that do not belong to a code. When the code
        is complete, it calls <code>completeAction</code> in a transition, with{" "}
        <code>data-pending</code>.
      </p>

      <Example file="OTPFieldVerify.tsx" css="otp-field.css">
        <OTPFieldVerify />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { OTPField } from "@funstack/ui/otp-field";
import { Separator } from "@funstack/ui/separator";

<label htmlFor="code">Verification code</label>
<OTPField.Root length={6} completeAction={verifyCode}>  {/* div, position: relative */}
  <OTPField.Input id="code" />                       {/* input autocomplete=one-time-code, covers the Root */}
  <OTPField.Slot index={0} />                        {/* span aria-hidden: one character */}
  <OTPField.Slot index={1} />
  <OTPField.Slot index={2} />
  <Separator decorative orientation="vertical" />
  <OTPField.Slot index={3} />
  <OTPField.Slot index={4} />
  <OTPField.Slot index={5} />
</OTPField.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>The Input is the field.</strong> It covers the whole Root, with transparent text,
          so a click anywhere focuses it. It is the only element that takes the focus, and the only
          one that assistive technology sees.
        </li>
        <li>
          <strong>The Slots are only drawings.</strong> Each shows the character at its{" "}
          <code>index</code>, and is <code>aria-hidden</code>. To group them, put your own elements
          between them. A missing or repeated index logs a warning in development.
        </li>
        <li>
          <strong>
            There is no <code>Label</code> part.
          </strong>{" "}
          Name the Input with a <code>{"<label for>"}</code>, a <code>Field.Label</code> or an{" "}
          <code>aria-label</code>. Without a name, a warning is logged in development.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Two callbacks: every change, and the complete code</h4>
      <Table
        head={["", "onValueChange", "completeAction"]}
        rows={[
          [
            "Called",
            'For every change of the text by the user (`"activate"`). Also for a form reset, a text typed before hydration, and a code from WebOTP (`"platform"`).',
            "Each time an edit or WebOTP completes the code. `onValueChange` is called first.",
          ],
          [
            "Kind",
            "A [handler](/concepts/action-details#on-handler), called synchronously, outside any transition. To control the text, set your state in it.",
            "An action, which runs in a transition and is awaited.",
          ],
          [
            "Pending",
            "Never.",
            "The Root and the Input have `data-pending` until every call has settled. The user can still edit.",
          ],
          [
            "Errors",
            "An error goes to `reportError`. The text stays.",
            "An error goes to the [ActionErrorProvider](/concepts/action-errors). A wrong code is not an error, so resolve and show a message.",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>
            <code>completeAction</code> runs for every complete code.
          </strong>{" "}
          It also runs for a second code while the first is being checked, and for the same code
          pasted again. If your action must not act on an old code, compare the code with the
          current text after the <code>await</code>, as the example does.
        </li>
        <li>
          <strong>It does not run</strong> when the field mounts, for a text typed or restored
          before hydration, for a controlled <code>value</code> that you change, for a form reset,
          or while the field is <code>disabled</code> or <code>readOnly</code>.
        </li>
        <li>
          <strong>To clear the field after a wrong code</strong>, control the text, and call{" "}
          <code>{'setCode("")'}</code> in the action after its <code>await</code>.
        </li>
        <li>
          <strong>If the check itself fails</strong>, the complete code stays. See{" "}
          <a href="#retry">Trying again after a failed check</a>.
        </li>
      </ul>

      <h4>Which characters are kept</h4>
      <p>The browser makes every edit. The library then removes what does not belong to a code:</p>
      <ul>
        <li>
          <strong>
            Characters outside <code>charset</code> are dropped.
          </strong>{" "}
          A pasted <code>123 456</code> or <code>123-456</code> becomes <code>123456</code>. With{" "}
          <code>{'"numeric"'}</code>, full-width digits from a Japanese or Chinese IME are
          converted. Upper and lower case stay as typed.
        </li>
        <li>
          <strong>A full code replaces everything.</strong> If the user pastes six digits into a
          field that is half full, the field has the pasted code.
        </li>
        <li>
          <strong>Typing over a filled box replaces its character</strong> and moves on. At the end
          of a complete code, a character replaces the last one. A selected range is replaced.
        </li>
        <li>
          <strong>A dropped character changes nothing</strong>, not even a selection.
        </li>
        <li>
          <strong>
            There is no <code>maxlength</code>
          </strong>
          , because it would cut a pasted <code>123 456</code> to <code>123 45</code>. The library
          limits the length itself, and without JavaScript the <code>pattern</code> checks it.
        </li>
        <li>
          <strong>During the input of an IME</strong>, the Slots already show the filtered text, and
          the input is corrected when the user has finished.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>OTPField.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "length",
            type: "number",
            description:
              "Required. The number of characters in a complete code. Must be a positive whole number. Otherwise, a warning is logged in development.",
          },
          {
            name: "charset",
            type: '"numeric" | "alphanumeric" | "alphabetic"',
            default: '"numeric"',
            description:
              "The characters that are kept: ASCII digits, letters and digits, or letters. It also sets the `inputmode` (`numeric` or `text`) and the `pattern` of the Input (such as `[0-9]{6}`).",
          },
          {
            name: "value",
            type: "string",
            description:
              "Controlled text. Update it in `onValueChange` with every change. It cannot block an edit. A value with characters that the field does not accept is shown without them, and logs a warning in development.",
          },
          {
            name: "defaultValue",
            type: "string",
            default: '""',
            description:
              "Initial text in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "onValueChange",
            type: "UrgentChangeHandler<string, OTPFieldValueChangeDetails>",
            description:
              "A [handler](/concepts/action-details#on-handler), not an action. Called synchronously, outside any transition, on every change of the text. Not awaited. Called before `completeAction`.",
          },
          {
            name: "completeAction",
            type: "Action<[value: string, details: OTPFieldCompleteDetails & Rejectable]>",
            description:
              "Called when an edit has completed the code. Runs in a transition and is awaited, with `data-pending`. Not called with a code that the `validate` of a Field rejects: the code stays, and the Field shows the error. If the code becomes valid without an edit, it is called then. May be a Server Function.",
          },
          {
            name: "submitOnComplete",
            type: "boolean",
            default: "false",
            description:
              "Submits the form of the Input when an edit has completed the code, right after the call of `completeAction`. Tell the user about it ([Auto-submit](#auto-submit)). A corrected code is submitted too, also while the first one is being checked.",
          },
          {
            name: "name, form",
            type: "string",
            description:
              "Native, on the Input. The form submits the text. Inside a `Field.Root`, the default `name` is the Field's.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "Native, on the Input. The `required` of the enclosing Field has the same effect.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled` on the Input. No callback is called for the user, and the field is not submitted. The `disabled` of the enclosing `Field.Root` has the same effect.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "Native `readonly` on the Input. The user cannot edit, but can focus the field, and the code is submitted. Renders `data-readonly` on the Root and the Input. The `readOnly` of the enclosing `Field.Root` has the same effect. A text that the browser restored on a reload is replaced by the value.",
          },
          {
            name: "dir",
            type: "string",
            default: '"ltr"',
            description:
              "Native. The default is `ltr` also in a right-to-left page, because a code is read from left to right in every language. You can also set it on a `render` element. See [Right-to-left pages](#right-to-left-pages).",
          },
          {
            name: "experimental_webOTP",
            type: "boolean",
            default: "false",
            description:
              "Asks the browser for the code from an SMS while the Input is mounted ([WebOTP](#webotp)). Works in Chromium and Safari, and does nothing in Firefox.",
          },
          ...functionProps("OTPFieldState", "The parts. The function form receives the state."),
          renderProp("div", "OTPFieldState"),
        ]}
      />
      <PartFacts
        state={
          "`OTPFieldState` (also exported as `OTPFieldRootState` and `OTPFieldInputState`) is `{ value, length, complete, pending, disabled, readOnly, invalid, required }`. `complete` is `true` when the text has `length` characters. `pending` is `true` while a `completeAction` runs. `invalid` is `true` while the enclosing Field shows an error, and always `false` outside a Field. `required` is the prop or the Field's."
        }
        owned={
          "`data-complete`, `data-pending`, `data-disabled`, `data-readonly`, and `data-invalid` inside a Field. The style has `position: relative` unless you set another position."
        }
        note={
          'The details of `onValueChange` are `{ reason, event }`. `reason` is `"activate"` for an edit. It is `"platform"` for a form reset, a text typed before hydration and a code from WebOTP. The last two have no `event`. The details of `completeAction` have the same shape. A Server Function receives the details without `event`.'
        }
      />

      <h4>
        <code>OTPField.Input</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "autoComplete, inputMode, autoCapitalize, autoCorrect, spellCheck",
            type: "string, string, string, string, boolean",
            default: '"one-time-code", from charset, "off", "off", false',
            description:
              'Defaults that you can replace. For a PIN that is not a one-time code, pass `autoComplete="off"`.',
          },
          ...stylingProps("OTPFieldState"),
          renderProp("input", "OTPFieldState"),
        ]}
      />
      <PartFacts
        state={"`OTPFieldState`."}
        owned={
          "`type`, `value`, `pattern`, `name`, `form`, `required`, `disabled`, `readOnly`, `onChange`, the inline style that puts the Input over the Root and makes its text transparent, `data-complete`, `data-pending`, `data-disabled`, `data-readonly`. Inside a Field also `id`, `aria-describedby` (merged with yours), `aria-invalid` and `data-invalid`."
        }
        note={
          "Other input props pass through, such as `aria-label` and `autoFocus`. The browser adds a `title` to its message for a partial code. The focus ring of the Input is around the whole field unless you change it."
        }
      />

      <h4>
        <code>OTPField.Slot</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "index",
            type: "number",
            description: "Required. The position of the character that this slot shows, from 0.",
          },
          ...functionProps(
            "OTPFieldSlotState",
            "The default is the character, or nothing. Use a function to draw a placeholder, a dot or a caret.",
          ),
          renderProp("span", "OTPFieldSlotState"),
        ]}
      />
      <PartFacts
        state={
          "`OTPFieldSlotState` is `OTPFieldState` with `{ index, char, filled, active }` added. `char` is the character at `index`, or `null`. `active` is `true` while the input has the focus and the caret or a part of the selection is here."
        }
        owned={
          "`aria-hidden`, `data-index`, `data-filled`, `data-active`, and `pointer-events: none` in the inline style."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-complete`", "Root, Input", "The text has `length` characters."],
          ["`data-pending`", "Root, Input", "A `completeAction` is running."],
          ["`data-disabled`", "Root, Input", "Disabled (own prop or the Field's)."],
          ["`data-readonly`", "Root, Input", "Read-only (own prop or the Field's)."],
          ["`data-invalid`", "Root, Input", "Inside a Field that shows an error."],
          ["`data-index`", "Slot", "The slot's `index`."],
          ["`data-filled`", "Slot", "A character is at this position."],
          [
            "`data-active`",
            "Slot",
            "The input has the focus, and the caret or a part of the selection is here. At the end of a complete code, this is the last slot.",
          ],
          [
            "`:focus-visible`, `:user-invalid`, `:disabled`",
            "Input",
            "The platform's own states (`.root:has(:focus-visible)`).",
          ],
        ]}
      />
      <CodeBlock language="css">{`.otp { display: inline-flex; gap: .5rem; }
.otp-input { border-radius: .5rem; font-size: 1rem; }          /* 16px or more: no zoom on focus in iOS */
.otp-input::selection { background: transparent; }
.otp-slot { display: grid; place-items: center; inline-size: 2.5rem; block-size: 3rem;
            border: 1px solid var(--line); border-radius: .5rem; font: 600 1.25rem / 1 var(--mono); }
.otp-slot[data-active] { border-color: var(--accent); }
.otp-slot[data-active]:not([data-filled])::after {             /* the drawn caret */
  content: ""; inline-size: 1px; block-size: 1.25em; background: currentColor;
  animation: otp-caret 1s steps(1) infinite;
}
@keyframes otp-caret { 50% { opacity: 0; } }
.otp[data-pending] .otp-slot { opacity: .6; }
.otp[data-invalid] .otp-slot { border-color: var(--danger); }
.otp-slot:not([data-filled])::before { content: "·"; color: var(--muted); }   /* placeholder */
@media (prefers-reduced-motion: reduce) { .otp-slot::after { animation: none; } }`}</CodeBlock>
      <ul>
        <li>
          You can dim, position or animate the Slots freely. They never take a click away from the
          Input.
        </li>
        <li>
          If you move the focus ring from the Input to the active Slot, keep one visible:{" "}
          <code>.otp:has(.otp-input:focus-visible) .otp-slot[data-active]</code>.
        </li>
        <li>
          With forced colors, the Slots use the system colors, and the text of the Input stays
          transparent.
        </li>
      </ul>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "A character of `charset`",
            "Inserted, or replaces the character at the caret. Other characters are dropped.",
          ],
          [
            "Backspace / Delete",
            "Deletes the character before or after the caret, and the rest moves up.",
          ],
          [
            "ArrowLeft / ArrowRight / Home / End (with Shift: select)",
            "Native caret movement: one character is one slot.",
          ],
          ["Ctrl+A / Cmd+A (also C, X, V, Z)", "Native select all, copy, cut, paste and undo."],
          ["Enter", "Native implicit submission of the form."],
          ["Click", "Focuses the Input and puts the caret at the slot under the pointer."],
        ]}
      />
      <ul>
        <li>
          <strong>A screen reader sees one field</strong>, with one name and one value, and reads
          the typed characters as in any text field. The library adds no text of its own.
        </li>
        <li>
          <strong>Say how long the code is</strong> in the visible label or description, such as
          "the 6-digit code we sent to …". Otherwise a screen reader user learns it only when the
          form is rejected.
        </li>
        <li>
          <strong>The pending state is only visual</strong> (<code>data-pending</code>). Announce
          the result yourself, with a <code>Field.Error</code> in a Form, or with your own{" "}
          <code>{'role="status"'}</code> message as in the example.
        </li>
        <li>
          <strong>The browser's undo history is lost</strong> when the library or your code changes
          the text.
        </li>
      </ul>

      <h4 id="right-to-left-pages">Right-to-left pages</h4>
      <p>
        A one-time code is read from left to right in Arabic and Hebrew too.{" "}
        <code>OTPField.Root</code> therefore renders <code>{'dir="ltr"'}</code> unless you pass a{" "}
        <code>dir</code>. In a right-to-left page, Slot 0 stays the leftmost box, and ArrowLeft
        moves to the previous character.
      </p>
      <p>
        Logical CSS inside the Root, such as <code>margin-inline-start</code>, also works from left
        to right. The label, the description and the error message are outside the Root and follow
        the page.
      </p>
      <p>
        Pass <code>{'dir="rtl"'}</code> only for a code that is really read from right to left. Also
        see <a href="/concepts/direction-and-locales">Direction and locales</a>.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "Each call of `completeAction` has `fsui-otp-field` and `fsui-otp-field-complete`. Typing has no type. There is no `transition` prop. Use the types in a map on your own `<ViewTransition>`, for example around the next step of a sign-in."
        }
      >
        <CodeBlock language="css">{`::view-transition-old(.step):active-view-transition-type(fsui-otp-field-complete) { animation: slide-out-left .2s; }`}</CodeBlock>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Typing is urgent, and nothing is optimistic. The Root and the Input have `data-pending` while a `completeAction` runs, and the field is never disabled meanwhile."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={"None. An OTPField has no content that can suspend."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The browser edits the text and has the selection. The library filters the text, and the Slots show both.\n\nAfter a form reset, `onValueChange` is called with `reason: "platform"`, and `completeAction` is not called.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The server HTML has the input and the Slots with the default value. Typing, paste and autofill work before hydration, but **the typed text is not visible until then**.\n\nAt hydration, the text is filtered, and `onValueChange` is called with `reason: "platform"`. `completeAction` is not called, so the user submits with Enter or the button. A form that is submitted earlier has the text, which the browser checks with `pattern`.'
        }
      >
        <h4 id="without-javascript">Without JavaScript</h4>
        <p>
          Without JavaScript, the Slots stay empty. If your page must work without it, show the
          plain input instead. The styles need <code>!important</code>, because they replace inline
          styles:
        </p>
        <CodeBlock language="css">{`@media (scripting: none) {
  .otp-slot { display: none; }
  .otp-input { position: static !important; color: inherit !important; caret-color: auto !important;
               border: 1px solid var(--line) !important; padding: .5rem !important; }
}`}</CodeBlock>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <ul>
        <li>
          The Input submits its text under its <code>name</code>. A partial code blocks the submit
          through <code>pattern</code>. With <code>required</code>, an empty field blocks it too.
        </li>
        <li>
          <strong>A form reset</strong> puts the text back. An uncontrolled field returns to the
          latest <code>defaultValue</code>. For a controlled one, <code>onValueChange</code>{" "}
          receives the <code>value</code> that it had when it mounted.
        </li>
        <li>Enter submits the form.</li>
      </ul>

      <h3 id="recipes">Recipes</h3>
      <h4 id="retry">Trying again after a failed check</h4>
      <p>
        If <code>completeAction</code> throws, for example because the network is down, the user
        sees your error toast, and the complete code stays. It is sent again only after an edit.
        Show a button that sends the same code:
      </p>
      <CodeBlock>{`const [failed, setFailed] = useState<string | null>(null);

<OTPField.Root
  length={6}
  value={code}
  onValueChange={setCode}
  completeAction={async (entered) => {
    try {
      await check(entered);
    } catch (error) {
      setFailed(entered);
      throw error; // the ActionErrorProvider tells the user
    }
  }}
>
  …
</OTPField.Root>
{failed !== null && failed === code && (
  <Button action={() => check(code)}>Try again</Button>
)}`}</CodeBlock>
      <h4 id="focus-after">Focus when the field goes away</h4>
      <p>
        If other content replaces the field after a correct code, the focus is lost with the field.
        Move it to the new content, as in the first example on this page:
      </p>
      <CodeBlock>{`// Outside the component: a new function at each render would take the focus again.
const focusOnMount = (element: HTMLElement | null) => element?.focus();

if (verified) return <p tabIndex={-1} ref={focusOnMount}>Verified. Welcome back.</p>;`}</CodeBlock>
      <h4 id="auto-submit">Auto-submit inside a Form</h4>
      <Example file="OTPFieldAutoSubmit.tsx" css="otp-field.css">
        <OTPFieldAutoSubmit />
      </Example>
      <Callout kind="warning" title="Tell the user before the field (WCAG 3.2.2)">
        <p>
          With <code>submitOnComplete</code>, the page submits while the user is still typing. Say
          so before or at the field, for example "It is submitted when complete". Keep a submit
          button for users who want to check the code first, and for the page without JavaScript.
        </p>
        <p>
          A <code>completeAction</code> that navigates needs the same notice.
        </p>
      </Callout>
      <ul>
        <li>
          <strong>
            Inside a <code>Field.Root</code>
          </strong>
          , the Input takes the place of <code>Field.Control</code>. The label, the description and
          the error of the Field belong to it.
        </li>
        <li>
          <strong>The request is the form's here.</strong> <code>Form.Submit</code> and the parts of
          the Field have <code>data-pending</code>. A wrong code comes back in <code>errors</code>:
          the <code>Field.Error</code> shows it, and the focus moves to the Input. The next key
          removes it. Use <code>completeAction</code> for a field without a form.
        </li>
        <li>
          <strong>
            <code>validate</code> receives the filtered text.
          </strong>{" "}
          It also runs after a reset and after a change of a controlled <code>value</code>.
        </li>
      </ul>

      <h4 id="webotp">WebOTP</h4>
      <p>
        For most apps, <code>{'autocomplete="one-time-code"'}</code> is enough. iOS, Android
        keyboards and password managers use it to offer the code.
      </p>
      <p>
        WebOTP is a browser API for SMS codes. The page asks for the code of a message whose last
        line names its origin (<code>@example.com #123456</code>), and the browser asks the user for
        permission. Chromium and Safari have it, but Firefox does not. To use it, set{" "}
        <code>experimental_webOTP</code>.
      </p>
      <ul>
        <li>
          <strong>When the Input mounts</strong>, it asks for a code. A code with exactly{" "}
          <code>length</code> characters fills the field and completes it:{" "}
          <code>onValueChange</code> and <code>completeAction</code> are called with{" "}
          <code>{'reason: "platform"'}</code>, and <code>submitOnComplete</code> applies. Anything
          else is ignored, also when the user refuses.
        </li>
        <li>
          <strong>The Input asks only once.</strong> The request ends when the Input unmounts, when
          its form is submitted, and when the user completes the code by hand. A code that arrives
          later is ignored.
        </li>
      </ul>
      <CodeBlock>{`// A Server Function as the check, straight from a Server Component:
<OTPField.Root length={6} completeAction={verifyCode} experimental_webOTP>…</OTPField.Root>`}</CodeBlock>
    </DocPage>
  );
}
