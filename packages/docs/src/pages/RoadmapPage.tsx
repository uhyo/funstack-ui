import { DocPage } from "../components/DocPage.js";

export function RoadmapPage() {
  return (
    <DocPage
      title={"Roadmap & changelog"}
      description={
        "How stable FUNSTACK UI is, what changes in the next release, and what is planned."
      }
    >
      <p className="page-intro">
        FUNSTACK UI is in beta. This page says what that means for you, what changes in the next
        release, and what is planned.
      </p>
      <h3 id="stability">Stability</h3>
      <p>
        The current releases are betas (<code>0.1.0-beta.N</code>). The API is believed complete,
        and has been tried by building apps with it, but nobody uses it in production yet.
      </p>
      <ul>
        <li>
          <strong>Breaking changes are still allowed.</strong> Each one is in the release notes,
          with what to change.
        </li>
        <li>
          <strong>There is no deprecation period.</strong> Read the release notes before you
          upgrade.
        </li>
        <li>
          <strong>
            An <code>experimental_*</code> prop is removed
          </strong>{" "}
          when its platform feature has shipped in every engine. This is a breaking change too. See{" "}
          <a href="/concepts/experimental">Experimental features</a>.
        </li>
      </ul>
      <h3>Changelog</h3>
      <p>
        Every release is on{" "}
        <a href="https://github.com/uhyo/funstack-ui/releases">GitHub Releases</a>. Until 1.0,{" "}
        <code>npm install @funstack/ui</code> installs the newest one, also if it is a beta.
      </p>
      <h3 id="next-release">Changes in the next release</h3>
      <p>
        Most of these changes come from{" "}
        <a href="https://github.com/uhyo/funstack-ui/issues/329">#329</a>, and most of them let you
        delete code.
      </p>
      <p>
        <strong>New components</strong>
      </p>
      <ul>
        <li>
          <a href="/components/calendar">Calendar</a>, one month of days from which the user picks
          one. It is the first component that needs <a href="/concepts/dates">Temporal</a>: a server
          that renders it must run Node 26 or a polyfill.
        </li>
      </ul>
      <p>
        <strong>Failed actions</strong>
      </p>
      <ul>
        <li>
          The error of an action goes to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>, and not to an Error Boundary.
          Render one at the root of your app. To keep the old behaviour, throw the error again in{" "}
          <code>onError</code>.
        </li>
        <li>
          A toast with <code>{'type: "error"'}</code> or <code>{'priority: "high"'}</code> no longer
          waits behind other toasts. Up to <code>limit</code> of them show in addition to the
          others, so leave room for twice the <code>limit</code>, or let the Viewport scroll.
        </li>
        <li>
          After a failed save, a TextField and a NumberField keep the typed text, and the Form of a
          dialog stays open. To go back to the saved text, call <code>details.reject()</code>.
        </li>
      </ul>
      <p>
        <strong>Order of calls</strong>
      </p>
      <ul>
        <li>
          A component{" "}
          <a href="/concepts/action-props#overlapping-actions">makes one call at a time</a>. Delete
          your own queues, and code that ignores old responses. Compute new state with a function:{" "}
          <code>{"setTags((tags) => tags.filter(…))"}</code>.
        </li>
        <li>
          A button ignores a second click while its action is pending, and a form ignores a second
          submit with the same data. Delete your own guards. If every click must run, set{" "}
          <code>{'whilePending="run"'}</code>.
        </li>
        <li>An action no longer waits for an action of another component.</li>
        <li>
          New: <a href="/components/exclusive-actions">ExclusiveActions</a> is for buttons that must
          not run together, such as Approve and Reject. Delete your shared <code>busy</code> flag.
        </li>
      </ul>
      <p>
        <strong>Overlays</strong>
      </p>
      <ul>
        <li>
          A menu <a href="/components/menu#how-it-works">closes when an item is chosen</a>, and does
          not wait for the item's <code>action</code>. The Trigger has <code>data-pending</code>{" "}
          until the action has settled, so give it a style for that. The items stay mounted that
          long. A failed action, or <code>details.reject()</code>, no longer keeps the menu open. To
          close the menu after the work, see{" "}
          <a href="/components/menu#close-after-work">Close the menu when the work has succeeded</a>
          .
        </li>
        <li>
          A <a href="/components/context-menu#pending-item">context menu</a> starts with new items
          each time it opens or moves, also with <code>keepMounted</code>. An uncontrolled checkbox
          or radio item then loses its value, so control it.
        </li>
        <li>
          <p>
            <code>onOpenChange</code> is removed from every overlay. <code>openChangeAction</code>{" "}
            is the one callback: it is asked before an open or a part's close, and told a dismissal
            such as Escape. The new{" "}
            <a href="/concepts/browser-owned-state#request-or-fact">
              <code>details.kind</code>
            </a>{" "}
            is <code>{'"request"'}</code> or <code>{'"fact"'}</code>. To change your code:
          </p>
          <ul>
            <li>
              In a controlled overlay, rename the prop: <code>{"openChangeAction={setOpen}"}</code>.
              A part's close then runs in a transition, so <code>transition</code> animates it, and
              you can refuse it.
            </li>
            <li>
              If you passed both props, write one function that checks <code>details.kind</code>.
              Calls do not overlap, so an Escape during an open's action is told only when that
              action has settled, and an Escape during a close that fails is told after the failure.
              Until then your <code>open</code> is still <code>true</code>, so{" "}
              <code>setOpen(true)</code> in your own code does nothing. The Trigger works. Do not
              await long work in <code>openChangeAction</code> after the popup is open. Start it
              separately.
            </li>
            <li>
              To hear only the dismissals, write{" "}
              <code>{'if (details.kind === "fact") onDismiss(details)'}</code>.
            </li>
            <li>
              To log, use the <a href="/concepts/event-log">EventLogProvider</a>.
            </li>
            <li>
              A Close part can wait for a transition of your own, such as a navigation. If a close
              must not wait, use your own button with{" "}
              <code>{"onClick={() => setOpen(false)}"}</code>.
            </li>
          </ul>
        </li>
        <li>
          If your <code>openChangeAction</code> does work for every <code>false</code>, it now also
          runs after Escape. Check <code>details.kind</code>.
        </li>
        <li>
          <code>openChangeAction</code> may be async, and may use a router's setter or{" "}
          <code>startTransition</code>.
        </li>
      </ul>
      <p>
        <strong>Tabs</strong>
      </p>
      <ul>
        <li>
          A panel that the user has visited{" "}
          <a href="/components/tabs#kept-panels">stays mounted, hidden</a>, with its state. To keep
          the old behaviour, set <code>{"keepMounted={false}"}</code> on the panel.
        </li>
        <li>
          In a form around the Tabs,{" "}
          <a href="/components/tabs#form-price">hidden panels stay active</a>: they render with
          every update, their effects go on, and data that loads in them can hold up the page. Set{" "}
          <code>{"keepMounted={false}"}</code> on a heavy panel without fields.
        </li>
        <li>
          Panels with <code>keepMounted</code> are{" "}
          <a href="/components/tabs#kept-panels">in the server HTML</a>. If such a panel loads data,
          put a <code>{"<Suspense>"}</code> inside it. Otherwise the page waits for the data.
        </li>
      </ul>
      <p>
        <strong>Forms</strong>
      </p>
      <ul>
        <li>
          After a refused submit, a call of <code>reportValidity()</code> in your own code{" "}
          <a href="/components/field#how-it-works">shows the message of the browser</a>. For a
          Listbox and a MultiSelect it returns <code>false</code> and shows nothing.
        </li>
        <li>
          In a form with <code>noValidate</code>, check at the start of <code>onSubmit</code>. After
          an <code>await</code>, <code>checkValidity()</code> no longer moves the focus to the
          invalid field.
        </li>
        <li>
          <code>valueCommitAction</code> and <code>completeAction</code> are{" "}
          <a href="/concepts/action-details#commit-valid">never called with an invalid value</a>,
          and their <code>details</code> have no <code>valid</code>. Delete the check.
        </li>
        <li>
          Invalid text now stays in a controlled field too. If the action must hear it, remove the
          constraint, and check the text in the action.
        </li>
        <li>
          A NumberField without a <code>step</code> accepts every number. For whole numbers, set{" "}
          <code>{"step={1}"}</code>.
        </li>
        <li>
          The action of a <code>Form.Root</code> can{" "}
          <a href="/components/field#how-it-works">return its errors</a>:{" "}
          <code>{"{ errors, error }"}</code>. Most forms then need no <code>useActionState</code>.
          If your action returns an object with one of these names for another purpose, it now
          counts as an error: the form is not reset, and an error that it cannot show goes to the{" "}
          <code>ActionErrorProvider</code>. Return another object.
        </li>
        <li>
          A form whose action returns errors shows them when that action has settled, and no longer
          waits for other pending actions. A form with <code>{"autoReset={false}"}</code> does not
          wait after a success either, unless it has the <code>errors</code> or <code>error</code>{" "}
          prop, or is in a <code>Dialog.Form</code>.
        </li>
        <li>
          A second submit with the same data is now ignored as long as the form is pending. Before,
          it could run again while the form waited for another action.
        </li>
        <li>
          <code>Form.Submit</code> can end before <code>useFormStatus()</code>, which waits for
          every pending action. Use <code>Form.Submit</code>, or the <code>pending</code> of the{" "}
          <code>Form.Root</code>.
        </li>
        <li>A Form that mounts again does not show the errors of the last submission.</li>
        <li>
          An error in the <code>errors</code> of a <code>Form.Root</code> blocks the form only until
          the user edits any control in it, and not until the edit of its own field. The message can
          then still show while the control is valid, so style <code>[data-invalid]</code>, and not{" "}
          <code>:invalid</code>.
        </li>
      </ul>
      <p>
        <strong>Combobox</strong>
      </p>
      <ul>
        <li>
          Enter picks the first match, because <code>autoHighlight</code> is on by default. For a
          list that does not filter by the text, set <code>{"autoHighlight={false}"}</code>. With{" "}
          <code>allowCustomValue</code>, a tag picker adds the typed text only when nothing matches.
          In single mode with <code>allowCustomValue</code>, the default is still off, and Enter
          uses the typed text.
        </li>
        <li>
          If you already used <code>autoHighlight</code>, opening the listbox without typing no
          longer makes the first option active.
        </li>
      </ul>
      <p>
        <strong>Disabled buttons</strong>
      </p>
      <ul>
        <li>
          A button that is disabled while it has the focus keeps the focus, with{" "}
          <code>aria-disabled</code> and not <code>disabled</code>. Style{" "}
          <code>[data-disabled]</code>, and not <code>:disabled</code>.
        </li>
      </ul>
      <h3>Planned</h3>
      <p>
        Ranges in the <a href="/components/calendar">Calendar</a>, a date field and a date picker.
        After them, more components, toward a full set. Ideas and bug reports are welcome as{" "}
        <a href="https://github.com/uhyo/funstack-ui/issues/new">new issues</a>.
      </p>
    </DocPage>
  );
}
