import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample } from "../components/Concept.js";
import { Example } from "../components/Example.js";
import { DocPage } from "../components/DocPage.js";
import { TabsSuspending } from "../examples/TabsSuspending.js";

export function SuspensePage() {
  return (
    <DocPage
      title="Suspense"
      description="FUNSTACK UI content regions keep old content on screen while new content suspends. You own the Suspense boundaries."
    >
      <p className="page-intro">
        Suspending children are the normal case, not an edge case. Content that reads data with{" "}
        <code>use()</code> works inside any FUNSTACK UI{" "}
        <a href="/concepts/pending-and-optimistic#content-region">content region</a> without extra
        props.
      </p>

      <h3>You own the boundaries</h3>
      <p>
        You decide where a fallback appears, because that is a layout decision. The library never
        wraps <code>children</code> in <code>{"<Suspense>"}</code> and has no <code>fallback</code>{" "}
        props. Put a boundary wherever you would put one without the library, for example above the
        whole component.
      </p>

      <h3>What happens when new content suspends</h3>
      <p>
        When the content for a new value suspends, the old content stays on screen instead of the
        fallback. This works because a{" "}
        <a href="/concepts/pending-and-optimistic#content-region">content region</a> shows the{" "}
        <a href="/concepts/pending-and-optimistic#committed">committed value</a>, and React does not
        hide visible content behind a fallback while the new content renders in the background.
      </p>
      <p>
        Meanwhile, the <a href="/concepts/pending-and-optimistic#trigger">trigger</a> already shows
        the new value, and it carries <code>data-pending</code> together with the state owner. When
        the data arrives, the new content replaces the old in one commit. If the user chooses
        something else in the meantime, only the latest choice is committed.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          When the user selects a tab whose panel suspends, the current panel stays on screen. The
          new tab is already selected, and the Root and that tab carry <code>data-pending</code>.
        </p>
        <p>
          With automatic activation, each arrow key selects a tab. If the user presses arrow keys
          quickly, only the panel of the last tab is committed.
        </p>
        <Example file="TabsSuspending.tsx">
          <TabsSuspending />
        </Example>
      </ConceptExample>
      <p>The same rule covers two more cases:</p>
      <ul>
        <li>
          <strong>Content that is hidden until it opens</strong> waits in the closed state. The
          trigger is pending, and the content opens once it is complete.
        </li>
        <li>
          <strong>Content that is rendered again for new input</strong>, such as search results,
          keeps the previous result on screen until the next one is ready. The component marks the
          old result as stale.
        </li>
      </ul>
      <p>
        The <strong>Suspense</strong> section of each component page describes what the component
        does.
      </p>
      <ConceptExample component="Accordion" href="/components/accordion#suspense">
        <p>
          In <a href="/concepts/browser-owned-state#two-modes">library mode</a>, an Accordion item
          whose content suspends stays closed, with its trigger pending, until the content is ready.
          An <code>Accordion.Panel</code> is always mounted, so pass it a function child to render
          the content only when the item is open. The function receives the committed{" "}
          <code>open</code> state.
        </p>
      </ConceptExample>
      <ConceptExample component="Combobox" href="/components/combobox#suspense">
        <p>
          A Combobox renders its results from a deferred copy of the typed text. For an async
          search, put a <code>{"<Suspense>"}</code> boundary in the List and read{" "}
          <code>use(search(query))</code> inside it.
        </p>
        <p>
          The first load shows the fallback, because the boundary is new. After that, the previous
          results stay on screen while the user types, marked with <code>data-stale</code> and{" "}
          <code>aria-busy</code>. Only the latest query is ever rendered, so an old response cannot
          replace a newer one.
        </p>
      </ConceptExample>

      <h3>Opting into a fallback</h3>
      <p>
        To show a fallback instead of waiting, for example a skeleton, put a boundary inside the
        content region. A boundary that mounts together with the new content shows its fallback at
        once. This is a React rule.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <CodeBlock>{`<Tabs.Panel value="orders">
  <Suspense fallback={<OrdersSkeleton />}>
    <Orders />
  </Suspense>
</Tabs.Panel>`}</CodeBlock>
        <p>
          An unselected panel unmounts by default. The boundary is therefore new on every switch,
          and shows its fallback each time.
        </p>
        <p>
          A boundary that stays mounted shows its fallback only on the first load. This is the case
          for a boundary that several tabs share. To get the fallback on every switch there, give
          the boundary a key: <code>{"<Suspense key={tab}>"}</code>.
        </p>
      </ConceptExample>

      <h3 id="triggers">Keep triggers from suspending</h3>
      <p>
        Do not let the content of a <a href="/concepts/pending-and-optimistic#trigger">trigger</a>{" "}
        suspend. If it does, the nearest Suspense boundary above the trigger replaces it, and
        everything else inside that boundary, with the fallback. This happens because a trigger
        renders <a href="/concepts/pending-and-optimistic#optimistic">optimistic state</a>, which
        React shows at once instead of in the background.
      </p>
      <p>To keep the trigger on screen:</p>
      <ul>
        <li>
          Do not suspend in a trigger's <code>children</code> function, or put a Suspense boundary
          inside the trigger around the part that suspends. The props tables mark these props "must
          not suspend".
        </li>
        <li>
          Do the same for content that a component renders before it is shown. Keep it static, or
          put the boundary inside the part that shows it.
        </li>
      </ul>

      <h3 id="selective-hydration">Boundaries that hydrate late</h3>
      <p>
        With streaming server rendering, a boundary whose content is still loading keeps its server
        HTML until it hydrates. The rest of a Listbox, a Tree or a TagGroup already works during
        that time: the user can pick, open or remove items, and the optimistic state shows at once.
      </p>
      <p>
        What waits is the end of the action. <code>data-pending</code> clears, or a failed change
        rolls back, only when the boundary has hydrated. This is because React does not hydrate the
        boundary while an action of the collection is pending.
      </p>
      <p>
        React replaces the server HTML of such a boundary with its fallback if an update outside a
        transition reaches it. The library never sends such an update, but your code can. Avoid
        these two cases:
      </p>
      <ul>
        <li>
          <strong>An urgent update above the boundary.</strong> For example, you change a context,
          or a controlled <code>value</code>, with a plain <code>setState</code>. Set such state
          inside <code>startTransition</code> or in an action.
        </li>
        <li>
          <strong>
            A boundary created in the Root's function <code>children</code>.
          </strong>{" "}
          The Root renders again at every pick. Put the boundary in a part's children, or in a
          component of its own.
        </li>
      </ul>
      <p>The page stays correct in either case: the boundary shows its content once it is ready.</p>
    </DocPage>
  );
}
