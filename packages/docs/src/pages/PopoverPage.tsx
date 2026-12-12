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
        Built on <code>popover="auto"</code>, a <code>&lt;dialog&gt;</code> element, a{" "}
        <code>popovertarget</code> Trigger and an Invoker Command Close. The platform supplies the
        top layer, light dismiss, Escape, one-at-a-time stacking with nesting, placement next to the
        trigger, a declarative trigger that works before hydration, and focus return. The library
        adds the asynchronous half: opening a popover whose content loads is a transition, so the
        trigger shows <code>data-pending</code> and the popover opens once its content is ready; and
        the closes the user asks a part for run through the library too, so{" "}
        <code>&lt;ViewTransition&gt;</code> can animate the exit, in Firefox as well.
      </p>

      <Example file="PopoverShare.tsx" css="popover.css">
        <PopoverShare />
      </Example>
      <p>
        This share popover is a Server Component in JS-free mode. The Trigger and Done are native
        invokers, so it works before hydration and with JavaScript disabled; the platform's dialog
        focusing steps put focus on the input, the first focusable element.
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
          <strong>Root renders no DOM.</strong> Trigger and Popup are linked by id through{" "}
          <code>popovertarget</code>. Render the Popup <strong>right after the Trigger</strong>{" "}
          where the layout allows: Safari 27.0 does not put a far-away popover next in the Tab order
          after its trigger. A <code>&lt;button popovertarget&gt;</code> or{" "}
          <code>&lt;button commandfor command&gt;</code> of your own that targets the popover is a{" "}
          <a href="/concepts/browser-owned-state#foreign-invoker">foreign invoker</a> (see{" "}
          <a href="#other-openers">Other ways to open and close</a>).
        </li>
        <li>
          <strong>
            Popup is the <code>&lt;dialog popover&gt;</code> itself.
          </strong>{" "}
          There is no Portal, Positioner, Arrow or Backdrop part: the top layer and CSS Anchor
          Positioning make them unnecessary, and a portalled popover would be inert inside a modal
          Dialog. A Popover nested inside a Popup is a nested popover; a Dialog opened from a Popup
          keeps it open.
        </li>
        <li>
          <strong>
            Never inside a <code>&lt;p&gt;</code>.
          </strong>{" "}
          A <code>&lt;dialog&gt;</code> or <code>&lt;div&gt;</code> cannot sit in running text: the
          HTML parser closes the paragraph before it, so server-rendered HTML no longer matches
          React's tree and hydration fails (React also warns in development). A{" "}
          <code>&lt;span&gt;</code> Popup is not an option (see <code>render</code> below). For a
          Trigger inside a sentence, put the text in a <code>&lt;div&gt;</code> styled as your
          paragraph, or end the <code>&lt;p&gt;</code> and render the Popup right after it. The
          default <code>&lt;dialog&gt;</code> moves focus into itself on open, so it need not be
          adjacent; a <code>&lt;div&gt;</code> Popup away from its Trigger has the Safari 27.0 Tab
          order gap above.
        </li>
        <li>
          No <code>Form</code> part: a popover-shown <code>&lt;dialog&gt;</code> ignores{" "}
          <code>&lt;form method="dialog"&gt;</code>. "Submit, then close" is a{" "}
          <code>&lt;form action&gt;</code> plus a controlled <code>open</code> (recipe below), or a{" "}
          <code>Popover.Close action</code>.
        </li>
        <li>
          <code>render</code>: Popup renders a <code>&lt;dialog&gt;</code> (default) or a{" "}
          <code>&lt;div&gt;</code>; Trigger and Close render a <code>&lt;button&gt;</code> for the
          native invoker path, and another element works only through the library's click handler
          (library mode, or a Close with <code>action</code>). Wrong elements are development
          warnings.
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
            "the click is intercepted and dispatched in the Root's transition; `showPopover({ source: trigger })` runs in the commit that mounts the content. Any other open (a foreign invoker, a script) is cancelled at `beforetoggle` and routed the same way",
          ],
          [
            "Close by a part (Trigger, Close)",
            "the browser",
            "the library: `openChangeAction(false)` is awaited, then `hidePopover()` runs in the commit",
          ],
          [
            "Close by a dismissal (Escape, click outside, another popover)",
            "the browser",
            "the browser; a fact: `onOpenChange(false)` is called synchronously, nothing is pending, no view transition",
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
            "animates its own opens and library-driven closes (a string: this instance only)",
          ],
        ]}
      />
      <p>
        In library mode, opening and{" "}
        <a href="/concepts/browser-owned-state#parts-close">a part's close</a> are the library's; a{" "}
        <a href="/concepts/browser-owned-state#dismissal">dismissal</a> (Escape, a click outside,
        another popover opening) is the browser's: a fact, reported to <code>onOpenChange</code> (
        <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a>). The mode
        is decided on the first render; switching later is not supported (development warning).
      </p>

      <h4 id="other-openers">Other ways to open and close</h4>
      <ul>
        <li>
          <strong>
            <a href="/concepts/browser-owned-state#foreign-invoker">Foreign invokers</a> and
            scripts:
          </strong>{" "}
          in library mode any open that the library did not start (a{" "}
          <code>&lt;button commandfor command="show-popover"&gt;</code>, a{" "}
          <code>&lt;button popovertarget&gt;</code>, a script <code>showPopover()</code>) is
          cancelled at <code>beforetoggle</code> and dispatched with that <code>ToggleEvent</code>.
          A foreign close happens natively, so it is a fact: <code>onOpenChange(false)</code> with{" "}
          <code>"activate"</code> and a <code>hide-popover</code> or <code>toggle-popover</code>{" "}
          command's <code>CommandEvent</code>, or a <code>&lt;button popovertarget&gt;</code>'s{" "}
          <code>beforetoggle</code> <code>ToggleEvent</code>, whose <code>source</code> is the
          button. Escape, a click outside and a script <code>hidePopover()</code> are{" "}
          <code>"dismiss"</code> facts.
        </li>
        <li>
          <strong>A right- or middle-click outside</strong> closes it in every engine, as a click
          outside does: Chromium&apos;s light dismiss alone would leave it open, Firefox&apos;s
          closes it. It is a <code>"dismiss"</code> fact whose <code>details.event</code> is the{" "}
          <code>contextmenu</code> (or the middle button&apos;s <code>pointerdown</code>); the
          browser&apos;s own context menu still opens. A right-click on the popup, on a popup nested
          in it, on its Trigger or on an InterestTrigger naming it leaves it open. In JS-free mode
          the same close runs once the page has hydrated.
        </li>
        <li>
          <strong>
            Interest (Chromium, experimental, <code>Popover.experimental_InterestTrigger</code>):
          </strong>{" "}
          an element that opens the Popover by interest only: hover, keyboard focus or a long-press,
          after the browser&apos;s <code>interest-delay</code>. It renders a{" "}
          <code>&lt;button&gt;</code> whose <code>interestfor</code> names the Popup (written after
          hydration), so you never need the Popup&apos;s id. Interest opens the popup through the
          library (<code>openChangeAction(true)</code>, the Root&apos;s transition, Suspense),
          anchored to the element; lost interest hides it: a <code>"dismiss"</code> fact,{" "}
          <code>onOpenChange(false)</code>, whose <code>details.event</code> is the{" "}
          <code>loseinterest</code> event. Lost interest while the open is still pending cancels it
          (a request, <code>openChangeAction(false, {'{ reason: "dismiss" }'})</code>, superseding
          the open). A Trigger-click open stays open on lost interest, as in the platform, and focus
          is not returned to the Trigger after a lost-interest hide. A{" "}
          <code>&lt;button interestfor&gt;</code> of your own behaves the same way.{" "}
          <strong>In Firefox and Safari it does nothing</strong> (no <code>interestfor</code>, and
          no JavaScript fallback): render a <code>Popover.Trigger</code> as well, as below, or use a{" "}
          <a href="/components/hover-card">HoverCard</a> for a hover preview in every engine. The
          Trigger itself has no interest option: HTML&apos;s author guidance rules out one element
          that shows the same rich content on interest and on activation, so "hover to preview,
          click to pin" is not a pattern the library recommends. For a name or description (
          <code>role="tooltip"</code> content), use <a href="/components/tooltip">Tooltip</a>.
        </li>
      </ul>
      <Example file="PopoverInterest.tsx" css="popover.css">
        <PopoverInterest />
      </Example>
      <p>
        In Chromium, hover or focus "Build #482": the button shows <code>data-pending</code> while
        the summary loads, the popup appears complete and hides when you move away. "Details" opens
        the same popup by click in every engine. The Popup is a <code>&lt;div&gt;</code>, so a hover
        open does not take focus from the page.
      </p>

      <h4 id="nested-popups">Popups inside a popup</h4>
      <p>
        A popup open inside another one (a Popover or Dialog in a Popover's content) changes state
        only through its own request or its own dismissal. When the library closes the outer popup
        (its Close part or Trigger from the keyboard, a controlled <code>open={"{false}"}</code>, an
        item's activation, focus leaving a Menu or Combobox, lost interest), the inner one leaves
        the screen with it, still open in state: <code>onOpenChange</code> is not called, its
        Trigger keeps <code>data-open</code>, and it is shown again, on top, the next time the outer
        popup opens (if it is still mounted: content without <code>keepMounted</code> remounts from
        its <code>defaultOpen</code>). Dialogs, AlertDialogs and Drawers do the same for what is
        open inside them, also when a swipe dismisses a Drawer: the library performs that close, so
        it is not a press outside.
      </p>
      <p>
        What the browser does itself is reported as before, for each popup it hides. Escape closes
        the innermost popup only, for popups shown after a user interaction; popups the page shows
        by itself before the first one share one Escape (see{" "}
        <a href="/concepts/browser-owned-state#one-escape">One Escape closes one layer</a>). A press
        outside both closes both, the inner one first, each with{" "}
        <code>onOpenChange(false, {'{ reason: "dismiss" }'})</code>. A press inside the outer popup
        but outside the inner one, the outer Close part pressed with the pointer included, closes
        the inner one (the press landed outside it) before the click closes the outer one. The inner{" "}
        <code>onOpenChange</code> is called inside that hide, from the browser&apos;s closing{" "}
        <code>beforetoggle</code> event, before the click, so it runs before an outer{" "}
        <code>openChangeAction(false)</code> called in the click. When one gesture closes several
        popups, the popover-based ones (Popover, Menu, the Combobox and MultiSelect listboxes,
        HoverCard, a NavigationMenu panel) report innermost first, and all of them before a Dialog
        the same gesture closes, in every browser.
      </p>
      <p>
        The same holds when what hides is not a popup: a <code>keepMounted</code> Tabs panel
        switched away, an Accordion or Collapsible panel that closes, a{" "}
        <code>&lt;Suspense&gt;</code> fallback shown again over content that was shown, an{" "}
        <code>&lt;Activity&gt;</code> of your own. A popup open inside leaves the screen with it,
        still open and with no <code>onOpenChange</code>, and comes back with it{" "}
        <strong>without moving focus</strong> (the commit that brings it back may be an arrow key on
        a tab, or data arriving while the user types elsewhere); a modal Dialog takes focus, as it
        must. A popup in JS-free mode inside any of them, or inside a popup the library closes, is
        closed with it (the DOM is its only state) and is not shown again. Content you hide with
        your own CSS is not covered: close the popup first.
      </p>
      <h5 id="which-come-back">Which popups come back</h5>
      <p>
        One question decides:{" "}
        <strong>
          would the popup still be open if the user had only moved focus and the pointer away from
          it?
        </strong>{" "}
        A hide takes both away. A Popover (opened by its Trigger or by state, whatever its content),
        a Dialog, an AlertDialog and a Drawer stay open until they are dismissed or closed, so they
        step out and come back, as above. The popups that focus or the pointer hold open do not: a{" "}
        <a href="/components/menu">Menu</a> (with a ContextTrigger&apos;s and a Menubar&apos;s
        menus, and submenus), a <a href="/components/combobox">Combobox</a> or{" "}
        <a href="/components/multi-select">MultiSelect</a> listbox, a{" "}
        <a href="/components/navigation-menu">NavigationMenu</a> panel, a{" "}
        <a href="/components/hover-card">HoverCard</a>, and a Popover opened by interest (
        <code>interestfor</code>). When what is around one of them hides, in any of the ways above,
        it <strong>closes</strong>: its Root gets{" "}
        <code>onOpenChange(false, {'{ reason: "dismiss" }'})</code> once (no{" "}
        <code>details.event</code>, no <code>openChangeAction</code>), a menu&apos;s open submenus
        close with it, and it is still closed when its surroundings come back. A Tooltip, which has
        no open state, is hidden by its own pointer and focus rules.
      </p>
      <p>
        A controlled popup whose parent keeps <code>open</code> refuses that close: it stays hidden
        while its surroundings are, and is shown again with them, without moving focus. A Popover
        opened by interest that comes back this way is still an interest open: losing interest hides
        it, and the next hide of its surroundings closes it again. Focus is never left inside what
        hid (a Popover container hands it to its Trigger; elsewhere the browser decides). For a
        container the library closes, that <code>onOpenChange</code> runs inside React&apos;s commit
        (the container&apos;s layout effect): set state directly, as in every{" "}
        <code>onOpenChange</code>; a <code>flushSync</code> there makes React warn. A
        Combobox&apos;s typed text is left alone by the close: it reverts or commits only on a real{" "}
        <code>focusout</code>.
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
              "Controlled open state. undefined means uncontrolled. Selects library mode. Pass `onOpenChange` too: the browser closes the popover without asking (development warns).",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description:
              "Initial open state in uncontrolled library mode. A popover that starts open is shown after hydration (there is no attribute for an open popover in HTML); its content and the Trigger's `data-open` are already in the server HTML, while the Trigger is exposed collapsed until the popup is shown. `defaultOpen={false}` is the usual way to select library mode without an action.",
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
          "`PopoverRootState` is `{ open, pending }`; `open` is optimistic, and both are `false` in JS-free mode."
        }
        owned={
          "none: the Root renders no element (no `ref`, `className` or `style`), and no `disabled` (the Trigger has it)."
        }
      />

      <h4>
        <code>Popover.Trigger</code>
      </h4>
      <p>
        A <code>&lt;button popovertarget&gt;</code>: see{" "}
        <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a> for what that
        gives it, and for a Trigger rendered as another element. One per Root: it is the popover's
        anchor and focus-return target, and a press on a second Trigger while open counts as
        outside.
      </p>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`: a disabled button is not an invoker and never dispatches. Owned, so a `render` element cannot re-enable it. In library mode with a link or component `render`, `aria-disabled="true"` instead (the element stays focusable). A host link is `aria-disabled` in every mode (it cannot be natively disabled), and its click is cancelled. Inside a [`Toolbar.Root`](/components/toolbar), in every mode, a disabled Trigger is `aria-disabled="true"` instead: it stays focusable and in the arrow-key sequence, renders no invoker attribute, and its click is cancelled. A click runs no `onClick`, a `render` element\'s included, and is cancelled; a `render` element\'s `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).',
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
          "`PopoverTriggerState` is `{ open, pending, disabled }`; `pending` is true while the Root is pending: an open or a part's close, never a dismissal (a request still running when a dismissal superseded it keeps `pending` until that request settles). In JS-free mode `state.open` is `false` (React holds no value) while `data-open` follows the popup, written from its `toggle` event."
        }
        owned={
          "`type` (only on a `<button>`), `disabled`, `aria-disabled` (a host link; in library mode also a component `render`; inside a Toolbar), `popoverTarget` (only on an invoker), `aria-expanded` (only on a Trigger that is no invoker), `onClick` (library mode), `data-open`, `data-pending`, `data-disabled`. Owned and never written: `popoverTargetAction`, `commandfor`, `command`."
        }
        note={
          'A click on a `<button>` Trigger while open is a part\'s close; a second click during a pending open cancels it (the latest intent wins). A Trigger rendered as another element (library mode only) is light-dismissed by its press, before its click; that close is a plain dismissal, `onOpenChange(false)` with `"dismiss"` and the `beforetoggle`, and the click does nothing. `aria-haspopup` and `aria-controls` pass through.'
        }
      />

      <h4>
        <code>Popover.experimental_InterestTrigger</code>
      </h4>
      <p>
        Experimental (Chromium 142+; see <a href="/concepts/experimental">Experimental</a>). A{" "}
        <code>&lt;button type="button" interestfor&gt;</code> naming the Popup that opens it by
        interest only (<a href="#other-openers">Other ways to open and close</a>). Its click is
        yours and opens nothing. Does nothing in Firefox and Safari. Any number may name one Popup;
        it is not the Root&apos;s Trigger (the anchor of other opens and the focus-return target
        stay <code>Popover.Trigger</code>&apos;s). No <code>disabled</code>: stop rendering it
        instead.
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
            "A `<button>` or an `<a href>`: the elements `interestfor` applies to (another element is a development warning).",
          ),
        ]}
      />
      <PartFacts
        state={
          "`PopoverInterestTriggerState` is `{ open, pending }`: the Root's optimistic open state and pending flag (library mode); `open` is `false` in JS-free mode."
        }
        owned={
          "`type` (only on a `<button>`), `interestfor` (written after hydration, not in the server HTML), `data-open`, `data-pending`. Owned and never written: `popoverTarget`, `popoverTargetAction`, `commandfor`, `command`."
        }
        note={
          "**Render the Popup as a `<div>`** (`render={<div />}`): a default `<dialog>` Popup takes focus on every open, an open by interest included, so a pointer passing over this element would pull focus out of a field the user is typing in. Set the delays in CSS with `interest-delay` (or `interest-delay-start` / `-end`). An open by interest is anchored to this element and follows it in the Tab order."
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
              "Placement relative to the Trigger through inline `position-area`, with `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline` flipping it when it does not fit. `inline-start` / `inline-end` follow the popup's direction (`inline-end` is the right in LTR, the left in RTL); the other four are physical. `null` emits no inline placement and no `data-side` / `data-align`: your stylesheet owns placement.",
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"center"',
            description:
              "Alignment along the side. On a top / bottom side `start` / `end` are inline-relative (`start` lines up the inline-start edges: the left in LTR, the right in RTL); on the other sides the top / bottom edges. Ignored when `side` is `null`.",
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
              "Library mode only. The class of the `<ViewTransition>` around the popup element; without it no boundary is rendered. A string animates this popover's own opens and closes that the library dispatched (the Trigger, a Close part) and its own mount and unmount ([only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)), in all engines; nothing else (not another popover, not an unrelated transition, not content that changes inside). A controlled `open` you change in your own transition needs a map keyed on `fsui-popover-open` / `fsui-popover-close` plus `addTransitionType` ([recipe](/concepts/transitions#controlled)). A type map is React's: it names every popover that has it and that a commit with its types reaches, and each plays the class; end it with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Dismissals animate with CSS only.  Keep it static: changing it remounts the popup. Any value, `\"none\"` included, makes a mount of the Popup while it is open, or a second reveal of a mounted Popup by `<Suspense>` or `<Activity>`, inside a transition run the page cross-fade; a plain open does not, and neither does the mount of a closed Popup: it renders its element one commit after its mount, before paint, so its `ref` is still empty in the mount effects of the component that renders it ([two-step mount](/concepts/transitions#closed-popups)). While a view transition runs, the popup's CSS transitions are cut for the library's own show or hide (a `@keyframes` animation is not, and a dismissal keeps its CSS exit).",
          },
          ...functionProps("PopoverPopupState"),
          renderProp("dialog", "PopoverPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`PopoverPopupState` is `{ open, side, align }`; `open` is committed (`false` in JS-free mode; `:popover-open` is the DOM truth); `side` / `align` are where the browser placed the popup while it is shown (a physical side, after any fallback flip, in both modes), your props otherwise."
        }
        owned={
          '`id`, `popover` (`"auto"`), `open` (never rendered), `aria-modal` (`"false"`: Chromium exposes a `<dialog popover>` as modal otherwise), `data-side` / `data-align` (unless `side` is `null`); `aria-labelledby` and `aria-describedby` name the Title and the Description only while each is mounted (none while the content is not rendered), merged with yours.'
        }
        note={
          '`role="dialog"` is a default you can override (`"region"` or `"group"` for a non-interactive card). `onToggle` and `onBeforeToggle` are not accepted; use a `ref` for the platform events. Your `style` wins over the inline placement.'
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
              'What a click, Enter or Space does while this part\'s `action` is pending. `"ignore"`: nothing (the click is cancelled, `aria-disabled="true"` meanwhile). `"run"`: the action runs again (`data-pending` until every run has settled, no `aria-disabled`); the popover closes once the last run has settled, and only if the latest run resolved: a rejection leaves it open in both modes. No effect without `action`: the part then shows `data-pending` while the Root\'s close waits, never `aria-disabled`. See [A second click while pending](/concepts/pending-and-optimistic#second-click).',
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`; owned, so a `render` element cannot re-enable it. With a link or component `render` where the Close handles the click (library mode, or with `action`), `aria-disabled=\"true\"` instead (the element stays focusable). A host link is `aria-disabled` in every mode (it cannot be natively disabled), and its click is cancelled. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps("PopoverCloseState"),
          renderProp("button", "PopoverCloseState"),
        ]}
      />
      <PartFacts
        state={
          "`PopoverCloseState` is `{ pending, disabled }`; `pending` runs from the click until the close this part asked for has committed, with or without `action` (library mode)."
        }
        owned={
          "`type` (on a `<button>` only), `disabled`, `aria-disabled`, `commandfor`, `command` (not with `action`, and not on a link or other non-button host element), `onClick` (library mode, or with `action`), `data-pending`, `data-disabled`; a `render` element cannot re-enable a disabled Close. Owned and never written: `popoverTarget`, `popoverTargetAction`."
        }
        note={
          'In library mode the click is always intercepted, so every Close goes through the Root. By default (`whilePending="ignore"`) a second click while the action is pending is ignored (and cancelled), and the button is `aria-disabled="true"` for as long as it shows `data-pending` (the action and the hide); never natively disabled, so it keeps focus. To hide at once and finish the work in the background, do not return the promise: `action={() => { void apply(); }}`. If the user dismisses the popover and opens it again while the action runs, the action\'s close is dropped: it belonged to the earlier open. Popovers have no return value.'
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
          "the Popup's (`PopoverTitleState` and `PopoverDescriptionState` are `PopoverPopupState`)."
        }
        owned={"`id`."}
        note={
          "A dialog-role Popup with neither a Title nor an `aria-label` is a development warning once shown."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:popover-open`", "Popup", "The popover is shown (DOM truth, both modes)."],
          [
            "`data-side`, `data-align`",
            "Popup",
            "While shown: where the browser placed the popup (`top` / `bottom` / `left` / `right`, after any flip; read from the computed `position-area`). Otherwise the requested placement. Absent with `side={null}`.",
          ],
          [
            "`aria-expanded`",
            "Trigger, only when it is no [invoker](/concepts/browser-owned-state#popup-triggers): a link or other non-button element, or a disabled component `render`",
            "Whether the popup is shown (library mode). A `<button>` Trigger has none: the browser exposes the state.",
          ],
          [
            "`data-open`",
            "Trigger",
            "Library mode: optimistic open state. JS-free mode: whether the popup is shown, written from its `toggle` event.",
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
          [
            "`data-open`, `data-pending`",
            "experimental_InterestTrigger",
            "Library mode: the Root's optimistic open state, and an open or a part's close in flight.",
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
            "Toggles. Opening moves focus into the popup, as a `<dialog>` does: to the `initialFocus` target, else the first focusable element, else the popup itself (see Initial focus below).",
            "the browser (JS-free) or the Trigger",
          ],
          [
            "Tab / Shift+Tab",
            "Popup",
            "Moves through the popup; the popup follows the Trigger in focus order. Tab past the end leaves, and the popover stays open.",
            "the browser",
          ],
          [
            "Escape",
            "anywhere",
            'Closes the innermost open popover; focus returns to its Trigger; `onOpenChange(false, { reason: "dismiss" })`.',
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
          <strong>Initial focus.</strong> With the default <code>&lt;dialog&gt;</code>, opening runs
          the dialog focusing steps: the <code>initialFocus</code> target, else the first focusable
          element, else the popup itself (the APG non-modal dialog), in every engine. For a
          disclosure-style card that keeps focus on the Trigger, render a <code>&lt;div&gt;</code>:{" "}
          <code>render={"{<div />}"}</code> with <code>role="region"</code> and an{" "}
          <code>aria-label</code>.
        </li>
        <li>
          <strong>Focus return.</strong> The platform returns focus to the Trigger for the first
          popover in a stack. For a <strong>nested</strong> popover it returns nothing, so the
          library focuses the inner Trigger when focus was inside the popup and was left on the
          body. A click outside leaves focus where the click put it.
        </li>
        <li>
          <strong>ARIA.</strong> The Popup has <code>role="dialog"</code> and{" "}
          <code>aria-modal="false"</code> explicitly (WebKit implements no minimum role for
          popovers; Chromium would expose a <code>&lt;dialog popover&gt;</code> as modal). The
          browser exposes the Trigger's expanded state (
          <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a>). No{" "}
          <code>aria-haspopup</code> (the APG disclosure shape); add{" "}
          <code>aria-haspopup="dialog"</code> or <code>aria-controls</code> yourself if you want
          them.
        </li>
        <li>
          No focus trap and no <code>lightDismiss</code> or <code>modal</code> prop: light dismiss
          and Escape are what <code>popover="auto"</code> is. A panel that must survive stray clicks
          is a <a href="/components/dialog">Dialog</a>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "Library mode: `fsui-popover` plus `fsui-popover-open` or `fsui-popover-close`; a controlled change carries none unless you add them, and a dismissal starts no transition at all. JS-free mode starts no transitions. These types are public API: key a `transition` map on them, and add them with `addTransitionType` for a controlled change ([Transitions](/concepts/transitions#controlled)). A string `transition` is keyed on an internal per-instance type instead, which this component's own dispatch adds."
        }
      >
        <h4>ViewTransition: an exit in every engine</h4>
        <p>
          With <code>transition</code>, the Popup renders <code>&lt;ViewTransition&gt;</code> around
          the popover element itself. A library-driven open shows the popover in the layout effect
          of its commit and a library-driven close hides it in the layout effect of its commit, so
          the view transition captures the popup's box as <code>::view-transition-new</code> on open
          and <code>::view-transition-old</code> (with its content) on close. That is the only way a
          popover's exit can animate in Firefox.
        </p>
        <CodeBlock>{`<Popover.Popup transition={{ "fsui-popover-open": "pop-in", "fsui-popover-close": "pop-out", default: "none" }}>`}</CodeBlock>
        <p>
          A map like this one names every Popup that has it and that the commit reaches whenever any
          popover opens or closes, and each plays its class. On a page with several, give each{" "}
          <code>transition="pop"</code> instead (it animates that popover alone) and tell the open
          from the close in CSS with <code>:active-view-transition-type(fsui-popover-open)</code>.
        </p>
        <CodeBlock language="css">{`::view-transition-new(.pop-in) { animation: 160ms ease-out both pop-in; }
::view-transition-old(.pop-out) { animation: 120ms ease-in both pop-out; }
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}`}</CodeBlock>
        <ul>
          <li>
            Transition types: <code>fsui-popover</code> plus <code>fsui-popover-open</code> or{" "}
            <code>fsui-popover-close</code>. A controlled close carries none.
          </li>
          <li>
            Dismissals (Escape, a click outside) are facts: their commit is urgent, so they start no
            view transition and animate with the CSS exit only. Keep it next to{" "}
            <code>transition</code>: the library turns the popup&apos;s CSS transitions off for the
            moment of its own show and hide while a view transition runs, so you need no extra rule
            (
            <a href="/concepts/transitions#css-exit">
              A popup with a CSS exit and a view transition
            </a>
            ).
          </li>
          <li>
            A plain open starts no document view transition: the content mounts under the
            already-mounted popover element. A closed Popup with <code>transition</code> that mounts
            inside a transition (a Root inserted by one, a nested Popup mounting with the outer
            content) starts none either: it renders its element one commit after its mount, before
            paint (<a href="/concepts/transitions#closed-popups">two-step mount</a>). One that is
            open when it mounts, or a mounted one that <code>&lt;Suspense&gt;</code> or{" "}
            <code>&lt;Activity&gt;</code> reveals again, runs the page cross-fade (
            <a href="/concepts/transitions#transition-prop">the transition prop</a>, issue{" "}
            <a href="https://github.com/uhyo/funstack-ui/issues/35">#35</a>). The page receives no
            pointer events while a view transition runs: keep them short.
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Library mode: the Trigger shows the optimistic open state (`data-open`) and `data-pending` while an open or a part's close is in flight. A dismissal is a fact: the popup, `data-open`, the committed `open` and the expanded state assistive technology hears all change at once, and nothing is pending. The Popup's content renders from the committed `open`. A Close with an `action` is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger). Every Close shows `data-pending` from the click until the close it asked for has committed; without `action` it is never `aria-disabled`."
        }
      >
        <h4>Walkthrough (library mode)</h4>
        <Example file="PopoverActions.tsx" css="popover.css">
          <PopoverActions />
        </Example>
        <ol>
          <li>
            Click ⋯: the click is cancelled (so the native toggle does not run), the Trigger gets{" "}
            <code>data-open</code> and <code>data-pending</code> (it is exposed collapsed until the
            popup is shown), and <code>openChangeAction(true, {'{ reason: "activate" }'})</code>{" "}
            runs.
          </li>
          <li>
            The commit that sets committed <code>open</code> renders the Popup's children;{" "}
            <code>RowActions</code> suspends, so React holds the commit. The popup stays hidden; the
            Trigger keeps spinning.
          </li>
          <li>
            The data arrives: the content commits and{" "}
            <code>showPopover({"{ source: trigger }"})</code> runs in the same commit, so the popup
            is anchored below the Trigger and the platform focuses fully rendered content. With{" "}
            <code>transition="pop"</code> it animates in.
          </li>
          <li>
            Click Archive: the button shows its own pending label while its action runs; then the
            Close dispatches <code>openChangeAction(false, {'{ reason: "activate" }'})</code> and
            the commit that ends it hides the popup inside a view transition: the exit animates in
            every engine.
          </li>
          <li>
            Press Escape or click outside instead: the browser hides the popover at once (CSS fade),
            and the Root calls <code>onOpenChange(false, {'{ reason: "dismiss" }'})</code> in the
            same event. Nothing is pending, and <code>openChangeAction</code> is not called.
          </li>
        </ol>
        <Callout kind="warning" title="Refusing a close">
          <p>
            A controlled parent that keeps <code>open</code> after a <strong>part-initiated</strong>{" "}
            close vetoes it: nothing was hidden, the Trigger's <code>data-open</code> snaps back.
            After a <strong>dismissal</strong> the popover is already hidden; a parent that keeps{" "}
            <code>open</code> gets it re-opened at once, which the user sees as a blink. The re-open
            never moves focus: it stays where the dismissal put it (the Trigger after Escape, the
            element clicked outside), for the default <code>&lt;dialog&gt;</code> popup as for a{" "}
            <code>&lt;div&gt;</code> one. Adopt <code>false</code> in <code>onOpenChange</code>,
            directly (<code>onOpenChange={"{setOpen}"}</code>), not in <code>startTransition</code>{" "}
            and not after an <code>await</code>.
          </p>
        </Callout>
        <h4 id="slow-open-change-action">
          A slow <code>openChangeAction</code>
        </h4>
        <p>
          Here every <code>openChangeAction</code> call takes 2 seconds, like a server call, and{" "}
          <code>onOpenChange</code> logs the dismissals. The Trigger is exposed as expanded exactly
          while the popup is shown:
        </p>
        <Example file="PopoverSlowOpen.tsx" css="popover.css">
          <PopoverSlowOpen />
        </Example>
        <ul>
          <li>
            Open: the Trigger gets <code>data-open</code> and <code>data-pending</code> at once
            (here a spinner and ▴) and stays collapsed; the popup is shown, and the Trigger
            expanded, when the action settles.
          </li>
          <li>
            Close with the Trigger or Close: <code>data-open</code> goes at once, the popup stays
            shown and the Trigger expanded until the action settles.
          </li>
          <li>
            Escape or a click outside: a fact. The popup hides, <code>data-open</code> goes and the
            Trigger is collapsed at once; nothing is pending and the slow action is not called;{" "}
            <code>onOpenChange</code> is.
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
          "Content that suspends holds the open: the popup stays hidden with the Trigger pending, then shows once, complete. A `<Suspense>` inside the Popup opens at once with a skeleton instead."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "JS-free mode: the browser owns everything through the Trigger's `popovertarget` and the Close's Invoker Command. Library mode: opening and a close asked for by a part are requests (`openChangeAction`); a dismissal (Escape, a click outside, another popover opening) is the browser's, a fact: the popover closes at once and `onOpenChange(false)` is called with `reason: \"dismiss\"`. Dismissals animate with CSS only."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'JS-free mode: everything, including `autoFocus` in server-rendered markup, except a `Popover.Close` with `action`, which does nothing until hydration. Library mode: the Trigger opens the popover natively, but the content is not in the HTML yet; on hydration the Popup finds it open, dispatches `openChangeAction(true)` with `reason: "platform"` and the content mounts.'
        }
      >
        <h4 id="the-platform-paths">
          The <a href="/concepts/browser-owned-state#platform-path">platform paths</a>
        </h4>
        <ul>
          <li>
            <strong>Before hydration, JS-free mode:</strong> everything works, including{" "}
            <code>autoFocus</code> in server-rendered markup. After hydration, and for content React
            renders on the client, use <code>initialFocus</code>: React does not write{" "}
            <code>autofocus</code> on client-rendered elements.
          </li>
          <li>
            <strong>Before hydration, library mode:</strong> the Trigger already carries{" "}
            <code>popovertarget</code>, so a click opens the popover natively, but the content is
            not in the HTML yet (with <code>defaultOpen</code> it is, and the Trigger already has{" "}
            <code>data-open</code>; only the showing waits for hydration). On hydration the Popup
            finds it open and dispatches{" "}
            <code>openChangeAction(true, {'{ reason: "platform" }'})</code> with no event; the
            content mounts into the open popover. If the action rejects or a controlled parent
            refuses, the popover closes again.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="styling">Styling</h3>
      <p>
        The Trigger's styling hook is <code>data-open</code> in both modes (optimistic in library
        mode, written from the popup's <code>toggle</code> event in JS-free mode); a{" "}
        <code>&lt;button&gt;</code> Trigger has no <code>aria-expanded</code> to select on (
        <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a>). On a page
        that never hydrates, style the Trigger from the popup that follows it:
      </p>
      <CodeBlock language="css">{`.trigger[data-open] { color: var(--accent); }
/* Without JavaScript: the Popup right after the Trigger. */
.trigger:has(+ :popover-open) { color: var(--accent); }`}</CodeBlock>
      <p>
        The Popup emits no <code>data-open</code>: <code>:popover-open</code> is exact. Set a{" "}
        <code>display</code> of your own there only: on the Popup's class it overrides the
        browser&apos;s <code>display: none</code> and shows the closed popup (
        <a href="/getting-started#popup-display">Styling</a>). Enter and exit animate in CSS, in
        both modes:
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
        <code>data-side</code> is where the popup <strong>is</strong>, read from the computed{" "}
        <code>position-area</code> while it is shown; the{" "}
        <a href="/components/tooltip#data-attributes">Tooltip page</a> explains the mechanism, its
        render cost and the margin and animation caveats, which apply here as they are. Popover has
        no Arrow part; an arrow drawn with a pseudo-element on <code>[data-side]</code> follows a
        flip (see the <a href="/components/tooltip#arrow">Tooltip arrow</a>).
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
        Without a Trigger there is no anchor: the popover is centred by the UA stylesheet unless you
        position it, so use <code>side={"{null}"}</code>. Open it with a plain{" "}
        <code>setOpen(true)</code> from your own event handler, not from another part&apos;s action,
        which would wait for every action pending in the app (
        <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>).
      </p>
      <p>
        With no <code>openChangeAction</code> there is nobody to ask, so <code>Popover.Close</code>{" "}
        closes the popover in the click and tells{" "}
        <code>onOpenChange(false, {'{ reason: "activate" }'})</code>, also while a save is pending
        elsewhere. What this shape costs: no veto (a parent that keeps <code>open</code> at{" "}
        <code>true</code> sees it close and open again), the close animates with your CSS exit
        rather than the Popup&apos;s <code>transition</code>, and a <code>Popover.Trigger</code>{" "}
        does nothing there (a development warning says so). With{" "}
        <code>{"openChangeAction={setOpen}"}</code> added, <code>Popover.Close</code> is a request:
        it runs in the Root&apos;s transition and waits for a save pending elsewhere (about 1.4 s
        with a 1.5 s save), while Escape and a click outside still close at once, and so does an
        urgent <code>setOpen(false)</code> of your own, even while that request is held.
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
        Opening the inner keeps the outer open; Escape closes the inner and focus returns to
        "Permissions"; a click outside closes both. Outer parts must sit outside the inner Root. An
        inner Popup with <code>transition</code> that is closed when the outer content mounts costs
        the outer open nothing (<a href="/concepts/transitions#closed-popups">two-step mount</a>);
        one that is open then pays the page cross-fade. In Safari, a nested popover with{" "}
        <code>position-try-fallbacks</code> can hang (WebKit bug 302008): give the inner Popup{" "}
        <code>side={"{null}"}</code> and place it in CSS if you hit it.
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <strong>Right-to-left:</strong> <code>side="inline-start"</code> /{" "}
          <code>"inline-end"</code> and <code>align</code> on a top or bottom side use the{" "}
          <code>self-*</code> keywords, which follow the popup's inherited direction: an RTL page
          and an RTL container both mirror them, with no JavaScript. Firefox misplaces a popover
          inside a direction island (<a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a>
          ; see <a href="/components/tooltip#browser-notes">Tooltip</a>).
        </li>
        <li>
          The CSS exit animates in Chromium and Safari; Firefox hides a popover instantly. The
          library keeps the content mounted until the exit animation ends, so a fading popover is
          never empty.
        </li>
        <li>
          On iOS, <code>position-try-fallbacks</code> together with <code>@starting-style</code> can
          hang (WebKit bug 317926).
        </li>
      </ul>
    </DocPage>
  );
}
