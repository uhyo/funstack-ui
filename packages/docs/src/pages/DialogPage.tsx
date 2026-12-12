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
        Built on <code>&lt;dialog&gt;</code>, <code>showModal()</code> and Invoker Commands. The
        platform supplies the top layer, the backdrop, the inert page, Escape, initial focus and
        focus return. The library adds the asynchronous half: opening a dialog whose content loads
        is a transition, so the trigger shows <code>data-pending</code> and the dialog opens once
        its content is ready, and closing it with one of its parts waits for your action and can
        animate with a view transition.
      </p>

      <Example file="DialogConfirm.tsx" css="dialog.css">
        <DialogConfirm />
      </Example>
      <p>
        For confirmations, <a href="/components/alert-dialog">AlertDialog</a> is this pattern with
        the defaults built in: <code>role="alertdialog"</code>, no light dismiss, focus on Cancel,
        and a confirm button that runs an async action.
      </p>
      <p>
        This confirmation is a Server Component in JS-free mode. Every button is a native invoker or
        a <code>method="dialog"</code> submit, so it works before hydration and with JavaScript
        disabled.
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
          <strong>Root renders no DOM.</strong> Trigger and Popup need not be siblings:{" "}
          <code>commandfor</code> links them by id. A Popup without a Trigger is fine (controlled{" "}
          <code>open</code>); a Trigger without a Popup is a development warning. A{" "}
          <code>&lt;button commandfor command&gt;</code> of your own that targets the dialog is a{" "}
          <a href="/concepts/browser-owned-state#foreign-invoker">foreign invoker</a>; in library
          mode it goes through the library too.
        </li>
        <li>
          <strong>
            Popup is the <code>&lt;dialog&gt;</code> itself
          </strong>
          , so it carries <code>::backdrop</code>. There is no Portal, Backdrop or Positioner part:
          the top layer makes them unnecessary. Nothing inside the dialog portals out of it.
        </li>
        <li>
          <code>render</code>: Popup must render a <code>&lt;dialog&gt;</code>, Form a{" "}
          <code>&lt;form&gt;</code>. Trigger and Close must render a <code>&lt;button&gt;</code> for
          the command path; another element works only through a click handler (Trigger in library
          mode, Close with <code>action</code>). Wrong elements are development warnings.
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
            "the click is intercepted and dispatched in the Root's transition; `showModal()` runs in the commit that mounts the content",
          ],
          [
            "Close by a part (Close, Form, a foreign close command, controlled `open={false}`)",
            "the browser",
            "the click, submit or command is cancelled and dispatched in the Root's transition; `close(returnValue)` runs in the commit that ends it",
          ],
          [
            "Dismissal (Escape, Android back, a click outside)",
            "the browser",
            "the browser, at once; a fact: `onOpenChange(false)` is called synchronously, nothing is pending, no view transition",
          ],
          [
            "[Event log](/concepts/event-log#js-free) entries",
            "after hydration, facts: each open (`true`) and close (`false`) the browser performed",
            "requests for what a part asks, facts for dismissals",
          ],
          [
            "Popup content",
            "always mounted (in the server HTML)",
            "rendered from committed `open`; unmounted while closed unless `keepMounted`",
          ],
          [
            "Trigger `data-open`, `data-pending`",
            "not emitted; style `:open` on the dialog",
            "emitted (optimistic)",
          ],
          [
            "Before hydration",
            "everything works",
            "the native open happens; the content arrives on hydration (see below)",
          ],
          [
            "`transition` on Popup",
            "no effect (development warning)",
            "animates its own opens and library-driven closes (a string: this instance only)",
          ],
        ]}
      />
      <p>
        In library mode, opening and{" "}
        <a href="/concepts/browser-owned-state#parts-close">a part's close</a> are the library's; a{" "}
        <a href="/concepts/browser-owned-state#dismissal">dismissal</a> (Escape, Android back, a
        click outside) is the browser's: a fact, reported to <code>onOpenChange</code> (
        <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a>). The mode
        is decided on the first render; switching later is not supported (development warning).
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
              "Controlled open state. undefined means uncontrolled. Selects library mode. Pass `onOpenChange` too: the browser closes the dialog without asking (development warns).",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description:
              "Initial open state in uncontrolled library mode. A dialog that starts open is shown after hydration, never by the server HTML; its content and the Trigger's open state are already in that HTML. `defaultOpen={false}` is the usual way to select library mode without an action.",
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
              "`showModal()` (top layer, backdrop, inert page, Escape) or `show()`. A non-modal dialog has no command to open it, so its Trigger always uses a click handler: in JS-free mode too, it needs JavaScript to open.",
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
        One per Root: focus returns to the Trigger that mounted last, and a non-modal dialog treats
        a press on any other one as outside. A second <code>Dialog.Trigger</code> in the same Root
        is not supported (development warns); use a Root per trigger.
      </p>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`: a disabled button is not an invoker and never opens. With a link or component `render` where the Trigger handles the click (library mode, or a non-modal dialog), `aria-disabled="true"` instead (the element stays focusable). A host link is `aria-disabled` in every mode (it cannot be natively disabled), and its click is cancelled. Inside a [`Toolbar.Root`](/components/toolbar), in every mode, a disabled Trigger is `aria-disabled="true"` instead: it stays focusable and in the arrow-key sequence, renders no invoker attribute, and its click is cancelled. A click runs no `onClick`, a `render` element\'s included, and is cancelled; a `render` element\'s `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).',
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
          "`DialogTriggerState` is `{ open, pending, disabled }`; `pending` is true while the Root is pending: an open in flight, or a part's close waiting for `openChangeAction(false)`. A dismissal never pends, but a request still running when a dismissal superseded it keeps `pending` until that request settles. In JS-free mode `state.open` is `false` (React holds no value) while `data-open` follows the dialog, written from its `toggle` event."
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
              'Close on a click outside the dialog (the `::backdrop` for a modal). JS `pointerdown` and `click` listeners: both the press and the click must land outside, so a drag that starts inside (selecting text) never closes. With `experimental_closedBy`, native `closedby="any"`, which behaves the same. A click on the Trigger of an open non-modal dialog counts as outside, as native `closedby="any"` treats it: the dialog ends closed and the click does not re-open it, in JS-free and library mode. A right- or middle-click outside closes it too, in every engine and with `experimental_closedBy` (Chromium\'s native light dismiss alone would leave it open): a dismissal whose `details.event` is the `contextmenu` or the middle button\'s `pointerdown`; the browser\'s own context menu still opens. On Windows the `contextmenu` fires when the right button is released, so a right-button drag that starts inside a non-modal dialog and ends outside it closes the dialog. A Popover, Menu or listbox open inside that the same press closes reports its own `onOpenChange` first, then the dialog, in every browser.',
          },
          {
            name: "experimental_closedBy",
            type: "boolean",
            default: "false",
            description:
              'Renders `closedby` (`"any"` with `lightDismiss`, else `"closerequest"`) and skips the JS dismiss listeners where the browser implements it (Chromium, Firefox). Elsewhere the JS stays. See [Experimental features](/concepts/experimental).',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "Library mode only. The class of the `<ViewTransition>` around the dialog; without it no boundary is rendered. A string animates this dialog's own opens and closes that the library dispatched (the Trigger, a Close part, a Form submit or settled action, a foreign close command) and its own mount and unmount ([only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)), in all engines; nothing else (not another dialog, not an unrelated transition, not content that changes inside). A controlled `open` you change in your own transition needs a map keyed on `fsui-dialog-open` / `fsui-dialog-close` plus `addTransitionType` ([recipe](/concepts/transitions#controlled)). A type map is React's: it names every dialog that has it and that a commit with its types reaches, and each plays the class; end it with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Dismissals animate with CSS only.  Keep it static: changing it remounts the popup. Any value, `\"none\"` included, makes a mount of the Popup while it is open, or a second reveal of a mounted Popup by `<Suspense>` or `<Activity>`, inside a transition run the page cross-fade; a plain open does not, and neither does the mount of a closed Popup: it renders its element one commit after its mount, before paint, so its `ref` is still empty in the mount effects of the component that renders it ([two-step mount](/concepts/transitions#closed-popups)). While a view transition runs, the popup's CSS transitions are cut for the library's own show or hide (a `@keyframes` animation is not, and a dismissal keeps its CSS exit).",
          },
          ...functionProps("DialogPopupState"),
          renderProp("dialog", "DialogPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`DialogPopupState` is `{ open, modal }`; `open` is committed (`false` in JS-free mode; `:open` is the DOM truth)."
        }
        owned={
          "`id`, `open` (never rendered: opening goes through `showModal()` only), `closedby`, `data-modal`, `suppressHydrationWarning`; `aria-labelledby` and `aria-describedby` name the Title and the Description only while each is mounted (none while the content is not rendered), merged with yours. `onToggle` and `onBeforeToggle` are not accepted: use a `ref` for the platform events. `popover` is not accepted either: a `<dialog popover>` cannot be opened with `showModal()`."
        }
        note={
          'Other props, such as `role` or `onCancel`, pass through. For a confirmation, use [AlertDialog](/components/alert-dialog): `role="alertdialog"`, no light dismiss and focus on Cancel are its defaults.'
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
              'What a click, Enter or Space does while this part\'s `action` is pending. `"ignore"`: nothing (the click is cancelled, `aria-disabled="true"` meanwhile). `"run"`: the action runs again (`data-pending` until every run has settled, no `aria-disabled`); the dialog closes once the last run has settled, and only if the latest run resolved: a rejection leaves it open in both modes. No effect without `action`: the part then shows `data-pending` while the Root\'s close waits, never `aria-disabled`. See [A second click while pending](/concepts/pending-and-optimistic#second-click).',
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
              "Native `disabled`; owned, so a `render` element cannot re-enable it. With a link or component `render` where the Close handles the click (library mode, or with `action`), `aria-disabled=\"true\"` instead (the element stays focusable). A host link is `aria-disabled` in every mode (it cannot be natively disabled), and its click is cancelled. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps("DialogCloseState"),
          renderProp("button", "DialogCloseState"),
        ]}
      />
      <PartFacts
        state={
          "`DialogCloseState` is `{ pending, disabled }`; `pending` runs from the click until the close this part asked for has committed, with or without `action` (library mode)."
        }
        owned={
          "`type` (on a `<button>` only), `disabled`, `aria-disabled`, `commandfor`, `command` (not with `action`, and not on a link or other non-button host element), `value`, `onClick` (library mode, or with `action`), `data-pending`, `data-disabled`; a `render` element cannot re-enable a disabled Close. Owned and never written: `popoverTarget`, `popoverTargetAction`."
        }
        note={
          'By default (`whilePending="ignore"`) a second click, Enter or Space while the action is pending is ignored (and cancelled), and the button is `aria-disabled="true"` for as long as it shows `data-pending`, which spans the action and the close; it is never natively disabled, so it keeps focus. To close at once and finish the work in the background, do not return the promise: `action={() => { void save(); }}`.'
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
              'Only with a string `action` (for example `"post"`). Otherwise owned: `"dialog"` without `action`, React\'s own with a function.',
          },
          ...functionProps("DialogFormState"),
          renderProp("form", "DialogFormState"),
        ]}
      />
      <PartFacts
        state={
          "`DialogFormState` is `{ pending }`, this form's `useFormStatus().pending`; it is not emitted as `data-pending` and not folded into any other part's state."
        }
        owned={"`action`, and `method` unless `action` is a string."}
      />
      <p>
        With field errors from <code>useActionState</code>, render it as a <code>Form.Root</code>:{" "}
        <code>
          {"<Dialog.Form action={dispatch} render={<Form.Root errors={state.errors} />}>"}
        </code>
        . The Form then runs the action, routes the errors to its fields and resets the form only on
        success (React's own path resets it after every successful action), and the dialog closes
        only on a result with no field error: errors keep it open with the first errored field
        focused. The composition needs a function <code>action</code> (without one the form would
        navigate; a development warning says so). The reset runs before the close, so pass{" "}
        <code>autoReset={"{false}"}</code> on the <code>Form.Root</code> element if your exit
        animation is visible. See{" "}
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
          "the Popup's (`DialogTitleState` and `DialogDescriptionState` are `DialogPopupState`)."
        }
        owned={"`id`."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:open`", "Popup", "The dialog is open (DOM truth, both modes)."],
          ["`:modal`", "Popup", "Opened with `showModal()`."],
          ["`::backdrop`", "Popup", "The modal backdrop."],
          ["`data-modal`", "Popup", "The `modal` prop (also before the dialog opens)."],
          [
            "`data-open`",
            "Trigger",
            "Library mode: optimistic open state. JS-free mode: whether the dialog is open, written from its `toggle` event.",
          ],
          [
            "`data-pending`",
            "Trigger",
            "Library mode: an open or a part's close is in flight. A dismissal never pends, but a request still running when a dismissal superseded it keeps it until that request settles.",
          ],
          [
            "`data-pending`",
            "Close",
            "From the click until the close it asked for has committed: its `action`, then the Root's close (library mode, also without `action`).",
          ],
          [
            "`aria-disabled`",
            "Close",
            '`"true"` with `action`, while `data-pending` with `whilePending="ignore"` (the default): a second click is ignored meanwhile.',
          ],
          ["`data-disabled`", "Trigger, Close", "The `disabled` prop (both modes)."],
        ]}
      />
      <p>
        The <code>&lt;dialog&gt;</code> emits no <code>data-open</code>: <code>:open</code> and{" "}
        <code>:modal</code> are exact. Enter and exit animate in CSS, in both modes:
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
        The CSS exit animates in Chromium and Safari; Firefox closes a dialog instantly. The library
        keeps the content mounted until the exit animation ends, so a fading dialog is never empty,
        and a controlled close keeps it through the fade as well.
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
            "Closes that layer only; the next Escape closes the dialog (modal and non-modal). A handler that calls `preventDefault()` on the Escape keeps the dialog open; `stopPropagation()` does not, as for the browser's own Escape.",
            "the browser, the inner component, or the Popup (non-modal)",
          ],
          [
            "Enter",
            "a form field in the Form",
            "Submits the Form: closes (through the Root in library mode), or runs the action and then closes.",
            "the browser / Form",
          ],
        ]}
      />
      <ul>
        <li>
          The Popup's role is the native <code>dialog</code>; <code>aria-modal</code> is exposed by
          the browser after <code>showModal()</code>, never set by hand.{" "}
          <code>role="alertdialog"</code> passes through; for a confirmation that needs an answer,{" "}
          <a href="/components/alert-dialog">AlertDialog</a> renders it for you, with no light
          dismiss and focus on Cancel. <code>aria-labelledby</code> and{" "}
          <code>aria-describedby</code> point at Title and Description while they are mounted (never
          at a missing element). A Popup with neither a Title nor an <code>aria-label</code> is a
          development warning.
        </li>
        <li>
          There is no focus trap: <code>showModal()</code> makes the rest of the page inert. Focus
          return is the platform's; the library only steps in when the opener has been removed
          (focus goes to the Trigger if it is still there, else to the body), and when a
          library-driven close of a non-modal dialog unmounted the focused button before the dialog
          closed (focus goes to the Trigger).
        </li>
        <li>
          A dialog that opens while a Popover, Menu, listbox or NavigationMenu panel is open
          elsewhere (a timer or a server event opens it) closes that popup first, as the browser
          would: its <code>onOpenChange(false)</code> is called with <code>reason: "dismiss"</code>{" "}
          before the dialog is open, in every browser (Safari&apos;s own <code>showModal()</code>{" "}
          hides popovers without telling anyone, so the library hides them itself). If focus was
          inside that popup, it goes back to the popup&apos;s Trigger, and the dialog returns focus
          there when it closes. A popup the dialog is rendered in stays open, and so does a manual
          one (a HoverCard without <code>experimental_hint</code>, a Tooltip, the toast region); a
          HoverCard with <code>experimental_hint</code> closes like a Popover. A{" "}
          <code>&lt;dialog&gt;</code> of your own does not get this in Safari: call{" "}
          <code>hidePopover()</code> on what is open first, or use a library Dialog.
        </li>
        <li>
          For long or destructive dialogs, focus a static element so the title is heard first:{" "}
          <code>initialFocus</code> pointing at a{" "}
          <code>&lt;Dialog.Title tabIndex={"{-1}"}&gt;</code>.
        </li>
        <li>
          The Trigger is a plain button: no <code>aria-expanded</code>, no{" "}
          <code>aria-haspopup</code>. Give an icon-only Close an <code>aria-label</code>.
        </li>
      </ul>
      <Callout title="Escape cannot be turned off">
        <p>
          Browsers honour <code>cancel.preventDefault()</code> only once per user activation, so a{" "}
          <code>closeOnEscape={"{false}"}</code> prop could not keep its promise. Build "unsaved
          changes" confirmation inside the dialog: a "Discard…" button that is the Trigger of a
          nested confirm Dialog, whose own <code>Dialog.Close action</code> does the work and then
          closes the outer dialog. Never write an action that awaits the user's answer in another
          dialog: React holds every transition started while an async action is pending, so the
          confirm would never open.
        </p>
      </Callout>

      <BehaviourSection
        id="transition-types"
        summary={
          "Library mode: `fsui-dialog` plus `fsui-dialog-open` or `fsui-dialog-close`; a dismissal and a controlled change carry none unless you add them. JS-free mode starts no transitions. These types are public API: key a `transition` map on them, and add them with `addTransitionType` for a controlled change ([Transitions](/concepts/transitions#controlled)). A string `transition` is keyed on an internal per-instance type instead, which this component's own dispatch adds."
        }
      >
        <h4>ViewTransition: an exit in every engine</h4>
        <p>
          With <code>transition</code>, the Popup renders <code>&lt;ViewTransition&gt;</code> around
          the <code>&lt;dialog&gt;</code>. A library-driven open calls <code>showModal()</code> in
          the layout effect of its commit and a library-driven close calls{" "}
          <code>close(returnValue)</code> in the layout effect of its commit, so the view transition
          captures the dialog's box as <code>::view-transition-new</code> on open and{" "}
          <code>::view-transition-old</code> (with its content) on close. That is the only way a
          dialog's exit can animate in Firefox. The order example below uses it.
        </p>
        <CodeBlock>{`<Dialog.Popup transition="pop">`}</CodeBlock>
        <p>
          The string animates this dialog&apos;s own opens and closes only. A dialog you open or
          close yourself in a transition (a keyboard shortcut) needs the map{" "}
          <code>{`{ "fsui-dialog-open": "pop", "fsui-dialog-close": "pop", default: "none" }`}</code>{" "}
          and <code>addTransitionType("fsui-dialog-open")</code> in that transition (
          <a href="/concepts/transitions#controlled">recipe</a>).
        </p>
        <CodeBlock language="css">{`::view-transition-new(.pop) { animation: 180ms ease-out both pop-in; }
::view-transition-old(.pop) { animation: 140ms ease-in both pop-out; }
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}`}</CodeBlock>
        <ul>
          <li>
            Library-driven closes: a <code>Dialog.Close</code>, a <code>Dialog.Form</code> submit or
            settled action, a foreign <code>request-close</code> / <code>close</code> command; a
            controlled <code>open={"{false}"}</code> with the map and the type above. Transition
            types: <code>fsui-dialog</code> plus <code>fsui-dialog-open</code> or{" "}
            <code>fsui-dialog-close</code>; a controlled close carries none unless you add it.
          </li>
          <li>
            Dismissals (Escape, a click outside) animate with the CSS exit only: keep it next to{" "}
            <code>transition</code>. The library turns the dialog&apos;s CSS transitions off for the
            moment of its own show and hide while a view transition runs, so you need no extra rule
            (
            <a href="/concepts/transitions#css-exit">
              A popup with a CSS exit and a view transition
            </a>
            ).
          </li>
          <li>
            The <code>::backdrop</code> is not captured on its own: it is part of the page snapshot
            and leaves with the root cross-fade. A backdrop that should animate with the dialog is
            an element rendered as the Popup's first child (<code>position: fixed; inset: 0</code>;
            clicks on it are not light dismiss).
          </li>
          <li>
            A plain open with <code>transition="none"</code> starts no document view transition (the
            content mounts under the already-mounted <code>&lt;dialog&gt;</code>). A closed Popup
            that mounts in a transition (a Root inserted by one, a nested Popup mounting with the
            outer content, a table a Suspense boundary reveals) starts none either: it renders its{" "}
            <code>&lt;dialog&gt;</code> one commit after its mount, before paint (
            <a href="/concepts/transitions#closed-popups">two-step mount</a>). A Popup that is open
            when it mounts, or a mounted one that <code>&lt;Suspense&gt;</code> or{" "}
            <code>&lt;Activity&gt;</code> reveals again, runs the page cross-fade (
            <a href="https://github.com/uhyo/funstack-ui/issues/35">issue #35</a>).
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Library mode: the Trigger shows the optimistic open state (`data-open`) and `data-pending` while an open or a part's close is in flight; a dismissal is a fact and pends nothing. The Popup's content renders from the committed `open`. A Close with an `action` is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger) (`data-pending`; `aria-disabled` while it ignores a second click, the default). Every Close shows `data-pending` from the click until the close it asked for has committed, so a close that waits for `openChangeAction(false)` shows on the button the user pressed; without `action` it is never `aria-disabled`."
        }
      >
        <h4>Walkthrough (library mode)</h4>
        <Example file="DialogOrders.tsx" css="dialog.css">
          <DialogOrders />
        </Example>
        <ol>
          <li>
            Click Details: the click is cancelled (so the native command does not run), the Trigger
            gets <code>data-open</code> and <code>data-pending</code>, and{" "}
            <code>openChangeAction(true, {'{ reason: "activate", returnValue: undefined }'})</code>{" "}
            runs.
          </li>
          <li>
            The commit that sets committed <code>open</code> renders the Popup's children;{" "}
            <code>OrderDetails</code> suspends, so React holds the commit. The dialog stays closed;
            the Trigger keeps spinning.
          </li>
          <li>
            The data arrives: the content commits and <code>showModal()</code> runs in the same
            commit's layout effect, so the platform focuses fully rendered content (here the Close
            button, through <code>initialFocus</code>).
          </li>
          <li>
            Close it with the Close button: the click is cancelled, the Trigger shows{" "}
            <code>data-pending</code> while{" "}
            <code>openChangeAction(false, {'{ reason: "activate", returnValue: "done" }'})</code>{" "}
            runs, then the dialog closes in a view transition (the <code>transition</code> prop), in
            Firefox too. Escape or a click on the backdrop (<code>lightDismiss</code>) are
            dismissals: the browser closes the dialog at once and the Root calls{" "}
            <code>onOpenChange(false, {'{ reason: "dismiss" }'})</code> in the same event, with
            nothing pending. The second open is instant (the data is cached).
          </li>
          <li>
            If the opening action rejects, the error reaches the Error Boundary above the Root and
            the dialog never opens.
          </li>
        </ol>
        <p>
          To open now and show a skeleton instead, put a <code>&lt;Suspense&gt;</code> boundary
          inside the Popup: a newly mounted boundary shows its fallback immediately.
        </p>
        <Callout kind="warning" title="A part's close is yours to refuse; a dismissal's is not">
          <p>
            A close a part asks for waits for <code>openChangeAction(false)</code>: a controlled
            parent that keeps <code>open</code> gets a plain snap-back, and the dialog never blinks
            (for example "the save failed, keep editing", checked through{" "}
            <code>details.returnValue</code>). A dismissal is already done when{" "}
            <code>onOpenChange</code> runs: a parent that does not adopt <code>false</code> gets the
            dialog re-opened at once, and the user sees it close and come back (a modal dialog takes
            focus back; a non-modal one leaves focus where the dismissal put it). Adopt a
            dismissal's <code>false</code> directly in <code>onOpenChange</code> (not in{" "}
            <code>startTransition</code>, not after an <code>await</code>). If the user dismisses
            the dialog while a part's close is still running, <code>onOpenChange</code> hears it at
            once and that close is superseded: a later veto of it changes nothing. Neither is a way
            to ask the user first: an action must never await input, so build confirmation inside
            the dialog (see the callout above).
          </p>
        </Callout>
        <p>
          Library mode, with <code>open</code> or an <code>openChangeAction</code>: an open also
          waits for any other action pending in the app. An uncontrolled Root with no{" "}
          <code>openChangeAction</code> does not wait, and neither does a JS-free dialog. To open a
          controlled dialog from your own code while a save runs, a keyboard shortcut for example,
          set <code>open</code> with an urgent update. See{" "}
          <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>
          .
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Content that suspends holds the open: the dialog stays closed with the Trigger pending, then opens once, complete. A `<Suspense>` inside the Popup opens at once with a skeleton instead."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'JS-free mode: the browser owns everything through Invoker Commands. Library mode: opening and a close asked for by a part are requests (`openChangeAction`); a dismissal (Escape, Android back, a click outside) is the browser\'s, a fact: the dialog closes at once, `onOpenChange(false)` is called with `reason: "dismiss"`, and a controlled parent that keeps `open` gets it re-opened at once. Dismissals animate with CSS only.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'JS-free mode: everything for a modal dialog: open (`command="show-modal"`), Escape, Close buttons without `action` (`command="request-close"`; one with `action` does nothing until hydration), `<form method="dialog">`, focus and focus return, `autoFocus` in server-rendered markup, CSS animation; a `Dialog.Form` with a Server Function action submits with React\'s progressive enhancement. Hydration adds `initialFocus`, `lightDismiss` and closing after a form action. A non-modal dialog needs JavaScript to open. Library mode: the Trigger opens the dialog natively, but its content is not in the HTML; on hydration it is reconciled with one `openChangeAction(true)` call (`reason: "platform"`) and the content mounts.'
        }
      >
        <h4>
          The <a href="/concepts/browser-owned-state#platform-path">platform paths</a>
        </h4>
        <ul>
          <li>
            <strong>Before hydration, JS-free mode:</strong> everything works, including{" "}
            <code>autoFocus</code> in server-rendered markup and <code>Dialog.Form</code> with a
            Server Function action (React's progressive enhancement). After hydration, and for
            content React renders on the client, use <code>initialFocus</code>: React does not write{" "}
            <code>autofocus</code> on client-rendered elements. In Safari, a JS-free modal dialog
            opened by the browser hides an open Popover, Menu or listbox without its events, so that
            popup keeps its open state (a library-mode Dialog closes them itself first).
          </li>
          <li>
            <strong>Before hydration, library mode:</strong> the Trigger already carries the
            command, so a click opens the dialog natively, but the content is not in the HTML yet.
            On hydration the Popup finds the dialog open and dispatches{" "}
            <code>openChangeAction(true, {'{ reason: "platform" }'})</code> with no event; the
            content mounts into the open dialog. If the action rejects or a controlled parent
            refuses, the dialog closes again. A dialog whose pre-hydration experience matters
            belongs in JS-free mode.
          </li>
          <li>
            <strong>Foreign invokers:</strong> in library mode, any{" "}
            <code>&lt;button commandfor command="show-modal"&gt;</code> (or{" "}
            <code>"request-close"</code> / <code>"close"</code>) pointing at the dialog goes through
            the library too, as the Trigger and Close parts do; a close command's <code>value</code>{" "}
            becomes the <code>returnValue</code>.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <Example file="DialogProfile.tsx" css="dialog.css">
        <DialogProfile />
      </Example>
      <ol>
        <li>
          Submit: React runs the form action; <code>useFormStatus().pending</code> is true in the
          Save button. The dialog stays open.
        </li>
        <li>
          The action resolves and the name updates in a transition. When the form's pending state
          ends, the Form asks the Root to close the dialog with the submitter's <code>value</code> (
          <code>"save"</code>): <code>openChangeAction(false)</code> runs with{" "}
          <code>reason: "activate"</code>, then the dialog closes.
        </li>
        <li>
          A name containing "fail" rejects: the Error Boundary inside the Popup shows the error and
          the dialog stays open. A boundary above the Root would unmount the dialog instead.
        </li>
      </ol>
      <p>
        For a single "run this, then close" button without a form, such as Delete, use{" "}
        <code>Dialog.Close action</code>: it shows <code>data-pending</code> on the button and
        closes when the action resolves.
      </p>
      <p>
        In library mode a <code>method="dialog"</code> submit is a library-owned close too, with the
        submitter's <code>value</code>, after your own <code>onSubmit</code> ran. To leave such a
        form to the browser, call <code>event.stopPropagation()</code> in its <code>onSubmit</code>:
        the dialog then closes natively and <code>onOpenChange</code> hears it as a{" "}
        <code>reason: "dismiss"</code> fact.
      </p>

      <h4>Server Functions</h4>
      <p>
        The dialog's action and the <a href="/concepts/action-props#form-channel">form channel</a>{" "}
        are independent, and both usable from a Server Component:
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
      <p>
        <code>openChangeAction</code> is a per-dialog action with the Trigger's pending state;{" "}
        <code>onOpenChange</code> is called and not awaited, nothing pends for it, and its rejection
        goes to <code>reportError</code>; <code>Dialog.Form action</code> is React's form action
        with React's <code>useFormStatus</code>. The Form only observes the form channel to close
        the dialog afterwards; it never wraps your function and never reports form pending as the
        dialog's.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4 id="opened-by-the-app">Controlled, opened by your app</h4>
      <CodeBlock>{`const [open, setOpen] = useState(false);

// The handler alone: Escape and the Close part both close at once.
<Dialog.Root open={open} onOpenChange={setOpen}>
  <Dialog.Popup>...</Dialog.Popup>
</Dialog.Root>`}</CodeBlock>
      <p>
        For a dialog your app opens itself (a menu item, a shortcut, a route), pass{" "}
        <code>open</code> and <code>onOpenChange</code> and no <code>openChangeAction</code>. Open
        it with a plain <code>setOpen(true)</code> from your own event handler, not from another
        part&apos;s action: state set in an action waits for every action pending in the app (
        <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>;
        from a menu:{" "}
        <a href="/components/menu#open-from-item">Open a dialog or navigate from an item</a>).
      </p>
      <p>
        With no <code>openChangeAction</code> there is nobody to ask, so a Close part (and a{" "}
        <code>Dialog.Form</code> submission) closes the dialog in the click and tells{" "}
        <code>onOpenChange(false, {'{ reason: "activate", returnValue }'})</code>, also while a save
        is pending elsewhere: nothing waits, nothing is pending. What this shape costs:
      </p>
      <ul>
        <li>
          No veto: a parent that keeps <code>open</code> at <code>true</code> sees the dialog close
          and open again, as after Escape.
        </li>
        <li>
          The close animates with your CSS exit, not the Popup&apos;s <code>transition</code>.
        </li>
        <li>
          A <code>Dialog.Trigger</code> does nothing there (a development warning says so). For a
          dialog with a Trigger, or a close you want to be asked about, add{" "}
          <code>{"openChangeAction={setOpen}"}</code>: then a Close part is a request, runs in the
          Root&apos;s transition and waits for a save pending elsewhere (about 1.4 s with a 1.5 s
          save, Chromium and Firefox), while Escape still closes at once. An urgent{" "}
          <code>setOpen(false)</code> of your own closes it at once even while that request is held.
        </li>
      </ul>
      <p>
        <strong>Closing and reopening at once does not reset focus.</strong> Initial focus runs when
        the <code>&lt;dialog&gt;</code> opens. A "Next" or "Save &amp; open next" button that sets{" "}
        <code>open</code> to <code>false</code> and then back to <code>true</code> in the same
        handler commits no change, so the dialog never closes: the content changes, and focus stays
        where it was. A short gap (a <code>setTimeout(…, 0)</code>) may not close it either, because
        the Popup applies <code>open</code> to the element in a deferred render that the reopen can
        overtake. If the next record should start with focus somewhere, move focus yourself when its
        content has rendered. Also, don&apos;t natively disable the focused button while it saves:
        Chromium and Firefox move focus to <code>&lt;body&gt;</code> when a focused button becomes
        disabled, here inside an open modal dialog. Use a <a href="/components/button">Button</a>{" "}
        with an <code>action</code>, which stays focusable while it is pending.
      </p>
      <h4>Branch on how it closed</h4>
      <CodeBlock>{`<Dialog.Root
  defaultOpen={false}
  openChangeAction={(open, { reason, returnValue }) => {
    if (!open && reason === "activate" && returnValue === "delete") deleteDraft();
  }}
>`}</CodeBlock>
      <p>
        A <code>&lt;ViewTransition&gt;</code> that mounts inside a transition runs the page
        cross-fade (<a href="/concepts/transitions#transition-prop">the transition prop</a>, issue{" "}
        <a href="https://github.com/uhyo/funstack-ui/issues/35">#35</a>). In a library-mode dialog
        that happens when the content mounts parts that render one, such as a control with{" "}
        <code>transition</code> set. A nested Dialog that is closed at that moment does not: a
        closed Popup mounts in two steps (
        <a href="/concepts/transitions#closed-popups">two-step mount</a>).
      </p>
    </DocPage>
  );
}
