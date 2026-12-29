import { DocPage } from "../components/DocPage.js";
import { GITHUB_URL, ISSUES_URL } from "../navigation.js";

const issue = (n: number) => `${GITHUB_URL}/issues/${n}`;

export function RoadmapPage() {
  return (
    <DocPage
      title="Roadmap & changelog"
      description="Where FUNSTACK UI is heading, and where to follow changes."
    >
      <p className="page-intro">
        FUNSTACK UI is in beta; releases are on npm. Planning happens in{" "}
        <a href={ISSUES_URL}>GitHub issues</a>; this page is a short summary.
      </p>

      <h3 id="stability">Stability</h3>
      <p>
        The current releases are betas (<code>0.1.0-beta.N</code>). A beta means the API is believed
        complete and has been tried by building apps with it, but nobody uses it in production yet.
      </p>
      <ul>
        <li>
          Breaking changes are still allowed during the beta. Each one is listed in the release
          notes with a migration note.
        </li>
        <li>
          There is no deprecation period: a breaking change takes effect in the release that
          announces it. Read the release notes before you upgrade.
        </li>
      </ul>
      <p>
        An <code>experimental_*</code> prop is removed once its platform feature ships in every
        engine (see <a href="/concepts/experimental">Experimental features</a>). That removal is a
        breaking change too, and it is listed the same way.
      </p>

      <h3>Changelog</h3>
      <p>
        Betas are published on npm under the <code>beta</code> dist-tag. Until 1.0, each release
        also moves the <code>latest</code> dist-tag, so <code>npm install @funstack/ui</code>{" "}
        installs the newest release. Each release is listed on{" "}
        <a href={`${GITHUB_URL}/releases`}>GitHub Releases</a>; between releases, the{" "}
        <a href={`${GITHUB_URL}/commits/master`}>commit history</a> is the changelog.
      </p>

      <h3>Behaviour changes</h3>
      <p>
        Changes an upgrade may notice, newest first. Each component page documents the current
        behaviour.
      </p>
      <ul>
        <li>
          <strong>A commit action is never called with an invalid value</strong> (
          <a href={issue(329)}>#329</a>;{" "}
          <a href="/concepts/action-props#commit-valid">A commit action gets only valid values</a>).
          This changes the <code>valueCommitAction</code> of TextField, NumberField and Slider, and
          the <code>completeAction</code> of OTPField.
          <ul>
            <li>
              Their <code>details</code> no longer have <code>valid</code>. Delete{" "}
              <code>if (!details.valid) return;</code>.
            </li>
            <li>
              Invalid text now stays in a controlled field too. For an action that must hear it,
              remove the constraint and check the text in the action, with{" "}
              <code>details.keepDraft(message)</code>.
            </li>
            <li>
              A NumberField without a <code>step</code> accepts every number, also in a form. Set{" "}
              <code>{"step={1}"}</code> for whole numbers only.
            </li>
          </ul>
        </li>
        <li>
          <strong>A Form that mounts again starts without the last errors</strong> (
          <a href={issue(329)}>#329</a>; <a href="/components/field#dialog-form">In a Dialog</a>).
          If <code>useActionState</code> is above a dialog, the next open no longer shows the errors
          of the last submission on an empty form.
        </li>
        <li>
          <strong>A button that is disabled while it has focus keeps the focus</strong> (
          <a href={issue(329)}>#329</a>), as with <code>{"disabled={saving}"}</code>. Until focus
          leaves it, it has <code>{'aria-disabled="true"'}</code> and no native{" "}
          <code>disabled</code>, and does nothing for a click or a key. This holds for{" "}
          <code>Button</code>, <code>Form.Submit</code>, Triggers, Close parts and every other
          button of the library. Style <code>[data-disabled]</code> and not <code>:disabled</code>.
        </li>
        <li>
          If the <code>onOpenChange</code> of a controlled overlay returns a promise, a dismissed
          popup stays closed until the promise settles (<a href={issue(329)}>#329</a>). Before, the
          popup came back during the <code>await</code>.
        </li>
        <li>
          <strong>One callback is enough for an overlay</strong> (<a href={issue(329)}>#329</a>;{" "}
          <a href="/concepts/browser-owned-state#controlled-open">Requests and facts</a>).
          <ul>
            <li>
              An overlay with <code>openChangeAction</code> and no <code>onOpenChange</code> now
              calls the action for a dismissal too, with <code>false</code> and{" "}
              <code>{'reason: "dismiss"'}</code>. If the action does work for every{" "}
              <code>false</code>, such as a save, check <code>details.reason</code>. An overlay with
              both props still calls <code>onOpenChange</code> for a dismissal.
            </li>
            <li>
              A dismissed overlay is no longer shown again before your state has had time to change.
              A router's setter or <code>startTransition</code> therefore works in both callbacks.
              If you keep <code>{"open={true}"}</code> while another action is pending, the popup
              comes back when that action has finished. <code>details.reject()</code> in{" "}
              <code>openChangeAction</code> brings it back at once.
            </li>
            <li>
              A controlled overlay with <code>onOpenChange</code> and no{" "}
              <code>openChangeAction</code> now calls the handler with <code>true</code> when a
              Trigger or a key asks for an open. Before, such an open did nothing. Check the first
              argument if the handler assumes a close.
            </li>
            <li>
              The development warning for a controlled overlay is logged only if both props are
              missing.
            </li>
          </ul>
        </li>
        <li>
          While the close that a <code>Dialog.Form</code>, an <code>AlertDialog.Form</code> or a{" "}
          <code>Drawer.Form</code> asked for waits for an <code>openChangeAction</code>, a second
          submit with the same data is ignored (<a href={issue(329)}>#329</a>).
        </li>
        <li>
          <strong>A double click runs an action once</strong> (<a href={issue(329)}>#329</a>).{" "}
          <code>whilePending</code> is now <code>{'"ignore"'}</code> by default on every part that
          has it: also on a <code>Button</code>, and on a <code>Menu.Item</code> and a{" "}
          <code>Toast.Action</code> with <code>{"closeOnActivate={false}"}</code>. If every click of
          an async action must run, set <code>{'whilePending="run"'}</code>. Synchronous actions
          still run on every click. <code>Form.Root</code> has the prop too: while a submission is
          pending, a second submit with the same data is ignored, and one with changed data runs.{" "}
          <code>aria-disabled</code> now follows the promise of the action, and no longer{" "}
          <code>data-pending</code>. A Close part and a <code>Menu.Item</code> also wait for the
          close after their action, so a second click cannot run the action again while{" "}
          <code>openChangeAction</code> is pending.
        </li>
        <li>
          <strong>A failed action never removes your UI</strong> (<a href={issue(329)}>#329</a>).
          The error of an action that throws or rejects goes to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>, and no longer to an Error
          Boundary. Without a provider, it goes to <code>reportError</code>. A failed save of a
          TextField or a NumberField keeps the typed text as an unsaved draft; call{" "}
          <code>details.reject()</code> to go back to the saved one. A <code>Dialog.Form</code>, an{" "}
          <code>AlertDialog.Form</code> and a <code>Drawer.Form</code> with a function{" "}
          <code>action</code> stay open with their values when the action throws. To keep the old
          behaviour, throw the error again in <code>onError</code>. An action that rejects with an{" "}
          <code>AbortError</code> rolls back and is not reported.
        </li>
        <li>
          <a href="/concepts/action-props#reject">
            <code>details.reject()</code>
          </a>{" "}
          (<a href={issue(207)}>#207</a>): an action that catches its own error and calls it before
          it settles is treated as rejected (the optimistic value reverts, uncontrolled state is not
          written, a menu, toast or dialog stays open, an overlay keeps its <code>open</code>)
          without reaching an Error Boundary or <code>reportError</code>. Types: every action
          prop&apos;s <code>details</code> is now <code>Details &amp; Rejectable</code> (
          <code>ChangeAction</code> included); the named details types are unchanged, and handlers
          have no <code>reject</code>. A rejecting <code>Toast.Action</code> reaches the boundary
          above the Action part, as it always did; the docs now say so (they said &quot;above the
          Viewport&quot;) and recommend a boundary around the Action.
        </li>
        <li>
          <a href="/components/text-field">TextField</a> in a textarea: Ctrl+Enter / Cmd+Enter
          commits, as a blur does, and is always prevented; it submits no form, and Enter is still a
          new line (<a href={issue(196)}>#196</a>). <code>type="search"</code> stays unsupported;
          the development warning now points to <code>type="text"</code> with{" "}
          <code>role="searchbox"</code> and <code>enterKeyHint="search"</code> (
          <a href={issue(197)}>#197</a>).
        </li>
        <li>
          New component <a href="/components/text-field">TextField</a> (
          <a href={issue(181)}>#181</a>): a text field that saves itself. The typed text is a draft;
          blur or Enter commits it through <code>valueCommitAction</code> with{" "}
          <code>data-pending</code>, a refused save shows the saved text again, and Escape with an
          edited draft puts the saved text back. Transition types <code>fsui-text-field*</code>.{" "}
          <code>type="search"</code> is not supported in this version.
        </li>
        <li>
          NumberField&apos;s Escape reverts an edited draft (<a href={issue(181)}>#181</a>): with
          typed text that differs from the value&apos;s, the first Escape now shows the value again
          and is consumed, so an enclosing Dialog or Popover stays open; the next Escape closes it.
          Before, the first Escape closed the layer and the draft was lost with it. With no edited
          draft nothing changes.
        </li>
        <li>
          Escape on a Tooltip, HoverCard or toast is no longer lost to a{" "}
          <code>stopPropagation()</code> (<a href={issue(194)}>#194</a>). A handler that stops the
          Escape, a React <code>onKeyDown</code> anywhere around the focus included, used to leave a
          shown tooltip or card open, keep a toast, and let a tooltip&apos;s or card&apos;s coming
          open go ahead; they now close (or cancel) all the same, as a non-modal Dialog already did.
          Keep one open with <code>preventDefault()</code>. One order change: with focus in a toast
          and a tooltip or card showing elsewhere, the first Escape now closes the tooltip or card
          and the next one the toast (before, the toast went first).
        </li>
        <li>
          A Close part (<code>Dialog.Close</code>, <code>Popover.Close</code>,{" "}
          <code>Drawer.Close</code>, <code>AlertDialog.Cancel</code>,{" "}
          <code>AlertDialog.Action</code>) without <code>action</code> now has{" "}
          <code>data-pending</code> and <code>state.pending</code> from the click until the close it
          asked for has committed, as one with <code>action</code> and a <code>Menu.Item</code>{" "}
          already did (<a href={issue(183)}>#183</a>): a Cancel clicked while the confirm runs shows
          the wait. A synchronous close shows it for one commit; delay a spinner in CSS. A{" "}
          <code>Menu.Item</code> without <code>action</code> no longer renders{" "}
          <code>aria-disabled="true"</code> while the menu&apos;s close waits.
        </li>
        <li>
          Accordion and Collapsible tell their own <code>open</code> writes from the browser&apos;s
          by the value they last wrote or read (<a href={issue(175)}>#175</a>): a{" "}
          <code>{"<details>"}</code> re-opened by the browser while its close is pending is now
          dispatched with <code>reason: "platform"</code> instead of being taken for an echo.
        </li>
        <li>
          New component <a href="/components/menubar">Menubar</a> (<a href={issue(170)}>#170</a>): a{" "}
          <code>{'<div role="menubar">'}</code> around ordinary <code>Menu.Root</code>s. A{" "}
          <code>Menu.Trigger</code> inside it renders <code>role="menuitem"</code>, and its{" "}
          <code>disabled</code> renders <code>aria-disabled</code> (it stays focusable); outside a
          bar nothing changes.
        </li>
        <li>
          New component <a href="/components/navigation-menu">NavigationMenu</a> (
          <a href={issue(170)}>#170</a>): a site's main navigation as the disclosure pattern, each
          panel a <code>popover="auto"</code> next to its <code>popovertarget</code> button. It
          needs no JavaScript by default; after hydration focus leaving a panel and a followed{" "}
          <code>NavigationMenu.Link</code> close it. A panel whose content loads on open opts into
          library mode (<code>openChangeAction</code>, transition types{" "}
          <code>fsui-navigation-menu*</code>). Hover opening and arrow keys are not in this version.
        </li>
        <li>
          Direction and locale are decided (<a href={issue(172)}>#172</a>,{" "}
          <a href={issue(188)}>#188</a>): <code>dir</code> is the only direction switch and there is
          no provider; <code>locale</code> is a prop of each Root that formats. See{" "}
          <a href="/concepts/direction-and-locales">Direction and locales</a>.{" "}
          <code>OTPField.Root</code> now renders <code>dir="ltr"</code> unless you pass{" "}
          <code>dir</code>, so inside an RTL page its boxes no longer mirror. <code>locale</code> on{" "}
          <code>Progress.Root</code> and <code>Meter.Root</code> also takes a list of tags (
          <code>string | readonly string[]</code>), as on NumberField.
        </li>
        <li>
          New component <a href="/components/drawer">Drawer</a> (<a href={issue(168)}>#168</a>): a
          Dialog attached to an edge (<code>side</code>, rendered as <code>data-side</code>) that
          the user can swipe back to it with mouse, pen or touch. The swipe writes{" "}
          <code>data-swiping</code> and <code>--drawer-swipe-x</code> / <code>-y</code> /{" "}
          <code>-progress</code> for your CSS, finishes the slide, and closes the drawer as a
          dismissal reported to <code>onOpenChange</code>. Its transition types are{" "}
          <code>fsui-drawer*</code>. Snap points and the pull from a scrolled-to-top list are not in
          this version.
        </li>
        <li>
          New component <a href="/components/otp-field">OTPField</a> (<a href={issue(171)}>#171</a>
          ): a one-time-code field that is one <code>autocomplete="one-time-code"</code> input drawn
          as a row of boxes, with <code>completeAction</code> for the complete code,{" "}
          <code>submitOnComplete</code> and <code>experimental_webOTP</code>.
        </li>
        <li>
          New component <a href="/components/avatar">Avatar</a> (<a href={issue(171)}>#171</a>), and
          a <a href="/components/scroll-area">Scroll areas</a> recipe page instead of a ScrollArea
          part.
        </li>
        <li>
          A <code>Dialog.Close</code> or <code>Popover.Close</code> with an <code>action</code> no
          longer renders <code>commandfor</code> / <code>command</code> (
          <a href={issue(182)}>#182</a>). A click before hydration used to close the dialog or
          popover natively without running the action; it now does nothing until the page has
          hydrated, and then runs the action and closes. A Close without <code>action</code> is
          unchanged (a native invoker). Selectors on <code>[command]</code> no longer match such a
          button.
        </li>
        <li>
          New component <a href="/components/alert-dialog">AlertDialog</a> (
          <a href={issue(167)}>#167</a>): a Dialog with <code>role="alertdialog"</code>, no light
          dismiss and focus on Cancel, whose <code>Action</code> runs an async action and closes
          when it resolves. Development messages of a Dialog part outside its Root now name the Root
          of its own namespace.
        </li>
        <li>
          New component <a href="/components/separator">Separator</a> (<a href={issue(169)}>#169</a>
          ). <code>Field.Control</code> no longer throws outside a <code>Field.Root</code>: it
          renders the plain control and accepts <code>id</code>. A Slider's Track and Thumb and
          NumberField's Increment / Decrement no longer move or dispatch inside a{" "}
          <code>{"<fieldset disabled>"}</code> (<a href={issue(180)}>#180</a>); before, a drag or a
          press still changed the value although the browser had disabled the inputs.
        </li>
        <li>
          New component <a href="/components/multi-select">MultiSelect</a> (
          <a href={issue(165)}>#165</a>). <code>{"<Select.Root multiple>"}</code>, already a type
          error, no longer reaches the <code>{"<select>"}</code>: the attribute is dropped with a
          development warning that names MultiSelect. <code>Field.Label</code> focuses a button
          control (MultiSelect's Trigger) instead of clicking it.
        </li>
        <li>
          A disabled <code>Button</code> whose click the browser acts on (<code>type="submit"</code>{" "}
          or <code>"reset"</code>, the <code>formAction</code> default, <code>commandfor</code> /{" "}
          <code>popoverTarget</code>, with or without <code>action</code>) keeps native{" "}
          <code>disabled</code> also with a component or <code>&lt;input&gt;</code>{" "}
          <code>render</code>, as <code>Form.Submit</code> does; it used to render{" "}
          <code>aria-disabled</code>, which does not stop a submission or command before hydration (
          <a href={issue(158)}>#158</a>). Inside a <code>Toolbar.Root</code> or with{" "}
          <code>focusableWhenDisabled</code> nothing changes. A natively disabled{" "}
          <code>Button</code>, <code>Dialog.Close</code>, <code>Popover.Close</code> or{" "}
          <code>Toast.Action</code> that is also pending no longer adds <code>aria-disabled</code>:
          native <code>disabled</code> wins. A disabled JS-free Trigger or Close of a Dialog or
          Popover rendered as a host link renders <code>aria-disabled</code> instead of a
          meaningless <code>disabled</code> attribute, and its click is cancelled (the link no
          longer navigates after hydration).
        </li>
        <li>
          Three alignments with the library-wide rules (<a href={issue(157)}>#157</a>):
          <ul>
            <li>
              Accordion in multiple mode passes <code>valueChangeAction</code> its open items in
              document order also when an Item mounted later (inserted between others, or behind a
              Suspense boundary); such an Item used to sort last. In exclusive mode, of several
              items opened before hydration the first in the document wins.
            </li>
            <li>
              <code>Toast.Action</code> and <code>Toast.Close</code> render{" "}
              <code>data-disabled</code> when <code>disabled</code>, and on a link or component{" "}
              <code>render</code> <code>aria-disabled="true"</code> with a cancelled click (a
              disabled link no longer navigates); their state has a new <code>disabled</code> field.{" "}
              <code>Form.Submit</code> with a host element that is not a <code>&lt;button&gt;</code>{" "}
              or <code>&lt;input&gt;</code> (<code>render={"{<a />}"}</code>) renders{" "}
              <code>aria-disabled</code> with a cancelled click instead of a meaningless{" "}
              <code>disabled</code> attribute.
            </li>
            <li>
              <code>Form.Root</code> passes the rejection of a submission that a later one
              superseded, or of one that settles after the form unmounted or was hidden, to{" "}
              <code>reportError</code> (a window <code>error</code> event) instead of dropping it.
              The latest submission&apos;s rejection still reaches the Error Boundary.
            </li>
          </ul>
        </li>
        <li>
          A popup with both a CSS exit and <code>transition</code> no longer needs the rule{" "}
          <code>html:active-view-transition .my-popup {"{ transition: none; }"}</code> (
          <a href={issue(147)}>#147</a>;{" "}
          <a href="/concepts/transitions#css-exit">A popup with a CSS exit and a view transition</a>
          ). While a view transition runs, the library turns the popup&apos;s CSS transitions off
          for the moment of its own show or hide, with an inline{" "}
          <code>transition: none !important</code> that it removes right after. The rule is not
          needed: remove it. Keeping it breaks nothing, but an unrelated view transition of the page
          then still cuts a dismissal&apos;s CSS fade.
        </li>
        <li>
          <strong>Breaking:</strong> requests and facts (<a href={issue(148)}>#148</a>;{" "}
          <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a>). On{" "}
          <code>Popover.Root</code>, <code>Menu.Root</code>, <code>Combobox.Root</code> and{" "}
          <code>Dialog.Root</code>:
          <ul>
            <li>
              <code>openChangeAction</code> is no longer called for a close the library did not
              perform on request: Escape, a click outside, focus leaving the popup, a parent menu
              closing its submenu, your own invoker button closing the popup, script{" "}
              <code>hidePopover()</code> / <code>close()</code>, and so on. These closes are{" "}
              <a href="/concepts/action-props#fact">facts</a>, reported to the new{" "}
              <code>onOpenChange</code> instead. Code that checks <code>reason === "dismiss"</code>{" "}
              inside <code>openChangeAction</code> must move to <code>onOpenChange</code>.
            </li>
            <li>
              A controlled Root needs <code>onOpenChange</code> as well:{" "}
              <code>
                open={"{open}"} openChangeAction={"{setOpen}"} onOpenChange={"{setOpen}"}
              </code>
              . Without it the popup re-opens after every dismissal (development warns); a Menu
              re-opened this way leaves focus where the dismissal put it (
              <a href={issue(155)}>#155</a>).
            </li>
            <li>
              <code>onOpenChange</code> must set state directly, not in <code>startTransition</code>{" "}
              and not after an <code>await</code>.
            </li>
            <li>
              A dismissal is no longer pending: no <code>data-pending</code> on the Trigger,{" "}
              <code>state.pending</code> stays <code>false</code>, the committed state is{" "}
              <code>false</code> at once, and the callback is not awaited.
            </li>
            <li>
              A dismissal starts no view transition and carries no{" "}
              <code>fsui-&lt;component&gt;-close</code> type: <code>transition</code> on a Popup
              animates opens and the closes a part asks for; a dismissal is animated by CSS only.
            </li>
            <li>
              A controlled Root that keeps <code>open={"{true}"}</code> after a dismissal is
              re-opened at once, not after the callback settled.
            </li>
            <li>
              Errors: a failing dismissal callback no longer reaches an Error Boundary; a rejected
              promise returned from <code>onOpenChange</code>, or a throw, goes to{" "}
              <code>reportError</code>.
            </li>
            <li>
              A dismissal during a pending close is reported at once; a request that was in flight
              is superseded (its rejection goes to <code>reportError</code>).{" "}
              <code>Dialog.Root</code> no longer holds such a dismissal back.
            </li>
            <li>
              A Server Function passed to <code>openChangeAction</code> no longer hears dismissals;
              pass it to <code>onOpenChange</code> too.
            </li>
            <li>
              JS-free mode (Popover, Dialog): <code>onOpenChange</code> on the Root selects library
              mode.
            </li>
          </ul>
          Not changing: a popup opened before hydration is still a request,{" "}
          <code>openChangeAction(true, {'{ reason: "platform" }'})</code>. Two closes keep{" "}
          <code>reason: "dismiss"</code> and stay requests to <code>openChangeAction</code>: the
          pointer leaving a hover-opened submenu, and lost interest while an{" "}
          <code>interestfor</code> open is still pending.
        </li>
        <li>
          <strong>Breaking:</strong> <code>toast({"{ closeAction }"})</code> is renamed{" "}
          <code>onClose</code>. It is called synchronously when the toast closes, is not awaited, no
          longer holds other transitions, and its rejection goes to <code>reportError</code> instead
          of the Error Boundary above the Viewport (<a href={issue(148)}>#148</a>).
        </li>
        <li>
          <code>Combobox.Root</code>'s <code>onInputValueChange</code> may return a promise: the
          development warning is gone, and a rejection or a throw goes to <code>reportError</code>.
          Every <code>on*</code> handler the library defines follows that rule (
          <a href="/concepts/action-props#handlers">Action props</a>, <a href={issue(148)}>#148</a>
          ).
        </li>
        <li>
          <strong>Breaking:</strong> a pending <code>Button</code> no longer ignores clicks or
          renders <code>aria-disabled="true"</code>: every click, Enter or Space runs its{" "}
          <code>action</code> (or submits its function <code>formAction</code>) again. Add{" "}
          <code>whilePending="ignore"</code> to keep the old behaviour, for a Save, Pay or Delete
          that must not run twice. A <code>Menu.Item</code> with{" "}
          <code>{"closeOnActivate={false}"}</code> and a <code>Toast.Action</code> with{" "}
          <code>{"closeOnSettle={false}"}</code> now run every activation too. The Close parts, a
          closing <code>Menu.Item</code> and a closing <code>Toast.Action</code> still ignore a
          second activation by default; <code>whilePending="run"</code> opts out. In{" "}
          <code>"run"</code> mode the runs overlap, so an older run's rejection goes to{" "}
          <code>reportError</code> (<a href={issue(146)}>#146</a>).
        </li>
        <li>
          An action that rejects after its component unmounted (a <code>Toast.Action</code> whose
          toast was closed meanwhile, a <code>Menu.Item</code> whose menu closed) or while it is
          hidden (an <code>&lt;Activity&gt;</code>, a closed <code>keepMounted</code> overlay, a
          Suspense boundary showing its fallback) is passed to the global <code>reportError</code>{" "}
          instead of being lost (<a href={issue(152)}>#152</a>).
        </li>
        <li>
          Resetting the form of an uncontrolled CheckboxGroup while a change is pending lands on the
          default even when a pending change rejects later (<a href={issue(151)}>#151</a>).
        </li>
        <li>
          When an older action rejects after a newer one started, the rejection no longer replaces
          the component with the Error Boundary: it is passed to the global <code>reportError</code>{" "}
          (a window <code>error</code> event) and the UI keeps the newer intent. The latest action's
          rejection still reaches the Error Boundary (<a href={issue(145)}>#145</a>).
        </li>
        <li>
          Uncontrolled CheckboxGroup, and ToggleGroup and Accordion without <code>exclusive</code>,
          no longer commit a change whose action rejected when a later change's action resolved (
          <a href={issue(150)}>#150</a>
          ).
        </li>
        <li>
          <strong>Breaking (types):</strong> <code>Combobox.Input</code> owns <code>onFocus</code>,
          which is no longer in its props type; use <code>onFocusCapture</code> to react to focus (
          <a href={issue(132)}>#132</a>).
        </li>
        <li>
          A <code>Combobox.Trigger</code> that is disabled but stays focusable (a component{" "}
          <code>render</code> with <code>aria-disabled</code>) is no invoker, like the other overlay
          Triggers: it renders <code>aria-expanded</code> and no <code>popovertarget</code>, and
          pressing it while the listbox is shown light-dismisses it (<a href={issue(132)}>#132</a>).
        </li>
        <li>
          A Popover opened by an <code>interestfor</code> button that is not its Trigger (Chromium)
          hides when interest is lost, reported as <code>"dismiss"</code> (
          <a href={issue(127)}>#127</a>).
        </li>
        <li>
          Pressing a button of yours that targets an open Menu or Combobox (a{" "}
          <a href="/concepts/browser-owned-state#foreign-invoker">foreign invoker</a>) no longer
          moves focus out of it first; the button's own close is the only close (
          <a href={issue(126)}>#126</a>).
        </li>
        <li>
          A foreign <code>popovertarget</code> button that closes a Popover, Menu or Combobox is
          reported as <code>"activate"</code> instead of <code>"dismiss"</code> (
          <a href={issue(125)}>#125</a>).
        </li>
        <li>
          <strong>Breaking:</strong> <code>Popover.Trigger</code>, <code>Menu.Trigger</code>,{" "}
          <code>Menu.SubmenuTrigger</code> and <code>Combobox.Trigger</code> name their popup with{" "}
          <code>popovertarget</code> instead of <code>commandfor</code> +{" "}
          <code>command="toggle-popover"</code>, and a <code>&lt;button&gt;</code> Trigger renders
          no <code>aria-expanded</code>: every browser exposes the popup's state on it. Move CSS
          from <code>[aria-expanded="true"]</code> to <code>[data-open]</code> (now also written in
          Popover's JS-free mode), or to <code>:has(+ :popover-open)</code> on a page that never
          hydrates. A Trigger rendered as a link or another element through <code>render</code>{" "}
          keeps <code>aria-expanded</code>. Replace <code>[commandfor]</code> selectors on these
          Triggers with <code>[data-open]</code> or a class of your own. <code>commandfor</code>,{" "}
          <code>command</code>, <code>popoverTarget</code> and <code>popoverTargetAction</code> are
          owned by these Triggers (<a href={issue(121)}>#121</a>).
        </li>
        <li>
          Clicking the Trigger of an open Menu or Combobox is a library-owned close on every engine:
          the popup stays shown with <code>data-pending</code> until{" "}
          <code>openChangeAction(false)</code> settles, and the exit view transition runs (
          <a href={issue(110)}>#110</a>, <a href={issue(112)}>#112</a>).
        </li>
        <li>
          An overlay Trigger's <code>aria-expanded</code> and the Combobox input's report whether
          the popup is actually shown; <code>data-open</code> stays optimistic. With{" "}
          <code>defaultOpen</code> the server HTML has <code>aria-expanded="false"</code> until the
          popup is shown after hydration (<a href={issue(118)}>#118</a>).
        </li>
        <li>
          A Trigger click on an open non-modal <code>lightDismiss</code> Dialog dismisses it on
          every engine (<a href={issue(116)}>#116</a>).
        </li>
        <li>
          Popover and Menu Triggers rendered as something other than a <code>&lt;button&gt;</code>{" "}
          are no longer invokers; a development warning explains that they close through light
          dismiss (<a href={issue(115)}>#115</a>).
        </li>
        <li>
          The fallback live region is removed: announcements use <code>ariaNotify</code> only (
          <a href={issue(113)}>#113</a>).
        </li>
        <li>
          Combobox: a press on the input while the listbox is open no longer closes it (
          <a href={issue(123)}>#123</a>); pressing a label while typing no longer discards or
          commits the typed text (<a href={issue(111)}>#111</a>).
        </li>
        <li>
          Toast: ArrowUp and ArrowDown inside a text field in a toast move the caret instead of
          switching toasts (<a href={issue(113)}>#113</a>).
        </li>
        <li>
          <strong>Breaking:</strong> <code>MenuTriggerProps</code> no longer accepts{" "}
          <code>onMouseDown</code> (<a href={issue(110)}>#110</a>);{" "}
          <code>ComboboxTriggerProps</code> no longer accepts <code>commandfor</code> or{" "}
          <code>command</code> (<a href={issue(112)}>#112</a>); <code>Combobox.Input</code> owns{" "}
          <code>onPointerDown</code> (<a href={issue(123)}>#123</a>).
        </li>
        <li>
          CheckboxGroup compares a controlled <code>value</code> by content, so an inline array with
          the same items does not re-render every Item (<a href={issue(108)}>#108</a>).
        </li>
        <li>
          Slider and NumberField: when a newer action supersedes one that then rejects, the
          rejection reaches the Error Boundary at once instead of waiting for the action on the
          other channel (step or commit) to settle (<a href={issue(105)}>#105</a>).
        </li>
        <li>
          <strong>Breaking:</strong> <code>TabsValueChangeDetails.reason</code> and{" "}
          <code>AccordionValueChangeDetails.reason</code> are the shared <code>ChangeReason</code>{" "}
          type (<a href={issue(102)}>#102</a>).
        </li>
        <li>
          <strong>Breaking:</strong> <code>Combobox.Root</code>'s{" "}
          <code>inputValueChangeAction</code> is renamed <code>onInputValueChange</code> and the
          type <code>UrgentChangeAction</code> is renamed <code>UrgentChangeHandler</code>; an
          action prop always means a transition (<a href={issue(96)}>#96</a>).
        </li>
        <li>
          While a tooltip is showing, the next one opens at once (<a href={issue(21)}>#21</a>).
        </li>
        <li>
          <strong>Breaking:</strong> <code>data-side</code> / <code>data-align</code> on Tooltip,
          Popover and Menu report the side the browser chose while shown, not the requested one; the{" "}
          <code>side</code> type gains <code>"inline-start"</code> / <code>"inline-end"</code> and{" "}
          <code>align</code> start / end mirror under RTL; a submenu opens on the inline-end side
          (the left in RTL) (<a href={issue(20)}>#20</a>, <a href={issue(53)}>#53</a>).
        </li>
        <li>
          Every Menu closes on a right- or middle-click outside; a wheel over a menu never scrolls
          the page (<a href={issue(45)}>#45</a>, <a href={issue(88)}>#88</a>).
        </li>
        <li>
          <code>disabled</code> on a link or component <code>render</code> renders{" "}
          <code>aria-disabled="true"</code> instead of native <code>disabled</code> on Toggle,
          ToggleGroup.Item, Menu.Trigger, Combobox.Trigger and Clear, NumberField.Increment and
          Decrement, and the Dialog and Popover Trigger and Close parts where they handle the click;
          a disabled link ToggleGroup.Item is reached by the arrow keys. Form.Submit keeps native{" "}
          <code>disabled</code> (<a href={issue(83)}>#83</a>; since <a href={issue(157)}>#157</a>{" "}
          except on a host element that is not a <code>&lt;button&gt;</code> or{" "}
          <code>&lt;input&gt;</code>).
        </li>
        <li>
          <code>Dialog.Close</code>, <code>Popover.Close</code>, <code>Menu.Item</code> and{" "}
          <code>Toast.Action</code> ignore a second click while their own action is pending, with{" "}
          <code>aria-disabled</code> meanwhile; before, a second click ran the action again (
          <a href={issue(81)}>#81</a>).
        </li>
        <li>
          <strong>Breaking:</strong> <code>Toolbar.Button</code> is removed; use{" "}
          <a href="/components/button">Button</a>, which behaves the same inside a toolbar (
          <a href={issue(79)}>#79</a>).
        </li>
      </ul>

      <h3>Done</h3>
      <ul>
        <li>
          Library-wide API conventions: action props, pending and optimistic state, Suspense,
          ViewTransition, composition.
        </li>
        <li>
          <a href="/components/toggle">Toggle</a>, <a href="/components/tabs">Tabs</a>,{" "}
          <a href="/components/accordion">Accordion</a> and{" "}
          <a href="/components/tooltip">Tooltip</a>: the first four primitives.
        </li>
        <li>
          <a href="/components/dialog">Dialog</a>, <a href="/components/switch">Switch</a>,{" "}
          <a href="/components/checkbox">Checkbox</a> and{" "}
          <a href="/components/radio-group">RadioGroup</a>, with the shared form-reset and hydration
          handling.
        </li>
        <li>
          Browser-mode tests (Playwright) in Chromium, Firefox and WebKit for Popover, anchor
          positioning, <code>&lt;dialog&gt;</code>, native inputs and ViewTransition.
        </li>
        <li>
          A conditional <code>&lt;ViewTransition&gt;</code> boundary (<a href={issue(35)}>#35</a>).
        </li>
        <li>
          The first npm release, <code>0.1.0-alpha.0</code> (dist-tag <code>alpha</code>).
        </li>
        <li>
          <a href="/components/checkbox-group">CheckboxGroup</a> (<a href={issue(33)}>#33</a>).
        </li>
        <li>
          <a href="/components/popover">Popover</a> (<a href={issue(38)}>#38</a>,{" "}
          <a href={issue(40)}>#40</a>).
        </li>
        <li>
          <a href="/components/menu">Menu</a> (<a href={issue(39)}>#39</a>,{" "}
          <a href={issue(41)}>#41</a>, <a href={issue(47)}>#47</a>).
        </li>
        <li>
          <a href="/components/select">Select</a> and <a href="/components/combobox">Combobox</a>,
          the library's first urgent state, <code>onInputValueChange</code> (
          <a href={issue(50)}>#50</a>).
        </li>
        <li>
          <a href="/components/toast">Toast</a>, <a href="/components/slider">Slider</a> and{" "}
          <a href="/components/field">Field and Form</a> (<a href={issue(54)}>#54</a>).
        </li>
        <li>
          <a href="/components/progress">Progress</a> and <a href="/components/meter">Meter</a>, the
          first output-only components (<a href={issue(68)}>#68</a>).
        </li>
        <li>
          <a href="/components/toggle-group">ToggleGroup</a> and{" "}
          <a href="/components/toolbar">Toolbar</a> (<a href={issue(66)}>#66</a>).
        </li>
        <li>
          <a href="/components/number-field">NumberField</a> (<a href={issue(67)}>#67</a>).
        </li>
        <li>
          <a href="/components/button">Button</a> (<a href={issue(79)}>#79</a>), and re-entry
          handling for every pure trigger (<a href={issue(81)}>#81</a>, <a href={issue(83)}>#83</a>
          ).
        </li>
        <li>
          <a href="/components/context-menu">Context menu</a>: <code>Menu.ContextTrigger</code>,
          press-drag-release, touch long-press and the library's first shipped (positioning-only)
          CSS (<a href={issue(45)}>#45</a>, <a href={issue(88)}>#88</a>). Touch is verified under
          Chromium's emulation; iOS and Android pending (<a href={issue(90)}>#90</a>).
        </li>
        <li>
          Resolved placement (<code>data-side</code> is where the popup is),{" "}
          <a href="/components/tooltip#arrow">Tooltip.Arrow</a>, logical sides and RTL (
          <a href={issue(20)}>#20</a>, <a href={issue(53)}>#53</a>, <a href={issue(88)}>#88</a>).
          Firefox misplaces anchored popups in a direction island (<a href={issue(89)}>#89</a>).
        </li>
        <li>
          <a href="/components/tooltip#skip-delay">Tooltip skip-delay</a> (
          <a href={issue(21)}>#21</a>).
        </li>
        <li>
          <a href="/concepts/content-security-policy">Content Security Policy</a>:{" "}
          <code>STYLE_SHA256</code> and <code>{"<CSPProvider nonce>"}</code> (
          <a href={issue(88)}>#88</a>).
        </li>
        <li>
          Variants of platform-native parts without <code>"use client"</code>: considered and not
          built (<a href={issue(19)}>#19</a>);{" "}
          <a href="/concepts/server-components#js-free">Server Components</a> defines "JS-free" and
          the form-control pages show the plain HTML alternative.
        </li>
        <li>
          Direction and locales: CSS <code>direction</code> is the one source, read per component at
          the event; a <code>locale</code> prop per Root, no provider (<a href={issue(172)}>#172</a>
          ). Guide: <a href="/concepts/direction-and-locales">Direction and locales</a>.
        </li>
        <li>
          <a href="/components/text-field">TextField</a>, a text field with a commit action (
          <a href={issue(181)}>#181</a>).
        </li>
      </ul>

      <h3>Next</h3>
      <ul>
        <li>More components toward a full set.</li>
      </ul>

      <h3>Deferred</h3>
      <ul>
        <li>
          An Accordion without <code>"use client"</code> (<code>@funstack/ui/accordion/native</code>
          ): a ready plan, not scheduled (<a href={issue(19)}>#19</a>).
        </li>
      </ul>

      <h3>Upstream</h3>
      <ul>
        <li>
          react-dom renders <code>hidden="until-found"</code> as a boolean (
          <a href={issue(16)}>#16</a>).
        </li>
        <li>
          Chromium does not match <code>:checked</code> on a checkbox that is both checked and
          indeterminate; jsdom toggles instead of restoring a checkbox after a cancelled click (
          <a href={issue(34)}>#34</a>).
        </li>
      </ul>
      <p>
        Ideas and bug reports are welcome as <a href={`${ISSUES_URL}/new`}>new issues</a>.
      </p>
    </DocPage>
  );
}
