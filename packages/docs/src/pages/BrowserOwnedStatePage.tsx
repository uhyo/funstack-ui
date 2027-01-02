import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Term, OldAnchors } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";

export function BrowserOwnedStatePage() {
  return (
    <DocPage
      title={"Browser-owned state"}
      description={
        "Some state belongs to the browser, such as whether a popover is open. How components work without JavaScript, what Escape and a click outside do to a controlled overlay, and how one Escape closes one layer."
      }
    >
      <p className="page-intro">
        Some state belongs to the browser, which changes it before React hears about it. For
        example, the browser closes a popover when the user presses Escape. FUNSTACK UI leaves such
        state to the browser, because only then can a component work without JavaScript.
      </p>
      <OldAnchors ids={["terms", "browser-owned", "library-owned"]} />
      <h3 id="two-modes">Two modes</h3>
      <p>
        Some components are built on a native element that can do the whole interaction by itself,
        such as <code>{"<details>"}</code>, <code>{"<dialog>"}</code> or a popover. They have two
        modes:
      </p>
      <ul>
        <li>
          <strong>
            <Term id="js-free-mode">JS-free mode</Term>.
          </strong>{" "}
          You pass no open state, no default and no callback to the component. The browser opens and
          closes it, also before hydration and without JavaScript.
        </li>
        <li>
          <strong>Library mode.</strong> You pass one of these props. The library opens and closes
          the component in a transition, with <code>data-pending</code>, and waits for your action
          and for content that loads.
        </li>
      </ul>
      <p>
        The parts and the markup are the same. The first render decides the mode, and a component
        cannot switch later.
      </p>
      <ConceptExample component="Popover" href="/components/popover">
        <CodeBlock>{`// JS-free mode: the browser owns the open state.
<Popover.Root>…</Popover.Root>

// Library mode: content that loads is waited for.
<Popover.Root defaultOpen={false}>…</Popover.Root>`}</CodeBlock>
      </ConceptExample>
      <p>
        State that no app needs has no prop at all. For example, you cannot ask a Tooltip whether it
        is showing. Style such state with a pseudo-class like <code>:popover-open</code>, and
        animate it with CSS.
      </p>
      <OldAnchors ids={["request-and-fact"]} />
      <h3 id="requests-and-facts">Requests and facts</h3>
      <p>An overlay in library mode changes in two ways:</p>
      <ul>
        <li>
          <strong>
            A <Term id="request">request</Term>
          </strong>{" "}
          is a change that your action can still refuse. Opening is a request, and so is{" "}
          <Term id="parts-close">a part's close</Term>: a close through a Close button, the Trigger
          or a menu item. The overlay waits for <code>openChangeAction</code>.
        </li>
        <li>
          <strong>
            A <Term id="fact">fact</Term>
          </strong>{" "}
          has already happened. A <Term id="dismissal">dismissal</Term> is a fact: Escape, Android
          back, a click outside, or another popup that opens. The browser has closed the overlay
          when your callback is called. Nothing is pending, and only CSS can animate the exit.
        </li>
      </ul>
      <p>
        A dismissal cannot be a request, because a browser lets a page cancel Escape only once per
        user interaction.
      </p>
      <h4 id="controlled-open">Controlled: one callback</h4>
      <p>
        Control an overlay with <code>open</code> and one callback, which hears every open and
        close:
      </p>
      <CodeBlock>{`const [open, setOpen] = useState(false);

<Dialog.Root open={open} openChangeAction={setOpen}>`}</CodeBlock>
      <p>
        The callback may do work first, as in{" "}
        <code>{"async (open) => { await save(); setOpen(open); }"}</code>. A Close button then waits
        for the save. After Escape, the dialog is closed at once and stays closed while the save
        runs.
      </p>
      <p>
        An action that does work for every <code>false</code> also runs after Escape. If it should
        not, check{" "}
        <a href="#request-or-fact">
          <code>details.kind</code>
        </a>
        .
      </p>
      <h4>Refusing a close</h4>
      <p>
        To refuse a close, do not change your state. After a part's close, the overlay stays on
        screen.
      </p>
      <p>
        After a dismissal, the overlay is already closed, so it comes back, and the user sees this.
        If another action is pending, it comes back when that action has ended. To bring it back at
        once, call <code>details.reject()</code>. It does not take the focus, except for a modal
        Dialog.
      </p>
      <p>
        Do not use this to ask a question such as "Discard changes?". An action must not wait for an
        answer. Ask inside the overlay.
      </p>
      <OldAnchors ids={["on-open-change"]} />
      <h4 id="request-or-fact">Request or fact?</h4>
      <p>
        <code>details.kind</code> says which one a call is: <code>{'"request"'}</code> if the
        overlay waits for your action, and <code>{'"fact"'}</code> if it has closed already. Check
        it if your code must run only for one of them:
      </p>
      <CodeBlock>{`<Popover.Root
  defaultOpen={false}
  openChangeAction={async (open, { kind }) => {
    if (open) return;
    if (kind === "request") await saveDraft(); // the Close button waits for this
    else showUndo(); // Escape or a click outside
  }}
>`}</CodeBlock>
      <p>
        If the user presses Escape while your action runs for a part's close, the overlay closes at
        once. Your action is not called again, because it is already at work on this close. Only if
        it fails, it is then told the dismissal, as a fact.
      </p>
      <p>
        If the user presses Escape while your action still runs for the open, the overlay closes at
        once too, and your action is told when it has settled. Do not await long work in it after
        the overlay is open, because everything that you do for a dismissal then comes late. Start
        that work separately.
      </p>
      <p>
        Do not call <code>flushSync</code> for a fact, because the call can come while React
        commits.
      </p>
      <h4 id="open-in-the-url">
        <code>open</code> in the URL
      </h4>
      <p>
        A setter of your router works like <code>setOpen</code>. The overlay stays closed after
        Escape while the router renders.
      </p>
      <p>To close by going back in the history, return the promise of the navigation:</p>
      <CodeBlock>{`<Dialog.Root
  open={searchParams.has("edit")}
  openChangeAction={(open) => {
    if (!open) return navigation.back().finished;
  }}
>`}</CodeBlock>
      <p>
        Do not call <code>history.back()</code>. It returns nothing, so the library cannot know that
        the dialog is about to close. The dialog can then come back for a moment, and a second
        Escape goes back twice.
      </p>
      <h3 id="platform-path">Changes that the library did not see</h3>
      <p>
        The browser can change a component without an event that the library sees: a form reset,
        find-in-page, a click before hydration, or form state that the browser restores after a
        reload. The component calls your action for such a change too, with{" "}
        <code>{'details.reason: "platform"'}</code>. If you do not adopt it, the component shows
        your state again.
      </p>
      <p>
        A form reset returns an uncontrolled component to its default value. A controlled one asks
        for the value that it had when it mounted.
      </p>
      <OldAnchors ids={["foreign-invokers", "scripts", "popup-triggers"]} />
      <h3 id="foreign-invoker">Your own buttons</h3>
      <p>
        An <Term id="invoker">invoker</Term> is a button that opens or closes a popup by its id,
        without JavaScript: <code>{'<button popovertarget="id">'}</code> or{" "}
        <code>{'<button commandfor="id" command="…">'}</code>. The{" "}
        <a href="/components/popover#triggers">Trigger of a popup</a> is one.
      </p>
      <p>
        You can write your own, a <em>foreign invoker</em>, with the <code>id</code> of the Popup.
        In library mode, an open by it is a request, as with the Trigger. A script that calls{" "}
        <code>showPopover()</code> or <code>showModal()</code> makes a request too, with the reason{" "}
        <code>{'"platform"'}</code>.
      </p>
      <p>
        A script that calls <code>hidePopover()</code> or <code>close()</code> makes a{" "}
        <a href="#requests-and-facts">dismissal</a>. You can also do this in an action, for example
        to close a popover before a save. The popover stays closed while the action runs. If you
        control <code>open</code>, call <code>hidePopover()</code> before you start the action.
        Otherwise <code>openChangeAction</code> runs inside your action, and React holds the state
        that you set there until the action has ended.
      </p>
      <h3 id="one-escape">One Escape closes one layer</h3>
      <p>
        A layer is anything that Escape can close: a popup, a dialog, a toast, or typed text that
        Escape reverts. One Escape closes one layer:
      </p>
      <ol>
        <li>An input with unsaved text reverts the text.</li>
        <li>Otherwise, a tooltip or a hover card that is showing closes, wherever the focus is.</li>
        <li>Otherwise, the innermost layer around the focus closes.</li>
      </ol>
      <p>
        To keep a layer open, call <code>preventDefault()</code> on the <code>keydown</code>.{" "}
        <code>stopPropagation()</code> does not keep it open.
      </p>
      <p>
        The exception is a page that shows several layers before the user's first interaction, for
        example popups that are open at page load. One Escape then closes all of them. Browsers do
        this so that a page cannot trap the user.
      </p>
      <h3 id="double-click">A double click counts once</h3>
      <p>
        If a click closes a popup, a dialog or a toast, the second click of a double click does
        nothing. It would otherwise press whatever is at that place now, such as a Delete button or
        the next toast. This holds for an option, a menu item, a Close part, the buttons of an
        AlertDialog, and the Close and Action parts of a <a href="/components/toast">Toast</a>. The
        library ignores a click within 500 ms and 6 px of the one that closed something.
      </p>
      <p>
        End-to-end tests can run into this, for example with Playwright. Suppose that two dialogs
        open one after the other, with their buttons at the same place, or that the test closes
        several toasts in a loop. If it clicks twice within 500 ms, the second click does nothing,
        and the test tool reports no error. In the test, press the second button with the keyboard,
        or wait 500 ms before the click. Tests in jsdom are not affected.
      </p>
      <OldAnchors ids={["consumer-owned"]} />
      <h3 id="native-inputs">Native inputs</h3>
      <p>
        A control that is a real <code>{"<input>"}</code>, such as a Switch, changes in the browser
        before any JavaScript runs. The library keeps the input at the new value while the action
        runs, so <code>:checked</code> and <code>data-checked</code> always agree.
      </p>
      <p>
        Some state is decided by your code alone, such as <code>indeterminate</code> of a{" "}
        <a href="/components/checkbox">Checkbox</a>. It has no action. The browser clears it on a
        click, and the library writes your value again when the action has ended.
      </p>
    </DocPage>
  );
}
