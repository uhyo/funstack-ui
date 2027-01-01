import { CodeBlock } from "../components/CodeBlock.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ExclusiveActionsConfirm } from "../examples/ExclusiveActionsConfirm.js";
import { ExclusiveActionsReview } from "../examples/ExclusiveActionsReview.js";

export function ExclusiveActionsPage() {
  return (
    <DocPage
      title="ExclusiveActions"
      description="Buttons that must not run together, such as Approve and Reject: while the action of one runs, the others are disabled and keep the focus."
    >
      <p className="page-intro">
        <code>ExclusiveActions</code> is for buttons that must not run together, such as Approve and
        Reject. While the action of one button runs, the others are disabled.
      </p>
      <p>
        A <a href="/components/button">Button</a> alone ignores only its own second click. Without{" "}
        <code>ExclusiveActions</code>, a user can click Approve and then Reject, and the slower
        request decides the result.
      </p>

      <Example file="ExclusiveActionsReview.tsx" css="button.css">
        <ExclusiveActionsReview />
      </Example>
      <p>
        Click Approve and then Reject at once: only Approve runs. Reject can be used again when the
        request has finished.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Button } from "@funstack/ui/button";
import { ExclusiveActions } from "@funstack/ui/exclusive-actions";

<ExclusiveActions>                                    {/* renders no element */}
  <Button action={() => approve(id)}>Approve</Button>
  <Button action={() => reject(id)}>Reject</Button>
</ExclusiveActions>`}</CodeBlock>
      <p>
        Put it around the buttons of one record. The buttons need no prop, and can be at any depth,
        among any other content.
      </p>
      <p>
        If the buttons are in a dialog, a popover or a menu, put it around the Root and not inside
        the Popup. The content of a Popup can unmount when it closes, and an{" "}
        <code>ExclusiveActions</code> that unmounts forgets which action is running. After the user
        closes and opens the dialog again, a second action could then run beside the first.
      </p>
      <CodeBlock>{`<ExclusiveActions>
  <AlertDialog.Root>
    <AlertDialog.Trigger>Leave…</AlertDialog.Trigger>
    <AlertDialog.Popup>
      …
      <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
      <AlertDialog.Action action={deleteDraft}>Delete</AlertDialog.Action>
      <AlertDialog.Action action={saveDraft}>Save</AlertDialog.Action>
    </AlertDialog.Popup>
  </AlertDialog.Root>
</ExclusiveActions>`}</CodeBlock>

      <h3 id="members">Which buttons belong to it</h3>
      <p>
        Every button below it that has an async <code>action</code> and ignores its own second click
        belongs to it. These are the parts:
      </p>
      <ul>
        <li>
          <a href="/components/button">Button</a>.
        </li>
        <li>
          The <code>Close</code> part of a <a href="/components/dialog">Dialog</a>, a{" "}
          <a href="/components/drawer">Drawer</a> and a <a href="/components/popover">Popover</a>.
        </li>
        <li>
          <code>AlertDialog.Action</code> and <code>AlertDialog.Cancel</code>.
        </li>
        <li>
          <a href="/components/menu">Menu.Item</a>.
        </li>
        <li>
          <a href="/components/toast">Toast.Action</a>, if the Toast.Viewport is inside.
        </li>
      </ul>
      <p>These do not belong to it, so they never wait and disable nothing:</p>
      <ul>
        <li>
          A button without an <code>action</code>. For example, a Cancel button still closes its
          dialog while the action of another button runs.
        </li>
        <li>
          A button with <code>{'whilePending="run"'}</code>.
        </li>
        <li>
          A Button with <code>formAction</code>, and a <code>Form.Root</code>.
        </li>
        <li>
          A control that changes a value, such as a Switch or a Select. Its changes{" "}
          <a href="/concepts/action-props#overlapping-actions">wait their turn</a>. To disable it,
          use the <a href="#other-content">function form of children</a>.
        </li>
      </ul>
      <p>
        A synchronous action disables nothing, because there is nothing to wait for. It still does
        not run while another button's action is running.
      </p>
      <p>
        If one <code>ExclusiveActions</code> is inside another, a button belongs only to the nearest
        one.
      </p>

      <h3 id="props">Props</h3>
      <PropsTable
        rows={[
          {
            name: "children",
            type: "ReactNode | ((state: ExclusiveActionsState) => ReactNode)",
            description:
              "The buttons and any other content. The function form receives `{ pending }`, for content that is [not disabled by itself](#other-content).",
          },
        ]}
      />
      <PartFacts
        state={
          "`ExclusiveActionsState` is `{ pending }`. `pending` is `true` while a button that belongs to it runs."
        }
        owned={
          "none: ExclusiveActions renders no element (no `ref`, `className` or `style`). The attributes are on the buttons."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "The button that runs",
            "Its own action is running, as without a group.",
          ],
          [
            "`data-disabled`",
            "The other buttons",
            "Another button runs. `state.disabled` is `true` too, so your style for a disabled button applies.",
          ],
          [
            "`aria-disabled`",
            "All of them",
            '`"true"` while a click is ignored. To tell them apart, style `data-pending` and `data-disabled`.',
          ],
        ]}
      />

      <p>
        The disabled style shows at once, without a delay. If an async action is very fast, the
        other buttons flash. To avoid that, give the style a short <code>transition-delay</code> in
        your CSS.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>
        The other buttons stay focusable, as with <code>focusableWhenDisabled</code>. They get{" "}
        <code>{'aria-disabled="true"'}</code> and not native <code>disabled</code>, so neither the
        focus nor the Tab order changes during a save. A Tooltip on such a button still opens.
      </p>
      <p>
        A click, Enter or Space on a disabled button does nothing and runs no <code>onClick</code>.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={"None of its own. Each button adds its own type, as without a group."}
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The other buttons are disabled from the click until the promise of the action has settled, whether it succeeds or fails. If the button closes a dialog or a popover after its action, they stay disabled until that close has finished.\n\nAnother pending action outside the group does not make this longer. If the button that runs is unmounted, the others wait for its promise, and can then be used again."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "New content that suspends does not keep the other buttons disabled. Only the promise of the action counts."
        }
      />

      <BehaviourSection id="browser-owned-state" summary={"None."} />

      <BehaviourSection
        id="before-hydration"
        summary={
          "Nothing is disabled, because no action runs before hydration. A Server Component can render `ExclusiveActions`, but it cannot pass a function as `children`."
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4 id="other-content">Disable other content too</h4>
      <p>
        Use the function form of <code>children</code> for content that does not belong to the
        group, such as a Select:
      </p>
      <CodeBlock>{`<ExclusiveActions>
  {({ pending }) => (
    <>
      <Select.Root disabled={pending} name="reviewer">…</Select.Root>
      <Button action={() => approve(id)}>Approve</Button>
      <Button action={() => reject(id)}>Reject</Button>
    </>
  )}
</ExclusiveActions>`}</CodeBlock>
      <h4 id="confirm">Ask for a confirmation</h4>
      <p>
        Ask before the action, and not inside it. Make the button the Trigger of an{" "}
        <a href="/components/alert-dialog">AlertDialog</a>, and give the work to{" "}
        <code>AlertDialog.Action</code>. One <code>ExclusiveActions</code> around everything is then
        enough:
      </p>
      <CodeBlock>{`<ExclusiveActions>
  <Button action={() => archive(id)}>Archive</Button>
  <AlertDialog.Root>
    <AlertDialog.Trigger>Delete…</AlertDialog.Trigger>
    <AlertDialog.Popup>
      <AlertDialog.Title>Delete the record?</AlertDialog.Title>
      <AlertDialog.Description>This cannot be undone.</AlertDialog.Description>
      <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
      <AlertDialog.Action action={() => deleteRecord(id)}>Delete</AlertDialog.Action>
    </AlertDialog.Popup>
  </AlertDialog.Root>
</ExclusiveActions>`}</CodeBlock>
      <p>
        The user can open the dialog while Archive runs, but its Delete button is disabled until
        Archive has finished.
      </p>
      <h4 id="confirm-in-action">An action that must ask in the middle</h4>
      <p>
        Some actions know only after a request whether they must ask. Such an action opens the
        dialog itself and waits for the answer.
      </p>
      <p>
        Put an <code>ExclusiveActions</code> of its own around that dialog. Otherwise the running
        action disables the confirm button that it waits for: Cancel works, and Confirm does
        nothing. In development, a press on that button logs a message.
      </p>
      <Example file="ExclusiveActionsConfirm.tsx" css="dialog.css">
        <ExclusiveActionsConfirm />
      </Example>
      <p>
        The flag that opens the dialog comes from <code>useOptimistic</code>. With{" "}
        <code>useState</code>, the dialog would never open: the update waits for the action to end,
        and the action waits for the dialog. You can call <code>askUser</code> before or after an{" "}
        <code>await</code>.
      </p>
      <p>
        Do this only for a dialog that the action waits for. For example, a "Reject…" dialog that
        asks for a reason must stay in the group of Approve. With a group of its own, both could
        run.
      </p>
      <h4 id="no-common-parent">Buttons without a common parent</h4>
      <p>
        Sometimes you cannot wrap only the buttons that exclude each other, for example if one is in
        the page header and one is in a table row. An <code>ExclusiveActions</code> around the page
        would then disable every other button too. Share a flag from <code>useOptimistic</code>{" "}
        instead:
      </p>
      <CodeBlock>{`// In a component above both buttons. Pass busy and setBusy down.
const [busy, setBusy] = useOptimistic(false);

// In the header
<Button
  disabled={busy}
  focusableWhenDisabled
  action={async () => {
    setBusy(true);
    await approve(id);
  }}
>
  Approve
</Button>

// In the row
<Button
  disabled={busy}
  focusableWhenDisabled
  action={async () => {
    setBusy(true);
    await reject(id);
  }}
>
  Reject
</Button>`}</CodeBlock>
      <p>
        The flag has a limit: it can last too long. React resets an optimistic value only when no
        action is pending, so the buttons stay disabled until every other save on the page has
        finished.
      </p>
      <p>
        Do not use <code>useState</code> for the flag. An update in an action shows only when the
        action has finished, so the other button would stay enabled.
      </p>
    </DocPage>
  );
}
