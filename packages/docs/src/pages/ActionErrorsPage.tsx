import { CodeBlock } from "../components/CodeBlock.js";
import { DocPage } from "../components/DocPage.js";
import { Example, ExampleSource } from "../components/Example.js";
import { Table } from "../components/Tables.js";
import { ActionErrors } from "../examples/ActionErrors.js";
import { CheckboxReject } from "../examples/CheckboxReject.js";

export function ActionErrorsPage() {
  return (
    <DocPage
      title={"Action errors"}
      description={
        "ActionErrorProvider: one place in your app that tells the user about failed actions. An action that throws or rejects never removes the UI: the component goes back, stays on screen, and passes the error to the onError of the nearest provider. details.reject() and keepDraft() are for your own message."
      }
    >
      <p className="page-intro">
        An action that throws or rejects never removes your UI. The component goes back to what it
        showed before, stays on screen, and passes the error to the nearest{" "}
        <code>ActionErrorProvider</code>. Render one at the root of your app, and tell the user
        there. This is the root of this site:
      </p>
      <ExampleSource file="AppRoot.tsx" />
      <p>
        The <a href="/components/toast">Toast.Viewport</a> is inside the provider, because the
        button in a toast can fail too. None of the components below has code for errors:
      </p>
      <Example file="ActionErrors.tsx" css="menu.css">
        <ActionErrors />
      </Example>
      <h3 id="after-a-failure">What the user sees after a failure</h3>
      <p>
        The focus stays where it is, and the user can try again. The rest depends on what failed:
      </p>
      <Table
        head={["Component", "After a failed action"]}
        rows={[
          ["A value, such as a Toggle, Select or Tabs", "The old value shows again."],
          ["The `openChangeAction` of a popup", "The popup stays as it was, open or closed."],
          ["A button that closes a dialog, such as `AlertDialog.Action`", "The dialog stays open."],
          [
            "`Menu.Item`",
            "The menu has closed at the click, and stays closed. The user can open it and try again.",
          ],
          [
            "TextField, NumberField, DateField, and a date typed into a DatePicker",
            "The typed text stays, with `data-unsaved`. The commit key tries again.",
          ],
          [
            "`Form.Root`, and the Form of a dialog",
            "The form keeps its values, and the dialog stays open.",
          ],
        ]}
      />
      <h3 id="reject">
        Your own message: <code>details.reject()</code>
      </h3>
      <p>
        The provider is for failures that you do not expect. If you know what can go wrong, say it
        next to the control: catch the error, show your message, and call{" "}
        <code>details.reject()</code>. The component then goes back as after a throw, and the
        provider is not called.
      </p>
      <p>
        If you catch the error without calling <code>details.reject()</code>, the action counts as
        successful. The component keeps the new value, and a dialog closes.
      </p>
      <Example file="CheckboxReject.tsx" css="checkbox.css">
        <CheckboxReject />
      </Example>
      <p>Two things to know:</p>
      <ul>
        <li>
          <strong>Call it before the action settles.</strong>{" "}
          <code>{"void save().catch(() => details.reject())"}</code> calls it too late. Return the
          promise, or <code>await</code> it.
        </li>
        <li>
          <strong>Only actions have it.</strong> An <code>on*</code> handler reports what has
          already happened. The action of a <code>Form.Root</code>{" "}
          <a href="/components/field#form-level-errors">returns its errors</a> instead.
        </li>
      </ul>
      <h4 id="keep-draft">
        Keeping the typed text: <code>details.keepDraft()</code>
      </h4>
      <p>
        In the <code>valueCommitAction</code> of a TextField or a NumberField, call{" "}
        <code>details.keepDraft(message)</code> instead. The text stays on screen, as after a throw,
        and the message becomes the error of the Field around it. <code>reject()</code> would remove
        the text. See <a href="/components/text-field#a-save-that-fails">A save that fails</a>.
      </p>
      <p>
        In the <code>uploadAction</code> of a{" "}
        <a href="/components/file-upload#uploading">FileUpload</a>, <code>keepDraft(message)</code>{" "}
        keeps the file in the list with your message, and <code>reject()</code> removes it.
      </p>
      <h4 id="reject-server">With a Server Function</h4>
      <p>
        <code>reject</code> cannot be sent to a server. Let the Server Function return what went
        wrong, and call it from an action on the client:
      </p>
      <CodeBlock>{`checkedChangeAction={async (next, details) => {
  const result = await setTaskDone(task.id, next); // "use server"
  if (!result.ok) {
    toast({ title: result.message });
    details.reject();
  }
}}`}</CodeBlock>
      <h3 id="provider">The provider</h3>
      <p>
        <code>onError(error, info)</code> is called once for each action that failed. It runs
        outside render and outside any transition, so <code>toast()</code> and a plain{" "}
        <code>setState</code> work in it. Show a toast, not <code>alert()</code>: the component goes
        back only after <code>onError</code> returns, so an <code>alert()</code> opens over the
        refused value.
      </p>
      <CodeBlock language="typescript">{`interface ActionErrorInfo {
  /** The component whose action failed: "Menu", "Toggle", "Form". */
  readonly component: string;
  /** The ids of the EventLogProviders above it, outermost first. */
  readonly scope: readonly string[];
}`}</CodeBlock>
      <ul>
        <li>
          <strong>
            <code>info</code> does not contain what the user typed.
          </strong>{" "}
          If you need the value, catch the error in the action.
        </li>
        <li>
          <strong>Every failure is reported</strong>, also if the component has unmounted. If one
          problem makes several components fail, give the toast a fixed <code>id</code>, so that the
          user sees one.
        </li>
        <li>
          <strong>The nearest provider gets the error, and no other.</strong> Put a second provider
          around a part of the app that needs its own message.
        </li>
      </ul>
      <p>
        Without a provider, the error goes to the global <code>reportError</code>, and nobody tells
        the user. A test runner reports it as an uncaught error. In development, a warning says that
        the provider is missing.
      </p>
      <p>
        In a test, render a provider with a mock as <code>onError</code>, and assert that it was
        called.
      </p>
      <h3 id="error-boundary">Replacing a region with an Error Boundary</h3>
      <p>
        Throw the error again in <code>onError</code> if a region makes no sense after a failure.
        The nearest Error Boundary above the component then shows its fallback:
      </p>
      <CodeBlock>{`<ErrorBoundary fallback={<p>The editor has crashed.</p>}>
  <ActionErrorProvider onError={(error) => { throw error; }}>
    <Editor />
  </ActionErrorProvider>
</ErrorBoundary>`}</CodeBlock>
      <h3 id="not-reported">What does not reach the provider</h3>
      <ul>
        <li>
          <strong>An action that you cancelled.</strong> It rejected with an error named{" "}
          <code>{'"AbortError"'}</code>, as an aborted <code>fetch</code> does. The component goes
          back.
        </li>
        <li>
          <strong>A navigation of Next.js.</strong> <code>redirect()</code> and{" "}
          <code>notFound()</code> work in an action. If another framework navigates with an error,
          throw it again in <code>onError</code>.
        </li>
        <li>
          <strong>Work that the action does not wait for</strong>, and an error in an{" "}
          <code>on*</code> handler. The first is an unhandled rejection, and the second goes to{" "}
          <code>reportError</code>.
        </li>
        <li>
          <strong>Errors for an Error Boundary</strong>: content that fails to load, a plain{" "}
          <code>{"<form action>"}</code>, a <code>formAction</code>, and a throw inside{" "}
          <code>useActionState</code>.
        </li>
      </ul>
    </DocPage>
  );
}
