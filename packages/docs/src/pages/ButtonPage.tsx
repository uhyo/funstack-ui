import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example, ExampleSource } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ButtonCompose } from "../examples/ButtonCompose.js";
import { ButtonCounter } from "../examples/ButtonCounter.js";
import { ButtonFormActions } from "../examples/ButtonFormActions.js";
import { ButtonInvoker } from "../examples/ButtonInvoker.js";
import { ButtonSave } from "../examples/ButtonSave.js";
import { ToastNotifications } from "../examples/ToastNotifications.js";
import { functionProps, renderProp } from "./shared-props.js";

export function ButtonPage() {
  return (
    <DocPage
      title="Button"
      description="A button whose click is a transition: action in its own transition, data-pending, whilePending to run or ignore a click while pending, formAction with per-submitter pending."
    >
      <p className="page-intro">
        A button whose click is a transition. Compared with <code>{"<button onClick>"}</code>, a{" "}
        <code>Button</code> runs <code>action</code> in its own transition and shows{" "}
        <code>data-pending</code> until it settles, runs or ignores a click that comes while it is
        pending (<code>whilePending</code>), sends a rejection to the nearest Error Boundary, and
        takes a Server Function as <code>action</code> or <code>formAction</code>.
      </p>

      {/* This page's toast region, fed by the caught-inside example. */}
      <ToastNotifications />

      <Example file="ButtonSave.tsx" css="button.css">
        <ButtonSave />
      </Example>
      <p>
        Click Save several times quickly: the action runs once, because Save has{" "}
        <code>whilePending="ignore"</code>. While it runs the button carries{" "}
        <code>data-pending</code> and <code>aria-disabled="true"</code> and keeps focus. The second
        button rejects into an Error Boundary; the third catches the error inside its action, which
        the library counts as success, and reports it with a toast.
      </p>
      <Example file="ButtonCounter.tsx" css="button.css">
        <ButtonCounter />
      </Example>
      <p>
        Without the prop every click runs: click +1 several times quickly and each click counts. The
        button shows <code>data-pending</code> until the last run has settled and is never{" "}
        <code>aria-disabled</code> meanwhile, since it still acts. React commits the runs' updates
        together once they have all finished. Holding Enter on a focused button repeats the click,
        as it does on any native button, and each repeat is a run.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Button } from "@funstack/ui/button";

<Button action={save}>Save</Button>   {/* <button type="button"> */}`}</CodeBlock>
      <p>
        One element, no parts. It renders <code>{'<button type="button">'}</code>;{" "}
        <code>render</code> substitutes any element, such as <code>{"render={<a href />}"}</code>{" "}
        for a link that runs an action. The Button adds no <code>role</code>: a link stays a link to
        assistive technology.
      </p>

      <h3 id="props">Props</h3>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "Action<[details: ButtonActionDetails & Rejectable]>",
            description: (
              <>
                Runs inside the Button's own transition on click, Enter or Space. Sync or async; may
                be a Server Function (<code>details</code> carries only the virtual{" "}
                <code>event</code>). A rejection reaches the nearest Error Boundary above the
                Button. A click while it is pending runs it again, unless <code>whilePending</code>{" "}
                is <code>"ignore"</code>. Not combinable with <code>formAction</code> (development
                error).
              </>
            ),
          },
          {
            name: "formAction",
            type: "string | ((formData: FormData) => void | Promise<void>)",
            description: (
              <>
                React's <code>formAction</code>: run by React instead of the form's{" "}
                <code>action</code> when this Button submits the form. With a function the Button is
                pending from its own submission until the form's submissions have all finished
                (never for another submitter's alone) and defaults to <code>type="submit"</code>; a
                click meanwhile submits again unless <code>whilePending</code> is{" "}
                <code>"ignore"</code> (see <a href="#forms">Forms</a>). Prefer a stable function (a
                Server Function, a <code>useActionState</code> dispatch, <code>useCallback</code>)
                when the form is also submitted from script with <code>requestSubmit(button)</code>;
                an inline function works for clicks and Enter. The match is by function identity
                (React reports no submitter), so Buttons that share one function (one dispatch,
                different <code>name</code> / <code>value</code>) all show pending while either
                submits; give each its own function (<code>{'dispatch.bind(null, "draft")'}</code>)
                to tell them apart.
              </>
            ),
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"run"',
            description: (
              <>
                What a click, Enter or Space does while this Button's own <code>action</code> (or
                its own function <code>formAction</code> submission) is pending. <code>"run"</code>:
                it runs as well; the Button shows <code>data-pending</code> until every run has
                settled. <code>"ignore"</code>: it starts nothing, its default action is cancelled
                (no second submission, navigation or command), and the Button is{" "}
                <code>aria-disabled="true"</code> while pending. Use <code>"ignore"</code> for an
                action that must not run twice (Save, Pay, Delete). No effect on a Button with
                neither <code>action</code> nor a function <code>formAction</code>. Type{" "}
                <code>WhilePending</code>.
              </>
            ),
          },
          {
            name: "type",
            type: '"button" | "submit" | "reset"',
            default: '"button", or "submit" with formAction',
            description:
              "Owned on a `<button>` and on a component `render` element (assumed to render a `<button>`; it should spread the prop): set it here, not on the element. Omitted for a host element of another tag (`<a>`). `action` together with `submit` / `reset` warns in development (one click would do two things).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled` and `data-disabled`; never dispatches, and a disabled link does not navigate. With `focusableWhenDisabled` or inside a [Toolbar](/components/toolbar), renders `aria-disabled="true"` instead and cancels the click. So does a `render` element of another tag (a link, where native `disabled` means nothing), and a component `render` whose click only the Button acts on. A component or `<input>` `render` whose click the browser also acts on (`type="submit"` or `"reset"`, the `formAction` default, `commandfor` / `popoverTarget`; with or without `action`) keeps native `disabled`, the only thing that stops a submission or a command before hydration. Native `disabled` wins over the pending `aria-disabled`. A click runs no `onClick`, a `render` element\'s included, and is cancelled; a `render` element\'s `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).',
          },
          {
            name: "focusableWhenDisabled",
            type: "boolean",
            default: "false (true inside a Toolbar.Root)",
            description:
              'Keep a disabled Button focusable: `aria-disabled="true"` instead of native `disabled`, so keyboard and screen-reader users still find it and a Tooltip on it still opens. Before hydration a focusable disabled submitter still submits: nothing native stops it.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the Button's `<ViewTransition>`. A string animates the commit that ends this Button's own `action` (content keyed on `pending`), not the click, and the Button's own mount and unmount ([only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)): not when an element around it is removed with it. Another Button's action and an unrelated transition start none. A Button without `action` adds no type, so its string animates only its mount and unmount. A map keyed on `fsui-button` names every Button that has it and that the commit reaches whenever any Button's action ends.",
          },
          ...functionProps("ButtonState"),
          renderProp("button", "ButtonState"),
        ]}
      />
      <PartFacts
        state={"`ButtonState` is `{ pending, disabled }`; `ButtonActionDetails` is `{ event }`."}
        owned={
          "`type` (on a `<button>` only), `disabled`, `aria-disabled`, `onClick`, `data-pending`, `data-disabled`."
        }
        note={
          "Every other `<button>` prop passes through, including `name`, `value`, `form`, `commandfor`, `command`, `aria-busy` and every event handler but `onClick` (pass-through handlers keep firing while pending)."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Button",
            "The Button's own `action` is in flight (until the commit that ends it, including a Suspense wait), or it submitted the form with its own function `formAction` and the form's submissions have not all finished.",
          ],
          ["`data-disabled`", "Button", "The `disabled` prop. Not set by pending."],
          [
            "`aria-disabled`",
            "Button",
            '`"true"` while pending with `whilePending="ignore"` (unless natively disabled), and while `disabled` with `focusableWhenDisabled`, inside a Toolbar, on a `render` element of another tag (a link), or on a component `render` whose click only the Button acts on. Never set by pending in the default `"run"` mode.',
          ],
        ]}
      />
      <p>
        Pending is not disabled: <code>[data-disabled]</code> and <code>state.disabled</code> are
        your <code>disabled</code> only, so the two states never have to look alike.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Native <button>", "render={<a href>}"]}
        rows={[
          [
            "Enter",
            'A click: runs `action` (unless disabled, or pending with `whilePending="ignore"`).',
            'A click: `action` and navigation; while pending with `whilePending="ignore"`, neither.',
          ],
          [
            "Space",
            "A click on keyup: runs `action`.",
            'Nothing (a link); add `role="button"` and a key handler if a link must act on Space.',
          ],
          ["Tab", "Sequential, or the Toolbar's single Tab stop inside one.", "Same."],
        ]}
      />
      <p>
        Focus never moves because of pending. The library announces nothing when an action starts or
        ends; the outcome is yours, and that is where status messages belong: a{" "}
        <a href="/components/toast">toast</a> (announced by its Viewport), a field error, content
        that replaces the button, or <code>ariaNotify</code> from the action. <code>aria-busy</code>{" "}
        is not set by default (screen readers either ignore it or may hide the button's name); pass
        it yourself if you want it. A label that changes with <code>pending</code> ("Saving…") is
        your choice, and like any name change on the focused element it is not reliably spoken. It
        also breaks a test that finds the button by name (see{" "}
        <a href="/concepts/pending-and-optimistic#testing">Testing pending state</a>).
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "Each `action` run adds `fsui-button` (none without `action`). Public API for a `transition` map or your own `<ViewTransition>`; a string `transition` is keyed on an internal per-instance type that the run adds with it."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          'A [pure trigger](/concepts/pending-and-optimistic#pure-trigger): no optimistic state. `data-pending` while its own action is in flight, or from a submission started by its own function `formAction` until the form\'s submissions have all finished. A second click, Enter or Space meanwhile runs again by default; with `whilePending="ignore"` it is ignored and the Button is `aria-disabled="true"`.'
        }
      >
        <h4 id="pending-and-re-entry">A click while pending</h4>
        <p>
          A Button's action is yours alone, so by default (<code>whilePending="run"</code>) the
          Button does what React's <code>useTransition</code> does: every click, Enter or Space runs
          the action, also while an earlier run is pending. The runs overlap; the Button shows{" "}
          <code>data-pending</code> until the last has settled and is not <code>aria-disabled</code>
          , because it still acts. When runs overlap, the latest run's rejection reaches the Error
          Boundary and an older run's goes to <code>reportError</code> (see{" "}
          <a href="/concepts/action-props#overlapping-actions">Overlapping actions</a>). A double
          click on a default Save therefore saves twice: give it <code>whilePending="ignore"</code>.
        </p>
        <p>
          With <code>whilePending="ignore"</code>, a click, Enter or Space while the Button's own
          action is in flight (also a programmatic <code>click()</code> and the click an implicit
          form submission sends) starts no second run and is <code>preventDefault()</code>ed, so a
          link does not navigate again, a form does not submit again and a <code>command</code> does
          not run again. No <code>onClick</code> runs for that click either: a <code>render</code>{" "}
          element&apos;s, yours, or that of a Trigger the Button is composed with (
          <a href="/concepts/render#unavailable">an unavailable part</a>). Nothing else is blocked:
          focus, hover and your other event handlers work as usual, and ancestors still see the
          click.
        </p>
        <ul>
          <li>
            The ignoring Button is <code>aria-disabled="true"</code> meanwhile, so a screen-reader
            user who presses again, or comes back to it, hears that it is unavailable. It is never
            natively <code>disabled</code>: Chromium and Firefox move focus to the page when a
            focused button becomes disabled.
          </li>
          <li>
            The guard is the Button's own run, not its look. React may hold the commit that ends the
            action while another async action elsewhere is pending (or while the result suspends):
            the button keeps <code>data-pending</code> and <code>aria-disabled</code> in that
            window, but its own work has settled, so a click there starts a new run rather than
            being dropped. A <code>formAction</code> Button follows React's form status instead and
            stays guarded until its submission commits.
          </li>
          <li>
            An ordered sequence whose steps see each other's results is <code>useActionState</code>{" "}
            (pass its dispatch as <code>formAction</code>, or call it from the action).
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "`data-pending` lasts until the commit that ends the action, including a Suspense wait of what that commit renders."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "A `commandfor` / `command` Button's command and a link's navigation are performed by the browser."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "A `commandfor` / `command` Button runs its command, a Server Function `formAction` submits (React's progressive enhancement) and a `render={<a href>}` link navigates. An `action` Button does nothing until hydration; a Server Function is a valid `action` once hydrated. The server HTML carries no `aria-disabled` and no `data-pending`."
        }
      >
        <h4>From a Server Component</h4>
        <Example file="ButtonInvoker.tsx">
          <ButtonInvoker />
        </Example>
        <p>
          <code>ButtonInvoker.tsx</code> has no <code>"use client"</code>: it is a Server Component
          that renders Button (a client module) with serialisable props. The Preview button opens
          the dialog through the browser's Invoker Commands, before hydration and without
          JavaScript. Sync shows a pending look made by <code>[data-pending]</code> CSS alone (
          <code>ButtonCssPending.tsx</code> below; its fake action is the only reason it is a client
          module on this static site). A Server Component can also pass a Server Function as{" "}
          <code>action</code> (it receives <code>details</code> with <code>event</code> undefined)
          or as <code>formAction</code> (progressively enhanced: the button submits before
          hydration), and style pending with <code>[data-pending]</code> CSS. It cannot pass
          function <code>children</code>, <code>className</code>, <code>style</code> or{" "}
          <code>render</code>, nor a plain client function as <code>action</code>: the
          spinner-in-children pattern needs a Client Component.
        </p>
        <ExampleSource file="ButtonCssPending.tsx" />
        <CodeBlock>{`// A Server Component
import { Button } from "@funstack/ui/button";
import { archive } from "./actions"; // "use server"

<Button action={archive.bind(null, post.id)} className="row-action">Archive</Button>`}</CodeBlock>
        <p>
          Before hydration an <code>action</code> Button does nothing on click; a Server Function{" "}
          <code>formAction</code> submits natively, a command Button runs its command and a link
          navigates. The server HTML carries no <code>aria-disabled</code> and no{" "}
          <code>data-pending</code>.
        </p>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="ButtonFormActions.tsx">
        <ButtonFormActions />
      </Example>
      <p>
        A Button is <code>type="button"</code> by default, so an <code>action</code> Button never
        submits the form it sits in. With <code>formAction</code> it is a submit button that runs
        its own function instead of the form's <code>action</code>: constraint validation,{" "}
        <code>FormData</code> and React's automatic form reset all apply. It is pending from its own
        submission until the form's submissions have all finished, and never for another submitter's
        alone (React reports the latest submitter's function through{" "}
        <code>useFormStatus().action</code>).
      </p>
      <Callout title="Overlapping submissions">
        <p>
          By default a second click on a pending <code>Button formAction</code> submits the form
          again, as React's own <code>{"<button formAction>"}</code> does. Those submissions are
          React's form channel, and React drops the rejection of an older overlapping submission: it
          reaches no Error Boundary and no <code>reportError</code>, and the library cannot see it.
          For a submission that must not overlap, use <code>whilePending="ignore"</code> (as in the
          example above), or pass a <code>useActionState</code> dispatch, which React runs in order.
        </p>
        <p>
          When another submitter (a second <code>Button formAction</code>, <code>Form.Submit</code>,
          Enter in a field) submits while a Button's own submission runs, the Button stays pending
          until every overlapping submission has settled, also when its own finished first (a second{" "}
          <code>Button formAction</code> likewise): React holds the form's status, and the results
          of the actions, until every overlapping submission has finished, as it does for two
          overlapping <code>Button action</code>s. A <code>whilePending="ignore"</code> Button
          therefore keeps ignoring clicks through the overlap. One case cannot be seen: two
          submissions started by script in the same task (<code>requestSubmit(a)</code> then{" "}
          <code>requestSubmit(b)</code>) never let React render the status of the first, so its
          Button is not pending.
        </p>
      </Callout>
      <Table
        head={["", "Form.Submit", "Button formAction", 'Button type="submit"']}
        rows={[
          [
            "Submits",
            "the form's own `action`",
            "its own function instead",
            "the form's own `action`",
          ],
          [
            "`pending`",
            "the form channel: any submitter",
            "from its own submission until the form's submissions have all finished",
            "none",
          ],
          [
            "A click while pending",
            "not blocked (a `useActionState` dispatch queues it, in order)",
            'submits again; ignored with `whilePending="ignore"`',
            "none",
          ],
          [
            "Use",
            "the one primary submit button",
            "secondary submitters",
            "rarely; `Form.Submit` is the documented spelling",
          ],
        ]}
      />
      <p>
        Inside a <a href="/components/field">Form.Root</a>, a <code>Button formAction</code> goes
        React's way: its function runs, the form's <code>action</code> does not, and{" "}
        <code>Form.Root</code> shows <code>data-pending</code> as for any submission (its{" "}
        <code>errors</code> are not fed by it; to route field errors, pass the dispatch of the same{" "}
        <code>useActionState</code> as <code>formAction</code>). Implicit submission (Enter in a
        text field) clicks the form's first submit button: if that is a pending{" "}
        <code>Button formAction</code>, it submits again, or with <code>whilePending="ignore"</code>{" "}
        the click is ignored and nothing is submitted twice.
      </p>

      <Callout title="Which button?">
        <ul>
          <li>
            Submits the form with its own action: <a href="/components/field">Form.Submit</a>.
          </li>
          <li>
            Runs an action, then closes an overlay: <code>Dialog.Close</code>,{" "}
            <code>Popover.Close</code>.
          </li>
          <li>
            An item of a menu: <a href="/components/menu">Menu.Item</a>. A Button inside a{" "}
            <code>Menu.Popup</code> is not a menu item.
          </li>
          <li>
            Holds a pressed state: <a href="/components/toggle">Toggle</a>.
          </li>
          <li>
            A command in a <a href="/components/toolbar">Toolbar</a>: <code>Button</code> itself.
          </li>
          <li>Anything else whose click is a transition: Button.</li>
        </ul>
      </Callout>

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.btn[data-pending] { cursor: progress; }
.btn[data-pending] .label { visibility: hidden; }
.btn[data-pending]::after { content: ""; /* spinner */ }
.btn[data-disabled], .btn[aria-disabled="true"]:not([data-pending]) { opacity: .5; }

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}`}</CodeBlock>
      <p>
        Tailwind: <code>data-pending:cursor-progress data-disabled:opacity-50</code>. With{" "}
        <code>transition</code>, keep the reduced-motion block in your stylesheet; the Button adds
        no view transition types.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4>Composition</h4>
      <Example file="ButtonCompose.tsx">
        <ButtonCompose />
      </Example>
      <p>
        <code>{"<Dialog.Trigger render={<Button action={a} />}>"}</code> runs <code>a</code> and
        opens the dialog on one click: the Trigger's handler runs first and cancels the click (its
        command), and the Button runs its action anyway; a cancelled click is not a veto for a
        Button. With an uncontrolled Dialog.Root and no <code>openChangeAction</code>, the dialog
        opens at once whatever <code>a</code> does: the open has nothing to await and is not held by{" "}
        <code>a</code> (
        <a href="/concepts/action-props#no-action">An uncontrolled component with no action prop</a>
        ), and the Button shows <code>data-pending</code> while <code>a</code> runs. With a
        controlled Root, or one with an <code>openChangeAction</code>, the open is a transition that
        starts in the same event as <code>a</code>, so React commits them together:{" "}
        <strong>
          an awaited <code>a</code> holds the dialog closed until it settles
        </strong>{" "}
        (the Trigger already shows <code>data-open</code> and <code>data-pending</code>). For a
        prefetch, do not await it, as above. The same works with <code>Popover.Trigger</code> and{" "}
        <code>Tooltip.Trigger</code>; a Tooltip keeps opening on hover and focus while the Button is
        pending, because a pending Button is not natively disabled and removes no listeners. A
        second click on the Trigger runs <code>a</code> again unless the Button has{" "}
        <code>whilePending="ignore"</code>, in which case that click does not reach the Trigger
        either (a Popover does not toggle on it).
      </p>
      <p>
        <code>disabled</code> works on either part. A disabled Button stops the Trigger (no open, no{" "}
        <code>commandfor</code>), and a disabled Trigger stops the Button&apos;s <code>action</code>
        : the element is unavailable when either part is (
        <a href="/concepts/render#unavailable">an unavailable part</a>).
      </p>
      <p>
        <code>commandfor</code> / <code>command</code> pass through: without <code>action</code> the
        browser runs the command, before and after hydration. With both, one click runs the action
        and the command; a click while pending runs both again, or with{" "}
        <code>whilePending="ignore"</code> neither. Inside a{" "}
        <a href="/components/toolbar">Toolbar</a> a disabled Button stays focusable and in the
        arrow-key sequence (<code>aria-disabled</code>, the APG Toolbar rule).
      </p>

      <h4 id="first-state">The first state of a long action</h4>
      <p>
        A long action often shows a first state before its real progress: &quot;Preparing…&quot;
        while an upload starts. A <code>setState</code> in the action's synchronous part (before its
        first <code>await</code>) does not show it. That update is part of the transition, and React{" "}
        <a href="/concepts/action-props#what-waits">holds it until the action settles</a>, so the
        first state never paints. With a Button the click starts the action, so set the first state
        inside it, with{" "}
        <a href="https://react.dev/reference/react/useOptimistic">
          <code>useOptimistic</code>
        </a>{" "}
        instead: an optimistic value shows at once while the action is pending.
      </p>
      <CodeBlock>{`type Phase = "idle" | "preparing" | "sending";

function Upload({ file }: { file: File }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [sent, setSent] = useState(0);
  // While the action runs: "preparing", until an urgent update has moved \`phase\` on.
  const [shownPhase, showPreparing] = useOptimistic(phase, (current: Phase) =>
    current === "sending" ? current : "preparing",
  );

  return (
    <>
      <Button
        whilePending="ignore"
        action={async () => {
          showPreparing(null); // shown at once
          const upload = await startUpload(file);
          setPhase("sending"); // after an await: urgent, renders at once
          for await (const bytes of upload.chunks()) setSent(bytes);
          startTransition(() => setPhase("idle")); // part of the action's final commit
        }}
      >
        Upload
      </Button>
      {shownPhase === "preparing" && <p>Preparing…</p>}
      {shownPhase === "sending" && (
        <Progress.Root value={sent} max={file.size} aria-label="Upload">…</Progress.Root>
      )}
    </>
  );
}`}</CodeBlock>
      <ul>
        <li>
          The reducer is what lets the later updates through. React runs it again whenever{" "}
          <code>phase</code> changes while the action is pending, so once the urgent{" "}
          <code>setPhase("sending")</code> lands it returns <code>"sending"</code>, and the progress
          bar replaces &quot;Preparing…&quot;. Without a reducer the optimistic value would hide{" "}
          <code>phase</code> until the action settles.
        </li>
        <li>
          When the action settles, the optimistic value is dropped and <code>shownPhase</code> is{" "}
          <code>phase</code> again. If the action fails while preparing, &quot;Preparing…&quot;
          disappears with it.
        </li>
        <li>
          The updates after an <code>await</code> are plain <code>setState</code> calls because they
          must paint while the action runs. See the warning on the{" "}
          <a href="/components/progress">Progress</a> page.
        </li>
      </ul>
    </DocPage>
  );
}
