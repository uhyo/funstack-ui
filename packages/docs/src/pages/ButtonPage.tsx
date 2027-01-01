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
import { functionProps, renderProp } from "./shared-props.js";

export function ButtonPage() {
  return (
    <DocPage
      title="Button"
      description="A button whose click is a transition: action in its own transition, data-pending, a second click ignored while the action is pending, formAction with per-submitter pending."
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
          It ignores a second click while the promise of the action has not settled, so a double
          click saves once. The <code>whilePending</code> prop changes this.
        </li>
        <li>
          If the action rejects, the Button stays, and the error goes to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>.
        </li>
        <li>
          Its <code>action</code> or <code>formAction</code> can be a Server Function.
        </li>
      </ul>

      <Example file="ButtonSave.tsx" css="button.css">
        <ButtonSave />
      </Example>
      <p>
        Click Save several times quickly: the action runs once. While it runs, the button carries{" "}
        <code>data-pending</code> and <code>{'aria-disabled="true"'}</code>, and keeps focus.
      </p>
      <p>The second button rejects. It can be used again at once, and a toast shows the message.</p>
      <Example file="ButtonCounter.tsx" css="button.css">
        <ButtonCounter />
      </Example>
      <p>
        Every click counts here. The action of +1 is synchronous, so there is nothing to wait for,
        and no click is ignored. The action of "Add job" waits for a request, so the button has{" "}
        <code>{'whilePending="run"'}</code>. It then shows <code>data-pending</code> until the last
        run has settled, and React commits the updates of all runs together.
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
            description:
              'Runs in the Button\'s transition on a click, Enter or Space. May be a Server Function. If it rejects, the error goes to the `ActionErrorProvider`. A click while its promise is unsettled is ignored, unless `whilePending` is `"run"`. Do not combine it with `formAction`, which logs an error in development.',
          },
          {
            name: "formAction",
            type: "string | ((formData: FormData) => void | Promise<void>)",
            description:
              'React\'s `formAction`: React runs it instead of the `action` of the form when this Button submits the form. With a function, the Button is pending during its own submission, and its `type` is `"submit"` by default. Give each Button its own function, for example with `dispatch.bind(null, "draft")`. Buttons that share one function are all pending together. If you also submit from a script with `requestSubmit(button)`, use a stable function, such as a Server Function or one from `useCallback`. See [Forms](#forms).',
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description:
              'What a click does while the promise of the action has not settled, or while the submission of its own `formAction` is pending. With `"ignore"`, the click does nothing, and the Button has `aria-disabled="true"` meanwhile. With `"run"`, the action runs again, and the Button is pending until every run has settled. Use `"run"` for an async action that every click must run, such as adding a job to a queue. A synchronous action runs on every click in both cases. The prop has no effect without an `action` or a function `formAction`. The type is `WhilePending`.',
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
              'Never dispatches, and a click runs no `onClick`. A disabled link does not navigate. The Button gets native `disabled`, or `aria-disabled="true"` in these cases: with `focusableWhenDisabled`, inside a [Toolbar](/components/toolbar), and on a link. A component `render` also gets `aria-disabled`, except when the browser itself acts on the click, as for `type="submit"` or `commandfor`. Native `disabled` wins over the pending `aria-disabled`. A Button that has focus when it is disabled also gets `aria-disabled="true"`, so that it keeps the focus, and native `disabled` only after focus leaves it. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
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
          [
            "`data-disabled`",
            "Button",
            "The `disabled` prop, or another button of its [ExclusiveActions](/components/exclusive-actions) runs. Not set by its own pending. Style this and not `:disabled`, which does not match a disabled Button that still has focus. A Button in a native `<fieldset disabled>` does not have it, and loses the focus.",
          ],
          [
            "`aria-disabled`",
            "Button",
            '`"true"` while the Button ignores clicks because the promise of its action has not settled, and while disabled without native `disabled` (see the `disabled` prop). With `whilePending="run"`, a pending action never sets it.',
          ],
        ]}
      />
      <p>
        Pending is not disabled. <code>[data-disabled]</code> and <code>state.disabled</code> do not
        follow the Button's own action, so you can style the two states differently.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Native <button>", "render={<a href>}"]}
        rows={[
          [
            "Enter",
            "A click: runs `action` (unless disabled, or ignored while the action is pending).",
            "A click: `action` and navigation; while a click is ignored, neither.",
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
        <a href="/concepts/pending-and-optimistic#data-pending">Testing pending state</a>.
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
          "A Button is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger), so it has no optimistic state. It has `data-pending` while its own action runs, or while a submission that its own `formAction` started has not finished. A second click is ignored until the promise of the action has settled."
        }
      >
        <h4 id="pending-and-re-entry">A click while pending</h4>
        <p>
          A click, Enter or Space while the promise of the action has not settled starts no second
          run, so a double click on Save saves once. The Button also cancels the click, so a link
          does not navigate, a form does not submit and a <code>command</code> does not run. No{" "}
          <code>onClick</code> runs for it either (
          <a href="/concepts/render#unavailable">unavailable parts</a>). Hover and your other event
          handlers work as usual.
        </p>
        <p>
          An ignored press does not move the focus. If your action moves the focus to a field, a
          double click leaves it there.
        </p>
        <p>
          Another Button is not affected. If two Buttons must not run together, such as Approve and
          Reject, put them in an <a href="/components/exclusive-actions">ExclusiveActions</a>.
        </p>
        <p>
          Only a promise makes the Button wait. A synchronous action runs on every click, also while
          the content that it changed is still loading. The Button then has{" "}
          <code>data-pending</code>, but not <code>aria-disabled</code>.
        </p>
        <ul>
          <li>
            The Button has <code>{'aria-disabled="true"'}</code> while it ignores clicks, so a
            screen reader announces that it is unavailable. It never has native{" "}
            <code>disabled</code> while pending, because Chromium and Firefox would move the focus
            away from it.
          </li>
          <li>
            The Button takes clicks again when its own action has settled. A Button with{" "}
            <code>formAction</code> ignores clicks until its submission has committed.
          </li>
          <li>
            If the runs must happen in order, each with the result of the one before, use{" "}
            <code>useActionState</code>. Pass its dispatch function as <code>formAction</code>, or
            call it from the action.
          </li>
        </ul>
        <p>
          With <code>{'whilePending="run"'}</code>, every click runs the action, also while an
          earlier run is pending. The Button shows <code>data-pending</code> until the last run has
          settled, and does not get <code>aria-disabled</code>, because it still acts. Each run that
          rejects reports its error to the <code>ActionErrorProvider</code>.
        </p>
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
          A second click on a pending <code>Button formAction</code> is ignored. With{" "}
          <code>{'whilePending="run"'}</code>, it submits the form again, as React's own{" "}
          <code>{"<button formAction>"}</code> does. If an older submission then rejects, React
          drops the error, and the library cannot see it. The dispatch function of{" "}
          <code>useActionState</code> avoids this, because React runs its calls in order.
        </p>
        <p>
          If another button submits the form while this one's submission runs, this Button stays
          pending until every submission has finished. React keeps the form's status until then. The
          Button ignores clicks for all of that time.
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
            "ignored by the `Form.Root` around it if the data is the same, see [Form.Root](/components/field#form-root-while-pending)",
            'ignored; submits again with `whilePending="run"`',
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
        button. If that is a pending <code>Button formAction</code>, it ignores the click.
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
      <h4 id="exclusive">Buttons that exclude each other</h4>
      <p>
        A Button ignores only its own second click. If two buttons change the same thing, disable
        the others while one runs. Keep the name of the running button in{" "}
        <a href="/concepts/action-props#held-local-state">
          <code>useOptimistic</code>
        </a>
        , so that the others are disabled at once, and enabled again when the action has ended or
        failed:
      </p>
      <CodeBlock>{`const [running, setRunning] = useOptimistic<"arrive" | "done" | null>(null);

<Button
  disabled={running === "done"}
  action={async () => {
    setRunning("arrive");
    await markArrived(ids);
  }}
>
  Mark arrived
</Button>
<Button
  disabled={running === "arrive"}
  action={async () => {
    setRunning("done");
    await markDone(ids);
  }}
>
  Mark done
</Button>`}</CodeBlock>
      <p>
        If an action of another component is pending, the others stay disabled until that one has
        ended too.
      </p>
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
          : the dialog opens at once, whatever <code>a</code> does. The Button shows{" "}
          <code>data-pending</code> while <code>a</code> runs.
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
        A second click while <code>a</code> is pending is ignored. It does not reach the Trigger
        either, so it does not toggle a Popover.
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
        <a href="/concepts/action-props#held-local-state">holds it until the action settles</a>.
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
