import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ContextMenuCanvas } from "../examples/ContextMenuCanvas.js";
import { ContextMenuFiles } from "../examples/ContextMenuFiles.js";
import { functionProps, renderProp } from "./shared-props.js";

export function ContextMenuPage() {
  return (
    <DocPage
      title="Context menu"
      description="Menu.ContextTrigger: a region whose right-click, Shift+F10 or touch long-press opens a Menu at the pointer, with the menu's pending items, optimistic checkbox and radio items and submenus unchanged."
    >
      <p className="page-intro">
        A context menu is a <a href="/components/menu">Menu</a> that opens at the pointer.{" "}
        <code>Menu.ContextTrigger</code> is a region that opens the menu on a right-click, Shift+F10
        or a long press on a touch screen. It works on iOS too, where the browser has no such event.
      </p>
      <p>
        The menu itself is the ordinary Menu: items with an async <code>action</code>, checkbox and
        radio items, submenus, typeahead and the same keys.
      </p>

      <Example file="ContextMenuFiles.tsx" css="context-menu.css">
        <ContextMenuFiles />
      </Example>
      <p>
        A file list. Each row is a region with a ⋯ button in the same Root, so a right-click, a long
        press and the button open the same menu. Archive is a slow action: the menu closes at once,
        and the button shows <code>data-pending</code> until the action has settled.
      </p>

      <Example file="ContextMenuCanvas.tsx" css="context-menu.css">
        <ContextMenuCanvas />
      </Example>
      <p>
        A focusable canvas as the region. Right-click it, long-press it, or Tab to it and press
        Shift+F10. The checkbox and radio items keep the menu open. A second right-click moves the
        open menu.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Menu } from "@funstack/ui/menu";

<Menu.Root>                                                  {/* no DOM; as Menu */}
  <Menu.ContextTrigger render={<div className="card" />}>   {/* the region: any element, no ARIA */}
    <h3>{file.name}</h3>
    <Menu.Trigger aria-label={\`Actions for \${file.name}\`}>⋯</Menu.Trigger>  {/* optional: the same menu as a button */}
  </Menu.ContextTrigger>
  <Menu.Popup aria-label="File actions">                     {/* a sibling of the region */}
    <Menu.Item action={rename}>Rename</Menu.Item>
    <Menu.Item action={archive}>Archive</Menu.Item>
    <Menu.Root>
      <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
      <Menu.Popup>…</Menu.Popup>
    </Menu.Root>
  </Menu.Popup>
</Menu.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>There is one new part</strong>, <code>Menu.ContextTrigger</code>. There is no{" "}
          <code>ContextMenu</code> namespace.
        </li>
        <li>
          <strong>The region is a plain element</strong> without a role, or with the role of its{" "}
          <code>render</code> element. ARIA has no way to say "this has a context menu". You decide
          about its <code>tabIndex</code> (<a href="#accessibility-rules">rule 2</a>).
        </li>
        <li>
          <p>
            <strong>Render the Popup next to the region.</strong> If the region is a{" "}
            <code>{"<tr>"}</code>, put the Popup inside a cell, because a <code>{"<div>"}</code>{" "}
            cannot be next to a <code>{"<tr>"}</code>. If it is an <code>{"<li>"}</code>, put the
            Popup inside the item, because a list may contain only list items. The same applies to a
            dialog that a menu item opens.
          </p>
          <p>
            Events inside the menu then bubble to the row. For example, a row's <code>onClick</code>{" "}
            also receives the clicks on items, and <code>.row:hover *</code> matches the menu. Check{" "}
            <code>event.target</code> in such a handler. A right-click inside a menu never opens the
            region's menu.
          </p>
        </li>
        <li>
          <strong>Keep other popups outside the region.</strong> A right-click inside a{" "}
          <code>Popover.Popup</code> that is in the region opens the region's menu, and closes the
          popover. If the popup must be inside, give it{" "}
          <code>{"onContextMenu={(e) => e.preventDefault()}"}</code>.
        </li>
        <li>
          <strong>
            A <code>Menu.ContextTrigger</code> belongs to a top-level Root
          </strong>
          , not to a submenu.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Opening</h4>
      <Table
        head={["Input", "Where", "What opens"]}
        rows={[
          [
            "Right-click; Ctrl+click on macOS",
            "the region",
            "The menu at the pointer, with the focus on the first item and no focus ring",
          ],
          [
            "Shift+F10, the ContextMenu key; Ctrl+Return on macOS; VO+Shift+M",
            "a focused element in the region",
            "The menu inside the focused element, with the focus ring on the first item",
          ],
          [
            "Long-press (touch, pen)",
            "the region",
            "After 500 ms (`longPressDelay`) without moving more than 10 px. The menu opens 16 px above the finger",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>The open is a request</strong>, as for a Menu:{" "}
          <code>{'openChangeAction(true, { reason: "activate" })'}</code>.{" "}
          <code>details.event</code> is the <code>contextmenu</code> event, or the{" "}
          <code>pointerdown</code> of a long press. If the items suspend, the region has{" "}
          <code>data-pending</code> until they are ready.
        </li>
        <li>
          <strong>The page still scrolls on a touch screen.</strong> A finger that moves cancels the
          long press. When the user lifts the finger after a long press, there is no click.
        </li>
        <li>
          <strong>Before hydration</strong>, the browser's own context menu opens.
        </li>
      </ul>

      <h4>Placement</h4>
      <p>
        A menu that the mouse or the keyboard opened has its top-left corner at the point. A menu
        that a finger or a pen opened is <strong>above</strong> the point, with a gap of 16 px.
        Either flips when it does not fit. In an RTL page, everything is mirrored.
      </p>
      <p>
        The library sets the point as <code>--menu-point-x</code>, <code>--menu-point-y</code> and{" "}
        <code>--menu-point-gap</code> on the Popup, and places the menu with them.
      </p>
      <p>
        For the flips, the library adds a small <code>{"<style>"}</code> to <code>{"<head>"}</code>{" "}
        the first time a context menu opens. It contains only named <code>@position-try</code>{" "}
        rules, so it does not affect your styles.
      </p>
      <CodeBlock language="css">{`@position-try --fsui-menu-up    { top: auto; bottom: calc(100% - var(--menu-point-y) + var(--menu-point-gap)); }
@position-try --fsui-menu-down  { bottom: auto; top: calc(var(--menu-point-y) + var(--menu-point-gap)); }
@position-try --fsui-menu-left  { left: auto; right: calc(100% - var(--menu-point-x)); }
@position-try --fsui-menu-right { right: auto; left: var(--menu-point-x); }
/* and the four corners: --fsui-menu-up-left, -up-right, -down-left, -down-right */`}</CodeBlock>
      <Table
        head={["Open", "Inline placement", "Fallbacks (LTR; RTL mirrors left and right)"]}
        rows={[
          [
            "Mouse, keyboard",
            "`top: calc(var(--menu-point-y) + var(--menu-point-gap))`, `left: var(--menu-point-x)`; gap `0px`",
            "`--fsui-menu-up`, `--fsui-menu-left`, `--fsui-menu-up-left`",
          ],
          [
            "Touch, pen",
            "`bottom: calc(100% - var(--menu-point-y) + var(--menu-point-gap))`, `left: var(--menu-point-x)`; gap `16px`",
            "`--fsui-menu-left`, `--fsui-menu-down`, `--fsui-menu-down-left`",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>To adjust the placement</strong>, use the Popup's <code>style</code>, which wins
          over the library's. For example, <code>{'style={{ "--menu-point-gap": "24px" }}'}</code>{" "}
          changes the gap.
        </li>
        <li>
          <strong>To place the menu yourself</strong>, pass <code>{"side={null}"}</code> to the
          Popup. The three custom properties and <code>data-context</code> are still there for your
          CSS.
        </li>
        <li>
          <strong>Under a strict Content Security Policy</strong>, the stylesheet needs a hash or a
          nonce (<a href="#content-security-policy">below</a>). If it is blocked, the menu still
          opens at the point, but never flips.
        </li>
        <li>
          <strong>In an RTL page or container</strong>, the <strong>right</strong> edge of the menu
          is at the point, as for a native menu.
        </li>
      </ul>
      <CodeBlock>{`<Menu.Popup side={null} className="menu">…</Menu.Popup>`}</CodeBlock>
      <CodeBlock language="css">{`.menu[data-context] {
  inset: auto;
  left: var(--menu-point-x);
  top: var(--menu-point-y);
  position-try-fallbacks: --mine;
}
@position-try --mine { top: auto; bottom: calc(100% - var(--menu-point-y)); }
/* A touch open: bottom: calc(100% - var(--menu-point-y) + var(--menu-point-gap)). */
/* self-*: follows the menu's direction (a plain logical keyword would follow the root's only). */
.menu:not([data-context]) { position-area: bottom span-self-x-end; }
/* An RTL menu at a point: right: calc(100% - var(--menu-point-x)) instead of left. */`}</CodeBlock>

      <h4>Moving and closing</h4>
      <p>
        Each close calls <code>openChangeAction(false)</code>, with the <code>details.kind</code>{" "}
        and <code>details.reason</code> of this table.
      </p>
      <Table
        head={["Input", "What happens", "`kind`", "`reason`"]}
        rows={[
          [
            "Right-click elsewhere in the region while open",
            "The menu moves to the new point, and the first item is focused again. `openChangeAction` is not called, and the items keep their state",
            "–",
            "–",
          ],
          [
            "Right-click or middle-click outside the menu",
            "Closes at once. This applies to every menu, also one that its button opened",
            '`"fact"`',
            '`"dismiss"`',
          ],
          [
            "Right-click inside the menu",
            "Nothing. The browser's own menu does not open",
            "–",
            "–",
          ],
          [
            "Release of the held button or finger over an item, after sliding onto it",
            "Activates the item, as a click does (see [Press, drag and release](#press-drag-release))",
            '`"request"`',
            '`"activate"`',
          ],
          [
            "Release of the held button outside the menu, after moving, at least 500 ms after the menu appeared",
            "Closes at once",
            '`"fact"`',
            '`"dismiss"`',
          ],
          [
            "A scroll of the page, or of a scroller around the region",
            "Closes at once (a menu at a point only; see Scrolling)",
            '`"fact"`',
            '`"dismiss"`',
          ],
          [
            "An item's activation, Escape, Tab, a left click outside",
            "As Menu",
            'the item: `"request"`. The others: `"fact"`',
            'the item: `"activate"`. The others: `"dismiss"`',
          ],
        ]}
      />
      <p>
        When the menu closes, the focus returns to the element that had it before. If the region
        cannot take the focus, the focus stays on <code>{"<body>"}</code>. If the Root also has a{" "}
        <code>Menu.Trigger</code>, it goes to that button instead.
      </p>
      <p>
        If an item removes or moves its own region, your app must move the focus. For example, a
        Delete removes the card, or a "Move to" renders it in another list. The element that had the
        focus is gone, so the focus ends on <code>{"<body>"}</code>, and a keyboard user loses their
        place.
      </p>
      <p>
        Focus the card in its new place, or a neighbour of the removed one, when the change has
        rendered. If the save runs in the background, the user may already be somewhere else. Then
        move the focus only if <code>document.activeElement === document.body</code>, or if it is
        inside the card.
      </p>

      <h4 id="press-drag-release">Press, drag and release</h4>
      <p>
        On Linux and macOS, the user can hold the right button, slide onto an item and release the
        button to choose it, as in a native menu. The item under the pointer has the focus
        meanwhile.
      </p>
      <Table
        head={["Release", "What happens"]}
        rows={[
          [
            "Over an enabled item, more than 4 px from where the menu opened",
            "The item is activated, as by a click",
          ],
          [
            "Outside the menu (and its submenus), after moving more than 4 px, at least 500 ms after the menu appeared",
            'The menu closes (`"dismiss"`)',
          ],
          [
            "Anything else: in place, quick, over a disabled item, a separator or a submenu trigger",
            "Nothing: the menu stays open and works with clicks and keys",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>A still press never chooses an item</strong>, however long it is. The menu then
          stays open.
        </li>
        <li>
          <strong>This does not exist on Windows</strong>, where the menu opens when the button is
          released.
        </li>
        <li>
          <strong>On a touch screen</strong>, the user can keep the finger down after a long press,
          slide onto an item, and lift the finger to choose it. The page does not scroll meanwhile.
          This has been{" "}
          <strong>
            tested only in Chromium's touch emulation, and not yet on iOS and Android devices (
            <a href="https://github.com/uhyo/funstack-ui/issues/90">#90</a>)
          </strong>
          .
        </li>
        <li>
          <strong>
            Style the current item with <code>:focus</code>.
          </strong>{" "}
          The items do not match <code>:hover</code> during the drag.
        </li>
      </ul>

      <h4>Scrolling</h4>
      <ul>
        <li>
          <strong>A menu at a point closes when the page scrolls</strong>, with{" "}
          <code>{'"dismiss"'}</code>, because the content under the point has moved. A scroll
          container around the region counts too. Other scrollers and the menu itself do not. A menu
          that its <code>Menu.Trigger</code> opened stays open and follows the button.
        </li>
        <li>
          <strong>A scroll that was already running does not count</strong>, such as a smooth scroll
          or the momentum of a trackpad. The next scroll closes the menu.
        </li>
        <li>
          <strong>The wheel over a menu never scrolls the page</strong>, unless the menu itself can
          scroll. This applies to every menu. Zooming still works.
        </li>
        <li>
          <strong>There is no scroll lock.</strong> To block the scrolling of the page while a
          context menu is open, as native menus do, add:
        </li>
      </ul>
      <CodeBlock language="css">{`html:has([role="menu"][data-context]:popover-open) {
  overflow: hidden;
  scrollbar-gutter: stable;
}`}</CodeBlock>

      <h4>Nested regions and editable targets</h4>
      <ul>
        <li>
          <strong>The innermost region wins.</strong> With a <code>disabled</code> region, an outer
          one opens instead. The library never calls <code>stopPropagation()</code>, so your
          listeners on the document still receive the event.
        </li>
        <li>
          <strong>
            Your own <code>onContextMenu</code> inside the region decides for its element.
          </strong>{" "}
          With <code>preventDefault()</code>, no menu opens. With <code>stopPropagation()</code>,
          the browser's menu opens.
        </li>
        <li>
          <strong>Text fields keep the browser's menu</strong>, with copy, paste and spell check.
          This applies to text inputs, a <code>{"<textarea>"}</code> and editable content. For an
          editor with its own menu, pass <code>{'editableTargets="menu"'}</code>.
        </li>
      </ul>
      <CodeBlock>{`<Menu.ContextTrigger editableTargets="menu" render={<div contentEditable />} />`}</CodeBlock>

      <h4>Sharing items with a Menu button</h4>
      <p>
        One Root may have a <code>Menu.Trigger</code> and a <code>Menu.ContextTrigger</code>. The
        button opens the menu below it, and a right-click opens the same menu at the pointer. This
        is the recommended way to follow <a href="#accessibility-rules">rule 1</a>, and it gives
        keyboard users something to focus in the region. Use one Root for each row or card.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Menu.ContextTrigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The region does nothing. The browser's menu opens, or that of an outer region. Renders `data-disabled`.",
          },
          {
            name: "editableTargets",
            type: '"native" | "menu"',
            default: '"native"',
            description:
              "Which menu a right-click or long press on a text field inside the region opens: the browser's, or this one.",
          },
          {
            name: "longPressDelay",
            type: "number",
            default: "500",
            description:
              "Milliseconds that a finger or a pen must stay down, within 10 px, to open the menu.",
          },
          ...functionProps("MenuContextTriggerState"),
          renderProp("div", "MenuContextTriggerState"),
        ]}
      />
      <PartFacts
        state={
          "`MenuContextTriggerState` is `{ open, pending, disabled }`. `open` is the Root's optimistic state."
        }
        owned={
          "`onContextMenu`, `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `data-open`, `data-pending`, `data-disabled`, and `-webkit-touch-callout: none` in `style` (your `style` wins)."
        }
        note={"`onKeyDown` and `onClick` pass through. A Server Component can render the region."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-context`",
            "`Menu.Popup`",
            "The menu is open from a ContextTrigger, at a point. `data-side` and `data-align` are then absent, and `state.side` is `null`.",
          ],
          [
            "`--menu-point-x`, `--menu-point-y`",
            "`Menu.Popup`",
            "The point, in pixels of the viewport.",
          ],
          [
            "`--menu-point-gap`",
            "`Menu.Popup`",
            "The vertical gap between the point and the menu: `0px` for the mouse and the keyboard, `16px` for a finger or a pen. Your `style` wins.",
          ],
        ]}
      />
      <p>
        For a context menu, the <code>side</code> and <code>align</code> of the{" "}
        <code>Menu.Popup</code> are ignored, except <code>{"side={null}"}</code>. They apply when a{" "}
        <code>Menu.Trigger</code> opens the menu.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Callout
        kind="warning"
        title="Three rules for an accessible context menu"
        id="accessibility-rules"
      >
        <ol>
          <li>
            <strong>A context menu is a shortcut, never the only way to an action.</strong> Nothing
            announces it, users do not discover it, and VoiceOver on iOS cannot open it. Offer every
            item through a visible control as well: a <code>Menu.Trigger</code> in the same Root, as
            in the first example, or a toolbar, as in the second.
          </li>
          <li>
            <strong>Something in the region must be focusable.</strong> Otherwise keyboard and
            screen reader users cannot open the menu.
          </li>
          <li>
            <strong>Name the menu</strong> with <code>aria-label</code> on the Popup if the Root has
            no <code>Menu.Trigger</code>. A Trigger names it otherwise.
          </li>
        </ol>
      </Callout>
      <p>
        The <a href="#how-it-works">Opening</a> table lists the keys that open the menu. When it is
        open, the keys are those of a <a href="/components/menu#keyboard-and-aria">Menu</a>.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "The same as for a [Menu](/components/menu): `fsui-menu` with `fsui-menu-open` or `fsui-menu-close`, and the types of the items."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "As for a Menu. The region has `data-open` at once, and loses it if the action rejects. It has `data-pending` while the action of an item runs."
        }
      >
        <h4 id="pending-item">The same item for another target</h4>
        <p>
          <strong>The menu starts with new items each time the region opens it.</strong> The region
          can hold many rows, and the library does not know which one the menu is about. So nothing
          of the last row shows: no pending state, and no state of an uncontrolled checkbox or radio
          item. The same is true when a second right-click moves the open menu, and with{" "}
          <code>keepMounted</code>. An action that is still running for the last row runs on.
        </p>
        <p>
          Control the checkbox and radio items, so that they show the state of the row:{" "}
          <code>{"checked={row.starred}"}</code>.
        </p>
        <p>
          The user can therefore choose the same item for the same row twice while the first save
          runs. If that must not happen, show the outcome at once with{" "}
          <a href="https://react.dev/reference/react/useOptimistic">
            <code>useOptimistic</code>
          </a>
          , so that the row is already gone, or remember the row's id and return early from the
          action. A menu that a <code>Menu.Trigger</code> opens always ignores the second one.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "If the items suspend, the menu stays closed, and the region has `data-pending` until they are ready."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'As for a Menu, a dismissal is a fact, which `openChangeAction(false)` is told, with `reason: "dismiss"`. Here, a scroll of the page is a dismissal too. `details.event` is the event that closed the menu, such as `contextmenu` or `scroll`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={"The browser's own context menu opens. After hydration, the custom menu does."}
      />

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.row[data-open] { background: var(--accent-weak); }   /* the region of the open menu */
.row[data-pending] { cursor: progress; }
.row { -webkit-user-select: none; user-select: none; } /* touch: optional, see below */
.menu[data-context] { margin: 0; }                    /* point-placed: no anchored gap */`}</CodeBlock>
      <ul>
        <li>
          The styles of a Menu apply. An open and a close by an item animate with{" "}
          <code>transition</code>. A dismissal animates with CSS only. A move is instant.
        </li>
        <li>
          On iOS, a long press on text also selects it. To prevent this, set{" "}
          <code>user-select: none</code> on the region. Its text can then not be selected by touch.
        </li>
      </ul>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <strong>iOS Safari</strong> has no <code>contextmenu</code> event for touch. The long
          press of the library opens the menu there. VoiceOver on iOS cannot open it (
          <a href="#accessibility-rules">rule 1</a>). On iPadOS with a trackpad, Safari shows its
          own menu over the custom one (WebKit bug 260722).
        </li>
        <li>
          <strong>Firefox</strong> opens the browser's own menu on Shift+right-click. This cannot be
          prevented.
        </li>

        <li>
          <strong>Safari</strong> cannot open the menu from the keyboard if the focused element has
          a <code>border-radius</code> (WebKit bug 317496). Give it square corners, or offer a Menu
          button.
        </li>
        <li>
          <strong>In Playwright tests</strong>, Shift+F10 opens the menu in Chromium only, because
          the test driver fires no <code>contextmenu</code> event in the other browsers. To test the
          keyboard there, press the key, and then dispatch a <code>contextmenu</code> event on the
          focused element yourself. Use a <code>PointerEvent</code> with <code>bubbles</code>,{" "}
          <code>cancelable</code> and <code>button: 0</code>.
        </li>
      </ul>

      <h4 id="content-security-policy">Content Security Policy</h4>
      <p>
        A <code>style-src</code> with nonces or hashes blocks the stylesheet for the flips. Either
        allow its hash, <code>{'STYLE_SHA256["@funstack/ui/menu-point"]'}</code> from{" "}
        <code>@funstack/ui/csp</code>, or wrap the app in a <code>{"<CSPProvider nonce>"}</code>.
      </p>
      <p>
        The region also has an inline style in the server HTML,{" "}
        <code>-webkit-touch-callout: none</code>. It needs{" "}
        <code>style-src-attr 'unsafe-inline'</code> or{" "}
        <code>{'<CSPProvider inlineStyles="after-hydration">'}</code>. See{" "}
        <a href="/concepts/content-security-policy">Content Security Policy</a> and{" "}
        <a href="/concepts/content-security-policy#server-rendered-inline-styles">
          Inline styles in server-rendered HTML
        </a>
        .
      </p>
    </DocPage>
  );
}
