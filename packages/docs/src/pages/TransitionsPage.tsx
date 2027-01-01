import { CodeBlock } from "../components/CodeBlock.js";
import { Term, OldAnchors } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";

export function TransitionsPage() {
  return (
    <DocPage
      title={"Transitions & ViewTransition"}
      description={
        "How to animate components with the transition prop and React's <ViewTransition>: strings and type maps, transition types, exits of popups, controlled changes and routers, and what a view transition costs."
      }
    >
      <p className="page-intro">
        A change that a component makes is a React transition, so React can animate it with{" "}
        <code>{"<ViewTransition>"}</code>. This page is about animation.{" "}
        <a href="/concepts/action-props">Actions</a> explains when a change waits.
      </p>
      <OldAnchors ids={["terms", "view-transition", "upgrading"]} />
      <h3 id="what-animates-when">What to animate with</h3>
      <p>
        A <strong>view transition</strong> is an animation that the browser runs between two
        snapshots of the page. React starts one only when a transition{" "}
        <Term id="commit">commits</Term>, which means that React applies the finished render to the
        DOM. A trigger changes at once, outside the transition, so its animation is plain CSS:
      </p>
      <Table
        head={["What changes", "Animate with"]}
        rows={[
          [
            "A trigger or a control, such as a tab, a switch or a checkbox",
            "a CSS `transition` on its data attribute",
          ],
          ["Content, such as a tab panel, an accordion panel or a popup", "the `transition` prop"],
          ["A popup that Escape or a click outside closes", "[a CSS exit](#css-exit)"],
          [
            "A component in JS-free mode",
            "CSS: `@starting-style` and `transition-behavior: allow-discrete`",
          ],
        ]}
      />
      <p>
        Nothing animates on the first paint. For every animation that you write, add a rule for{" "}
        <code>prefers-reduced-motion</code>.
      </p>
      <h3 id="transition-prop">
        The <code>transition</code> prop
      </h3>
      <p>
        Parts with content have a <code>transition</code> prop, and so does <code>Button</code>. If
        you pass it, the part wraps itself in a <code>{"<ViewTransition>"}</code>. The value is a
        class of yours, <code>{'"auto"'}</code>, <code>{'"none"'}</code>, or a{" "}
        <a href="#type-maps">map of types</a>.
      </p>
      <p>
        A <strong>string</strong> animates only this part's own changes, such as its open and close,
        and its own mount and unmount:
      </p>
      <CodeBlock>{`<Tabs.Panel value="billing" transition="fade">…</Tabs.Panel>`}</CodeBlock>
      <CodeBlock language="css">{`::view-transition-old(.fade) { animation: 120ms ease-in both fade-out; }
::view-transition-new(.fade) { animation: 160ms ease-out both fade-in; }

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}`}</CodeBlock>
      <p>
        Use a string unless you need a direction, or{" "}
        <a href="#controlled">make the change yourself</a>.
      </p>
      <p>
        During a view transition, the browser also cross-fades the rest of the page for 250 ms. To
        switch this off for every view transition of the page:
      </p>
      <CodeBlock language="css">{`::view-transition-old(root), ::view-transition-new(root) { animation: none; }`}</CodeBlock>
      <p>
        Decide once whether a part has a <code>transition</code>. Changing the prop between{" "}
        <code>undefined</code> and a value mounts the part again. Switching between{" "}
        <code>{'"none"'}</code> and a class is safe.
      </p>
      <h4 id="mount-unmount">Mount and unmount</h4>
      <p>
        A part animates its own mount or unmount only if no DOM element around it is inserted or
        removed with it. This is React's rule. To animate a larger piece, put your own{" "}
        <code>{"<ViewTransition>"}</code> around its outermost element:
      </p>
      <CodeBlock>{`{/* The Button is the top of what is removed: it fades out. */}
{open && <Button transition="fade" action={close}>Close issue</Button>}

{/* The <div> is the top of what is removed: animate it yourself. */}
{open && (
  <ViewTransition exit="fade" default="none">
    <div className="close-row"><Button action={close}>Close issue</Button></div>
  </ViewTransition>
)}`}</CodeBlock>
      <p>
        The removal must be part of the transition. After an <code>await</code>, wrap it in{" "}
        <code>startTransition</code>.
      </p>
      <h4 id="closed-popups">
        The <code>ref</code> of a closed popup
      </h4>
      <p>
        A closed popup with a <code>transition</code> that mounts on the client adds its element one
        step later, so that it starts no view transition. While the component around it runs its
        first effects, the <code>ref</code> of the Popup is still <code>null</code>. Read it in an
        event handler, or use a callback ref.
      </p>
      <OldAnchors ids={["transition-type"]} />
      <h3 id="transition-types">Transition types</h3>
      <p>
        A transition type is a string that says what kind of change a transition is. Every change of
        a component has the type <code>{"fsui-<component>"}</code>. If it has a direction or a kind,
        it has a second type, such as <code>fsui-tabs-next</code> or <code>fsui-dialog-close</code>.
        The <strong>Transition types</strong> section of each component page lists them.
      </p>
      <p>A type is not on a change that fails and goes back, and not on a dismissal.</p>
      <p>
        In CSS, match a type with <code>:active-view-transition-type(fsui-tabs-next)</code>.
      </p>
      <h4 id="type-maps">Type maps</h4>
      <p>A map chooses a class for each type:</p>
      <CodeBlock>{`<Tabs.Panel
  value="billing"
  transition={{ "fsui-tabs-next": "slide-left", "fsui-tabs-prev": "slide-right", default: "none" }}
>`}</CodeBlock>
      <p>
        A map animates more than a string does. It applies to every part that has the map and that
        the commit reaches, whether or not that part changed. So follow two rules:
      </p>
      <ul>
        <li>
          <strong>
            End every map with <code>{'default: "none"'}</code>.
          </strong>{" "}
          A class on <code>default</code> turns every transition on the page into a view transition,
          and React uses <code>{'"auto"'}</code> if there is no <code>default</code>.
        </li>
        <li>
          <strong>Use a class with motion only on a part that is alone on the page.</strong> For
          example, a slide in the map of a menu also moves the menu when its submenu opens. A fade
          is not visible on a part that did not change.
        </li>
      </ul>
      <p>
        <strong>A map can also play again when another action ends.</strong> While an action is
        pending, React also gives a type to the changes that come after it. For example, a dialog
        opens and closes during a save. Its close then has the classes of both types, and the map
        can start one more view transition when the save ends. A string does not start this second
        one.
      </p>
      <h4 id="controlled">A change that you make yourself</h4>
      <p>
        A string does not animate an update from your own code, such as a shortcut that opens a
        dialog. Use a map with the public type, and name the type in your transition:
      </p>
      <CodeBlock>{`<Dialog.Popup transition={{ "fsui-dialog-open": "fade", "fsui-dialog-close": "fade", default: "none" }} />

startTransition(() => {
  addTransitionType("fsui-dialog-open");
  setOpen(true);
});`}</CodeBlock>
      <p>
        A plain <code>setOpen(true)</code> outside <code>startTransition</code> does not animate.
      </p>
      <p>
        The exception is a part that your change mounts or unmounts. It animates with a string too.
      </p>
      <h4 id="siblings">Making the neighbours move</h4>
      <p>
        If an item of an Accordion opens, the items below it jump to their new place. To make them
        slide, give every Item a map with <code>{'"auto"'}</code>, which uses the browser's own
        move:
      </p>
      <CodeBlock>{`const move = { "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" };

<Accordion.Item value="a" transition={move}>
  <Accordion.Trigger>Shipping</Accordion.Trigger>
  <Accordion.Panel transition="fade">…</Accordion.Panel>
</Accordion.Item>`}</CodeBlock>
      <h3 id="css-exit">Popups: write a CSS exit too</h3>
      <p>
        A popup closes in two ways. A Close button closes it in a transition, and the{" "}
        <code>transition</code> prop animates that. Escape and a click outside close it in the
        browser, and only CSS can animate that. Write both:
      </p>
      <CodeBlock>{`<Dialog.Popup className="dialog" transition="pop">`}</CodeBlock>
      <CodeBlock language="css">{`.dialog { opacity: 0; transition: opacity 150ms, display 150ms allow-discrete, overlay 150ms allow-discrete; }
.dialog:open { opacity: 1; }
@starting-style { .dialog:open { opacity: 0; } }

::view-transition-new(.pop) { animation: 180ms ease-out both pop-in; }
::view-transition-old(.pop) { animation: 140ms ease-in both pop-out; }`}</CodeBlock>
      <p>
        The two do not run on top of each other. The exception is an exit that you write as a{" "}
        <code>@keyframes</code> animation, so use a CSS <code>transition</code>.
      </p>
      <h3 id="urgent-controlled">State in a router</h3>
      <p>
        If a component is controlled by the URL, the router decides whether the change can animate:
      </p>
      <ul>
        <li>
          <strong>A router that renders in a transition</strong> works with a type map. React Router
          does this.
        </li>
        <li>
          <strong>A router that keeps its state outside React</strong> changes the component outside
          any transition, so the types are missing.{" "}
          <Term id="tanstack-router">TanStack Router</Term> does this.
        </li>
      </ul>
      <p>
        In the second case, copy the value into React state, in a transition that names the type.
        Clicks, Back and Forward then all animate:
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

<Tabs.Root value={shown} valueChangeAction={(next) => navigate({ search: { tab: next } })}>`}</CodeBlock>
      <p>
        If you do not copy it, leave <code>transition</code> off. Do not use the router's own{" "}
        <code>viewTransition</code> option together with the <code>transition</code> prop, because
        one can cancel the other.
      </p>
      <h3 id="input">What a view transition costs</h3>
      <p>A view transition blocks input while it runs:</p>
      <ul>
        <li>
          <strong>An element that is animating takes no clicks.</strong> Do not put a{" "}
          <code>view-transition-name</code> on a region with controls: the browser captures the
          region in every view transition. An open popup is different: a press on it ends the
          running view transition, also one that you started, and the popup stays open. A tap then
          works at once. With a mouse, the first click or drag does nothing, and the next one works.
          Two cases to know:
          <ul>
            <li>
              A tap still closes the popup if it ends while the callback of your own{" "}
              <code>document.startViewTransition()</code> runs. So do not wait for a fetch in that
              callback: load the data first.
            </li>
            <li>
              That first mouse click goes to the Popup element itself. An <code>onClick</code> on
              the Popup that closes it for <code>event.target === event.currentTarget</code> closes
              it then too.
            </li>
          </ul>
        </li>
        <li>
          <strong>Sometimes the whole page takes no clicks</strong>: when an animated part moves the
          content around it, such as an accordion panel, and in every view transition that you start
          yourself with <code>document.startViewTransition()</code>. In Firefox, the CSS{" "}
          <a href="#clicks-in-firefox">below</a> prevents this.
        </li>
        <li>
          <strong>In the frame in which it starts, every event is lost.</strong> A character that
          the user types in that frame disappears. No CSS prevents this.
        </li>
        <li>
          <strong>The next transition waits</strong> until it has finished.
        </li>
      </ul>
      <h4 id="clicks-in-firefox">Clicks on the rest of the page in Firefox</h4>
      <p>
        You need this CSS only for Firefox, and only for the view transitions in the second point
        above, during which the whole page takes no clicks:
      </p>
      <CodeBlock language="css">{`::view-transition { pointer-events: none; }
::view-transition-group(*) { pointer-events: auto; }
::view-transition-group(root) { pointer-events: none; }`}</CodeBlock>
      <p>
        Always use the three rules together. Earlier versions of this page showed only the first
        one. Alone, it lets a press on an animating element through, in every browser: a click
        activates the button or link behind it. The components prevent this for their open popups,
        but a finger can still move an <code>{'<input type="range">'}</code> behind the popup.
      </p>
      <h4 id="fewer">Start fewer view transitions</h4>
      <p>
        Keep animations short, and start as few view transitions as possible. A part with a{" "}
        <code>transition</code> starts one also when it mounts or is revealed at the top of new
        content, even with <code>{'"none"'}</code>.
      </p>
      <h4 id="background-updates">Background updates while the user types</h4>
      <p>
        A save that finishes in the background can start a view transition while the user types in a
        dialog, and a character is lost. Two ways avoid this:
      </p>
      <ul>
        <li>
          Set the result outside <code>startTransition</code>. The change then does not animate.
        </li>
        <li>
          While the dialog is open, render the content behind it without <code>transition</code>{" "}
          props and without <code>{"<ViewTransition>"}</code>. Decide this from the{" "}
          <code>open</code> state of the dialog. Keep the Trigger of the dialog outside that
          content, or the focus cannot return to it.
        </li>
      </ul>
    </DocPage>
  );
}
