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
      <h3 id="next">Changes in the next release</h3>
      <p>
        <strong>Forms</strong>
      </p>
      <ul>
        <li>
          <strong>Breaking:</strong> after a form reset, every control holds the reset value,
          without <code>data-unsaved</code> or an error, also if that value is invalid. An example
          is a <code>required</code> field that becomes empty. TextField, NumberField, Slider,
          DateField and DatePicker now tell their action in this case too. The action gets{" "}
          <code>details.valid</code>, which is <code>false</code> only then. If your action saves,
          add <a href="/concepts/action-details#commit-valid">one line</a>:{" "}
          <code>if (!details.valid) return details.reject();</code>.
        </li>
        <li>
          <strong>Breaking:</strong> a text that was not saved gives way when the controlled{" "}
          <code>value</code> changes and the user is not in the field. So a Clear button of yours
          also clears a half-entered date range. Before, the text stayed until the user pressed
          Escape. This holds for TextField, NumberField, Slider, DateField and DatePicker. While the
          user is in the field, the text stays, as before. See{" "}
          <a href="/components/text-field#a-value-that-changes">A value that changes</a>.
        </li>
      </ul>
      <p>
        <strong>Fixed</strong>
      </p>
      <ul>
        <li>
          If the action of a RadioGroup, a CheckboxGroup or a Slider refuses a form reset at once,
          with <code>details.reject()</code>, the control shows the saved value again. Before, it
          showed the reset value.
        </li>
        <li>
          When the user presses Enter in an invalid field and the focus stays there, a screen reader
          hears the text that your <code>Field.Error</code> shows, such as your translation. Before,
          it heard the browser's message.
        </li>
      </ul>
      <h3 id="beta-32">Changes in 0.1.0-beta.32</h3>
      <p>
        <strong>New</strong>
      </p>
      <ul>
        <li>
          <strong>Ranges of dates.</strong> With <code>selectionMode="range"</code>, a{" "}
          <a href="/components/calendar#ranges">Calendar</a>, a{" "}
          <a href="/components/date-field#ranges">DateField</a> and a{" "}
          <a href="/components/date-picker#ranges">DatePicker</a> have a first and a last day, and
          your action runs once for both.
        </li>
      </ul>
      <p>
        <strong>Breaking changes</strong>
      </p>
      <ul>
        <li>
          <strong>Types only.</strong> <code>CalendarRootProps</code>,{" "}
          <code>DateFieldRootProps</code> and <code>DatePickerRootProps</code> are now unions. If
          you extend one of them with an <code>interface</code>, or pass it on with{" "}
          <code>Omit</code>, use <code>CalendarRootSingleProps</code>,{" "}
          <code>DateFieldRootSingleProps</code> or <code>DatePickerRootSingleProps</code>.
        </li>
      </ul>
      <p>
        <strong>Fixed</strong>
      </p>
      <ul>
        <li>
          A pick in a DatePicker dismisses the server error of its Field. Before, the error about
          the old day stayed.
        </li>
      </ul>
      <h3 id="beta-31">Changes in 0.1.0-beta.31</h3>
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
          Code that submits the same data again after every save needs{" "}
          <code>{"autoReset={false}"}</code>.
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
      <h3>Planned</h3>
      <p>
        More components, toward a full set. Ideas and bug reports are welcome as{" "}
        <a href="https://github.com/uhyo/funstack-ui/issues/new">new issues</a>.
      </p>
    </DocPage>
  );
}
