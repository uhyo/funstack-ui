import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { TooltipArrow } from "../examples/TooltipArrow.js";
import { TooltipToolbar } from "../examples/TooltipToolbar.js";
import { functionProps, renderProp } from "./shared-props.js";

export function TooltipPage() {
  return (
    <DocPage
      title="Tooltip"
      description="A tooltip built on the Popover API and CSS Anchor Positioning, with a native interestfor path in Chromium. Open state belongs to the browser."
    >
      <p className="page-intro">
        A Tooltip shows a short text next to a control on hover or keyboard focus, and follows the
        WAI-ARIA Tooltip pattern. The popup uses the Popover API and CSS Anchor Positioning, and you
        animate it with CSS.
      </p>

      <Example file="TooltipToolbar.tsx" css="tooltip.css">
        <TooltipToolbar />
      </Example>
      <p>
        Hover a button, or move focus to it with the keyboard. Escape, or any click, closes the
        tooltip. This example is a Server Component.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Tooltip } from "@funstack/ui/tooltip";

<Tooltip.Root>                              {/* no DOM: id, options, interaction */}
  <Tooltip.Trigger>Save</Tooltip.Trigger>   {/* button */}
  <Tooltip.Popup>                           {/* div[popover][role=tooltip] */}
    Saves the document (Ctrl+S)
    <Tooltip.Arrow />                       {/* optional: span[aria-hidden] */}
  </Tooltip.Popup>
</Tooltip.Root>`}</CodeBlock>
      <CodeBlock language="html">{`<button type="button" aria-describedby="_r_1_">Save</button>
<div id="_r_1_" popover="manual" role="tooltip" data-side="top" data-align="center"
     style="position-area: top; position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline">
  Saves the document (Ctrl+S)
  <span aria-hidden="true" data-side="top" data-align="center"></span>
</div>`}</CodeBlock>
      <ul>
        <li>
          <strong>Root renders no DOM</strong>, so the Trigger stays a direct child of your toolbar
          or flex row. There is no Portal and no Positioner part.
        </li>
        <li>
          <strong>Render the Popup immediately after the Trigger.</strong> Otherwise some screen
          readers connect the tooltip to the wrong control.
        </li>
        <li>
          <strong>
            Inside running text, render a <code>{"<span>"}</code> Popup
          </strong>{" "}
          with <code>{"render={<span />}"}</code>. The default <code>{"<div>"}</code> cannot be
          inside a <code>{"<p>"}</code>: the server HTML no longer matches React's tree, and
          hydration fails. The content must then be phrasing content, such as text, <code>kbd</code>{" "}
          and <code>span</code>.
        </li>
        <li>
          <strong>One Trigger per Root.</strong>
        </li>
        <li>
          <strong>Arrow is optional</strong>, and draws nothing itself. It has the same{" "}
          <code>data-side</code> and <code>data-align</code> as the Popup, so your CSS can place it
          (see <a href="#arrow">Arrow</a>).
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="skip-delay">Skip-delay</h4>
      <p>
        While one tooltip is showing, the next one appears at once. A user who moves the pointer
        along a toolbar, or uses the arrow keys in it, sees each tooltip without a wait. You do not
        have to set up anything.
      </p>
      <p>
        <strong>
          A tooltip opens without a delay while any <code>{'[role="tooltip"]:popover-open'}</code>{" "}
          exists in the document. The tooltip that was showing is hidden at once.
        </strong>
      </p>
      <ul>
        <li>
          <strong>There is no provider and no prop.</strong> The rule applies to the whole page,
          across React roots, and also to tooltips from other libraries. You cannot turn it off.
        </li>
        <li>
          <strong>It lasts while the previous tooltip is showing</strong>, including its{" "}
          <code>closeDelay</code> (150 ms by default). When that tooltip has closed, the next one
          waits for its own <code>delay</code> again.
        </li>
        <li>
          <strong>
            With <code>experimental_interestFor</code>, it needs a small stylesheet
          </strong>
          , which the library adds to <code>{"<head>"}</code> through React. Under a strict{" "}
          <code>style-src</code>, the stylesheet needs a hash or a nonce (
          <a href="/concepts/content-security-policy">Content Security Policy</a>). If it is
          blocked, only skip-delay is lost, and each tooltip opens after its own <code>delay</code>.
        </li>
        <li>
          <strong>You can skip the entry animation too.</strong> A Popup that opened without a delay
          has <code>data-instant</code> while it is shown. With{" "}
          <code>{".tip[data-instant] { transition: none; }"}</code>, only the first tooltip of a
          toolbar fades in. The attribute is removed when the tooltip closes, so the exit still
          animates. There is no <code>state</code> field for it, and it is not set before hydration.
        </li>
      </ul>
      <CodeBlock language="css">{`/* The library's rule (rendered by a Trigger with experimental_interestFor): */
@property --fsui-tooltip-warm { syntax: "<number>"; inherits: false; initial-value: 0; }
:root:has([role="tooltip"]:popover-open) [data-fsui-tooltip-trigger] { --fsui-tooltip-warm: 1; }`}</CodeBlock>

      <h4>Experimental flags</h4>
      <Table
        head={["Flags", "Chromium", "Firefox", "Safari"]}
        rows={[
          ["none", "`manual` popover + JS", "same", "same"],
          [
            "`experimental_hint`",
            "`hint` popover: native light dismiss, JS still attached",
            "same as Chromium",
            "`hint` unknown: behaves as `manual` + JS",
          ],
          [
            "`experimental_interestFor`",
            "native Trigger, no JS interaction listeners",
            "attribute ignored, JS path",
            "attribute ignored, JS path",
          ],
          ["both", "fully native, works before hydration", "as `experimental_hint`", "as no flags"],
        ]}
      />
      <CodeBlock>{`<Tooltip.Root provides="name">
  <Tooltip.Trigger experimental_interestFor className="icon-button">
    <SaveIcon />
  </Tooltip.Trigger>
  <Tooltip.Popup experimental_hint className="tip">Save</Tooltip.Popup>
</Tooltip.Root>`}</CodeBlock>
      <p>
        Without the flags, the popup is a <code>manual</code> popover, so that a tooltip never
        closes an open menu or listbox.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Tooltip.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "delay",
            type: "number",
            default: "250",
            description:
              "Milliseconds from hover or keyboard focus to open. Skipped while another tooltip is showing (see [Skip-delay](#skip-delay)).",
          },
          {
            name: "closeDelay",
            type: "number",
            default: "150",
            description:
              "Milliseconds from the moment when the pointer or the focus leaves to the close.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "The tooltip never opens. It still names or describes the Trigger.",
          },
          {
            name: "provides",
            type: '"description" | "name"',
            default: '"description"',
            description: (
              <>
                Which relation the tooltip provides for the Trigger. <code>"description"</code>:{" "}
                <code>aria-describedby</code>, for Triggers with their own name. <code>"name"</code>
                : <code>aria-labelledby</code>, for icon-only Triggers; do not also set{" "}
                <code>aria-label</code>.
              </>
            ),
          },
          {
            name: "children",
            type: "ReactNode | ((state: TooltipRootState) => ReactNode)",
            description: "The Trigger and the Popup.",
          },
        ]}
      />
      <PartFacts
        state={"`TooltipRootState` is `{ disabled }`."}
        owned={
          "none: the Root renders no element (no `ref`, `className` or `style`). There is no `open`, no `defaultOpen` and no action (see [Browser-owned state](#browser-owned-state))."
        }
      />

      <h4>
        <code>Tooltip.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "experimental_interestFor",
            type: "boolean",
            default: "false",
            description: (
              <>
                Renders <code>interestfor</code> and <code>interest-delay-start/end</code> so the
                browser owns hover, focus, Escape and long-press. Where the element implements{" "}
                <code>interestForElement</code> (Chromium), the library attaches no interaction
                listeners (only a passive <code>beforetoggle</code> that writes{" "}
                <code>data-instant</code>); elsewhere the attribute is ignored and the JS path runs.
                Pair with <code>Popup experimental_hint</code>. Also renders the{" "}
                <code>data-fsui-tooltip-trigger</code> marker and the skip-delay stylesheet (see
                Skip-delay).
              </>
            ),
          },
          ...functionProps("TooltipTriggerState"),
          renderProp("button", "TooltipTriggerState"),
        ]}
      />
      <PartFacts
        state={"`TooltipTriggerState` is `{ disabled }`."}
        owned={
          "`aria-describedby` or `aria-labelledby`, depending on `provides`, merged with your ids. Also `data-disabled` and, with `experimental_interestFor`, `interestfor`, the `interest-delay-*` style and `data-fsui-tooltip-trigger`."
        }
        note={
          'Every `<button>` prop passes through, including `onClick` and `type` (default `"button"`).'
        }
      />

      <h4>
        <code>Tooltip.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "side",
            type: '"top" | "bottom" | "left" | "right" | "inline-start" | "inline-end" | null',
            default: '"top"',
            description: (
              <>
                Placement through inline <code>position-area</code>, with{" "}
                <code>position-try-fallbacks</code> flipping it when it does not fit.{" "}
                <code>"inline-start"</code> / <code>"inline-end"</code> follow the popup's direction
                (<code>inline-end</code> is the right in LTR, the left in RTL); the other four are
                physical. <code>null</code> emits no inline positioning and no{" "}
                <code>data-side</code> / <code>data-align</code>, so your stylesheet owns placement.
              </>
            ),
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"center"',
            description: (
              <>
                Alignment along the side. On a top / bottom side, <code>start</code> /{" "}
                <code>end</code> are inline-relative (<code>start</code> lines up the inline-start
                edges: the left in LTR, the right in RTL); on the other sides they are the top /
                bottom edges. Ignored when <code>side</code> is <code>null</code>.
              </>
            ),
          },
          {
            name: "experimental_hint",
            type: "boolean",
            default: "false",
            description: (
              <>
                Renders <code>popover="hint"</code> instead of <code>"manual"</code>: native light
                dismiss, and the tooltip can open over an open menu without closing it. Engines that
                do not know <code>hint</code> treat it as <code>manual</code>, and the JS Escape and
                click handling stays.
              </>
            ),
          },
          ...functionProps(
            "TooltipPopupState",
            "Rendered when the tooltip mounts, not when it opens. Keep the content static and without controls.",
          ),
          renderProp(
            "div",
            "TooltipPopupState",
            "A `<span>` for a tooltip inside running text (phrasing content only).",
          ),
        ]}
      />
      <PartFacts
        state={
          "`TooltipPopupState` is `{ disabled, side, align }`. While the tooltip is shown, `side` and `align` say where the browser placed it, and `side` is physical. Otherwise they are your props."
        }
        owned={
          '`id`, `popover`, `role` (`"tooltip"`), `data-disabled`, and `data-side` / `data-align` unless `side` is `null`.'
        }
        note={
          'Your `style` wins over the library\'s placement. For example, `style={{ positionArea: "bottom span-right" }}` places one tooltip differently, and `data-side` then reports where it is.'
        }
      />

      <h4>
        <code>Tooltip.Arrow</code>
      </h4>
      <PropsTable
        rows={[...functionProps("TooltipArrowState"), renderProp("span", "TooltipArrowState")]}
      />
      <PartFacts
        state={
          "`TooltipArrowState` is `{ side, align }`, the Popup's values (resolved while shown)."
        }
        owned={"`aria-hidden`, and `data-side` / `data-align` unless the Popup's `side` is `null`."}
        note={"Render it inside `Tooltip.Popup`."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:popover-open`", "Popup", "The tooltip is showing."],
          [
            "`data-side`",
            "Popup, Arrow",
            "While shown, the side where the browser placed the popup, after any flip: `top`, `bottom`, `left` or `right`. Otherwise the side that you asked for. Absent with `side={null}`.",
          ],
          [
            "`data-align`",
            "Popup, Arrow",
            "While shown, the alignment that the browser used. Otherwise the one that you asked for. Absent with `side={null}`.",
          ],
          [
            "`data-instant`",
            "Popup",
            "While shown, if the tooltip opened without a delay because another one was showing. See [Skip-delay](#skip-delay).",
          ],
          ["`data-disabled`", "Trigger, Popup", "The Root's `disabled` prop."],
          [
            "`data-fsui-tooltip-trigger`",
            "Trigger",
            "Internal, with `experimental_interestFor` only. Do not style with it.",
          ],
        ]}
      />
      <p>
        <code>data-side</code> is the side where the popup <strong>is</strong>. The browser places
        the popup and may flip it, and the library then updates the attribute, also on scroll and on
        resize. Two styles need care because of this:
      </p>
      <ul>
        <li>
          <strong>
            An entry animation that depends on <code>data-side</code>.
          </strong>{" "}
          With <code>@starting-style</code>, it starts from the side that you asked for, even if the
          popup flips. Animate the opacity or a fixed offset instead, as below.
        </li>
        <li>
          <strong>A gap that you write as a margin on one side.</strong> A flip also swaps the
          margins of the popup. Put a static margin on the edge that you asked for, without{" "}
          <code>[data-side]</code>, and the flip moves it. Or set a margin on both edges for each{" "}
          <code>data-side</code>, including the values <code>inline-start</code> and{" "}
          <code>inline-end</code>.
        </li>
      </ul>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "Hover",
            "Trigger",
            "Opens after `delay`, or at once while another tooltip is showing. Stays open while the pointer is on the Trigger or the Popup.",
          ],
          ["Pointer leaves", "Trigger and Popup", "Closes after `closeDelay`."],
          [
            "Keyboard focus",
            "Trigger",
            "Opens after `delay`, or at once while another tooltip is showing. Focus from a click does not open it.",
          ],
          ["Blur", "Trigger", "Closes after `closeDelay`."],
          [
            "Escape",
            "anywhere",
            "Closes, wherever the focus is. Before the tooltip shows, Escape on the Trigger cancels it. Only the tooltip closes, not a Dialog, Menu or toast around it. If a handler calls `preventDefault()` on the Escape, the tooltip stays open. Do not call `stopPropagation()`: inside a modal Dialog, the same Escape would then close the dialog.",
          ],
          [
            "Pointer press",
            "anywhere",
            "Closes. It opens again only when the pointer leaves and comes back, or the focus leaves and returns.",
          ],
          [
            "Touch",
            "Trigger",
            "Never opens. The exception is a long press in Chromium with `experimental_interestFor`.",
          ],
        ]}
      />
      <ul>
        <li>
          The popup has <code>{'role="tooltip"'}</code>. The Trigger has{" "}
          <code>aria-describedby</code> or <code>aria-labelledby</code>, depending on{" "}
          <code>provides</code>. A screen reader announces the text on focus, even while the popup
          is hidden.
        </li>
        <li>
          The Trigger must be focusable. A natively <code>disabled</code> button never shows a
          tooltip, so use <code>{'aria-disabled="true"'}</code> on a control that needs one.
        </li>
        <li>
          A tooltip must not contain controls. For a preview with links and buttons, use a{" "}
          <a href="/components/hover-card">HoverCard</a>. For content that the user works in, use a{" "}
          <a href="/components/dialog">Dialog</a> or a <a href="/components/popover">Popover</a>.
        </li>
        <li>
          Do not put important information only in a tooltip, because touch users may never see it.
        </li>
      </ul>
      <p>
        In development, the library logs a warning in three cases: <code>{'provides="name"'}</code>{" "}
        together with an <code>aria-label</code>, a Trigger that is not focusable, and a popup that
        contains focusable content.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "None, and there is no `transition` prop. Animate the popup in CSS on `:popover-open`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={"None. There is no optimistic state and no `data-pending`."}
      />

      <BehaviourSection
        id="suspense"
        summary={
          "The content of the Popup renders when the tooltip mounts, not when it opens. If it can suspend, put a `<Suspense>` inside `Tooltip.Popup`. A boundary above the Root would hide the Trigger too."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "Whether a tooltip is showing is not state of your app, so the browser owns it. There is no `open` prop and no callback."
        }
      >
        <p>
          Style the popup with <code>:popover-open</code>, and the Trigger of an open tooltip with{" "}
          <code>:has(+ :popover-open)</code>:
        </p>
        <CodeBlock language="css">{`.tip {
  opacity: 0;
  translate: 0 4px;
  transition: opacity 120ms, translate 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete;
}
.tip:popover-open {
  opacity: 1;
  translate: 0 0;
  @starting-style { opacity: 0; translate: 0 4px; }
}
.tip[data-instant] {
  transition: none; /* a warm open (another tooltip was showing): no entry animation */
}
@media (prefers-reduced-motion: reduce) {
  .tip { transition: none; }
}`}</CodeBlock>
        <p>
          If you must know when a tooltip opens, for example for analytics, listen to the{" "}
          <code>toggle</code> event of the popup through a <code>ref</code>.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="before-hydration"
        summary={
          "The text already names or describes the Trigger, because the ARIA attributes are in the HTML. The tooltip shows after hydration. With both experimental flags in Chromium, it shows before that."
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4 id="arrow">Arrow</h4>
      <Example file="TooltipArrow.tsx" css="tooltip.css">
        <TooltipArrow />
      </Example>
      <p>
        Scroll until the first button is near the top of the window, and hover it. The browser flips
        the tooltip below the button, and the arrow moves to the edge that faces the button. Without
        an <code>Arrow</code>, the same CSS works on a pseudo-element of the Popup:
      </p>
      <CodeBlock language="css">{`.tip::after { content: ""; position: absolute; width: 8px; height: 8px; background: inherit; rotate: 45deg; }
.tip[data-side="top"]::after { bottom: -4px; inset-inline-start: calc(50% - 4px); }
.tip[data-side="bottom"]::after { top: -4px; inset-inline-start: calc(50% - 4px); }`}</CodeBlock>

      <h4>A link Trigger</h4>
      <CodeBlock>{`<Tooltip.Root>
  <Tooltip.Trigger render={<a href="/pricing" />}>Pricing</Tooltip.Trigger>
  <Tooltip.Popup className="tip">Opens the pricing page</Tooltip.Popup>
</Tooltip.Root>`}</CodeBlock>
      <p>
        <code>experimental_interestFor</code> applies only to buttons and links. For any other
        element, such as a focusable <code>{"<span tabIndex={0}>"}</code>, the library handles the
        hover and the focus.
      </p>
      <h4 id="library-part-trigger">Another library part as the Trigger</h4>
      <CodeBlock>{`<ToggleGroup.Root aria-label="Text style" defaultValue={["bold"]} valueChangeAction={saveStyles}>
  <Tooltip.Root provides="name">
    <Tooltip.Trigger render={<ToggleGroup.Item value="bold" className="tool" />}>
      <BoldIcon />
    </Tooltip.Trigger>
    <Tooltip.Popup className="tip">Bold</Tooltip.Popup>
  </Tooltip.Root>
  <Tooltip.Root provides="name">
    <Tooltip.Trigger render={<ToggleGroup.Item value="italic" className="tool" />}>
      <ItalicIcon />
    </Tooltip.Trigger>
    <Tooltip.Popup className="tip">Italic</Tooltip.Popup>
  </Tooltip.Root>
</ToggleGroup.Root>

<Tooltip.Root>
  <Tooltip.Trigger render={<Toggle pressedChangeAction={setTrackChanges} className="tool" />}>
    Track changes
  </Tooltip.Trigger>
  <Tooltip.Popup className="tip">Mark every edit for review</Tooltip.Popup>
</Tooltip.Root>`}</CodeBlock>
      <p>
        Each part keeps its own job. <code>Tooltip.Trigger</code> adds the name or the description,
        and the hover and focus behaviour. The <code>ToggleGroup.Item</code> or <code>Toggle</code>{" "}
        renders the <code>{"<button>"}</code> and does everything else.
      </p>
      <ul>
        <li>
          <strong>
            Put the props of the Toggle or Item on the <code>render</code> element
          </strong>
          : <code>value</code>, <code>disabled</code>, the action and <code>className</code>. Do not
          put a <code>className</code> on the <code>Tooltip.Trigger</code> if the other one is a
          function, because the two cannot be joined. The children may go on either.
        </li>
        <li>
          <strong>A disabled Toggle or Item shows no tooltip</strong>, because it is natively
          disabled. Inside a <a href="/components/toolbar">Toolbar</a> it is{" "}
          <code>aria-disabled</code>, so its tooltip still opens.
        </li>
      </ul>
      <p>
        You can do the same with any part of the library that renders a button. A common case is the
        Trigger of an overlay. For example, <code>{"render={<Dialog.Trigger />}"}</code> gives an
        icon button that the tooltip names and that opens the dialog on a click. Keep the overlay's
        Trigger inside its own Root.
      </p>
      <CodeBlock>{`<Popover.Root>
  <Tooltip.Root provides="name">
    <Tooltip.Trigger render={<Popover.Trigger className="icon-button" />}>
      <BellIcon />
    </Tooltip.Trigger>
    <Tooltip.Popup className="tip">Notifications</Tooltip.Popup>
  </Tooltip.Root>
  <Popover.Popup className="popover">…</Popover.Popup>
</Popover.Root>`}</CodeBlock>
      <h4>Placement entirely in CSS</h4>
      <CodeBlock>{`<Tooltip.Popup side={null} className="tip tip-beside">...</Tooltip.Popup>`}</CodeBlock>
      <CodeBlock language="css">{`.tip-beside {
  /* self-* keywords follow the popup's direction; plain logical ones (inline-end) would follow
     the root's only, because the popup is in the top layer. */
  position-area: self-x-end;
  position-try-fallbacks: flip-inline;
  margin-inline: 6px;
}`}</CodeBlock>
      <p>
        With <code>{"side={null}"}</code> there is no <code>data-side</code>, because the library
        cannot read the result of your own <code>@position-try</code> rules.
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <h4>Right-to-left</h4>
      <p>
        <code>{'side="inline-start"'}</code>, <code>{'side="inline-end"'}</code> and{" "}
        <code>align</code> follow the direction of the popup, which it inherits. They are therefore
        mirrored in an RTL page and in a <code>{'dir="rtl"'}</code> container, also before
        hydration. <code>top</code>, <code>bottom</code>, <code>left</code> and <code>right</code>{" "}
        stay physical. While the tooltip is shown, <code>data-side</code> is always physical.
      </p>
      <Callout title="Firefox and RTL containers">
        <p>
          Firefox misplaces a popover in a container whose direction differs from the page, such as
          an RTL section in an LTR page (Mozilla bug 2019601, tracked in{" "}
          <a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a>). A page that is RTL as a
          whole is fine. The library has no workaround.
        </p>
      </Callout>
      <h4>
        <code>disabled</code> and <code>experimental_interestFor</code> in Chromium
      </h4>
      <p>
        With <code>experimental_interestFor</code>, <code>disabled</code> can leave the trigger
        without a tooltip in Chromium. This happens if <code>disabled</code> turns on and off again
        while the pointer or the keyboard focus is on the trigger. Hovering or focusing it then
        shows nothing. The cause is a Chromium bug: an element that loses its{" "}
        <code>interestfor</code> attribute during interest cannot gain interest again.
      </p>
      <ul>
        <li>Without the flag, and in Firefox and Safari, a fresh hover opens the tooltip again.</li>
        <li>
          If <code>disabled</code> can change while the user is on the trigger, for example on a
          button that locks while it saves, do not use <code>experimental_interestFor</code> on that
          Trigger.
        </li>
        <li>
          The issue is tracked in <a href="https://github.com/uhyo/funstack-ui/issues/273">#273</a>.
          The library has no workaround and waits for the browser fix.{" "}
          <a href="/components/hover-card#browser-notes">HoverCard</a> has the same problem.
        </li>
      </ul>
    </DocPage>
  );
}
