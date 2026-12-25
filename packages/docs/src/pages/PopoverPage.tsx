import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { PopoverActions } from "../examples/PopoverActions.js";
import { PopoverInterest } from "../examples/PopoverInterest.js";
import { PopoverShare } from "../examples/PopoverShare.js";
import { PopoverSlowOpen } from "../examples/PopoverSlowOpen.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function PopoverPage() {
  return (
    <DocPage
      title="Popover"
      description="A non-modal popover on the Popover API: JS-free when you need no state; a transition-driven open, library-owned closes with a ViewTransition exit in every engine, and Suspense-ready content when you do."
    >
      <p className="page-intro">
        A Popover is a non-modal popup that a click opens. It is a{" "}
        <code>{'<dialog popover="auto">'}</code>. The browser supplies the top layer, light dismiss,
        Escape, nesting, placement next to the trigger, focus return, and a trigger that works
        before hydration.
      </p>
      <p>
        The library adds what an asynchronous app needs. Opening is a transition, so a popover whose
        content loads opens when the content is ready, and its Trigger shows{" "}
        <code>data-pending</code> until then. A close that one of the parts asks for waits for your
        action, and can animate with a view transition.
      </p>

      <Example file="PopoverShare.tsx" css="popover.css">
        <PopoverShare />
      </Example>
      <p>
        This share popover is a Server Component in JS-free mode. The browser runs the Trigger and
        the Done button, so it works before hydration and without JavaScript. The focus moves to the
        input, the first focusable element.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Popover } from "@funstack/ui/popover";

<Popover.Root>                                       {/* no DOM: ids, mode, state */}
  <Popover.Trigger>Filters</Popover.Trigger>         {/* button[popovertarget] */}
  <Popover.Popup side="bottom" align="start">        {/* dialog[popover=auto][aria-modal=false] */}
    <Popover.Title>Filters</Popover.Title>           {/* h2, wired to aria-labelledby */}
    <Popover.Description>…</Popover.Description>     {/* p, wired to aria-describedby */}
    <FilterForm />
    <Popover.Close>Done</Popover.Close>              {/* button[commandfor][command=hide-popover] */}
  </Popover.Popup>
</Popover.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Root renders no DOM.</strong> Render the Popup{" "}
          <strong>right after the Trigger</strong> where the layout allows it. Safari 27.0 puts the
          popover next in the Tab order only then. You can also open the popover with your own{" "}
          <code>{"<button popovertarget>"}</code> or <code>{"<button commandfor command>"}</code>, a{" "}
          <a href="/concepts/browser-owned-state#foreign-invoker">foreign invoker</a>.
        </li>
        <li>
          <strong>
            Popup is the <code>{"<dialog popover>"}</code> itself.
          </strong>{" "}
          There is no Portal, Positioner, Arrow or Backdrop part, because the top layer and CSS
          Anchor Positioning make them unnecessary. You can nest a Popover in a Popup, or open a
          Dialog from it.
        </li>
        <li>
          <strong>
            Never put a Popover inside a <code>{"<p>"}</code>.
          </strong>{" "}
          The HTML parser closes a paragraph before a <code>{"<dialog>"}</code> or a{" "}
          <code>{"<div>"}</code>, so the server HTML no longer matches React's tree, and hydration
          fails. For a Trigger inside a sentence, use a <code>{"<div>"}</code> that you style as a
          paragraph, or end the <code>{"<p>"}</code> and render the Popup right after it.
        </li>
        <li>
          <strong>There is no Form part</strong>, because <code>{'<form method="dialog">'}</code>{" "}
          does not work in a popover. To submit and then close, use a <code>{"<form action>"}</code>{" "}
          with a controlled <code>open</code> (<a href="#recipes">recipe</a>), or a{" "}
          <code>Popover.Close action</code>.
        </li>
        <li>
          <strong>
            With <code>render</code>, keep the element type.
          </strong>{" "}
          The Popup renders a <code>{"<dialog>"}</code> or a <code>{"<div>"}</code>. The Trigger and
          the Close should render a <code>{"<button>"}</code>. Another element works there only when
          the part handles the click itself: in library mode, or for a Close with an{" "}
          <code>action</code>. A wrong element logs a warning in development.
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
            "the browser toggles it (the Trigger's `popovertarget`)",
            "the Trigger dispatches in a transition, and the popover opens in the commit that has the content",
          ],
          [
            "Close by a part (Trigger, Close)",
            "the browser",
            "the part dispatches in a transition, and the popover closes in the commit that ends it",
          ],
          [
            "Close by a dismissal (Escape, click outside, another popover)",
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
            "Trigger `data-open`",
            "kept current on the element from the popup's `toggle` event",
            "optimistic, rendered",
          ],
          ["Trigger `data-pending`", "not emitted", "emitted"],
          [
            "Before hydration",
            "everything works",
            "the native open happens; the content arrives on hydration",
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
        Escape, a click outside, or another popover that opens. It is a fact, which{" "}
        <code>onOpenChange</code> reports (
        <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a>).
      </p>
      <p>
        The mode is fixed at the first render. A later switch is not supported, and logs a warning
        in development.
      </p>

      <h4 id="other-openers">Other ways to open and close</h4>
      <ul>
        <li>
          <p>
            <strong>
              <a href="/concepts/browser-owned-state#foreign-invoker">Foreign invokers</a> and
              scripts.
            </strong>{" "}
            In library mode, an open that did not come from the Trigger goes through{" "}
            <code>openChangeAction</code> too. Examples are your own{" "}
            <code>{"<button popovertarget>"}</code>, a{" "}
            <code>{'<button commandfor command="show-popover">'}</code> and a script that calls{" "}
            <code>showPopover()</code>. <code>details.event</code> is then the{" "}
            <code>ToggleEvent</code>.
          </p>
          <p>
            A close by one of them has already happened, so it is a fact.{" "}
            <code>onOpenChange(false)</code> is called with <code>{'"activate"'}</code> for a
            button, and with <code>{'"dismiss"'}</code> for a script.
          </p>
        </li>
        <li>
          <strong>A right-click or middle-click outside</strong> closes the popover in every
          browser, as a normal click does. <code>details.event</code> is the{" "}
          <code>contextmenu</code> event, or the <code>pointerdown</code> of the middle button. The
          browser's context menu still opens. A right-click on the popup or on its Trigger does not
          close it.
        </li>
        <li>
          <p>
            <strong>Interest</strong> is an experimental way to open, for Chromium only. A{" "}
            <code>Popover.experimental_InterestTrigger</code> opens the popover on hover, keyboard
            focus or a long press. The open goes through <code>openChangeAction(true)</code>, and
            the popup is anchored to that element.
          </p>
          <p>
            When the interest is lost, the popup closes, and <code>onOpenChange(false)</code> is
            called with <code>{'"dismiss"'}</code>. If the open is still pending, it is cancelled
            with <code>{'openChangeAction(false, { reason: "dismiss" })'}</code>. A popover that the
            Trigger opened stays open.
          </p>
          <p>
            <strong>In Firefox and Safari, this part does nothing.</strong> Render a{" "}
            <code>Popover.Trigger</code> as well, as in the example below, or use a{" "}
            <a href="/components/hover-card">HoverCard</a>, which works in every browser. For a name
            or a description, use a <a href="/components/tooltip">Tooltip</a>.
          </p>
        </li>
      </ul>
      <Example file="PopoverInterest.tsx" css="popover.css">
        <PopoverInterest />
      </Example>
      <p>
        In Chromium, hover or focus "Build #482". The button shows <code>data-pending</code> while
        the summary loads, and the popup hides when you move away. In every browser, a click on
        "Details" opens the same popup. The Popup is a <code>{"<div>"}</code>, so that it does not
        take the focus when it opens on hover.
      </p>

      <h4 id="nested-popups">Popups inside a popup</h4>
      <p>
        You can open a Popover or a Dialog from the content of a Popover. What happens to the inner
        popup depends on what closes the outer one.
      </p>
      <p>
        <strong>If the library closes the outer popup, the inner one steps out with it.</strong> For
        example, the user clicks the outer Close part with the keyboard, or you set{" "}
        <code>{"open={false}"}</code>. The inner popup leaves the screen, but its state stays open
        and <code>onOpenChange</code> is not called. When the outer popup opens again, the inner one
        is shown again, if it is still mounted. This also holds for popups inside a Dialog, an
        AlertDialog or a Drawer.
      </p>
      <p>
        <strong>If the browser closes popups, each one reports it.</strong> Escape closes the
        innermost popup only (
        <a href="/concepts/browser-owned-state#one-escape">One Escape closes one layer</a>). A press
        outside both popups closes both, and each calls{" "}
        <code>{'onOpenChange(false, { reason: "dismiss" })'}</code>, the inner one first.
      </p>
      <p>
        A press inside the outer popup, but outside the inner one, closes the inner one. This
        includes a press on the outer Close part: the inner <code>onOpenChange</code> runs first,
        and then the outer <code>openChangeAction(false)</code>.
      </p>
      <p>
        <strong>The same rules hold when something else around the popup hides.</strong> Examples
        are a <code>keepMounted</code> Tabs panel, an Accordion or Collapsible panel, a{" "}
        <code>{"<Suspense>"}</code> that shows its fallback again, and an{" "}
        <code>{"<Activity>"}</code>. An open popup leaves the screen with it, and comes back with it{" "}
        <strong>without moving the focus</strong>. Only a modal Dialog takes the focus.
      </p>
      <p>
        There are two exceptions. A popup in JS-free mode is closed, and does not come back. Content
        that you hide with your own CSS is not covered, so close the popup first.
      </p>
      <h5 id="which-come-back">Which popups come back</h5>
      <p>
        Some popups close instead of coming back. Ask one question:{" "}
        <strong>
          would the popup still be open if the user moved the focus and the pointer away from it?
        </strong>
      </p>
      <ul>
        <li>
          <strong>If yes, it comes back.</strong> These are the Popover, the Dialog, the AlertDialog
          and the Drawer.
        </li>
        <li>
          <strong>If no, it closes.</strong> These are a <a href="/components/menu">Menu</a> and its
          submenus, the listbox of a <a href="/components/combobox">Combobox</a> or a{" "}
          <a href="/components/multi-select">MultiSelect</a>, a{" "}
          <a href="/components/navigation-menu">NavigationMenu</a> panel, a{" "}
          <a href="/components/hover-card">HoverCard</a>, and a Popover that opened by interest.
        </li>
      </ul>
      <p>
        A popup that closes calls <code>{'onOpenChange(false, { reason: "dismiss" })'}</code> once,
        with no event. It is still closed when its surroundings come back. A Tooltip has no open
        state, and is hidden too.
      </p>
      <p>
        You can refuse that close in controlled mode by keeping <code>open</code>. The popup is then
        hidden with its surroundings and shown again with them, without moving the focus.
      </p>
      <p>
        Set your state directly in <code>onOpenChange</code>, as always. Do not call{" "}
        <code>flushSync</code> in it, because it can run while React commits.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Popover.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Selects library mode. Pass `onOpenChange` too, because the browser closes the popover without asking. Without it, a warning is logged in development.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description:
              "Initial open state in uncontrolled library mode. `defaultOpen={false}` is the usual way to select library mode without an action. A popover that starts open is shown after hydration, although its content is already in the server HTML.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, PopoverOpenChangeDetails>",
            description: (
              <>
                Requests only. Awaited for <code>true</code> (the popover opens when it resolves and
                the content has rendered) and for a <code>false</code> the user asked a part for
                (Trigger, Close: the popover hides when it resolves). Never called for a dismissal (
                <code>onOpenChange</code>). Runs in the Root's transition; may be a Server Function;
                rejections reach the nearest Error Boundary above the Root.{" "}
                <code>details.reason</code>: <code>"activate"</code> (Trigger, Close, a foreign
                open), <code>"dismiss"</code> (lost interest while an <code>interestfor</code> open
                is still pending) or <code>"platform"</code> (found open on hydration;{" "}
                <code>event</code> is <code>undefined</code>). Selects library mode.{" "}
                {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, PopoverOpenChangeDetails>",
            description: (
              <>
                Facts only: the popover was closed without the library closing it. Always{" "}
                <code>false</code>. <code>details.reason</code>: <code>"dismiss"</code> (Escape, a
                click outside, a right- or middle-click outside (<code>details.event</code> is its{" "}
                <code>contextmenu</code> or <code>pointerdown</code>), another popover or a dialog
                opening (a library Dialog closes it before it opens, in every browser), a parent
                popover closing, script <code>hidePopover()</code>, lost interest on an{" "}
                <code>interestfor</code> button) or <code>"activate"</code> (a foreign invoker). A
                Trigger rendered as another element, pressed while open, is a light dismiss like any
                press outside: <code>"dismiss"</code>. Called synchronously in the browser&apos;s
                closing <code>beforetoggle</code> event, while the popover is still shown (the
                browser has not restored focus yet), outside any transition, and not awaited:
                nothing is pending and no view transition runs. Do not call <code>flushSync</code>{" "}
                in it. In controlled mode set state directly here (
                <code>onOpenChange={"{setOpen}"}</code>), never in <code>startTransition</code> or
                after an <code>await</code>; a parent that keeps <code>open</code> gets the popover
                shown again at once. May return a promise (a Server Function); a rejection or a
                throw goes to <code>reportError</code>. Selects library mode. On a controlled Root
                with no <code>openChangeAction</code>, also a part&apos;s close (a Close part, the
                Trigger while open): the library performs it at once and calls this with{" "}
                <code>"activate"</code> (
                <a href="/concepts/action-props#urgent-open">nothing waits</a>).
              </>
            ),
          },
          {
            name: "children",
            type: "ReactNode | ((state: PopoverRootState) => ReactNode)",
            description:
              "The parts. The function form receives the optimistic state and must not suspend.",
          },
        ]}
      />
      <PartFacts
        state={
          "`PopoverRootState` is `{ open, pending }`. `open` is optimistic. Both are `false` in JS-free mode."
        }
        owned={
          "none: the Root renders no element (no `ref`, `className` or `style`). It has no `disabled` either: use the Trigger's."
        }
      />

      <h4>
        <code>Popover.Trigger</code>
      </h4>
      <p>
        A <code>{"<button popovertarget>"}</code>.{" "}
        <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a> explains what
        the browser does for it. A Root has one Trigger, which is the anchor of the popup and gets
        the focus back.
      </p>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`, so the button never opens the popover. In two cases, the part gets `aria-disabled="true"` instead, and stays focusable: a link or a component `render` in library mode, and any Trigger inside a [`Toolbar.Root`](/components/toolbar). A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps(
            "PopoverTriggerState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp("button", "PopoverTriggerState"),
        ]}
      />
      <PartFacts
        state={
          "`PopoverTriggerState` is `{ open, pending, disabled }`. `pending` is `true` while an open is pending, or while a part's close waits for `openChangeAction(false)`. A dismissal is never pending. In JS-free mode `state.open` is always `false`, but `data-open` follows the popup."
        }
        owned={
          "`type` (only on a `<button>`), `disabled`, `aria-disabled` (a host link; in library mode also a component `render`; inside a Toolbar), `popoverTarget` (only on an invoker), `aria-expanded` (only on a Trigger that is no invoker), `onClick` (library mode), `data-open`, `data-pending`, `data-disabled`. Owned and never written: `popoverTargetAction`, `commandfor`, `command`."
        }
        note={
          "A click while the popover is open closes it, and a click while an open is pending cancels it. A Trigger that is not a `<button>` counts as outside: the press on it is a dismissal, and the click then does nothing. `aria-haspopup` and `aria-controls` pass through."
        }
      />

      <h4>
        <code>Popover.experimental_InterestTrigger</code>
      </h4>
      <p>
        Experimental, for Chromium 142 and later (see{" "}
        <a href="/concepts/experimental">Experimental</a>). A <code>{"<button>"}</code> that opens
        the popover by interest only: see <a href="#other-openers">Other ways to open and close</a>.
        A click on it opens nothing, so you can give it an <code>onClick</code>. Any number of them
        may open one Popup. There is no <code>disabled</code>: do not render it instead.
      </p>
      <PropsTable
        rows={[
          ...functionProps(
            "PopoverInterestTriggerState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp(
            "button",
            "PopoverInterestTriggerState",
            "A `<button>` or an `<a href>`. Another element logs a warning in development.",
          ),
        ]}
      />
      <PartFacts
        state={
          "`PopoverInterestTriggerState` is `{ open, pending }`, the Root's state. `open` is `false` in JS-free mode."
        }
        owned={
          "`type` (only on a `<button>`), `interestfor` (written after hydration, not in the server HTML), `data-open`, `data-pending`. Owned and never written: `popoverTarget`, `popoverTargetAction`, `commandfor`, `command`."
        }
        note={
          "**Render the Popup as a `<div>`** (`render={<div />}`). The default `<dialog>` takes the focus on every open, so a pointer that passes over this element would pull the focus out of a field. Set the delays in CSS with `interest-delay`."
        }
      />

      <h4>
        <code>Popover.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "side",
            type: '"top" | "bottom" | "left" | "right" | "inline-start" | "inline-end" | null',
            default: '"bottom"',
            description:
              "The side of the Trigger. The browser flips it when the popup does not fit. `inline-start` and `inline-end` follow the direction of the text: `inline-end` is the right in LTR and the left in RTL. With `null`, the library places nothing and renders no `data-side` and no `data-align`, so your CSS places the popup.",
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"center"',
            description:
              "The alignment along the side. On the top or the bottom, `start` lines up the inline-start edges: the left in LTR, the right in RTL. On the other sides, it lines up the top edges. Ignored when `side` is `null`.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description: (
              <>
                Library mode. <code>false</code>: children are not rendered while closed, so content
                that suspends holds the open until it is ready. <code>true</code>: children stay in{" "}
                <code>&lt;Activity mode="hidden"&gt;</code> (state kept, effects stopped,
                pre-rendered at low priority; not in the server HTML). Unmounting waits for the
                popover's CSS exit animation, or happens in the close commit when{" "}
                <code>transition</code> is set. Ignored in JS-free mode (always mounted). An action
                of a part inside that rejects while it is hidden goes to <code>reportError</code>,
                not to an Error Boundary (see <a href="/concepts/action-props">Action props</a>).
              </>
            ),
          },
          {
            name: "initialFocus",
            type: "RefObject<HTMLElement | null> | string",
            description: (
              <>
                The element to focus on open: a ref, or a selector resolved inside the popup. The
                library writes <code>autofocus</code> on it right before <code>showPopover()</code>{" "}
                and lets the platform focus it. Default: the platform's choice for a{" "}
                <code>&lt;dialog&gt;</code> (the first focusable element, else the popup); with{" "}
                <code>render={"{<div />}"}</code> focus stays on the Trigger. In JS-free mode the
                attribute is written after mount; prefer it to <code>autoFocus</code>, which React
                writes only into server-rendered HTML (not when the Popup renders on the client, for
                example after a client navigation to a Server Component page).
              </>
            ),
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "In library mode, the class of the `<ViewTransition>` around the popup. A string animates this popover's own opens and the closes by a part, and its own [mount and unmount](/concepts/transitions#mount-unmount). Dismissals animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-popover-open` and `fsui-popover-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps("PopoverPopupState"),
          renderProp("dialog", "PopoverPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`PopoverPopupState` is `{ open, side, align }`. `open` is the committed state. In JS-free mode it is always `false`, so style with `:popover-open` instead. While the popup is shown, `side` and `align` say where the browser placed it, and `side` is physical. Otherwise they are your props."
        }
        owned={
          "`id`, `popover`, `open` (never rendered), `aria-modal`, `data-side`, `data-align`. `aria-labelledby` and `aria-describedby` name the Title and the Description while they are mounted, merged with yours."
        }
        note={
          '`role="dialog"` is a default that you can replace, for example with `"region"` for a card without controls. `onToggle` and `onBeforeToggle` are not accepted: use a `ref` for these events. Your `style` wins over the library\'s placement. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups)).'
        }
      />

      <h4>
        <code>Popover.Close</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "Action<[details: PopoverCloseActionDetails & Rejectable]>",
            description: (
              <>
                Runs in this button's own transition (<code>data-pending</code> on it), then closes
                the popover: in library mode through the Root (<code>openChangeAction(false)</code>{" "}
                awaited, view transition if set), in JS-free mode with <code>hidePopover()</code>. A
                rejection reaches the nearest Error Boundary above the button and leaves the popover
                open. A second click while it is pending is ignored, and the button is{" "}
                <code>aria-disabled="true"</code> meanwhile, unless <code>whilePending</code> is{" "}
                <code>"run"</code>. With <code>action</code> the button renders no{" "}
                <code>commandfor</code> / <code>command</code>, so a click before hydration does
                nothing (rather than hiding the popover without running the action). Without{" "}
                <code>action</code> in JS-free mode the button is a native{" "}
                <code>command="hide-popover"</code> invoker; in library mode it asks the Root and is
                pending until that close has committed.
              </>
            ),
          },
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description:
              'What a second click does while this part\'s `action` is pending. With `"ignore"`, nothing: the click is cancelled, and the button has `aria-disabled="true"`. With `"run"`, the action runs again, and the popover closes when the last run has settled, if the latest run resolved. No effect without an `action`. See [A second click while pending](/concepts/pending-and-optimistic#second-click).',
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`. A link, or a component `render` in library mode or with an `action`, gets `aria-disabled="true"` instead and stays focusable. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps("PopoverCloseState"),
          renderProp("button", "PopoverCloseState"),
        ]}
      />
      <PartFacts
        state={
          "`PopoverCloseState` is `{ pending, disabled }`. In library mode, `pending` is `true` from the click until the popover has closed, with or without an `action`."
        }
        owned={
          "`type` (on a `<button>` only), `disabled`, `aria-disabled`, `commandfor`, `command` (not with `action`, and not on a link or other non-button host element), `onClick` (library mode, or with `action`), `data-pending`, `data-disabled`; a `render` element cannot re-enable a disabled Close. Owned and never written: `popoverTarget`, `popoverTargetAction`."
        }
        note={
          "While the action is pending, the button is never natively disabled, so it keeps the focus. To close at once and finish the work in the background, do not return the promise: `action={() => { void apply(); }}`. If the user closes the popover and opens it again while the action runs, that action no longer closes it. A popover has no return value."
        }
      />

      <h4>
        <code>Popover.Title</code>, <code>Popover.Description</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("PopoverTitleState"),
          {
            name: "render",
            type: "ReactElement | ((props, state: PopoverTitleState) => ReactNode)",
            description:
              "Replace the default <h2> (Title) or <p> (Description) (element form), or take over rendering (function form). `render={<h3 />}` changes the heading level.",
          },
        ]}
      />
      <PartFacts
        state={
          "the Popup's. `PopoverTitleState` and `PopoverDescriptionState` are aliases of `PopoverPopupState`."
        }
        owned={"`id`."}
        note={
          "A Popup with the role `dialog` needs a Title or an `aria-label`. Without one, a warning is logged in development."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:popover-open`", "Popup", "The popover is shown, in both modes."],
          [
            "`data-side`, `data-align`",
            "Popup",
            "While shown, where the browser placed the popup, after any flip: `top`, `bottom`, `left` or `right`. Otherwise the placement that you asked for. Absent with `side={null}`.",
          ],
          [
            "`aria-expanded`",
            "Trigger, only when it is no [invoker](/concepts/browser-owned-state#popup-triggers): a link or other non-button element, or a disabled component `render`",
            "Whether the popup is shown, in library mode. A `<button>` Trigger has no such attribute, because the browser exposes the state.",
          ],
          [
            "`data-open`",
            "Trigger",
            "In library mode, the optimistic open state. In JS-free mode, whether the popup is shown.",
          ],
          [
            "`data-pending`",
            "Trigger",
            "In library mode, an open or a part's close is pending. A dismissal is never pending, but a request that was already running keeps the attribute until it settles.",
          ],
          [
            "`data-pending`",
            "Close",
            "From the click until the popover has closed. This includes the part's `action` and, in library mode, the Root's `openChangeAction`.",
          ],
          [
            "`aria-disabled`",
            "Close",
            '`"true"` while the part\'s `action` is pending, unless `whilePending="run"`.',
          ],
          [
            "`data-open`, `data-pending`",
            "experimental_InterestTrigger",
            "In library mode, the Root's optimistic open state, and whether an open or a part's close is pending.",
          ],
          ["`data-disabled`", "Trigger, Close", "The `disabled` prop (both modes)."],
        ]}
      />
      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour", "Who"]}
        rows={[
          [
            "Enter / Space",
            "Trigger",
            "Opens or closes. An open moves the focus into the popup (see Initial focus below).",
            "the browser (JS-free) or the Trigger",
          ],
          [
            "Tab / Shift+Tab",
            "Popup",
            "Moves through the popup, which follows the Trigger in the Tab order. Tab past the end leaves the popover open.",
            "the browser",
          ],
          [
            "Escape",
            "anywhere",
            'Closes the innermost open popover, and returns the focus to its Trigger. `onOpenChange(false, { reason: "dismiss" })` is called.',
            "the browser (and the library for a nested popover)",
          ],
          [
            "Escape",
            "a modal Dialog opened from the Popup",
            "Closes the Dialog only; a second Escape closes the popover.",
            "the browser",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>Initial focus.</strong> An open moves the focus to the <code>initialFocus</code>{" "}
          target, or else to the first focusable element, or else to the popup itself. For a card
          that leaves the focus on the Trigger, use <code>{"render={<div />}"}</code> with{" "}
          <code>{'role="region"'}</code> and an <code>aria-label</code>.
        </li>
        <li>
          <strong>Focus return.</strong> When the popover closes, the focus returns to its Trigger,
          also for a nested popover. After a click outside, it stays where the click put it.
        </li>
        <li>
          <strong>ARIA.</strong> The Popup has <code>{'role="dialog"'}</code> and{" "}
          <code>{'aria-modal="false"'}</code>. The browser exposes the expanded state of the Trigger
          (<a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a>). There is
          no <code>aria-haspopup</code>. You can add <code>{'aria-haspopup="dialog"'}</code> or{" "}
          <code>aria-controls</code> yourself.
        </li>
        <li>
          <strong>No focus trap.</strong> There is no <code>lightDismiss</code> and no{" "}
          <code>modal</code> prop. For a panel that must survive a click outside, use a{" "}
          <a href="/components/dialog">Dialog</a>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "In library mode, `fsui-popover` with `fsui-popover-open` or `fsui-popover-close`. A dismissal and a controlled change have none. JS-free mode starts no transitions. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      >
        <h4>A view transition for the exit</h4>
        <p>
          With <code>transition</code>, the popover opens and closes in a view transition. This is
          the only way to animate the exit of a popover in Firefox.
        </p>
        <CodeBlock>{`<Popover.Popup transition={{ "fsui-popover-open": "pop-in", "fsui-popover-close": "pop-out", default: "none" }}>`}</CodeBlock>
        <p>
          Use a map like this only with one popover on the page. A map plays on every Popup that has
          it, whichever popover opened or closed. With several popovers, give each{" "}
          <code>{'transition="pop"'}</code>, which animates that popover alone. In CSS,{" "}
          <code>:active-view-transition-type(fsui-popover-open)</code> tells an open from a close.
        </p>
        <CodeBlock language="css">{`::view-transition-new(.pop-in) { animation: 160ms ease-out both pop-in; }
::view-transition-old(.pop-out) { animation: 120ms ease-in both pop-out; }
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}`}</CodeBlock>
        <ul>
          <li>
            <strong>Dismissals</strong>, such as Escape, animate with the CSS exit only, so keep
            that CSS next to <code>transition</code>. The two do not collide (
            <a href="/concepts/transitions#css-exit">
              A popup with a CSS exit and a view transition
            </a>
            ).
          </li>
          <li>
            <strong>The page cross-fade.</strong> A normal open does not run it, and neither does a
            closed Popup that mounts (
            <a href="/concepts/transitions#closed-popups">two-step mount</a>). It does run when a
            Popup with a <code>transition</code> is already open as it mounts in a transition, or
            when <code>{"<Suspense>"}</code> or <code>{"<Activity>"}</code> reveals the Popup again
            (<a href="/concepts/transitions#transition-prop">the transition prop</a>, issue{" "}
            <a href="https://github.com/uhyo/funstack-ui/issues/35">#35</a>). Keep view transitions
            short, because the page receives no pointer events while one runs.
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "In library mode, the Trigger shows the optimistic state in `data-open`. It has `data-pending` while an open or a part's close is pending. The content of the Popup follows the committed `open`. A dismissal changes everything at once.\n\nA Close shows `data-pending` from the click until the popover has closed. With an `action`, it is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger)."
        }
      >
        <h4>What happens when the example opens and closes</h4>
        <Example file="PopoverActions.tsx" css="popover.css">
          <PopoverActions />
        </Example>
        <ol>
          <li>
            The user clicks ⋯. The Trigger gets <code>data-open</code> and <code>data-pending</code>
            , and <code>{'openChangeAction(true, { reason: "activate" })'}</code> runs. Assistive
            technology still hears "collapsed".
          </li>
          <li>
            The content of the Popup renders, and <code>RowActions</code> suspends. The popup stays
            hidden, and the Trigger still shows <code>data-pending</code>.
          </li>
          <li>
            When the data arrives, the popup opens with its content, and the focus moves into it.
            With <code>{'transition="pop"'}</code>, it animates in.
          </li>
          <li>
            The user clicks Archive. The button shows its own pending label while its action runs.
            Then <code>{'openChangeAction(false, { reason: "activate" })'}</code> runs, and the
            popup closes in a view transition.
          </li>
          <li>
            If the user presses Escape or clicks outside instead, the browser closes the popover at
            once, with the CSS fade. The Root calls{" "}
            <code>{'onOpenChange(false, { reason: "dismiss" })'}</code>. Nothing is pending, and{" "}
            <code>openChangeAction</code> is not called.
          </li>
        </ol>
        <Callout kind="warning" title="Refusing a close">
          <p>
            In controlled mode, you refuse <strong>a part's close</strong> by keeping{" "}
            <code>open</code>. The popup stays on screen, and only the Trigger's{" "}
            <code>data-open</code> comes back.
          </p>
          <p>
            <strong>A dismissal</strong> has already happened when <code>onOpenChange</code> runs.
            If you keep <code>open</code>, the popover is opened again at once, which the user sees
            as a blink. The focus does not move. To accept the dismissal, set your state directly (
            <code>{"onOpenChange={setOpen}"}</code>), not in <code>startTransition</code> and not
            after an <code>await</code>.
          </p>
        </Callout>
        <h4 id="slow-open-change-action">
          A slow <code>openChangeAction</code>
        </h4>
        <p>
          Here every <code>openChangeAction</code> call takes 2 seconds, like a call to a server,
          and <code>onOpenChange</code> logs the dismissals:
        </p>
        <Example file="PopoverSlowOpen.tsx" css="popover.css">
          <PopoverSlowOpen />
        </Example>
        <ul>
          <li>
            <strong>Open.</strong> The Trigger gets <code>data-open</code> and{" "}
            <code>data-pending</code> at once, here a spinner and ▴. When the action has settled,
            the popup is shown, and the Trigger is announced as expanded.
          </li>
          <li>
            <strong>Close with the Trigger or the Close.</strong> <code>data-open</code> goes away
            at once. The popup stays, and the Trigger is announced as expanded, until the action has
            settled.
          </li>
          <li>
            <strong>Escape or a click outside.</strong> The popup hides and <code>data-open</code>{" "}
            goes away at once. Nothing is pending. <code>onOpenChange</code> is called, and the slow
            action is not.
          </li>
        </ul>
        <p>
          The readout under the example is plain text, not a live region, so it does not interrupt a
          screen reader.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "If the content suspends, the popup stays hidden with its Trigger pending, and opens when the content is complete. With a `<Suspense>` inside the Popup, it opens at once and shows the fallback."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'In JS-free mode, the browser owns the open state.\n\nIn library mode, an open and a part\'s close are requests, which call `openChangeAction`. A dismissal is a fact: the browser closes the popover at once, and `onOpenChange(false)` is called with `reason: "dismiss"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'In JS-free mode, everything works except a `Popover.Close` with an `action`.\n\nIn library mode, the Trigger opens the popover, but the content is not in the HTML. At hydration, `openChangeAction(true)` is called once with `reason: "platform"`, and the content appears.'
        }
      >
        <h4 id="the-platform-paths">
          The <a href="/concepts/browser-owned-state#platform-path">platform paths</a>
        </h4>
        <ul>
          <li>
            <strong>Before hydration, JS-free mode.</strong> Everything above works, including{" "}
            <code>autoFocus</code> in the server HTML. For content that React renders on the client,
            use <code>initialFocus</code>, because React does not write <code>autofocus</code>{" "}
            there.
          </li>
          <li>
            <strong>Before hydration, library mode.</strong> If the user has opened the popover, the
            library calls <code>{'openChangeAction(true, { reason: "platform" })'}</code> when it
            hydrates. If the action rejects, or you do not adopt the change, the popover closes
            again. With <code>defaultOpen</code>, the content is in the server HTML, but it is shown
            after hydration.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="styling">Styling</h3>
      <p>
        Style the Trigger with <code>data-open</code>, in both modes. A <code>{"<button>"}</code>{" "}
        Trigger has no <code>aria-expanded</code> to select (
        <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a>). On a page
        that never hydrates, style the Trigger from the popup that follows it:
      </p>
      <CodeBlock language="css">{`.trigger[data-open] { color: var(--accent); }
/* Without JavaScript: the Popup right after the Trigger. */
.trigger:has(+ :popover-open) { color: var(--accent); }`}</CodeBlock>
      <p>
        The Popup has no <code>data-open</code>. Use <code>:popover-open</code>, and set a{" "}
        <code>display</code> of your own only there. On the Popup's class, it would override the
        browser's <code>display: none</code> and show the closed popup (
        <a href="/getting-started#popup-display">Styling</a>). This CSS animates the open and the
        close, in both modes:
      </p>
      <CodeBlock language="css">{`.popover {
  margin: 0;
  inset: auto; /* the popover UA stylesheet sets inset: 0 */
  opacity: 0;
  translate: 0 -4px;
  transition: opacity 120ms, translate 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete;
}
.popover:popover-open { opacity: 1; translate: 0 0; }
@starting-style { .popover:popover-open { opacity: 0; translate: 0 -4px; } }
/* The gap, static on the requested edge (side="bottom"): a flip swaps the popup's margins, so
   it moves to the other edge by itself. */
.popover { margin-block-start: 6px; }
/* A class that serves any side: both sides of the axis, keyed on data-side, the closed logical
   values included so the first layout has the gap. A one-sided margin keyed on the resolved
   data-side is the wrong form: after a flip it lands on the far edge. */
.popover-any[data-side="top"], .popover-any[data-side="bottom"] { margin-block: 6px; }
.popover-any[data-side="left"], .popover-any[data-side="right"],
.popover-any[data-side="inline-start"], .popover-any[data-side="inline-end"] { margin-inline: 6px; }
@media (prefers-reduced-motion: reduce) { .popover { transition: none; } }`}</CodeBlock>
      <p>
        <code>data-side</code> is the side where the popup <strong>is</strong>, after any flip. The{" "}
        <a href="/components/tooltip#data-attributes">Tooltip page</a> explains two caveats for
        margins and animations. There is no Arrow part. An arrow that you draw with a pseudo-element
        on <code>[data-side]</code> follows a flip (see the{" "}
        <a href="/components/tooltip#arrow">Tooltip arrow</a>).
      </p>
      <h3 id="recipes">Recipes</h3>
      <h4>Submit, then close (controlled)</h4>
      <CodeBlock>{`const [open, setOpen] = useState(false);

<Popover.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
  <Popover.Trigger>Rename</Popover.Trigger>
  <Popover.Popup initialFocus="[name=title]">
    <Popover.Title>Rename</Popover.Title>
    <form
      action={async (formData) => {
        await rename(formData);
        startTransition(() => setOpen(false)); // a library-driven close: view transition if set
      }}
    >
      <input name="title" defaultValue={title} />
      <SubmitButton>Save</SubmitButton>
      <Popover.Close>Cancel</Popover.Close>
    </form>
  </Popover.Popup>
</Popover.Root>`}</CodeBlock>
      <h4 id="opened-by-the-app">Controlled, opened by your app</h4>
      <CodeBlock>{`// The handler alone: Popover.Close, Escape and a click outside all close at once.
<Popover.Root open={open} onOpenChange={setOpen}>
  <Popover.Popup side={null} className="popover centered">…</Popover.Popup>
</Popover.Root>`}</CodeBlock>
      <p>
        Use <code>{"side={null}"}</code>, because there is no Trigger to anchor to. The browser
        centres the popover unless you position it.
      </p>
      <p>
        Open it with a plain <code>setOpen(true)</code> in an event handler, not in the action of
        another part, which would wait for every pending action in the app (
        <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>).
      </p>
      <p>
        Without an <code>openChangeAction</code>, <code>Popover.Close</code> closes the popover at
        once, even while a save is pending elsewhere. It calls{" "}
        <code>{'onOpenChange(false, { reason: "activate" })'}</code>. This has three consequences:
      </p>
      <ul>
        <li>
          You cannot refuse the close. If you keep <code>open</code>, the popover closes and opens
          again.
        </li>
        <li>
          The close animates with your CSS exit, not with the Popup's <code>transition</code>.
        </li>
        <li>
          A <code>Popover.Trigger</code> does nothing, and logs a warning in development.
        </li>
      </ul>
      <p>
        If you add <code>{"openChangeAction={setOpen}"}</code>, <code>Popover.Close</code> asks
        first, and also waits for every action that is pending in the app. Escape and a click
        outside still close at once, and so does your own urgent <code>setOpen(false)</code>.
      </p>
      <h4>Nested popovers</h4>
      <CodeBlock>{`<Popover.Root defaultOpen={false}>
  <Popover.Trigger>Share</Popover.Trigger>
  <Popover.Popup>
    <Popover.Title>Share</Popover.Title>
    <Popover.Root defaultOpen={false}>                {/* nested auto popover */}
      <Popover.Trigger>Permissions</Popover.Trigger>
      <Popover.Popup side="right" align="start">…</Popover.Popup>
    </Popover.Root>
  </Popover.Popup>
</Popover.Root>`}</CodeBlock>
      <p>
        An open inner popover keeps the outer one open. Escape closes the inner one, and the focus
        returns to "Permissions". A click outside closes both. The parts of the outer popover must
        be outside the inner Root.
      </p>
      <p>
        In Safari, a nested popover with position fallbacks can hang (WebKit bug 302008). If you see
        this, give the inner Popup <code>{"side={null}"}</code> and place it in CSS.
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <strong>Right-to-left.</strong> <code>inline-start</code>, <code>inline-end</code> and{" "}
          <code>align</code> follow the direction of the popup, so they are mirrored in an RTL page
          or container. Firefox misplaces a popover in a container whose direction differs from the
          page (<a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a>; see{" "}
          <a href="/components/tooltip#browser-notes">Tooltip</a>).
        </li>
        <li>
          <strong>CSS exit.</strong> It animates in Chromium and Safari. Firefox hides a popover
          instantly. The content stays mounted until the exit animation ends, so a popover that
          fades out is never empty.
        </li>
        <li>
          <strong>iOS.</strong> <code>position-try-fallbacks</code> together with{" "}
          <code>@starting-style</code> can hang (WebKit bug 317926).
        </li>
      </ul>
    </DocPage>
  );
}
