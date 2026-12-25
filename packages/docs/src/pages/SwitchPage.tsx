import { CodeBlock } from "../components/CodeBlock.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { ACTION_WAITS, renderProp, stylingProps } from "./shared-props.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { SwitchForm } from "../examples/SwitchForm.js";
import { SwitchSettings } from "../examples/SwitchSettings.js";

export function SwitchPage() {
  return (
    <DocPage
      title="Switch"
      description="An on/off switch rendered as a native <input type=checkbox role=switch>: optimistic checked state, data-pending while checkedChangeAction runs, native form participation."
    >
      <p className="page-intro">
        A Switch is an on/off control that follows the WAI-ARIA Switch pattern. It is a real{" "}
        <code>{'<input type="checkbox" role="switch">'}</code>, so it takes part in forms like any
        checkbox. It shows the new state at once, and carries <code>data-pending</code> while{" "}
        <code>checkedChangeAction</code> runs.
      </p>

      <Example file="SwitchSettings.tsx" css="switch.css">
        <SwitchSettings />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Switch } from "@funstack/ui/switch";

<label>
  <Switch checkedChangeAction={saveNotifications} />
  Email notifications
</label>`}</CodeBlock>
      <p>
        A Switch is a single <code>{"<input>"}</code>, so it has no Thumb and no Label part. You can
        style it in two ways:
      </p>
      <ul>
        <li>
          With <code>appearance: none</code>, the input is the track and <code>::before</code> is
          the thumb.
        </li>
        <li>
          Hide the input with a clip, and style a sibling through <code>label:has(:checked)</code>.
        </li>
      </ul>
      <p>
        Name it with your own <code>{"<label>"}</code>, either around it or with{" "}
        <code>htmlFor</code>. A click on the label toggles the Switch, before hydration too.
      </p>

      <h3 id="props">Props</h3>
      <PropsTable
        rows={[
          {
            name: "checked",
            type: "boolean",
            description: "Controlled checked state. undefined means uncontrolled.",
          },
          {
            name: "defaultChecked",
            type: "boolean",
            default: "false",
            description:
              "Initial checked state in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "checkedChangeAction",
            type: "ChangeAction<boolean, SwitchCheckedChangeDetails>",
            description: (
              <>
                Called with the next checked state on every change, inside the Switch's transition.
                Sync, async or a Server Function; rejections reach the nearest Error Boundary.{" "}
                <code>details.reason</code> is <code>"activate"</code> for the user (
                <code>event</code> is the native <code>click</code>, for Space and label clicks too)
                or <code>"platform"</code> for a form reset (<code>event</code> is the{" "}
                <code>reset</code> event) or a change found at hydration (<code>event</code> is{" "}
                <code>undefined</code>). <code>details.valid</code>: the control would be valid with
                the requested value (
                <a href="/components/field#details-valid">
                  native constraints and the Field's <code>validate</code>
                </a>
                ); information only, the change is dispatched anyway. {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`, or the enclosing `Field.Root`'s; never dispatches. A disabled switch is not submitted.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              'The switch stays focusable and is submitted, but the user cannot change it: a click or Space does nothing and dispatches nothing. The `readOnly` of the enclosing `Field.Root` has the same effect. Rendered as `aria-readonly="true"` and `data-readonly`, because HTML has no read-only checkbox. While read-only, `required` is not rendered, so the switch never blocks a submission. A click before hydration is undone at mount. `disabled` wins when both are set.',
          },
          {
            name: "value",
            type: "string",
            default: '"on"',
            description: "Submitted with the form when checked (platform default).",
          },
          ...stylingProps("SwitchState"),
          renderProp(
            "input",
            "SwitchState",
            'It must keep an `<input type="checkbox">` (development warning otherwise); the function form may render siblings next to it.',
          ),
        ]}
      />
      <PartFacts
        state={
          "`SwitchState` is `{ checked, pending, disabled, readOnly, invalid }`. `checked` is optimistic. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field."
        }
        owned={
          "`type`, `role`, `checked`, `defaultChecked`, `disabled`, `aria-readonly` (while read-only), `data-checked`, `data-pending`, `data-disabled`, `data-readonly`; `aria-checked` and `readOnly` are removed, and `required` while read-only; `onChange` is merged, and the handler of a `render` element runs first. Inside a `Field.Root` also `id`, `name`, `required`, `aria-invalid`, `aria-describedby` and `data-invalid`, and `disabled` / `name` / `required` default from the Field."
        }
        note={
          "Every other `<input>` prop passes through, such as `name`, `required`, `form`, `id` and `autoFocus`. There is no `transition` prop: animate the change with CSS on `:checked`. In development, a switch with no accessible name logs a warning. Name it with a `<label>`, `aria-label` or `aria-labelledby`."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Pseudo-class", "Meaning"]}
        rows={[
          [
            "`data-checked`",
            "Switch",
            "`:checked`",
            "Optimistic checked state. The two always agree.",
          ],
          ["`data-pending`", "Switch", "–", "`checkedChangeAction` is in flight."],
          [
            "`data-disabled`",
            "Switch",
            "`:disabled`",
            "The `disabled` prop (or the Field's). Only `:disabled` also sees `<fieldset disabled>`.",
          ],
          [
            "`data-readonly`",
            "Switch",
            "–",
            "The `readOnly` prop (or the Field's). `:read-only` always matches a checkbox input, so it tells nothing.",
          ],
          [
            "`data-invalid`",
            "Switch",
            "`:user-invalid`",
            "Inside a `Field.Root`: the Field shows an error for the switch.",
          ],
          ["–", "Switch", "`:required`, `:focus-visible`", "Platform only; no attribute."],
        ]}
      />
      <p>
        A wrapper around the Switch can use <code>:has(:checked)</code>, which works without
        JavaScript.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          ["Space", "Toggles (native)."],
          ["Click (the switch or its label)", "Toggles (native)."],
          ["Enter", "Does not toggle (native); may submit the form."],
          ["Tab", "Focusable unless disabled (read-only included)."],
          [
            "Read-only",
            "Space, a click and a label click change nothing and fire no `input` / `change`; focus stays.",
          ],
        ]}
      />
      <ul>
        <li>
          The library installs no key handler, because the browser turns every activation into a{" "}
          <code>click</code>.
        </li>
        <li>
          Assistive technology hears the change at once, because it reads the native checked state,
          which is the optimistic value. The Switch never sets <code>aria-checked</code>, which is
          not allowed on a native input.
        </li>
        <li>Keep the label the same in both states. The state is already announced.</li>
        <li>
          The input is not disabled while pending. A second click reverses the first; the latest
          wins.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-switch`, with `fsui-switch-check` or `fsui-switch-uncheck`. The Switch has no `transition` prop. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "`:checked` and `data-checked` change at the click, and assistive technology hears the new state at once. `data-pending` is on the Switch while `checkedChangeAction` runs. Animate the change with CSS on `:checked`."
        }
      >
        <h4>What happens on a click</h4>
        <ol>
          <li>
            The user clicks. The browser changes the input, and the Switch calls{" "}
            <code>{'checkedChangeAction(next, { reason: "activate" })'}</code>.{" "}
            <code>data-checked</code> and <code>data-pending</code> change at the same time.
          </li>
          <li>
            If the action resolves, <code>data-pending</code> goes away. An uncontrolled Switch
            commits the value. A controlled one shows your <code>checked</code>.
          </li>
          <li>
            If it rejects, the input shows the old value again, and the error reaches the nearest
            Error Boundary. The "Beta features" row above does this.
          </li>
        </ol>
        <p>
          Do not call <code>details.event.preventDefault()</code> to veto a change. The browser
          would undo the click, and the input would then disagree with <code>data-checked</code>{" "}
          while the action is pending. In development, this logs a warning. To veto, use controlled
          mode and do not <a href="/concepts/action-props#adopt">adopt</a> the value.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={"No content region; nothing the Switch renders suspends."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The browser changes a native `<input>` before any JavaScript runs. A form reset and clicks before hydration reach `checkedChangeAction` with `reason: "platform"`.'
        }
      >
        <h4 id="the-platform-paths">
          The <a href="/concepts/browser-owned-state#platform-path">platform paths</a>
        </h4>
        <p>
          The browser can change the Switch without a click that the library hears. Both cases reach{" "}
          <code>checkedChangeAction</code> with <code>{'reason: "platform"'}</code>:
        </p>
        <ul>
          <li>
            <strong>A form reset</strong>, from a reset button, from <code>form.reset()</code> or
            from React's automatic reset after a successful <code>{"<form action>"}</code>. An
            uncontrolled Switch returns to the latest <code>defaultChecked</code>, so a form that
            was re-rendered with saved data resets to that data. For a controlled Switch, the action
            receives the value that it had when it mounted, and you decide whether to adopt it.
          </li>
          <li>
            <strong>A click before hydration</strong>, or form state that Firefox restored on
            reload. When the Switch hydrates, it finds that the DOM differs from its state and
            dispatches once, with no event.
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="before-hydration"
        summary={
          'Clicking, Space, labels, `required` and form submission work, because it is a native checkbox. If the user changed the Switch before hydration, it calls `checkedChangeAction` once, with `reason: "platform"`.'
        }
      >
        <h4>Plain HTML</h4>
        <p>
          If a switch only posts with its form, a Server Component can render the native input
          itself, with no library code for it:
        </p>
        <CodeBlock>{`// A Server Component: no import from @funstack/ui.
<label>
  <input type="checkbox" role="switch" name="notifications" defaultChecked={user.notifications} />
  Email notifications
</label>`}</CodeBlock>
        <p>
          <code>{'role="switch"'}</code> gives it the semantics of a switch in every engine. To draw
          it as a switch, set <code>appearance: none</code>, and style it on <code>:checked</code>,{" "}
          <code>:disabled</code> and <code>:focus-visible</code>.
        </p>
        <p>
          The HTML <code>switch</code> attribute changes only the look, and only in Safari 17.4 and
          later. If you add it, write <code>{'switch=""'}</code>, because React drops{" "}
          <code>true</code> for an attribute that it does not know. <code>@types/react</code> has no
          type for it.
        </p>
        <p>
          Compared with <code>{"<Switch>"}</code>, the native input lacks the following:
        </p>
        <ul>
          <li>
            <code>checkedChangeAction</code>, so there is no transition, no{" "}
            <code>data-pending</code> and no rollback.
          </li>
          <li>
            <code>data-checked</code> and <code>data-disabled</code>. Use <code>:checked</code> and{" "}
            <code>:disabled</code>.
          </li>
          <li>React state. A change by the user is only in the DOM.</li>
          <li>
            The integration with <a href="/components/field">Field</a>. You must connect the id,
            label, description and error by hand.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="SwitchForm.tsx" css="switch.css">
        <SwitchForm />
      </Example>
      <p>
        A Switch with a <code>name</code> posts <code>name=value</code> when it is checked, like a
        checkbox. It needs no action for that.
      </p>

      <h4>Server Functions and forms</h4>
      <p>
        The Switch's own action and the{" "}
        <a href="/concepts/action-props#form-channel">form's action</a> are independent. A Server
        Component can use either, or both on the same Switch:
      </p>
      <CodeBlock>{`// Autosave on change: a per-switch action with data-pending.
<Switch defaultChecked={user.notifications} checkedChangeAction={setNotifications} />

// Native submission: posted with the form, pending is the form's.
<form action={saveSettings}>
  <Switch name="notifications" defaultChecked={user.notifications} />
  <SubmitButton />
</form>`}</CodeBlock>
      <Table
        head={["", "checkedChangeAction={serverFn}", "<form action={serverFn}> + name"]}
        rows={[
          ["Runs", "on every change, in the Switch's transition", "on submit, in the form's"],
          [
            "Pending",
            "`data-pending` on the Switch",
            "`useFormStatus()` in the form; the Switch shows nothing",
          ],
          ["Receives", "`(next, details)`, `details.event` undefined", "`FormData`"],
          ["Rollback", "optimistic value reverts on rejection", "n/a"],
        ]}
      />
      <p>
        To submit the form on every change, use{" "}
        <code>{"checkedChangeAction={() => formRef.current?.requestSubmit()}"}</code>.
      </p>
      <p>
        A Switch with no action and no <code>checked</code> is a working native input before
        hydration and with JavaScript off.
      </p>
    </DocPage>
  );
}
