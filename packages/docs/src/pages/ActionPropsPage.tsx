import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Term, Terms } from "../components/Concept.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";
import { CheckboxReject } from "../examples/CheckboxReject.js";
import { ToggleErrors } from "../examples/ToggleErrors.js";

export function ActionPropsPage() {
  return (
    <DocPage
      title="Action props"
      description={
        "FUNSTACK UI components take action props instead of event handlers. The component runs an action inside its own transition, awaits it, shows pending state, and rolls the change back if it fails."
      }
    >
      <p className="page-intro">
        FUNSTACK UI components take <strong>actions</strong> instead of event handlers. An action is
        a callback that the component runs inside a React transition and awaits. Because the
        component awaits it, it can show pending state while the action runs and roll the change
        back when the action fails. For example, a Toggle has <code>pressedChangeAction</code> where
        you may expect <code>onClick</code> or <code>onChange</code>.
      </p>
      <p>
        Some components, such as every popup that you can control, also have an{" "}
        <a href="#handlers">
          <code>on*</code> handler
        </a>
        . A handler reports a change that has already happened, such as a popup that the browser
        closed when the user pressed Escape.
      </p>
      <p>
        An <Term id="action">action</Term> is a function prop that the component calls when the user
        or the browser asks for a change or a task. The component starts a React transition for the
        call. A transition is React's way to mark an update as non-urgent, so that React can keep
        the current UI on screen while it prepares the update. See{" "}
        <a href="/concepts/transitions">Transitions &amp; ViewTransition</a>.
      </p>
      <p>
        To <Term id="dispatch">dispatch</Term> is to make one such request: the component calls the
        action once. Each click, key press or browser event that asks for a change is one dispatch.
      </p>

      <h3 id="terms">Terms</h3>
      <Terms
        items={[
          {
            id: "settle",
            term: "Settle",
            definition:
              "An action settles when its promise resolves or rejects. A synchronous action settles when it returns. `data-pending` stays on until the action has settled and the resulting render has committed.",
          },
          {
            id: "adopt",
            term: "Adopt",
            definition:
              "To adopt a dispatched value is to set your state to it, so that a controlled component receives it as its controlled prop. Do this in the synchronous part of the action, or inside `startTransition` after an `await`.",
          },
          {
            id: "veto",
            term: "Veto",
            definition:
              "To veto a change is to not adopt the dispatched value of a controlled component. When the action settles, the component shows its committed value again. Only a [request](#request) can be vetoed. A [dismissal](/concepts/browser-owned-state#dismissal), such as Escape on a popup, is a [fact](#fact) and cannot.",
          },
          {
            id: "urgent-update",
            term: "Urgent update",
            definition:
              "A state update outside any transition. React renders it at once and does not hold it back for a pending transition. For example, a `setState` in an event handler is urgent unless you wrap it in `startTransition`.",
          },
          {
            id: "form-channel",
            term: "Form channel",
            definition:
              "React's own form machinery: `<form action>`, `useFormStatus`, `useActionState` and the automatic reset after a successful action. It is independent of a control's change action. See [Form actions are a separate channel](#form-actions).",
          },
        ]}
      />

      <h3>Naming</h3>
      <p>
        A state that you can control always comes with three props. For a state named <code>x</code>
        :
      </p>
      <ul>
        <li>
          <code>x</code> is the current value. Pass it to make the component{" "}
          <strong>controlled</strong>: your state decides the value.
        </li>
        <li>
          <code>defaultX</code> is the initial value of an <strong>uncontrolled</strong> component,
          which keeps the state itself.
        </li>
        <li>
          <code>xChangeAction</code> is the action that receives a requested change.
        </li>
      </ul>
      <ConceptExample component="Toggle" href="/components/toggle">
        <p>
          A Toggle's state is <code>pressed</code>, so its props are <code>pressed</code>,{" "}
          <code>defaultPressed</code> and <code>pressedChangeAction</code>.
        </p>
      </ConceptExample>
      <p>Some props do not follow this pattern:</p>
      <ul>
        <li>
          <strong>A part that performs a task instead of changing a state</strong> has a single prop
          named <code>action</code>. Such a part is called a{" "}
          <a href="/concepts/pending-and-optimistic#pure-trigger">pure trigger</a>. For example, the{" "}
          <code>action</code> of a <code>Dialog.Close</code> runs a task, and then the dialog
          closes.
        </li>
        <li>
          <strong>A state that only your code decides</strong> has a controlled prop alone, with no
          default and no action. For example, a Checkbox never changes its{" "}
          <code>indeterminate</code> state by itself, so there is nothing to dispatch.
        </li>
        <li>
          <strong>An action for a moment that is not a change of a state</strong> has a name of its
          own. For example, <code>valueCommitAction</code> of a Slider runs when the user has
          finished a change, and <code>removeAction</code> of a TagGroup when the user removes a
          tag.
        </li>
      </ul>
      <p>
        <code>undefined</code> always means "uncontrolled". For "nothing selected", pass{" "}
        <code>null</code>. A component cannot switch between controlled and uncontrolled after it
        has mounted: in development, it logs a warning.
      </p>

      <h3>Signature</h3>
      <CodeBlock language="typescript">{`type Action<Args extends readonly unknown[] = []> = (...args: Args) => unknown;

interface ActionDetails {
  /** The DOM event that caused the action, or undefined. */
  readonly event: Event | undefined;
}

/** What an action's details has and a handler's does not. */
interface Rejectable {
  /** Call before the action settles: the request counts as rejected, and nothing is thrown. */
  readonly reject: () => void;
}

type ChangeAction<T, Details extends ActionDetails = ActionDetails> =
  Action<[next: T, details: Details & Rejectable]>;`}</CodeBlock>
      <p>
        The first argument is the next value. The second is a <code>details</code> object, which
        holds:
      </p>
      <ul>
        <li>
          <code>event</code>: the native DOM event, not React's synthetic one.
        </li>
        <li>
          <a href="#reject">
            <code>reject()</code>
          </a>
          : a function that tells the component that the change failed.
        </li>
        <li>
          Fields of the component, such as{" "}
          <a href="#reason">
            <code>reason</code>
          </a>{" "}
          or the <code>returnValue</code> of a Dialog.
        </li>
      </ul>
      <p>
        A component awaits the promise that the action returns, and ignores any other return value.
        The return type is <code>unknown</code>, so you can pass a function that returns data, such
        as a Server Function, without wrapping it.
      </p>
      <p>
        If you write the action apart from the JSX, annotate its <code>details</code> as the
        component's details type together with <code>Rejectable</code>. For example, for a Switch
        this is <code>{"SwitchCheckedChangeDetails & Rejectable"}</code>. The details type alone
        does not include <code>reject()</code>, because <code>on*</code> handlers use the same
        types. Both types are exported from <code>@funstack/ui/types</code> and from the root entry.
      </p>
      <ConceptExample component="Toggle" href="/components/toggle">
        <p>
          The Toggle's action returns data, which the component ignores. The action of the{" "}
          <a href="/components/tabs">Tabs</a> returns nothing:
        </p>
        <CodeBlock>{`<Toggle pressedChangeAction={(pressed) => api.setFavorite(id, pressed)}>Favorite</Toggle>
<Tabs.Root value={tab} valueChangeAction={(next) => { setTab(next); }}>...</Tabs.Root>`}</CodeBlock>
      </ConceptExample>

      <h3 id="typed-values">Typed values</h3>
      <p>
        A component whose value is picked from its items accepts your own union type as the type of
        the value. These components are RadioGroup, <code>Menu.RadioGroup</code>, Tabs, Select,
        ToggleGroup, Accordion, CheckboxGroup, MultiSelect, Combobox, Listbox, Tree and Grid. In the
        action, <code>next</code>, <code>details.added</code> and <code>details.removed</code> then
        have that type, and so does the <code>value</code> in the component's state. No cast is
        needed:
      </p>
      <CodeBlock>{`type Visibility = "public" | "team" | "private";
const [visibility, setVisibility] = useState<Visibility>("team");

// next is Visibility | null: RadioGroup dispatches null when a form reset empties it.
<RadioGroup.Root
  value={visibility}
  valueChangeAction={async (next) => {
    if (next === null) return;
    await saveVisibility(next);
    startTransition(() => setVisibility(next));
  }}
>

// Tabs never dispatches null, so a typed state setter is the action.
<Tabs.Root value={tab} valueChangeAction={setTab}>`}</CodeBlock>
      <Table
        head={["Written", "V"]}
        rows={[
          [
            "`value={visibility}` or `defaultValue={visibility}`, a variable of a declared type",
            "that type, without `null` / `undefined`",
          ],
          [
            '`defaultValue="team"`, `value={cond ? "a" : "b"}`, `defaultValue={["a"]}`, `defaultValue={null}`, `defaultValue={[]}`',
            '`string`: a literal does not narrow, so `next === "private"` compiles',
          ],
          [
            "only an annotated action: `valueChangeAction={(next: Visibility | null) => …}`, a Server Function with a typed parameter, a state setter",
            "the parameter's type",
          ],
          [
            '`<RadioGroup.Root<Visibility> defaultValue="team">`',
            '`Visibility`; `defaultValue="teem"` is then a type error',
          ],
        ]}
      />
      <p>
        The action's parameter includes <code>null</code> where the component can dispatch it:
      </p>
      <ul>
        <li>
          RadioGroup dispatches <code>null</code> when a form reset leaves nothing checked.
        </li>
        <li>
          ToggleGroup and Accordion with <code>exclusive</code> dispatch <code>null</code> when the
          user releases the pressed item or closes the open one.
        </li>
        <li>
          Combobox dispatches <code>null</code> when the user clears it.
        </li>
      </ul>
      <p>
        On these components, a setter of a state without <code>null</code> is a type error. On Tabs,{" "}
        <code>Menu.RadioGroup</code> and Select it is not. Handle the <code>null</code> in the
        action, or allow it in your state:
      </p>
      <CodeBlock>{`// Ignore the null (a form reset to nothing checked):
<RadioGroup.Root
  value={visibility}
  valueChangeAction={(next) => {
    if (next !== null) setVisibility(next);
  }}
>

// Or keep it:
const [visibility, setVisibility] = useState<Visibility | null>("team");
<RadioGroup.Root value={visibility} valueChangeAction={setVisibility}>`}</CodeBlock>
      <p>
        TypeScript may show another message first, on <code>value</code>:{" "}
        <code>
          {"Type 'Visibility' is not assignable to type '\"private\" | null | undefined'"}
        </code>
        . The message to act on is the one on the action:{" "}
        <code>{"Type 'null' is not assignable to type 'SetStateAction<Visibility>'"}</code>.
      </p>
      <p>The types have three limits:</p>
      <ul>
        <li>
          <strong>Items are checked only when you ask.</strong> No type flows from a Root to its
          children, so <code>{'<RadioGroup.Item value="anything" />'}</code> takes any string. To
          check an item, name the type on it:{" "}
          <code>{'<RadioGroup.Item<Visibility> value="team" />'}</code>. You can also bind it once
          per file: <code>{"const VisibilityItem = RadioGroup.Item<Visibility>"}</code>.
        </li>
        <li>
          <strong>
            The <code>allowCustomValue</code> prop of a Combobox needs <code>string</code>.
          </strong>{" "}
          The text that the user commits is not one of your values, so combining the prop with a
          narrower <code>value</code> and action is a type error.
        </li>
        <li>
          <strong>Nothing is checked at runtime.</strong> A value is still a string in an attribute
          and in a form entry, and a Server Function receives a string. Validate it there like any
          other input.
        </li>
      </ul>
      <p>
        If you write a wrapper against a props type without a type argument, the value is a{" "}
        <code>string</code>: <code>RadioGroupRootProps</code> means{" "}
        <code>{"RadioGroupRootProps<string>"}</code>.
      </p>

      <h3 id="multiple-values">Several values</h3>
      <p>
        Some components can have several values at once, such as the checked boxes of a
        CheckboxGroup. Such a value is always an array. You pass a <code>{"readonly V[]"}</code>,
        and the action receives a new <code>{"V[]"}</code>.
      </p>
      <p>
        <strong>The order of the array that you pass does not change what is selected.</strong> The
        component compares values as sets, and ignores duplicates. The exception is a Slider with
        several thumbs, whose array has one number for each thumb. The rest of this section is not
        about it.
      </p>
      <p>
        <strong>The arrays that you receive have a defined order.</strong> These are{" "}
        <code>next</code>, <code>details.added</code>, <code>details.removed</code> and the{" "}
        <code>value</code> in the component's state. The order depends on the component:
      </p>
      <Table
        head={["Components", "Order"]}
        rows={[
          [
            "Accordion, ToggleGroup, CheckboxGroup",
            "The order of the items in the document. A value without an item comes last.",
          ],
          [
            "Listbox, Combobox, MultiSelect, Tree, Grid",
            "The order of your `value` or `defaultValue`, and then each new value at the end. For values that the user picks one by one, this is the order of the picks. If one action adds several values, such as a range, they are added in document order.",
          ],
        ]}
      />
      <p>
        The open branches of a Tree follow the second rule too. If you need another order, sort the
        array.
      </p>
      <p>
        In a large list, do not call <code>value.includes(id)</code> for every row. Build a{" "}
        <code>Set</code> once, and look the rows up in it:
      </p>
      <CodeBlock>{`const selected = new Set(value);
const rows = items.map((item) => ({ ...item, selected: selected.has(item.id) }));`}</CodeBlock>

      <h3 id="handlers">
        Requests and facts: <code>on*</code> handlers
      </h3>
      <p>The name of a callback prop tells you what it receives:</p>
      <ul>
        <li>
          A prop named <code>action</code> or <code>fooAction</code> receives a{" "}
          <Term id="request">request</Term>: a change that is not committed yet. The component calls
          the action inside a transition and awaits it. The UI rolls back if the action rejects, or
          if you do not adopt the value of a controlled component.
        </li>
        <li>
          A prop named <code>onFoo</code> is an{" "}
          <Term id="on-handler">
            <code>on*</code> handler
          </Term>{" "}
          and receives a <Term id="fact">fact</Term>: a change that had already happened when the
          library heard of it, and that the library could not hold back.
        </li>
      </ul>
      <p>
        Whether a change is a request depends on one question: can the library undo it without the
        user noticing? If it can, the change is a request, even when the browser changed the DOM
        first. For example, a form reset is a request, because the library can set the control back
        at once. A popup that the user closed with Escape is a fact, because the user saw it go
        away.
      </p>
      <p>
        Most state has only an action. A component that has both kinds of change offers both props,
        and its page documents them.
      </p>
      <p>
        Every <code>on*</code> handler of the library follows the same rules:
      </p>
      <ul>
        <li>
          It is called <strong>synchronously</strong>, in the event that reports the fact and
          outside any transition. A <code>setState</code> in it is an{" "}
          <a href="#urgent-update">urgent update</a>.
        </li>
        <li>
          It is <strong>not awaited</strong>, and there is no pending or optimistic state for it.
          The change has already happened.
        </li>
        <li>
          It <strong>may return a promise</strong>, so an <code>async</code> function or a Server
          Function works. If the promise rejects or the handler throws, the error goes to{" "}
          <code>reportError</code>, not to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>. The component still updates.
        </li>
      </ul>
      <CodeBlock language="typescript">{`/** Called synchronously, outside any Transition, and not awaited. */
type UrgentChangeHandler<T, Details extends ActionDetails = ActionDetails> =
  (next: T, details: Details) => void;
/** The same for a fact that carries no next value. */
type UrgentHandler<Details extends ActionDetails = ActionDetails> = (details: Details) => void;`}</CodeBlock>
      <p>
        In a handler, set state directly. Do not wrap it in <code>startTransition</code>, and do not
        set it after an <code>await</code>: until your state changes, the UI shows the old value.
        This is the opposite of the advice for actions, where you{" "}
        <a href="#after-await">wrap an update after an await</a>.
      </p>
      <ConceptExample component="Popover" href="/components/popover">
        <p>The open state of a popup has both kinds of change:</p>
        <ul>
          <li>
            Opening the popup is a request, and so is a close through one of its parts, such as a
            Close button. Both call <code>openChangeAction</code>.
          </li>
          <li>
            Pressing Escape and clicking outside are facts. The browser has already hidden the popup
            when your callback is called with <code>false</code>: <code>onOpenChange</code>, or{" "}
            <code>openChangeAction</code> if there is no <code>onOpenChange</code>.
          </li>
        </ul>
        <p>A controlled Popover hears both through one setter:</p>
        <CodeBlock>{`const [open, setOpen] = useState(false);
<Popover.Root open={open} openChangeAction={setOpen}>`}</CodeBlock>
        <p>
          <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a> explains
          what each one does to the popup.
        </p>
      </ConceptExample>
      <ConceptExample component="Combobox" href="/components/combobox">
        <h4 id="urgent-lane">The text of a controlled input</h4>
        <p>
          Typed text is a fact: when the library hears of it, the input already shows it. React also
          requires a controlled text input to update in the same event as the keystroke. So the text
          of a Combobox has <code>inputValue</code> and <code>defaultInputValue</code> like any
          other state, but its callback is a handler, <code>onInputValueChange</code>. To control
          the text, pass your setter: <code>{"onInputValueChange={(next) => setText(next)}"}</code>.
        </p>
        <p>
          Only the text itself is urgent. If you fetch results for the text, read it through{" "}
          <code>useDeferredValue</code> and fetch for the deferred value, so that rendering the
          results does not delay typing.
        </p>
      </ConceptExample>

      <h3 id="reason">
        <code>details.reason</code>
      </h3>
      <p>
        <code>details.reason</code> says why the component changed. All components use the same four
        values, and the public type is <code>ChangeReason</code>:
      </p>
      <Table
        head={["reason", "Meaning", "details.event"]}
        rows={[
          [
            '`"activate"`',
            "The user acted on one of the component's parts: a click, Enter or Space, a Close button or a form submit. Moving focus to a tab counts too, if focus selects it.",
            "The native `click`, `keydown` or `focusin` event. For checkboxes and radios it is always the `click`, also when the user pressed Space or an arrow key.",
          ],
          [
            '`"platform"`',
            "The state changed in the browser, and the library saw no event of the user for it. Examples are a form reset, the browser's find-in-page, a click before hydration, and a script that calls `showPopover()` or `showModal()` on a popup.",
            "The browser's event (`beforematch`, `toggle`, `reset`, or `beforetoggle` for a popup). `undefined` for a change found at mount.",
          ],
          [
            '`"dismiss"`',
            'The component closed without one of its parts asking for it. Usually the user dismissed it: Escape, Android back, a click outside, or the dismiss gesture of a screen reader. It is also the reason when a script closed it, when another popup replaced it, or when focus left it. The Close part of a [Toast](/components/toast) is an exception: it has this reason too, because it only means "go away". On an overlay, most dismissals are [facts](#fact) and are reported to `onOpenChange`.',
            "The browser's `close` event for a dialog, or `beforetoggle` event for a popover. For a Toast, the click or `keydown`.",
          ],
          [
            '`"timeout"`',
            "The library's own timer closed the component: the `duration` of a [Toast](/components/toast) ran out.",
            "`undefined`",
          ],
        ]}
      />
      <p>
        <code>{'"platform"'}</code> says what the library saw, not who made the change. When a
        component mounts, it can find that its state in the browser has already changed. There are
        several possible causes:
      </p>
      <ul>
        <li>The user clicked or typed before hydration.</li>
        <li>The browser restored the form after a reload, or filled it in.</li>
        <li>
          The browser opened a <code>{"<details>"}</code>, because the URL has a fragment that
          points into it.
        </li>
      </ul>
      <p>
        The library cannot tell these cases apart, so all of them have the reason{" "}
        <code>{'"platform"'}</code>. If a value changes with <code>{'"activate"'}</code>, the
        library did see the user's event. For example, you can count only those changes:
      </p>
      <CodeBlock>{`<Checkbox
  checkedChangeAction={async (next, { reason }) => {
    // Not for a form reset, and not for a change found when the page became interactive.
    if (reason === "activate") track("newsletter", next);
    await save(next);
  }}
/>`}</CodeBlock>
      <p>
        When a popup opens, the reason says whether an element asked for it. It is{" "}
        <code>{'"activate"'}</code> for the Trigger, and for your own button that opens the popup
        with <code>popovertarget</code>, <code>commandfor</code> or <code>interestfor</code>. It is{" "}
        <code>{'"platform"'}</code> for a script that calls <code>showPopover()</code>,{" "}
        <code>showModal()</code> or <code>show()</code>. You can therefore count the opens with{" "}
        <code>{'"activate"'}</code> to know how often the controls are used. There are two
        exceptions:
      </p>
      <ul>
        <li>
          A script that clicks such a button, or passes it as the <code>source</code> of{" "}
          <code>showPopover()</code>, counts as the button.
        </li>
        <li>
          A <code>popovertarget</code> or <code>interestfor</code> button inside the shadow tree of
          a custom element has the reason <code>{'"platform"'}</code>, because the library cannot
          see that button. A <code>commandfor</code> button there has <code>{'"activate"'}</code>.
        </li>
      </ul>
      <p>
        When a popup closes, a script has the reason <code>{'"dismiss"'}</code>, because the browser
        reports <code>hidePopover()</code> and <code>close()</code> as it reports Escape.
      </p>
      <p>
        A component uses only the reasons that can happen to it. Its page lists them with its change
        action and its <code>on*</code> handler.
      </p>
      <p>
        A <code>{'"platform"'}</code> change goes through the same action as a click. A controlled
        component therefore dispatches a form reset like any other change, and your action decides
        whether to adopt it. See <a href="/concepts/browser-owned-state">Browser-owned state</a>.
      </p>

      <h3 id="details-valid">
        <code>details.valid</code>
      </h3>
      <p>
        <code>details.valid</code> says whether the requested value passes the control's validation.
        Every change action of a form control has it, whatever the <code>reason</code>: Checkbox,
        Switch, RadioGroup, CheckboxGroup, Select, MultiSelect, Combobox, and the{" "}
        <code>valueChangeAction</code> of a NumberField or Slider. Other actions and{" "}
        <code>on*</code> handlers do not have it.
      </p>
      <p>
        The value is checked against the native constraints of the control, such as{" "}
        <code>required</code>, <code>pattern</code> or <code>min</code>. Inside a{" "}
        <a href="/components/field">Field</a>, it is also checked with the Field's{" "}
        <code>validate</code>. A server error does not count, because it is about a value that was
        already submitted.
      </p>
      <CodeBlock>{`<Select.Root
  required
  defaultValue={task.owner}
  valueChangeAction={async (next, details) => {
    if (!details.valid) return; // nothing saved
    await saveOwner(next);
  }}
>`}</CodeBlock>
      <p>
        The component calls a change action for an invalid value too, so an action that saves must
        check <code>details.valid</code> itself. A Server Function that you pass directly also
        receives it. After an early return, an uncontrolled control keeps the value that the user
        chose. A controlled one goes back to the old value.
      </p>
      <p>
        To put the saved value back instead,{" "}
        <a href="#reject-valid">
          return <code>details.reject()</code>
        </a>
        .
      </p>
      <h4 id="commit-valid">A commit action gets only valid values</h4>
      <p>
        The <code>valueCommitAction</code> of a <a href="/components/text-field">TextField</a>,{" "}
        <a href="/components/number-field">NumberField</a> or{" "}
        <a href="/components/slider">Slider</a> and the <code>completeAction</code> of an{" "}
        <a href="/components/otp-field">OTPField</a> are never called with an invalid value. The
        control keeps the value on screen with <code>data-unsaved</code> (an OTPField has no such
        attribute), and the Field around it shows the error. If the value becomes valid without an
        edit, for example because another field changed, the action is called when the user has
        finished that change. These actions need no check, and their <code>details</code> have no{" "}
        <code>valid</code>.
      </p>
      <CodeBlock>{`<TextField required defaultValue={task.title} valueCommitAction={saveTitle} />`}</CodeBlock>

      <h3>What happens on a click</h3>
      <p>A click on a component with an action prop runs in this order:</p>
      <ol>
        <li>
          If no other action is pending, the component starts a transition and gives it the
          component's <a href="/concepts/transitions#transition-types">transition types</a>.
        </li>
        <li>
          The part that the user clicked shows the new value at once, as an{" "}
          <a href="/concepts/pending-and-optimistic#optimistic">optimistic value</a>, and carries{" "}
          <code>data-pending</code>.
        </li>
        <li>Your action runs, and the component awaits it.</li>
        <li>
          The new value is committed. An uncontrolled component commits it by itself, unless the
          user has made a newer change in the meantime. A controlled component shows the value that
          your state has.
        </li>
      </ol>
      <p>You can rely on the following behaviour:</p>
      <ul>
        <li>
          <strong>An action can be sync or async.</strong> The component awaits it.{" "}
          <code>data-pending</code> stays on until the promise settles <em>and</em> the resulting
          render has committed, including any Suspense wait.
        </li>
        <li>
          <strong>The synchronous part of an action runs during the event.</strong>{" "}
          <code>details.event.preventDefault()</code> works there. A <code>setState</code> there is
          a transition update, or an ordinary one{" "}
          <a href="#pending-actions-hold-transitions">while another action is pending</a>.
        </li>
        <li>
          <strong>A disabled part never dispatches when the user interacts with it.</strong> The
          exception is a form reset, which acts on the form and not on the control.{" "}
          <code>form.reset()</code> resets disabled inputs too, so a disabled control follows it,
          with <code>{'reason: "platform"'}</code>.
        </li>
        <li>
          <strong>An interaction that changes nothing does not dispatch.</strong> For example, a
          click on the tab that is already selected calls no action.
        </li>
        <li>
          <strong>A part is never natively disabled while pending.</strong> A trigger that changes a
          state takes every click, and the last one decides. For a{" "}
          <a href="/concepts/pending-and-optimistic#pure-trigger">pure trigger</a>, the{" "}
          <code>whilePending</code> prop decides{" "}
          <a href="/concepts/pending-and-optimistic#second-click">what a second click does</a>. By
          default, it is ignored, so a Save button saves once.
        </li>
      </ul>
      <h4 id="no-action">Without an action prop</h4>
      <p>
        An uncontrolled component with no action prop has nothing to await, so it starts no
        transition for the change. It writes the new value at once, as an{" "}
        <a href="#urgent-update">urgent update</a>.
      </p>
      <p>
        The part that the user clicked shows the new value in the same event. A{" "}
        <a href="/concepts/pending-and-optimistic#content-region">content region</a>, such as a
        panel or a popup, follows in a deferred render. If the new content{" "}
        <a href="/concepts/suspense">suspends</a>, the old content stays on screen until the new
        content is ready, and the component carries <code>data-pending</code>.
      </p>
      <p>
        To the user, a content region changes just as it does in a transition, and the{" "}
        <code>transition</code> prop animates the change with the same types. The difference is that{" "}
        <a href="#pending-actions-hold-transitions">a pending action elsewhere in the app</a> never
        matters.
      </p>
      <p>
        Any action prop puts the change back in a transition, even a synchronous action. An{" "}
        <code>action</code> on the part that causes the change also makes it wait: for example, a{" "}
        <code>Menu.Item</code> with an <code>action</code> closes its menu only when that action has
        resolved.
      </p>

      <h3 id="after-await">
        After an <code>await</code>, wrap state updates yourself
      </h3>
      <p>
        A <code>setState</code> that runs after your own <code>await</code> is no longer part of the
        transition. This is a React rule, and the library cannot change it. Such a{" "}
        <code>setState</code> is an <a href="#urgent-update">urgent update</a> and renders at once.
        What to do depends on what the update is:
      </p>
      <ul>
        <li>
          <strong>The result of the action</strong>, such as the new value of a controlled component
          or data that the action loaded. Wrap it in <code>startTransition</code>. It then commits
          when the action ends, and content that suspends keeps the old UI on screen.
        </li>
        <li>
          <strong>A step to show while the action runs</strong>, such as "3 of 5 uploaded". Leave it
          a plain <code>setState</code>. Inside <code>startTransition</code> it would be{" "}
          <a href="#what-waits">held until every pending action settles</a>, so a progress bar would
          stay at 0 and then jump to the end.
        </li>
        <li>
          <strong>
            A first state to show before the first <code>await</code>
          </strong>
          , such as "Preparing…". Set it with{" "}
          <a href="https://react.dev/reference/react/useOptimistic">
            <code>useOptimistic</code>
          </a>
          , which shows it at once. A <code>setState</code> there is in the synchronous part of the
          action, so it is a transition update and is held.
        </li>
      </ul>
      <p>
        The example below adopts a result. The upload example on the{" "}
        <a href="/components/button#first-state">Button</a> page shows a first state and steps.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <CodeBlock>{`// Controlled, local state: set it in the synchronous part.
<Tabs.Root value={tab} valueChangeAction={(next) => { setTab(next); }}>

// Controlled, server-backed: adopt the value on success, re-wrapped after the await.
<Tabs.Root
  value={tab}
  valueChangeAction={async (next) => {
    await saveTab(next);
    startTransition(() => setTab(next));
  }}
>`}</CodeBlock>
      </ConceptExample>

      <h3 id="pending-actions-hold-transitions">Pending actions hold other transitions</h3>
      <p>
        While any async action is pending, React holds <em>every</em> transition update in the app,
        from any component. When the last pending action has settled, React commits all of them
        together. This includes a router navigation, if the router renders it in a transition.
      </p>
      <p>
        This is React's behaviour, not the library's. React cannot tell which action an update
        belongs to, so it puts all of them in one batch.
      </p>
      <p>
        The library's components avoid this wait. While an action that the library awaits is
        pending, <strong>a component calls your action in the event, not in a transition</strong>.
        The state that your action sets is then an ordinary update and applies at once:
      </p>
      <ul>
        <li>
          <strong>A synchronous action has its effect at once.</strong> For example, while a save is
          pending, a controlled menu with <code>{"openChangeAction={setOpen}"}</code> opens with the
          click.
        </li>
        <li>
          <strong>An action that returns a promise</strong> is awaited as always, with{" "}
          <code>data-pending</code> and a rollback if it fails. React commits its end together with
          the other pending actions.
        </li>
        <li>
          <strong>Content that loads from the new state may show its Suspense fallback</strong>,
          because the update is not a transition. To keep the old content instead, read the state
          through{" "}
          <a href="https://react.dev/reference/react/useDeferredValue">
            <code>useDeferredValue</code>
          </a>{" "}
          where the content loads. If the user's focus is inside content that falls back, for
          example on a sort button of a table, it goes to <code>{"<body>"}</code> and does not come
          back. Keep such a control outside the Suspense boundary, or use{" "}
          <code>useDeferredValue</code>.
        </li>
        <li>
          <strong>A state that you set in a transition of your own still waits</strong>, such as a
          tab that a router keeps in the URL. The control shows what the user asked for, with{" "}
          <code>data-pending</code>, until the update arrives. If you do not adopt a change, the
          control also shows it until the pending action has settled.
        </li>
      </ul>
      <p>
        In development, the console says once per page that this has happened. To see it yourself,
        start a slow save, for example a <code>Button</code> whose <code>action</code> awaits a
        timer of five seconds, and use the page meanwhile.
      </p>
      <p>These changes never use a transition, so they never wait:</p>
      <ul>
        <li>
          <strong>A change of an uncontrolled component with no action prop</strong>, as described{" "}
          <a href="#no-action">above</a>.
        </li>
        <li>
          <strong>
            A Close part of a controlled popup that has no <code>openChangeAction</code>.
          </strong>{" "}
          See <a href="#urgent-open">Open your own controlled overlay urgently</a>.
        </li>
        <li>
          <strong>A value that you set with an urgent update</strong>, such as your own{" "}
          <code>setOpen(false)</code>.
        </li>
        <li>
          <strong>A change that the browser performs itself.</strong> These are the changes of a
          component in <a href="/concepts/browser-owned-state#js-free-mode">JS-free mode</a>, and
          every <a href="/concepts/browser-owned-state#dismissal">dismissal</a>.
        </li>
      </ul>
      <p>
        Some changes are still <strong>held</strong>:
      </p>
      <ul>
        <li>
          <strong>Your own transitions</strong>, such as a router navigation.
        </li>
        <li>
          <strong>A change made while something is pending that the library cannot see.</strong>{" "}
          Examples are your own <code>startTransition</code> with an async function, a plain{" "}
          <code>{"<form action>"}</code> and a <code>Button</code> with a <code>formAction</code>.
        </li>
        <li>
          <strong>A change made just before another action starts.</strong> If nothing was pending
          at the click, the change is a transition, and an action that starts before it has
          committed holds it.
        </li>
      </ul>

      <p>
        A held change can wait longer than the save itself. If the save's action also starts a
        refetch, the change waits for that data too.{" "}
        <a href="#refetch-after">Start refetches after the action</a> shows how to avoid this.
      </p>

      <h4 id="what-waits">What waits and what does not</h4>
      <p>Held until every pending action has settled:</p>
      <ul>
        <li>
          Every transition update. This includes a <code>setState</code> inside{" "}
          <code>startTransition</code> or <code>useTransition</code>, and one in the synchronous
          part of an action that started when nothing else was pending.
        </li>
        <li>
          A transition that a pending action starts after its <code>await</code>. It joins the same
          batch. If its render suspends, as in a refetch, the other held updates wait for that data
          too, even though the action has settled.
        </li>
      </ul>
      <p>Not held:</p>
      <ul>
        <li>
          <a href="#urgent-update">Urgent updates</a>, such as typing into a controlled input.
        </li>
        <li>
          Values set with{" "}
          <a href="https://react.dev/reference/react/useOptimistic">
            <code>useOptimistic</code>
          </a>
          , which is why a trigger flips at once.
        </li>
        <li>
          The background render of{" "}
          <a href="https://react.dev/reference/react/useDeferredValue">
            <code>useDeferredValue</code>
          </a>
          . Content that follows a deferred value updates while an action is pending. If it
          suspends, the old content stays on screen without a fallback.
        </li>
      </ul>

      <h4 id="held-local-state">State that other UI reads at once</h4>
      <p>
        State that you set in an action that awaits nothing is up to date at once while another
        action is pending. State that you set in an action that returns a promise is not, if nothing
        else was pending when it started: until the promise settles, the part that the user clicked
        shows its optimistic value, but your state still has the old one. Other UI that reads your
        state, such as a count or a button that acts on it, sees the old value until then.
      </p>
      <p>
        If other UI must read the state at once, keep it in{" "}
        <a href="https://react.dev/reference/react/useOptimistic">
          <code>useOptimistic</code>
        </a>{" "}
        as well. In the action, set both the optimistic value and the state, and let the other UI
        read the optimistic value. It changes at once, and when the held updates commit, the state
        has the same value. Set the optimistic value to a value, not with an updater such as{" "}
        <code>{"(n) => n + 1"}</code>. While another action is pending, the state already has the
        change, and the updater would add it a second time until that action has settled.
      </p>
      <ConceptExample component="Checkbox" href="/components/checkbox">
        <p>
          A table has a checkbox for each row that saves the selection, and a button that acts on
          the selected rows. With a plain <code>useState</code>, a user who ticks a row sees a
          ticked box, but until the save has ended the button acts on the old selection. With{" "}
          <code>useOptimistic</code>, the button reads the new selection:
        </p>
        <CodeBlock>{`const [committed, setCommitted] = useState<ReadonlySet<string>>(new Set());
const [selected, setSelected] = useOptimistic(committed);

async function select(id: string, checked: boolean) {
  const next = new Set(selected);
  if (checked) next.add(id);
  else next.delete(id);
  setSelected(next); // shown and readable at once
  setCommitted(next); // committed when the save ends
  await saveSelection([...next]);
}

<Checkbox
  aria-label={\`Select \${user.name}\`}
  checked={selected.has(user.id)}
  checkedChangeAction={(checked) => select(user.id, checked)}
/>
<Button action={() => suspendUsers([...selected])}>Suspend selected</Button>`}</CodeBlock>
      </ConceptExample>
      <p>
        If the state must stay a plain <code>useState</code>, set it from a DOM event handler
        instead of from the action. That makes it an <a href="#urgent-update">urgent update</a>.
        Some parts accept such a handler on their{" "}
        <a href="/concepts/render">
          <code>render</code> element
        </a>
        , and their Props section says so. For example, a Checkbox accepts <code>onChange</code>:{" "}
        <code>
          {"render={<input onChange={(event) => setChecked(event.currentTarget.checked)} />}"}
        </code>
        .
      </p>
      <p>
        Set the state only in that handler. You can keep <code>checkedChangeAction</code> for other
        work, such as a save, but do not set the same state in it.
      </p>
      <p>This fallback gives up three things:</p>
      <ul>
        <li>No pending phase: the state changes at once, whether or not an action then runs.</li>
        <li>No rollback: a rejected action does not undo the state the handler set.</li>
        <li>
          No call for a change that the library cancels. For example, a read-only Checkbox cancels
          the click, so no <code>change</code> event fires.
        </li>
      </ul>

      <h4 id="await-only">Return the promise only when the UI must wait for it</h4>
      <p>
        If the UI should wait for a save, return its promise from the action or <code>await</code>{" "}
        it. The component then shows pending state, and rolls back if the save fails. For background
        work, start the promise and return nothing. The action then settles at once, and nothing
        waits for the save.
      </p>
      <p>
        Background work gives up both of those: there is no <code>data-pending</code> while the save
        runs, and no <a href="/concepts/pending-and-optimistic#rollback">rollback</a>. A rejection
        does not reach the <a href="/concepts/action-errors">ActionErrorProvider</a> either, because
        the library never sees the promise. Handle it yourself with <code>.catch</code>, or it
        becomes an unhandled rejection.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <CodeBlock>{`// The panel switches immediately; the save runs in the background.
valueChangeAction={(next) => { void saveSelection(next); }}

// The panel switches when the save succeeds; the tab shows pending meanwhile.
valueChangeAction={async (next) => { await saveSelection(next); }}`}</CodeBlock>
      </ConceptExample>

      <h4 id="refetch-after">Start refetches after the action</h4>
      <p>
        Start a refetch after the action has settled, not inside it. A refetch that starts inside
        the action, after its <code>await</code>, joins the action's batch, so everything that the
        save held then also waits for the refetched data.
      </p>
      <p>
        To start it later, queue it with <code>setTimeout</code>. The callback runs after the action
        has settled, so the refetch is a transition of its own. If the component already shows the
        new value, you may not need the refetch at all.
      </p>
      <ConceptExample component="Checkbox" href="/components/checkbox">
        <CodeBlock>{`// refresh() re-reads the task list; its render suspends until the data arrives.

// The refetch holds every open that waited for the save, until its data loads.
checkedChangeAction={async (checked) => {
  await saveTask(id, checked);
  startTransition(() => refresh());
}}

// Opens held by the save commit when the save settles; the refetch runs after.
checkedChangeAction={async (checked) => {
  await saveTask(id, checked);
  setTimeout(() => startTransition(() => refresh()));
}}`}</CodeBlock>
      </ConceptExample>

      <h4 id="urgent-open">Open your own controlled overlay urgently</h4>
      <p>
        An overlay that only its Trigger opens needs nothing special. Leave it uncontrolled with no{" "}
        <code>openChangeAction</code>, and <a href="#no-action">it is not held</a>.
      </p>
      <p>
        An overlay that your own code opens, for example from a keyboard shortcut, is controlled.
        Open it with an <a href="#urgent-update">urgent update</a>: call <code>setOpen(true)</code>{" "}
        directly, not inside <code>startTransition</code>. The overlay then opens even while a save
        is pending.
      </p>
      <p>
        An urgent open does not show a Suspense fallback over the page. If the content of the popup
        suspends, the popup stays closed until the content is ready, and its Trigger carries{" "}
        <code>data-pending</code>.
      </p>
      <p>
        The parts inside the overlay follow the same rules. For example, a command palette is a
        Combobox inside a Dialog. If the Combobox is uncontrolled and has no action props, its
        listbox opens at once and a pick is committed at once.
      </p>
      <p>
        Give such an overlay <code>open</code> and <code>onOpenChange</code>, but no{" "}
        <code>openChangeAction</code>. Its Close parts then close it in the click as well: the
        library closes the popup and calls{" "}
        <code>{'onOpenChange(false, { reason: "activate" })'}</code>, and your <code>setOpen</code>{" "}
        adopts the change urgently.
      </p>
      <p>
        Leaving out <code>openChangeAction</code> costs three things:
      </p>
      <ul>
        <li>
          You cannot veto a close. If you keep <code>open</code> at <code>true</code>, the popup
          goes away and comes back, as it does after Escape.
        </li>
        <li>
          The close animates with your CSS exit transition, not with{" "}
          <code>{"<ViewTransition>"}</code>, because it is not a React transition.
        </li>
        <li>
          An open cannot wait for work. A Trigger, or a key that opens the popup, calls{" "}
          <code>onOpenChange(true)</code> in the event, and the popup opens when your state says so.
        </li>
      </ul>
      <h4 id="urgent-from-part">Open, close or navigate from another part</h4>
      <p>
        A click on one part may open, close or navigate something else. If the part's action also
        awaits work, the state that it sets waits for that work. To change it at once, set it
        outside the action:
      </p>
      <ul>
        <li>
          <strong>
            In a click handler on the{" "}
            <a href="/concepts/render">
              <code>render</code> element
            </a>
          </strong>
          , if the part accepts one. Give the part no action. For example,{" "}
          <a href="/components/menu#open-from-item">a menu item that opens a dialog</a> works this
          way.
        </li>
        <li>
          <strong>
            With <code>queueMicrotask</code> in the action
          </strong>
          , if only the action knows that the change happened. The microtask runs outside the
          transition. For example,{" "}
          <a href="/components/combobox#command-palette">a command palette that closes on a pick</a>{" "}
          works this way.
        </li>
      </ul>
      <p>Two changes still wait, wherever you start them:</p>
      <ul>
        <li>A navigation that your router renders in a transition of its own.</li>
        <li>
          A close through the Close part of a popup that has an <code>openChangeAction</code>, if
          that action returns a promise. While it is pending, a{" "}
          <a href="/concepts/browser-owned-state#dismissal">dismissal</a> or your own urgent{" "}
          <code>setOpen(false)</code> still closes the popup at once.
        </li>
      </ul>
      <p>
        Keep the update inside the action when waiting is what you want. For example, a dialog that
        closes only after its save succeeded sets its state in the action.
      </p>
      <ConceptExample component="Dialog" href="/components/dialog">
        <p>Pressing N opens this dialog, even while a save is pending:</p>
        <CodeBlock>{`const [open, setOpen] = useState(false);

useEffect(() => {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "n" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      setOpen(true); // urgent: not held by a pending action
    }
  };
  document.addEventListener("keydown", onKeyDown);
  return () => document.removeEventListener("keydown", onKeyDown);
}, []);

// The handler alone: the Close part and Escape close it at once, too.
<Dialog.Root open={open} onOpenChange={setOpen}>`}</CodeBlock>
      </ConceptExample>

      <h4 id="short-actions">Keep actions short</h4>
      <p>
        Put in an action only the work that the UI must wait for. While the action is pending, it
        holds every transition in the app, including your own navigations. Start background saves,
        logging, analytics and prefetching without returning their promise, or after the action has
        settled.
      </p>
      <p>
        A control that dispatches many times in one gesture needs a cheap action. Examples are a
        slider drag, a held stepper button, and arrow keys that select as they move. If the
        component also has an action that runs once per gesture, put the save there.
      </p>

      <h4 id="logging">Logging without waiting</h4>
      <p>
        Do not add an action prop only to log a change. An action prop{" "}
        <a href="#no-action">puts the change in a transition</a>, and if the log returns a promise,
        the change waits for it. Without the prop, the change of an uncontrolled component is urgent
        and waits for nothing.
      </p>
      <p>Log in one of these places instead:</p>

      <ul>
        <li>
          <strong>
            In the <a href="/concepts/event-log">event log</a>
          </strong>
          , for almost every component. One <code>EventLogProvider</code> above your app receives
          every change that a component asks for, such as an opened menu, a selected tab or a
          committed field, and every dismissal, as plain data. It is called synchronously, makes
          nothing wait, and needs no prop on the components. It does not include{" "}
          <a href="/concepts/event-log#privacy">text that the user typed</a>, unless you ask for it.
        </li>
        <li>
          <strong>In an action that the component needs anyway</strong>, such as a save or the
          setter of a controlled component. The change runs in a transition with or without the log,
          so the log adds no wait.
        </li>
        <li>
          <strong>
            In an{" "}
            <a href="#handlers">
              <code>on*</code> handler
            </a>
          </strong>
          , where the component has one. A handler never waits, but it reports facts only. For
          example, an <code>onOpenChange</code> next to an <code>openChangeAction</code> is called
          when the user presses Escape, but not when the popup opens.
        </li>
        <li>
          <strong>
            In a DOM event handler on the part's{" "}
            <a href="/concepts/render">
              <code>render</code> element
            </a>
            .
          </strong>{" "}
          It runs in the event and never waits. It reports the input, not the change: it also runs
          for a click on the tab that is already selected, and it does not run when an arrow key or
          a form reset changes the value.
        </li>
      </ul>
      <ConceptExample component="Tabs" href="/components/tabs">
        <CodeBlock>{`// Waits for the log request, because track() returns a promise:
<Tabs.Root defaultValue="general" valueChangeAction={(tab) => track("tab", tab)}>

// Never waits: the click is logged, the switch is urgent.
<Tabs.Root defaultValue="general">
  <Tabs.List>
    <Tabs.Tab value="general" render={<button onClick={() => track("tab", "general")} />}>
      General
    </Tabs.Tab>`}</CodeBlock>
      </ConceptExample>

      <h3 id="errors">A failed action is rolled back and reported</h3>
      <p>
        An action that throws or rejects never removes your UI. The optimistic value is rolled back,
        and the component stays on screen. An uncontrolled value is written only after success, so a
        failed action leaves it unchanged. The error goes to the nearest{" "}
        <a href="/concepts/action-errors">
          <code>ActionErrorProvider</code>
        </a>
        , where your app tells the user, for example with a toast.
      </p>
      <p>
        To show the error next to the component instead, catch it in the action and call{" "}
        <a href="#reject">
          <code>details.reject()</code>
        </a>
        . If you catch the error without that call, the action resolves, which counts as success. An
        uncontrolled component then commits the new value, and a menu item closes its menu.
      </p>
      <ConceptExample component="Toggle" href="/components/toggle">
        <p>
          The first Toggle catches its errors, shows them inline and calls{" "}
          <code>details.reject()</code>. The second does not handle them, and an{" "}
          <code>ActionErrorProvider</code> around it shows the message.
        </p>
        <Example file="ToggleErrors.tsx">
          <ToggleErrors />
        </Example>
      </ConceptExample>

      <h3 id="reject">Showing your own message: details.reject()</h3>
      <p>
        To handle an error yourself, catch it in the action, show your own message and call{" "}
        <code>details.reject()</code>. The component then behaves as if the action had rejected, but
        nothing is reported:
      </p>
      <ul>
        <li>The optimistic value is rolled back. An uncontrolled component commits nothing.</li>
        <li>
          A part that closes its container after its action does not close it. For example, a{" "}
          <code>Menu.Item</code> leaves the menu open, a <code>Toast.Action</code> keeps its toast,
          and an <code>AlertDialog.Action</code> keeps the dialog open.
        </li>
        <li>
          A popup whose <code>openChangeAction</code> called <code>reject()</code> stays as it was,
          open or closed.
        </li>
        <li>
          The <a href="/concepts/action-errors">ActionErrorProvider</a> is not called. The message
          is yours to render.
        </li>
      </ul>
      <ConceptExample component="Checkbox" href="/components/checkbox">
        <p>
          These uncontrolled checkboxes save when they change. Tick "Make the next save fail", then
          a task: the box rolls back, and the message appears below the list.
        </p>
        <Example file="CheckboxReject.tsx" css="checkbox.css">
          <CheckboxReject />
        </Example>
      </ConceptExample>
      <p>The rules for calling it:</p>
      <ul>
        <li>
          <strong>Call it before the action settles.</strong> A synchronous action calls it before
          it returns, an async one before its promise resolves. A later call does nothing and logs a
          warning in development. A common mistake is{" "}
          <code>{"void save().catch(() => details.reject())"}</code>, where the action does not wait
          for the promise. Return the promise or <code>await</code> it.
        </li>
        <li>
          <strong>It does not end the action.</strong> The component reads the call when the action
          settles, so <code>data-pending</code> stays on until then.
        </li>
        <li>
          <strong>It cannot be taken back.</strong> A second call changes nothing. If the action
          calls it and then throws, that is an ordinary rejection, and the error is reported.
        </li>
        <li>
          <strong>It belongs to its own dispatch.</strong> If a newer action has superseded this
          one, the call changes nothing on screen. In a component whose value is a set, such as
          CheckboxGroup, only this change is dropped and the others are kept.
        </li>
        <li>
          <strong>In controlled mode, your state still decides the value.</strong> Calling{" "}
          <code>reject()</code> has the same effect on the value as not adopting it. It is still
          needed to keep a menu, a toast or a dialog open.
        </li>
        <li>
          <strong>Only actions have it.</strong> An <code>on*</code> handler reports a fact and has
          no <code>reject</code>. A form action, such as the <code>action</code> of a{" "}
          <code>Form.Root</code> or a <code>Dialog.Form</code>, receives <code>FormData</code> and
          no details. It returns errors instead: see <a href="/components/field">Field and Form</a>.
        </li>
      </ul>
      <h4 id="keep-draft">Keeping what the user typed: details.keepDraft()</h4>
      <p>
        <code>reject()</code> removes the text that the user typed, which is a real loss when the
        text is long. <a href="/components/text-field#a-save-that-fails">TextField</a> and{" "}
        <a href="/components/number-field#a-refused-commit-that-keeps-the-draft">NumberField</a>{" "}
        have a second way to refuse a save. Call <code>details.keepDraft(message?)</code> in their{" "}
        <code>valueCommitAction</code>, and the text stays on screen as an unsaved draft, with{" "}
        <code>data-unsaved</code>. The user can press the commit key to try again, or Escape to go
        back to the saved text.
      </p>
      <p>
        Inside a Field, the message becomes the field's error until the user edits the text or tries
        again. For a text field, prefer <code>keepDraft()</code> to <code>reject()</code>, and tell
        the user about the failure with a toast as well.
      </p>
      <p>
        Call <code>keepDraft()</code> before the action settles, like <code>reject()</code>. If an
        action calls both, the text is kept and a development warning is logged.
      </p>
      <h4 id="reject-server">With a Server Function</h4>
      <p>
        <code>details.reject</code> is not sent to the server. A Server Function that you pass
        directly refuses a change by throwing. To show a message instead, call the Server Function
        from an action on the client:
      </p>
      <CodeBlock>{`checkedChangeAction={async (next, details) => {
  const result = await setTaskDone(task.id, next); // "use server", returns { ok, message }
  if (!result.ok) {
    toast({ title: result.message });
    details.reject();
  }
}}`}</CodeBlock>
      <p>
        You can destructure it, as in <code>{"async (next, { reject }) => …"}</code>. A copy of the
        object, as in <code>{"{ ...details }"}</code>, has no <code>reject</code>.
      </p>
      <h4 id="reject-valid">
        With <code>details.valid</code>
      </h4>
      <p>
        A change action that saves can do one of two things with an invalid value. It can return
        early, which keeps the value in the control and saves nothing. Or it can call{" "}
        <code>details.reject()</code>, which puts the saved value back.
      </p>
      <CodeBlock>{`valueChangeAction={async (next, details) => {
  if (!details.valid) return;                  // the control keeps the value; the Field shows why
  // or: if (!details.valid) return details.reject();   // the saved value is back
  await saveOwner(next);
}}`}</CodeBlock>

      <h3 id="overlapping-actions">Overlapping actions: one at a time</h3>
      <p>
        A component does not call an action that changes its state again while a promise that the
        action returned is still pending. Your saves therefore reach the server in the order of the
        user's changes, and a slow response to an older change never overwrites a newer one. This
        holds in controlled and in uncontrolled mode, and you write nothing for it.
      </p>
      <p>
        The screen does not wait. Every change shows at once, and <code>data-pending</code> stays
        until the last call has settled. What happens to a change that is made in the meantime
        depends on the value:
      </p>
      <ul>
        <li>
          <strong>A single value</strong>, such as a Toggle, Tabs, the open state of a Dialog or the
          steps of a Slider: the newest value waits, and the action gets it when the running call
          settles. A value that was replaced while it waited is never passed to the action.
        </li>
        <li>
          <strong>A set of items</strong>: every change waits for its turn, in the user's order. The
          removals of a TagGroup are such a set.
        </li>
      </ul>
      <p>These components have a set of items as their value:</p>
      <ul>
        <li>CheckboxGroup and MultiSelect.</li>
        <li>
          ToggleGroup and Accordion without <code>exclusive</code>.
        </li>
        <li>
          Combobox, Listbox, Tree and Grid with <code>{'selectionMode="multiple"'}</code>.
        </li>
        <li>The open branches of a Tree.</li>
      </ul>
      <p>
        A call that fails does not stop the next one. For example, the user checks A and then B. If
        saving A fails, A is unchecked again, and the action for B receives <code>{'["B"]'}</code>{" "}
        as <code>next</code>. You can save <code>next</code> as a whole, or save{" "}
        <code>details.added</code> and <code>details.removed</code>.
      </p>
      <p>
        The action called is always the one from the moment of the user's change, also when your
        component has rendered again since. So <code>{"(next) => save(item.id, next)"}</code> saves
        to the right item, even if the control shows another item by then. The state that such an
        action reads is from that moment too. To compute new state from the current one, pass a
        function to your state setter:
      </p>
      <CodeBlock>{`removeAction={async (id) => {
  await api.removeTag(id);
  setTags((tags) => tags.filter((tag) => tag !== id)); // not setTags(tags.filter(…))
}}`}</CodeBlock>
      <p>
        Give a control that shows another item a <code>key</code>, such as{" "}
        <code>{"key={item.id}"}</code>. Otherwise it shows the pending changes of the old item on
        the new one until they are saved.
      </p>
      <p>
        If you change a controlled set yourself while changes are pending, for example with a "Clear
        all" button, those changes are applied to your new value again, and the next call does not
        know about the clearing. Disable such a button until the last call has settled.
      </p>
      <p>
        The submissions of a <a href="/components/field">Form</a> with different data wait in the
        same way: each one is sent, in order, with the data that the form had when the user
        submitted it.
      </p>
      <p>A synchronous action never makes a change wait.</p>
      <p>
        An action that waited is not called inside the user's event. <code>details.event</code> is
        still that event, but <code>preventDefault()</code> has no effect any more, and the browser
        may refuse what needs a user gesture, such as writing to the clipboard.
      </p>
      <p>
        Give your requests a timeout. If a promise never settles, the changes after it show on the
        screen and are never saved. In development, a warning appears in the console after 10
        seconds.
      </p>
      <p>
        Use React's{" "}
        <a href="https://react.dev/reference/react/useActionState">
          <code>useActionState</code>
        </a>{" "}
        if each action needs the result of the one before. Call its dispatch function from the
        component's action, and control the component with its state. React requires the dispatch
        function to be called in a transition, so wrap the call in <code>startTransition</code>.
        React queues the calls, runs them in order, and passes each one the state that the previous
        one returned:
      </p>
      <ConceptExample component="Toggle" href="/components/toggle">
        <CodeBlock>{`const [pressed, dispatch] = useActionState(async (_previous: boolean, next: boolean) => {
  await api.setFavorite(id, next); // runs only after the previous call has finished
  return next;
}, initial);

<Toggle pressed={pressed} pressedChangeAction={(next) => startTransition(() => dispatch(next))}>
  Favorite
</Toggle>`}</CodeBlock>
      </ConceptExample>
      <p>
        The component stays pending and shows the latest optimistic value until the queue is empty.
        If one call throws, React skips the calls behind it in the queue. The error goes to the
        nearest Error Boundary above the component that called <code>useActionState</code>.
      </p>
      <p>
        If an action rejects while a newer single value waits, nothing changes on screen, because
        the component already shows the newer value. The error goes to the{" "}
        <a href="/concepts/action-errors">ActionErrorProvider</a> all the same.
      </p>

      <h3>Server Functions work directly</h3>
      <p>
        You can pass a Server Function (<code>{'"use server"'}</code>) straight to any action prop,
        from a Server Component or a Client Component. The server receives the same arguments,{" "}
        <code>(next, details)</code>, but a DOM event cannot be sent to it. There,{" "}
        <code>details.event</code> is <code>undefined</code> and{" "}
        <a href="#reject-server">
          <code>details.reject</code>
        </a>{" "}
        is missing. Every other field, such as <code>reason</code>, arrives unchanged.
      </p>
      <ConceptExample component="Toggle" href="/components/toggle">
        <CodeBlock>{`// app/post.tsx: a Server Component
import { Toggle } from "@funstack/ui/toggle";
import { setFavorite } from "./actions"; // "use server"

<Toggle defaultPressed={post.favorited} pressedChangeAction={setFavorite.bind(null, post.id)}>
  Favorite
</Toggle>`}</CodeBlock>
      </ConceptExample>
      <Callout title="details.event is not an ordinary field">
        <p>
          <code>event</code> and <code>reject</code> are not own properties of <code>details</code>,
          so that React can send the object to a server. This affects code that copies or compares
          the object:
        </p>
        <ul>
          <li>
            <code>Object.keys(details)</code>, spreading and <code>JSON.stringify</code> leave them
            out.
          </li>
          <li>
            <code>details.event</code> and <code>{'"event" in details'}</code> work.
          </li>
          <li>
            <code>structuredClone(details)</code> throws.
          </li>
        </ul>
        <p>
          In a test, assert <code>details.event</code> directly instead of using{" "}
          <code>{"toEqual({ event })"}</code>.
        </p>
      </Callout>

      <h3 id="form-actions">Form actions are a separate channel</h3>
      <p>
        React's form features and a control's change action are independent.{" "}
        <code>{"<form action>"}</code>, <code>useFormStatus</code> and the automatic form reset are
        React's form channel, and concern the whole form. A change action belongs to one control and
        runs in that control's own transition. In practice:
      </p>
      <ul>
        <li>
          A control in a <code>{"<form action={serverFn}>"}</code> needs no change action. For
          example, a Switch with a <code>name</code> posts its value like any native input, and{" "}
          <code>useFormStatus().pending</code> covers the submit.
        </li>
        <li>
          A control does not show <code>data-pending</code> while the form is submitting. To style
          it during a submit, read <code>useFormStatus</code> in your own <code>className</code>{" "}
          function, or select it with <code>form:has(...)</code>.
        </li>
        <li>
          To save each change on its own, write <code>{"checkedChangeAction={saveSetting}"}</code>.
          To submit the form on each change, write{" "}
          <code>{"checkedChangeAction={() => formRef.current?.requestSubmit()}"}</code>.
        </li>
        <li>
          <code>Dialog.Form</code> closes its dialog when the form action has settled. It passes
          your action to <code>{"<form action>"}</code> unchanged, so with a Server Function the
          form can be{" "}
          <a href="https://react.dev/reference/react-dom/components/form#handle-form-submission-with-a-server-function">
            submitted before JavaScript loads
          </a>
          .
        </li>
        <li>
          A pending form action{" "}
          <a href="#pending-actions-hold-transitions">holds the transitions</a> of the controls, and
          a pending change action holds those of the form. React commits them together.
        </li>
      </ul>

      <h3>What about native handlers?</h3>
      <p>
        You can pass DOM event props to a part, unless the part uses that event itself. For example,{" "}
        <code>onPointerEnter</code> works on a Tab and <code>onClick</code> works on a Tooltip
        Trigger. These props are React's own and go straight to the element.
      </p>
      <p>
        An event that the part uses is missing from its props type. For example, a Toggle has no{" "}
        <code>onClick</code>: its API for a click is <code>pressedChangeAction</code>. If you need
        the raw event, put a handler on the <code>render</code> element or use <code>ref</code>. See{" "}
        <a href="/concepts/render">Replacing the element</a>.
      </p>
    </DocPage>
  );
}
