import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Term, OldAnchors } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";

export function ActionPropsPage() {
  return (
    <DocPage
      title={"Actions"}
      description={
        "Actions in place of event handlers: eight rules, and what each one means. What a component does while an action runs, when it fails, where to set your state, and in which order the calls are made."
      }
    >
      <p className="page-intro">
        FUNSTACK UI components take <strong>actions</strong> instead of event handlers. An{" "}
        <Term id="action">action</Term> is a function prop that the component calls when the user
        asks for a change or a task. The component waits for the promise that the action returns, so
        it can show that work is going on, and go back when the work fails.
      </p>
      <OldAnchors ids={["terms"]} />
      <h3 id="rules">The rules</h3>
      <ol>
        <li>
          A prop named <code>action</code> or <code>fooAction</code> is called when the user acts.
          Set state in it, or <code>await</code> a save.
        </li>
        <li>
          While it runs, the component shows the new value and <code>data-pending</code>. Its
          content stays until the new content has loaded.
        </li>
        <li>
          If it throws, the component goes back, typed text stays, and the error goes to{" "}
          <code>ActionErrorProvider</code>. Render one at the root, and show a toast there. A caught
          error counts as success: to show your own message, catch the error and call{" "}
          <code>details.reject()</code>.
        </li>
        <li>
          One control makes one call at a time. A button or form ignores a repeat. Elsewhere a newer
          value waits, so <code>await save(next); setValue(next);</code> is right.
        </li>
        <li>
          Compute new state with a function: <code>{"setTags((tags) => tags.filter(…))"}</code>.
          Give a control or form that switches to another record <code>{"key={item.id}"}</code>.
        </li>
        <li>
          Control an overlay with <code>open</code> and <code>{"openChangeAction={setOpen}"}</code>.
        </li>
        <li>
          Only the control itself changes at once. Other UI that reads your state waits for the
          action, and for content that loads. If that is too late, first set the value in{" "}
          <code>useOptimistic</code> too.
        </li>
        <li>
          Load your own content from <code>useDeferredValue(query)</code>, not from{" "}
          <code>query</code>: the old content stays meanwhile. To refresh, change a number in the
          query; do not clear the cache.
        </li>
      </ol>
      <p>The rest of this page explains the rules.</p>
      <OldAnchors ids={["dispatch", "settle", "short-actions"]} />
      <h3>What happens on a click</h3>
      <CodeBlock>{`<Toggle
  defaultPressed={post.favorite}
  pressedChangeAction={(pressed) => saveFavorite(post.id, pressed)}
>
  Favorite
</Toggle>`}</CodeBlock>
      <ol>
        <li>
          The user clicks. The Toggle shows the new value at once, gets <code>data-pending</code>,
          and calls the action.
        </li>
        <li>
          If the promise resolves, the Toggle keeps the new value, and <code>data-pending</code>{" "}
          goes away.
        </li>
        <li>
          If the promise rejects, the Toggle shows the old value again, and the error goes to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>.
        </li>
      </ol>
      <p>
        The component calls the action in a React{" "}
        <a href="https://react.dev/reference/react/startTransition">transition</a>. This is an
        update that lets React keep the current UI on screen while it prepares the next one. Do not
        wrap the action in <code>startTransition</code> yourself.
      </p>
      <p>
        A synchronous action works in the same way. <code>data-pending</code> then lasts only while
        new content loads.
      </p>
      <p>
        A click that changes nothing calls no action. For example, this is a click on the tab that
        is already selected.
      </p>
      <OldAnchors ids={["veto"]} />
      <h3 id="naming">Names of the props</h3>
      <p>
        A state that you can control has three props. For a state named <code>x</code>:
      </p>
      <ul>
        <li>
          <code>x</code> is the current value. It makes the component <strong>controlled</strong>:
          your state decides the value.
        </li>
        <li>
          <code>defaultX</code> is the first value of an <strong>uncontrolled</strong> component,
          which keeps the state itself.
        </li>
        <li>
          <code>xChangeAction</code> is the action. It receives the next value and a{" "}
          <a href="/concepts/action-details">
            <code>details</code> object
          </a>
          .
        </li>
      </ul>
      <p>
        For example, a Toggle has <code>pressed</code>, <code>defaultPressed</code> and{" "}
        <code>pressedChangeAction</code>.
      </p>
      <p>
        A part that performs a task has a prop named <code>action</code>. For example, the{" "}
        <code>action</code> of a <code>Dialog.Close</code> runs, and then the dialog closes. A few
        actions have a name of their own, such as <code>valueCommitAction</code> of a Slider, which
        runs when the user has finished a change.
      </p>
      <p>
        To <Term id="adopt">adopt</Term> a value is to set your state to it. If you do not adopt the
        value that a controlled component asks for, the component shows the old value again when the
        action ends.
      </p>
      <p>
        <code>undefined</code> means "uncontrolled". For "nothing selected", pass <code>null</code>.
      </p>
      <h3 id="state">Where to set your state</h3>
      <h4>In an action that awaits nothing</h4>
      <p>A state setter is a complete action:</p>
      <CodeBlock>{`<Tabs.Root value={tab} valueChangeAction={setTab}>`}</CodeBlock>
      <p>
        If the state makes content load, it shows together with that content. For example, a page
        number changes only when the rows of the new page are there. If nothing loads, the state
        shows at once.
      </p>
      <h4 id="held-local-state">Other UI that must change at once</h4>
      <p>
        Only the component itself shows the new value at once. Other UI that reads your state is
        late: it waits for the save, and for content that loads. This is also true for state that
        you set before an <code>await</code>, because it is part of the transition.
      </p>
      <p>
        <strong>This is easy to miss, because the control itself looks right.</strong> For example,
        a "Compact rows" switch moves at once, but the rows become compact a second later. Check
        everything that the control changes, with a slow server.
      </p>
      <p>
        If the UI need not wait for the work, start it <a href="#await-only">without awaiting it</a>
        . If it must wait, set the value in{" "}
        <a href="https://react.dev/reference/react/useOptimistic">
          <code>useOptimistic</code>
        </a>{" "}
        too, before anything else in the action, and let the other UI read that one:
      </p>
      <ConceptExample component="Switch" href="/components/switch">
        <CodeBlock>{`const [compact, setCompact] = useState(settings.compact);
const [shownCompact, showCompact] = useOptimistic(compact);

<Switch
  checked={shownCompact}
  checkedChangeAction={async (next) => {
    showCompact(next); // the rows change at once, and go back if the save fails
    await saveCompact(next);
    setCompact(next); // kept after the save
  }}
/>
<Rows compact={shownCompact} />`}</CodeBlock>
      </ConceptExample>
      <p>
        Pass the new value, as here, and not a function such as <code>{"(n) => n + 1"}</code>. React
        can apply the function twice while another action is pending.
      </p>
      <OldAnchors ids={["urgent-update"]} />
      <h4 id="after-await">
        After an <code>await</code>
      </h4>
      <p>
        A <code>setState</code> after an <code>await</code> renders at once. This is right for a
        result, and also for progress such as "3 of 5 uploaded".
      </p>
      <p>
        If the state makes content of your own load, such as a list below the component, read it
        through{" "}
        <a href="https://react.dev/reference/react/useDeferredValue">
          <code>useDeferredValue</code>
        </a>
        . The old content then stays until the new content is ready:
      </p>
      <CodeBlock>{`const [status, setStatus] = useState("open");
const shown = useDeferredValue(status); // above the <Suspense>

<Tabs.Root
  value={status}
  valueChangeAction={async (next) => {
    await saveFilter(next);
    setStatus(next); // <Orders> loads for the new status
  }}
>
  …
</Tabs.Root>
<div data-stale={shown !== status ? "" : undefined}>
  <Suspense fallback={<OrdersSkeleton />}>
    <Orders status={shown} />
  </Suspense>
</div>`}</CodeBlock>
      <p>
        <a href="/concepts/pending-and-optimistic#stale-content">Your own content</a> explains where
        to call the hook, how to load the same content again, and what a cache can do wrong. The
        panels of the component itself do not need this.
      </p>
      <OldAnchors ids={["no-action", "logging", "refetch-after"]} />
      <h3 id="await-only">What the component waits for</h3>
      <p>
        Return or <code>await</code> a promise if the UI should wait for it. The component then
        shows <code>data-pending</code>, and goes back if the promise rejects.
      </p>
      <p>
        For work in the background, do not return the promise. The component does not wait for it,
        so it cannot go back, and the error does not reach the <code>ActionErrorProvider</code>.
        Catch it yourself:
      </p>
      <CodeBlock>{`// The panel switches when the save has succeeded.
valueChangeAction={(next) => saveTab(next)}

// The panel switches at once. The save runs in the background.
valueChangeAction={(next) => { saveTab(next).catch(reportToMonitoring); }}`}</CodeBlock>
      <p>
        To log what users do, you need no action. Use the{" "}
        <a href="/concepts/event-log">event log</a>.
      </p>
      <h3 id="overlapping-actions">One call at a time</h3>
      <p>
        A component does not call an action again while the promise of the last call is pending.
        Your saves therefore reach the server in the order in which the user acted, and an old
        response never overwrites a newer one.
      </p>
      <p>
        The screen does not wait. What happens to an act in the meantime depends on the component:
      </p>
      <ul>
        <li>
          <strong>A button</strong> ignores a second click, so a double click on Save saves once.
          The <code>whilePending</code> prop{" "}
          <a href="/concepts/pending-and-optimistic#second-click">changes this</a>. Another button
          can still run: see{" "}
          <a href="/components/button#exclusive">Buttons that exclude each other</a>.
        </li>
        <li>
          <strong>A form</strong> ignores a second submit with the same data. A submit with other
          data waits its turn. A chat needs more: see{" "}
          <a href="/components/field#message-box">A message box</a>.
        </li>
        <li>
          <strong>A single value</strong>, such as a Toggle or a Select: the newest value shows at
          once and waits. A value that was replaced while it waited is never sent.
        </li>
        <li>
          <strong>Several values</strong>, such as a CheckboxGroup, and the removals of a TagGroup:
          every change shows at once and waits its turn. If one fails, only that change is undone,
          and the <code>next</code> of the later calls does not contain it.
        </li>
        <li>
          <strong>
            The <code>uploadAction</code> of a{" "}
            <a href="/components/file-upload#uploading">FileUpload</a>
          </strong>{" "}
          is the exception: three files are uploaded at the same time, and not in a transition.
        </li>
      </ul>
      <p>
        The calls of different components do not wait for each other, and neither do those of
        different props of one component.
      </p>
      <h4>State in a waiting call</h4>
      <p>
        A call that waited uses the action from the moment when the user acted. The state that it
        reads is from that moment too. So do not compute new state from a variable of your
        component. Pass a function to the setter:
      </p>
      <CodeBlock>{`removeAction={async (id) => {
  await api.removeTag(id);
  setTags((tags) => tags.filter((tag) => tag !== id)); // not tags.filter(…) on the variable
}}`}</CodeBlock>
      <h4 id="key">
        Another record, another <code>key</code>
      </h4>
      <p>
        If a control or a form can switch to another record, give it the id of the record as its{" "}
        <code>key</code>. Without the <code>key</code>, a waiting change of the old record can be
        lost or mixed with a change of the new one, because the component cannot see that the record
        is another one.
      </p>
      <CodeBlock>{`<TextField key={task.id} defaultValue={task.title} valueCommitAction={(title) => rename(task.id, title)} />`}</CodeBlock>
      <h4>Limits</h4>
      <ul>
        <li>
          <strong>Give your requests a timeout.</strong> If a promise never settles, later changes
          show on the screen and are never saved. A warning appears in development after 10 seconds.
        </li>
        <li>
          <strong>Do not rely on the user's event in a call that may wait.</strong> By then,{" "}
          <code>details.event.preventDefault()</code> does nothing, and the browser may refuse to
          write to the clipboard.
        </li>
        <li>
          <strong>Changing several values yourself</strong> does not change the calls that wait. For
          example, disable a "Clear all" button while the control is pending.
        </li>
      </ul>
      <OldAnchors ids={["what-waits"]} />
      <h3 id="pending-actions-hold-transitions">While another action is pending</h3>
      <p>
        A pending action in one component does not delay another component. But React holds every
        transition in the app until all pending actions have settled. You notice this in four
        places:
      </p>
      <ul>
        <li>
          <strong>Your own transitions wait</strong>, for example a navigation, if your router
          renders it in a transition.
        </li>
        <li>
          <strong>Your own content may show its fallback.</strong> To avoid the hold, a component
          calls your action outside a transition while another action is pending. If content loads
          from the state that you set, read that state through{" "}
          <a href="https://react.dev/reference/react/useDeferredValue">
            <code>useDeferredValue</code>
          </a>
          , and the old content stays: see{" "}
          <a href="/concepts/pending-and-optimistic#stale-content">Your own content</a>.
        </li>
        <li>
          <strong>A component waits for actions that the library cannot see</strong>: your own{" "}
          <code>startTransition</code> with an async function, a plain{" "}
          <code>{"<form action>"}</code>, and a Button with a <code>formAction</code>.
        </li>
        <li>
          <strong>
            A form with <code>useActionState</code> stays pending
          </strong>{" "}
          until the other actions have settled too, and only then shows its errors, because React
          holds the result. The same holds for other state that you pass as the <code>errors</code>{" "}
          or <code>error</code> of a <code>Form.Root</code>. A form whose action{" "}
          <a href="/components/field#how-it-works">returns its errors</a> shows them at once, but
          its reset after a success waits too.
        </li>
      </ul>
      <OldAnchors ids={["request", "fact", "urgent-open", "urgent-from-part"]} />
      <h3 id="overlays">Overlays</h3>
      <p>
        An overlay that only its Trigger opens needs no state of yours. To open or close it from
        your code, control it with one callback:
      </p>
      <CodeBlock>{`const [open, setOpen] = useState(false);

<Menu.Item action={() => setOpen(true)}>Delete…</Menu.Item>
<Dialog.Root open={open} openChangeAction={setOpen}>`}</CodeBlock>
      <p>
        The callback hears every open and every close, also Escape. Escape has already closed the
        dialog when the callback is called.{" "}
        <a href="/concepts/browser-owned-state#requests-and-facts">Browser-owned state</a> explains
        the difference.
      </p>
      <h3 id="server-functions">Server Functions</h3>
      <p>You can pass a Server Function to any action prop, also from a Server Component:</p>
      <CodeBlock>{`import { setFavorite } from "./actions"; // "use server"

<Toggle defaultPressed={post.favorite} pressedChangeAction={setFavorite.bind(null, post.id)}>`}</CodeBlock>
      <p>
        The server receives <code>(next, details)</code>, but <code>details.event</code> and{" "}
        <code>details.reject</code> cannot be sent. A Server Function refuses a change by throwing.
      </p>
      <OldAnchors ids={["form-actions"]} />
      <h3 id="form-channel">Forms</h3>
      <p>
        React's form features and a control's action are independent. A control in a{" "}
        <code>{"<form>"}</code> needs no action: it posts its value under its <code>name</code>,
        like a native input, and does not show <code>data-pending</code> while the form submits. To
        save one control on its own, give it an action.{" "}
        <a href="/components/field">Field and Form</a> describes forms.
      </p>
      <h3 id="native-handlers">Native event handlers</h3>
      <p>
        A part accepts the DOM event props that it does not use itself. For example,{" "}
        <code>onPointerEnter</code> works on a Tab. A Toggle has no <code>onClick</code>, because
        its API for a click is the action. If you need the raw event, put a handler on the{" "}
        <a href="/concepts/render">
          <code>render</code> element
        </a>
        .
      </p>
      <h3 id="details">Details</h3>
      <p>These are on other pages:</p>
      <ul>
        <li id="reason">
          <a href="/concepts/action-details#reason">
            <code>details.reason</code>
          </a>
          : why the component changed.
        </li>
        <li id="details-valid">
          <OldAnchors ids={["reject-valid"]} />
          <a href="/concepts/action-details#valid">
            <code>details.valid</code>
          </a>
          : whether the new value passes validation.
        </li>
        <li id="typed-values">
          <a href="/concepts/action-details#typed-values">Typed values</a>: your own union type as
          the type of the value.
        </li>
        <li id="multiple-values">
          <a href="/concepts/action-details#several-values">Several values</a>: the order of the
          arrays.
        </li>
        <li id="handlers">
          <OldAnchors ids={["on-handler", "urgent-lane"]} />
          <a href="/concepts/action-details#handlers">
            <code>on*</code> handlers
          </a>
          : callbacks for what has already happened.
        </li>
        <li id="reject">
          <OldAnchors ids={["reject-server", "keep-draft"]} />
          <a href="/concepts/action-errors#reject">
            <code>details.reject()</code> and <code>keepDraft()</code>
          </a>
          : your own message for a failure.
        </li>
      </ul>
    </DocPage>
  );
}
