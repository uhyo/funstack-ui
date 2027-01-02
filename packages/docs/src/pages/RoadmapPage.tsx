import { DocPage } from "../components/DocPage.js";

export function RoadmapPage() {
  return (
    <DocPage
      title={"Roadmap & changelog"}
      description={
        "How stable FUNSTACK UI is, what changed in the newest release, and what is planned."
      }
    >
      <p className="page-intro">
        FUNSTACK UI is in beta. This page says what that means for you, what changed in the newest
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
        <strong>New components</strong>
      </p>
      <ul>
        <li>
          <a href="/components/date-field">DateField</a>, a text field that reads a date as the user
          types it. It needs <a href="/concepts/dates">Temporal</a>, as the Calendar does.
        </li>
        <li>
          <a href="/components/date-picker">DatePicker</a>, a DateField with a calendar in a
          popover. A typed and a picked day call the same action.
        </li>
      </ul>
      <p>
        <strong>Combobox</strong>
      </p>
      <ul>
        <li>
          A form is no longer submitted while the Input shows a{" "}
          <a href="/components/combobox#search-refused">search text that is not the selection</a>.
          The browser's "select an item" message is shown.
        </li>
        <li>
          With <code>allowCustomValue</code>, the typed text is submitted without waiting until the
          user leaves the field.
        </li>
        <li>
          Emptying the Input now clears the selection in every Combobox with a single selection. The
          text used to go back to the label of the selected option.
        </li>
      </ul>
      <p>
        <strong>Field</strong>
      </p>
      <ul>
        <li>
          An <a href="/components/field#how-it-works">error</a> no longer appears or disappears
          while a mouse button or a finger is down. A press on a button below the field is then not
          lost when the error changes the layout.
        </li>
      </ul>
      <p>
        <strong>Forms</strong>
      </p>
      <ul>
        <li>
          <strong>Breaking:</strong> after a successful submission, the form is{" "}
          <a href="/components/field#edited-since">no longer reset if the user has edited it</a>{" "}
          since the submit. What they typed meanwhile stays, and the next submit sends it. To empty
          a field at every submit, clear it in <code>onSubmit</code>, as in the{" "}
          <a href="/components/field#message-box">message box recipe</a>. The form of a dialog that
          closes is reset as before.
        </li>
        <li>
          While the user types in a <a href="/components/number-field">NumberField</a>, the form has
          the typed number, and not the last one: <code>requestSubmit()</code> submits it, and the{" "}
          <code>validate</code> of a Field gets it at every key. So once the user has left the
          field, it can show an error while they type: <code>1</code> on the way to <code>12</code>,
          if the minimum is 2. In your tests, give the input the focus before you type: text without
          the focus is committed at once.
        </li>
      </ul>
      <p>
        <strong>Overlays</strong>
      </p>
      <ul>
        <li>
          The second click of a{" "}
          <a href="/concepts/browser-owned-state#double-click">double click</a> that closes a popup
          or a dialog no longer presses what is under it. End-to-end tests that click twice at the
          same place within 500 ms need a change.
        </li>
        <li>
          A double click on the Close or the Action of a <a href="/components/toast">Toast</a> no
          longer dismisses the next toast, or runs its action, too. To let the user close many
          toasts, add a <a href="/components/toast#clear-all">button that clears all of them</a>.
        </li>
      </ul>
      <h3 id="beta-30">Changes in 0.1.0-beta.30</h3>
      <p>
        These are the new components, and the changes that can need work in your app. The{" "}
        <a href="https://github.com/uhyo/funstack-ui/releases">release notes</a> have the rest, and
        the changes of earlier releases.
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
        <li>
          <a href="/components/exclusive-actions">ExclusiveActions</a> is for buttons that must not
          run together, such as Approve and Reject. Delete your shared <code>busy</code> flag.
        </li>
      </ul>
      <p>
        <strong>Overlays</strong>
      </p>
      <ul>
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
        <strong>Forms</strong>
      </p>
      <ul>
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
      </ul>
      <h3>Planned</h3>
      <p>
        Ranges of dates in the <a href="/components/calendar">Calendar</a>, the{" "}
        <a href="/components/date-field">DateField</a> and the{" "}
        <a href="/components/date-picker">DatePicker</a>. After them, more components, toward a full
        set. Ideas and bug reports are welcome as{" "}
        <a href="https://github.com/uhyo/funstack-ui/issues/new">new issues</a>.
      </p>
    </DocPage>
  );
}
