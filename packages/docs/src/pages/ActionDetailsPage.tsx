import { CodeBlock } from "../components/CodeBlock.js";
import { Term } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";

export function ActionDetailsPage() {
  return (
    <DocPage
      title={"Action details and types"}
      description={
        "Reference for the arguments of an action: the signature, details.event, details.reason, details.kind and details.valid, on* handlers, your own union type as the type of a value, and the order of several values."
      }
    >
      <p className="page-intro">
        This page is the reference for what an action receives.{" "}
        <a href="/concepts/action-props">Actions</a> explains how to write one.
      </p>
      <h3>Signature</h3>
      <CodeBlock language="typescript">{`/** An action that changes a value. An action that runs a task receives only the details. */
type ChangeAction<T, Details extends ActionDetails = ActionDetails> =
  (next: T, details: Details & Rejectable) => unknown;

interface ActionDetails {
  /** The native DOM event that caused the action, or undefined. */
  readonly event: Event | undefined;
}

interface Rejectable {
  readonly reject: () => void;
}`}</CodeBlock>
      <p>
        The component awaits a promise that the action returns, and ignores any other result. You
        can therefore pass a function that returns data.
      </p>
      <p>
        <code>details</code> has <code>event</code>,{" "}
        <a href="/concepts/action-errors#reject">
          <code>reject()</code>
        </a>{" "}
        and the fields of the component, such as <code>reason</code>. If you write the action apart
        from the JSX, annotate its <code>details</code> as the component's details type and{" "}
        <code>Rejectable</code>, for example{" "}
        <code>{"SwitchCheckedChangeDetails & Rejectable"}</code>. The shared types come from{" "}
        <code>@funstack/ui/types</code>.
      </p>
      <p>
        <code>event</code> and <code>reject</code> are not own properties of the object, so that
        React can send it to a server. A copy such as <code>{"{ ...details }"}</code> does not have
        them. In a test, assert <code>details.event</code> directly.
      </p>
      <p>
        Do not pass the dispatch function of <code>useActionState</code> as an action prop. Call it
        in the action, inside <code>startTransition</code>.
      </p>
      <h3 id="reason">
        <code>details.reason</code>
      </h3>
      <p>
        <code>details.reason</code> says why the component changed:
      </p>
      <Table
        head={["reason", "Meaning"]}
        rows={[
          [
            '`"activate"`',
            "The user acted on a part of the component: a click, a key, a Close button, a submit.",
          ],
          [
            '`"platform"`',
            "The state changed in the browser, and the library saw no event of the user. For example, a form reset, find-in-page, a click before hydration, form state that the browser restored, or a script that calls `showPopover()`.",
          ],
          [
            '`"dismiss"`',
            "The component closed without a request from one of its parts: Escape, Android back, a click outside, another popup, or a script. The Close part of a Toast has this reason too.",
          ],
          ['`"timeout"`', "The `duration` of a [Toast](/components/toast) ran out."],
        ]}
      />
      <p>
        A <code>{'"platform"'}</code> change goes through the same action as a click. To count only
        what users do with a control, check the reason:
      </p>
      <CodeBlock>{`checkedChangeAction={async (next, { reason }) => {
  if (reason === "activate") track("newsletter", next);
  await save(next);
}}`}</CodeBlock>
      <p>
        When a popup opens, your own button with <code>popovertarget</code> or{" "}
        <code>commandfor</code> counts as <code>{'"activate"'}</code>, and a script as{" "}
        <code>{'"platform"'}</code>. A button inside the shadow tree of a custom element counts as{" "}
        <code>{'"platform"'}</code> if it uses <code>popovertarget</code>.
      </p>
      <h3 id="kind">
        <code>details.kind</code>
      </h3>
      <p>
        The <code>openChangeAction</code> of an overlay, such as a Dialog or a Menu, is the one
        action that is also called after a change has happened. Its <code>details.kind</code> tells
        the two calls apart:
      </p>
      <ul>
        <li>
          <code>{'"request"'}</code>: the component asks. It waits for the promise that your action
          returns.
        </li>
        <li>
          <code>{'"fact"'}</code>: the overlay has closed already, for example by Escape, and your
          action is told. Nothing waits.
        </li>
      </ul>
      <p>
        <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a> explains
        when each one happens.
      </p>
      <h3 id="valid">
        <code>details.valid</code>
      </h3>
      <p>
        <code>details.valid</code> says whether <code>next</code> passes validation: the native
        constraints of the control, and the <code>validate</code> of a{" "}
        <a href="/components/field">Field</a> around it. The change actions of form controls have
        it. They are called with an invalid value too, so an action that saves checks it:
      </p>
      <CodeBlock>{`<Select.Root
  required
  defaultValue={task.owner}
  valueChangeAction={async (next, details) => {
    if (!details.valid) return; // the control keeps the value, and nothing is saved
    await saveOwner(next);
  }}
>`}</CodeBlock>
      <p>
        To put the saved value back instead, write <code>return details.reject()</code>.
      </p>
      <h4 id="commit-valid">A commit action gets no invalid value from the user</h4>
      <p>
        <code>valueCommitAction</code> of a TextField, NumberField or Slider,{" "}
        <code>valueChangeAction</code> of a DateField or a DatePicker and{" "}
        <code>completeAction</code> of an OTPField are never called with an invalid value that the
        user entered.
      </p>
      <p>
        The refused value stays on screen. If it becomes valid later, for example because the user
        changed another field, the action is called then.
      </p>
      <p>
        <strong>A form reset is the exception</strong>, because the reset value comes from you. For
        example, a <code>required</code> field without a <code>defaultValue</code> becomes empty.
        The action is then called with <code>details.valid</code> <code>false</code>, so that your
        state follows. If the action saves, refuse the value there:
      </p>
      <CodeBlock>{`<TextField
  required
  value={title}
  valueCommitAction={async (next, details) => {
    if (!details.valid) return details.reject(); // a form reset: the saved title shows again
    await saveTitle(next);
    startTransition(() => setTitle(next));
  }}
/>`}</CodeBlock>
      <p>
        You need this only for a field in a form that can be reset. An OTPField does not call{" "}
        <code>completeAction</code> for a reset.
      </p>
      <h3 id="handlers">
        <code>on*</code> handlers
      </h3>
      <p>
        An{" "}
        <Term id="on-handler">
          <code>on*</code> handler
        </Term>{" "}
        is a callback for something that has already happened, such as{" "}
        <code>onInputValueChange</code> of a Combobox, <code>onMonthChange</code> of a Calendar or{" "}
        <code>onClose</code> of a toast. It follows other rules than an action:
      </p>
      <ul>
        <li>It is called in the event itself, and not in a transition.</li>
        <li>
          There is no pending state, and the change cannot be refused. Its <code>details</code> have
          no <code>reject</code>.
        </li>
        <li>
          It may return a promise. If the promise rejects, the error goes to{" "}
          <code>reportError</code>, not to the <code>ActionErrorProvider</code>.
        </li>
      </ul>
      <p>
        The text of a Combobox has a handler, because React must update a controlled input in the
        same event as the key press. Pass your setter: <code>{"onInputValueChange={setText}"}</code>
        .
      </p>
      <h3 id="typed-values">Typed values</h3>
      <p>
        A component whose value comes from its items accepts your own union type. <code>next</code>,{" "}
        <code>details.added</code> and <code>details.removed</code> then have that type, and you
        need no cast:
      </p>
      <CodeBlock>{`type Visibility = "public" | "team" | "private";
const [visibility, setVisibility] = useState<Visibility | null>("team");

<RadioGroup.Root value={visibility} valueChangeAction={setVisibility}>`}</CodeBlock>
      <p>The type comes from what you pass:</p>
      <Table
        head={["You write", "The type of the value"]}
        rows={[
          ["`value` or `defaultValue` with a variable of a declared type", "that type"],
          [
            '`defaultValue="team"`, `defaultValue={["a"]}` or `defaultValue={null}`',
            "`string`, because a literal does not narrow it",
          ],
          [
            "only an action with an annotated parameter, or a state setter",
            "the type of the parameter",
          ],
          ['`<RadioGroup.Root<Visibility> defaultValue="team">`', "`Visibility`"],
        ]}
      />
      <p>
        <code>next</code> includes <code>null</code> where the component can pass it: RadioGroup
        after a form reset, ToggleGroup and Accordion with <code>exclusive</code>, and Combobox.
        Allow <code>null</code> in your state, or handle it in the action. If you do not, the error
        to read is the one on the action, not the one on <code>value</code>.
      </p>
      <p>The types have limits:</p>
      <ul>
        <li>
          An item accepts any string. To check it, name the type:{" "}
          <code>{'<RadioGroup.Item<Visibility> value="team" />'}</code>.
        </li>
        <li>
          A Combobox with <code>allowCustomValue</code> needs <code>string</code>.
        </li>
        <li>
          Nothing is checked at runtime. A Server Function receives a string that you must validate.
        </li>
      </ul>
      <h3 id="several-values">Several values</h3>
      <p>
        A component with several values takes a <code>readonly V[]</code> and passes a new array to
        the action. The order of the array that you pass does not matter, and duplicates are
        ignored. The exception is a Slider with several thumbs, whose array has one number for each
        thumb.
      </p>
      <p>
        <code>details.added</code> and <code>details.removed</code> say what the user changed. Save{" "}
        <code>next</code> as a whole, or save the difference.
      </p>
      <p>The arrays that you receive have this order:</p>
      <ul>
        <li>
          <strong>Accordion, ToggleGroup and CheckboxGroup</strong>: the order of the items in the
          document.
        </li>
        <li>
          <strong>Listbox, Combobox, MultiSelect, Tree and Grid</strong>: the order of your{" "}
          <code>value</code>, and then the new values in the order in which the user picked them. A
          range is added in document order.
        </li>
      </ul>
    </DocPage>
  );
}
