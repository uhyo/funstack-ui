import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Terms } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";

export function TransitionsPage() {
  return (
    <DocPage
      title="Transitions & ViewTransition"
      description="Every state change in FUNSTACK UI is a transition. Parts whose content is driven by library state take a transition prop that renders a <ViewTransition>: a class animates the instance's own changes, a type map keyed on the public fsui-* transition types follows React's rules."
    >
      <p className="page-intro">
        Every state change the library makes is a React transition. That is what lets React keep old
        content on screen, and it is also what lets <code>&lt;ViewTransition&gt;</code> animate the
        change.
      </p>

      <h3 id="terms">Terms</h3>
      <Terms
        items={[
          {
            id: "commit",
            term: "Commit",
            definition:
              "The moment React applies a finished render to the DOM. One user interaction can lead to several commits: the synchronous one that shows the [optimistic value](/concepts/pending-and-optimistic#optimistic), and the transition commit that ends the action.",
          },
          {
            id: "view-transition",
            term: "View transition",
            definition:
              "The browser's View Transition API: it snapshots the page before and after a DOM change and animates between the two. React starts one for a transition commit when a `<ViewTransition>` boundary in the tree is affected.",
          },
          {
            id: "transition-type",
            term: "Transition type",
            definition:
              "A string attached to a transition with React's `addTransitionType`. A `<ViewTransition>` can pick its animation by type, and CSS can match it with `:active-view-transition-type()`.",
          },
        ]}
      />

      <h3 id="transition-prop">
        The <code>transition</code> prop
      </h3>
      <p>
        Each part whose mount, unmount or content is driven by library state has a{" "}
        <code>transition</code> prop. When you pass it, the part renders a{" "}
        <code>&lt;ViewTransition&gt;</code> as the outermost node of its output; without it, the
        part renders no boundary at all. The value has exactly React's type: <code>"auto"</code>,{" "}
        <code>"none"</code>, a View Transition class, or a map from transition type to class. A
        string and a map do different things:
      </p>
      <Table
        head={["`transition`", "What animates"]}
        rows={[
          [
            'a class (`"fade"`, `"auto"`)',
            "this instance's own changes that the library dispatched (its open and close, its switch, its item opening, its action ending), and its own mount and unmount, whatever caused them, when the part is the top of what mounts or unmounts ([Mount and unmount](#mount-unmount)). Nothing else: not an unrelated transition, not another part of the same kind, not content that changes inside it",
          ],
          [
            '`"none"`',
            "nothing; the boundary stays, so you can switch to a class without a remount",
          ],
          [
            "a type map",
            "React's rules, unchanged: each entry animates every commit that carries its type, on every part that has the map and that the commit reaches ([Type maps](#type-maps))",
          ],
        ]}
      />
      <p>
        Under the hood the string is a type map keyed on an internal type that only this instance's
        dispatch adds. You never write that type, and its text is not API, but you may see it (
        <code>fsui-i-…</code>) in <code>:active-view-transition-type()</code> or in React's view
        transition events.
      </p>
      <p>
        Treat <code>transition</code> as static. Changing it between <code>undefined</code> and a
        value remounts the part (development warns); switching between <code>"none"</code> and a
        class does not. Any value, <code>"none"</code> and a type map that does not match included,
        has a cost: when the part mounts or is revealed in a transition (a tab switch with{" "}
        <code>keepMounted</code> <code>false</code> or <code>true</code>, a part inside a dialog
        that opens), React starts a document view transition. The browser then cross-fades the whole
        page for 250 ms, and the next transition commit waits for it. A closed popup is the
        exception: it mounts in two steps and starts none (
        <a href="#closed-popups">Closed popups</a>).
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          <code>Tabs.Panel</code> takes <code>transition</code>, which animates the swap from one
          panel to the next. A class animates every switch of this Tabs; a type map picks a slide
          direction from the Tabs transition types (what else such a map names:{" "}
          <a href="#type-maps">Type maps</a>):
        </p>
        <CodeBlock>{`<Tabs.Panel value="billing" transition="fade">...</Tabs.Panel>

<Tabs.Panel
  value="billing"
  transition={{ "fsui-tabs-next": "slide-left", "fsui-tabs-prev": "slide-right", default: "none" }}
>
  ...
</Tabs.Panel>`}</CodeBlock>
        <CodeBlock language="css">{`::view-transition-old(.slide-left) { animation: 160ms ease-in both slide-out-left; }
::view-transition-new(.slide-left) { animation: 160ms ease-out both slide-in-right; }

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) { animation: none !important; }
}`}</CodeBlock>
      </ConceptExample>
      <p>
        Every animation comes from your stylesheet, so reduced motion is yours to handle: when you
        write an animation (a view transition or plain CSS), add a{" "}
        <code>prefers-reduced-motion</code> rule like the one above.
      </p>
      <p>
        If you want only your own named animations, you can opt out of the page cross-fade with the
        CSS below. It is optional and applies to every view transition on the page, including your
        router's. The last rule keeps clicks working, in Firefox, on content that is not animating (
        <a href="#input">Input during a view transition</a>).
      </p>
      <CodeBlock language="css">{`::view-transition-old(root),
::view-transition-new(root) { animation: none; }
/* or: :root { view-transition-name: none; } */

::view-transition { pointer-events: none; }`}</CodeBlock>

      <h4 id="mount-unmount">Mount and unmount</h4>
      <p>
        &quot;Its own mount and unmount&quot; follows React&apos;s rule for enter and exit. In a
        transition commit, React plays a boundary&apos;s enter or exit only when the boundary is the
        top of the content that is inserted or removed: no DOM element of that content sits above
        it. Components that render no element of their own (a function component, a Fragment) do not
        count. So a part with a string animates its own mount and unmount when it is inserted or
        removed itself, and not when a DOM element around it is inserted or removed in the same
        commit. To animate that, put your own <code>&lt;ViewTransition&gt;</code> around the
        outermost element that is inserted or removed. Like any boundary, it starts a document view
        transition when it mounts in a transition (<a href="#transition-prop">the cost above</a>).
      </p>
      <h4 id="closed-popups">Closed popups mount in two steps</h4>
      <p>
        A popup is usually placed long before it opens: a row's <code>AlertDialog</code> in a table
        that a Suspense boundary reveals, a <code>Popover</code> on a page a navigation mounts, a
        nested <code>Dialog</code> in the content of another. If its Popup has{" "}
        <code>transition</code>, its boundary would be placed in that transition and start a
        document view transition with nothing visible to animate. So the Popup of a Dialog,
        AlertDialog, Drawer, Popover, HoverCard, Menu (a submenu&apos;s too), Combobox and
        MultiSelect that is closed when it mounts on the client renders nothing in its mount commit,
        and its element inside the boundary in a synchronous commit right after, before the browser
        paints. React starts no view transition for that commit. The element is created once; every
        open after that is an update and animates as usual.
      </p>
      <p>
        What you can see: the Popup&apos;s <code>ref</code> is still <code>null</code> in the layout
        effects and mount effects (<code>useEffect(…, [])</code>) of the component that renders it,
        and <code>document.getElementById</code> finds no popup there. Read the ref when you use it
        (in an event handler), or use a callback ref, which is called with the element once it
        exists. Not affected: a Popup that is open when it mounts (its mount is its enter and
        animates), a hydrated Popup, a Popup without <code>transition</code>, and JS-free mode.
        Still affected: a mounted Popup that a Suspense boundary hides behind its fallback and
        reveals again, or that an <code>&lt;Activity&gt;</code> hides and reveals: that reveal
        starts a view transition, unless a DOM element around the popup is revealed with it.
      </p>
      <ConceptExample component="Button" href="/components/button">
        <p>
          A <code>Button</code> with <code>transition="fade"</code> whose <code>action</code>{" "}
          removes it. The removal must commit in the action&apos;s transition: <code>close</code>{" "}
          sets the state before any <code>await</code>, or wraps it in <code>startTransition</code>{" "}
          after one (<a href="/concepts/action-props#after-await">After an await</a>); an urgent
          removal plays nothing.
        </p>
        <CodeBlock>{`{/* The Button is the top of what is removed: its exit plays. */}
{open && <Button transition="fade" action={close}>Close issue</Button>}

{/* The <div> is the top of what is removed: nothing plays. */}
{open && (
  <div className="close-row">
    <Button transition="fade" action={close}>Close issue</Button>
  </div>
)}

{/* Your boundary is the top: the whole row fades out. */}
{open && (
  <ViewTransition exit="fade" default="none">
    <div className="close-row">
      <Button action={close}>Close issue</Button>
    </div>
  </ViewTransition>
)}`}</CodeBlock>
      </ConceptExample>

      <h4 id="controlled">A controlled part changed by your own transition</h4>
      <p>
        A string answers only the library's own dispatches, so a change you make yourself, a
        controlled <code>open</code> or <code>value</code> set in your own{" "}
        <code>startTransition</code> (a keyboard shortcut, a route), does not update the part
        through it, even if you add a type. A part that mounts, unmounts or is revealed by the
        change still animates through the string, when it is the top of what changes (
        <a href="#mount-unmount">above</a>): a <code>Tabs.Panel</code> with the default{" "}
        <code>keepMounted</code> on a controlled switch, a part you render conditionally. For an
        update (every Popup, an <code>Accordion.Item</code>, a <code>Collapsible.Root</code>), pass
        a map keyed on the public type of the change and name the cause in your transition with{" "}
        <code>addTransitionType</code>. The map also matches the library&apos;s own dispatches,
        which carry the same types:
      </p>
      <CodeBlock>{`<Dialog.Popup transition={{ "fsui-dialog-open": "fade", "fsui-dialog-close": "fade", default: "none" }} />

startTransition(() => {
  addTransitionType("fsui-dialog-open");
  setOpen(true);
});`}</CodeBlock>
      <p>
        Each component page lists its types in its <strong>Transition types</strong> section; they
        are public API for this. A type name of your own works too. A change with no transition to
        put a type in (a <code>useDeferredValue</code> render) needs a map with a{" "}
        <code>default</code> entry and its cost (below).
      </p>

      <h4 id="urgent-controlled">A controlled part changed by an urgent update</h4>
      <p>
        React starts a view transition only for a transition commit (
        <a href="#what-animates-when">What animates when</a>). A controlled <code>open</code> or{" "}
        <code>value</code> that changes in an{" "}
        <a href="/concepts/action-props#urgent-update">urgent update</a> changes the trigger in a
        synchronous commit, which never animates, and the content region (a Panel, a Popup) in the
        deferred render that follows, and a pending action holds neither. That deferred commit
        carries no transition types, so a string <code>transition</code> does not animate it; a type
        map with a class on <code>default</code> does. (An uncontrolled part with no action prop
        also writes urgently, but it adds its types to its deferred commit, so it animates as in a
        transition:{" "}
        <a href="/concepts/action-props#no-action">An uncontrolled component with no action prop</a>
        .) Your own <code>startTransition</code> makes the update a transition only when the state
        lives in React. State read with <code>useSyncExternalStore</code> (a store outside React)
        stays urgent: React&apos;s{" "}
        <a href="https://react.dev/reference/react/useSyncExternalStore#caveats">documentation</a>{" "}
        says that mutations to such a store cannot be marked as non-blocking transition updates. A
        router that keeps its state in such a store renders every navigation urgently, so a part
        controlled by the URL animates a change that comes from the router only through its deferred
        commit, which carries no reliable types.
      </p>
      <h4 id="tanstack-router">Worked example: TanStack Router</h4>
      <p>
        TanStack Router (1.170, client-side rendering) reads its location, search params and matches
        through <code>useSyncExternalStore</code>. A Tabs controlled by a search param (
        <a href="/components/tabs#router">Controlled by a router</a>), with a type map on its
        Panels, behaves like this in Chromium and Firefox (measured with a router of the same shape:
        a <code>useSyncExternalStore</code> store that <code>navigate</code> writes, and a write
        outside any event for Back):
      </p>
      <ul>
        <li>
          The Tab moves in a synchronous commit, and the Panel switches 20 to 60 ms later, in the
          deferred render that follows. That deferred commit starts a view transition around the
          switch.
        </li>
        <li>
          Back and Forward: that view transition carries no types. A class on the map&apos;s{" "}
          <code>default</code> animates the switch; a map keyed only on <code>fsui-tabs-next</code>{" "}
          / <code>-prev</code> animates nothing (and the view transition still has every cost of{" "}
          <a href="#input">Input during a view transition</a>
          ).
        </li>
        <li>
          A click or an arrow key runs <code>valueChangeAction</code>, which calls{" "}
          <code>navigate</code>. The direction type may or may not reach the switch: with nothing
          else pending the view transition carried none, and while another action was pending it
          carried <code>fsui-tabs-next</code>. Do not rely on it.
        </li>
        <li>A pending action elsewhere does not hold the Panel switch, in either case.</li>
        <li>
          Wrapping <code>navigate</code> in your own <code>startTransition</code> changes none of
          this.
        </li>
      </ul>
      <p>
        To animate the switch, mirror the search param into React state, let the Tabs read that
        state, and copy each new value into it in a transition that names the direction. Clicks,
        arrow keys, Back and Forward then all slide:
      </p>
      <CodeBlock>{`const order = ["overview", "comments", "activity"];
const { tab = "overview" } = route.useSearch();
const [shown, setShown] = useState(tab);
useEffect(() => {
  if (tab === shown) return;
  startTransition(() => {
    addTransitionType(order.indexOf(tab) > order.indexOf(shown) ? "fsui-tabs-next" : "fsui-tabs-prev");
    setShown(tab);
  });
}, [tab]);

<Tabs.Root value={shown} valueChangeAction={(next) => navigate({ search: { tab: next } })}>
  ...
  <Tabs.Panel value="comments" transition={{ "fsui-tabs-next": "slide-left", "fsui-tabs-prev": "slide-right", default: "none" }}>`}</CodeBlock>
      <p>
        The switch is then a transition like any other: a pending action holds it, and the Panel
        shows the old tab until it commits. Without the mirror, leave <code>transition</code> off
        Panels that the router controls: it buys a view transition per click and animates nothing
        useful.
      </p>
      <p>
        The router&apos;s own <code>viewTransition</code> option (<code>defaultViewTransition</code>{" "}
        on the router, with <code>types</code>) calls <code>document.startViewTransition</code>{" "}
        around the navigation itself; the <code>transition</code> prop and the <code>fsui-*</code>{" "}
        types play no part in it. Together with a Panel that has <code>transition</code>, a click
        starts two view transitions, and in Chromium the Panel&apos;s one can skip the router&apos;s
        (measured once in two clicks). Do not combine them.
      </p>

      <h4 id="siblings">Moving the siblings: the Accordion recipe</h4>
      <p>
        Because a string names only its own instance, the items below an Accordion item that opens
        are not part of its animation: they cross-fade to their new place with the page&apos;s root
        cross-fade, or jump if you switched that off. To make them slide, name every Item with a map
        that uses <code>"auto"</code> (the browser&apos;s move and resize, no class of yours) and
        keep the string on the Panel, which animates only the item that changed:
      </p>
      <CodeBlock>{`const move = { "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" };

<Accordion.Item value="a" transition={move}>
  <Accordion.Trigger>Shipping</Accordion.Trigger>
  <Accordion.Panel transition="fade">...</Accordion.Panel>
</Accordion.Item>`}</CodeBlock>
      <p>
        Every Item is then named in every open and close of the Accordion: the ones that moved
        travel, the others show nothing, and all of them take no clicks while it runs.
      </p>

      <h4 id="type-maps">Type maps</h4>
      <p>
        A map is passed to React as <code>default</code> unchanged, and React applies it to every
        part that has it and that the commit <strong>reaches</strong>. In react-dom 19.3 a commit
        reaches every boundary around something it changes, and every boundary that hangs off the
        changed path with no DOM element in between. So a Popup, a <code>Collapsible.Root</code> or
        a <code>Button</code> (their boundary is the top of the component) is reached by almost any
        commit near it, while a <code>Tabs.Panel</code> or an Accordion part (under the
        component&apos;s own element) is reached only by a change inside that element, or by one
        nested inside it:
      </p>
      <ul>
        <li>
          A typed entry resolves in every commit that carries the type, on every reached part with
          the map, changed or not. React keeps the class on all of them once one of them changes
          size, so each plays it on two identical images: invisible for a fade, visible for a slide
          or a scale (the other items of one Accordion, a parent menu when its submenu opens, an
          outer Tabs around an inner one). Use a class with motion in a map only where no other
          commit of its kind reaches the part, or use <code>"auto"</code>.
        </li>
        <li>
          A <code>default</code> entry resolves in <strong>every other</strong> transition commit on
          the page, a <code>useDeferredValue</code> render and a Suspense retry included.{" "}
          <code>{`{ default: "fade" }`}</code> on a mounted part, even a closed popup, turns every
          transition anywhere into a view transition of 250 ms or more, with the input costs below.
        </li>
        <li>
          A map without a <code>default</code> entry falls back to React&apos;s <code>"auto"</code>,
          which has the same cost. So a map ends with <code>default: "none"</code>, and so does the
          map of your own <code>&lt;ViewTransition&gt;</code> around content inside a part.
        </li>
      </ul>

      <h3 id="transition-types">Transition types</h3>
      <p>
        Each dispatch adds <code>fsui-&lt;component&gt;</code> and, where the change has a direction
        or kind, <code>fsui-&lt;component&gt;-&lt;change&gt;</code> through{" "}
        <code>addTransitionType</code>. They are public API: key your type maps on them, add them
        yourself for a controlled change, and match them in CSS. The types of the parts that take{" "}
        <code>transition</code>:
      </p>
      <Table
        head={["Part", "Types of the change"]}
        rows={[
          ["`Dialog.Popup`, `AlertDialog.Popup`", "`fsui-dialog-open`, `fsui-dialog-close`"],
          ["`Drawer.Popup`", "`fsui-drawer-open`, `fsui-drawer-close`"],
          ["`Popover.Popup`", "`fsui-popover-open`, `fsui-popover-close`"],
          ["`HoverCard.Popup`", "`fsui-hover-card-open`, `fsui-hover-card-close`"],
          [
            "`Menu.Popup`",
            "`fsui-menu-open`, `fsui-menu-close` (a submenu's too: a map on a parent menu plays when its submenu opens; the string does not)",
          ],
          [
            "`Combobox.Popup`",
            "`fsui-combobox-open`, `fsui-combobox-close` (never `fsui-combobox`: every value dispatch carries it)",
          ],
          ["`MultiSelect.Popup`", "`fsui-multi-select-open`, `fsui-multi-select-close`"],
          ["`NavigationMenu.Popup`", "`fsui-navigation-menu-open`, `fsui-navigation-menu-close`"],
          [
            "`Tabs.Panel`",
            "`fsui-tabs`, `fsui-tabs-next`, `fsui-tabs-prev` (DOM order of the new tab relative to the committed one)",
          ],
          ["`Accordion.Item`, `Accordion.Panel`", "`fsui-accordion-open`, `fsui-accordion-close`"],
          [
            "`Collapsible.Root`, `Collapsible.Panel`",
            "`fsui-collapsible-open`, `fsui-collapsible-close`",
          ],
          ["`Button`", "`fsui-button` (each `action` run)"],
        ]}
      />
      <p>
        Every component page lists its own types, or says that it has none, in its{" "}
        <strong>Transition types</strong> section. Components whose state never changes in a
        transition add none: their commits are urgent, or their state belongs to the browser.
      </p>
      <p>
        Match them in CSS with <code>:active-view-transition-type(fsui-tabs-next)</code>. Types you
        add yourself with <code>addTransitionType</code> in the synchronous part of an action join
        the same transition.
      </p>
      <p>
        Types are attached only to the commit that ends a dispatched action. A rollback after a
        rejection, or a controlled parent snapping the value back, carries no <code>fsui-*</code>{" "}
        type: neither animates with a string, and a type map needs a <code>default</code> entry
        (with its cost) if rollbacks should animate.
      </p>

      <h3 id="input">Input during a view transition</h3>
      <p>
        A view transition costs more than its animation. Measured in Chromium and Firefox with
        react-dom 19.3:
      </p>
      <ol>
        <li>
          <strong>
            An element that is animating takes no pointer input, in every engine, whatever your CSS.
          </strong>{" "}
          It is painted as a snapshot for the length of the transition and is not hit-tested, nor is
          anything inside it: a click there lands on the pseudo-element, or with{" "}
          <code>::view-transition {"{ pointer-events: none }"}</code> on whatever lies behind it.
          This also holds for an element you named in CSS (
          <code>.main {"{ view-transition-name: main }"}</code>): the browser captures it in every
          view transition on the page, React&apos;s included, so the whole region ignores clicks and
          drags each time. Do not put a <code>view-transition-name</code> on a region that holds
          controls.
        </li>
        <li>
          <strong>Content that is not animating</strong> gets clicks in Chromium. In Firefox the
          transition&apos;s overlay covers the viewport and a click is lost, not delayed;{" "}
          <code>::view-transition {"{ pointer-events: none }"}</code> restores it. That rule is
          needed for Firefox and does nothing for point 1.
        </li>
        <li>
          <strong>Every event in the frame in which React starts a view transition is lost.</strong>{" "}
          React switches its event handling off while it prepares a view transition and back on in
          the transition&apos;s update callback, about one frame later. An event the browser
          delivers in between calls no handler, yours or the library&apos;s, and is not replayed: a
          click is lost (Firefox delivers clicks there often; Chromium rarely), and a character
          typed then never reaches <code>onChange</code>, so the commit writes the old value back
          into a controlled input. Nothing in CSS prevents it, and a view transition in which
          nothing animates has the same window: do not start view transitions while the user acts (a
          string <code>transition</code> on a Combobox popup starts none after the open; a closed
          popup starts none when it mounts, <a href="#closed-popups">Closed popups</a>).
        </li>
        <li>While a view transition runs, every later transition commit waits for it.</li>
      </ol>
      <p>
        So the mitigation is fewer and shorter view transitions: strings on the library&apos;s
        parts, maps that end with <code>default: "none"</code>, no CSS{" "}
        <code>view-transition-name</code> on regions with controls, and short animations.
      </p>

      <h4 id="background-updates">Background updates while the user types</h4>
      <p>
        The lost input (point 3) applies to every view transition, including one the user did not
        cause. React starts a document view transition for a transition commit when a boundary (your
        own <code>&lt;ViewTransition&gt;</code> or a part with <code>transition</code>):
      </p>
      <ul>
        <li>
          mounts, or is revealed by <code>&lt;Activity&gt;</code>, at the top of the inserted
          content (<a href="#mount-unmount">Mount and unmount</a>), whatever its classes resolve to,{" "}
          <code>"none"</code> included (a closed popup excepted:{" "}
          <a href="#closed-popups">Closed popups</a>);
        </li>
        <li>
          is reached by the commit or unmounts, when its class for that commit is not{" "}
          <code>"none"</code> (<a href="#type-maps">Type maps</a>).
        </li>
      </ul>
      <p>
        Moving content to another parent (a card that a save moves to another column, a row
        re-sorted into another group) is an unmount and a mount, so a boundary at the top of the
        moved content starts one even when every class is <code>"none"</code>. When a background
        completion commits such a change in a transition (a save that finishes, a refetch, a
        Suspense retry) while the user types in a text field elsewhere, for example in a modal
        dialog, the character typed in that frame is lost. Two ways to avoid it:
      </p>
      <ul>
        <li>
          Commit the result of a background task the user is not waiting for as an{" "}
          <a href="/concepts/action-props#urgent-update">urgent update</a>: a <code>setState</code>{" "}
          outside <code>startTransition</code>. An urgent commit starts no view transition. The
          change does not animate, and if it suspends, the nearest Suspense fallback replaces the
          content. A data store read through <code>useSyncExternalStore</code> already commits this
          way (<a href="#urgent-controlled">above</a>), so its results start none.
        </li>
        <li>
          While the dialog is open, render the content that background updates insert or move
          without boundaries at its top: neither your own <code>&lt;ViewTransition&gt;</code> nor a
          part with <code>transition</code>. Key this on the dialog&apos;s <code>open</code> state,
          the one you pass to its Root, not on focus events: closing a <code>&lt;dialog&gt;</code>{" "}
          in Firefox fires no <code>focusout</code>, so a switch keyed on focus happens late, on a
          later click, and its remount can close the menu that click opened. Adding or removing a
          boundary remounts the content under it (DOM and state are lost), in the commit that opens
          the dialog and again in the one that closes it. So keep the dialog&apos;s Trigger, and the
          element that has focus when it opens, outside that content; otherwise the dialog returns
          focus to a removed element and focus ends on <code>&lt;body&gt;</code>. Open the dialog in
          an urgent update (
          <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>
          ): in a transition, a pending action would hold the open, and removing a boundary that has
          an <code>exit</code> class would play that exit over the whole region.
        </li>
      </ul>

      <h3 id="upgrading">Upgrading: what a string no longer animates</h3>
      <p>
        Up to 0.1.0-beta.3 a string <code>transition</code> was passed to React as{" "}
        <code>default</code>, so it answered every transition commit that reached the part. It now
        answers this instance&apos;s own dispatches and its own mount and unmount only. Type maps
        behave exactly as before. With a string, these no longer animate:
      </p>
      <ul>
        <li>
          A controlled change you make in your own transition that updates the part (a shortcut
          opening a dialog), with or without <code>addTransitionType</code>: use a map keyed on the
          public type plus <code>addTransitionType</code> (<a href="#controlled">recipe</a>). A part
          that mounts or is revealed by the change still animates.
        </li>
        <li>
          Content that changes inside a shown part in a transition of its own: a content swap in an
          open Dialog or Popover, a Suspense reveal, Combobox results, a{" "}
          <code>useDeferredValue</code> render, a control inside an Accordion or Tabs panel. Wrap
          that content in your own <code>&lt;ViewTransition&gt;</code>, or use a map with a{" "}
          <code>default</code> entry and its cost.
        </li>
        <li>
          Other parts of the same kind when one changes: the other items of an Accordion (they no
          longer slide; <a href="#siblings">recipe</a>), a parent <code>Menu.Popup</code> when its
          submenu opens, an outer Tabs or Accordion around a nested one.
        </li>
        <li>
          A <code>Button</code> whose content changes for any reason other than the end of its own{" "}
          <code>action</code> (a parent&apos;s transition changing its label).
        </li>
        <li>
          A rollback or a controlled snap-back: it carries no type. Use a map with a{" "}
          <code>default</code> entry if it should animate.
        </li>
      </ul>
      <p>
        In return, a mounted part with a string (a closed command palette in the app shell) no
        longer turns every transition on the page into a view transition.
      </p>

      <h3 id="what-animates-when">What animates when</h3>
      <p>
        React starts a view transition only for commits made entirely of transition lanes (a lane is
        React's priority class for an update; transitions have their own). The optimistic flip is a
        synchronous commit, so it never animates through <code>&lt;ViewTransition&gt;</code>. What
        to animate with depends on which value the part renders (see{" "}
        <a href="/concepts/pending-and-optimistic#terms">the three values</a>):
      </p>
      <Table
        head={["The part renders", "Animate with"]}
        rows={[
          [
            "optimistic state only (a trigger, a value control): no `transition` prop",
            "a CSS `transition` on the data attribute",
          ],
          ["committed state (a content region)", "the `transition` prop"],
          [
            "the end of pending, or a rollback",
            "the end of pending: the `transition` prop of the part around it when that part's own dispatch ends; a rollback (no type): a type map with a `default` entry, or your own `<ViewTransition>`",
          ],
          [
            "[browser-owned state](/concepts/browser-owned-state)",
            "CSS: `@starting-style`, `transition-behavior: allow-discrete`",
          ],
        ]}
      />
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          <code>Tabs.Tab</code> renders the optimistic selection: animate its colour with a CSS
          transition on <code>[data-selected]</code>. <code>Tabs.Indicator</code> follows the
          optimistic tab with CSS Anchor Positioning, so a plain CSS transition on its inset
          properties makes it slide on click and slide back on rollback. <code>Tabs.Panel</code>{" "}
          renders the committed selection: animate the swap with its <code>transition</code> prop. A
          Tab has no <code>transition</code> prop: a spinner rendered from its <code>pending</code>{" "}
          state disappears in the commit that ends the action, which your own{" "}
          <code>&lt;ViewTransition&gt;</code> around the Tab's content can animate.
        </p>
      </ConceptExample>

      <h4 id="css-exit">A popup with a CSS exit and a view transition</h4>
      <p>
        A popup in the top layer can close two ways. A close the library performs (a part's close, a
        controlled <code>open={"{false}"}</code>) happens in a commit, so the popup's{" "}
        <code>transition</code> prop can animate it with a view transition in every engine (a
        controlled close with a map and the type, <a href="#controlled">above</a>). A{" "}
        <a href="/concepts/browser-owned-state#dismissal">dismissal</a> happens in the browser
        before React hears about it, so only a CSS exit (<code>@starting-style</code>,{" "}
        <code>transition-behavior: allow-discrete</code>) can animate it; it is a fact, reported to{" "}
        <code>onOpenChange</code> in an urgent commit, which starts no view transition at all. Write
        both: the <code>transition</code> prop animates what the library does, CSS animates what the
        browser does, and the library&apos;s own show or hide never runs a CSS transition.
      </p>
      <p>
        While a view transition runs, the library turns off the popup&apos;s CSS transitions for the
        moment of its own show or hide. Otherwise Chromium would keep a popup the library hides
        rendering through its CSS fade and capture it in the close&apos;s new snapshot as well as
        the old one (a double image), and the CSS enter would run under the view transition&apos;s
        enter. To do this, the library writes an inline <code>transition: none !important</code> on
        the popup for the length of that one call and then puts your inline <code>transition</code>{" "}
        back. A dismissal is never cut, so its CSS fade runs even when another view transition of
        the page starts during it (a dismissal while the library&apos;s own view transition runs
        fades inside that transition&apos;s new image). Only CSS transitions are cut: an exit
        written as a <code>@keyframes</code> animation on the closed state still runs during a
        library close, and Chromium captures it twice. Write the exit as a <code>transition</code>.
      </p>
      <ConceptExample component="Dialog" href="/components/dialog">
        <p>
          A Dialog with a CSS fade for Escape and a click outside, and a view transition for its
          Close parts:
        </p>
        <CodeBlock>{`<Dialog.Popup className="dialog" transition={{ "fsui-dialog-open": "pop", "fsui-dialog-close": "pop", default: "none" }}>`}</CodeBlock>
        <CodeBlock language="css">{`.dialog { opacity: 0; transition: opacity 150ms, display 150ms allow-discrete, overlay 150ms allow-discrete; }
.dialog:open { opacity: 1; }
@starting-style { .dialog:open { opacity: 0; } }
::view-transition-new(.pop) { animation: 180ms ease-out both pop-in; }
::view-transition-old(.pop) { animation: 140ms ease-in both pop-out; }`}</CodeBlock>
      </ConceptExample>

      <h3>Rules the library follows for you</h3>
      <ul>
        <li>
          It never calls <code>document.startViewTransition</code>.
        </li>
        <li>
          Only one place can make React skip one of your view transitions with{" "}
          <code>flushSync</code>: Enter on a closed Combobox. The value the form submits is
          committed with <code>flushSync</code> there, because the submission reads it in the same
          task, so a view transition that started in the frame before that key is skipped. The other
          writes that must reach the next paint (a popup&apos;s resolved <code>data-side</code>, a
          Field&apos;s error state after an edit) render in React&apos;s sync lane without{" "}
          <code>flushSync</code>, or skip <code>flushSync</code> while a view transition runs.
        </li>
        <li>
          <code>&lt;ViewTransition&gt;</code> renders no DOM and is safe in server-rendered trees;
          hydration is not a transition, so nothing animates on first paint.
        </li>
        <li>
          <a href="/concepts/pending-and-optimistic#content-region">Content regions</a> kept mounted
          while hidden (Tabs <code>keepMounted</code>) switch their <code>&lt;Activity&gt;</code>{" "}
          mode inside the library's transition, so nested <code>&lt;ViewTransition&gt;</code>{" "}
          boundaries get enter and exit animations.
        </li>
      </ul>
    </DocPage>
  );
}
