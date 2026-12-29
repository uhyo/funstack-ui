import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { DocPage } from "../components/DocPage.js";
import { Example, ExampleSource } from "../components/Example.js";
import { PropsTable, Table } from "../components/Tables.js";
import { ActionErrors } from "../examples/ActionErrors.js";

export function ActionErrorsPage() {
  return (
    <DocPage
      title="Action errors"
      description="ActionErrorProvider: one place in your app that tells the user about failed actions. An action that throws or rejects never removes the UI: the component rolls the change back, stays on screen, and passes the error to the onError of the nearest provider, for example to show a toast."
    >
      <p className="page-intro">
        An action that throws or rejects never removes your UI. The component puts back what it
        showed before, stays on screen, and passes the error to the nearest{" "}
        <code>ActionErrorProvider</code>. Render one around your app, and tell the user there:
      </p>
      <CodeBlock>{`"use client";
import { ActionErrorProvider } from "@funstack/ui/action-error";
import { toast } from "@funstack/ui/toast";
import { Notifications } from "./notifications"; // your Toast.Viewport

export function AppErrors({ children }: { children: React.ReactNode }) {
  return (
    <ActionErrorProvider
      onError={(error) => {
        reportToMonitoring(error);
        toast({ type: "error", title: "Something went wrong. Please try again." });
      }}
    >
      {children}
      <Notifications />
    </ActionErrorProvider>
  );
}`}</CodeBlock>
      <p>
        The toast needs a <a href="/components/toast">Toast.Viewport</a>. Render it inside the
        provider, because the button in a toast can fail too: a <code>Toast.Action</code> passes its
        error to the provider above the Viewport.
      </p>

      <p>This site does the same, so every live example here reports its failures in a toast:</p>
      <ExampleSource file="AppRoot.tsx" />
      <Example file="ActionErrors.tsx" css="menu.css">
        <ActionErrors />
      </Example>

      <h3 id="after-a-failure">What the user sees after a failure</h3>
      <p>
        Pending state ends, the focus stays where it is, and the user can try again. The rest
        depends on what failed:
      </p>
      <Table
        head={["Component", "After a failed action"]}
        rows={[
          [
            "A value: Toggle, Switch, Select, Tabs, Slider and so on",
            "The old value shows again. An uncontrolled component does not write the new one, and a controlled one shows your state.",
          ],
          [
            "A popup's `openChangeAction`",
            "The popup stays as it was: closed after a failed open, open after a failed close.",
          ],
          [
            "A button in a popup: `Menu.Item`, `Dialog.Close`, `AlertDialog.Action`, `Toast.Action`",
            "The menu, dialog or toast stays open.",
          ],
          [
            "TextField and NumberField",
            "The typed text stays, marked with `data-unsaved`. The commit key tries again ([a save that fails](/components/text-field#a-save-that-fails)).",
          ],
          [
            "`Form.Root`, and the Form of a Dialog, AlertDialog or Drawer",
            "The form keeps its values and is not reset. A dialog around it stays open.",
          ],
        ]}
      />

      <h3 id="own-message">Showing the message next to the control</h3>
      <p>
        The provider is for failures that you do not expect. If you know what can go wrong, say it
        where it happened. In an action, catch the error, show your message and call{" "}
        <a href="/concepts/action-props#reject">
          <code>details.reject()</code>
        </a>
        . In a form, return the error and pass it to{" "}
        <a href="/components/field#form-level-errors">
          <code>Form.Root</code>
        </a>
        . The provider is not called in either case.
      </p>

      <h3 id="provider">The provider</h3>
      <PropsTable
        rows={[
          {
            name: "onError",
            type: "(error: unknown, info: ActionErrorInfo) => void",
            description:
              "Required. Called once for each action that threw or rejected, with what was thrown. It runs outside render and outside any transition, so `toast()` and a plain `setState` work in it. It is not awaited. It does not need to be a stable function.",
          },
          { name: "children", type: "ReactNode", description: "Your app, or a part of it." },
        ]}
      />
      <p>
        It renders no element. Import it from <code>@funstack/ui/action-error</code> or from the
        root entry. <code>onError</code> is a function, so render the provider from a Client
        Component.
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
            <code>info</code> names the component, not the part.
          </strong>{" "}
          For a <code>Menu.Item</code>, <code>component</code> is <code>{'"Menu"'}</code>, and for a{" "}
          <code>Dialog.Form</code> it is <code>{'"Form"'}</code>. <code>scope</code> tells instances
          apart, as in the <a href="/concepts/event-log#scope">event log</a>.
        </li>
        <li>
          <strong>
            <code>info</code> has no value and no text.
          </strong>{" "}
          What the user typed therefore does not reach your monitoring by accident. If you need the
          value, catch the error in the action.
        </li>
        <li>
          <strong>Every failure is reported.</strong> This includes an action after which a{" "}
          <a href="/concepts/action-props#overlapping-actions">newer change</a> waits, and one whose
          component has unmounted or is hidden. If one save fails for several components, show one
          message for them, for example by giving the toast a fixed <code>id</code>.
        </li>
      </ul>

      <h4 id="nested">A different message for a part of the app</h4>
      <p>
        The nearest provider above the component gets the error, and no other. To give one region
        its own message, put a second provider around it. If its <code>onError</code> should also
        run the outer one, call the same function from both.
      </p>

      <h3 id="error-boundary">Replacing a region with an Error Boundary</h3>
      <p>
        If <code>onError</code> throws, the error is thrown again from the render of the component,
        and the nearest Error Boundary above that component shows its fallback. Use this for a
        region that makes no sense after a failure:
      </p>
      <CodeBlock>{`<ErrorBoundary fallback={<p>The editor has crashed.</p>}>
  <ActionErrorProvider onError={(error) => { throw error; }}>
    <Editor />
  </ActionErrorProvider>
</ErrorBoundary>`}</CodeBlock>
      <p>
        If the component has unmounted or is hidden by then, there is no render to throw from, and
        the error goes to <code>reportError</code>.
      </p>

      <h3 id="no-provider">Without a provider</h3>
      <p>
        The UI behaves in the same way, but nobody tells the user. The error goes to the global{" "}
        <code>reportError</code>, so it is in the console, your monitoring sees it, and a test
        runner reports it as an uncaught error. In development, a warning says once that there is no
        provider.
      </p>

      <h3 id="not-covered">What does not reach the provider</h3>
      <ul>
        <li>
          <strong>An error that you handled</strong>: you called <code>details.reject()</code> or{" "}
          <code>details.keepDraft()</code>.
        </li>
        <li>
          <strong>An action that you cancelled</strong>: it rejected with an error whose{" "}
          <code>name</code> is <code>{'"AbortError"'}</code>, as an aborted <code>fetch</code> does.
          The component rolls back, and nothing is reported. A <code>{'"TimeoutError"'}</code> is a
          failure and is reported.
        </li>
        <li>
          <strong>A navigation of Next.js</strong>: <code>redirect()</code> and{" "}
          <code>notFound()</code> work in an action, also in a Server Function. You do not have to
          do anything in <code>onError</code>. If another framework navigates with an error that
          reaches <code>onError</code>, <a href="#error-boundary">throw it again</a> there.
        </li>
        <li>
          <strong>
            An error in an <a href="/concepts/action-props#on-handler">on* handler</a>
          </strong>
          , such as <code>onOpenChange</code>. It goes to <code>reportError</code>.
        </li>
        <li>
          <strong>Work that the action does not wait for</strong>, as in{" "}
          <code>{"(v) => { void save(v); }"}</code>.{" "}
          <a href="/concepts/action-props#await-only">Catch it yourself</a>.
        </li>
        <li>
          <strong>
            An error inside <code>useActionState</code>.
          </strong>{" "}
          Its dispatch function does not reject. React throws the error from the component that
          called the hook, so it reaches an Error Boundary. Catch the error in your function and
          return it as state.
        </li>
        <li>
          <strong>React's own forms</strong>: a plain <code>{"<form action>"}</code>, and a button
          with a <code>formAction</code>. Their errors reach an Error Boundary.
        </li>
        <li>
          <strong>Errors while rendering</strong>, for example content whose data failed to load.
          Put an Error Boundary around such content.
        </li>
      </ul>
      <Callout title="In tests">
        <p>
          Render an <code>ActionErrorProvider</code> with a mock as <code>onError</code>, and assert
          that it was called. The component is still mounted after the failure, so you can also
          assert what it shows.
        </p>
      </Callout>
    </DocPage>
  );
}
