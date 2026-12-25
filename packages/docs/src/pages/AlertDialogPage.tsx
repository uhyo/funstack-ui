import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { AlertDialogDeleteProject } from "../examples/AlertDialogDeleteProject.js";
import { AlertDialogServerConfirm } from "../examples/AlertDialogServerConfirm.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function AlertDialogPage() {
  return (
    <DocPage
      title="AlertDialog"
      description="A Dialog with alert defaults: role alertdialog, always modal, no light dismiss, focus on Cancel. The confirm button runs your async action with its own pending state, closes when it resolves and stays open when it rejects."
    >
      <p className="page-intro">
        An AlertDialog interrupts the user with a question that needs an answer, such as "Delete
        this project?". It is a <a href="/components/dialog">Dialog</a> with three things fixed:
      </p>
      <ul>
        <li>
          The role is <code>alertdialog</code>.
        </li>
        <li>A click on the backdrop does nothing.</li>
        <li>
          The initial focus is on <code>AlertDialog.Cancel</code>, the answer that destroys nothing.
        </li>
      </ul>
      <p>
        <code>AlertDialog.Action</code> is the confirm button. It runs your action and shows{" "}
        <code>data-pending</code> meanwhile. When the action resolves, the dialog closes. When it
        rejects, the dialog stays open.
      </p>

      <Example file="AlertDialogDeleteProject.tsx" css="dialog.css">
        <AlertDialogDeleteProject />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { AlertDialog } from "@funstack/ui/alert-dialog";

<AlertDialog.Root>                                   {/* no DOM: ids, mode, state */}
  <AlertDialog.Trigger>Delete project</AlertDialog.Trigger>
  <AlertDialog.Popup>                                {/* dialog[role=alertdialog] */}
    <AlertDialog.Title>Delete "Atlas"?</AlertDialog.Title>
    <AlertDialog.Description>This cannot be undone.</AlertDialog.Description>
    <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>  {/* focused on open */}
    <AlertDialog.Action action={() => deleteProject(id)}>
      Delete                                         {/* pending, then closes */}
    </AlertDialog.Action>
  </AlertDialog.Popup>
</AlertDialog.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Every part is a Dialog part.</strong> Cancel and Action are both a{" "}
          <code>Dialog.Close</code>, and the other parts are the Dialog parts of the same name.
          Everything on the <a href="/components/dialog">Dialog</a> page applies unless this page
          says otherwise.
        </li>
        <li>
          <strong>Some Dialog props are missing.</strong> There is no <code>modal</code>,{" "}
          <code>lightDismiss</code>, <code>experimental_closedBy</code> or <code>role</code>.
        </li>
        <li>
          <strong>A Description is expected</strong>, because a screen reader announces an alert
          dialog by its name and its description. Without an <code>AlertDialog.Description</code> or
          an <code>aria-describedby</code> of yours, a warning is logged in development.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <Table
        head={["", "AlertDialog"]}
        rows={[
          ["Role", '`role="alertdialog"` on the `<dialog>`'],
          ["Backdrop click", "Does nothing, in every browser and before hydration"],
          [
            "Escape, Android back",
            'Closes the dialog, and means "cancel". The browser does this, and `onOpenChange(false, { reason: "dismiss", returnValue: "" })` reports it. No prop turns it off',
          ],
          [
            "Initial focus",
            "The first enabled `AlertDialog.Cancel`, unless the Popup has an `initialFocus`. Without a Cancel, the first focusable element",
          ],
          [
            "Cancel",
            'Asks the Root to close, with `reason: "activate"` and its `value` as the `returnValue`',
          ],
          [
            "Action",
            "Runs its `action`, and then asks the Root to close. With an `action`, a click before hydration does nothing",
          ],
          [
            "Modes",
            "As for a Dialog: JS-free without open-state props on the Root, library mode with any of them",
          ],
        ]}
      />
      <h4 id="escape">Why Escape closes it</h4>
      <p>
        The WAI-ARIA alert dialog pattern keeps Escape, and keyboard and screen reader users rely on
        it. The library could not block it reliably either: Safari has no{" "}
        <code>{'closedby="none"'}</code>, and a page can cancel a close request only once per user
        activation.
      </p>
      <p>
        So write the dialog in such a way that a dismissal is a valid answer. Escape means Cancel,
        and the destructive step happens only in the <code>action</code> of the Action.
      </p>
      <p>
        If a dialog must not go away, such as "your session has expired", control it. If you keep{" "}
        <code>open</code> after <code>onOpenChange(false)</code>, the dialog is shown again at once.
      </p>
      <h4 id="where-the-work-goes">Where the confirmed work goes</h4>
      <p>
        Put it in the <code>action</code> of the Action, not in <code>openChangeAction</code>. The
        pending state is then on the button that the user pressed, a rejection keeps the dialog
        open, and no dismissal can be mistaken for consent.
      </p>
      <p>
        An action that catches its own error resolves, and the dialog then closes. To keep the
        dialog open, show the message and call{" "}
        <a href="/concepts/action-props#reject">
          <code>details.reject()</code>
        </a>
        , as in the example above. The focus stays on the Action, and no Error Boundary is involved.
        Give the message <code>{'role="alert"'}</code>, or move the focus to it, so that it is
        announced.
      </p>
      <p>
        For field errors, use the <a href="#forms">Form</a> with a <code>Form.Root</code>.
      </p>
      <p>
        You can also let the error reach an Error Boundary. Put the boundary around the{" "}
        <strong>Action only</strong>. A boundary that also contains the Cancel replaces it with the
        fallback, and Escape is then the only way out. A boundary above the Root removes the dialog.
      </p>
      <CodeBlock>{`<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
<ErrorBoundary fallback={<span>Could not delete.</span>}>
  <AlertDialog.Action action={() => deleteProject(id)}>Delete</AlertDialog.Action>
</ErrorBoundary>`}</CodeBlock>
      <Callout title="A pending confirmation can be dismissed">
        Dismissing a pending confirmation hides it; it does not abort it. Escape closes the dialog
        while the action runs, and the action finishes in the background.
        <ul>
          <li>
            <strong>
              Uncontrolled Root without an <code>openChangeAction</code>:
            </strong>{" "}
            a click on Cancel closes the dialog at once, as Escape does. It does not cancel the
            work. If the work fails later, no Error Boundary shows the error, because the Action is
            gone. The error goes to <code>reportError</code> only. To keep the user in the dialog,{" "}
            <a href="#cancel-while-pending">make the Cancel unavailable while the confirm runs</a>.
          </li>
          <li>
            <strong>
              Controlled Root, or one with an <code>openChangeAction</code>:
            </strong>{" "}
            a click on Cancel asks the Root to close, and React holds this until the running action
            has settled. The Cancel has <code>data-pending</code> until then.
          </li>
        </ul>
        Style a pending Cancel to show the click was taken:{" "}
        <code>{".cancel[data-pending] { opacity: 0.6; transition: opacity 0s 150ms; }"}</code>, or
        dim the whole dialog with <code>{".alert:has([data-pending])"}</code>. When the work can
        take more than a moment, disable Cancel while it runs with your own optimistic state: see{" "}
        <a href="#cancel-while-pending">Cancel unavailable while the confirm runs</a>.
      </Callout>
      <h4 id="focus-after-delete">Focus after a delete</h4>
      <p>
        When the dialog closes, the focus returns to the element that opened it. If that element is
        gone, it goes to the Trigger, and if the Trigger is gone too, to <code>{"<body>"}</code>.
      </p>
      <p>
        A confirmed delete often removes both. For example, the dialog was opened from a button in a
        row, and the action removes the row. A keyboard user then loses their place. The library
        cannot know the right element, so your app must move the focus:
      </p>
      <ul>
        <li>
          Move it to a neighbour of the removed row, or to the list, when the dialog has closed and
          the row is gone.
        </li>
        <li>
          Do not move it earlier. While a modal dialog is open, <code>focus()</code> on an element
          of the page does nothing. With an optimistic removal, the row disappears while the dialog
          is still open, so wait for the close.
        </li>
        <li>
          If the row is removed later than the close, because the save runs in the background, the
          user may already be somewhere else. Move the focus only if{" "}
          <code>document.activeElement === document.body</code>.
        </li>
      </ul>
      <p>
        The <a href="/components/context-menu#how-it-works">context menu</a> has the same rule for
        an item that removes its own row.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>AlertDialog.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Selects library mode. Pass `onOpenChange` too, because Escape closes the dialog without asking. Without it, a warning is logged in development.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description:
              "Initial open state in uncontrolled library mode. `defaultOpen={false}` selects library mode without an action.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, AlertDialogOpenChangeDetails>",
            description:
              "Requests only: the Trigger (`true`), a Cancel, an Action, a Form submit or settle, a foreign close command (`false`, with `details.returnValue` the part's `value`). Awaited; the dialog opens or closes when it resolves; a controlled parent that keeps `open` vetoes a close. Never called for Escape. Runs in the Root's transition; may be a Server Function; rejections reach the nearest Error Boundary above the Root. Selects library mode. " +
              ACTION_WAITS,
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, AlertDialogOpenChangeDetails>",
            description:
              'Called when the browser has closed the dialog: Escape, Android back, assistive technology, or a script. The arguments are `false`, `reason: "dismiss"` and the `returnValue`, which is `""` for Escape. Selects library mode. In controlled mode, set your state directly in it (`onOpenChange={setOpen}`). On a controlled Root without an `openChangeAction`, it also reports a close by a part, with `reason: "activate"` ([nothing waits](/concepts/action-props#urgent-open)).',
          },
          {
            name: "children",
            type: "ReactNode | ((state: AlertDialogRootState) => ReactNode)",
            description:
              "The parts. The function form receives the optimistic state and must not suspend.",
          },
        ]}
      />
      <PartFacts
        state={"`AlertDialogRootState` is `{ open, pending, modal }`. `modal` is always `true`."}
        owned={"none: the Root renders no element (no `ref`, `className` or `style`)."}
        note={"There is no `modal` prop: an alert dialog is always modal."}
      />

      <h4>
        <code>AlertDialog.Trigger</code>
      </h4>
      <p>
        The same as <code>Dialog.Trigger</code>. Its props are <code>disabled</code>,{" "}
        <code>render</code>, and <code>className</code>, <code>style</code> and{" "}
        <code>children</code>, which can be functions of <code>AlertDialogTriggerState</code>:{" "}
        <code>{"{ open, pending, disabled }"}</code>. See{" "}
        <a href="/components/dialog#props">Dialog.Trigger</a>.
      </p>

      <h4>
        <code>AlertDialog.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "initialFocus",
            type: "RefObject<HTMLElement | null> | string",
            default: "the first enabled Cancel",
            description:
              "The element to focus on open: a ref, or a selector that is resolved inside the dialog. No Cancel is then focused. For a long message, point it at the Title with `tabIndex={-1}`, so that a screen reader starts at the top.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              'In library mode, keeps the children in an `<Activity mode="hidden">` while the dialog is closed. Ignored in JS-free mode, where they are always mounted.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "In library mode, the class of the `<ViewTransition>` around the dialog. A string animates this dialog's own opens and the closes by a part, and its own [mount and unmount](/concepts/transitions#mount-unmount). Dismissals animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-dialog-open` and `fsui-dialog-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps("AlertDialogPopupState"),
          renderProp("dialog", "AlertDialogPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`AlertDialogPopupState` is `{ open, modal }`. `open` is the committed state. In JS-free mode it is always `false`, so style with `:open` instead."
        }
        owned={
          "`role`, `id`, `open`, `closedby` (never rendered), `data-modal`, `suppressHydrationWarning`. `aria-labelledby` and `aria-describedby` name the Title and the Description while they are mounted, merged with yours."
        }
        note={
          "`onCancel` and the other `<dialog>` props pass through. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups))."
        }
      />

      <h4>
        <code>AlertDialog.Cancel</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "string",
            default: '""',
            description:
              "Becomes `dialog.returnValue` and the `details.returnValue` of `openChangeAction(false)`. The default is the same as for Escape, so both mean that nothing was confirmed.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`. The initial focus then goes to the next enabled Cancel. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).",
          },
          {
            name: "action",
            type: "Action<[details: AlertDialogCancelActionDetails & Rejectable]>",
            description:
              "Rarely needed. As on `Dialog.Close`, it runs first, and then the dialog closes. If it rejects, the dialog stays open.",
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description: "As on `Dialog.Close`. No effect without an `action`.",
          },
          ...functionProps("AlertDialogCancelState"),
          renderProp("button", "AlertDialogCancelState"),
        ]}
      />
      <PartFacts
        state={
          "`AlertDialogCancelState` is `{ pending, disabled }`. In library mode, `pending` is `true` from the click until the dialog has closed, for example while the close waits for a confirm that is still running."
        }
        owned={"The same as for `Dialog.Close`. In JS-free mode, also `autoFocus`."}
        note={
          "In JS-free mode, the server HTML has `autofocus` on the Cancel, so the focus is right before hydration."
        }
      />

      <h4>
        <code>AlertDialog.Action</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "Action<[details: AlertDialogActionDetails & Rejectable]>",
            description: (
              <>
                The confirmed work. Runs in this button's own transition (<code>data-pending</code>{" "}
                on it), then closes the dialog with <code>value</code> as <code>returnValue</code>:
                in library mode through the Root (<code>openChangeAction(false)</code> awaited, view
                transition if set), in JS-free mode with <code>close(value)</code>. A rejection
                reaches the nearest Error Boundary above the button and leaves the dialog open;{" "}
                <code>details.reject()</code> leaves it open with no boundary. With{" "}
                <code>action</code> the button renders no <code>commandfor</code> /{" "}
                <code>command</code>, so a click before hydration does nothing instead of closing
                the dialog as if the work had been done. Without <code>action</code> it only closes
                the dialog (a native <code>request-close</code> invoker in JS-free mode).{" "}
                <code>details.returnValue</code> is the <code>value</code>.
              </>
            ),
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description:
              'What a second click does while the action runs. With `"ignore"`, nothing: the click is cancelled, and the button has `aria-disabled="true"`. With `"run"`, the action runs again, and the dialog closes when the last run has settled, if the latest run resolved.',
          },
          {
            name: "value",
            type: "string",
            default: '""',
            description: "Becomes `dialog.returnValue` and `details.returnValue`.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`: the action never runs and the dialog does not close. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps(
            "AlertDialogActionState",
            'Content, or a function of the state: `{({ pending }) => pending ? "Deleting…" : "Delete"}`.',
          ),
          renderProp("button", "AlertDialogActionState"),
        ]}
      />
      <PartFacts
        state={"`AlertDialogActionState` is `{ pending, disabled }`."}
        owned={
          "`type` (on a `<button>` only), `disabled`, `aria-disabled`, `commandfor` and `command` (none with `action`), `value`, `onClick` (library mode, or with `action`), `data-pending`, `data-disabled`. Owned and never written: `popoverTarget`, `popoverTargetAction`."
        }
        note={
          '`data-pending` lasts until the dialog has closed. `type="submit"` is not supported. Inside an `AlertDialog.Form`, confirm with a plain submit button.'
        }
      />

      <h4>
        <code>AlertDialog.Form</code>, <code>AlertDialog.Title</code>,{" "}
        <code>AlertDialog.Description</code>
      </h4>
      <p>
        The same as <code>Dialog.Form</code>, <code>Dialog.Title</code> and{" "}
        <code>Dialog.Description</code>. <code>AlertDialogFormState</code> is{" "}
        <code>{"{ pending }"}</code>, and the Title and the Description receive the Popup's state.
        See <a href="/components/dialog#props">the Dialog props</a>.
      </p>

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:open`, `:modal`, `::backdrop`", "Popup", "As on a Dialog."],
          ['`[role="alertdialog"]`', "Popup", "Always."],
          ["`data-modal`", "Popup", "Always present."],
          [
            "`data-open`",
            "Trigger",
            "As on a Dialog: the optimistic open state in library mode, and whether the dialog is open in JS-free mode.",
          ],
          ["`data-pending`", "Trigger", "Library mode: as on a Dialog."],
          [
            "`data-pending`",
            "Cancel, Action",
            "From the click until the dialog has closed. This includes the part's `action` and, in library mode, the Root's `openChangeAction`.",
          ],
          [
            "`aria-disabled`",
            "Cancel, Action",
            '`"true"` while the part\'s `action` is pending, unless `whilePending="run"`.',
          ],
          ["`data-disabled`", "Trigger, Cancel, Action", "The `disabled` prop."],
        ]}
      />
      <p>
        One stylesheet styles a Dialog and an AlertDialog: the hooks and the transition types are
        the same. To tell them apart in CSS, select <code>[role="alertdialog"]</code>.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour", "Who"]}
        rows={[
          [
            "Enter / Space",
            "Trigger",
            "Opens; focus moves to the Cancel.",
            "the browser (JS-free) or the Trigger",
          ],
          [
            "Tab / Shift+Tab",
            "Popup",
            "Cycles through the dialog; the page is inert.",
            "the browser",
          ],
          [
            "Escape",
            "Popup",
            'Closes, and returns the focus to the element that opened it. `onOpenChange(false, { reason: "dismiss" })` is called.',
            "the browser",
          ],
          ["Enter / Space", "Cancel", "Closes.", "the browser (JS-free) or the Cancel"],
          [
            "Enter / Space",
            "Action",
            "Runs the `action`, and then closes. Ignored while the action is pending, by default.",
            "the Action",
          ],
        ]}
      />
      <ul>
        <li>
          The Popup has <code>{'role="alertdialog"'}</code>. The Title names it, and the Description
          describes it. The Trigger is a plain button, with no <code>aria-expanded</code> and no{" "}
          <code>aria-haspopup</code>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "The same as for a Dialog. An open has `fsui-dialog` and `fsui-dialog-open`, and a close by a part has `fsui-dialog` and `fsui-dialog-close`. A dismissal has none. To tell an alert dialog from a dialog in a map, call `addTransitionType` with your own type in `openChangeAction`. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The Action is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger). It has `data-pending` from the click until the dialog has closed, and is `aria-disabled` while it ignores a second click. In library mode, the Trigger is pending too while the Root closes.\n\nThe Cancel stays active while the Action is pending."
        }
      >
        <h4>What happens on a confirm in library mode</h4>
        <ol>
          <li>
            The user clicks Delete. The button gets <code>data-pending</code> and{" "}
            <code>{'aria-disabled="true"'}</code>, and your action runs. A second click is ignored.
          </li>
          <li>
            If the action resolves, <code>openChangeAction(false)</code> runs with{" "}
            <code>{'reason: "activate"'}</code>. The dialog then closes, and the focus returns to
            the Trigger. If the action updated something that suspends, the dialog stays open until
            that content is ready.
          </li>
          <li>
            If it rejects, the dialog stays open, the focus stays on the button, and the error
            reaches the nearest Error Boundary above the Action.
          </li>
          <li>
            If it catches its error and calls <code>details.reject()</code>, the dialog stays open
            too, but no Error Boundary is involved. You render the message.
          </li>
        </ol>
        <h4 id="cancel-while-pending">Cancel unavailable while the confirm runs</h4>
        <CodeBlock>{`const [deleting, setDeleting] = useOptimistic(false);

<AlertDialog.Cancel disabled={deleting}>Cancel</AlertDialog.Cancel>
<AlertDialog.Action
  action={async () => {
    setDeleting(true);            // optimistic: reverts by itself when the action settles
    await deleteProject(project.id);
  }}
>
  Delete
</AlertDialog.Action>`}</CodeBlock>
        <p>Escape still closes the dialog.</p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "As for a Dialog, an open waits for content that suspends. If you put a `<Suspense>` inside the Popup, keep the buttons outside it. Otherwise the dialog opens on the fallback without a Cancel, and the focus does not move when the Cancel arrives."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'In JS-free mode, the browser owns the open state. In library mode, the parts ask for a change through `openChangeAction`, and Escape is a fact that `onOpenChange` reports.\n\nCancel and Escape both mean "no", but reach you through different props. To hear every "no", pass the same function to both.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "In JS-free mode, everything works, even from a Server Component, except an Action with an `action`. That button does nothing until hydration. Use an `AlertDialog.Form` with a Server Function instead. In library mode, the content is not in the server HTML."
        }
      >
        <Example file="AlertDialogServerConfirm.tsx" css="dialog.css">
          <AlertDialogServerConfirm />
        </Example>
        <p>
          This confirmation is a Server Component. This site is static, so the form only closes the
          dialog. With a server, pass a Server Function:
        </p>
        <CodeBlock>{`// A Server Component; deleteProject is a Server Function ("use server").
<AlertDialog.Root>
  <AlertDialog.Trigger>Delete project</AlertDialog.Trigger>
  <AlertDialog.Popup>
    <AlertDialog.Title>Delete "{project.name}"?</AlertDialog.Title>
    <AlertDialog.Description>This cannot be undone.</AlertDialog.Description>
    <AlertDialog.Form action={deleteProject}>
      <input type="hidden" name="id" value={project.id} />
      <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
      <button type="submit">Delete</button>
    </AlertDialog.Form>
  </AlertDialog.Popup>
</AlertDialog.Root>`}</CodeBlock>
        <Table
          head={["", "`AlertDialog.Form action` + submit button", "`AlertDialog.Action action`"]}
          rows={[
            [
              "Before hydration",
              "the form posts to the Server Function, and the page is rendered again",
              "the button does nothing",
            ],
            [
              "After hydration",
              "React runs the action, and then the dialog closes",
              "the action runs in the button's transition, then the close",
            ],
            [
              "Pending",
              "`useFormStatus()` in the submit button, `AlertDialogFormState.pending`",
              "`data-pending` / `state.pending` on the Action",
            ],
            [
              "Rejection",
              "the nearest Error Boundary; the dialog stays open if that boundary is inside it",
              "the nearest Error Boundary; the dialog stays open if that boundary is inside it",
            ],
            ["Arguments", "`FormData` (hidden inputs)", "a closure"],
          ]}
        />
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <p>
        <code>AlertDialog.Form</code> is a <code>Dialog.Form</code>. With a function{" "}
        <code>action</code>, it closes the dialog when the action has resolved. Rendered as a{" "}
        <code>Form.Root</code>, it also stays open for a result with field errors: see{" "}
        <a href="/components/dialog#forms">Dialog: Forms</a>.
      </p>
      <p>
        Confirm with a plain <code>{'<button type="submit">'}</code> inside it, not with an{" "}
        <code>AlertDialog.Action</code>.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4>Controlled, opened from a menu</h4>
      <p>
        Open the dialog from a click handler on the item's <code>render</code> element, and give the
        item no <code>action</code>. The handler is an{" "}
        <a href="/concepts/action-props#urgent-update">urgent update</a>, so the dialog opens at
        once. State that you set in an item's <code>action</code> waits for every pending action in
        the app (
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          Pending actions hold other transitions
        </a>
        ). See also the <a href="/components/menu#open-from-item">Menu recipe</a>.
      </p>
      <CodeBlock>{`const [confirming, setConfirming] = useState(false);

<Menu.Item render={<button onClick={() => setConfirming(true)} />}>Delete…</Menu.Item>

{/* The handler alone: Cancel, the Action's close and Escape all close at once. */}
<AlertDialog.Root open={confirming} onOpenChange={setConfirming}>
  <AlertDialog.Popup>
    <AlertDialog.Title>Delete 3 files?</AlertDialog.Title>
    <AlertDialog.Description>They are moved to the trash.</AlertDialog.Description>
    <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
    <AlertDialog.Action action={moveToTrash}>Move to trash</AlertDialog.Action>
  </AlertDialog.Popup>
</AlertDialog.Root>`}</CodeBlock>
      <p>
        The focus moves to the Cancel, and when the dialog closes, it returns to the Trigger of the
        menu.
      </p>
      <p>
        The close waits for nothing either, because the Root has <code>open</code> and{" "}
        <code>onOpenChange</code> but no <code>openChangeAction</code>. The Cancel, and the Action
        when its <code>action</code> has resolved, close the dialog at once and call{" "}
        <code>{'onOpenChange(false, { reason: "activate", returnValue })'}</code>. This has four
        consequences:
      </p>
      <ul>
        <li>
          You cannot refuse the close. If you keep <code>open</code>, the dialog closes and opens
          again.
        </li>
        <li>
          The close animates with your CSS exit, not the Popup&apos;s <code>transition</code>.
        </li>
        <li>
          A Cancel during the Action's <code>action</code> closes the dialog, but the work goes on.
          A later failure goes to <code>reportError</code> only. If the user must stay, make the
          Cancel unavailable while the work runs.
        </li>
        <li>
          An <code>AlertDialog.Trigger</code> does nothing, and logs a warning in development.
        </li>
      </ul>
      <p>
        If you add <code>{"openChangeAction={setConfirming}"}</code>, you can refuse a Cancel. It
        then also waits for every action that is pending in the app.
      </p>
      <h4>Confirm before closing an editor</h4>
      <p>
        Write the nested confirm of the <a href="/components/dialog#recipes">Dialog recipes</a> with
        an inner <code>AlertDialog.Root</code>. "Keep editing" is its Cancel, and "Discard" its
        Action. Keep the inner Root in JS-free mode, so that it opens at once.
      </p>
      <h4>One place for every outcome</h4>
      <CodeBlock>{`<AlertDialog.Root
  open={open}
  openChangeAction={async (next, { returnValue }) => {
    if (!next && returnValue === "discard") await discardDraft();
    startTransition(() => setOpen(next));
  }}
  onOpenChange={setOpen}
>
  …
  <AlertDialog.Cancel>Keep editing</AlertDialog.Cancel>
  <AlertDialog.Action value="discard">Discard</AlertDialog.Action>`}</CodeBlock>
      <p>
        Here the Trigger shows the pending state, not the Action. A rejection goes to the boundary
        above the Root, which removes the dialog. In most cases, the <code>action</code> of the
        Action is the better place.
      </p>
    </DocPage>
  );
}
