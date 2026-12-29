import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { HoverCardMentions } from "../examples/HoverCardMentions.js";
import { HoverCardRepos } from "../examples/HoverCardRepos.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function HoverCardPage() {
  return (
    <DocPage
      title="HoverCard"
      description="A rich preview that appears when the user rests the pointer on a link or focuses it: the content loads when the user shows interest, and the card appears when it is ready."
    >
      <p className="page-intro">
        A HoverCard is a preview card for a link. It appears after a delay when the pointer rests on
        the link, or when keyboard focus reaches it. The card may contain links and buttons.
      </p>
      <p>
        Two other components are close to it. A <a href="/components/tooltip">Tooltip</a> is a name
        or a description, and has no controls. A <a href="/components/popover">Popover</a> opens on
        a click and takes the focus. A HoverCard never takes the focus when it opens.
      </p>
      <p>
        Opening is a transition, so the content can load when the user shows interest. The link has{" "}
        <code>data-pending</code> meanwhile. If the user moves on before the data arrives, the card
        never appears. A closed card does not render its content, so a page can have many of them
        and fetch nothing.
      </p>

      <Example file="HoverCardMentions.tsx" css="hover-card.css">
        <HoverCardMentions />
      </Example>
      <p>
        Hover a mention, or Tab to it. The first time, the link shows a dotted underline while the
        profile loads, and then the card appears. The example starts loading on{" "}
        <code>pointerenter</code> and <code>focus</code>, during the 600 ms delay.
      </p>

      <Callout kind="warning" title="Supplementary content only">
        <p>
          Some users never see the card: a tap on a touch screen follows the link, and a keyboard
          user may Tab past it before the delay. Everything in the card, including its buttons, must
          also be available on the page that the link opens.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { HoverCard } from "@funstack/ui/hover-card";

<HoverCard.Root>                                          {/* no DOM: ids, state, timers */}
  <HoverCard.Trigger href="/u/ada">@ada</HoverCard.Trigger>   {/* a */}
  <HoverCard.Popup>                                       {/* div[popover=manual][role=group] */}
    <UserPreview login="ada" />                           {/* mounted on open; may suspend */}
  </HoverCard.Popup>
</HoverCard.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Render the Popup right after the Trigger.</strong> Tab then goes from the link
          into the open card, and from the last control of the card to what follows the link. Root
          renders no DOM, so the parts need not be siblings.
        </li>
        <li>
          <strong>
            Inside running text, render a <code>{"<span>"}</code> card
          </strong>{" "}
          with <code>{"render={<span />}"}</code>, because a <code>{"<div>"}</code> cannot be inside
          a <code>{"<p>"}</code>. Its content must be phrasing content, such as <code>img</code>,{" "}
          <code>a</code>, <code>button</code> and <code>span</code>. You can also put the Popup
          after the paragraph. In Safari, the card is then not next in the Tab order if there is
          something focusable in between.
        </li>
        <li>
          <strong>The Trigger is a link</strong>, or a router link through <code>render</code>. A
          click on it follows the link and closes the card. A button works too, if its click does
          something else. For a button that opens the content on a click, use a{" "}
          <a href="/components/popover">Popover</a>.
        </li>
        <li>
          <strong>One Trigger per Root.</strong> Many Triggers cannot share a card. Use one Root for
          each: a closed card costs little, because its content is not mounted.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <Table
        head={["What happens", "Channel", "`reason`", "`details.event`"]}
        rows={[
          [
            "Hover (not touch) or keyboard focus (`:focus-visible`) held for `delay`",
            "`openChangeAction(true)`",
            '`"activate"`',
            "the `pointerenter` or `focus` event (the `beforetoggle` with `experimental_interestFor`)",
          ],
          [
            "Lost interest, Escape or a press while the open is still pending",
            "`openChangeAction(false)`",
            '`"dismiss"`',
            "the event that ended the interest, such as `pointerleave`, `blur` or `keydown`",
          ],
          [
            "Lost interest while shown: the pointer left the link and the card, or focus left both, for `closeDelay`",
            "`onOpenChange(false)`",
            '`"dismiss"`',
            "the event that began the close delay",
          ],
          ["Escape while shown", "`onOpenChange(false)`", '`"dismiss"`', "the `keydown`"],
          [
            "A press outside the card while shown, the link included",
            "`onOpenChange(false)`",
            '`"dismiss"`',
            "the `pointerdown`",
          ],
          [
            "`disabled` became true while shown",
            "`onOpenChange(false)`",
            '`"dismiss"`',
            "`undefined`",
          ],
          [
            "Script `showPopover()`",
            "`openChangeAction(true)`",
            '`"platform"`',
            "the opening `beforetoggle` event",
          ],
          [
            "Script `hidePopover()`; with `experimental_hint`, the browser's light dismiss or another hint",
            "`onOpenChange(false)`",
            '`"dismiss"`',
            "the closing `beforetoggle` event",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>The latest event wins.</strong> Any leave starts the close delay, and any enter
          cancels it. For example, a card that keyboard focus opened closes when the pointer crosses
          it and leaves.
        </li>
        <li>
          <strong>Every close by the user is a fact.</strong> It happens at once, even while an
          action is pending elsewhere in the app. You cannot refuse it: if you keep{" "}
          <code>{"open={true}"}</code>, the card is shown again, without moving the focus.
        </li>
        <li>
          <strong>A closed card needs fresh interest.</strong> After Escape or a press on the link,
          nothing opens the card until the pointer leaves and comes back, or the focus leaves and
          returns.
        </li>
        <li>
          <strong>Nesting.</strong> A card that opens never closes another popup. It also works
          inside a modal Dialog, a Popover or a Menu, and a press in it does not close them. A Menu,
          Popover, Tooltip or HoverCard that opens from inside the card keeps the card open.
        </li>
      </ul>

      <h4 id="surroundings-hide">When what is around it hides</h4>
      <p>
        An open card closes when something around it hides, because only the pointer or the focus on
        the Trigger holds it open. Examples are a Dialog, Drawer or Popover that closes, an
        Accordion or Collapsible panel, a tab, a <code>{"<Suspense>"}</code> that shows its fallback
        again, and an <code>{"<Activity>"}</code>.
      </p>
      <p>
        The Root calls <code>{'onOpenChange(false, { reason: "dismiss" })'}</code> once, without
        waiting for <code>closeDelay</code>. The card is still closed when its surroundings come
        back. If you keep the <code>open</code> of a controlled Root, it is shown again with them,
        without moving the focus. See{" "}
        <a href="/components/popover#which-come-back">Which popups come back</a>.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>HoverCard.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. Pass `openChangeAction={setOpen}` or `onOpenChange={setOpen}` with it. One of them is enough to hear every open and close. Without both, a warning is logged in development, because the card closes without asking. To keep a card open while you style it, use `open` with `onOpenChange={() => {}}`.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "false",
            description: "Initial open state when uncontrolled. Shown after hydration.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, HoverCardOpenChangeDetails>",
            description:
              "Called with `true` when the user hovers or focuses the link. Runs in the Root's transition, and the card appears when the action has resolved and the content is ready. Called with `false` if the user leaves before the card has appeared. Without an `onOpenChange`, it is also told about the close of a shown card, when the card has already closed. Nothing is pending for that call. In controlled mode, `details.reject()` in it shows the popup again ([one callback](/concepts/browser-owned-state#controlled-open)). If it rejects, no card appears, the link stays, and the error goes to the [ActionErrorProvider](/concepts/action-errors). To show the failure in the card, load the data in the content, with an Error Boundary inside the Popup. May be a Server Function. " +
              ACTION_WAITS,
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, HoverCardOpenChangeDetails>",
            description:
              'Called with `false` when the card has closed: the user left it, pressed Escape or pressed outside. With `experimental_hint`, another popover or a dialog that opens closes it too. `details.reason` is `"dismiss"`. Called synchronously, outside any transition, and not awaited. In controlled mode, set your state in it (`onOpenChange={setOpen}`), without `flushSync`. If it returns a promise, the card stays closed until the promise settles. A rejection goes to `reportError`. On a controlled Root without an `openChangeAction`, it is also called with `true` when the user hovers or focuses the link ([nothing waits](/concepts/action-props#urgent-open)).',
          },
          {
            name: "delay",
            type: "number",
            default: "600",
            description:
              "Milliseconds of hover or keyboard focus before the card is requested. It is longer than a Tooltip's delay on purpose, because a card loads data and puts its controls in the way of a keyboard user.",
          },
          {
            name: "closeDelay",
            type: "number",
            default: "300",
            description:
              "Milliseconds from the loss of interest to the close. The pointer has this time to move from the link into the card.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Hover and focus never open the card, and an open card is closed. The link itself still works. A controlled `open={true}` still shows the card.",
          },
          {
            name: "children",
            type: "ReactNode | ((state: HoverCardRootState) => ReactNode)",
            description:
              "The parts. The function form receives the optimistic state and must not suspend.",
          },
        ]}
      />
      <PartFacts
        state={
          '`HoverCardRootState` is `{ open, pending, disabled }`. `open` is optimistic. `HoverCardOpenChangeDetails` is `{ reason, event }`. `reason` is `"activate"` for an open by the user, `"dismiss"` for every close, and `"platform"` for a card that a script opened or that was open at hydration.'
        }
        owned={"none: the Root renders no element (no `ref`, `className` or `style`)."}
      />

      <h4>
        <code>HoverCard.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "experimental_interestFor",
            type: "boolean",
            default: "false",
            description:
              "Lets the browser decide when the card opens and closes, also with a long press on a touch screen. Chromium 142 and later. In Firefox and Safari, the card works as without this prop. A bug in Chromium breaks the link if `disabled` turns on and off while the user hovers it ([Browser notes](#browser-notes)). See [Experimental features](/concepts/experimental).",
          },
          ...functionProps(
            "HoverCardTriggerState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp("a", "HoverCardTriggerState"),
        ]}
      />
      <PartFacts
        state={
          "`HoverCardTriggerState` is `{ open, pending, disabled }`. `open` is optimistic. `pending` is `true` while the card is loading."
        }
        owned={
          "`data-open`, `data-pending`, `data-disabled`, and `interestfor` with `experimental_interestFor`. There is no ARIA attribute."
        }
        note={
          "`href` and every other anchor prop pass through, including your own `onPointerEnter`, `onFocus` and `onClick`. The element must be focusable. If it is not, such as an `<a>` without `href`, a warning is logged in development."
        }
      />

      <h4>
        <code>HoverCard.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "side",
            type: '"top" | "bottom" | "left" | "right" | "inline-start" | "inline-end" | null',
            default: '"bottom"',
            description:
              "The side of the Trigger. The browser flips it when the card does not fit. With `null`, the library places nothing and renders no `data-side` and no `data-align`, so your CSS places the card.",
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"center"',
            description: "Alignment along the side. Ignored when `side` is `null`.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              'With `false`, the children are mounted when the card opens, so content that suspends holds the open. With `true`, they are rendered in an `<Activity mode="hidden">` while the card is closed. Use `true` for one important card, not for a list of them.',
          },
          {
            name: "experimental_hint",
            type: "boolean",
            default: "false",
            description:
              'Renders `popover="hint"` instead of `"manual"` (Chrome 151+, Firefox 153+). A card that opens then closes an open Tooltip, and the browser\'s own light dismiss applies too. Safari treats it as `"manual"`.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the card. A string animates this card's own opens and its own [mount and unmount](/concepts/transitions#mount-unmount). Closes by the user animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-hover-card-open` and `fsui-hover-card-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps(
            "HoverCardPopupState",
            "Content, or a function of the part's state. Rendered from committed state; may suspend.",
          ),
          renderProp(
            "div",
            "HoverCardPopupState",
            "A `<span>` for a card inside running text (phrasing content only).",
          ),
        ]}
      />
      <PartFacts
        state={
          "`HoverCardPopupState` is `{ open, side, align }`. `open` is the committed state. While the card is shown, `side` and `align` say where the browser placed it. Otherwise they are your props."
        }
        owned={
          '`id`, `popover` (`"manual"`, or `"hint"` with the flag), `data-side` / `data-align` (unless `side` is `null`).'
        }
        note={
          '`role="group"` is a default that you can replace. A card with real actions may use `role="dialog"` with an `aria-label`. `onToggle` and `onBeforeToggle` are not accepted: use a `ref`. An `autofocus` inside the card has no effect. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups)).'
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:popover-open`", "Popup", "The card is shown."],
          [
            "`data-side`, `data-align`",
            "Popup",
            "While shown, where the browser placed the card, after any flip. Otherwise the placement that you asked for. Absent with `side={null}`.",
          ],
          [
            "`data-open`",
            "Trigger",
            "The optimistic open state. It is set as soon as the open is dispatched.",
          ],
          ["`data-pending`", "Trigger", "The card is loading."],
          ["`data-disabled`", "Trigger", "The Root's `disabled`."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "Tab",
            "before the Trigger",
            "The focus reaches the link, and the card opens after `delay`. The focus stays on the link.",
          ],
          [
            "Tab",
            "Trigger, card open",
            "The focus moves to the first focusable element of the card. If there is none, it moves to what follows.",
          ],
          ["Tab", "the card's last element", "Focus moves on; the card closes after `closeDelay`."],
          ["Shift+Tab", "the card's first element", "Back to the link; the card stays open."],
          ["Tab", "Trigger, before `delay` has passed", "The open is cancelled; focus moves on."],
          [
            "Escape",
            "anywhere",
            "Closes the card, or cancels an open that is still to come. If the focus is inside the card, it returns to the link. Only the card closes, not a Dialog or a toast around it. A popover or tooltip that is open inside the card closes first. If a handler calls `preventDefault()` on the Escape, the card stays open. Do not call `stopPropagation()`: inside a modal Dialog, the same Escape would then close the dialog.",
          ],
          ["Enter", "Trigger", "The link's own activation; the library does nothing."],
        ]}
      />
      <ul>
        <li>
          <strong>Tab enters the card.</strong> The controls of an open card are therefore in the
          way of a keyboard user who goes to the next link. This is why the delay is long. For
          content with many controls, use a <a href="/components/popover">Popover</a>.
        </li>
        <li>
          <strong>Opening never moves the focus.</strong> When a card closes with the focus inside
          it, the focus goes to <code>{"<body>"}</code>, or to where the user pressed. Only Escape
          returns it to the link.
        </li>
        <li>
          <strong>ARIA.</strong> The card has <code>{'role="group"'}</code> and follows the link in
          the reading order. It is not the link's description, and nothing is announced when it
          appears.
        </li>
        <li>
          <strong>WCAG 1.4.13.</strong> The card meets this criterion. Escape closes it, the pointer
          may move into it, and it stays until the interest is lost.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "An open has `fsui-hover-card` and `fsui-hover-card-open`. If the open is cancelled before the card appears, the cancel has `fsui-hover-card-close`. A close of a shown card starts no transition. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      >
        <p>
          Animate a HoverCard with CSS, because a close by the user starts no view transition. The
          exit animates in Chromium and Safari, not in Firefox. The <code>transition</code> prop is
          useful in two cases: when a skeleton is replaced by the content, and when your own code
          changes <code>open</code>.
        </p>
        <CodeBlock language="css">{`.card {
  margin: 6px; inset: auto;
  opacity: 0;
  transition: opacity 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete;
}
.card:popover-open { opacity: 1; }
@starting-style { .card:popover-open { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .card { transition: none; } }`}</CodeBlock>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Nothing is rendered or pending during `delay`. Then the Trigger gets `data-open` and `data-pending`, until the action has resolved and the content has rendered. If the user leaves in the meantime, `openChangeAction(false)` runs and the card never appears."
        }
      >
        <Example file="HoverCardRepos.tsx" css="hover-card.css">
          <HoverCardRepos />
        </Example>
        <ol>
          <li>
            The user hovers a repository. After 600 ms, <code>openChangeAction(true)</code> runs
            with <code>{'reason: "activate"'}</code>, and the link is pending. Here the action takes
            400 ms.
          </li>
          <li>
            When it resolves, the card appears with a skeleton, because the Popup contains a{" "}
            <code>{"<Suspense>"}</code>. The summary replaces the skeleton when it has loaded.
          </li>
          <li>
            If the user leaves before that, <code>openChangeAction(false)</code> runs with{" "}
            <code>{'reason: "dismiss"'}</code>, and no card appears.
          </li>
          <li>
            If the user leaves an open card, presses Escape or clicks elsewhere,{" "}
            <code>onOpenChange</code> is called at once. The action is not called, because the Root
            has an <code>onOpenChange</code>.
          </li>
        </ol>
        <p>
          <code>openChangeAction</code> may be called with <code>true</code>, <code>false</code> and{" "}
          <code>true</code> again as the user leaves and comes back. Only the last call takes
          effect. If the action loads data, make sure that it can run several times, for example
          with a cache.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Content that suspends holds the open, so the card appears when it is complete. With a `<Suspense>` inside the Popup, the card appears at once and shows the fallback."
        }
      >
        <CodeBlock>{`<HoverCard.Popup className="card">
  <ErrorBoundary fallback={<span>Could not load the profile.</span>}>
    <UserPreview login="ada" />   {/* use(fetchUser("ada")) */}
  </ErrorBoundary>
</HoverCard.Popup>`}</CodeBlock>
        <ul>
          <li>
            <strong>Put an Error Boundary inside the Popup.</strong> An error in the content then
            replaces only the content of the card, and the link stays. If you load the data in{" "}
            <code>openChangeAction</code> instead and it fails, no card appears.
          </li>
          <li>
            <strong>Start loading during the delay</strong> with your own{" "}
            <code>onPointerEnter</code> and <code>onFocus</code> on the Trigger. The library does
            not do this for you, because a pointer that crosses a list of links would fetch for each
            of them.
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The library owns the open, which is a request. Every close by the user is a fact, which `onOpenChange` reports. With `experimental_interestFor`, Chromium decides when the interest starts and ends. Everything else is the same."
        }
      >
        <Table
          head={["Flags", "Chromium", "Firefox", "Safari"]}
          rows={[
            [
              "none",
              "the library handles hover, focus, Escape and a press outside",
              "same",
              "same",
            ],
            [
              "`experimental_hint`",
              "the browser also dismisses the card, and the card closes an open Tooltip",
              "as Chromium",
              "treated as `manual`",
            ],
            [
              "`experimental_interestFor`",
              "the platform's interest signal, long-press on touch",
              "ignored: JS path",
              "ignored: JS path",
            ],
          ]}
        />
      </BehaviourSection>

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has the link and an empty, closed card. The card opens only after hydration, also with `experimental_interestFor`."
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4>From a Server Component, with a Server Function</h4>
      <CodeBlock>{`// A Server Component. \`recordPreview\` is a Server Function; it hears each open and close.
<HoverCard.Root openChangeAction={recordPreview.bind(null, repo.id)}>
  <HoverCard.Trigger href={repo.url}>{repo.name}</HoverCard.Trigger>
  <HoverCard.Popup className="card">
    <RepoSummary repo={repo} />
  </HoverCard.Popup>
</HoverCard.Root>`}</CodeBlock>
      <h4>Controlled</h4>
      <CodeBlock>{`const [open, setOpen] = useState(false);

<HoverCard.Root open={open} openChangeAction={setOpen}>
  …
</HoverCard.Root>`}</CodeBlock>
      <p>
        <code>setOpen</code> hears the open and the close. Do not wrap it in{" "}
        <code>startTransition</code>, or the card may come back for a moment when it closes.
      </p>
      <h4>A bridge over the gap</h4>
      <CodeBlock language="css">{`.card { margin: 6px; }
/* Extend the card's hit area over the gap, on the side that faces the link. */
.card[data-side="bottom"]::before { content: ""; position: absolute; inset: -6px 0 auto; height: 6px; }
.card[data-side="top"]::before { content: ""; position: absolute; inset: auto 0 -6px; height: 6px; }`}</CodeBlock>
      <h4>Both flags</h4>
      <CodeBlock>{`<HoverCard.Root delay={400}>
  <HoverCard.Trigger href="/u/ada" experimental_interestFor>@ada</HoverCard.Trigger>
  <HoverCard.Popup experimental_hint className="card">…</HoverCard.Popup>
</HoverCard.Root>`}</CodeBlock>

      <h3 id="browser-notes">Browser notes</h3>
      <h4>
        <code>disabled</code> and <code>experimental_interestFor</code> in Chromium
      </h4>
      <p>
        With <code>experimental_interestFor</code>, <code>disabled</code> can leave the link without
        a card in Chromium. This happens if <code>disabled</code> turns on and off again while the
        pointer or the keyboard focus is on the link. Hovering or focusing the link then opens
        nothing, and no <code>openChangeAction</code> is called. The cause is a Chromium bug: a link
        that loses its <code>interestfor</code> attribute during interest cannot gain interest
        again.
      </p>
      <ul>
        <li>Without the flag, and in Firefox and Safari, a fresh hover opens the card again.</li>
        <li>
          If <code>disabled</code> can change while the user is on the link, for example in a row
          that locks while it saves, do not use <code>experimental_interestFor</code> on that
          Trigger.
        </li>
        <li>
          The issue is tracked in <a href="https://github.com/uhyo/funstack-ui/issues/273">#273</a>.
          The library has no workaround and waits for the browser fix.
        </li>
      </ul>

      <h3 id="not-included">Not included</h3>
      <ul>
        <li>
          <strong>Click to pin</strong> ("hover to preview, click to keep open"). HTML's author
          guidance advises against one element that shows the same content on interest and on a
          click. For a card that must stay, use a <a href="/components/popover">Popover</a>.
        </li>
        <li>One card that many Triggers share, or no delay between neighbouring cards.</li>
        <li>A safe area for a diagonal pointer path. The bridge recipe above covers the gap.</li>
        <li>
          A long press on touch screens without <code>experimental_interestFor</code>, or anchoring
          to one line of a wrapped link.
        </li>
        <li>
          <code>{"openOnFocus={false}"}</code>. Keyboard focus always opens the card.
        </li>
      </ul>
    </DocPage>
  );
}
