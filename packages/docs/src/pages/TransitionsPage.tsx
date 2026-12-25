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
        A change that runs your action is a React transition. This lets React keep the old content
        on screen, and it lets <code>{"<ViewTransition>"}</code> animate the change.
      </p>

      <h3 id="terms">Terms</h3>
      <Terms
        items={[
          {
            id: "commit",
            term: "Commit",
            definition:
              "The moment React applies a finished render to the DOM. One user interaction can lead to several commits. For example, a synchronous commit shows the [optimistic value](/concepts/pending-and-optimistic#optimistic), and a transition commit ends the action.",
          },
          {
            id: "view-transition",
            term: "View transition",
            definition:
              "An animation of the browser's View Transition API. The browser takes a snapshot of the page before and after a DOM change and animates between the two. React starts one for a transition commit that affects a `<ViewTransition>` in the tree.",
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
        <code>transition</code> prop. When you pass it, the part wraps its output in a{" "}
        <code>{"<ViewTransition>"}</code>, also called a <strong>boundary</strong>. Without the
        prop, there is no boundary.
      </p>
      <p>
        The value has the same type as in React: <code>{'"auto"'}</code>, <code>{'"none"'}</code>, a
        View Transition class, or a map from transition type to class. A string and a map animate
        different changes:
      </p>
      <Table
        head={["`transition`", "What animates"]}
        rows={[
          [
            'a class (`"fade"`, `"auto"`)',
            "This instance's own changes: its open and close, its switch, or the end of its action. Also its own [mount and unmount](#mount-unmount), whatever caused them. Changes of other parts, and content that changes inside this part, do not animate.",
          ],
          [
            '`"none"`',
            "Nothing. The boundary stays, so you can switch to a class later without a remount.",
          ],
          [
            "a type map",
            "What React's own rules say. Each entry animates every commit that carries its type, on every part that has the map and that the commit reaches. See [Type maps](#type-maps).",
          ],
        ]}
      />
      <p>
        The library implements a string with a type of its own that only this instance uses. You
        never write that type, and its text is not API. You may see it, as <code>fsui-i-…</code>, in{" "}
        <code>:active-view-transition-type()</code> or in React's view transition events.
      </p>
      <p>
        Decide once whether a part has a <code>transition</code>. Changing the prop between{" "}
        <code>undefined</code> and a value remounts the part, and logs a warning in development.
        Switching between <code>{'"none"'}</code> and a class is safe.
      </p>
      <p>
        A part with any <code>transition</code> value has a cost, even with <code>{'"none"'}</code>{" "}
        or with a map that does not match. When the part mounts or is revealed in a transition,
        React starts a view transition of the whole page. The browser then cross-fades the page for
        250 ms, and the next transition commit waits for that. For example, this happens for a tab
        panel with <code>transition</code> on every switch. The exception is a{" "}
        <a href="#closed-popups">closed popup</a>, which starts none when it mounts.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          The <code>transition</code> of a <code>Tabs.Panel</code> animates the change from one
          panel to the next. A class animates every switch of this Tabs. A{" "}
          <a href="#type-maps">type map</a> picks a direction from the transition types of Tabs:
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
        Every animation comes from your stylesheet, so reduced motion is yours to handle. When you
        write an animation, add a <code>prefers-reduced-motion</code> rule like the one above.
      </p>
      <p>
        You can switch off the cross-fade of the page and keep only your own named animations. The
        CSS below does this. It applies to every view transition on the page, including your
        router's. The last rule keeps clicks working in Firefox on content that is not animating
        (see <a href="#input">Input during a view transition</a>).
      </p>
      <CodeBlock language="css">{`::view-transition-old(root),
::view-transition-new(root) { animation: none; }
/* or: :root { view-transition-name: none; } */

::view-transition { pointer-events: none; }`}</CodeBlock>

      <h4 id="mount-unmount">Mount and unmount</h4>
      <p>
        A part with a string animates its own mount and unmount only when the part itself is
        inserted or removed. If a DOM element around the part is inserted or removed in the same
        commit, the part does not animate. This is React's rule for enter and exit: a boundary plays
        them only at the top of the inserted or removed content. Components that render no element,
        such as a function component or a Fragment, do not count as being around it.
      </p>
      <p>
        To animate a larger piece of content, put your own <code>{"<ViewTransition>"}</code> around
        its outermost element. Like any boundary, it{" "}
        <a href="#transition-prop">starts a view transition of the page</a> when it mounts in a
        transition.
      </p>
      <h4 id="closed-popups">Closed popups mount in two steps</h4>
      <p>
        A closed popup with a <code>transition</code> starts no view transition when it mounts.
        Without a special rule it would, with nothing visible to animate. For example, a table that
        a Suspense boundary reveals may contain a closed <code>AlertDialog</code> in every row.
      </p>
      <p>
        To avoid this, a closed Popup mounts in two steps. It renders nothing in its first commit,
        and its element follows in a synchronous commit before the browser paints. The element is
        created once, and every later open animates as usual. This applies to the Popup of a Dialog,
        AlertDialog, Drawer, Popover, HoverCard, Menu, Combobox and MultiSelect, when it has a{" "}
        <code>transition</code> and mounts on the client.
      </p>
      <p>
        You can notice this in one place: while the component that renders the Popup runs its first
        effects, the Popup's <code>ref</code> is still <code>null</code> and{" "}
        <code>document.getElementById</code> does not find it. Read the ref when you use it, such as
        in an event handler. A callback ref also works, because React calls it once the element
        exists.
      </p>
      <p>
        The rule covers only the first mount. If a Suspense boundary or an{" "}
        <code>{"<Activity>"}</code> hides a mounted Popup and reveals it again, the reveal starts a
        view transition, unless a DOM element around the Popup is revealed with it.
      </p>
      <ConceptExample component="Button" href="/components/button">
        <p>
          This <code>Button</code> animates away when its <code>action</code> removes it. The
          removal must commit in the action's transition, because an urgent removal does not
          animate. Set the state before any <code>await</code>, as <code>close</code> does, or wrap
          it in <code>startTransition</code>{" "}
          <a href="/concepts/action-props#after-await">after one</a>.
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
        A string does not animate an update that you start yourself, because it answers only the
        library's own changes. For example, you may set a controlled <code>open</code> from a
        keyboard shortcut in your own <code>startTransition</code>. Adding a type to that transition
        does not change this.
      </p>
      <p>
        To animate such an update, pass a map that uses the public type of the change, and name that
        type in your transition with <code>addTransitionType</code>. The map also matches the
        library's own changes, because they carry the same types:
      </p>
      <CodeBlock>{`<Dialog.Popup transition={{ "fsui-dialog-open": "fade", "fsui-dialog-close": "fade", default: "none" }} />

startTransition(() => {
  addTransitionType("fsui-dialog-open");
  setOpen(true);
});`}</CodeBlock>
      <p>
        The <strong>Transition types</strong> section of each component page lists the types you can
        use. A type name of your own works too.
      </p>
      <p>
        The exception is a part that mounts, unmounts or is revealed by your change. It animates
        with a string as well, if <a href="#mount-unmount">it is at the top of what changes</a>. For
        example, a <code>Tabs.Panel</code> with the default <code>keepMounted</code> animates on a
        controlled switch.
      </p>

      <h4 id="urgent-controlled">A controlled part changed by an urgent update</h4>
      <p>
        A controlled <code>open</code> or <code>value</code> that you change in an{" "}
        <a href="/concepts/action-props#urgent-update">urgent update</a> does not animate with a
        string. The trigger changes in a synchronous commit, which never animates. The content
        region follows in a deferred render, which can animate, but that commit carries no
        transition types. Only a type map with a class on <code>default</code> animates it, and that
        has <a href="#type-maps">a cost</a>.
      </p>
      <p>
        An update is also urgent when your state lives in a store outside React and you read it with{" "}
        <code>useSyncExternalStore</code>. Wrapping the update in <code>startTransition</code> does
        not help: React's{" "}
        <a href="https://react.dev/reference/react/useSyncExternalStore#caveats">documentation</a>{" "}
        says that updates of such a store cannot be marked as transitions. Some routers keep their
        state in such a store. A part controlled by the URL then behaves as described here.
      </p>
      <p>
        An uncontrolled part with no action prop is different. It also writes its value urgently,
        but the library adds the types to the deferred commit. It therefore{" "}
        <a href="/concepts/action-props#no-action">animates as in a transition</a>.
      </p>
      <h4 id="tanstack-router">Worked example: TanStack Router</h4>
      <p>
        TanStack Router keeps its location and search params in a store that it reads through{" "}
        <code>useSyncExternalStore</code>. This example describes version 1.170 with client-side
        rendering. A Tabs is <a href="/components/tabs#router">controlled by a search param</a>, and
        its Panels have a type map. In Chromium and Firefox, it behaves like this:
      </p>
      <ul>
        <li>
          The Tab changes in a synchronous commit. The Panel switches a moment later in a deferred
          render, and that commit starts a view transition.
        </li>
        <li>
          Back and Forward start a view transition that carries no types. A class on the{" "}
          <code>default</code> entry of the map animates the switch. A map with only{" "}
          <code>fsui-tabs-next</code> and <code>fsui-tabs-prev</code> animates nothing, but still
          has <a href="#input">every cost of a view transition</a>.
        </li>
        <li>
          A click or an arrow key calls <code>navigate</code> from <code>valueChangeAction</code>.
          The direction type may or may not reach the commit that switches the Panel, so do not rely
          on it.
        </li>
        <li>An action that is pending elsewhere does not hold the switch.</li>
        <li>
          Wrapping <code>navigate</code> in your own <code>startTransition</code> changes none of
          this.
        </li>
      </ul>
      <p>
        To animate the switch, copy the search param into React state and let the Tabs read that
        state. Copy each new value in a transition that names the direction. Clicks, arrow keys,
        Back and Forward then all slide:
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
        The switch is then a transition like any other, so a pending action holds it. If you do not
        copy the param, leave <code>transition</code> off the Panels: each click would start a view
        transition that animates nothing useful.
      </p>
      <p>
        Do not combine this with the router's own <code>viewTransition</code> option. That option
        calls <code>document.startViewTransition</code> around the navigation and does not use the{" "}
        <code>transition</code> prop or the <code>fsui-*</code> types. With both, a click starts two
        view transitions, and one can make the browser skip the other.
      </p>

      <h4 id="siblings">Moving the siblings: the Accordion recipe</h4>
      <p>
        A string animates only the Accordion item that changed. The items below it cross-fade to
        their new place with the page, or jump if you switched that off. To make them slide, give
        every Item a map with <code>{'"auto"'}</code>, which uses the browser's own move and resize.
        Keep the string on the Panel:
      </p>
      <CodeBlock>{`const move = { "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" };

<Accordion.Item value="a" transition={move}>
  <Accordion.Trigger>Shipping</Accordion.Trigger>
  <Accordion.Panel transition="fade">...</Accordion.Panel>
</Accordion.Item>`}</CodeBlock>
      <p>
        Every Item then takes part in every open and close of the Accordion. The items that moved
        slide, and the others show nothing. None of them takes clicks while the animation runs.
      </p>

      <h4 id="type-maps">Type maps</h4>
      <p>
        A map follows React's rules: it applies to every part that has the map and that the commit{" "}
        <strong>reaches</strong>. A commit reaches every boundary around something it changes. It
        also reaches a boundary next to the change, if no DOM element sits between the two.
      </p>
      <p>
        In practice, this depends on where the part's boundary is. A Popup, a{" "}
        <code>Collapsible.Root</code> and a <code>Button</code> have theirs at the top of the
        component, so almost any commit near them reaches it. A <code>Tabs.Panel</code> or an
        Accordion part sits under the component's own element, so only a change inside that element
        reaches it.
      </p>
      <p>This has three consequences:</p>
      <ul>
        <li>
          <strong>
            An entry for a type plays on every reached part with the map, whether or not that part
            changed.
          </strong>{" "}
          On an unchanged part, a fade is invisible, but a slide or a scale is not. For example,
          opening a submenu can move its parent menu too. Use a class with motion only where no
          other commit of its kind reaches the part, or use <code>{'"auto"'}</code>.
        </li>
        <li>
          <strong>
            A <code>default</code> entry plays in every other transition commit on the page.
          </strong>{" "}
          For example, <code>{'{ default: "fade" }'}</code> on a mounted part, even on a closed
          popup, turns every transition anywhere into a view transition of 250 ms or more. Clicks
          and typing <a href="#input">suffer during that time</a>.
        </li>
        <li>
          <strong>
            A map without a <code>default</code> entry uses React's <code>{'"auto"'}</code>
          </strong>
          , which has the same cost. So end every map with <code>{'default: "none"'}</code>. Do the
          same for the map of your own <code>{"<ViewTransition>"}</code> around content inside a
          part.
        </li>
      </ul>

      <h3 id="transition-types">Transition types</h3>
      <p>
        Each change that the library dispatches carries the type <code>{"fsui-<component>"}</code>.
        If the change has a direction or a kind, it also carries{" "}
        <code>{"fsui-<component>-<change>"}</code>. These types are public API: use them in your
        type maps, add them yourself for a controlled change, and match them in CSS.
      </p>
      <p>
        The parts that take <code>transition</code> have these types:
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
            "`fsui-menu-open`, `fsui-menu-close`. A submenu has the same types, so a map on a parent menu also plays when its submenu opens. A string does not.",
          ],
          [
            "`Combobox.Popup`",
            "`fsui-combobox-open`, `fsui-combobox-close`. Do not use `fsui-combobox`: every change of the value carries it.",
          ],
          ["`MultiSelect.Popup`", "`fsui-multi-select-open`, `fsui-multi-select-close`"],
          ["`NavigationMenu.Popup`", "`fsui-navigation-menu-open`, `fsui-navigation-menu-close`"],
          [
            "`Tabs.Panel`",
            "`fsui-tabs`, `fsui-tabs-next`, `fsui-tabs-prev`. The direction is that of the new tab from the committed one, in DOM order.",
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
        The <strong>Transition types</strong> section of each component page lists the component's
        types, or says that it has none. A component has none if its state never changes in a
        transition.
      </p>
      <p>
        Match them in CSS with <code>:active-view-transition-type(fsui-tabs-next)</code>. Types you
        add yourself with <code>addTransitionType</code> in the synchronous part of an action join
        the same transition.
      </p>
      <p>
        A rollback carries no <code>fsui-*</code> type, because types belong only to the commit that
        ends a dispatched action. This covers a rejection and a value that you did not adopt. A
        string therefore does not animate a rollback. A type map does so only with a{" "}
        <code>default</code> entry, which has <a href="#type-maps">a cost</a>.
      </p>

      <h3 id="input">Input during a view transition</h3>
      <p>
        A view transition costs more than its animation, because it also blocks input. In Chromium
        and Firefox:
      </p>
      <ol>
        <li>
          <strong>An element that is animating takes no pointer input</strong>, whatever your CSS
          says. The browser shows a snapshot of it, so a click lands on the snapshot or on whatever
          lies behind it. This also holds for an element that you named in CSS, such as{" "}
          <code>{".main { view-transition-name: main }"}</code>. The browser captures it in every
          view transition on the page, so the whole region ignores clicks each time. Do not put a{" "}
          <code>view-transition-name</code> on a region that holds controls.
        </li>
        <li>
          <strong>Content that is not animating loses clicks in Firefox.</strong> The transition's
          overlay covers the page there. The CSS{" "}
          <code>{"::view-transition { pointer-events: none }"}</code> restores the clicks. In
          Chromium, such content gets clicks anyway.
        </li>
        <li>
          <strong>Every event in the frame in which React starts a view transition is lost.</strong>{" "}
          React switches its event handling off for about one frame, and does not replay what
          arrived in between. A click in that frame does nothing. A character that the user types
          never reaches <code>onChange</code>, so a controlled input goes back to the old text. No
          CSS prevents this, and it happens even if nothing animates.
        </li>
        <li>
          <strong>Every later transition commit waits</strong> until the view transition has
          finished.
        </li>
      </ol>
      <p>To avoid these problems, use fewer and shorter view transitions:</p>
      <ul>
        <li>
          Use strings on the library's parts, and end every map with{" "}
          <code>{'default: "none"'}</code>.
        </li>
        <li>
          Do not put a <code>view-transition-name</code> on a region that holds controls.
        </li>
        <li>Keep animations short.</li>
        <li>Do not start view transitions while the user is typing.</li>
      </ul>

      <h4 id="background-updates">Background updates while the user types</h4>
      <p>
        Input is also lost when the user did not cause the view transition. For example, a save
        finishes in the background and its result commits in a transition, while the user types in a
        dialog. The character typed in that frame is lost.
      </p>
      <p>
        Such a commit starts a view transition when a boundary, which is your own{" "}
        <code>{"<ViewTransition>"}</code> or a part with <code>transition</code>, does one of these:
      </p>
      <ul>
        <li>
          It mounts or is revealed at the top of the inserted content (see{" "}
          <a href="#mount-unmount">Mount and unmount</a>). This holds for every class, including{" "}
          <code>{'"none"'}</code>. The exception is a <a href="#closed-popups">closed popup</a>.
        </li>
        <li>
          It unmounts or is <a href="#type-maps">reached by the commit</a>, and its class for that
          commit is not <code>{'"none"'}</code>.
        </li>
      </ul>
      <p>
        Moving content to another parent element counts as an unmount and a mount. For example, a
        save moves a card to another column. A boundary at the top of the card then starts a view
        transition even if its class is <code>{'"none"'}</code>.
      </p>
      <p>There are two ways to avoid the lost input:</p>
      <ul>
        <li>
          <strong>
            Commit the result in an <a href="/concepts/action-props#urgent-update">urgent update</a>
          </strong>
          , which is a <code>setState</code> outside <code>startTransition</code>. An urgent commit
          starts no view transition. The change does not animate, and if it suspends, the nearest
          Suspense fallback replaces the content. A store that you read through{" "}
          <code>useSyncExternalStore</code> <a href="#urgent-controlled">already works this way</a>.
        </li>
        <li>
          <strong>
            While the dialog is open, render the content behind it without boundaries.
          </strong>{" "}
          This means the content that background updates insert or move. Decide this from the{" "}
          <code>open</code> state that you pass to the dialog's Root, not from focus events, because
          Firefox fires no <code>focusout</code> when a <code>{"<dialog>"}</code> closes.
        </li>
      </ul>
      <p>
        The second way remounts the content under the boundary when the dialog opens and closes, so
        two rules apply:
      </p>
      <ul>
        <li>
          Keep the dialog's Trigger, and the element that has focus when the dialog opens, outside
          that content. Otherwise the dialog cannot return focus when it closes.
        </li>
        <li>
          <a href="/concepts/action-props#urgent-open">Open the dialog in an urgent update</a>. In a
          transition, removing a boundary could play its exit animation over the whole region.
        </li>
      </ul>

      <h3 id="upgrading">Upgrading from 0.1.0-beta.3 or earlier</h3>
      <p>
        In versions up to 0.1.0-beta.3, a string <code>transition</code> animated every transition
        commit that reached the part. It now animates only the part's own changes and its own mount
        and unmount. Type maps have not changed.
      </p>
      <p>With a string, these changes do not animate any more:</p>
      <ul>
        <li>
          A controlled change that you make in your own transition, such as a shortcut that opens a
          dialog. Use <a href="#controlled">a map with the public type</a>.
        </li>
        <li>
          Content that changes inside a part in a transition of its own, such as a content swap in
          an open Dialog. Wrap that content in your own <code>{"<ViewTransition>"}</code>.
        </li>
        <li>
          Other parts of the same kind when one changes. For example, the other items of an
          Accordion no longer slide without <a href="#siblings">the recipe</a>.
        </li>
        <li>
          A <code>Button</code> whose content changes for any reason other than the end of its own{" "}
          <code>action</code>.
        </li>
        <li>
          A rollback, because it carries no type. If it should animate, use a map with a{" "}
          <code>default</code> entry.
        </li>
      </ul>
      <p>
        In return, a mounted part with a string no longer turns every transition on the page into a
        view transition.
      </p>

      <h3 id="what-animates-when">What animates when</h3>
      <p>
        React starts a view transition only for a transition commit. The optimistic change of a
        trigger is a synchronous commit, so <code>{"<ViewTransition>"}</code> never animates it.
        What you animate with therefore depends on{" "}
        <a href="/concepts/pending-and-optimistic#terms">which value</a> the part shows:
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
            "For the end of pending: the `transition` prop of the part around it, when that part's own action ends. For a rollback: a type map with a `default` entry, or your own `<ViewTransition>`.",
          ],
          [
            "[browser-owned state](/concepts/browser-owned-state)",
            "CSS: `@starting-style`, `transition-behavior: allow-discrete`",
          ],
        ]}
      />
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>Each part of a Tabs uses a different way:</p>
        <ul>
          <li>
            <code>Tabs.Tab</code> shows the optimistic selection. Animate its colour with a CSS{" "}
            <code>transition</code> on <code>[data-selected]</code>.
          </li>
          <li>
            <code>Tabs.Indicator</code> follows the optimistic tab with CSS Anchor Positioning. A
            CSS <code>transition</code> on its inset properties makes it slide on a click and slide
            back on a rollback.
          </li>
          <li>
            <code>Tabs.Panel</code> shows the committed selection. Animate the change with its{" "}
            <code>transition</code> prop.
          </li>
        </ul>
        <p>
          A spinner that a Tab renders from <code>pending</code> disappears in the commit that ends
          the action. To animate it, put your own <code>{"<ViewTransition>"}</code> around the
          content of the Tab.
        </p>
      </ConceptExample>

      <h4 id="css-exit">A popup with a CSS exit and a view transition</h4>
      <p>A popup can close in two ways, and each needs its own animation. Write both:</p>
      <ul>
        <li>
          <strong>The library closes it</strong>, through one of its parts or a controlled{" "}
          <code>{"open={false}"}</code>. This happens in a commit, so the popup's{" "}
          <code>transition</code> prop can animate it. A controlled close needs{" "}
          <a href="#controlled">a map and the type</a>.
        </li>
        <li>
          <strong>The browser closes it</strong>, in a{" "}
          <a href="/concepts/browser-owned-state#dismissal">dismissal</a>. React hears about it
          afterwards, so only a CSS exit can animate it, with <code>@starting-style</code> and{" "}
          <code>transition-behavior: allow-discrete</code>.
        </li>
      </ul>
      <p>
        The two do not run on top of each other. While a view transition runs, the library switches
        off the popup's CSS transitions for its own show or hide, with an inline{" "}
        <code>transition: none !important</code> that it removes right after. A dismissal always
        runs your CSS exit.
      </p>
      <p>
        Write the exit as a CSS <code>transition</code>, not as a <code>@keyframes</code> animation.
        The library does not switch off a keyframe animation, so in Chromium the popup would appear
        twice during a close.
      </p>
      <ConceptExample component="Dialog" href="/components/dialog">
        <p>
          This Dialog has a CSS fade for Escape and a click outside, and a view transition for its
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
          While a view transition runs, it does not call <code>flushSync</code>, which can make
          React skip the transition. The exception is Enter in a Combobox whose listbox is closed.
          The form is submitted in the same event, so the value must be committed at once.
        </li>
        <li>
          Nothing animates on first paint, because hydration is not a transition.{" "}
          <code>{"<ViewTransition>"}</code> renders no DOM and is safe in server-rendered pages.
        </li>
        <li>
          A <a href="/concepts/pending-and-optimistic#content-region">content region</a> that stays
          mounted while hidden, such as a Tabs panel with <code>keepMounted</code>, is shown and
          hidden inside the library's transition. A <code>{"<ViewTransition>"}</code> nested in it
          therefore gets its enter and exit animations.
        </li>
      </ul>
    </DocPage>
  );
}
