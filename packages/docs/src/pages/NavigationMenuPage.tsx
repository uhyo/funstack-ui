import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { NavigationMenuRecent } from "../examples/NavigationMenuRecent.js";
import { NavigationMenuSite } from "../examples/NavigationMenuSite.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function NavigationMenuPage() {
  return (
    <DocPage
      title="NavigationMenu"
      description="A site's main navigation: a row of links and buttons that open panels of more links, built on the Popover API. It needs no JavaScript; a panel whose content loads on open is a transition."
    >
      <p className="page-intro">
        A NavigationMenu is the main navigation of a site: a row of links, and of buttons that open
        panels with more links. It is <strong>not a menu</strong> for assistive technology. It has
        no arrow keys, and Tab moves through everything.
      </p>
      <p>
        By default, it needs <strong>no JavaScript</strong>. The browser opens and closes the
        panels, and all the links are in the server HTML. After hydration, a panel also closes when
        the focus leaves it or when the user follows one of its links.
      </p>
      <p>
        If the content of a panel should load only when it opens, use library mode, where the open
        is a transition.
      </p>

      <Example file="NavigationMenuSite.tsx" css="navigation-menu.css">
        <NavigationMenuSite />
      </Example>
      <p>
        This example is a Server Component. Open a panel and press Tab: the focus enters the links
        of the panel, and the panel closes when you leave the last one. Another panel, Escape or a
        click outside closes it too. The links point to sections of this page.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { NavigationMenu } from "@funstack/ui/navigation-menu";

<NavigationMenu.Root aria-label="Main">                          {/* nav */}
  <NavigationMenu.List>                                          {/* ul[role=list] */}
    <NavigationMenu.Item>                                        {/* li; owns one panel */}
      <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>  {/* button[popovertarget] */}
      <NavigationMenu.Popup>                                     {/* div[popover=auto] */}
        <ul>
          <li><NavigationMenu.Link href="/analytics">Analytics</NavigationMenu.Link></li>
          <li><NavigationMenu.Link href="/billing">Billing</NavigationMenu.Link></li>
        </ul>
      </NavigationMenu.Popup>
    </NavigationMenu.Item>
    <NavigationMenu.Item>
      <NavigationMenu.Link href="/pricing" aria-current="page">Pricing</NavigationMenu.Link>
    </NavigationMenu.Item>
  </NavigationMenu.List>
</NavigationMenu.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Render the Popup immediately after its Trigger</strong>, in the same Item, so that
          its links come next in the Tab order. Otherwise, a warning is logged in development. An
          Item has one Trigger and one Popup.
        </li>
        <li>
          <strong>The Item owns the open state</strong>, with the same props as a{" "}
          <a href="/components/popover">Popover.Root</a>. The Root has none. The browser keeps only
          one panel open at a time.
        </li>
        <li>
          <strong>Root and List are structure</strong>: the <code>{"<nav>"}</code> landmark, which
          needs a name if the page has more than one, and a list. A Server Component can render the
          whole navigation.
        </li>
        <li>
          <strong>An Item with only a Link</strong> is a top-level link.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <p>
        An Item without <code>open</code>, <code>defaultOpen</code>, <code>openChangeAction</code>{" "}
        and <code>onOpenChange</code> is in <strong>JS-free mode</strong>: the browser opens and
        closes the panel, and its content is always mounted.
      </p>
      <p>
        Any of these props selects <strong>library mode</strong>. The content is then mounted when
        the panel opens. A click on the Trigger is a request, which waits for{" "}
        <code>openChangeAction</code>. A dismissal by the browser is a fact, which{" "}
        <code>onOpenChange</code> reports.
      </p>
      <p>The mode is fixed at mount. One navigation can have Items in both modes.</p>
      <Table
        head={["Close", "Who", "Library mode channel", "`reason`"]}
        rows={[
          [
            "Trigger click while open",
            "the browser (JS-free); the library (library mode)",
            "`openChangeAction(false)`. The panel stays until it has settled",
            '`"activate"`',
          ],
          [
            "A followed Link inside the panel",
            "the library, after hydration",
            "`openChangeAction(false)`, awaited",
            '`"activate"`',
          ],
          [
            "Escape (focus returns to the Trigger)",
            "the browser",
            "`onOpenChange(false)`",
            '`"dismiss"`',
          ],
          ["A press outside", "the browser", "`onOpenChange(false)`", '`"dismiss"`'],
          [
            "A right- or middle-click outside the panel and its Trigger, in every engine (Chromium's light dismiss alone would leave the panel open)",
            "the library, after hydration",
            "`onOpenChange(false)`",
            '`"dismiss"`',
          ],
          [
            "Another panel, any other `auto` popover or a dialog opening",
            "the browser",
            "`onOpenChange(false)`",
            '`"dismiss"`',
          ],
          [
            "Focus leaving the Item (Tab past the last link)",
            "the library, after hydration",
            "`onOpenChange(false)`, or `openChangeAction(false)` if the open is still pending",
            '`"dismiss"`',
          ],
          ["Controlled `open={false}`", "the library", "none", "–"],
        ]}
      />
      <p>
        An <a href="/concepts/event-log">EventLogProvider</a> logs these reasons in both modes. In
        JS-free mode, it also logs each open, after hydration.
      </p>
      <ul>
        <li>
          <strong>A panel opens on a click only</strong>, never on hover. A touch screen has no
          hover. With both, a user who hovers and then clicks would close the panel by accident. For
          a preview on hover, use a <a href="/components/hover-card">HoverCard</a>.
        </li>
        <li>
          <strong>A panel closes when the focus leaves its Item.</strong> Otherwise, a keyboard user
          who tabs past a panel would leave it open over the page. Before hydration, the panel stays
          open until Escape, a click outside or another panel.
        </li>
        <li>
          <strong>Use JS-free mode for the navigation of a site.</strong> Use library mode for a
          panel whose content should load late, such as an account panel, or when your app must know
          the open state.
        </li>
      </ul>

      <h3 id="links">Links</h3>
      <CodeBlock>{`<NavigationMenu.Link href="/pricing" aria-current="page">Pricing</NavigationMenu.Link>
<NavigationMenu.Link render={<RouterLink to="/analytics" />}>Analytics</NavigationMenu.Link>`}</CodeBlock>
      <ul>
        <li>
          <strong>A click on a Link in a panel closes the panel.</strong> Without this, the panel
          would stay open over the new page of a client-side router. A click with Ctrl, Cmd, Shift
          or Alt and a middle click leave the panel open, so the user can open several links from
          it. With <code>{"closeOnActivate={false}"}</code>, a link never closes the panel.
        </li>
        <li>
          <strong>The panel closes at once, not with the new page.</strong> In library mode, it
          closes when <code>openChangeAction(false)</code> has settled. If the router waits for the
          data of the new page, the panel is already closed by then.
        </li>
        <li>
          <strong>
            Your own <code>onClick</code> works
          </strong>
          , and so does the click handling of a router link. When the panel closes, the focus
          returns to the Trigger. After that, the router decides where it goes.
        </li>
        <li>
          <strong>Mark the current page</strong> with <code>{'aria-current="page"'}</code>, and
          style <code>{'[aria-current="page"]'}</code>. The library does not know the URL. Many
          router links set this attribute themselves.
        </li>
        <li>
          <strong>A Link outside a panel</strong> is an ordinary <code>{"<a>"}</code>.
        </li>
      </ul>

      <h4 id="surroundings-hide">When what is around it hides</h4>
      <p>
        An open panel closes when something around it hides, because the focus in its Item holds it
        open. Examples are a Dialog that closes, an Accordion panel, a tab, and a{" "}
        <code>{"<Suspense>"}</code> that shows its fallback again.
      </p>
      <p>
        The Item calls <code>{'onOpenChange(false, { reason: "dismiss" })'}</code> once, and the
        panel is still closed when its surroundings come back. If you keep the <code>open</code> of
        a controlled Item, it is shown again with them, without moving the focus. See{" "}
        <a href="/components/popover#which-come-back">Which popups come back</a>.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>NavigationMenu.Root</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("NavigationMenuRootState"),
          renderProp("nav", "NavigationMenuRootState"),
        ]}
      />
      <PartFacts
        state={"`NavigationMenuRootState` is empty."}
        owned={
          "none: every `<nav>` prop passes through. Name it with `aria-label` or `aria-labelledby`."
        }
        note={"Not a Client Component."}
      />

      <h4>
        <code>NavigationMenu.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("NavigationMenuListState"),
          renderProp("ul", "NavigationMenuListState"),
        ]}
      />
      <PartFacts
        state={"`NavigationMenuListState` is empty."}
        owned={'none. `role="list"` is a default you can override.'}
        note={"Not a Client Component."}
      />

      <h4>
        <code>NavigationMenu.Item</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state of this Item's panel. Pass `onOpenChange` too, because the browser closes the panel without asking. Without it, a warning is logged in development.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description:
              "Initial open state in uncontrolled library mode. Shown after hydration, never in the server HTML. `defaultOpen={false}` alone selects library mode.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, NavigationMenuOpenChangeDetails>",
            description: (
              <>
                Requests only: the Trigger's toggle and a followed Link's close. Awaited in the
                Item's transition: the panel opens when it resolves and the content has rendered,
                and closes when a close resolves. May be a Server Function. A rejection reaches the
                nearest Error Boundary above the Item and the panel keeps its previous state.{" "}
                {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, NavigationMenuOpenChangeDetails>",
            description: (
              <>
                Facts only: the panel was dismissed (Escape, a click outside, a right- or
                middle-click outside, another panel or a dialog opening, focus leaving the Item).
                Always <code>false</code>, with <code>reason: "dismiss"</code>. Called synchronously
                in the browser&apos;s closing <code>beforetoggle</code> event, while the panel is
                still shown, outside any transition, not awaited; do not call <code>flushSync</code>{" "}
                in it. Controlled: set state directly here (<code>onOpenChange={"{setOpen}"}</code>
                ). On a controlled Item with no <code>openChangeAction</code>, also a close by the
                Trigger or a followed Link: the library performs it at once and calls this with{" "}
                <code>"activate"</code> (
                <a href="/concepts/action-props#urgent-open">nothing waits</a>); the Trigger does
                not open it (a development warning says so). Also when what is around it hides (
                <a href="#surroundings-hide">When what is around it hides</a>): for a container the
                library closes, that call runs inside React&apos;s commit, where a{" "}
                <code>flushSync</code> makes React warn.
              </>
            ),
          },
          ...functionProps(
            "NavigationMenuItemState",
            "A Trigger and its Popup, or a Link. The function form receives the optimistic state.",
          ),
          renderProp("li", "NavigationMenuItemState"),
        ]}
      />
      <PartFacts
        state={
          '`NavigationMenuItemState` is `{ open, pending }`. `open` is optimistic. Both are `false` in JS-free mode. `NavigationMenuOpenChangeDetails` is `{ reason, event }`. `reason` is `"activate"` for the Trigger and a followed Link, `"platform"` for a panel that was open at hydration, and `"dismiss"` for everything else.'
        }
        owned={
          "In library mode, `data-open` and `data-pending`. In JS-free mode, style the open Item with `:has(:popover-open)`."
        }
        note={"Every `<li>` prop passes through, including `onBlur`."}
      />

      <h4>
        <code>NavigationMenu.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Never opens the panel. Native `disabled`. A link or a component `render` in library mode gets `aria-disabled` instead, and stays focusable. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps(
            "NavigationMenuTriggerState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp(
            "button",
            "NavigationMenuTriggerState",
            "Keep a `<button>`. Another element works only in library mode.",
          ),
        ]}
      />
      <PartFacts
        state={
          "`NavigationMenuTriggerState` is `{ open, pending, disabled }`. In JS-free mode `state.open` is always `false`, but `data-open` follows the panel after hydration."
        }
        owned={
          "`type`, `disabled`, `popoverTarget`, `aria-expanded`, `onClick` (in library mode), `data-open`, `data-pending`, `data-disabled`. `commandfor`, `command` and `popoverTargetAction` are not accepted."
        }
      />

      <h4>
        <code>NavigationMenu.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "side",
            type: '"top" | "bottom" | "left" | "right" | "inline-start" | "inline-end" | null',
            default: '"bottom"',
            description:
              "The side of the Trigger. The browser flips it when the panel does not fit. With `null`, the library places nothing and renders no `data-side` and no `data-align`. Use this for a full-width panel that your CSS places.",
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"start"',
            description:
              "The alignment along the side. On the top or the bottom, `start` and `end` follow the direction of the text.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              "In library mode, keeps the children in a hidden `<Activity>` while the panel is closed. Ignored in JS-free mode, where they are always mounted.",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "In library mode, the class of the `<ViewTransition>` around the panel. A string animates the opens and closes by the Trigger or a Link of this Item, and the panel's own [mount and unmount](/concepts/transitions#mount-unmount). Dismissals animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-navigation-menu-open` and `fsui-navigation-menu-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps(
            "NavigationMenuPopupState",
            "The links of the panel. In library mode, they may suspend.",
          ),
          renderProp("div", "NavigationMenuPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`NavigationMenuPopupState` is `{ open, side, align }`. `open` is the committed state. In JS-free mode it is always `false`, so style with `:popover-open` instead. While the panel is shown, `side` and `align` say where the browser placed it. Otherwise they are your props."
        }
        owned={"`id`, `popover`, `data-side`, `data-align`."}
        note={
          "The panel has no role, and takes no focus when it opens. For a region with a name, pass `aria-label` and a `role`. `onToggle` and `onBeforeToggle` are not accepted: use a `ref`."
        }
      />

      <h4>
        <code>NavigationMenu.Link</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "closeOnActivate",
            type: "boolean",
            default: "true",
            description:
              "Inside a Popup, a click on the link closes the panel. Ignored outside a Popup.",
          },
          ...functionProps("NavigationMenuLinkState"),
          renderProp(
            "a",
            "NavigationMenuLinkState",
            'A router\'s link component: `render={<Link to="/" />}`.',
          ),
        ]}
      />
      <PartFacts
        state={"`NavigationMenuLinkState` is empty."}
        owned={"none: every anchor prop passes through, including `onClick` and `aria-current`."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`:popover-open`", "Popup", "The panel is shown, in both modes."],
          [
            "`data-open`",
            "Trigger",
            "In library mode, the optimistic open state. In JS-free mode, whether the panel is open, after hydration. Before hydration, use `:has(+ :popover-open)`.",
          ],
          ["`data-pending`", "Trigger", "In library mode, an open or a close is pending."],
          ["`data-open`", "Item", "In library mode, the optimistic open state of its panel."],
          ["`data-pending`", "Item", "In library mode, an open or a close is pending."],
          ["`data-disabled`", "Trigger", "The `disabled` prop."],
          [
            "`data-side`, `data-align`",
            "Popup",
            "While shown, where the browser placed the panel, after any flip. Otherwise the placement that you asked for. Absent with `side={null}`.",
          ],
          ['`[aria-current="page"]`', "Link", "Set by you: the link of the current page."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "Tab / Shift+Tab",
            "anywhere",
            "Moves through a Trigger, the links of its open panel, and then the next entry. Tab past the last link closes the panel.",
          ],
          ["Enter / Space", "Trigger", "Toggles the panel; focus stays on the Trigger."],
          ["Enter", "Link", "Follows it; the panel closes."],
          [
            "Escape",
            "Trigger or panel, panel open",
            "Closes the panel; focus returns to the Trigger.",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>Opening moves no focus.</strong> A user who presses Enter on "Products" stays on
          it, and Tab enters the panel. There is no <code>initialFocus</code>.
        </li>
        <li>
          <strong>There are no arrow keys</strong>, so the keyboard works in the same way before and
          after hydration. The browser exposes the expanded state of the Trigger, so there is no{" "}
          <code>aria-expanded</code>.
        </li>
        <li>
          <strong>
            There are no <code>menu</code> roles.
          </strong>{" "}
          The WAI-ARIA Authoring Practices recommend this disclosure pattern for site navigation.
          For a menu of commands, use a <a href="/components/menu">Menu</a>.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "In library mode, an open or a close by the Trigger or a Link has `fsui-navigation-menu` with `fsui-navigation-menu-open` or `fsui-navigation-menu-close`. A dismissal starts no transition, and neither does JS-free mode. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      >
        <Callout kind="note" title="With a router's view transitions">
          <p>
            The close of the panel and the navigation of the router are two transitions. If the
            router adds its own transition type, React may attach that type to the close of the
            panel instead of the new page. FUNSTACK Router does this with its{" "}
            <code>navigation</code> type. If your page animation depends on such a type, give the
            panel no <code>transition</code>. The issue is tracked in{" "}
            <a href="https://github.com/uhyo/funstack-ui/issues/189">#189</a>.
          </p>
        </Callout>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "In library mode, the Trigger gets `data-open` and `data-pending` on the click. The panel opens when `openChangeAction(true)` has resolved and its content has rendered. When the Trigger or a Link closes the panel, it stays until `openChangeAction(false)` has settled. A dismissal is never pending."
        }
      >
        <Example file="NavigationMenuRecent.tsx" css="navigation-menu.css">
          <NavigationMenuRecent />
        </Example>
        <p>
          The first open of "Recent" waits 1.5 s for its pages. The Trigger shows a spinner, and the
          other panel stays open meanwhile. If you press Tab before the panel appears, the open is
          cancelled.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "In library mode, a panel whose content suspends opens when the content is complete, and the Trigger has `data-pending` until then. In JS-free mode, the content is part of the page, so an open never waits."
        }
      >
        <CodeBlock>{`<NavigationMenu.Item openChangeAction={(open) => { if (open) preloadRecent(); }}>
  <NavigationMenu.Trigger>Recent</NavigationMenu.Trigger>
  <NavigationMenu.Popup transition="nav-panel">
    <RecentPages />  {/* use(recent): the Trigger is data-pending until it resolves */}
  </NavigationMenu.Popup>
</NavigationMenu.Item>`}</CodeBlock>
      </BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The browser owns Escape, light dismiss and the rule that one panel is open at a time. In JS-free mode, it owns the whole open state. In library mode, `onOpenChange` reports each dismissal, also the one when the focus leaves the Item."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "In JS-free mode, everything works except two closes: when the focus leaves the Item, and when the user follows a Link. In library mode, a click on the Trigger opens an empty panel, and its content appears at hydration."
        }
      />

      <h3 id="recipes">Recipes</h3>
      <h4>Animation, with and without JavaScript</h4>
      <CodeBlock language="css">{`.nav-panel { opacity: 0; translate: 0 -4px; transition: opacity .15s, translate .15s, display .15s allow-discrete, overlay .15s allow-discrete; }
.nav-panel:popover-open { opacity: 1; translate: 0; }
@starting-style { .nav-panel:popover-open { opacity: 0; translate: 0 -4px; } }
.nav-trigger[data-open] { color: var(--accent); }             /* after hydration */
.nav-trigger:has(+ :popover-open) { color: var(--accent); }   /* without JavaScript */
[aria-current="page"] { font-weight: 600; }`}</CodeBlock>
      <h4>A full-width panel</h4>
      <CodeBlock>{`<NavigationMenu.Popup side={null} className="mega-panel">…</NavigationMenu.Popup>`}</CodeBlock>
      <CodeBlock language="css">{`.mega-panel { position: fixed; inset-inline: 0; top: anchor(bottom); margin: 0; }`}</CodeBlock>
      <p>
        The Trigger is still the anchor of the panel. For small screens, put the same links in
        another component, such as a <a href="/components/drawer">Drawer</a> or a{" "}
        <a href="/components/collapsible">Collapsible</a>.
      </p>
      <h4>With a router</h4>
      <p>
        Render the link component of your router through <code>render</code>. A click then navigates
        on the client, and still closes the panel. With <code>href</code> alone, the browser loads a
        new document. For example, with React Router:
      </p>
      <CodeBlock>{`import { Link, useLocation } from "react-router";

function NavLink({ to, children }) {
  const { pathname } = useLocation();
  return (
    <NavigationMenu.Link
      render={<Link to={to} />}
      aria-current={pathname === to ? "page" : undefined}
    >
      {children}
    </NavigationMenu.Link>
  );
}`}</CodeBlock>

      <h3 id="not-included">Not included</h3>
      <ul>
        <li>Opening on hover, or arrow keys, Home and End between the top-level entries.</li>
        <li>
          A shared area that resizes from one panel to the next, an indicator under the active
          Trigger, an arrow, or a <code>value</code> on the Root that names the open Item.
        </li>
        <li>A panel inside a panel.</li>
        <li>
          A <code>current</code> prop on Link. Use <code>{'aria-current="page"'}</code>.
        </li>
      </ul>
    </DocPage>
  );
}
