import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Terms } from "../components/Concept.js";
import { Example } from "../components/Example.js";
import { DocPage } from "../components/DocPage.js";
import { TabsSaved } from "../examples/TabsSaved.js";

export function PendingOptimisticPage() {
  return (
    <DocPage
      title="Pending & optimistic state"
      description="While an action runs, a component has a committed, an optimistic and a pending value. Triggers show the optimistic value, content regions the committed one, and data-pending marks what is waiting."
    >
      <p className="page-intro">
        Every component that owns state keeps three values for it: a committed value, an optimistic
        value and a pending flag. To style a component, you need to know which of its parts shows
        which value.
      </p>

      <h3 id="terms">Terms</h3>
      <p>
        These words are used throughout the documentation. A{" "}
        <a href="/getting-started#part">part</a> is one element-rendering piece of a component, such
        as <code>Tabs.Tab</code>.
      </p>
      <Terms
        items={[
          {
            id: "state-owner",
            term: "State owner",
            definition:
              "The part that holds a piece of state, runs its [action](/concepts/action-props#action) and decides when the state is committed. In a component with several parts it is usually the `Root`. A component with a single element, such as a Toggle, owns its own state.",
          },
          {
            id: "trigger",
            term: "Trigger",
            definition:
              "A part that the user acts on to change the state, such as a button, a tab, a summary or a checkbox. Some components have a part named `Trigger`, but the term covers more than those.",
          },
          {
            id: "pure-trigger",
            term: "Pure trigger",
            definition:
              "A trigger that changes no state of its own. It runs a task, such as saving, closing or confirming. See [A second click while pending](#second-click).",
          },
          {
            id: "content-region",
            term: "Content region (panel)",
            definition:
              "A part that shows the content belonging to a state, such as the content of the selected tab or of an open dialog. The docs call it a **panel** when the part is named `Panel`.",
          },
          {
            id: "committed",
            term: "Committed value",
            definition:
              "The value that the application has accepted. For a controlled component, it is the controlled prop. For an uncontrolled one, it is the component's own state, written after the action succeeded, or at once if there is no action prop. Content regions show the committed value.",
          },
          {
            id: "optimistic",
            term: "Optimistic value",
            definition:
              "The value that the user asked for, shown before the action has finished. The library implements it with React's `useOptimistic`.",
          },
          {
            id: "pending",
            term: "Pending",
            definition:
              "True from the user's interaction until the render that ends the action has committed, including any Suspense wait. A change without an action is pending too, while its content region is not ready yet. The exceptions are Field and Form, which are pending while the form submits, as `useFormStatus` reports it.",
          },
          {
            id: "rollback",
            term: "Rollback",
            definition:
              "The return from the optimistic value to the committed one. It happens when the action ends and the new value is not committed, because the action rejected or because a controlled component's value was not adopted.",
          },
        ]}
      />

      <h3>Triggers are optimistic, content is committed</h3>
      <p>
        A trigger shows the optimistic value, so the user sees their click take effect at once. A
        content region shows the committed value, so the old content stays on screen while the new
        content loads. During that time, the state owner and the trigger are marked pending. When
        the new content is ready, it replaces the old content in one commit.
      </p>
      <p>
        The two differ because of how React handles Suspense. React renders an optimistic update
        synchronously, and a synchronous render that suspends shows the nearest Suspense fallback.
        If a content region followed the optimistic value, every choice that loads data would flash
        a fallback.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>A Tabs has all three kinds of parts:</p>
        <ul>
          <li>
            <code>Tabs.Root</code> is the state owner.
          </li>
          <li>
            <code>Tabs.Tab</code> and <code>Tabs.Indicator</code> show the optimistic selection. A
            Tab exposes it as <code>aria-selected</code> and <code>data-selected</code>.
          </li>
          <li>
            <code>Tabs.Panel</code> is the content region, and shows the committed selection.
          </li>
        </ul>
        <p>
          In the tabs below, each switch waits for a save. The indicator and the tab colour move at
          once, and the panel changes when the save resolves. Every third save fails, and everything
          rolls back.
        </p>
        <Example file="TabsSaved.tsx" css="tabs.css">
          <TabsSaved />
        </Example>
      </ConceptExample>
      <p>This has two consequences for triggers:</p>
      <ul>
        <li>
          Content that a trigger's <code>children</code> function renders must not suspend, unless
          it has its own Suspense boundary.
        </li>
        <li>
          A <code>{"<ViewTransition>"}</code> does not animate a trigger, because an optimistic
          update is a synchronous commit. Animate the trigger with a CSS <code>transition</code> on
          its data attribute. See{" "}
          <a href="/concepts/transitions#what-animates-when">What animates when</a>.
        </li>
      </ul>
      <p>
        Each component page lists which of its parts show which value in its{" "}
        <strong>Optimistic and pending</strong> section and its data attributes table.
      </p>

      <h3>
        Where <code>data-pending</code> lands
      </h3>
      <ul>
        <li>
          <strong>On the state owner</strong>, while its action is pending or while its content
          region is not ready. If the change has no action, an action that is pending elsewhere in
          the app does not count.
        </li>
        <li>
          <strong>On the trigger that the user is waiting for.</strong> That is the trigger that
          started the action, or the one whose optimistic value differs from the committed one. A
          decorative part that follows the trigger, such as an indicator, may have it too.
        </li>
        <li>
          <strong>On a part that closes its popup</strong>, such as a <code>Dialog.Close</code>, an{" "}
          <code>AlertDialog.Action</code> or a closing <code>Menu.Item</code>. It has{" "}
          <code>data-pending</code> from the click until the popup has closed, whether or not it has
          an <code>action</code>. This shows the user that the click was heard, even if the Trigger
          is out of sight behind a modal dialog. Without an <code>action</code>, the part never gets{" "}
          <code>aria-disabled</code>.
        </li>
        <li>
          <strong>Never on a content region.</strong> A content region shows either the committed
          value or nothing. To dim the old content while the next one loads, select through the
          state owner.
        </li>
        <li>
          <strong>Never for a fact.</strong> A <a href="/concepts/action-props#fact">fact</a> is a
          change that has already happened, such as a popup that the user dismissed with Escape. The
          popup, <code>data-open</code> and the committed state all change at once, so nothing is
          pending. See{" "}
          <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a>.
        </li>
      </ul>
      <p>
        The <code>className</code>, <code>style</code> and <code>children</code> props also accept a
        function of the part's state, and the same values are available there. The pending flag is{" "}
        <code>state.pending</code>. The value has the state's own name, such as{" "}
        <code>state.pressed</code>, <code>state.selected</code> or <code>state.open</code>.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          <code>data-pending</code> is on <code>Tabs.Root</code> and on the <code>Tabs.Tab</code>{" "}
          that is the optimistic selection; <code>Tabs.Indicator</code> mirrors the Root. The panels
          never get it, so the CSS selects through the Root:
        </p>
        <CodeBlock language="css">{`.tabs[data-pending] .panel { opacity: 0.6; transition: opacity 150ms 150ms; }
.tab[data-pending]::after { content: ""; /* spinner */ }`}</CodeBlock>
        <CodeBlock>{`<Tabs.Tab value="billing">
  {({ pending }) => <>Billing{pending && <Spinner />}</>}
</Tabs.Tab>`}</CodeBlock>
      </ConceptExample>

      <h3 id="second-click">A second click while pending</h3>
      <p>
        A trigger that changes a state takes every click. A second click on a pending trigger is a
        new request: the optimistic value follows it, and the latest one wins. See{" "}
        <a href="/concepts/action-props#overlapping-actions">Overlapping actions</a>.
      </p>
      <p>
        A <a href="#pure-trigger">pure trigger</a> has no value to change. Its{" "}
        <code>whilePending</code> prop decides what a second click, Enter or Space does while its
        own action is pending:
      </p>
      <ul>
        <li>
          <code>{'"run"'}</code> runs the action again. The part shows <code>data-pending</code>{" "}
          until every run has settled. It does not get <code>aria-disabled</code>, because it still
          acts.
        </li>
        <li>
          <code>{'"ignore"'}</code> drops the activation and cancels its default action, such as a
          link's navigation or a form submission. The part has <code>{'aria-disabled="true"'}</code>{" "}
          for as long as it has <code>data-pending</code>, so a screen reader announces it as
          unavailable.
        </li>
      </ul>
      <p>The default depends on whether the library does something after your action:</p>
      <ul>
        <li>
          <strong>
            <code>{'"run"'}</code> when it does not.
          </strong>{" "}
          For example, a <code>Button</code> runs your action on every click, because only you know
          whether two overlapping runs are a mistake, as for Save, or the point, as for a counter.
        </li>
        <li>
          <strong>
            <code>{'"ignore"'}</code> when it closes something.
          </strong>{" "}
          For example, a <code>Dialog.Close</code> closes its dialog, a <code>Menu.Item</code> its
          menu and a <code>Toast.Action</code> its toast. The first click already leads to that
          close, so a second one is dropped. If you turn the close off with{" "}
          <code>{"closeOnActivate={false}"}</code>, the default is <code>{'"run"'}</code> again.
        </li>
      </ul>
      <p>
        A closing part with <code>{'whilePending="run"'}</code> closes once, when its last run has
        settled. It closes only if the latest run resolved. In either mode, a rejection leaves the
        dialog, menu or toast open.
      </p>
      <p>No part is ever natively disabled while pending, so focus stays where it is.</p>
      <ConceptExample component="Button" href="/components/button">
        <p>
          A counter needs every click. A Save must not run twice, so it opts in to{" "}
          <code>{'"ignore"'}</code>:
        </p>
        <CodeBlock>{`<Button action={async () => { await incrementOnServer(); }}>+1</Button>  // every click runs
<Button action={save} whilePending="ignore">Save</Button>                // one save at a time`}</CodeBlock>
        <p>
          With <code>{'"run"'}</code>, the runs overlap, and their errors follow{" "}
          <a href="/concepts/action-props#overlapping-actions">the usual rule</a>. If the latest run
          rejects, its error reaches the Error Boundary. The error of an older run goes to{" "}
          <code>reportError</code>.
        </p>
        <p>
          If the runs must happen one after another, each with the result of the one before, use{" "}
          <code>useActionState</code> and call its dispatch function from the action.
        </p>
      </ConceptExample>

      <h3>Rollback</h3>
      <p>
        When an action ends and the new value is not committed, the optimistic value rolls back to
        the committed one. This happens when the action rejects, or when you do not adopt the value
        of a controlled component. You have nothing to undo by hand, because an uncontrolled
        component writes its state only after success.
      </p>

      <h3>Assistive technology</h3>
      <p>
        The ARIA state of a trigger, such as <code>aria-pressed</code> or <code>aria-selected</code>
        , follows the optimistic value. The checked state of a native input does too. Screen reader
        users therefore get the same immediate feedback as sighted users.
      </p>
      <p>
        The exception is a state that HTML gives to a native element on which the ARIA attribute is
        not allowed. Assistive technology then hears the committed state, and the optimistic data
        attribute is only visual. For example, this applies to an{" "}
        <a href="/components/accordion">Accordion</a>, and the component's page says so.
      </p>
      <p>
        A popup's trigger and the input of a Combobox are similar: assistive technology hears
        whether the popup is shown, while <code>data-open</code> is the optimistic state. See{" "}
        <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a>.
      </p>

      <h3 id="testing">Testing pending state</h3>
      <p>
        A trigger whose label depends on <code>pending</code> changes its accessible name while the
        action runs. For example, a button named "Close" becomes "Closing…". A query by role and
        name then stops matching in the middle of the test.
      </p>
      <p>
        A Playwright locator is affected every time, because it runs its query again on each use. In
        Testing Library, a query returns the element itself, so an element that you queried before
        the click stays usable.
      </p>
      <p>You can keep the name stable in two ways:</p>
      <ul>
        <li>
          Keep the pending indicator out of the name. Use a label that does not change, and add an{" "}
          <code>aria-hidden</code> spinner while <code>pending</code>.
        </li>
        <li>
          Give the trigger an <code>aria-label</code> that does not change, and match that name in
          the test.
        </li>
      </ul>
      <p>
        This example uses an <code>aria-label</code> on a Popover's Close button, tested with
        Playwright:
      </p>
      <CodeBlock>{`// The name stays "Close" while the label reads "Closing…".
<Popover.Close aria-label="Close" action={save}>
  {({ pending }) => (pending ? "Closing…" : "Close")}
</Popover.Close>

const close = page.getByRole("button", { name: "Close", exact: true });
await close.click();
await expect(close).toHaveAttribute("data-pending");`}</CodeBlock>
    </DocPage>
  );
}
