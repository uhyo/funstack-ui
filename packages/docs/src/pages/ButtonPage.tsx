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
        A Button runs its <code>action</code> in a transition of its own when the user clicks it.
        Compared with <code>{"<button onClick>"}</code>:
      </p>
      <ul>
        <li>
          It shows <code>data-pending</code> until the action has settled.
        </li>
        <li>
          Its <code>whilePending</code> prop decides whether a click during that time runs the
          action again or is ignored.
        </li>
        <li>If the action rejects, the error reaches the nearest Error Boundary.</li>
        <li>
          Its <code>action</code> or <code>formAction</code> can be a Server Function.
        </li>
      </ul>

      {/* This page's toast region, fed by the caught-inside example. */}
      <ToastNotifications />

      <Example file="ButtonSave.tsx" css="button.css">
        <ButtonSave />
      </Example>
      <p>
        Click Save several times quickly: the action runs once, because Save has{" "}
        <code>{'whilePending="ignore"'}</code>. While it runs, the button carries{" "}
        <code>data-pending</code> and <code>{'aria-disabled="true"'}</code>, and keeps focus.
      </p>
      <p>
        The second button rejects into an Error Boundary. The third catches the error inside its
        action and reports it with a toast. The library then counts the action as a success.
      </p>
      <Example file="ButtonCounter.tsx" css="button.css">
        <ButtonCounter />
      </Example>
      <p>
        By default, every click runs. Click +1 several times quickly, and each click counts. The
        button shows <code>data-pending</code> until the last run has settled, and React commits the
        updates of all runs together. If the user holds Enter, the browser repeats the click, and
        each repeat is a run.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Button } from "@funstack/ui/button";

<Button action={save}>Save</Button>   {/* <button type="button"> */}`}</CodeBlock>
      <p>
        A Button is one element, <code>{'<button type="button">'}</code>. To render another element,
        pass <code>render</code>, for example <code>{"render={<a href />}"}</code> for a link that
        runs an action. The Button adds no <code>role</code>, so a link stays a link to assistive
        technology.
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
              "Set `type` on the Button and not on the `render` element. It is passed to a `<button>` and to a component `render` element, and left out for another HTML element, such as `<a>`. In development, `action` together with `submit` or `reset` logs a warning, because one click would do two things.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Never dispatches, and a click runs no `onClick`. A disabled link does not navigate. The Button gets native `disabled`, or `aria-disabled="true"` in these cases: with `focusableWhenDisabled`, inside a [Toolbar](/components/toolbar), and on a link. A component `render` also gets `aria-disabled`, except when the browser itself acts on the click, as for `type="submit"` or `commandfor`. Native `disabled` wins over the pending `aria-disabled`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          {
            name: "focusableWhenDisabled",
            type: "boolean",
            default: "false (true inside a Toolbar.Root)",
            description:
              'Keeps a disabled Button focusable, with `aria-disabled="true"` instead of native `disabled`. Keyboard and screen reader users can then still find it, and a Tooltip on it still opens. Before hydration, such a submit button still submits, because only native `disabled` would stop it.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the Button's `<ViewTransition>`. A string animates the end of this Button's own `action`, not the click. It also animates the Button's own [mount and unmount](/concepts/transitions#mount-unmount). A map with `fsui-button` also plays when the action of another Button ends ([Type maps](/concepts/transitions#type-maps)).",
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
          "Every other `<button>` prop passes through, including `name`, `value`, `form`, `commandfor`, `command` and `aria-busy`. So does every event handler except `onClick`, also while pending."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Button",
            "The Button's own `action` is running, or the form submission that its own function `formAction` started has not finished. It lasts until the result is on screen, including a Suspense wait.",
          ],
          ["`data-disabled`", "Button", "The `disabled` prop. Not set by pending."],
          [
            "`aria-disabled`",
            "Button",
            '`"true"` while pending with `whilePending="ignore"`, and while disabled without native `disabled` (see the `disabled` prop). With the default `"run"`, pending never sets it.',
          ],
        ]}
      />
      <p>
        Pending is not disabled. <code>[data-disabled]</code> and <code>state.disabled</code>{" "}
        reflect only your <code>disabled</code> prop, so you can style the two states differently.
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
            'Nothing, because it is a link. Add `role="button"` and a key handler if a link must act on Space.',
          ],
          ["Tab", "Sequential, or the Toolbar's single Tab stop inside one.", "Same."],
        ]}
      />
      <p>
        Pending never moves the focus, and the library announces nothing when an action starts or
        ends. Announce the outcome yourself, for example with a{" "}
        <a href="/components/toast">toast</a>, a field error or <code>ariaNotify</code> in the
        action.
      </p>
      <p>
        The Button does not set <code>aria-busy</code>, because screen readers either ignore it or
        may hide the button's name. A label that changes while pending, such as "Saving…", is not
        reliably spoken either. It also breaks a test that finds the button by name: see{" "}
        <a href="/concepts/pending-and-optimistic#testing">Testing pending state</a>.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "Each `action` run adds `fsui-button`. Use it in a `transition` map or in your own `<ViewTransition>`. A Button without `action` adds none."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "A Button is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger), so it has no optimistic state. It has `data-pending` while its own action runs, or while a submission that its own `formAction` started has not finished. By default, a second click during that time runs the action again."
        }
      >
        <h4 id="pending-and-re-entry">A click while pending</h4>
        <p>
          By default, every click, Enter or Space runs the action, also while an earlier run is
          pending. The Button shows <code>data-pending</code> until the last run has settled, and
          does not get <code>aria-disabled</code>, because it still acts. A double click on a
          default Save therefore saves twice: give it <code>{'whilePending="ignore"'}</code>.
        </p>
        <p>
          When runs overlap, a rejection of the latest run reaches the Error Boundary. A rejection
          of an older run goes to <code>reportError</code>. See{" "}
          <a href="/concepts/action-props#overlapping-actions">Overlapping actions</a>.
        </p>
        <p>
          With <code>{'whilePending="ignore"'}</code>, a click while the action is pending starts no
          second run. The Button also cancels the click, so a link does not navigate, a form does
          not submit and a <code>command</code> does not run. No <code>onClick</code> runs for it
          either (<a href="/concepts/render#unavailable">unavailable parts</a>). Focus, hover and
          your other event handlers work as usual.
        </p>
        <ul>
          <li>
            The Button has <code>{'aria-disabled="true"'}</code> during that time, so a screen
            reader announces that it is unavailable. It never has native <code>disabled</code> while
            pending, because Chromium and Firefox would move the focus away from it.
          </li>
          <li>
            The Button takes clicks again when its own action has settled. It may still look pending
            at that moment, because React{" "}
            <a href="/concepts/action-props#pending-actions-hold-transitions">holds its commit</a>{" "}
            while another action is pending elsewhere. A Button with <code>formAction</code> ignores
            clicks until its submission has committed.
          </li>
          <li>
            If the runs must happen in order, each with the result of the one before, use{" "}
            <code>useActionState</code>. Pass its dispatch function as <code>formAction</code>, or
            call it from the action.
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "`data-pending` lasts until the commit that ends the action, including a Suspense wait in that commit."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The browser performs the command of a Button with `commandfor` and `command`, and the navigation of a link."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "These work before hydration: a Button with `commandfor` and `command`, a `formAction` that is a Server Function, and a link. A Button with an `action` does nothing until hydration. The server HTML has no `aria-disabled` and no `data-pending`."
        }
      >
        <h4>From a Server Component</h4>
        <Example file="ButtonInvoker.tsx">
          <ButtonInvoker />
        </Example>
        <p>
          A Server Component can render a Button. <code>ButtonInvoker.tsx</code> has no{" "}
          <code>{'"use client"'}</code>. Its Preview button opens the dialog through the browser's
          Invoker Commands, before hydration and without JavaScript. Its Sync button shows its
          pending look only with CSS on <code>[data-pending]</code>.
        </p>
        <p>
          A Server Component can pass a Server Function as <code>action</code> or as{" "}
          <code>formAction</code>. It cannot pass a plain function as <code>action</code>, or a
          function as <code>children</code>, <code>className</code>, <code>style</code> or{" "}
          <code>render</code>. For a spinner in function <code>children</code>, you need a Client
          Component.
        </p>
        <p>
          The Sync button is in a file of its own. It is a client module here only because its fake
          action runs in the browser:
        </p>
        <ExampleSource file="ButtonCssPending.tsx" />
        <CodeBlock>{`// A Server Component
import { Button } from "@funstack/ui/button";
import { archive } from "./actions"; // "use server"

<Button action={archive.bind(null, post.id)} className="row-action">Archive</Button>`}</CodeBlock>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="ButtonFormActions.tsx">
        <ButtonFormActions />
      </Example>
      <p>
        A Button is <code>{'type="button"'}</code> by default, so a Button with an{" "}
        <code>action</code> never submits the form around it. With <code>formAction</code>, it is a
        submit button that runs its own function instead of the form's <code>action</code>.
        Validation, <code>FormData</code> and React's automatic form reset work as usual.
      </p>
      <p>
        The Button is pending while its own submission runs, and not when another button submitted
        the form.
      </p>
      <Callout title="Overlapping submissions">
        <p>
          By default, a second click on a pending <code>Button formAction</code> submits the form
          again, as React's own <code>{"<button formAction>"}</code> does. If an older submission
          then rejects, React drops the error, and the library cannot see it. To prevent an overlap,
          use <code>{'whilePending="ignore"'}</code>, as in the example above. You can also pass the
          dispatch function of <code>useActionState</code>, which React runs in order.
        </p>
        <p>
          If another button submits the form while this one's submission runs, this Button stays
          pending until every submission has finished. React keeps the form's status until then. A
          Button with <code>{'whilePending="ignore"'}</code> also ignores clicks for all of that
          time.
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
        Inside a <a href="/components/field">Form.Root</a>, a <code>Button formAction</code> runs
        its own function, and the form's <code>action</code> does not run. <code>Form.Root</code>{" "}
        shows <code>data-pending</code> as for any submission. To show field errors from the
        function, pass the dispatch function of the form's <code>useActionState</code> as{" "}
        <code>formAction</code>.
      </p>
      <p>
        If the user presses Enter in a text field, the browser clicks the form's first submit
        button. If that is a pending <code>Button formAction</code>, it submits again, or ignores
        the click with <code>{'whilePending="ignore"'}</code>.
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
        In Tailwind, use <code>data-pending:cursor-progress data-disabled:opacity-50</code>. With{" "}
        <code>transition</code>, keep the reduced-motion block in your stylesheet.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4>Composition</h4>
      <Example file="ButtonCompose.tsx">
        <ButtonCompose />
      </Example>
      <p>
        <code>{"<Dialog.Trigger render={<Button action={a} />}>"}</code> runs <code>a</code> and
        opens the dialog on one click. When the dialog opens depends on the Dialog's Root:
      </p>
      <ul>
        <li>
          <strong>
            Uncontrolled, with no <code>openChangeAction</code>
          </strong>
          : the dialog opens at once, whatever <code>a</code> does (
          <a href="/concepts/action-props#no-action">
            An uncontrolled component with no action prop
          </a>
          ). The Button shows <code>data-pending</code> while <code>a</code> runs.
        </li>
        <li>
          <strong>
            Controlled, or with an <code>openChangeAction</code>
          </strong>
          : if <code>a</code> is awaited, the dialog stays closed until <code>a</code> has settled,
          because React commits both transitions together. If <code>a</code> only prefetches data,
          do not await it, as above.
        </li>
      </ul>
      <p>
        <code>Popover.Trigger</code> and <code>Tooltip.Trigger</code> work the same way. A Tooltip
        still opens on hover and focus while the Button is pending.
      </p>
      <p>
        A second click on the Trigger runs <code>a</code> again. With{" "}
        <code>{'whilePending="ignore"'}</code>, that click does not reach the Trigger either, so it
        does not toggle a Popover.
      </p>
      <p>
        You can put <code>disabled</code> on either part. If one of them is disabled, a click
        neither opens the dialog nor runs the action (
        <a href="/concepts/render#unavailable">unavailable parts</a>).
      </p>
      <p>
        <code>commandfor</code> and <code>command</code> pass through, and the browser runs the
        command before and after hydration. If the Button also has an <code>action</code>, one click
        does both. Inside a <a href="/components/toolbar">Toolbar</a>, a disabled Button stays
        focusable and in the arrow key sequence.
      </p>

      <h4 id="first-state">The first state of a long action</h4>
      <p>
        A long action often shows a first state before its real progress, such as "Preparing…" while
        an upload starts. Set that state with{" "}
        <a href="https://react.dev/reference/react/useOptimistic">
          <code>useOptimistic</code>
        </a>{" "}
        inside the action. A <code>setState</code> before the action's first <code>await</code> does
        not show it, because that update is part of the transition, and React{" "}
        <a href="/concepts/action-props#what-waits">holds it until the action settles</a>.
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
          The reducer lets the later updates through. React runs it again whenever{" "}
          <code>phase</code> changes, so after <code>{'setPhase("sending")'}</code> it returns{" "}
          <code>{'"sending"'}</code>, and the progress bar replaces "Preparing…". Without a reducer,
          the optimistic value would hide <code>phase</code> until the action settles.
        </li>
        <li>
          When the action settles, <code>shownPhase</code> is <code>phase</code> again. If the
          action fails while preparing, "Preparing…" disappears with it.
        </li>
        <li>
          The updates after an <code>await</code> are plain <code>setState</code> calls, because
          they must show while the action runs. See the warning on the{" "}
          <a href="/components/progress">Progress</a> page.
        </li>
      </ul>
    </DocPage>
  );
}
