import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { FieldAddress } from "../examples/FieldAddress.js";
import { FieldChat } from "../examples/FieldChat.js";
import { FieldControls } from "../examples/FieldControls.js";
import { FieldNewTask } from "../examples/FieldNewTask.js";
import { FieldSignUp } from "../examples/FieldSignUp.js";
import { functionProps, renderProp, stylingProps } from "./shared-props.js";

export function FieldPage() {
  return (
    <DocPage
      title="Field and Form"
      description="Labelled, described, validated form fields on top of native constraint validation and :user-invalid, and a Form that runs its action in a transition, routes server errors to fields and resets only on success."
    >
      <p className="page-intro">
        <code>Field</code> connects a label, a description and an error message to a form control.{" "}
        <code>Form</code> runs the action of a form and shows the errors that it returns.
      </p>
      <p>
        The browser validates. You write <code>required</code>, <code>type</code>,{" "}
        <code>pattern</code> or <code>minLength</code>, and the browser decides whether a value is
        valid and gives you a message in the user's language. An error shows when the control
        matches <code>:user-invalid</code>, so not while the user types for the first time.
      </p>
      <p>The library adds what the browser does not do:</p>
      <ul>
        <li>
          It connects the parts for assistive technology, and shows the error in an element that you
          can style.
        </li>
        <li>It moves the focus to the first invalid field.</li>
        <li>
          It runs the submission in a transition, with <code>data-pending</code>.
        </li>
        <li>It shows an error from the server at its field, until the user edits the field.</li>
        <li>It resets the form only if the action returned no errors.</li>
      </ul>

      <Example file="FieldSignUp.tsx" css="field.css">
        <FieldSignUp />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";

<Form.Root action={signUp}>                                        {/* form */}
  <Form.Error />                                                   {/* div, only while there is an error */}
  <Field.Root name="email" required>                               {/* div */}
    <Field.Label>Email</Field.Label>                               {/* label[for] */}
    <Field.Control type="email" autoComplete="email" />            {/* input */}
    <Field.Description>We never share it.</Field.Description>     {/* p[id] */}
    <Field.Error />                                                {/* div[id], only while invalid */}
  </Field.Root>
  <Field.Root name="newsletter">
    <Field.Label>Newsletter</Field.Label>
    <Checkbox />                                                   {/* any FUNSTACK form control */}
  </Field.Root>
  <Form.Submit>Create account</Form.Submit>                         {/* button[type=submit] */}
</Form.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>
            <code>Field.Root</code> is a <code>{"<div>"}</code>.
          </strong>{" "}
          Its <code>name</code>, <code>required</code> and <code>disabled</code> apply to the
          control inside it.
        </li>
        <li>
          <strong>
            <code>Field.Control</code> is a native <code>{"<input>"}</code>
          </strong>
          , or a <code>{"<textarea>"}</code> or <code>{"<select>"}</code> with <code>render</code>.
          Every other input prop passes through. There is no part for an input, a textarea or a
          fieldset, because the native elements do the job: see <a href="#textarea">textarea</a> and{" "}
          <a href="#fieldset">fieldset</a>. Outside a <code>Field.Root</code>,{" "}
          <code>Field.Control</code> is a plain control (
          <a href="#field-control-alone">Field.Control on its own</a>).
        </li>
        <li>
          <strong>Every form control of FUNSTACK UI works in a Field</strong> without a{" "}
          <code>Field.Control</code>: Checkbox, Switch, RadioGroup, CheckboxGroup, Select, Combobox,
          MultiSelect, Slider, NumberField, DateField, DatePicker, TextField and OTPField. The{" "}
          <code>Field.Label</code> also names a group, such as a RadioGroup or a Slider with several
          thumbs. See <a href="#recipes">FUNSTACK controls in a Field</a>.
        </li>
        <li>
          <strong>
            <code>Field.Error</code> is rendered only while an error shows
          </strong>
          , so write it without a condition. Its text is the message of the browser, an error from
          the server, or what your function <code>children</code> returns. When it appears, it can
          move the content below it, and the user's click can miss a button: see{" "}
          <a href="#reserve-error-space">Reserve space for the error</a>.
        </li>
        <li>
          <strong>The control points only to parts that are mounted.</strong> You can render a part
          later, for example behind a condition or a <code>{"<Suspense>"}</code>, and the control
          then points to it too.
        </li>
        <li>
          <strong>
            <code>Form.Error</code> is for an error of the whole form
          </strong>
          , which is not about one field. Your action returns it as <code>error</code>, and the part
          is rendered only while there is one. See{" "}
          <a href="#form-level-errors">Form-level errors</a>.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>When an error is shown</h4>
      <p>
        A field shows an error in three cases: its control matches <code>:user-invalid</code>, the
        Form has a server error for it, or a save of its TextField or NumberField failed with{" "}
        <a href="#refusal-message">
          <code>details.keepDraft(message)</code>
        </a>
        .
      </p>
      <ul>
        <li>
          <strong>Not while the user types for the first time.</strong> The browser's{" "}
          <code>:user-invalid</code> matches after the user has changed the value and left the
          field, or after an attempt to submit. From then on, the error follows every key. A form
          reset removes it. You cannot change this with a prop.
        </li>
        <li>
          <strong>Not while a mouse button or a finger is down.</strong> An error that is due then
          appears or disappears after the release, so a button below the field does not move away
          from a click. You have nothing to do for this. Style <code>[data-invalid]</code>, because{" "}
          <code>:user-invalid</code> changes at once.
        </li>
        <li>
          <strong>After an attempt to submit</strong>, the first invalid control gets the focus, and
          a screen reader reads its description with the error. If it already has the focus, the
          message is announced. The message bubble of the browser does not show, except for a field
          without a <code>Field.Error</code>, and before hydration.
        </li>
        <li>
          <strong>
            <code>form.checkValidity()</code> shows nothing
          </strong>{" "}
          and does not move the focus, so your code can call it while the user types. A call of{" "}
          <code>reportValidity()</code> shows the bubble of the browser and moves the focus, as in a
          plain form. The exceptions are Listbox and MultiSelect: for them,{" "}
          <code>reportValidity()</code> returns <code>false</code> and shows nothing.
        </li>
        <li>
          <strong>
            In a form with <code>noValidate</code>
          </strong>
          , you can call <code>checkValidity()</code> in <code>onSubmit</code>. This is an attempt
          to submit, so the first invalid control gets the focus. Call it before the first{" "}
          <code>await</code>. After an <code>await</code>, the errors show too, but the focus does
          not move.
        </li>
        <li>
          <strong>An error appears at once, not in a transition</strong>, so that it is there when
          the focus moves to the field. Its content must therefore not suspend. To animate it, use
          CSS with <code>@starting-style</code>, because no part of the Field has a{" "}
          <code>transition</code> prop.
        </li>
      </ul>

      <h4 id="custom-rules">
        Custom rules: <code>validate</code>
      </h4>
      <CodeBlock>{`<Field.Root
  name="confirm"
  required
  validate={(value, formData) => (value === formData.get("password") ? null : "Passwords do not match.")}
>`}</CodeBlock>
      <p>
        <code>validate</code> receives the value of the field and the <code>FormData</code> of the
        whole form, and returns a message for an error. It must be synchronous. The message works
        like one of the browser: it blocks the submit, and shows at the same time as other errors.
      </p>
      <p>
        The value is the string that the field submits, <code>formData.get(name)</code>, so the
        Field needs a <code>name</code>:
      </p>
      <ul>
        <li>
          <strong>A NumberField or a Slider</strong> gives the number as a string, such as{" "}
          <code>"1234.5"</code>.
        </li>
        <li>
          <strong>A control with several values</strong>, such as a CheckboxGroup or a Slider with
          two thumbs, gives the first one. Read all of them with <code>formData.getAll(name)</code>.
        </li>
        <li>
          <strong>A range of dates</strong> gives both days in one string, and its Field has no{" "}
          <code>name</code>. See{" "}
          <a href="/components/date-field#range-in-a-field">A range in a Field</a>.
        </li>
        <li>
          <strong>A file input</strong> gives <code>""</code>. Read the files with{" "}
          <code>formData.getAll(name)</code>.
        </li>
        <li>
          <strong>An empty or disabled control</strong> gives <code>""</code>.
        </li>
        <li>
          <strong>Outside a form</strong>, the value is the same, and the <code>FormData</code> has
          only the entries of this field. A rule that compares two fields reads the other one from
          your state.
        </li>
      </ul>
      <p>
        It runs when anything in the form changes, so a rule can compare two fields. It also runs
        after a reset and when the function itself changes. An inline function changes with every
        render, so a rule that reads your state is always up to date. If the rule is expensive, wrap
        it in <code>useCallback</code>.
      </p>
      <p>
        <strong>
          At every submit, <code>validate</code> checks the values that are submitted
        </strong>
        , also a value that your own code has just changed. The function can run more than once for
        one submit, so it must be pure: it only reads its arguments and your state, changes nothing,
        and does not throw. If it throws, the error is reported and the form can be sent.
      </p>
      <p>
        A field with <code>validate</code> must be rendered from a Client Component, because it
        takes a function.
      </p>

      <h4 id="details-valid">Saving without a form</h4>
      <CodeBlock>{`<Field.Root name="title" required>
  <Field.Label>Title</Field.Label>
  <TextField defaultValue={task.title} valueCommitAction={saveTitle} />
  <Field.Error />
</Field.Root>`}</CodeBlock>
      <p>
        A control can save its value by itself, with an action. The Field's rules hold for it too:
        the rules of the browser, such as <code>required</code> and <code>min</code>, and the{" "}
        <code>validate</code> of the Field.
      </p>
      <ul>
        <li>
          <strong>TextField, NumberField, DateField, DatePicker, Slider and OTPField</strong> do not
          call the action that saves (<code>valueCommitAction</code>, <code>completeAction</code>,
          the <code>valueChangeAction</code> of a DateField or a DatePicker) with an invalid value
          of the user. The value stays on screen, and the Field shows its error at once, also after
          Enter. A screen reader reads the error if the focus stays in the control.
        </li>
        <li>
          <strong>The other controls</strong>, such as Checkbox and Select, call their action for an
          invalid value too. <code>details.valid</code> is then <code>false</code>, and an action
          that saves must check it: <code>if (!details.valid) return;</code>. An uncontrolled
          control keeps the value. For example, the user can clear a <code>required</code> checkbox.
          See <a href="/concepts/action-details#valid">details.valid</a>.
        </li>
        <li>
          <strong>After a form reset, every control holds the reset value</strong>, without an
          error. If the value is invalid, such as an empty <code>required</code> field, the action
          of every control but the OTPField's <code>completeAction</code> is called with{" "}
          <code>details.valid</code> <code>false</code>. An action that saves can{" "}
          <a href="/concepts/action-details#commit-valid">refuse it</a>.
        </li>
      </ul>

      <h4 id="refusal-message">
        A failed save with a message: <code>details.keepDraft(message)</code>
      </h4>
      <p>
        When a save of a <a href="/components/text-field#a-save-that-fails">TextField</a>,{" "}
        <a href="/components/number-field#a-refused-commit-that-keeps-the-draft">NumberField</a> or{" "}
        <a href="/components/date-field#a-save-that-fails">DateField</a> fails,{" "}
        <code>details.keepDraft()</code> keeps the text of the user. If you pass a message, it
        becomes the error of the field, and a screen reader reads it when the user comes back.
      </p>
      <p>
        The message goes away at the next edit. It does not block the form. Show a toast as well,
        because the user has usually left the field when the save fails.
      </p>
      <CodeBlock>{`<Field.Root name="displayName">
  <Field.Label>Display name</Field.Label>
  <TextField
    defaultValue={user.displayName}
    valueCommitAction={async (next, details) => {
      const result = await saveDisplayName(next);
      if (!result.ok) {
        toast({ type: "error", title: "Could not save your display name" });
        details.keepDraft(result.message ?? "Not saved. Press Enter to try again.");
      }
    }}
  />
  <Field.Error />
</Field.Root>`}</CodeBlock>

      <h4>Submission and server errors</h4>
      <p>
        The <code>action</code> of a <code>Form.Root</code> is a Server Function or a function of
        your own. To show errors from the server, return them from the action:
      </p>
      <CodeBlock>{`<Form.Root
  action={async (formData) => {
    const result = await signUp(formData); // a Server Function, or a fetch
    if (!result.ok) return { errors: result.errors }; // { email: "Already registered" }
  }}
>`}</CodeBlock>
      <p>
        The result can have <code>errors</code>, by the <code>name</code> of the field, and{" "}
        <code>error</code>, for the whole form. The form keeps it until the next submission has a
        result. If the action returns anything else, or nothing, the submission was a success. A
        Server Function that returns such an object can be the <code>action</code> itself. The type
        is <code>FormActionResult</code>.
      </p>
      <p>
        A message is a string or a list of strings. If the result has an error of another kind, such
        as <code>{"{ error: { code: 503 } }"}</code>, the submission counts as failed: the form
        keeps its values, and a <code>Dialog.Form</code> stays open. The form cannot show such an
        error, so it goes to the <a href="/concepts/action-errors">ActionErrorProvider</a>, as the{" "}
        <code>cause</code> of an <code>Error</code>.
      </p>
      <p>
        For example, many API clients return <code>{"{ data, error }"}</code> with an error object.
        If you return that as it is, a failed save goes to the provider, and{" "}
        <code>error: null</code> is a success. To show a message in the form, return a text that you
        wrote for the user.
      </p>
      <p>The Form runs the action in a transition:</p>
      <ul>
        <li>
          <strong>Pending.</strong> The form, <code>Form.Submit</code> and every{" "}
          <code>Field.Root</code> with its parts have <code>data-pending</code> until the action has
          settled and its result is on screen.
        </li>
        <li id="form-root-other-actions">
          <strong>Returned errors do not wait for other actions.</strong> If a save of another
          component is still pending, the form shows its errors when its own action has settled.
          More about this is in <a href="#use-action-state">Errors without JavaScript</a> and{" "}
          <a href="#use-form-status">useFormStatus in a Form</a>.
        </li>
        <li>
          <strong>A success can wait for other actions.</strong> The form is reset when React shows
          what the submission changed, so that it gets the new default values. React holds that
          until every pending action has settled, and the form stays pending meanwhile. The same
          holds for the close of a <code>Dialog.Form</code>. A form with{" "}
          <code>{"autoReset={false}"}</code> that is not in a <code>Dialog.Form</code> does not
          wait.
        </li>
        <li>
          <strong>To empty a composer at once</strong>, clear the field yourself when the user
          submits, as in <a href="#message-box">A message box</a>.
        </li>
        <li>
          <strong>Errors of fields.</strong> <code>errors</code> has a message for each field{" "}
          <code>name</code>. Such an error shows at once, and goes away when the user edits the
          field. If the next submission returns the same error, it shows again.
        </li>
        <li>
          <strong>The same values are not submitted twice.</strong> While the form has an error of a
          field, the browser blocks a submit of the values that the error is about. After the user
          edits any control of the form, the next submit runs the action, because the edit can be
          the correction: another doctor can solve an error of the service. The errors of the other
          fields stay visible until then. <code>required</code>, <code>validate</code> and the other
          constraints block as always.
        </li>
        <li>
          <strong>
            Use <code>errors</code> only for what the user can correct in the form
          </strong>
          , such as "this title is taken". It is wrong for "the request failed", because it blocks a
          submit of the same values, and the user can only try again. Put such a failure in{" "}
          <code>error</code> (<a href="#form-level-errors">Form-level errors</a>).
        </li>
        <li>
          <strong>Check the names.</strong> An error whose name matches no Field is not shown
          anywhere, but still counts as an error, so the form is not reset. This also happens with a
          misspelt name.
        </li>
        <li>
          <strong>Focus.</strong> After a submission with errors, the first field with an error gets
          the focus. If it already has it, the message is announced. If it is in a hidden Tabs
          panel, that tab is selected first (
          <a href="/components/tabs#form-around">A form over several tabs</a>). Errors that are
          there when the form mounts are shown without moving the focus.
        </li>
        <li>
          <strong>If the user edits a field during the submission</strong>, an error for that field
          is not shown, because it is about the old value.
        </li>
        <li>
          <strong>The form is reset only on success.</strong> React resets a form after every action
          that does not throw, also when it returned errors, and the user then loses what they
          typed. <code>Form.Root</code> resets it only if the result has no error. To keep the
          values after a success too, for example in a settings form, pass{" "}
          <code>{"autoReset={false}"}</code>. Code that submits the same data again after every save
          needs it too.
        </li>
        <li>
          <strong>After the reset, the form looks new.</strong> Every control holds its latest{" "}
          <code>defaultValue</code>, or offers the <code>value</code> that it had when it mounted to
          its action. No text stays unsaved, and no error shows, also in a <code>required</code>{" "}
          field that is empty again.
        </li>
        <li id="edited-since">
          <strong>A form that the user has edited since the submit is not reset.</strong> What they
          typed while the form was pending stays, and the next submit sends it. The whole form is
          kept, also the fields that they did not edit. What your code changes is no edit, such as a
          new value of a hidden input.
        </li>
        <li>
          <strong>
            In a form that creates a record, the next submit then creates a second one
          </strong>
          , because the form is still filled. Show that the first one was saved, for example with a{" "}
          <a href="/components/toast">Toast</a>, or go to the new record. In a dialog that closes,
          this does not happen.
        </li>
        <li>
          <strong>
            Give a control a <code>name</code> if its own handler or action submits the form.
          </strong>{" "}
          Without one, its edit counts as made after the submit, and the form is not reset.
        </li>
        <li>
          <strong>The form of a dialog that closes is always reset</strong>, also after such an
          edit, and also if the user has closed the dialog already. With{" "}
          <code>{"closeOnSettle={false}"}</code>, the dialog stays open, and an edited form is kept.
        </li>
        <li>
          <strong>If the action throws</strong>, the form stays with its values, nothing is reset
          and the focus does not move. The error goes to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>. For a failure that you expect,
          return an error instead, so that the form can show it.
        </li>
        <li id="form-root-while-pending">
          <strong>A double click submits once.</strong> While a submission is pending, a second
          submit with the same data is ignored, whether it comes from a click, from Enter in a field
          or from <code>requestSubmit()</code>. The data includes the <code>name</code> and{" "}
          <code>value</code> of the submit button. To run it again, set{" "}
          <code>{'whilePending="run"'}</code>.
        </li>
        <li>
          <strong>A submit with changed data waits for the one before it.</strong> When that one has
          settled, also if it failed, the action is called with the data that the form had at the
          submit. The Form sends every submission, in the order the user made them, and only the
          newest one decides whether the form is reset and whether a <code>Dialog.Form</code>{" "}
          closes. With <code>{'whilePending="run"'}</code>, nothing waits. If your form submits
          itself while the user types, debounce it, because every submission is sent in turn.
        </li>
        <li>
          <strong>
            Give a form that switches to another record a <code>key</code>
          </strong>
          , such as <code>{"key={record.id}"}</code>. See{" "}
          <a href="/concepts/action-props#key">Another record, another key</a>.
        </li>
        <li>
          <strong>
            Give every control a <code>name</code>
          </strong>
          , also if your <code>action</code> reads its value from React state. The Form compares the
          form data. It also notices typing in a control without a <code>name</code>, but not a
          button that sets your state, and it then ignores the second submit.
        </li>
        <li>
          <strong>
            A submit button with its own <code>formAction</code>
          </strong>{" "}
          is not part of this, because React runs its submission. It does not wait, so it can reach
          the server before a submission that waits. If the order matters, use one{" "}
          <code>action</code> and submit buttons with a <code>name</code> and a <code>value</code>.
          For the double click, use a <a href="/components/button#forms">Button</a>, which ignores a
          second click itself. Before hydration, a second click is not ignored either.
        </li>
      </ul>
      <h5 id="use-action-state">
        Errors without JavaScript: <code>useActionState</code>
      </h5>
      <p>
        Before hydration, the browser submits the form to a Server Function natively. What the
        function returns is then lost, because there is no code in the page that receives it. If the
        form must show its errors before its JavaScript has loaded, use <code>useActionState</code>,
        and pass its state as the <code>errors</code> and <code>error</code> props:
      </p>
      <CodeBlock>{`const [state, formAction] = useActionState(signUp, {}); // signUp(previousState, formData)

<Form.Root action={formAction} errors={state.errors} error={state.error}>`}</CodeBlock>
      <ul>
        <li>
          <strong>Use the props or the returned result, not both.</strong> If the form has one of
          the two props, also with the value <code>undefined</code>, a returned result is ignored,
          and a warning is logged in development.
        </li>
        <li>
          <strong>With the props, a form can wait for other actions.</strong> React holds the state
          of <code>useActionState</code>, and state that you set in a transition, until every
          pending action has settled. The form keeps <code>data-pending</code> until React shows the
          result, and only then moves the focus to an error, or resets.
        </li>
        <li>
          <strong>
            The same holds for a <code>useActionState</code> without the props.
          </strong>{" "}
          Its dispatch function returns no promise, so the form waits for React.
        </li>
      </ul>
      <h5 id="use-form-status">
        <code>useFormStatus</code> in a Form
      </h5>
      <p>
        For your own submit button or spinner, use <code>Form.Submit</code>, or the{" "}
        <code>pending</code> that a function <code>children</code> of <code>Form.Root</code> gets.{" "}
        <code>useFormStatus()</code> works too, but React ends its <code>pending</code> only when
        every pending action in the app has settled, so it can be <code>true</code> after the form
        has finished.
      </p>
      <h5 id="form-level-errors">
        Form-level errors: <code>error</code> and <code>Form.Error</code>
      </h5>
      <CodeBlock>{`async function createTask(formData: FormData): Promise<FormActionResult> {
  const result = await api.createTask(formData);
  if (result.ok) return {};
  if (result.status === 503) return { error: "The server is unavailable. Try again." };
  return { errors: result.fieldErrors };
}

<Form.Root action={createTask}>
  <Form.Error className="form-error" />
  <Field.Root name="title" required>…</Field.Root>
  <Form.Submit>Create</Form.Submit>
</Form.Root>`}</CodeBlock>
      <p>
        Some failures are not about one field, such as "the server is unavailable". Return them as{" "}
        <code>error</code>, which takes a string, several strings or nothing. It differs from{" "}
        <code>errors</code> in these points:
      </p>
      <Table
        head={["", "errors[name]", "error"]}
        rows={[
          ["Says", "this field's value is wrong", "the submission failed"],
          ["Shown by", "the `Field.Error` of the Field with that name", "`Form.Error`"],
          ["Shows the control as invalid", "yes, while it is shown", "no"],
          [
            "Submitting the same values again",
            "blocked until a control of the form is edited",
            "allowed: that is the retry",
          ],
          ["Dismissed by", "the field's next edit", "the next result"],
          [
            "After the submission",
            "the first such field gets the focus",
            "announced, and the focus stays",
          ],
          ["Form reset and close of a `Dialog.Form`", "prevented", "prevented"],
        ]}
      />
      <ul>
        <li>
          <strong>
            <code>Form.Error</code> shows the <code>error</code> as it is.
          </strong>{" "}
          It is rendered when the form mounts with an error, and stays during the next submission.
          It then has <code>data-pending</code>, so you can dim it.
        </li>
        <li>
          <strong>The Form announces the message</strong> after each submission that fails, also if
          it is the same text again. It does this only while a <code>Form.Error</code> is mounted.
          If you show the message in another way, announce it yourself. A message that is there when
          the form mounts is not announced.
        </li>
        <li>
          <strong>The focus stays where it was</strong>, usually on the submit button, where the
          user can try again. If a field has an error too, the focus moves to that field. Do not add{" "}
          <code>{'role="alert"'}</code> or <code>aria-live</code>, because a screen reader would
          then read the message twice.
        </li>
        <li>
          <strong>
            You can render several <code>Form.Error</code> parts
          </strong>
          , for example at the top and at the bottom of a long form. The message is still announced
          once.
        </li>
        <li>
          <strong>
            <code>error</code> is for a failure that your action returns.
          </strong>{" "}
          The error of an action that throws goes to the <code>ActionErrorProvider</code>.
        </li>
      </ul>
      <h5 id="dialog-form">
        In a Dialog: <code>Dialog.Form</code>
      </h5>
      <Example file="FieldNewTask.tsx" css="field.css">
        <FieldNewTask />
      </Example>
      <CodeBlock>{`"use client";
async function createTask(formData: FormData): Promise<FormActionResult> {
  try {
    const result = await api.createTask(formData);
    return result.ok ? {} : { errors: result.fieldErrors }; // "title": "Already exists"
  } catch {
    return { error: "Could not reach the server. Try again." }; // nothing to fix in a field
  }
}

<Dialog.Root defaultOpen={false}>
  <Dialog.Trigger>New task</Dialog.Trigger>
  <Dialog.Popup>
    <Dialog.Form action={createTask}>
      <Form.Error />
      <Field.Root name="title" required>
        <Field.Label>Title</Field.Label>
        <Field.Control />
        <Field.Error />
      </Field.Root>
      <Dialog.Close value="cancel">Cancel</Dialog.Close>
      <Form.Submit value="save">Create</Form.Submit>
    </Dialog.Form>
  </Dialog.Popup>
</Dialog.Root>`}</CodeBlock>
      <p>
        With a function <code>action</code>, a <code>Dialog.Form</code> is a <code>Form.Root</code>{" "}
        and shows the result that the action returns:
      </p>
      <ul>
        <li>
          <strong>If the result has an error</strong>, the dialog stays open and the typed values
          stay. The first field with an error gets the focus, or the form-level error is announced.
        </li>
        <li>
          <strong>If the result has no error</strong>, the form is reset and the dialog closes, with
          the <code>value</code> of the <code>Form.Submit</code> as its <code>returnValue</code>. To
          skip the reset, pass <code>{"render={<Form.Root autoReset={false} />}"}</code>.
        </li>
        <li>
          <strong>If the action throws</strong>, the dialog stays open and the typed values stay.
          The error goes to the <code>ActionErrorProvider</code>.
        </li>
      </ul>
      <p>
        To use <code>useActionState</code> in a dialog, pass its state with a <code>Form.Root</code>
        : <code>{"render={<Form.Root errors={state.errors} error={state.error} />}"}</code>. An
        error that is thrown inside <code>useActionState</code> reaches an Error Boundary, so catch
        it and return an <code>error</code>.
      </p>
      <p>
        If the user edits a field during the submission, its error is not shown, but the dialog
        still stays open. The user can then submit the new value.
      </p>
      <Callout title="Each open starts without the last errors">
        <p>
          The content of the Popup is unmounted while the dialog is closed, so the next open has a
          new, empty form without errors.
        </p>
        <p>
          A <code>useActionState</code> can be in a component inside the Popup, or above the{" "}
          <code>Dialog.Root</code>: a <code>Form.Root</code> that mounts does not show the result
          that the last one showed for its own submission. It shows the next result, also if that is
          the same error. For this, pass <code>state.errors</code> as it is. A copy that is made at
          each render, such as <code>{"{ ...state.errors }"}</code>, is not recognised.
        </p>
        <p>
          A form that mounts again with values from your own state, such as a step of a wizard,
          shows these values without the last errors.
        </p>
        <p>
          There are two exceptions, where the errors and the typed values stay. With{" "}
          <code>keepMounted</code>, the content stays mounted. In JS-free mode, which is a{" "}
          <code>Dialog.Root</code> without <code>open</code>, <code>defaultOpen</code> and{" "}
          <code>openChangeAction</code>, it is always mounted too. To leave JS-free mode, pass{" "}
          <code>{"defaultOpen={false}"}</code>.
        </p>
      </Callout>
      <ul>
        <li>
          <strong>The form is reset before the dialog closes</strong>, so an exit animation shows
          empty fields. If this is visible, pass{" "}
          <code>{"render={<Form.Root autoReset={false} />}"}</code>. The next open still starts
          fresh, because the content is unmounted. With <code>keepMounted</code>, keep the reset,
          because nothing else clears the form.
        </li>
        <li>
          <strong>
            The <code>action</code> must be a function.
          </strong>{" "}
          Without one, the form would navigate instead of closing the dialog, and a warning is
          logged in development. For a form with <code>{'method="dialog"'}</code>, use a plain{" "}
          <code>Dialog.Form</code>.
        </li>
      </ul>

      <Callout title="A submitter with its own formAction">
        <p>
          If a button has its own <code>formAction</code>, React runs that action, not the Form.
          React then resets the form afterwards, as it always does. If the <code>action</code> of
          the <code>Form.Root</code> is a string, the form navigates like a plain form.
        </p>
      </Callout>

      <h3 id="props">Props</h3>
      <h4>
        <code>Field.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "name",
            type: "string",
            description:
              "The `name` of the control. It is also the key in the `errors` of the `Form.Root`.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "Makes the control natively `required`. Renders `data-required` on every part.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Disables the control, so its value is not submitted. Renders `data-disabled` on every part.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "The user cannot change the value, but can focus the control, and the value is submitted. It never blocks a submit: `validate` does not run. A server error is still shown. Renders `data-readonly` on every part. Works for `Field.Control` and every FUNSTACK form control. See [Disabled or read-only](#disabled-or-read-only).",
          },
          {
            name: "validate",
            type: "(value: string, formData: FormData) => FieldErrorValue",
            description:
              'A rule of your own, which must be synchronous. Receives the value of the field and the `FormData` of the form. Returns a message or several for an error, and `null`, `undefined` or `""` for none ([Custom rules](#custom-rules)).',
          },
          ...functionProps("FieldState"),
          renderProp("div", "FieldState"),
        ]}
      />
      <PartFacts
        state={
          "`FieldState`, which all Field parts share, is `{ invalid, messages, validity, disabled, required, readOnly, pending }`. `invalid` is `true` while an error shows. `messages` has the messages, and is `[]` without an error. `validity` is a `FieldValidity`, a copy of the control's `ValidityState` with `valueMissing`, `typeMismatch` and so on. `disabled`, `required` and `readOnly` are the props of the Field or of the control. `pending` is `true` while the form around the Field is being submitted."
        }
        owned={"`data-invalid`, `data-disabled`, `data-required`, `data-readonly`, `data-pending`."}
      />

      <h4>
        <code>Field.Label</code>, <code>Field.Description</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("FieldState"),
          {
            name: "render",
            type: "ReactElement | ((props, state: FieldState) => ReactNode)",
            description:
              "Replaces the default `<label>` or `<p>` (element form), or takes over the rendering (function form). A Label must stay a `<label>`.",
          },
        ]}
      />
      <PartFacts
        state={"the Field's."}
        owned={
          "Label: `id`, `htmlFor`, `onClick`. Description: `id`. Both also the five `data-*` attributes of the Field. If the control is a button, a click on the Label focuses it and does not click it."
        }
      />

      <h4>
        <code>Field.Control</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "id",
            type: "string",
            description:
              "Native `id`, only outside a `Field.Root`. Inside one, the Field sets the id, so that the `Field.Label` can point to it. A prop of yours is then ignored, with a warning in development.",
          },
          {
            name: "name",
            type: "string",
            default: "the Field's",
            description: "Native `name`.",
          },
          {
            name: "required, disabled, readOnly",
            type: "boolean",
            default: "the Field's",
            description:
              "Native. The value of the Field applies too: if one of the two is set, the control has it. `readOnly` works for text inputs and a `<textarea>` only. On a `<select>` or a checkbox, it does nothing and logs a warning in development. Use `Select` or `Checkbox` instead.",
          },
          ...stylingProps("FieldState"),
          renderProp(
            "input",
            "FieldState",
            "It must render an <input>, <textarea> or <select>: `render={<textarea rows={3} />}`.",
          ),
          {
            name: "…",
            type: "native",
            description:
              "Every other `<input>` prop passes through, also your own `onInput` and `onBlur`.",
          },
        ]}
      />
      <PartFacts
        state={"the Field's."}
        owned={
          'Inside a Field: `id`, `name`, `required`, `disabled`, `readOnly`, `aria-invalid` (always `"true"` or `"false"`), `aria-describedby` (merged with yours; the Description, then the Error while it shows), and the five `data-*` attributes of the Field.'
        }
        note={
          "Outside a `Field.Root`, it is the plain native control ([Field.Control on its own](#field-control-alone)). The other Field parts throw outside a Field."
        }
      />

      <h4>
        <code>Field.Error</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "children",
            type: "ReactNode | ((state: FieldState) => ReactNode)",
            default: 'messages.join(" ")',
            description:
              'Rendered only while an error shows. The default is the message. For a text of your own, pass a function: `({ validity, messages }) => validity.valueMissing ? "Enter your email" : messages.join(" ")`. See also [the language of the messages](/concepts/direction-and-locales#browser-messages). Must not suspend.',
          },
          ...stylingProps("FieldState"),
          renderProp("div", "FieldState"),
        ]}
      />
      <PartFacts
        state={"the Field's."}
        owned={"`id` and the Field's five `data-*` attributes."}
        note={
          'Use one in each Field. It has no `role` and is not a live region, because a screen reader reads it when the focus moves to the field. If errors that appear on blur should be announced too, add `aria-live="polite"`.'
        }
      />

      <h4>
        <code>Form.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "string | ((formData: FormData) => unknown)",
            description:
              "A Server Function, a function of your own, or the dispatch function of `useActionState`. The Form runs it in a transition. It can return the errors of the submission: `{ errors, error }`, the type `FormActionResult`. Before hydration, the form submits to a Server Function natively, and a returned result is not shown ([Errors without JavaScript](#use-action-state)). With a string, the form navigates.",
          },
          {
            name: "errors",
            type: "FormErrors",
            description:
              "For errors that the action does not return, usually `state.errors` of `useActionState`. Errors of fields: `Record<string, string | readonly string[] | null | undefined>`, by the `name` of the field. The Field with this name shows the error until the user edits it. The form cannot be submitted until the user edits any control in it. A Form that mounts does not show the errors that an earlier Form showed for its own submission.",
          },
          {
            name: "error",
            type: "FieldErrorValue",
            description:
              "Like `errors`, for an error that is not about one field, usually `state.error`. `Form.Error` shows it, and it is announced after the submission. It does not block the next submit. While it is not empty, the form is not reset and a `Dialog.Form` stays open. See [Form-level errors](#form-level-errors).",
          },
          {
            name: "autoReset",
            type: "boolean",
            default: "true",
            description:
              "Resets the form after a submission without errors, which means that the `errors` and `error` of its result are empty. A form that the user has [edited since the submit](#edited-since) is kept, unless its dialog closes or is closed already. With `false`, the form is never reset.",
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description:
              'What a submit does when it has the same data as the newest submission, and that one is pending. With `"ignore"`, nothing: the event is cancelled. With `"run"`, the form is submitted again. A submit with other data is never ignored: with `"ignore"` it waits until the promise of the submission before it has settled, and with `"run"` it runs at once. The submission is pending as long as the form has `data-pending`. In a `Dialog.Form`, pass the prop with `render={<Form.Root whilePending="run" />}`.',
          },
          {
            name: "method",
            type: "string",
            description: "Only with a string `action`.",
          },
          ...functionProps("FormRootState"),
          renderProp("form", "FormRootState"),
        ]}
      />
      <PartFacts
        state={"`FormRootState` is `{ pending }`."}
        owned={"`action`, `method` (except with a string `action`), `onSubmit`, `data-pending`."}
        note={
          "`noValidate` and `onReset` pass through. An `onSubmit` on the `render` element runs first. If it calls `preventDefault()`, the form is not submitted."
        }
      />

      <h4>
        <code>Form.Submit</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`. The library never sets it during a submission. A `render` element that is not a button, such as `<a>`, gets `aria-disabled="true"` instead. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps("FormSubmitState"),
          renderProp("button", "FormSubmitState"),
        ]}
      />
      <PartFacts
        state={
          "`FormSubmitState` is `{ pending, disabled }`. `pending` is `true` while the form around the button is being submitted. This works in any React form, also in a `Dialog.Form` or a plain `<form action>`."
        }
        owned={"`type`, `disabled`, `aria-disabled`, `onClick`, `data-pending`, `data-disabled`."}
        note={
          "`name`, `value` and `formAction` pass through. If a form has several submit buttons, give each a `name` and a `value`, and read them from the `FormData`."
        }
      />

      <h4>
        <code>Form.Error</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "children",
            type: "ReactNode | ((state: FormErrorState) => ReactNode)",
            default: 'messages.join(" ")',
            description:
              "Rendered only while the `error` of the `Form.Root` has a message. The default is the message. A function receives the state. Must not suspend.",
          },
          ...stylingProps("FormErrorState"),
          renderProp("div", "FormErrorState"),
        ]}
      />
      <PartFacts
        state={
          "`FormErrorState` is `{ messages, pending }`. `messages` has the messages of the `error`. `pending` is `true` while the form is being submitted."
        }
        owned={"`data-pending`."}
        note={
          "Throws outside a `Form.Root`. It has no `role` and is not a live region, because the Form announces the messages itself after each submission."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-invalid`", "every Field part", "An error is shown (`FieldState.invalid`)."],
          [
            "`data-required`",
            "every Field part",
            "`Field.Root required` or the control's own `required`.",
          ],
          ["`data-disabled`", "every Field part, Form.Submit", "Disabled by prop."],
          [
            "`data-readonly`",
            "every Field part",
            "`Field.Root readOnly` or the control's own `readOnly`.",
          ],
          [
            "`aria-disabled`",
            "Form.Submit",
            "A `disabled` button that is rendered as another element, such as `<a>`.",
          ],
          [
            "`data-pending`",
            "every Field part, Form.Root, Form.Submit, Form.Error",
            "The form is being submitted. A FUNSTACK control inside the Field has its own `data-pending` for its own action.",
          ],
          [
            "`:user-invalid`, `:user-valid`",
            "the control",
            "The browser's own states, which also work before hydration. `data-invalid` also covers server errors, and is on the other parts too.",
          ],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>
        The keyboard works as in any form. Tab moves through the fields, Enter in a text field
        submits, and a click on the label focuses the control or activates it.
      </p>
      <p>
        After a failed attempt to submit, a screen reader reads the control, "invalid entry", the
        description and the error, in this order. The library uses <code>aria-describedby</code> for
        this and not <code>aria-errormessage</code>, which VoiceOver does not announce.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={"None. No part adds transition types or has a `transition` prop."}
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "A `Form.Root` runs its action in a transition. The form, `Form.Submit` and every part of its Fields have `data-pending` during the submission. A second submit with the same data [is ignored](#form-root-while-pending) during that time.\n\nAn error at a field appears and disappears at once, not in a transition."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "The submission is pending until suspended content that its result renders is ready. Content inside a `Field.Error` must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The browser validates and has the messages. `:user-invalid` decides when an error shows. `data-invalid` also covers server errors."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The browser validates and shows its own message bubbles. The form submits to the Server Function."
        }
      >
        <h4>From a Server Component</h4>
        <CodeBlock>{`// app/subscribe.tsx: a Server Component, no client code of yours.
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import { subscribe } from "./actions"; // "use server"

export function Subscribe() {
  return (
    <Form.Root action={subscribe}>
      <Field.Root name="email" required>
        <Field.Label>Email</Field.Label>
        <Field.Control type="email" autoComplete="email" />
        <Field.Error />
      </Field.Root>
      <Field.Root name="body" required>
        <Field.Label>Comment</Field.Label>
        <Field.Control render={<textarea rows={2} maxLength={2000} />} className="comment" />
        <Field.Error />
      </Field.Root>
      <Form.Submit>Subscribe</Form.Submit>
    </Form.Root>
  );
}`}</CodeBlock>
        <p>
          A Server Component can render every part, as long as the props can be serialized. The ids,{" "}
          <code>aria-describedby</code> and <code>{'aria-invalid="false"'}</code> are in the server
          HTML. Before hydration, the browser validates and shows its own message bubbles, and the
          form submits to the Server Function.
        </p>
        <p>
          The server HTML points to a label, a description and an error even if you do not render
          them. Hydration removes these references.
        </p>
      </BehaviourSection>

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.field[data-invalid] .control            { border-color: var(--danger); }
.field:has(.control:user-valid) .control { border-color: var(--ok); }      /* no JS needed */
.field[data-disabled]                    { opacity: .5; }
.field[data-required] .label::after      { content: " *" / ""; }
.error { color: var(--danger); opacity: 1; transition: opacity 150ms; @starting-style { opacity: 0; } }

/* The control grows with its content: no auto-resize hook. */
textarea.control { field-sizing: content; min-height: 3lh; max-height: 12lh; }
select.control   { field-sizing: content; }

form[data-pending]           { cursor: progress; }`}</CodeBlock>
      <p>
        With <code>field-sizing: content</code> (Chrome 123, Safari 26.2, Firefox 152), a textarea
        or a text input is as large as its content. In Tailwind, use{" "}
        <code>data-invalid:border-red-500 data-pending:opacity-70 field-sizing-content</code>.
      </p>
      <h4 id="reserve-error-space">Reserve space for the error</h4>
      <p>
        An error can appear when a field loses the focus, and this can make the user's click on the
        submit button fail. The press on the button moves the focus. The error appears above the
        button and pushes it down, and the release is no longer on the button. The browser then
        sends the <code>click</code> to an element that contains both places (
        <a href="https://developer.mozilla.org/en-US/docs/Web/API/Element/click_event">MDN</a>), so
        nothing is submitted.
      </p>
      <p>
        This can happen with every validation on blur. To avoid it, reserve a line for the error, so
        that it moves nothing:
      </p>
      <CodeBlock language="css">{`.field { position: relative; padding-block-end: 1.5em; }   /* room for one line */
.error { position: absolute; inset-inline: 0; inset-block-end: 0; }`}</CodeBlock>
      <p>
        A message that needs more than one line covers what follows it, so make the space large
        enough for your longest message.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4 id="message-box">A message box that sends several messages quickly</h4>
      <Example file="FieldChat.tsx" css="field.css">
        <FieldChat />
      </Example>
      <p>
        A form keeps its text until the submission has ended, so in a chat the next message would be
        typed behind the last one. The Form already sends the messages in order. Add this:
      </p>
      <ul>
        <li>
          <strong>Clear the field when the user submits</strong>, in an <code>onSubmit</code> on the{" "}
          <code>render</code> element, and add the message to your list there. The Form has its own
          copy of the data.
        </li>
        <li>
          <strong>
            Stop an empty message there with <code>event.preventDefault()</code>
          </strong>
          , and not with <code>required</code>. The field is empty after every send, so a{" "}
          <code>required</code> field would show an error each time.
        </li>
        <li>
          <strong>Give each message an id in a hidden input.</strong> Otherwise the same text sent
          twice counts as a double click. A real double click sends nothing, because the field is
          empty by then.
        </li>
        <li>
          <strong>Show a failure at its message</strong>, because the field already has the next
          text. "Send again" goes away when the message is sent, so it moves the focus to the field.
        </li>
      </ul>
      <h4>FUNSTACK controls in a Field</h4>
      <Example file="FieldControls.tsx" css="field.css">
        <FieldControls />
      </Example>
      <ul>
        <li>
          <strong>
            Do not give the control an <code>id</code>.
          </strong>{" "}
          Inside a <code>Field.Root</code>, the Field sets it. <code>name</code>,{" "}
          <code>required</code> and <code>disabled</code> can come from the Field too.
        </li>
        <li>
          <strong>
            The <a href="/concepts/action-props#form-channel">two pending states</a> are separate.
          </strong>{" "}
          If a control has its own action, like the Switch above, <em>it</em> has{" "}
          <code>data-pending</code> while that action runs. The parts of the Field have{" "}
          <code>data-pending</code> while the form is being submitted.
        </li>
        <li>
          <strong>Combobox.</strong> The <code>Combobox.Input</code> takes the place of{" "}
          <code>Field.Control</code>. The <code>Field.Label</code> also names the listbox.{" "}
          <code>validate</code> receives the selection, not the typed text. Picking an option counts
          as an edit.
        </li>
        <li>
          <strong>MultiSelect.</strong> The Trigger takes the place of <code>Field.Control</code>,
          and a click on the <code>Field.Label</code> focuses it. For <code>required</code>, the
          browser shows no message, so use a <code>Field.Error</code> (
          <a href="/components/multi-select#forms">MultiSelect forms</a>).
        </li>
        <li>
          <strong>NumberField.</strong> The visible input takes the place of{" "}
          <code>Field.Control</code>. In the function <code>children</code> of a{" "}
          <code>Field.Error</code>, you can use the number rules:{" "}
          <code>
            {
              '{({ validity, messages }) => validity.stepMismatch ? "Enter a multiple of six." : messages.join(" ")}'
            }
          </code>
          . <code>validate</code> receives the committed number, never a text that the user is still
          typing.
        </li>
        <li>
          <strong>To submit the form when a control changes</strong>, use{" "}
          <code>{"checkedChangeAction={() => formRef.current?.requestSubmit()}"}</code>. Do not call{" "}
          <code>form.submit()</code>, which skips the validation and the Form.
        </li>
      </ul>

      <h4 id="fieldset">Fields in a fieldset</h4>
      <p>
        There is no Fieldset part. For several Fields with a common caption, use a native{" "}
        <code>{"<fieldset>"}</code>. Its <code>{"<legend>"}</code> names the group, its{" "}
        <code>aria-describedby</code> describes it, and its <code>disabled</code> disables every
        control inside it, also every FUNSTACK form control.
      </p>
      <Example file="FieldAddress.tsx" css="field.css">
        <FieldAddress />
      </Example>
      <CodeBlock>{`<fieldset disabled={!canEdit} aria-describedby="address-hint">
  <legend>Shipping address</legend>
  <p id="address-hint">Used for this order only.</p>
  <Field.Root name="street"><Field.Label>Street</Field.Label><Field.Control required /><Field.Error /></Field.Root>
  <Field.Root name="city"><Field.Label>City</Field.Label><Field.Control required /><Field.Error /></Field.Root>
</fieldset>`}</CodeBlock>
      <ul>
        <li>
          <strong>
            A <code>disabled</code> of the fieldset does not set <code>data-disabled</code> or{" "}
            <code>state.disabled</code>
          </strong>{" "}
          on the controls inside. To style both cases, use the selector of the browser:{" "}
          <code>{".field:has(.control:disabled) { opacity: .5; }"}</code>.
        </li>
        <li>
          <strong>Each error belongs to one Field.</strong> For a rule about several controls, use
          the <code>validate</code> of one of them, which receives the whole <code>FormData</code>.
          For a message that belongs to no control, render an element of your own, and point the{" "}
          <code>aria-describedby</code> of the fieldset to it.
        </li>
        <li>
          <strong>
            A <a href="/components/radio-group">RadioGroup</a> and a{" "}
            <a href="/components/checkbox-group">CheckboxGroup</a> are fieldsets themselves
          </strong>
          , with their <code>Label</code> as the <code>{"<legend>"}</code>. Do not put one in
          another fieldset only for a caption.
        </li>
        <li>
          <strong>Do not disable a fieldset during a submission.</strong> With{" "}
          <code>{"<fieldset disabled={pending}>"}</code>, the control that the user is on loses the
          focus. Style <code>form[data-pending]</code> instead.
        </li>
      </ul>

      <h4 id="disabled-or-read-only">Disabled or read-only</h4>
      <p>
        The user cannot change a disabled or a read-only control. The two differ in everything else:
      </p>
      <ul>
        <li>
          A <strong>disabled</strong> control cannot be focused, and its value is not submitted.
        </li>
        <li>
          A <strong>read-only</strong> control can be focused and read, and its value is submitted.
        </li>
      </ul>
      <p>Neither is validated, and both follow a form reset.</p>
      <ul>
        <li>
          <strong>
            <code>readOnly</code> is a prop of every form control and of <code>Field.Root</code>.
          </strong>{" "}
          It applies to the whole control. To lock a single radio button or checkbox of a group, use{" "}
          <code>disabled</code> on it.
        </li>
        <li>
          <strong>Some native controls have no read-only state</strong>, such as a checkbox, a{" "}
          <code>{"<select>"}</code> or a slider. The library then blocks the change itself and
          renders <code>aria-readonly</code>. A Combobox or a MultiSelect does not open its listbox.
        </li>
        <li>
          <strong>
            Style it with <code>[data-readonly]</code>
          </strong>
          , which is on every control and every part of the Field. Do not use{" "}
          <code>:read-only</code>, which also matches elements that are never editable, such as a
          checkbox or a <code>{"<div>"}</code>.
        </li>
        <li>
          <strong>A read-only control never blocks a submit</strong>, not even with{" "}
          <code>required</code>, <code>validate</code> or a server error. The server error is still
          shown.
        </li>
        <li>
          <strong>
            If both are set, <code>disabled</code> wins.
          </strong>{" "}
          A <code>{"<fieldset>"}</code> has no <code>readonly</code>. To lock several Fields, set{" "}
          <code>readOnly</code> on each.
        </li>
      </ul>

      <h4 id="textarea">A textarea that grows</h4>
      <p>
        A textarea is a <code>Field.Control</code> with <code>{"render={<textarea />}"}</code>. Put
        props such as <code>rows</code> and <code>wrap</code> on that element. To make it grow with
        its content, use CSS, as for the notes in the example above:
      </p>
      <CodeBlock>{`<Field.Root name="notes">
  <Field.Label>Delivery notes</Field.Label>
  <Field.Control render={<textarea rows={1} maxLength={500} />} className="control grow" />
</Field.Root>`}</CodeBlock>
      <CodeBlock language="css">{`.grow { field-sizing: content; min-block-size: 2lh; max-block-size: 8lh; resize: none; }`}</CodeBlock>

      <h4 id="field-control-alone">Field.Control on its own</h4>
      <p>
        Outside a <code>Field.Root</code>, a <code>Field.Control</code> is a plain native control,
        and the library adds nothing to it. For a single place, write the native element instead:{" "}
        <code>{'<input type="search" aria-label="Search">'}</code>.
      </p>
      <p>
        <code>Field.Control</code> on its own is useful if you build a styled input with it. That
        input then works in a form field, in a search box and in a table cell:
      </p>
      <CodeBlock>{`function TextInput(props: FieldControlProps) {
  return <Field.Control {...props} className={(s) => (s.invalid ? "input invalid" : "input")} />;
}

<Field.Root name="email" required>
  <Field.Label>Email</Field.Label>
  <TextInput type="email" />                     {/* wired to the Field */}
</Field.Root>

<label htmlFor="q">Search</label>
<TextInput id="q" type="search" />               {/* the plain <input>, state never invalid */}`}</CodeBlock>
      <p>
        <code>{"className={(s) => s.disabled ? …}"}</code> works in both places, because the state
        has the <code>disabled</code>, <code>required</code> and <code>readOnly</code> of the
        control. The rest of the state is constant outside a Field (<code>invalid</code> and{" "}
        <code>pending</code> are <code>false</code>), and no <code>data-*</code> attributes are
        rendered. To style an invalid control, use <code>:user-invalid</code>.
      </p>
      <p>
        In a search box, read the text through <code>useDeferredValue</code>, so that slow results
        do not block typing. If the results are a list of options, use a{" "}
        <a href="/components/combobox">Combobox</a>. A <code>Field.Control</code> has no action of
        its own. For a text that saves itself, use a <a href="/components/text-field">TextField</a>.
      </p>

      <h3 id="testing-in-jsdom">Testing in jsdom</h3>
      <p>
        In jsdom 31.1 and later, a test that clicks submit sees the <code>Field.Error</code> and the
        focus move, as in a browser. Two cases differ:
      </p>
      <ul>
        <li>
          <strong>Typing an invalid value and leaving the field</strong> shows no error.
        </li>
        <li>
          <strong>
            A call of <code>checkValidity()</code> after a refused submit
          </strong>{" "}
          moves the focus to the invalid field.
        </li>
      </ul>
      <p>Test these in a real browser, for example with Vitest browser mode or Playwright.</p>
      <p>
        jsdom 30 and earlier have no <code>:user-invalid</code>. Jest's{" "}
        <code>jest-environment-jsdom</code> uses jsdom 26. The Field then shows an error after the
        first <code>invalid</code> event, so a test that clicks submit works too. The difference is
        that a call of <code>checkValidity()</code> also shows the error.
      </p>
      <p>
        In jsdom 31.0.x, a submit with an invalid field shows no <code>Field.Error</code> and does
        not move the focus. This version claims to support <code>:user-invalid</code>, but the
        selector never matches. Upgrade to 31.1 or later. If you cannot, add this to a setup file of
        your tests, such as <code>setupFiles</code> in Vitest or Jest:
      </p>
      <CodeBlock language="typescript">{`// jsdom 31.0.x claims :user-invalid support but never matches it: report it unsupported.
if (navigator.userAgent.includes("jsdom")) {
  CSS.supports = new Proxy(CSS.supports, {
    apply: (supports, self, args) =>
      !/^selector\\(:user-(in)?valid\\)$/.test(args[0]) && Reflect.apply(supports, self, args),
  });
}`}</CodeBlock>
      <p>
        The <code>userAgent</code> check keeps a real browser unchanged, if you use the same file
        for browser tests. When you upgrade to jsdom 31.1 or later, remove this code. Otherwise your
        tests continue to use the older behaviour (
        <a href="https://github.com/uhyo/funstack-ui/issues/268">#268</a>).
      </p>
    </DocPage>
  );
}
