import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { DialogConfirm } from "../examples/DialogConfirm.js";
import { DialogOrders } from "../examples/DialogOrders.js";
import { DialogProfile } from "../examples/DialogProfile.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function DialogPage() {
  return (
    <DocPage
      title="Dialog"
      description="A dialog built on <dialog> and Invoker Commands: JS-free when you need no state; a transition-driven open with a pending Trigger, Suspense-ready content, and library-owned closes with a ViewTransition exit in every engine when you do."
    >
      <p className="page-intro">
        A Dialog is a <code>{"<dialog>"}</code> that Invoker Commands or <code>showModal()</code>{" "}
        open. The browser supplies the top layer, the backdrop, the inert page, Escape, initial
        focus and focus return.
      </p>
      <p>
        The library adds what an asynchronous app needs. Opening is a transition, so a dialog whose
        content loads opens when the content is ready, and its Trigger shows{" "}
        <code>data-pending</code> until then. A close that one of the parts asks for waits for your
        action, and can animate with a view transition.
      </p>

      <Example file="DialogConfirm.tsx" css="dialog.css">
        <DialogConfirm />
      </Example>
      <p>
        For a confirmation, use <a href="/components/alert-dialog">AlertDialog</a>. It is a Dialog
        with <code>{'role="alertdialog"'}</code>, no light dismiss, the initial focus on Cancel, and
        a confirm button that runs an async action.
      </p>
      <p>
        This confirmation is a Server Component in JS-free mode. The browser runs every button, so
        it works before hydration and without JavaScript.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Dialog } from "@funstack/ui/dialog";

<Dialog.Root>                                   {/* no DOM: ids, mode, state */}
  <Dialog.Trigger>Edit profile</Dialog.Trigger> {/* button[commandfor][command=show-modal] */}
  <Dialog.Popup>                                {/* dialog */}
    <Dialog.Title>Edit profile</Dialog.Title>   {/* h2, wired to aria-labelledby */}
    <Dialog.Description>…</Dialog.Description>  {/* p, wired to aria-describedby */}
    <Dialog.Form action={saveProfile}>          {/* form: closes after the action settles */}
      <input name="name" />
      <Dialog.Close>Cancel</Dialog.Close>       {/* button[commandfor][command=request-close] */}
      <button type="submit">Save</button>
    </Dialog.Form>
  </Dialog.Popup>
</Dialog.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Root renders no DOM.</strong> The Trigger and the Popup need not be siblings. A
          Popup without a Trigger is fine if you control <code>open</code>. A Trigger without a
          Popup logs a warning in development. You can also open the dialog with your own{" "}
          <code>{"<button commandfor command>"}</code>, a{" "}
          <a href="/concepts/browser-owned-state#foreign-invoker">foreign invoker</a>.
        </li>
        <li>
          <strong>
            Popup is the <code>{"<dialog>"}</code> itself
          </strong>
          , so it has the <code>::backdrop</code>. There is no Portal, Backdrop or Positioner part,
          because the top layer makes them unnecessary.
        </li>
        <li>
          <strong>
            With <code>render</code>, keep the element type.
          </strong>{" "}
          The Popup must render a <code>{"<dialog>"}</code>, and the Form a <code>{"<form>"}</code>.
          The Trigger and the Close should render a <code>{"<button>"}</code>. Another element works
          there only when the part handles the click itself: the Trigger in library mode, and the
          Close with an <code>action</code>. A wrong element logs a warning in development.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="two-modes">Two modes</h4>
      <Table
        head={["", "JS-free mode", "Library mode"]}
        rows={[
          [
            "Selected when",
            "Root has none of `open`, `defaultOpen`, `openChangeAction`, `onOpenChange`",
            "Root has any of them",
          ],
          [
            "Open",
            'the browser runs `command="show-modal"`',
            "the Trigger dispatches in a transition, and the dialog opens in the commit that has the content",
          ],
          [
            "Close by a part (Close, Form, a foreign close command, controlled `open={false}`)",
            "the browser",
            "the part dispatches in a transition, and the dialog closes in the commit that ends it",
          ],
          [
            "Dismissal (Escape, Android back, a click outside)",
            "the browser",
            "the browser, at once. `onOpenChange(false)` is called in the same event. Nothing is pending, and there is no view transition",
          ],
          [
            "[Event log](/concepts/event-log#js-free) entries",
            "after hydration, a fact for each open and close by the browser",
            "requests for what a part asks, facts for dismissals",
          ],
          [
            "Popup content",
            "always mounted (in the server HTML)",
            "mounted while open; also while closed with `keepMounted`",
          ],
          [
            "Trigger `data-open`, `data-pending`",
            "not emitted; style `:open` on the dialog",
            "emitted (optimistic)",
          ],
          [
            "Before hydration",
            "everything works",
            "the dialog opens, and its content arrives at hydration (see below)",
          ],
          [
            "`transition` on Popup",
            "no effect (development warning)",
            "animates its own opens and the closes by a part",
          ],
        ]}
      />
      <p>
        In library mode, the library owns the open and{" "}
        <a href="/concepts/browser-owned-state#parts-close">a part's close</a>. A{" "}
        <a href="/concepts/browser-owned-state#dismissal">dismissal</a> belongs to the browser:
        Escape, Android back or a click outside. It is a fact, which <code>onOpenChange</code>{" "}
        reports (<a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a>).
      </p>
      <p>
        The mode is fixed at the first render. A later switch is not supported, and logs a warning
        in development.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Dialog.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Selects library mode. Pass `onOpenChange` too, because the browser closes the dialog without asking. Without it, a warning is logged in development.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description:
              "Initial open state in uncontrolled library mode. `defaultOpen={false}` is the usual way to select library mode without an action. A dialog that starts open is shown after hydration, although its content is already in the server HTML.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, DialogOpenChangeDetails>",
            description: (
              <>
                Requests only. Awaited for <code>true</code>: the dialog opens when it resolves and
                the content has rendered. Awaited for a <code>false</code> the user asked a part for
                (a <code>Dialog.Close</code>, a <code>Dialog.Form</code> submit or settled action, a
                foreign close command): the dialog closes with <code>details.returnValue</code> when
                it resolves, with a view transition if the Popup has <code>transition</code>; a
                controlled parent that keeps <code>open</code> vetoes it. Never called for a
                dismissal (<code>onOpenChange</code>). Runs in the Root's transition; may be a
                Server Function; rejections reach the nearest Error Boundary above the Root.{" "}
                <code>details</code>: <code>reason</code> (<code>"activate"</code> or{" "}
                <code>"platform"</code>) and <code>returnValue</code> (the closing button's or
                submitter's <code>value</code>, <code>undefined</code> on open). Selects library
                mode. {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, DialogOpenChangeDetails>",
            description: (
              <>
                Facts only: the dialog was closed without the library closing it (Escape, Android
                back, an assistive-technology dismiss, a click, right- or middle-click outside with{" "}
                <code>lightDismiss</code> (<code>details.event</code> is the{" "}
                <code>contextmenu</code> or <code>pointerdown</code> for the last two), a script{" "}
                <code>close()</code> / <code>requestClose()</code>). Always <code>false</code>, with{" "}
                <code>reason: "dismiss"</code> and <code>returnValue</code> as the browser left it (
                <code>""</code> for Escape). Called synchronously in the browser's{" "}
                <code>close</code> event, outside any transition, and not awaited: nothing is
                pending and no view transition runs. A dismissal while a part's close is still
                running is reported at once and supersedes that close. When one press closes both
                the dialog and the Popover, Menu or listbox it is rendered in,{" "}
                <code>onOpenChange</code> is called after that popup&apos;s, in every browser, and
                may be called after the Dialog unmounted with it. In controlled mode set state
                directly here (<code>onOpenChange={"{setOpen}"}</code>), never in{" "}
                <code>startTransition</code> or after an <code>await</code>; a parent that keeps{" "}
                <code>open</code> gets the dialog shown again at once. May return a promise (a
                Server Function); a rejection or a throw goes to <code>reportError</code>. Selects
                library mode. On a controlled Root with no <code>openChangeAction</code>, also a
                part&apos;s close (a Close part, a Dialog.Form submission): the library performs it
                at once and calls this with <code>"activate"</code> (
                <a href="/concepts/action-props#urgent-open">nothing waits</a>).
              </>
            ),
          },
          {
            name: "modal",
            type: "boolean",
            default: "true",
            description:
              "With `true`, the dialog opens with `showModal()`, which gives it the top layer, the backdrop, the inert page and Escape. With `false`, it opens with `show()`. A non-modal dialog needs JavaScript to open, in JS-free mode too.",
          },
          {
            name: "children",
            type: "ReactNode | ((state: DialogRootState) => ReactNode)",
            description:
              "The parts. The function form receives the optimistic state and must not suspend.",
          },
        ]}
      />
      <PartFacts
        state={
          "`DialogRootState` is `{ open, pending, modal }`; `open` is optimistic, and `open` and `pending` are `false` in JS-free mode."
        }
        owned={"none: the Root renders no element (no `ref`, `className` or `style`)."}
      />

      <h4>
        <code>Dialog.Trigger</code>
      </h4>
      <p>
        A Root has one Trigger. A second one is not supported, and logs a warning in development.
        Use one Root per trigger.
      </p>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`, so the button never opens the dialog. In three cases, the part gets `aria-disabled="true"` instead, and stays focusable: a link, a component `render` in library mode or for a non-modal dialog, and any Trigger inside a [`Toolbar.Root`](/components/toolbar). A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps(
            "DialogTriggerState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp("button", "DialogTriggerState"),
        ]}
      />
      <PartFacts
        state={
          "`DialogTriggerState` is `{ open, pending, disabled }`. `pending` is `true` while an open is pending, or while a part's close waits for `openChangeAction(false)`. A dismissal is never pending. In JS-free mode `state.open` is always `false`, but `data-open` follows the dialog."
        }
        owned={
          "`type` (on a `<button>` only), `disabled`, `aria-disabled` (a host link, a component `render` with the click handler installed, or inside a Toolbar), `commandfor`, `command` (not on a link or other non-button host element), `onClick` (when it installs one), `onPointerDown` (non-modal JS-free mode), `data-open`, `data-pending`, `data-disabled`. Owned and never written: `popoverTarget`, `popoverTargetAction`."
        }
      />

      <h4>
        <code>Dialog.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description: (
              <>
                Library mode. <code>false</code>: children are not rendered while closed, so content
                that suspends holds the open until it is ready. <code>true</code>: children stay in{" "}
                <code>&lt;Activity mode="hidden"&gt;</code> (state kept, effects stopped,
                pre-rendered at low priority; not in the server HTML). Either way, unmounting waits
                for the dialog's CSS exit animation, or happens inside the close's view transition
                when <code>transition</code> is set. Ignored in JS-free mode (always mounted). An
                action of a part inside that rejects while it is hidden goes to{" "}
                <code>reportError</code>, not to an Error Boundary (see{" "}
                <a href="/concepts/action-props">Action props</a>).
              </>
            ),
          },
          {
            name: "initialFocus",
            type: "RefObject<HTMLElement | null> | string",
            description: (
              <>
                The element to focus on open: a ref, or a selector resolved inside the dialog. The
                library writes <code>autofocus</code> on it right before <code>showModal()</code>{" "}
                and lets the platform focus it; it never calls <code>.focus()</code>. Default: the
                platform's choice (the first focusable element). In JS-free mode the attribute is
                written after mount; prefer it to <code>autoFocus</code>, which React writes only
                into server-rendered HTML (not when the Popup renders on the client, for example
                after a client navigation to a Server Component page).
              </>
            ),
          },
          {
            name: "lightDismiss",
            type: "boolean",
            default: "false",
            description:
              "Closes the dialog on a click outside it, which for a modal dialog is a click on the backdrop. Both the press and the click must be outside, so selecting text with a drag that starts inside does not close it. Also with the right or middle button. The Trigger of an open non-modal dialog counts as outside: a click on it closes the dialog and does not open it again. If a popup inside the dialog closes on the same press, it reports first.",
          },
          {
            name: "experimental_closedBy",
            type: "boolean",
            default: "false",
            description:
              "Uses the browser's own light dismiss through the `closedby` attribute, where the browser has it (Chromium, Firefox). See [Experimental features](/concepts/experimental).",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "In library mode, the class of the `<ViewTransition>` around the dialog. A string animates this dialog's own opens and the closes by a part, and its own [mount and unmount](/concepts/transitions#mount-unmount). Dismissals animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-dialog-open` and `fsui-dialog-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps("DialogPopupState"),
          renderProp("dialog", "DialogPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`DialogPopupState` is `{ open, modal }`. `open` is the committed state. In JS-free mode it is always `false`, so style with `:open` instead."
        }
        owned={
          "`id`, `open` (never rendered), `closedby`, `data-modal`, `suppressHydrationWarning`. `aria-labelledby` and `aria-describedby` name the Title and the Description while they are mounted, merged with yours. `onToggle` and `onBeforeToggle` are not accepted: use a `ref` for these events. `popover` is not accepted either."
        }
        note={
          "Other props, such as `role` or `onCancel`, pass through. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups))."
        }
      />

      <h4>
        <code>Dialog.Close</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "Action<[details: DialogCloseActionDetails & Rejectable]>",
            description: (
              <>
                Runs in this button's own transition (<code>data-pending</code> on it), then closes
                the dialog with <code>value</code> as <code>returnValue</code>: in library mode
                through the Root (<code>openChangeAction(false)</code> awaited, view transition if
                set; the button stays pending until the dialog closes), in JS-free mode with{" "}
                <code>close(value)</code>. A rejection reaches the nearest Error Boundary above the
                button and leaves the dialog open. If the dialog was closed and opened again while
                the action ran, the close is dropped: it belonged to the previous opening. A second
                click while it is pending is ignored, and the button is{" "}
                <code>aria-disabled="true"</code> meanwhile, unless <code>whilePending</code> is{" "}
                <code>"run"</code>. With <code>action</code> the button renders no{" "}
                <code>commandfor</code> / <code>command</code>, so a click before hydration does
                nothing (rather than closing the dialog without running the action). Without{" "}
                <code>action</code> the button is a native <code>command="request-close"</code>{" "}
                invoker in JS-free mode and goes straight through the Root in library mode, pending
                until that close has committed. <code>details.returnValue</code> is the{" "}
                <code>value</code>.
              </>
            ),
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description:
              'What a second click does while this part\'s `action` is pending. With `"ignore"`, nothing: the click is cancelled, and the button has `aria-disabled="true"`. With `"run"`, the action runs again, and the dialog closes when the last run has settled, if the latest run resolved. No effect without an `action`. See [A second click while pending](/concepts/pending-and-optimistic#second-click).',
          },
          {
            name: "value",
            type: "string",
            description:
              "Becomes `dialog.returnValue`, and `details.returnValue` of `openChangeAction(false)`.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`. A link, or a component `render` in library mode or with an `action`, gets `aria-disabled="true"` instead and stays focusable. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps("DialogCloseState"),
          renderProp("button", "DialogCloseState"),
        ]}
      />
      <PartFacts
        state={
          "`DialogCloseState` is `{ pending, disabled }`. In library mode, `pending` is `true` from the click until the dialog has closed, with or without an `action`."
        }
        owned={
          "`type` (on a `<button>` only), `disabled`, `aria-disabled`, `commandfor`, `command` (not with `action`, and not on a link or other non-button host element), `value`, `onClick` (library mode, or with `action`), `data-pending`, `data-disabled`; a `render` element cannot re-enable a disabled Close. Owned and never written: `popoverTarget`, `popoverTargetAction`."
        }
        note={
          "While the action is pending, the button is never natively disabled, so it keeps the focus. To close at once and finish the work in the background, do not return the promise: `action={() => { void save(); }}`."
        }
      />

      <h4>
        <code>Dialog.Form</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "string | ((formData: FormData) => unknown)",
            description: (
              <>
                Without <code>action</code> the form renders <code>method="dialog"</code>: a submit
                closes the dialog with the submitter's <code>value</code>, natively in JS-free mode
                and through the Root in library mode (<code>openChangeAction(false)</code> awaited,
                view transition if set). A <code>preventDefault()</code> in your{" "}
                <code>onSubmit</code> keeps it open in both modes. A function (may be a Server
                Function) is React's form action, passed through unwrapped; the dialog closes, in
                the same way, once the action's transition has settled, including any Suspense wait
                it causes (see <code>closeOnSettle</code>). A rejection reaches the nearest Error
                Boundary, so the dialog stays open only if that boundary is inside the Popup: one
                above the Root replaces the dialog with its fallback, and with no boundary of your
                own the framework&apos;s replaces the whole page. To keep the dialog open with a
                message, return the error instead (
                <a href="/concepts/nextjs#dialog-toast">a dialog that saves</a>). A string is a
                plain navigating form.
              </>
            ),
          },
          {
            name: "closeOnSettle",
            type: "boolean",
            default: "true",
            description: (
              <>
                With a function <code>action</code>: close the dialog once the action settles
                without throwing and, when the form is rendered as a <code>Form.Root</code> (
                <code>{"render={<Form.Root errors={state.errors} error={state.error} />}"}</code>
                ), with no error: a settle whose <code>errors</code> has a non-empty entry (hidden
                stale ones included) or whose form-level <code>error</code> is not empty (the{" "}
                <code>autoReset</code> rule) keeps the dialog open; the Form focuses the first
                errored field or announces the form-level error (
                <a href="/components/field#form-level-errors">Form-level errors</a>). Without a{" "}
                <code>Form.Root</code> the library never sees a result, so any settle that does not
                throw counts, including a <code>useActionState</code> result that reports errors. A
                throw goes to the nearest Error Boundary (see <code>action</code>), so it is not the
                way to keep the dialog open. Render the form as a <code>Form.Root</code> to route
                the errors (with <code>Form.Error</code> for a form-level <code>error</code>:{" "}
                <a href="/concepts/nextjs#dialog-toast">a dialog that saves</a>), or set{" "}
                <code>false</code> and close it yourself (a <code>Dialog.Close</code>, a submit
                button in a separate <code>method="dialog"</code> form, or a controlled{" "}
                <code>open</code>; a <code>formMethod="dialog"</code> submitter inside this form
                runs the action again instead). The dialog is never closed when it was closed while
                the action ran, even if the user re-opened it meanwhile.
              </>
            ),
          },
          {
            name: "method",
            type: "string",
            description:
              'Only with a string `action`, for example `"post"`. Otherwise the part writes it.',
          },
          ...functionProps("DialogFormState"),
          renderProp("form", "DialogFormState"),
        ]}
      />
      <PartFacts
        state={
          "`DialogFormState` is `{ pending }`, which is the `useFormStatus().pending` of this form. There is no `data-pending`."
        }
        owned={"`action`, and `method` unless `action` is a string."}
      />
      <p>
        For field errors from <code>useActionState</code>, render the Form as a{" "}
        <code>Form.Root</code>:{" "}
        <code>
          {"<Dialog.Form action={dispatch} render={<Form.Root errors={state.errors} />}>"}
        </code>
        . The <code>Form.Root</code> runs the action and gives the errors to its fields. The dialog
        closes only on a result with no field error. Otherwise it stays open, with the focus on the
        first field that has an error.
      </p>
      <p>
        This needs a function <code>action</code>. The form is reset on success, before the dialog
        closes. If your exit animation would show the empty fields, pass{" "}
        <code>{"autoReset={false}"}</code> to the <code>Form.Root</code>. See{" "}
        <a href="/components/field#dialog-form">Field and Form: in a Dialog</a>.
      </p>

      <h4>
        <code>Dialog.Title</code>, <code>Dialog.Description</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("DialogTitleState"),
          {
            name: "render",
            type: "ReactElement | ((props, state: DialogTitleState) => ReactNode)",
            description:
              "Replace the default <h2> (Title) or <p> (Description) (element form), or take over rendering (function form). `render={<h3 />}` changes the heading level.",
          },
        ]}
      />
      <PartFacts
        state={
          "the Popup's. `DialogTitleState` and `DialogDescriptionState` are aliases of `DialogPopupState`."
        }
        owned={"`id`."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:open`", "Popup", "The dialog is open, in both modes."],
          ["`:modal`", "Popup", "Opened with `showModal()`."],
          ["`::backdrop`", "Popup", "The modal backdrop."],
          ["`data-modal`", "Popup", "The `modal` prop (also before the dialog opens)."],
          [
            "`data-open`",
            "Trigger",
            "In library mode, the optimistic open state. In JS-free mode, whether the dialog is open.",
          ],
          [
            "`data-pending`",
            "Trigger",
            "In library mode, an open or a part's close is pending. A dismissal is never pending, but a request that was already running keeps the attribute until it settles.",
          ],
          [
            "`data-pending`",
            "Close",
            "From the click until the dialog has closed. This includes the part's `action` and, in library mode, the Root's `openChangeAction`.",
          ],
          [
            "`aria-disabled`",
            "Close",
            '`"true"` while the part\'s `action` is pending, unless `whilePending="run"`.',
          ],
          ["`data-disabled`", "Trigger, Close", "The `disabled` prop (both modes)."],
        ]}
      />
      <p>
        The <code>{"<dialog>"}</code> has no <code>data-open</code>. Use <code>:open</code> and{" "}
        <code>:modal</code>. This CSS animates the open and the close, in both modes:
      </p>
      <CodeBlock language="css">{`.dialog, .dialog::backdrop {
  opacity: 0;
  transition: opacity 150ms, display 150ms allow-discrete, overlay 150ms allow-discrete;
}
.dialog:open, .dialog:open::backdrop { opacity: 1; }
@starting-style { .dialog:open, .dialog:open::backdrop { opacity: 0; } }

/* Scroll lock, CSS only: keyed on :modal, so it covers pre-hydration opens and nested dialogs. */
html { scrollbar-gutter: stable; }
html:has(dialog:modal) { overflow: hidden; }`}</CodeBlock>
      <p>
        The CSS exit animates in Chromium and Safari. Firefox closes a dialog instantly. The content
        stays mounted until the exit animation ends, so a dialog that fades out is never empty.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour", "Who"]}
        rows={[
          ["Enter / Space", "Trigger", "Opens.", "the browser (JS-free) or the Trigger"],
          [
            "Tab / Shift+Tab",
            "Popup, modal",
            "Cycles through the dialog and the browser UI; the page is inert.",
            "the browser",
          ],
          [
            "Escape",
            "Popup, modal",
            'Closes and returns focus; `onOpenChange(false, { reason: "dismiss" })`.',
            "the browser",
          ],
          [
            "Escape",
            "Popup, non-modal",
            "Closes with `requestClose()`.",
            "the Popup (or `closedby` with the flag)",
          ],
          ["Escape", "a nested dialog", "Closes the innermost one only.", "the browser"],
          [
            "Escape",
            "a Popover, Menu, HoverCard or Tooltip open inside",
            "Closes that popup only. The next Escape closes the dialog. If a handler calls `preventDefault()` on the Escape, the dialog stays open.",
            "the browser, the inner component, or the Popup (non-modal)",
          ],
          [
            "Enter",
            "a form field in the Form",
            "Submits the Form. The dialog then closes, after the `action` if there is one.",
            "the browser / Form",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>Name.</strong> A Popup needs a Title or an <code>aria-label</code>. Without one, a
          warning is logged in development. An icon-only Close needs an <code>aria-label</code>.
        </li>
        <li>
          <strong>Roles.</strong> The role is the native <code>dialog</code>, and the browser
          exposes <code>aria-modal</code> after <code>showModal()</code>. The Trigger is a plain
          button, with no <code>aria-expanded</code> and no <code>aria-haspopup</code>.
        </li>
        <li>
          <strong>Focus.</strong> There is no focus trap, because the browser makes the rest of the
          page inert. The browser also returns the focus to the element that opened the dialog. If
          that element is gone, the library moves the focus to the Trigger, or to the body if the
          Trigger is gone too.
        </li>
        <li>
          <strong>Other popups.</strong> A dialog that opens while a Popover, Menu, listbox or
          NavigationMenu panel is open elsewhere closes that popup first. The popup reports{" "}
          <code>onOpenChange(false)</code> with <code>{'reason: "dismiss"'}</code>. A popup that
          contains the dialog stays open, and so do a Tooltip, the toast region and a HoverCard
          without <code>experimental_hint</code>. A <code>{"<dialog>"}</code> of your own does not
          report this in Safari, so close the open popup first or use this component.
        </li>
        <li>
          <strong>Long or destructive dialogs.</strong> Focus a static element, so that a screen
          reader starts at the title: point <code>initialFocus</code> at a{" "}
          <code>{"<Dialog.Title tabIndex={-1}>"}</code>.
        </li>
      </ul>
      <Callout title="Escape cannot be turned off">
        <p>
          There is no prop to turn off Escape, because a browser lets a page cancel it only once per
          user activation. Ask about unsaved changes inside the dialog instead. For example, a
          "Discard…" button can be the Trigger of a nested confirm Dialog, whose{" "}
          <code>Dialog.Close action</code> does the work and closes the outer dialog.
        </p>
        <p>
          Never write an action that waits for the user's answer in another dialog. React holds
          every transition that starts while an async action is pending, so the confirm would never
          open.
        </p>
      </Callout>

      <BehaviourSection
        id="transition-types"
        summary={
          "In library mode, `fsui-dialog` with `fsui-dialog-open` or `fsui-dialog-close`. A dismissal and a controlled change have none. JS-free mode starts no transitions. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      >
        <h4>A view transition for the exit</h4>
        <p>
          With <code>transition</code>, the dialog opens and closes in a view transition. This is
          the only way to animate the exit of a dialog in Firefox. The order example below uses it.
        </p>
        <CodeBlock>{`<Dialog.Popup transition="pop">`}</CodeBlock>
        <p>
          The string animates only the opens and closes that the parts of this dialog ask for. If
          you open or close the dialog yourself in a transition, for example from a keyboard
          shortcut, pass the map{" "}
          <code>
            {'{ "fsui-dialog-open": "pop", "fsui-dialog-close": "pop", default: "none" }'}
          </code>
          . Then call <code>{'addTransitionType("fsui-dialog-open")'}</code> in that transition (
          <a href="/concepts/transitions#controlled">recipe</a>).
        </p>
        <CodeBlock language="css">{`::view-transition-new(.pop) { animation: 180ms ease-out both pop-in; }
::view-transition-old(.pop) { animation: 140ms ease-in both pop-out; }
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}`}</CodeBlock>
        <ul>
          <li>
            <strong>What animates:</strong> a close by a <code>Dialog.Close</code>, a{" "}
            <code>Dialog.Form</code> or a foreign close command. Also a controlled{" "}
            <code>{"open={false}"}</code> with the map and the type above.
          </li>
          <li>
            <strong>What does not:</strong> a dismissal, such as Escape. It animates with the CSS
            exit only, so keep that CSS next to <code>transition</code>. The two do not collide (
            <a href="/concepts/transitions#css-exit">
              A popup with a CSS exit and a view transition
            </a>
            ).
          </li>
          <li>
            <strong>The backdrop</strong> is not captured on its own, but fades with the page. If it
            should animate with the dialog, render your own element as the first child of the Popup,
            with <code>position: fixed; inset: 0</code>. A click on that element is not a light
            dismiss.
          </li>
          <li>
            <strong>The page cross-fade.</strong> A normal open does not run it, and neither does a
            closed Popup that mounts (
            <a href="/concepts/transitions#closed-popups">two-step mount</a>). It does run when a
            Popup with a <code>transition</code> is already open as it mounts in a transition, or
            when <code>{"<Suspense>"}</code> or <code>{"<Activity>"}</code> reveals the Popup again
            (<a href="https://github.com/uhyo/funstack-ui/issues/35">issue #35</a>).
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "In library mode, the Trigger shows the optimistic state in `data-open`. It has `data-pending` while an open or a part's close is pending. The content of the Popup follows the committed `open`.\n\nA Close shows `data-pending` from the click until the dialog has closed. With an `action`, it is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger), and is also `aria-disabled` while it ignores a second click."
        }
      >
        <h4>What happens when the example opens and closes</h4>
        <Example file="DialogOrders.tsx" css="dialog.css">
          <DialogOrders />
        </Example>
        <ol>
          <li>
            The user clicks Details. The Trigger gets <code>data-open</code> and{" "}
            <code>data-pending</code>, and{" "}
            <code>{'openChangeAction(true, { reason: "activate", returnValue: undefined })'}</code>{" "}
            runs.
          </li>
          <li>
            The content of the Popup renders, and <code>OrderDetails</code> suspends. The dialog
            stays closed, and the Trigger still shows <code>data-pending</code>.
          </li>
          <li>
            When the data arrives, the dialog opens with its content, and the focus moves to the
            Close button, because of <code>initialFocus</code>.
          </li>
          <li>
            The user clicks Close. The Close button and the Trigger show <code>data-pending</code>{" "}
            while{" "}
            <code>{'openChangeAction(false, { reason: "activate", returnValue: "done" })'}</code>{" "}
            runs. The dialog then closes in a view transition.
          </li>
          <li>
            If the user presses Escape or clicks the backdrop instead, the browser closes the dialog
            at once. The Root calls <code>{'onOpenChange(false, { reason: "dismiss" })'}</code>, and
            nothing is pending.
          </li>
          <li>
            If the action that opens the dialog rejects, the dialog never opens, and the error
            reaches the Error Boundary above the Root.
          </li>
        </ol>
        <p>
          To open at once and show a skeleton, put a <code>{"<Suspense>"}</code> inside the Popup.
        </p>
        <Callout kind="warning" title={"You can refuse a part's close, but not a dismissal"}>
          <p>
            A close that a part asks for waits for <code>openChangeAction(false)</code>. In
            controlled mode, you refuse it by keeping <code>open</code>, and the dialog stays on
            screen. Use this, for example, for "the save failed, keep editing".
          </p>
          <p>
            A dismissal has already happened when <code>onOpenChange</code> runs. If you keep{" "}
            <code>open</code>, the dialog is opened again at once, and the user sees it close and
            come back. To accept the dismissal, set your state directly in <code>onOpenChange</code>
            , not in <code>startTransition</code> and not after an <code>await</code>.
          </p>
          <p>
            A dismissal also overrides a part's close that is still running.{" "}
            <code>onOpenChange</code> is called at once, and refusing the earlier close then changes
            nothing.
          </p>
          <p>
            Do not use either of them to ask the user a question first, because an action must never
            wait for input. Ask inside the dialog, as described above.
          </p>
        </Callout>
        <p>
          With <code>open</code> or an <code>openChangeAction</code>, an open waits for every other
          pending action in the app. An uncontrolled Root without an <code>openChangeAction</code>{" "}
          does not wait, and neither does a JS-free dialog. If your own code opens a controlled
          dialog, for example from a keyboard shortcut, set <code>open</code> in an urgent update.
          See{" "}
          <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>
          .
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "If the content suspends, the dialog stays closed with its Trigger pending, and opens when the content is complete. With a `<Suspense>` inside the Popup, it opens at once and shows the fallback."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'In JS-free mode, the browser owns the open state.\n\nIn library mode, an open and a part\'s close are requests, which call `openChangeAction`. A dismissal is a fact: the browser closes the dialog at once, and `onOpenChange(false)` is called with `reason: "dismiss"`. If you keep the controlled `open`, the dialog is opened again.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'In JS-free mode, everything works for a modal dialog except `initialFocus`, `lightDismiss` and a Close with an `action`. A `Dialog.Form` with a Server Function is submitted by the browser. A non-modal dialog needs JavaScript to open.\n\nIn library mode, the Trigger opens the dialog, but the content is not in the HTML. At hydration, `openChangeAction(true)` is called once with `reason: "platform"`, and the content appears.'
        }
      >
        <h4>
          The <a href="/concepts/browser-owned-state#platform-path">platform paths</a>
        </h4>
        <ul>
          <li>
            <strong>Before hydration, JS-free mode.</strong> Everything above works, including{" "}
            <code>autoFocus</code> in the server HTML. For content that React renders on the client,
            use <code>initialFocus</code>, because React does not write <code>autofocus</code>{" "}
            there. In Safari, the dialog hides an open Popover, Menu or listbox without its events,
            so that popup keeps its open state.
          </li>
          <li>
            <strong>Before hydration, library mode.</strong> If the user has opened the dialog, the
            library calls <code>{'openChangeAction(true, { reason: "platform" })'}</code> when it
            hydrates. If the action rejects, or you do not adopt the change, the dialog closes
            again. If the dialog must be useful before hydration, use JS-free mode.
          </li>
          <li>
            <strong>Foreign invokers.</strong> In library mode, your own{" "}
            <code>{"<button commandfor>"}</code> with <code>{'command="show-modal"'}</code>,{" "}
            <code>{'"request-close"'}</code> or <code>{'"close"'}</code> behaves like the Trigger
            and the Close parts. The <code>value</code> of a close command becomes the{" "}
            <code>returnValue</code>.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="DialogProfile.tsx" css="dialog.css">
        <DialogProfile />
      </Example>
      <ol>
        <li>
          The user submits, and React runs the form's action. In the Save button,{" "}
          <code>useFormStatus().pending</code> is <code>true</code>. The dialog stays open.
        </li>
        <li>
          If the action resolves, the name changes, and the Form asks the Root to close the dialog.{" "}
          <code>openChangeAction(false)</code> runs with <code>{'reason: "activate"'}</code> and the{" "}
          <code>value</code> of the submit button (<code>{'"save"'}</code>), and then the dialog
          closes.
        </li>
        <li>
          If the action rejects, as for a name that contains "fail", the Error Boundary inside the
          Popup shows the error, and the dialog stays open. A boundary above the Root would remove
          the dialog instead.
        </li>
      </ol>
      <p>
        For one button that runs a task and then closes the dialog, such as Delete, you need no
        form. Use <code>Dialog.Close action</code>.
      </p>
      <p>
        In library mode, the submit of a <code>{'<form method="dialog">'}</code> of your own is also
        a part's close, with the <code>value</code> of the submit button. To leave such a form to
        the browser, call <code>event.stopPropagation()</code> in its <code>onSubmit</code>. The
        browser then closes the dialog, and <code>onOpenChange</code> is called with{" "}
        <code>{'reason: "dismiss"'}</code>.
      </p>

      <h4>Server Functions</h4>
      <p>
        The dialog's action and the <a href="/concepts/action-props#form-channel">form's action</a>{" "}
        are independent. You can pass a Server Function to either from a Server Component:
      </p>
      <CodeBlock>{`// Persist "seen" when the user closes an announcement: a Close button is a request,
// Escape a fact, so pass the Server Function to both. It receives (open, details): with a
// Trigger inside, the action is also called with true when the dialog opens.
<Dialog.Root
  defaultOpen={!user.seenAnnouncement}
  openChangeAction={markAnnouncementSeen}
  onOpenChange={markAnnouncementSeen}
>
  ...
</Dialog.Root>

// A form inside the dialog: progressive enhancement before hydration, close after success.
<Dialog.Form action={saveProfile}>...</Dialog.Form>`}</CodeBlock>
      <p>The three props differ in what waits for them:</p>
      <ul>
        <li>
          <strong>
            <code>openChangeAction</code>
          </strong>{" "}
          is awaited, and the Trigger shows the pending state.
        </li>
        <li>
          <strong>
            <code>onOpenChange</code>
          </strong>{" "}
          is not awaited. If it rejects, the error goes to <code>reportError</code>.
        </li>
        <li>
          <strong>
            The <code>action</code> of <code>Dialog.Form</code>
          </strong>{" "}
          is React's form action, with <code>useFormStatus</code> for its pending state. The dialog
          never shows it as its own.
        </li>
      </ul>

      <h3 id="recipes">Recipes</h3>
      <h4 id="opened-by-the-app">Controlled, opened by your app</h4>
      <CodeBlock>{`const [open, setOpen] = useState(false);

// The handler alone: Escape and the Close part both close at once.
<Dialog.Root open={open} onOpenChange={setOpen}>
  <Dialog.Popup>...</Dialog.Popup>
</Dialog.Root>`}</CodeBlock>
      <p>
        For a dialog that your app opens itself, for example from a menu item, a shortcut or a
        route, pass <code>open</code> and <code>onOpenChange</code> without an{" "}
        <code>openChangeAction</code>.
      </p>
      <p>
        Open it with a plain <code>setOpen(true)</code> in an event handler, not in the action of
        another part. State that you set in an action waits for every pending action in the app (
        <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>).
        For a menu, see{" "}
        <a href="/components/menu#open-from-item">Open a dialog or navigate from an item</a>.
      </p>
      <p>
        Without an <code>openChangeAction</code>, a Close part and a <code>Dialog.Form</code> close
        the dialog at once, even while a save is pending elsewhere. They call{" "}
        <code>{'onOpenChange(false, { reason: "activate", returnValue })'}</code>. This has three
        consequences:
      </p>
      <ul>
        <li>
          You cannot refuse the close. If you keep <code>open</code>, the dialog closes and opens
          again, as after Escape.
        </li>
        <li>
          The close animates with your CSS exit, not the Popup&apos;s <code>transition</code>.
        </li>
        <li>
          A <code>Dialog.Trigger</code> does nothing, and logs a warning in development.
        </li>
      </ul>
      <p>
        For a dialog with a Trigger, or a close that you want to be asked about, add{" "}
        <code>{"openChangeAction={setOpen}"}</code>. A Close part then asks first, and also waits
        for every action that is pending in the app. Escape still closes at once, and so does your
        own urgent <code>setOpen(false)</code>.
      </p>
      <h4 id="reopen-focus">Closing and reopening at once does not move the focus</h4>
      <p>
        The initial focus is set when the <code>{"<dialog>"}</code> opens. If a "Save &amp; open
        next" button sets <code>open</code> to <code>false</code> and back to <code>true</code> in
        one handler, the dialog never closes. Its content changes, and the focus stays where it was.
        A short <code>setTimeout</code> between the two is not reliable either. Move the focus
        yourself when the next content has rendered.
      </p>
      <p>
        Do not natively disable the focused button while it saves. Chromium and Firefox then move
        the focus to <code>{"<body>"}</code>, although the dialog is open. Use a{" "}
        <a href="/components/button">Button</a> with an <code>action</code>, which stays focusable
        while it is pending.
      </p>
      <h4>Branch on how it closed</h4>
      <CodeBlock>{`<Dialog.Root
  defaultOpen={false}
  openChangeAction={(open, { reason, returnValue }) => {
    if (!open && reason === "activate" && returnValue === "delete") deleteDraft();
  }}
>`}</CodeBlock>
      <p>
        If the content of a library-mode dialog has parts with a <code>transition</code> prop,
        opening the dialog runs the page cross-fade. The reason is that a{" "}
        <code>{"<ViewTransition>"}</code> mounts inside a transition (
        <a href="/concepts/transitions#transition-prop">the transition prop</a>, issue{" "}
        <a href="https://github.com/uhyo/funstack-ui/issues/35">#35</a>). A closed nested Dialog
        does not cause it.
      </p>
    </DocPage>
  );
}
