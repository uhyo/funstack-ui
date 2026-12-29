import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Terms } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";

export function BrowserOwnedStatePage() {
  return (
    <DocPage
      title="Browser-owned state"
      description="Some state belongs to the browser: the popover top layer, <details open>, dismissing a <dialog>, a native input before React hears about it. FUNSTACK UI follows it instead of controlling it."
    >
      <p className="page-intro">
        Some state belongs to the browser, which changes it before React hears about it. "Transition
        by default" is about the other kind: state that the library owns. FUNSTACK UI leaves state
        to the browser whenever the platform offers it, because only then can a component work
        without JavaScript.
      </p>

      <h3 id="terms">Terms</h3>
      <Terms
        items={[
          {
            id: "library-owned",
            term: "Library-owned state",
            definition:
              "State that is held in React and changed by the library. Usually this happens in a transition of the [state owner](/concepts/pending-and-optimistic#state-owner), after the user acts on a [trigger](/concepts/pending-and-optimistic#trigger). Some of it, such as typed text and the list of toasts, is changed urgently instead.",
          },
          {
            id: "browser-owned",
            term: "Browser-owned state",
            definition:
              "State that is held in the DOM and changed by the browser itself. Examples are whether a `<details>` is open, and whether a popover is in the top layer, which the browser draws above the whole page. The library reads this state and does not keep a copy in React state.",
          },
          {
            id: "dismissal",
            term: "Dismissal",
            definition:
              "Closing something without one of its parts: with Escape, the Android back gesture, the dismiss gesture of a screen reader or a click outside. It is also a dismissal when another popup opens and the browser closes this one.",
          },
          {
            id: "invoker",
            term: "Invoker",
            definition:
              'A button that names a popover or a dialog by id, so that the browser opens or closes it on click without JavaScript. It uses `popovertarget`, or `commandfor` and `command`. A `<button>`, an `<input type="button">` or an `<input type="reset">` can be an invoker. A disabled button cannot, and neither can a submit button inside a form. See [Triggers of a popup](#popup-triggers).',
          },
          {
            id: "foreign-invoker",
            term: "Foreign invoker",
            definition:
              "An invoker of your own that targets a component's popup or dialog, but is not one of the component's parts.",
          },
          {
            id: "platform-path",
            term: "Platform path",
            definition:
              'A change in the browser for which the library saw no event of the user. Examples are a form reset, find-in-page opening an item, and a click before hydration. The component dispatches it like a user\'s change, with `details.reason: "platform"`. When the action has settled, the DOM shows the committed state.',
          },
          {
            id: "request-and-fact",
            term: "Request and fact",
            definition:
              "A [request](/concepts/action-props#request) is a change that the library can still roll back. It goes to an action prop, such as `openChangeAction`. A [fact](/concepts/action-props#fact) is a change that had already happened when the library heard of it. It goes to an [`on*` handler](/concepts/action-props#on-handler), such as `onOpenChange`, or to the action prop if the component has no handler. [Requests and facts](#requests-and-facts) explains what this means for a popup.",
          },
          {
            id: "parts-close",
            term: "A part's close",
            definition:
              "A close that the user asks one of the component's parts for, such as a Close button, the Trigger or a form submit. It is a request, so the library awaits your action, and you can veto the close or animate it. It is the opposite of a dismissal.",
          },
          {
            id: "js-free-mode",
            term: "JS-free mode and library mode",
            definition:
              "Two ways in which some components can run. In **JS-free mode**, the browser owns the state. In **library mode**, the library does. The props you pass decide the mode. See [Two modes](#two-modes).",
          },
        ]}
      />

      <h3>Two kinds of state</h3>
      <Table
        head={["", "Library-owned", "Browser-owned"]}
        rows={[
          [
            "Who changes it",
            "the library, inside its transition",
            "the browser (hover, light dismiss, Escape, find-in-page, a summary click, an [invoker](#invoker))",
          ],
          [
            "Optimistic state",
            "React state ([optimistic](/concepts/pending-and-optimistic#optimistic), `useOptimistic`)",
            "the DOM itself",
          ],
          [
            "Callback",
            "an action prop for a [request](/concepts/action-props#request), awaited; an `on*` handler for a [fact](/concepts/action-props#fact) (typed text)",
            "an `on*` handler for a fact (`onOpenChange`), not awaited; or none",
          ],
          ["Styling", "`data-*` attributes", "pseudo-classes: `:popover-open`, `:open`"],
          [
            "Animation",
            "`transition` prop (`<ViewTransition>`)",
            "CSS: `@starting-style`, `transition-behavior: allow-discrete`",
          ],
        ]}
      />
      <p>
        The library reads browser-owned state from the DOM when it needs it, and does not copy it
        into React state. It also adds no data attribute where a pseudo-class already says the same.
        State that no application saves or waits for has no prop and no action at all. For example,
        a tooltip has no prop for whether it is showing.
      </p>
      <p>
        The exception is whether a popup is shown, where no native element tells assistive
        technology. The library then mirrors it as <code>aria-expanded</code>. See{" "}
        <a href="#popup-triggers">Triggers of a popup</a>.
      </p>
      <p>
        The <strong>Browser-owned state</strong> section of each component page says what the
        component leaves to the browser.
      </p>
      <ConceptExample component="Tooltip" href="/components/tooltip">
        <p>
          A tooltip's visibility is not application state, so Tooltip has no <code>open</code> prop,
          no action and no <code>data-open</code>. The popup is a popover, and the{" "}
          <code>:popover-open</code> pseudo-class already says whether it is showing. Style and
          animate it in CSS:
        </p>
        <CodeBlock language="css">{`.tip { opacity: 0; transition: opacity 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete; }
.tip:popover-open {
  opacity: 1;
  @starting-style { opacity: 0; }
}
/* The trigger of an open tooltip: the popup is its next sibling. */
.trigger:has(+ .tip:popover-open) { outline: 1px solid; }`}</CodeBlock>
      </ConceptExample>

      <h3 id="two-modes">Two modes, one anatomy</h3>
      <p>
        Some components are built on a native element that can do the whole interaction by itself.
        These components offer two modes, and their pages have a <strong>Two modes</strong> section:
      </p>
      <ul>
        <li>
          <strong>JS-free mode.</strong> You pass no controlled value, no default value, no change
          action and no <code>on*</code> handler. The browser owns the state, and no JavaScript of
          the library runs when it changes. The exception is a component under an{" "}
          <a href="/concepts/event-log#js-free">EventLogProvider</a>, which logs the change once it
          has hydrated.
        </li>
        <li>
          <strong>Library mode.</strong> You pass any of those props. The library intercepts the
          native interaction and changes React state in a transition. Triggers get optimistic data
          attributes and <code>data-pending</code>.
        </li>
      </ul>
      <p>
        The parts and the markup are the same in both modes. The first render decides the mode. A
        component cannot switch later: in development, it logs a warning.
      </p>
      <p>
        The browser can still change the state in library mode, for example through find-in-page or
        a click before hydration. The component dispatches such a change with{" "}
        <a href="/concepts/action-props#reason">
          <code>{'details.reason === "platform"'}</code>
        </a>
        . When the action has settled, the component applies the committed state to the DOM again.
        So if you do not adopt the change in controlled mode, the DOM returns to your state.
      </p>
      <ConceptExample component="Accordion" href="/components/accordion">
        <p>
          An Accordion without <code>value</code>, <code>defaultValue</code> and{" "}
          <code>valueChangeAction</code> runs in JS-free mode. The browser owns every{" "}
          <code>{"<details open>"}</code>, and <code>exclusive</code> uses the native{" "}
          <code>name</code> attribute. With any of those props, the library handles the click on the
          summary and changes the open state in a transition.
        </p>
        <CodeBlock>{`// JS-free: the browser owns open state.
<Accordion.Root exclusive>...</Accordion.Root>

// Library mode: transitions, actions, optimistic state.
<Accordion.Root exclusive defaultValue={null} valueChangeAction={save}>...</Accordion.Root>`}</CodeBlock>
      </ConceptExample>

      <h3 id="requests-and-facts">Requests and facts</h3>
      <p>
        In library mode, a component that opens and closes has a separate prop for each kind of
        change.
      </p>
      <p>
        <strong>
          A request goes to <code>openChangeAction</code>.
        </strong>{" "}
        Opening is a request, and so is <a href="#parts-close">a part's close</a>. The library
        cancels the native click or submit and awaits your action in a transition. You can veto the
        change in controlled mode, and the change can animate with a view transition.
      </p>
      <p>
        <strong>
          A fact goes to <code>onOpenChange</code>.
        </strong>{" "}
        A <a href="#dismissal">dismissal</a> is a fact. The browser closes the element at once, and
        the library calls <code>onOpenChange(false, details)</code> synchronously in the browser's
        event. Nothing is pending and no view transition runs, so animate the exit with CSS. A close
        that the library performs because focus has left the popup is a fact too. Without an{" "}
        <code>onOpenChange</code>, the fact goes to <code>openChangeAction</code>.
      </p>
      <p>
        A dismissal cannot be a request, because the library cannot reliably hold it. For Escape and
        the back gesture, the browser sends a{" "}
        <a href="https://html.spec.whatwg.org/multipage/interaction.html#close-requests">
          close request
        </a>
        , which is the platform's own term. A page can cancel a close request only once per user
        interaction. A user who presses Escape also expects the popup to go away now.
      </p>
      <p>
        A popup that the browser opened before hydration is still a request:{" "}
        <code>{'openChangeAction(true, { reason: "platform" })'}</code>. The library can roll it
        back by hiding the popup, and an action that loads data on open runs as usual. A fact is
        always a close.
      </p>
      <h4 id="controlled-open">Controlled: one callback is enough</h4>
      <p>
        Pass your setter to one of the two props. It then hears every open and close, the dismissals
        included. A controlled Root with neither prop logs a warning in development.
      </p>
      <ul>
        <li>
          <strong>
            <code>{"openChangeAction={setOpen}"}</code>
          </strong>{" "}
          asks you about requests, so you can refuse them or make them wait. It is also told about
          facts, in an <a href="/concepts/action-props#urgent-update">urgent update</a>. Nothing is
          pending for that call.
        </li>
        <li>
          <strong>
            <code>{"onOpenChange={setOpen}"}</code>
          </strong>{" "}
          makes nothing wait. The library performs a part's close at once and then tells you. An
          open is shown when your state says <code>true</code>.
        </li>
      </ul>
      <p>
        Pass both props only if requests and facts need different code. Then{" "}
        <code>openChangeAction</code> hears requests, and <code>onOpenChange</code> hears facts.
      </p>
      <p>
        An <code>openChangeAction</code> may do work before it sets the state, such as{" "}
        <code>{"async (open) => { await save(); setOpen(open); }"}</code>. If the user presses
        Escape, the popup closes at once and stays closed while the promise is pending. If a Close
        part started the same save and it is still running, Escape does not call the action again.
      </p>
      <p>
        An <code>onOpenChange</code> must not set the state after an <code>await</code>, because the
        library does not wait for its promise. If the state depends on asynchronous work, use{" "}
        <code>openChangeAction</code>.
      </p>
      <p>
        If you keep <code>{"open={true}"}</code> after a dismissal, the popup comes back, which the
        user can see. The library first waits until an update of yours would have been rendered, so
        while another action is pending, the popup comes back when that action has finished. To show
        it again now, call <code>details.reject()</code> in <code>openChangeAction</code>. To make a
        popup that cannot be dismissed, use the component's own props for that, where it has them.
      </p>
      <p>
        A popup that comes back this way, or a popup inside it, does not take the focus from another
        element. For example, focus stays on the Trigger after Escape, or on the field that the user
        clicked. The keyboard therefore cannot be trapped in the popup. The exception is a modal
        Dialog, which must hold focus, so focus moves back inside it.
      </p>
      <h4 id="open-in-the-url">Controlled by the URL</h4>
      <p>
        A popup whose <code>open</code> comes from the URL closes on Escape at once, and stays
        closed while the router renders the new page. A router's setter, such as{" "}
        <code>setSearchParams</code> of FUNSTACK Router, can be called in either callback.
      </p>
      <p>To close the popup by going back in the history, return the promise of the navigation:</p>
      <CodeBlock>{`<Dialog.Root
  open={searchParams.has("edit")}
  openChangeAction={(open) => {
    if (!open) return navigation.back().finished;
  }}
>`}</CodeBlock>
      <p>
        Do not call <code>history.back()</code> for this. It returns nothing, and the browser
        navigates a moment later, so the library cannot know that the popup is about to close. On a
        page that is slow to render, the popup can then appear again for a moment, for example in
        Firefox. If the user presses Escape in that moment, the page goes back twice.
      </p>
      <h4>Uncontrolled: pass what you need</h4>
      <p>
        Use <code>openChangeAction</code> for work that opening or a part's close must wait for,
        such as loading data. Without an <code>onOpenChange</code>, it hears dismissals too. Check
        its first argument, because it is also called with <code>true</code> when the popup opens.
        Use <code>onOpenChange</code> alone to observe only dismissals, for example to log them.
      </p>
      <ConceptExample component="Dialog" href="/components/dialog">
        <p>
          A Dialog in library mode opens through its Trigger. It closes through its Close parts and{" "}
          <code>Dialog.Form</code> after <code>openChangeAction</code> has resolved. Escape or a
          click outside closes it at once, and the setter is called with <code>false</code>. This
          one is controlled, with one callback:
        </p>
        <CodeBlock>{`const [open, setOpen] = useState(false);
<Dialog.Root open={open} openChangeAction={setOpen}>`}</CodeBlock>
        <p>
          A Dialog without <code>lightDismiss</code> ignores a click outside; Escape still closes a
          modal dialog.
        </p>
      </ConceptExample>

      <h3 id="one-escape">One Escape closes one layer</h3>
      <p>
        One Escape closes one <strong>layer</strong>. A layer is anything that Escape can close: a
        popup, a dialog, a toast, or the unsaved text of an input that reverts on Escape. Layers can
        nest, such as a tooltip inside a dialog.
      </p>
      <p>
        The browser follows this rule for the layers that it owns, such as a modal dialog or an{" "}
        <code>auto</code> popover, through its{" "}
        <a href="https://html.spec.whatwg.org/multipage/interaction.html#close-watchers">
          close watchers
        </a>
        . Where the library handles Escape in JavaScript, it uses this order:
      </p>
      <ul>
        <li>First, an input with unsaved text reverts the text. Nothing else closes.</li>
        <li>
          Then a tooltip or a hover card that is showing closes, wherever focus is. If two unrelated
          ones are showing, the one that opened first closes.
        </li>
        <li>
          Then the innermost layer around the focus closes. The next Escape closes the layer outside
          it.
        </li>
      </ul>
      <p>
        To keep a layer open on Escape, call <code>preventDefault()</code> on the{" "}
        <code>keydown</code>. <code>stopPropagation()</code> does not work, because the browser
        skips the close only for a cancelled <code>keydown</code>. An Escape that the user presses
        during IME composition only ends the composition.
      </p>
      <p>
        The exception is a page that shows several layers by itself before the user's first
        interaction. For example, two popups are open at page load, or a script or timer opens them.
        One Escape or back gesture then closes all of them, and a later click does not change that.
        This is how browsers protect users from pages that trap them.
      </p>
      <p>
        Each popup that was closed this way gets its own{" "}
        <code>{'onOpenChange(false, { reason: "dismiss" })'}</code>. A popup that is removed
        together with the layer around it may not be reported. For example, in Chromium only a modal
        Dialog reports, not a Popover or a Menu inside it.
      </p>
      <ConceptExample component="Tooltip" href="/components/tooltip">
        <p>
          A Tooltip is showing inside an open Dialog. The first Escape hides the tooltip, and the
          second closes the dialog.
        </p>
      </ConceptExample>

      <h3 id="popup-triggers">Triggers of a popup</h3>
      <p>
        A component whose popup is a popover has a part named <strong>Trigger</strong>, which opens
        and closes it. If the Trigger renders a <code>{"<button>"}</code>, the button names the
        popup with <code>popovertarget</code>, which makes it the popup's{" "}
        <a href="#invoker">invoker</a>. The browser then does three things for it:
      </p>
      <ul>
        <li>It opens the popup before hydration and with JavaScript off.</li>
        <li>
          It does not treat a press on the button as a click outside. The Trigger's click can
          therefore close the popup as <a href="#parts-close">a part's close</a>, which is awaited
          and can animate.
        </li>
        <li>
          It tells assistive technology whether the popup is expanded. The Trigger therefore renders
          no <code>aria-expanded</code>, which{" "}
          <a href="https://w3c.github.io/html-aria/">ARIA in HTML</a> forbids on an element with{" "}
          <code>popovertarget</code>.
        </li>
      </ul>
      <p>Some components give up one of these on purpose, and their pages say so.</p>
      <h4>Triggers that are not a button</h4>
      <p>
        A Trigger that you render as a link or as another element cannot be an invoker. The
        library's click handler opens the popup instead, and the Trigger renders{" "}
        <code>aria-expanded</code> itself. In development, a warning tells you so.
      </p>
      <p>
        A press on such a Trigger while the popup is open counts as a click outside. The browser
        closes the popup before the click arrives, so the close is a{" "}
        <a href="#dismissal">dismissal</a>: it has <code>{'reason: "dismiss"'}</code>, and you
        cannot veto it. The click itself then does nothing, so it does not open the popup again.
      </p>
      <p>
        A disabled Trigger that stays focusable, with <code>aria-disabled</code>, is not an invoker
        either. The browser cannot open the popup from it.
      </p>
      <h4>Two kinds of open state on a Trigger</h4>
      <p>
        Assistive technology hears whether the popup is shown. In library mode,{" "}
        <code>data-open</code> is something else: the{" "}
        <a href="/concepts/pending-and-optimistic#optimistic">optimistic</a> state, which changes at
        the click, while the popup may still wait for an action or for its content.
      </p>
      <p>
        To give feedback for a click, style <code>[data-open]</code> and <code>[data-pending]</code>
        . Do not style <code>[aria-expanded]</code>, which a <code>{"<button>"}</code> Trigger does
        not have.
      </p>
      <p>
        An element that controls a popup without being its invoker, such as the input of a Combobox,
        has <code>aria-expanded</code>. It also says whether the popup is shown.
      </p>
      <h4>One Trigger per Root</h4>
      <p>
        A Root has one Trigger, because the library anchors the popup to it or returns focus to it.
        A second Trigger in the same Root is not supported, and logs a warning in development. Use
        one Root per trigger.
      </p>
      <h4 id="foreign-invokers">Foreign invokers</h4>
      <p>
        A <a href="#foreign-invoker">foreign invoker</a> also works in library mode. When it opens
        the popup, the open is a request like the Trigger's: your action runs and the content loads
        first.
      </p>
      <p>
        When a foreign invoker closes the popup, the reason is <code>{'"activate"'}</code>, because
        the user acted on a button. Whether the close is a request or a{" "}
        <a href="/concepts/action-props#fact">fact</a> depends on the component, and its page says
        which.
      </p>
      <p>
        A press on a foreign invoker does not count as focus leaving the popup, so a component that
        closes on focus leaving does not also close for that reason.
      </p>
      <h4 id="scripts">Scripts</h4>
      <p>
        In library mode, a script that calls <code>showPopover()</code>, <code>showModal()</code> or{" "}
        <code>show()</code> on the popup makes a request like the Trigger's, with the reason{" "}
        <code>{'"platform"'}</code>. The popup is still closed when the call returns, and opens when
        your action has settled and the content is ready. In JS-free mode, the browser opens it at
        once.
      </p>
      <ConceptExample component="Popover" href="/components/popover">
        <p>
          A <code>Popover.Trigger</code> renders <code>{"<button popovertarget>"}</code> with no{" "}
          <code>aria-expanded</code>. Style its open state with <code>data-open</code>. On a page
          that never hydrates, select on the popup that follows the Trigger instead:
        </p>
        <CodeBlock language="css">{`.trigger[data-open] { color: var(--accent); }
/* Without JavaScript: the Popup right after the Trigger. */
.trigger:has(+ :popover-open) { color: var(--accent); }`}</CodeBlock>
      </ConceptExample>

      <h3 id="native-inputs">Native inputs: the DOM is the optimistic state</h3>
      <p>
        A form control built on a real <code>{"<input>"}</code> shows the optimistic value in the
        DOM itself. The browser changes the input before any JavaScript runs. The library then
        renders the input from the optimistic value, so it does not jump back while the action runs.
      </p>
      <p>
        As a consequence, the native pseudo-class <code>:checked</code> and the data attribute
        always agree, and assistive technology hears the new state at once.
      </p>
      <ConceptExample component="Switch" href="/components/switch">
        <p>
          A Switch is an <code>{'<input type="checkbox" role="switch">'}</code>. Its{" "}
          <code>:checked</code> and <code>data-checked</code> agree from the click on.
        </p>
      </ConceptExample>
      <p>
        The browser can still change a native input without an event of the user that the library
        sees. The component dispatches each such change with{" "}
        <code>{'details.reason === "platform"'}</code>, and afterwards the DOM shows the committed
        value. There are two cases:
      </p>
      <ul>
        <li>
          <strong>A form reset</strong>, from a reset button, from <code>form.reset()</code> or from
          React's automatic reset after a successful <code>{"<form action>"}</code>. An uncontrolled
          component returns to its latest default value. A controlled component dispatches the value
          that it had when it mounted, and your action decides whether to adopt it.
        </li>
        <li>
          <strong>A change found at mount</strong>, such as a click before hydration, or form state
          that Firefox restored on reload. React keeps the DOM value when it hydrates and fires no
          event. So the component compares the values when it mounts and dispatches once. A group of
          inputs also dispatches once.
        </li>
      </ul>

      <h3 id="consumer-owned">State that only your code decides</h3>
      <p>
        Some state is decided by your code alone. The component has no default and no action for it,
        and only writes your value to the DOM. A click by the user may clear such a state in the
        browser. The component then leaves it cleared while the action is pending, and writes your
        value again afterwards.
      </p>
      <ConceptExample component="Checkbox" href="/components/checkbox">
        <p>
          A "select all" checkbox computes its <code>indeterminate</code> prop from the rows. The
          Checkbox writes it to the DOM after every commit, except while an action is pending,
          because the browser clears it on the click.
        </p>
      </ConceptExample>
    </DocPage>
  );
}
