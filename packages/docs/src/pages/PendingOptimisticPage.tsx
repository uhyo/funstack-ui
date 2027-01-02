import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Term, OldAnchors } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { Example } from "../components/Example.js";
import { TabsSuspending } from "../examples/TabsSuspending.js";

export function PendingOptimisticPage() {
  return (
    <DocPage
      title={"Pending, optimistic state and Suspense"}
      description={
        "While an action runs, the part that the user clicked shows the new value at once, and content shows the old one until the new content is ready. Where data-pending lands, how to show a fallback instead, and what a second click does."
      }
    >
      <p className="page-intro">
        While an action runs or content loads, a component follows one rule:{" "}
        <strong>triggers show what the user asked for, and content shows what is ready.</strong> So
        a click has an effect at once, and the old content stays on screen until the new content
        replaces it.
      </p>
      <h3 id="terms">Triggers and content</h3>
      <p>
        A <Term id="trigger">trigger</Term> is a part that the user acts on, such as a tab, a
        checkbox or the button of a menu. It shows the <Term id="optimistic">optimistic value</Term>
        : the value that the user asked for, before the action has ended.
      </p>
      <p>
        A <Term id="content-region">content region</Term> is a part that shows what belongs to the
        value, such as a tab panel or an open dialog. It shows the{" "}
        <Term id="committed">committed value</Term>: the value that is accepted, which is your state
        in a controlled component.
      </p>
      <p>
        The <Term id="state-owner">state owner</Term> is the part that holds the state and runs the
        action. Usually it is the <code>Root</code>.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          The content of a tab takes 1.2 seconds to load. The new tab is selected at once and shows
          a spinner. The old panel stays, although there is a <code>{"<Suspense>"}</code> above the
          Tabs.
        </p>
        <Example file="TabsSuspending.tsx" css="tabs.css">
          <TabsSuspending />
        </Example>
      </ConceptExample>
      <p>
        If the action fails, the trigger goes back to the committed value. This is a{" "}
        <Term id="rollback">rollback</Term>, and you write nothing for it. It happens at once, also
        while other actions are pending.
      </p>
      <p>
        Assistive technology hears the optimistic value, for example in <code>aria-pressed</code>.
        For a popup it hears whether the popup is shown.
      </p>
      <OldAnchors ids={["pending", "testing"]} />
      <h3 id="data-pending">
        Where <code>data-pending</code> lands
      </h3>
      <p>
        <code>data-pending</code> is on the trigger that the user is waiting for, and on the state
        owner. It lasts from the click until the new content is on screen. The action of another
        component does not make it longer, with two exceptions:
      </p>
      <ul>
        <li>
          <strong>A controlled component whose value you do not change</strong> stays pending until
          all pending actions have settled. If you refuse a change, call{" "}
          <code>details.reject()</code>, and it goes back at once.
        </li>
        <li>
          <strong>
            A form that shows the state of <code>useActionState</code>
          </strong>
          , or other errors that you pass as props, also waits for them: see{" "}
          <a href="/components/field#use-action-state">Field and Form</a>.
        </li>
      </ul>
      <p>These rules say which parts have it:</p>
      <ul>
        <li>
          <strong>Content never has it.</strong> To dim the old content, select it through the state
          owner.
        </li>
        <li>
          <strong>A button that closes its dialog or popover</strong> has it from the click until
          the popup has closed.
        </li>
        <li>
          <strong>A menu closes when the user chooses an item.</strong> The Trigger has it until the
          item's action has settled, and so has the item when the menu is opened again.
        </li>
        <li>
          <strong>Escape is never pending</strong>, because the popup is closed at once.
        </li>
      </ul>
      <p>
        The <code>className</code>, <code>style</code> and <code>children</code> props also accept a
        function of the state, which has <code>pending</code>:
      </p>
      <CodeBlock language="css">{`.tabs[data-pending] .panel { opacity: 0.6; transition: opacity 150ms 150ms; }`}</CodeBlock>
      <CodeBlock>{`<Tabs.Tab value="billing">
  {({ pending }) => <>Billing{pending && <Spinner aria-hidden />}</>}
</Tabs.Tab>`}</CodeBlock>
      <p>
        If the label changes while pending, the accessible name changes too, and a test that looks
        for the button by name does not find it. Use an <code>aria-hidden</code> spinner, or an{" "}
        <code>aria-label</code> that stays the same.
      </p>
      <OldAnchors ids={["selective-hydration"]} />
      <h3 id="suspense">Suspense</h3>
      <p>
        Content that loads with <code>use()</code> works in every content region. The component
        waits with the change until the content is ready:
      </p>
      <ul>
        <li>A new tab panel replaces the old one when it is complete.</li>
        <li>A popup or a branch opens when its content is complete.</li>
        <li>Search results stay on screen, marked as stale, until the next ones are ready.</li>
      </ul>
      <p>
        You place every <code>{"<Suspense>"}</code>. The library never adds one, and has no{" "}
        <code>fallback</code> props.
      </p>
      <p>
        For a boundary that is still loading its server HTML, see{" "}
        <a href="/concepts/server-components#late-hydration">Boundaries that hydrate late</a>.
      </p>
      <h4 id="stale-content">Your own content: keep the old and mark it stale</h4>
      <p>
        Content of your own can load from your state too, such as a table below a filter. To keep
        the old rows until the new ones are ready, read the state through{" "}
        <a href="https://react.dev/reference/react/useDeferredValue">
          <code>useDeferredValue</code>
        </a>
        , above the <code>{"<Suspense>"}</code>. The rows are stale while the two values differ:
      </p>
      <CodeBlock>{`const shown = useDeferredValue(query);

<div className="results" data-stale={shown !== query ? "" : undefined}>
  <Suspense fallback={<RowsSkeleton />}>
    <Rows query={shown} />
  </Suspense>
</div>`}</CodeBlock>
      <CodeBlock language="css">{`.results[data-stale] { opacity: 0.6; transition: opacity 150ms 150ms; }`}</CodeBlock>
      <ul>
        <li>
          <strong>
            Call the hook above the <code>{"<Suspense>"}</code>
          </strong>
          , in a component that stays on screen while the content loads.
        </li>
        <li>
          <strong>
            Put a <code>key</code> inside the <code>{"<Suspense>"}</code>
          </strong>
          , and give it the deferred value. For example, an Error Boundary that starts again with
          every query is <code>{"<RowsErrorBoundary key={shown}>"}</code> directly around the rows.
          A <code>key</code> on the <code>{"<Suspense>"}</code>, or on an element around it, makes a
          new boundary, which shows its fallback at every change.
        </li>
        <li>
          <strong>
            <code>data-stale</code> appears only if the state changes outside a transition
          </strong>
          , such as in an <code>onChange</code> or after an <code>await</code>. In a transition, the
          old rows stay too, but both values change together. This is the case for{" "}
          <code>{"valueChangeAction={setQuery}"}</code> and for the navigation of most routers. The
          control then has <code>data-pending</code>, and you can dim the rows with it:{" "}
          <code>.page:has(.filter[data-pending]) .results</code>.
        </li>
        <li>
          <strong>To load the same content again, change a number in the query.</strong> The number
          must also be part of the key of your cache, so that the old entry stays:
        </li>
      </ul>
      <CodeBlock>{`const [query, setQuery] = useState({ status: "open", version: 0 });
const shown = useDeferredValue(query);

<Button action={() => setQuery((q) => ({ ...q, version: q.version + 1 }))}>Refresh</Button>`}</CodeBlock>
      <p>
        <strong>Do not clear the cache to refresh.</strong> The old content needs its entry until
        the new content is ready. If your cache can only be cleared, the fallback may appear.{" "}
        <code>startTransition</code> around the clearing and the state change avoids it only if
        nothing else renders the content in the meantime.
      </p>
      <h4 id="search">A search field that asks the server: debounce</h4>
      <p>
        Wait until the user stops typing, and then change the query. The text itself changes at
        once. Compare with the text, so that the old rows are stale from the first key. In a
        Combobox, <a href="/components/combobox#debounce">delay the request</a> instead.
      </p>
      <CodeBlock>{`const [text, setText] = useState("");
const [query, setQuery] = useState("");
const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
const shown = useDeferredValue(query);
const stale = shown !== text;

<input
  type="search"
  aria-label="Search"
  value={text}
  onChange={(event) => {
    const next = event.target.value;
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setQuery(next), 250);
  }}
/>`}</CodeBlock>
      <h4 id="fallback">Showing a fallback instead</h4>
      <p>
        To open at once and show a skeleton, put a <code>{"<Suspense>"}</code> inside the content
        region. A boundary that is mounted with the new content shows its fallback:
      </p>
      <CodeBlock>{`<Tabs.Panel value="orders">
  <Suspense fallback={<OrdersSkeleton />}>
    <Orders />
  </Suspense>
</Tabs.Panel>`}</CodeBlock>
      <p>
        A boundary that stays mounted shows its fallback only the first time. To see it at every
        change, give the boundary a <code>key</code>.
      </p>
      <OldAnchors ids={["triggers"]} />
      <h4 id="no-suspense-in-triggers">Triggers must not suspend</h4>
      <p>
        Do not load data in the content of a trigger. A trigger changes at once, so React would show
        the nearest fallback above it, and the whole component could disappear. If a label must
        load, put a <code>{"<Suspense>"}</code> inside the trigger.
      </p>
      <p>
        The same is true for content that a component renders before it is shown, as in{" "}
        <a href="/concepts/browser-owned-state#two-modes">JS-free mode</a>.
      </p>
      <h3 id="second-click">A second click while pending</h3>
      <p>
        A trigger that changes a value accepts every click. The new value shows at once, and its
        call <a href="/concepts/action-props#overlapping-actions">waits its turn</a>.
      </p>
      <p>
        A <Term id="pure-trigger">pure trigger</Term> runs a task and has no value, such as a
        Button, a <code>Menu.Item</code> or a <code>Dialog.Close</code>. It ignores a second click
        until the promise of its action has settled. It has <code>aria-disabled</code> meanwhile,
        and keeps the focus.
      </p>
      <p>
        If every click of an async action must run, set <code>{'whilePending="run"'}</code>. The
        calls then overlap. A synchronous action always runs on every click.
      </p>
      <CodeBlock>{`<Button action={save}>Save</Button>                          // a double click saves once
<Button action={() => setCount((c) => c + 1)}>+1</Button>    // synchronous: every click counts
<Button action={addJob} whilePending="run">Add job</Button>  // async, and every click runs`}</CodeBlock>
      <p>
        Two different buttons can run at the same time. If they must not, such as Approve and
        Reject, put them in an <a href="/components/exclusive-actions">ExclusiveActions</a>.
      </p>
    </DocPage>
  );
}
