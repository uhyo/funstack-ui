import { CodeBlock } from "../components/CodeBlock.js";
import { Example, ExampleSource } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ToastArchive } from "../examples/ToastArchive.js";
import { ToastUndoWindow } from "../examples/ToastUndoWindow.js";
import { ToastUrgent } from "../examples/ToastUrgent.js";
import { functionProps, renderProp } from "./shared-props.js";

export function ToastPage() {
  return (
    <DocPage
      title="Toast"
      description="Notifications fed by a toast() function and rendered by your own Viewport: an urgent queue that shows while the action it reports on is still pending, promise toasts, an Undo action prop, an onClose handler for the Undo window, ariaNotify announcements, and a region that stays interactive above modal dialogs."
    >
      <p className="page-intro">
        A toast is a short message about something that has happened elsewhere. You show one by
        calling <code>toast()</code> from anywhere on the client, such as from an action. A{" "}
        <code>Toast.Viewport</code>, which you render once, shows the toasts in your own markup.
      </p>
      <p>
        A toast can follow a promise, and can have an action such as Undo. It shows at once, even
        while an async action is pending in your app.
      </p>

      <Example file="ToastArchive.tsx" css="toast.css">
        <ToastArchive />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Toast, toast } from "@funstack/ui/toast";

// Once, near the root of the app (from a Client Component: children is a function).
<Toast.Viewport>                          {/* section[popover=manual][aria-label="Notifications (F8)"] */}
  {({ toasts }) =>
    toasts.map((t) => (
      <Toast.Root key={t.id} toast={t}>   {/* div[role=dialog|alertdialog][tabindex=0] */}
        <Toast.Title />                   {/* div: t.title */}
        <Toast.Description />             {/* p: t.description, nothing when absent */}
        <Toast.Action />                  {/* button: t.action, nothing when absent */}
        <Toast.Close aria-label="Close">×</Toast.Close>
      </Toast.Root>
    ))
  }
</Toast.Viewport>

// Anywhere on the client:
toast({ title: "Link copied" });`}</CodeBlock>
      <p>
        This is the Viewport of this site. It shows the toasts of every example, and the{" "}
        <a href="/concepts/action-errors">ActionErrorProvider</a> around it reports failed actions:
      </p>
      <ExampleSource file="AppRoot.tsx" />
      <ul>
        <li>
          <strong>There is no Provider.</strong> <code>toast()</code> uses a default queue, and a
          Viewport shows it. A second Viewport for the same queue shows nothing, and logs a warning.
          For a separate queue, for example in a second React root or in a test, use{" "}
          <code>createToastManager()</code> with <code>{"<Toast.Viewport manager={m}>"}</code>.
        </li>
        <li>
          <strong>
            Each toast is a focusable <code>dialog</code>
          </strong>{" "}
          that its Title names and its Description describes. With <code>{'priority: "high"'}</code>
          , it is an <code>alertdialog</code>.
        </li>
        <li>
          <strong>The toasts appear where you render the Viewport.</strong> The exception is an open
          modal dialog: the library moves them into it, so that the user can still reach them.
        </li>
        <li>
          <strong>
            The Title is a <code>{"<div>"}</code>, not a heading
          </strong>
          , so toasts do not appear in the list of headings of a screen reader.
        </li>
        <li>
          <strong>A toast can be created before the Viewport mounts.</strong> It shows when the
          Viewport does. If the Viewport unmounts, its toasts wait for the next one.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>The queue</h4>
      <p>
        A toast shows at once, even if you call <code>toast()</code> in a transition or in an
        action. Other updates in an action wait until the action has settled. A toast that reports
        on the action must not wait.
      </p>
      <Example file="ToastUrgent.tsx">
        <ToastUrgent />
      </Example>
      <p>
        The Viewport shows up to <code>limit</code> toasts, 3 by default. The others wait in order,
        and <code>state.queued</code> counts them. No toast is dropped. To replace a toast instead
        of adding one, call <code>toast()</code> with the same <code>id</code>.
      </p>
      <p>
        Errors do not wait behind other toasts. A toast with <code>{'type: "error"'}</code> or{" "}
        <code>{'priority: "high"'}</code> shows at once, next to the visible ones. This is also true
        for a waiting toast that becomes one, for example when the promise of{" "}
        <code>toast.promise</code> rejects. The Viewport shows up to <code>limit</code> of these
        toasts in addition to the others.
      </p>
      <p>
        So leave room for twice the <code>limit</code>. On a phone, give the Viewport a maximum
        height and let it scroll, as in <code>toast.css</code> above. The newest toast stays in
        view, and a toast that gets the focus scrolls into view.
      </p>

      <h4>Promise toasts</h4>
      <p>
        <code>{"toast.promise(promise, { pending, success, error })"}</code> shows the{" "}
        <code>pending</code> toast at once, with <code>data-pending</code> and no timer. When the
        promise settles, the same toast shows <code>success</code> or <code>error</code>. Each of
        them is an object of options, or a function that receives the value or the reason.
      </p>
      <p>
        It also returns a promise, which settles at the same time. So with{" "}
        <code>{"action={() => toast.promise(save(), …)}"}</code>, the button is pending as long as
        the save:
      </p>
      <Table
        head={["The promise", "Toast", "Returned promise"]}
        rows={[
          ["fulfils, `success` given", "replaced by `success`", "resolves with the value"],
          ["fulfils, no `success`", 'dismissed (`reason: "dismiss"`)', "resolves with the value"],
          [
            "rejects, `error` given",
            "replaced by `error`",
            "**resolves** with `undefined`: the toast is the handler",
          ],
          [
            "rejects, no `error`",
            "dismissed",
            "rejects with the reason. In an action, it goes to the `ActionErrorProvider`",
          ],
          [
            "a `success` / `error` function throws",
            "dismissed (never left pending)",
            "rejects with what the function threw",
          ],
        ]}
      />

      <h4>Undo and onClose</h4>
      <p>
        <code>Toast.Action</code> is a button in the toast, such as Undo. While its action runs, the
        button and the toast have <code>data-pending</code>, and the timer of the toast is paused. A
        second click does nothing. When the action resolves, the toast closes.
      </p>
      <p>
        With <code>{"closeOnActivate={false}"}</code>, the toast stays when the action has resolved,
        and the button can be used again.
      </p>
      <p>
        If the action rejects, the toast stays with its button, so the user can try again. The error
        goes to the <code>ActionErrorProvider</code>, also if the toast has been closed in the
        meantime.
      </p>
      <p>
        To show the failure in the toast itself, catch the error and update the toast. Then call{" "}
        <a href="/concepts/action-errors#reject">
          <code>details.reject()</code>
        </a>
        , because an action that resolves closes the toast:
      </p>
      <CodeBlock>{`toast({
  title: "Archived",
  action: {
    label: "Undo",
    action: async (details) => {
      try {
        await unarchive(itemId);
      } catch (e) {
        toast.update(details.id, { title: "Could not undo", description: String(e), priority: "high" });
        details.reject(); // keep the toast: a resolved action would close it
      }
    },
  },
});`}</CodeBlock>
      <p>
        <code>onClose</code> is called once, when the toast closes. Its <code>reason</code> is{" "}
        <code>{'"activate"'}</code> if the Action has run, <code>{'"timeout"'}</code> if the time is
        up, and <code>{'"dismiss"'}</code> for everything else, such as Escape or{" "}
        <code>toast.dismiss()</code>. With it, you can do something later unless the user presses
        Undo:
      </p>
      <Example file="ToastUndoWindow.tsx">
        <ToastUndoWindow />
      </Example>
      <p>
        <code>onClose</code> is a{" "}
        <a href="/concepts/action-details#on-handler">handler, not an action</a>. It is not awaited,
        and may be a Server Function. If it rejects, the error goes to <code>reportError</code>. To
        show a failure to the user, catch it yourself:
      </p>
      <CodeBlock>{`toast({
  title: "Message deleted",
  duration: 8000,
  action: { label: "Undo", action: () => restoreToList(id) },
  onClose: async ({ reason }) => {
    if (reason === "activate") return;
    try {
      await deleteForReal(id);
    } catch {
      restoreToList(id);
      toast({ title: "Could not delete the message", priority: "high" });
    }
  },
});`}</CodeBlock>
      <p>
        The <a href="/concepts/event-log">event log</a> does not cover toasts. To log them, log a
        new toast where you call <code>toast()</code>, and its end in <code>onClose</code>.
      </p>
      <p>
        An Undo toast waits in the queue like any other. If three "Card moved" toasts are visible,
        the user cannot see the Undo until one of them leaves. Its timer starts only when it shows.
        To keep less important toasts out of its way:
      </p>
      <ul>
        <li>
          Give repeated messages the same <code>id</code>, so that a new one replaces the visible
          one.
        </li>
        <li>
          Give them a short <code>duration</code>, or close them with <code>toast.dismiss(id)</code>{" "}
          before you show the Undo toast.
        </li>
        <li>
          Show <code>state.queued</code> in the Viewport ("+2 more"), so that the user knows that
          there are more.
        </li>
        <li>
          Raise <code>limit</code>.
        </li>
      </ul>

      <h4 id="clear-all">A button that clears all toasts</h4>
      <p>
        If your app can show many toasts, add a button that closes all of them. Without an id,{" "}
        <code>toast.dismiss()</code> also closes the toasts that wait in the queue:
      </p>
      <CodeBlock>{`<Toast.Viewport>
  {({ toasts, queued }) => (
    <>
      {toasts.map(renderToast)}
      {toasts.length + queued > 1 && (
        <button type="button" onClick={() => toast.dismiss()}>Clear all</button>
      )}
    </>
  )}
</Toast.Viewport>`}</CodeBlock>
      <p>
        Such a button is faster than <code>Toast.Close</code> for many toasts. When a toast closes,
        the next one can move to its place, and a double click must not close that one unread. So
        within 500 ms of a click on <code>Toast.Close</code>, a second click at the same place does
        nothing. The same holds for a <code>Toast.Action</code> that closed its toast, so that a
        double click on Undo does not undo two things. The keyboard has no such limit.
      </p>

      <h4>Timers</h4>
      <p>
        A toast's timer starts when the toast is visible, its content has rendered and it is not
        pending. When the time is up, the toast closes with <code>{'reason: "timeout"'}</code>.
      </p>
      <p>
        All timers pause while the pointer is over the toasts, the focus is in them, or the page is
        in the background. The Viewport then has <code>data-paused</code>. A toast with an action
        has no timer by default, so that a screen reader user has time to reach the button.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>toast(options)</code> and the manager
      </h4>
      <PropsTable
        rows={[
          {
            name: "toast(options)",
            type: "(options: ToastOptions) => string",
            description:
              "Shows a toast and returns its id. With the `id` of an existing toast, updates it. Also `toast.add`.",
          },
          {
            name: "toast.promise",
            type: "<T>(promise: PromiseLike<T>, options: ToastPromiseOptions<T>) => Promise<T | undefined>",
            description:
              "`{ pending, success?, error?, id? }`. `success` and `error` are options, or functions of the value or the reason. See the table above.",
          },
          {
            name: "toast.update",
            type: "(id: string, options: Partial<ToastOptions>) => void",
            description:
              "Changes a toast. `undefined` removes a field. Ignored for a closed toast. An unknown id logs a warning in development.",
          },
          {
            name: "toast.dismiss",
            type: "(id?: string) => void",
            description:
              'Closes one toast, or all of them without an id, with `reason: "dismiss"`.',
          },
          {
            name: "createToastManager",
            type: "() => ToastManager",
            description:
              "A separate queue with the same methods, for the `manager` prop of a `Toast.Viewport`.",
          },
        ]}
      />
      <p>
        <code>toast()</code> works on the client only. On the server it does nothing, and logs a
        warning in development. Return data from a Server Function, and call <code>toast()</code> on
        the client.
      </p>
      <h4>
        <code>ToastOptions</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "title",
            type: "ReactNode",
            description: "Rendered by `Toast.Title`, and announced.",
          },
          {
            name: "description",
            type: "ReactNode",
            description: "Rendered by `Toast.Description`, and announced.",
          },
          {
            name: "id",
            type: "string",
            default: "generated",
            description: "The `id` of an existing toast updates it.",
          },
          {
            name: "type",
            type: "string",
            description:
              'Any string, such as `"success"` or `"error"`. Rendered as `data-type` on the Root. An `"error"` does not wait behind other toasts.',
          },
          {
            name: "priority",
            type: '"normal" | "high"',
            default: '"normal"',
            description:
              'With `"high"`, a screen reader announces the toast with high priority, and its role is `alertdialog`. The toast does not wait behind other toasts.',
          },
          {
            name: "duration",
            type: "number | null",
            default: "Viewport duration; null with an action",
            description:
              "Milliseconds until the toast closes. `null` means never, which is the default for a toast with an `action`. If you set a time for such a toast, offer the action elsewhere too (WCAG 2.2.1).",
          },
          {
            name: "action",
            type: "{ label: ReactNode; action: Action<[details: ToastActionDetails & Rejectable]> }",
            description:
              "The label and the function of `Toast.Action`. `details.id` is the id of the toast, so the action can update or dismiss it.",
          },
          {
            name: "onClose",
            type: "UrgentHandler<ToastCloseDetails>",
            description:
              'A [handler](/concepts/action-details#on-handler) that is called once when the toast closes, and is not awaited. `details.reason` is `"activate"`, `"dismiss"` or `"timeout"`. It may return a promise or be a Server Function. A rejection goes to `reportError`. Not called when the Viewport unmounts.',
          },
          {
            name: "announce",
            type: "(toast: ToastItem) => string | null",
            description:
              "The text that a screen reader hears for this toast, or `null` for none. Wins over the `announce` of the Viewport.",
          },
          {
            name: "data",
            type: "unknown",
            description: "Anything that your own markup needs.",
          },
        ]}
      />
      <p>
        <code>state.toasts</code> contains <code>ToastItem</code>s. Each has the options, plus{" "}
        <code>id</code>, <code>pending</code> (its promise has not settled, or its Action runs) and{" "}
        <code>ending</code> (it is closed, but still animates out).
      </p>

      <h4>
        <code>Toast.Viewport</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "manager",
            type: "ToastManager",
            default: "toast",
            description: "The queue to render.",
          },
          {
            name: "limit",
            type: "number",
            default: "3",
            description:
              'The number of toasts that show at once. The others wait in order. Toasts with `type: "error"` or `priority: "high"` are counted separately, with the same limit.',
          },
          {
            name: "duration",
            type: "number | null",
            default: "5000",
            description: "The default `duration` of a toast without an `action`.",
          },
          {
            name: "hotkey",
            type: "string[] | null",
            default: '["F8"]',
            description:
              'The keys that focus the newest toast, as `event.code` values and modifiers (`"altKey"`, `"ctrlKey"`, `"metaKey"`, `"shiftKey"`). The name of the region mentions them ("Notifications (Alt+T)"). With `null`, there is no such key.',
          },
          {
            name: "announce",
            type: "(toast: ToastItem) => string | null",
            description:
              "Returns the text that a screen reader hears for a toast. Use it for translations. The default is the text of the Title and the Description.",
          },
          {
            name: "aria-label",
            type: "string",
            default: '"Notifications (F8)"',
            description: "The name of the region. Replaces the default, including the keys.",
          },
          ...functionProps(
            "ToastViewportState",
            "Usually a function that renders a `Toast.Root` for each item of `state.toasts`.",
          ),
          renderProp("section", "ToastViewportState"),
        ]}
      />
      <PartFacts
        state={
          "`ToastViewportState` is `{ toasts, queued, paused, empty }`. `toasts` starts with the oldest, and includes those that are animating out. `paused` is `true` while all timers are paused. `empty` means that no toast is shown."
        }
        owned={
          "`popover`, `aria-label` (yours wins), `data-paused`, `data-empty`, and the pointer and focus handlers."
        }
      />

      <h4>
        <code>Toast.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "toast",
            type: "ToastItem",
            description: "Required. An item of `state.toasts`. Use `toast.id` as the `key`.",
          },
          {
            name: "fallback",
            type: "ReactNode",
            default: "null",
            description:
              "Shown while the children of the Root suspend. The timer and the announcement wait for the content.",
          },
          ...functionProps("ToastRootState"),
          renderProp("div", "ToastRootState"),
        ]}
      />
      <PartFacts
        state={"`ToastRootState` is `{ toast, pending, ending, type, priority }`."}
        owned={
          "`role`, `tabIndex`, `inert`, `onKeyDown`, `data-type`, `data-priority`, `data-pending`, `data-ending`. `aria-labelledby` and `aria-describedby` name the Title and the Description while they are mounted, merged with yours."
        }
        note={
          "`Toast.Title` (a `div`) and `Toast.Description` (a `p`) receive the Root's state. Without `children`, they show `toast.title` and `toast.description`. A Description without content renders nothing."
        }
      />

      <h4>
        <code>Toast.Action</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "Action<[details: ToastActionDetails & Rejectable]>",
            default: "toast.action.action",
            description:
              "Runs on a click. Without it, the action of the toast runs. If the toast has none either, the part renders nothing.",
          },
          {
            name: "closeOnActivate",
            type: "boolean",
            default: "true",
            description:
              'Closes the toast when the action has resolved, with `reason: "activate"`.',
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description:
              'What a second click does while the promise of this part\'s action has not settled. With `"ignore"`, nothing: the click is cancelled, and the button has `aria-disabled="true"`. With `"run"`, the action runs again, and the toast closes when the last run has settled, if the latest run resolved. Set it on the part, because `toast({ action })` has no such option. See [A second click while pending](/concepts/pending-and-optimistic#second-click).',
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`: the action never runs. A link or a component `render` gets `aria-disabled="true"` instead. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps("ToastActionState", "Default: `toast.action.label`."),
          renderProp("button", "ToastActionState"),
        ]}
      />
      <PartFacts
        state={
          "`ToastActionState` is `{ pending, disabled, toast }`. `disabled` is the prop, or another button of its [ExclusiveActions](/components/exclusive-actions) runs."
        }
        owned={
          "`type` (on a `<button>` only), `disabled`, `onClick`, `aria-disabled`, `data-pending`, `data-disabled`."
        }
        note={
          "The button is never natively disabled while the action is pending, so it keeps the focus."
        }
      />

      <h4>
        <code>Toast.Close</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`: the toast does not close. A link or a component `render` gets `aria-disabled="true"` instead. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps("ToastCloseState"),
          renderProp("button", "ToastCloseState"),
        ]}
      />
      <PartFacts
        state={"`ToastCloseState` is `{ disabled, toast }`."}
        owned={"`type`, `disabled`, `aria-disabled`, `onClick`, `data-disabled`."}
        note={
          'Closes the toast with `reason: "dismiss"`. It needs a name, from its text or an `aria-label`. Without one, a warning is logged in development.'
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Root, Action",
            "The promise of the toast has not settled, or the action of its Action runs. Not set while its content suspends",
          ],
          [
            "`aria-disabled`",
            "Action, Close",
            "On an Action that ignores a second click, while it is pending. Also on either part when a link or a component `render` is `disabled`",
          ],
          [
            "`data-disabled`",
            "Action, Close",
            "The part's `disabled` prop. An Action is disabled too while another button of its [ExclusiveActions](/components/exclusive-actions) runs.",
          ],
          [
            "`data-ending`",
            "Root",
            "The toast is closed, and stays until its exit animation has ended",
          ],
          ["`data-type`", "Root", "The toast's `type`"],
          ["`data-priority`", "Root", 'The toast\'s `priority`: `"normal"` or `"high"`'],
          ["`data-paused`", "Viewport", "All timers are paused. Pause your progress bar with it"],
          ["`data-empty`", "Viewport", "No toasts rendered"],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          ["F8 (`hotkey`)", "anywhere", "Focuses the newest toast. Does nothing without toasts."],
          [
            "Tab / Shift+Tab",
            "Viewport",
            "Moves through the toasts and their buttons. The focus can leave.",
          ],
          [
            "ArrowDown / ArrowUp",
            "a toast",
            "Next or previous toast. A text field, a slider or another control that uses the arrow keys keeps them.",
          ],
          [
            "Escape",
            "a toast",
            "Closes the toast. If a handler calls `preventDefault()` on the Escape, it stays.",
          ],
          ["Enter / Space", "Action, Close", "Native button activation."],
        ]}
      />
      <ul>
        <li>
          <strong>Focus.</strong> If the focused toast closes, the focus moves to the next toast, or
          else to the previous one, or else back to where it was before.
        </li>
        <li>
          <strong>The key is F8, not F6</strong>, because browsers use F6 to move between the page
          and their own toolbars. You can change it with <code>hotkey</code>.
        </li>
        <li>
          <strong>One Escape closes one popup.</strong> A Tooltip, HoverCard, Menu, Popover or
          dialog that is open in the toast closes first, and the next Escape closes the toast. An
          open Tooltip or HoverCard elsewhere on the page also closes first.
        </li>
        <li>
          <strong>Announcements.</strong> A screen reader hears a toast when its content has
          rendered, and again when an update changes its text. Several toasts at once become one
          announcement. A toast in the queue is announced when it is added. A close is not
          announced. The library uses <code>document.ariaNotify()</code>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "None, and no part has a `transition` prop. A toast shows in an urgent update, which starts no view transition. Animate it with CSS (`@starting-style`, `[data-ending]`)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "There is no optimistic state. The Root has `data-pending` while the toast's promise has not settled or its Action runs. The Action is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger)."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={"The content of a toast may suspend. The Root shows its `fallback` meanwhile."}
      >
        <p>
          The content of a toast may suspend, as in <code>{"title: <UserName id={id} />"}</code>.
          Each Root has its own Suspense boundary, so the rest of the page is not affected. The Root
          shows its <code>fallback</code> prop meanwhile, which is nothing by default. The
          announcement and the timer wait until the content is ready.
        </p>
        <CodeBlock>{`<Toast.Root key={t.id} toast={t} fallback={<ToastSkeleton />}>
  <Toast.Title />
  <Toast.Description />
</Toast.Root>`}</CodeBlock>
        <p>
          Use <code>fallback</code>, not a <code>{"<Suspense>"}</code> of your own inside the Root.
          With your own boundary, the timer starts before the content is ready.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The toasts are in the top layer. The browser never closes them by itself: the library owns the queue."
        }
      >
        <h4>Top layer and modal dialogs</h4>
        <p>
          The region of the toasts is a <code>{'popover="manual"'}</code>. It does not close an open
          menu or popover, and a click outside does not close it.
        </p>
        <p>
          While a modal <a href="/components/dialog">Dialog</a> is open, the browser makes
          everything outside it inert. The library therefore moves the toasts into the dialog, and
          back when it closes. The toasts keep their state, but their enter animation plays again,
          and a focused toast loses the focus. The library does not detect a{" "}
          <code>{"<dialog>"}</code> that you open yourself.
        </p>
      </BehaviourSection>

      <BehaviourSection id="before-hydration" summary={"Toasts appear only after hydration."}>
        <p>
          Render <code>{"<Toast.Viewport>"}</code> in a Client Component, because its child is a
          function. A layout that is a Server Component can include that component. To show a toast
          after a Server Function, call <code>toast()</code> on the client with the data that it
          returned: in the action that called it, or in an effect on the result of{" "}
          <code>useActionState</code>.
        </p>
      </BehaviourSection>

      <h3 id="styling">Styling</h3>
      <p>
        Animate the enter with <code>@starting-style</code> and the exit with{" "}
        <code>[data-ending]</code>. The library removes a closed toast when its exit animation has
        ended.
      </p>
      <p>
        The region covers a part of the page, so give it <code>pointer-events: none</code>, and the
        toasts <code>pointer-events: auto</code>. To show the newest toast on top, use{" "}
        <code>flex-direction: column-reverse</code> and <code>:nth-last-child()</code>.
      </p>
      <p>
        While a modal Dialog, AlertDialog or Drawer is open, the toasts are inside it (
        <a href="#browser-owned-state">Top layer and modal dialogs</a>). They are still placed
        against the viewport, but they inherit the <code>font</code> and the <code>color</code> of
        the dialog, and match selectors such as <code>.dialog p</code>. Set the properties that they
        need on the toasts themselves.
      </p>
      <p>
        Toasts at the bottom of the screen can cover the buttons of a bottom drawer. To move them
        away:
      </p>
      <CodeBlock language="css">{`/* .toasts is your Viewport's className; Drawer.Popup has data-side. */
html:has(dialog[data-side="bottom"][open]) .toasts {
  inset-block: 1rem auto; /* top of the screen while a bottom drawer is open */
}`}</CodeBlock>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          Announcements need <code>ariaNotify</code> (Chrome 141, Firefox 150, Safari 27). In an
          older browser, nothing is announced.
        </li>
        <li>The user cannot swipe a toast away yet.</li>
      </ul>
    </DocPage>
  );
}
