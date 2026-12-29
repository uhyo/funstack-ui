import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { DrawerFilters } from "../examples/DrawerFilters.js";
import { DrawerNavigation } from "../examples/DrawerNavigation.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function DrawerPage() {
  return (
    <DocPage
      title="Drawer"
      description="A dialog attached to an edge of the viewport that the user can swipe back to it, with mouse, pen or touch. A Dialog underneath: top layer, focus, Escape, the JS-free mode; the swipe is a dismissal reported to onOpenChange, and your CSS moves the drawer through three custom properties."
    >
      <p className="page-intro">
        A Drawer is a <a href="/components/dialog">Dialog</a> attached to an edge of the screen,
        such as a bottom sheet of filters or a navigation panel at the side. The user can swipe it
        back to that edge to close it, with a mouse, a pen or a finger.
      </p>
      <p>
        The library tracks the pointer and publishes the position as custom properties. Your CSS
        places the drawer and moves it.
      </p>

      <Example file="DrawerFilters.tsx" css="drawer.css">
        <DrawerFilters />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Drawer } from "@funstack/ui/drawer";

<Drawer.Root>                                    {/* no DOM: ids, mode, state */}
  <Drawer.Trigger>Filters</Drawer.Trigger>
  <Drawer.Popup side="bottom">                   {/* dialog[data-side=bottom] */}
    <div className="grabber" aria-hidden />      {/* decoration, yours */}
    <Drawer.Title>Filters</Drawer.Title>
    <div className="drawer-body">…</div>         {/* scrolls; a press here never drags */}
    <Drawer.Close>Done</Drawer.Close>
  </Drawer.Popup>
</Drawer.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Every part is the Dialog part of the same name.</strong> Everything on the{" "}
          <a href="/components/dialog">Dialog</a> page applies unless this page says otherwise. For
          a confirmation inside a drawer, use an <a href="/components/alert-dialog">AlertDialog</a>.
        </li>
        <li>
          <strong>
            It adds <code>side</code> and <code>swipeDismiss</code>.
          </strong>{" "}
          <code>swipeDismiss</code> is on by default. So is <code>lightDismiss</code>, for a modal
          drawer.
        </li>
        <li>
          <strong>There is no handle, backdrop or portal part.</strong> The user can drag the whole
          drawer, so a handle is only a <code>{"<div aria-hidden>"}</code>. The backdrop is{" "}
          <code>::backdrop</code>. There are no snap points, and the user cannot swipe from the edge
          of the screen to open the drawer.
        </li>
        <li>
          <strong>Always render a Close.</strong> On a phone, it is the only way to close the drawer
          before hydration. It is also the alternative to the swipe that WCAG 2.5.1 asks for.
          Without one, a warning is logged in development.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <Table
        head={["", "Drawer"]}
        rows={[
          [
            "Edge",
            '`side`: `"top"`, `"bottom"` (default), `"left"`, `"right"`, `"inline-start"` or `"inline-end"`. Your CSS places the drawer from `data-side`',
          ],
          [
            "Swipe",
            "With one pointer, after hydration. During a drag toward the edge, the drawer has `data-swiping` and the `--drawer-swipe-*` properties, which your `translate` follows",
          ],
          [
            "Release",
            "The drawer closes if it has moved more than 25% of its size, or if the user flicks it (faster than 0.5 px/ms). Your transition first carries it to the edge. Otherwise, your transition brings it back",
          ],
          [
            "The close",
            'A dismissal, which is a fact: `onOpenChange(false, { reason: "dismiss", event: <the pointerup>, returnValue: "" })`. There is no `openChangeAction`, no pending state and no view transition',
          ],
          [
            "Scroll",
            "A press inside a container that scrolls in the direction of the swipe scrolls it, and never drags the drawer",
          ],
          [
            "Backdrop press",
            "Closes a modal drawer (`lightDismiss`). A drawer that is not modal stays open",
          ],
          ["Escape, Close, Form", "Dialog's"],
          [
            "Modes",
            "As for a Dialog: JS-free without open-state props on the Root, library mode with any of them. The swipe works in both, after hydration",
          ],
        ]}
      />

      <h3 id="swipe">The swipe</h3>
      <p>
        A press becomes a drag when the pointer has moved 6 px toward the edge. If it first moves in
        another direction, it does not become a drag at all. A tap, a click and typing work as
        usual.
      </p>
      <p>
        The drawer follows the pointer without a React render. At the release, it closes past 25% of
        its size, or when the user flicks it. A drawer that is moving back at the release stays
        open. You cannot change these numbers.
      </p>
      <Table
        head={["A press that never drags", "Why"]}
        rows={[
          ["On the `::backdrop`", "It is a press outside (light dismiss)"],
          ["The press belongs to that popup", "The press is that layer's"],
          [
            "On an `input`, `textarea`, `select` or `[contenteditable]`",
            "Text entry and range controls keep their pointer",
          ],
          [
            "Inside a scroll container along the drawer's axis",
            "The container scrolls instead, even if it has nothing to scroll now (see below)",
          ],
          [
            "Its `pointerdown` was `preventDefault()`-ed",
            "This is how you opt out. It also stops a mouse press from moving the focus or selecting text there, so use it only on regions that cannot take the focus",
          ],
          ["Another element captured the pointer", "A slider thumb, a map, a canvas"],
          [
            'On an element you made `draggable="true"`',
            "It keeps its own drag and drop. Links and images are draggable by default, but do drag the drawer. A link that the user drags is not followed",
          ],
          ["While the drawer slides out after a release", "One gesture at a time"],
        ]}
      />
      <p>
        A drag does not select text, and does not activate the button on which it started. If the
        drag is interrupted, for example by a second finger, the drawer returns. If the drawer
        closes for another reason during the drag, such as Escape, it closes as usual.
      </p>
      <Callout title="The drag needs a CSS transition on translate">
        The release is your <code>transition</code> on <code>translate</code>: it carries the drawer
        off its edge (the library waits for it, in Firefox too, which has no CSS exit for a{" "}
        <code>{"<dialog>"}</code>) and brings a cancelled drag back. A drawer with only a{" "}
        <code>transition</code> prop (a view transition) and no CSS transition jumps at the release:
        a swipe never starts a view transition. Both may be set.
      </Callout>

      <h3 id="scrolling">Scroll inside the drawer</h3>
      <p>
        A press inside a scroll container belongs to that container if it scrolls in the direction
        of the swipe. For example, in a bottom sheet with a scrolling body, the user can drag the
        header, the footer and the padding.
      </p>
      <p>
        The Popup has an inline <code>touch-action</code>, so that a finger drags the drawer instead
        of scrolling the page. Your own <code>style</code> wins over it.
      </p>
      <ul>
        <li>
          <strong>A top or bottom drawer scrolls in a child.</strong> Give the body{" "}
          <code>overflow-y: auto</code> and the dialog <code>overflow: hidden</code>. A finger
          cannot scroll the dialog itself, because the swipe uses the vertical direction. If the
          content of the dialog itself overflows, a warning is logged in development.
        </li>
        <li>
          <strong>A side drawer scrolls in the Popup.</strong> A vertical drag scrolls, and a
          horizontal drag is the swipe. If a child scrolls instead, give it{" "}
          <code>overflow-x: hidden</code> and <code>touch-action: pan-y pinch-zoom</code>, as in the
          starter stylesheet. With <code>overflow-y: auto</code> alone, CSS makes the child a
          horizontal scroll container too, so a press in it would not drag the drawer.
        </li>
        <li>
          <strong>Keep the page still.</strong> Add <code>overscroll-behavior: contain</code> to the
          scrolling body. Lock the scrolling of the page with the CSS in the example (
          <code>{"html:has(.drawer:modal) { overflow: hidden }"}</code>).
        </li>
        <li>
          <strong>Not in this version:</strong> dragging the drawer down by pulling a list that is
          already at its top.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>Drawer.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Selects library mode. Pass `openChangeAction={setOpen}` or `onOpenChange={setOpen}` with it. One of them is enough to hear every open and close. Without both, a warning is logged in development, because Escape, a press on the backdrop and a swipe close the drawer without asking.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description:
              "Initial open state in uncontrolled library mode. `defaultOpen={false}` selects library mode without an action.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, DrawerOpenChangeDetails>",
            description:
              'Called with `true` for the Trigger, a `show-modal` button of your own or [a script](/components/dialog#scripts), and with `false` for a Close, a Form or a close command of your own button. `details.reason` is `"activate"`, or `"platform"` for a script and for a drawer that was already open at hydration. `details.returnValue` is the `value` of the part. Runs in the Root\'s transition, and the drawer opens or closes when it has resolved. If it rejects, the error goes to the [ActionErrorProvider](/concepts/action-errors). Without an `onOpenChange`, it is also told about a swipe, Escape or a press on the backdrop, when the drawer has already closed. Nothing is pending for that call. In controlled mode, `details.reject()` in it shows the popup again ([one callback](/concepts/browser-owned-state#controlled-open)). To keep a controlled drawer open, keep `open`. May be a Server Function. Selects library mode. ' +
              ACTION_WAITS,
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, DrawerOpenChangeDetails>",
            description:
              'Called when the drawer has closed by a swipe, Escape, a press on the backdrop, Android back or a script. The arguments are `false`, `reason: "dismiss"` and `returnValue: ""`. For a swipe, `details.event` is the `pointerup`. Selects library mode. In controlled mode, set your state in it (`onOpenChange={setOpen}`). If it returns a promise, the drawer stays closed until the promise settles. If you keep `open={true}`, the drawer is shown again. On a controlled Root without an `openChangeAction`, it also hears every open and close that a part asks for, with `reason: "activate"` ([nothing waits](/concepts/action-props#urgent-open)).',
          },
          {
            name: "modal",
            type: "boolean",
            default: "true",
            description:
              "With `true`, the drawer has the backdrop, and the page behind it is inert. With `false`, it is a side panel next to a page that the user can still use. It then needs JavaScript to open.",
          },
          {
            name: "children",
            type: "ReactNode | ((state: DrawerRootState) => ReactNode)",
            description:
              "The parts. The function form receives the optimistic state and must not suspend.",
          },
        ]}
      />
      <PartFacts
        state={"`DrawerRootState` is `{ open, pending, modal }`, as for a Dialog."}
        owned={"none: the Root renders no element (no `ref`, `className` or `style`)."}
      />

      <h4>
        <code>Drawer.Trigger</code>
      </h4>
      <p>
        The same as <code>Dialog.Trigger</code>. Its props are <code>disabled</code>,{" "}
        <code>render</code>, and <code>className</code>, <code>style</code> and{" "}
        <code>children</code>, which can be functions of <code>DrawerTriggerState</code>:{" "}
        <code>{"{ open, pending, disabled }"}</code>. See{" "}
        <a href="/components/dialog#props">Dialog.Trigger</a>.
      </p>

      <h4>
        <code>Drawer.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "side",
            type: '"top" | "bottom" | "left" | "right" | "inline-start" | "inline-end"',
            default: '"bottom"',
            description:
              "The edge to which the drawer is attached and toward which the user swipes. `inline-start` and `inline-end` follow the direction of the text. Rendered as `data-side`. The library places nothing, so style `[data-side]`.",
          },
          {
            name: "swipeDismiss",
            type: "boolean",
            default: "true",
            description:
              "The user can drag the drawer to its edge to close it, after hydration. This is a dismissal, so `onOpenChange` is called and not `openChangeAction`. With `false`, only the buttons, Escape and the backdrop close the drawer.",
          },
          {
            name: "lightDismiss",
            type: "boolean",
            default: "the Root's `modal`",
            description:
              "Closes the drawer on a press outside it. On by default for a modal drawer. Off for one that is not modal, because a side panel should survive clicks on the page. Works after hydration, or before it with `experimental_closedBy`.",
          },
          {
            name: "experimental_closedBy",
            type: "boolean",
            default: "false",
            description:
              "Uses the browser's own light dismiss, as on `Dialog.Popup`. See [Experimental features](/concepts/experimental).",
          },
          {
            name: "initialFocus",
            type: "RefObject<HTMLElement | null> | string",
            description: "As on `Dialog.Popup`: the element to focus on open.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              'In library mode, keeps the children in an `<Activity mode="hidden">` while the drawer is closed. Ignored in JS-free mode, where they are always mounted.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "In library mode, the class of the `<ViewTransition>` around the drawer. A string animates this drawer's own opens and the closes by a part, and its own [mount and unmount](/concepts/transitions#mount-unmount). A swipe, Escape and a press on the backdrop animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-drawer-open` and `fsui-drawer-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps("DrawerPopupState"),
          renderProp("dialog", "DrawerPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`DrawerPopupState` is `{ open, modal, side }`. `open` is the committed state. In JS-free mode it is always `false`, so style with `:open` instead. A drag is not in the state: use `data-swiping`."
        }
        owned={
          "Those of `Dialog.Popup`, plus `data-side`, `data-swiping` and the `--drawer-swipe-*` properties, which you must not set yourself."
        }
        note={
          "`role`, `onCancel` and the other `<dialog>` props pass through. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups))."
        }
      />

      <h4>
        <code>Drawer.Close</code>
      </h4>
      <p>
        The same as <code>Dialog.Close</code>. Its props are <code>action</code>,{" "}
        <code>whilePending</code>, <code>value</code>, <code>disabled</code>, <code>render</code>,
        and <code>className</code>, <code>style</code> and <code>children</code>, which can be
        functions of <code>DrawerCloseState</code>: <code>{"{ pending, disabled }"}</code>. The
        details of the <code>action</code> are{" "}
        <code>{"DrawerCloseActionDetails & Rejectable"}</code>. See{" "}
        <a href="/components/dialog#props">Dialog.Close</a>.
      </p>

      <h4>
        <code>Drawer.Form</code>, <code>Drawer.Title</code>, <code>Drawer.Description</code>
      </h4>
      <p>
        The same as <code>Dialog.Form</code>, <code>Dialog.Title</code> and{" "}
        <code>Dialog.Description</code>. <code>DrawerFormState</code> is{" "}
        <code>{"{ pending }"}</code>, and the state of the Title and the Description is{" "}
        <code>{"{ open, modal }"}</code>. See{" "}
        <a href="/components/dialog#props">the Dialog props</a>.
      </p>

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:open`, `:modal`, `::backdrop`", "Popup", "As on a Dialog."],
          ["`data-side`", "Popup", "The `side` prop, also in the server HTML."],
          ["`data-modal`", "Popup", "The Root's `modal` is `true`."],
          [
            "`data-swiping`",
            "Popup",
            "The user is dragging the drawer. Turn your transitions off while it is present.",
          ],
          [
            "`--drawer-swipe-x`, `--drawer-swipe-y`",
            "Popup (inline)",
            "The distance that the drawer has moved, in px: `0px 120px` for a bottom drawer pulled down by 120 px, `-80px 0px` for a left one. Absent when the drawer has not moved.",
          ],
          [
            "`--drawer-swipe-progress`",
            "Popup (inline)",
            "Offset / extent, from 0 to 1. `::backdrop` inherits it.",
          ],
          [
            "`data-open`",
            "Trigger",
            "As on a Dialog: the optimistic open state in library mode, and whether the drawer is open in JS-free mode.",
          ],
          ["`data-pending`", "Trigger", "Library mode: as on a Dialog."],
          [
            "`data-pending`",
            "Close",
            "From the click until the drawer has closed. This includes the part's `action` and, in library mode, the Root's `openChangeAction`.",
          ],
          ["`data-disabled`", "Trigger, Close", "The `disabled` prop."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>
        The role, the name, the focus and the keys are those of a{" "}
        <a href="/components/dialog#keyboard-and-aria">Dialog</a>. Not everyone can swipe, so
        Escape, the backdrop and the Close part do the same. A handle is only decoration (
        <code>aria-hidden</code>).
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "In library mode, an open has `fsui-drawer` and `fsui-drawer-open`, and a close by a part has `fsui-drawer` and `fsui-drawer-close`. A swipe, Escape and a press on the backdrop have none. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "As for a Dialog, the Trigger is pending while an open is pending, and a Close from the click until the drawer has closed. A swipe is never pending, and overrides a close that a part has asked for. The `action` of that Close keeps running."
        }
      >
        <h4>What happens on a swipe</h4>
        <ol>
          <li>
            The user presses on the header and drags down. The drawer gets <code>data-swiping</code>
            , and <code>--drawer-swipe-y</code> follows the pointer. Your <code>translate</code>{" "}
            moves the drawer, and your backdrop fades with <code>--drawer-swipe-progress</code>.
          </li>
          <li>
            The user releases at 40%. <code>data-swiping</code> goes away, and your transition
            slides the drawer off its edge.
          </li>
          <li>
            When the transition has finished, the drawer closes. The focus returns to the Trigger,
            and <code>{'onOpenChange(false, { reason: "dismiss", event })'}</code> is called. If
            your <code>onCancel</code> prevents the close, the drawer slides back instead.
          </li>
        </ol>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "As for a Dialog, an open waits for content that suspends. Content that renders or suspends during a drag does not disturb it."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "In JS-free mode, the browser owns the open state. In library mode, the Trigger, the Close and the Form ask for a change through `openChangeAction`. A swipe, Escape and a press on the backdrop are facts that `onOpenChange` reports. A controlled Root needs only one of the two props: it then hears every change."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "In JS-free mode, the Trigger, the Close, Escape and the CSS animations work, also from a Server Component. A swipe does nothing yet, and neither does a press on the backdrop without `experimental_closedBy`. On a phone, the user therefore needs the Close. In library mode, the content is not in the server HTML."
        }
      >
        <Example file="DrawerNavigation.tsx" css="drawer.css">
          <DrawerNavigation />
        </Example>
        <p>
          This navigation drawer is a Server Component. With <code>{'side="inline-start"'}</code>,
          it is on the left in an LTR page and on the right in an RTL one.
        </p>
      </BehaviourSection>

      <h3 id="recipes">Recipes</h3>
      <h4 id="starter-stylesheet">The starter stylesheet</h4>
      <p>
        One <code>transition</code> on <code>translate</code> animates the enter, the exit, and both
        ends of a swipe. The closed positions are in <code>:where()</code>, so that the{" "}
        <code>:open</code> rule wins:
      </p>
      <CodeBlock language="css">{`.drawer {
  position: fixed; margin: 0; border: 0;
  max-inline-size: none; max-block-size: none;
  transition: translate 300ms cubic-bezier(.32, .72, 0, 1),
              display 300ms allow-discrete, overlay 300ms allow-discrete;
}
.drawer:where([data-side="bottom"]) {
  inset: auto 0 0 0; inline-size: 100%; max-block-size: 90dvh;
  overflow: hidden;                     /* scroll in a child */
  translate: 0 100%;                    /* closed: off its edge */
}
.drawer:where([data-side="inline-end"]) {
  inset-block: 0; inset-inline: auto 0; block-size: 100dvh; inline-size: min(24rem, 90vw);
}
.drawer:where([data-side="inline-end"]:dir(ltr)) { translate: 100% 0; }
.drawer:where([data-side="inline-end"]:dir(rtl)) { translate: -100% 0; }
.drawer:where([data-side="inline-start"]) {
  inset-block: 0; inset-inline: 0 auto; block-size: 100dvh; inline-size: min(20rem, 85vw);
}
.drawer:where([data-side="inline-start"]:dir(ltr)) { translate: -100% 0; }
.drawer:where([data-side="inline-start"]:dir(rtl)) { translate: 100% 0; }

/* Open: at the edge, moved by the swipe. */
.drawer:open { translate: var(--drawer-swipe-x, 0px) var(--drawer-swipe-y, 0px); }
@starting-style {
  .drawer[data-side="bottom"]:open { translate: 0 100%; }
  .drawer[data-side="inline-end"]:dir(ltr):open { translate: 100% 0; }
  .drawer[data-side="inline-end"]:dir(rtl):open { translate: -100% 0; }
  .drawer[data-side="inline-start"]:dir(ltr):open { translate: -100% 0; }
  .drawer[data-side="inline-start"]:dir(rtl):open { translate: 100% 0; }
  /* … one line per side you use */
}

/* While a pointer drags, the pointer leads. */
.drawer[data-swiping], .drawer[data-swiping]::backdrop { transition: none; }

/* A side drawer's vertical list that the swipe may start in (see Scroll inside the drawer). */
.drawer:where(:not([data-side="top"], [data-side="bottom"])) .drawer-list {
  overflow-x: hidden; overflow-y: auto; touch-action: pan-y pinch-zoom;
}`}</CodeBlock>

      <h4 id="backdrop-fade">The backdrop follows the drag</h4>
      <p>
        <code>::backdrop</code> inherits custom properties from its dialog, so the backdrop can fade
        while the user drags the drawer:
      </p>
      <CodeBlock language="css">{`.drawer::backdrop {
  background: rgb(0 0 0 / .45);
  opacity: 0;
  transition: opacity 300ms, display 300ms allow-discrete, overlay 300ms allow-discrete;
}
.drawer:open::backdrop { opacity: calc(1 - var(--drawer-swipe-progress, 0)); }
@starting-style { .drawer:open::backdrop { opacity: 0; } }`}</CodeBlock>

      <h4 id="swipe-variables">Using the swipe variables</h4>
      <p>
        <code>--drawer-swipe-x</code> and <code>--drawer-swipe-y</code> serve every side with one
        rule. Other elements inside the drawer can use them too:
      </p>
      <CodeBlock language="css">{`/* Rounder corners as the sheet is pulled down. */
.drawer[data-side="bottom"] {
  border-radius: calc(12px + 12px * var(--drawer-swipe-progress, 0))
                 calc(12px + 12px * var(--drawer-swipe-progress, 0)) 0 0;
}

/* A slight resistance: the drawer moves at 80% of the pointer. */
.drawer.stiff[data-swiping] {
  translate: calc(var(--drawer-swipe-x, 0px) * .8) calc(var(--drawer-swipe-y, 0px) * .8);
}`}</CodeBlock>
      <p>
        Do not set these properties yourself. You can scale them, but only under{" "}
        <code>[data-swiping]</code>. Otherwise the drawer stops before the edge after the release.
        Scaling changes how far the drawer moves, not when it closes.
      </p>

      <h4 id="reduced-motion">Reduced motion</h4>
      <p>
        The library does not check for reduced motion. Keep the drag, because the user controls it,
        and turn off the slides. The drawer then closes or returns at once after the release:
      </p>
      <CodeBlock language="css">{`@media (prefers-reduced-motion: reduce) {
  .drawer, .drawer::backdrop { transition: none; }
}`}</CodeBlock>

      <h4 id="background-scaling">Scaling the page behind it</h4>
      <p>
        The library has no feature for this, because the page is outside the component. One rule
        gives a static effect. It does not follow the finger, because the swipe properties are on
        the dialog:
      </p>
      <CodeBlock language="css">{`.app { transition: scale 300ms, border-radius 300ms; transform-origin: top; }
html:has(.drawer:modal) .app { scale: .96; border-radius: 12px; }

/* A drawer that steps back while a nested one is open (the inner one is in the top layer). */
.drawer:has(dialog:open) { scale: .96; }`}</CodeBlock>

      <h4>Tell a swipe from Escape</h4>
      <CodeBlock>{`<Drawer.Root
  defaultOpen={false}
  onOpenChange={(_open, { event }) => {
    track(event?.type === "pointerup" ? "drawer swiped" : "drawer dismissed");
  }}
>`}</CodeBlock>
      <h4>A side panel that only its buttons close</h4>
      <CodeBlock>{`<Drawer.Root defaultOpen={false} modal={false}>
  <Drawer.Trigger>Inspector</Drawer.Trigger>
  <Drawer.Popup side="inline-end" swipeDismiss={false}>   {/* no swipe, no light dismiss */}
    <Drawer.Title>Inspector</Drawer.Title>
    …
    <Drawer.Close>Close</Drawer.Close>
  </Drawer.Popup>
</Drawer.Root>`}</CodeBlock>
      <h4 id="navigation-drawer">A navigation drawer that closes on client navigation</h4>
      <p>
        The navigation of a site should work before hydration, so use JS-free mode, without
        open-state props on the Root (see <a href="#before-hydration">Before hydration</a>).
      </p>
      <p>
        One case then needs your code. When a client-side router changes the page, the drawer stays
        open over the new page. Close it in the click handler of the link, by calling{" "}
        <code>close()</code> on the <code>{"<dialog>"}</code>. Before hydration, a click loads a new
        document, where the drawer is closed.
      </p>
      <CodeBlock>{`import { NavLink } from "react-router"; // any router's link
import { Drawer } from "@funstack/ui/drawer";

function closeDrawer(event: React.MouseEvent<HTMLAnchorElement>) {
  event.currentTarget.closest("dialog")?.close();
}

<Drawer.Root>
  <Drawer.Trigger aria-label="Open navigation">☰</Drawer.Trigger>
  <Drawer.Popup side="inline-start">
    <Drawer.Title>Inbox</Drawer.Title>
    <nav aria-label="Folders">
      <NavLink to="/folder/inbox" onClick={closeDrawer}>Inbox</NavLink>
      <NavLink to="/folder/archive" onClick={closeDrawer}>Archive</NavLink>
    </nav>
    <Drawer.Close>Close</Drawer.Close>
  </Drawer.Popup>
</Drawer.Root>`}</CodeBlock>
      <p>
        The drawer closes with its CSS exit, as after Escape. In library mode, you would call{" "}
        <code>setOpen(false)</code> instead. But before hydration, the Trigger of such a drawer
        opens it without content.
      </p>
      <h4>Opt a region out of the swipe</h4>
      <CodeBlock>{`{/* A map or a canvas with its own drag: prevent the press. */}
<div className="map" onPointerDown={(event) => event.preventDefault()} />`}</CodeBlock>
      <p>
        In that region, a mouse press then no longer moves the focus or starts a text selection. Use
        it for a map, a canvas or a custom slider, not for a form or a list of links.
      </p>
      <h4 id="toasts">Toasts over a bottom drawer</h4>
      <p>
        <a href="/components/toast">Toasts</a> stay above an open drawer, so that the user can still
        click an Undo. At the bottom of the screen, they cover the buttons of a bottom drawer. Move
        them while the drawer is open:
      </p>
      <CodeBlock language="css">{`html:has(dialog[data-side="bottom"][open]) .toasts {
  inset-block: 1rem auto;
}`}</CodeBlock>
      <p>
        While a modal drawer is open, the toasts also inherit its styles: see the{" "}
        <a href="/components/toast#styling">Toast page</a>.
      </p>
    </DocPage>
  );
}
