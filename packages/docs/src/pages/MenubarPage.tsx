import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { MenubarApp } from "../examples/MenubarApp.js";
import { functionProps, renderProp } from "./shared-props.js";

export function MenubarPage() {
  return (
    <DocPage
      title="Menubar"
      description="The application menu of a desktop-style app: a row of ordinary Menu.Roots with one Tab stop, arrow keys between the menus and hover switching while a menu is open."
    >
      <p className="page-intro">
        A Menubar is a row of menus, such as "File Edit View" in a desktop application, and follows
        the WAI-ARIA menubar pattern. It is one element around ordinary{" "}
        <a href="/components/menu">Menu</a> parts. Each menu keeps its own open state, items and
        actions, and the arrow keys move between the menus.
      </p>
      <p>
        Do not use it for site navigation. For links in a header, use a{" "}
        <a href="/components/navigation-menu">NavigationMenu</a>.
      </p>

      <Example file="MenubarApp.tsx" css="menubar.css">
        <MenubarApp />
      </Example>
      <p>
        Press Tab to enter the bar on File, or on the menu that you used last. ArrowLeft and
        ArrowRight move between the menus. ArrowDown, Enter or a click opens one.
      </p>
      <p>
        Inside a menu, ArrowRight moves on to the next menu, and ArrowLeft back to the previous one.
        On "Open recent", ArrowRight opens the submenu instead. While a menu is open, moving the
        pointer across the bar switches menus. Help is disabled: the keyboard reaches it, but it
        never opens.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Menu } from "@funstack/ui/menu";
import { Menubar } from "@funstack/ui/menubar";

<Menubar aria-label="Application">                      {/* div[role=menubar] */}
  <Menu.Root>
    <Menu.Trigger>File</Menu.Trigger>                   {/* button[role=menuitem][popovertarget] */}
    <Menu.Popup>                                        {/* div[popover=auto][role=menu] */}
      <Menu.Item action={newFile}>New</Menu.Item>
      <Menu.Root>                                       {/* a submenu, as in any menu */}
        <Menu.SubmenuTrigger>Open recent</Menu.SubmenuTrigger>
        <Menu.Popup><RecentFiles /></Menu.Popup>
      </Menu.Root>
    </Menu.Popup>
  </Menu.Root>
  <Menu.Root>
    <Menu.Trigger>View</Menu.Trigger>
    <Menu.Popup>…</Menu.Popup>
  </Menu.Root>
</Menubar>`}</CodeBlock>
      <Table
        head={["Part", "Element", "Role"]}
        rows={[
          [
            "`Menubar`",
            '`<div role="menubar" aria-orientation="horizontal">`',
            "One Tab stop for its Triggers, with arrow keys between them. It switches menus, but holds no open state.",
          ],
          [
            "`Menu.Trigger` in a bar",
            '`<button role="menuitem" popovertarget aria-haspopup="menu">`',
            "An item of the bar. `tabindex` is written by the bar.",
          ],
          ["every other `Menu` part", "", "Unchanged: see [Menu](/components/menu)."],
        ]}
      />
      <p>
        There is no <code>Menubar.Menu</code> and no <code>Menubar.Trigger</code>. A top-level{" "}
        <code>Menu.Root</code> inside a <code>Menubar</code> is a menu of the bar, and a submenu is
        not. For a line between menus, use a <a href="/components/separator">Separator</a> with{" "}
        <code>{'orientation="vertical"'}</code>.
      </p>

      <h3 id="how-it-works">How it works</h3>
      <h4>Switching menus</h4>
      <p>
        When the user moves from one menu of the bar to another, the focus goes to the new Trigger,
        the old menu closes at once, and the new one opens:
      </p>
      <ul>
        <li>
          <strong>The old menu is dismissed</strong>, which is a fact. Its Root calls{" "}
          <code>{'onOpenChange(false, { reason: "dismiss" })'}</code>. If the old menu was still
          opening, it is cancelled with{" "}
          <code>{'openChangeAction(false, { reason: "dismiss" })'}</code>, and never appears.
        </li>
        <li>
          <strong>The new menu is requested</strong>, with{" "}
          <code>{'openChangeAction(true, { reason: "activate" })'}</code>. Its Trigger has{" "}
          <code>data-open</code> and <code>data-pending</code> until its items have rendered.
        </li>
        <li>
          <strong>Escape in the new menu</strong> returns the focus to the new Trigger.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>Menubar</h4>
      <PropsTable
        rows={[
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description: "The arrow keys wrap from the last menu to the first, and back.",
          },
          ...functionProps("MenubarState", "The menus of the bar, or a function of the state."),
          renderProp("div", "MenubarState"),
        ]}
      />
      <PartFacts
        state={
          '`MenubarState` is `{ orientation }`, which is always `"horizontal"`. The open state of each menu is on its `Menu.Root`.'
        }
        owned={
          '`role` (`"menubar"`), `aria-orientation` and `data-orientation` (both `"horizontal"`), `onKeyDown`, `onFocus`, `onBlur`, `onPointerDown`, and the `tabindex` of its Triggers.'
        }
        note={
          "Name the bar with `aria-label` or `aria-labelledby`. There is no `disabled`: disable each `Menu.Trigger` instead."
        }
      />

      <h4>Menu.Trigger, Menu.Root and Menu.Popup in a bar</h4>
      <p>The parts have no new props. Inside a bar:</p>
      <ul>
        <li>
          <strong>
            <code>Menu.Trigger</code>
          </strong>{" "}
          has <code>{'role="menuitem"'}</code>. Do not pass a <code>tabIndex</code>, because the bar
          sets it. With <code>disabled</code>, it gets <code>{'aria-disabled="true"'}</code> instead
          of the native attribute, so the keyboard still reaches it.
        </li>
        <li>
          <strong>
            <code>Menu.Root</code>
          </strong>{" "}
          has the same props for its open state. <code>delay</code> and <code>closeDelay</code>{" "}
          still apply to submenus only. Switching menus by hover has no delay.
        </li>
        <li>
          <strong>
            <code>Menu.Popup</code>
          </strong>{" "}
          keeps its defaults (<code>{'side="bottom"'}</code>, <code>{'align="start"'}</code>).
        </li>
      </ul>

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-open`", "`Menu.Trigger`", "Its menu is open or opening (optimistic)."],
          ["`data-pending`", "`Menu.Trigger`", "Its menu's open or close is pending."],
          ["`data-disabled`", "`Menu.Trigger`", "The `disabled` prop."],
          ["`data-orientation`", "Menubar", 'Always `"horizontal"`.'],
        ]}
      />
      <p>
        The popups and the items have the{" "}
        <a href="/components/menu#data-attributes">Menu data attributes</a>.
      </p>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "Tab / Shift+Tab",
            "outside the bar",
            "The focus enters the bar on the Trigger that had it last, or on the first one.",
          ],
          [
            "ArrowRight / ArrowLeft",
            "Trigger",
            "Next or previous Trigger. Swapped under `direction: rtl`, and wraps with `loop`. If this Trigger's menu is open, it closes, and the new Trigger's menu opens. The focus stays on the Trigger.",
          ],
          [
            "Home / End",
            "Trigger",
            "First or last Trigger. An open menu switches in the same way.",
          ],
          [
            "ArrowRight / ArrowLeft / Home / End",
            "a disabled Trigger a switch landed on",
            "If a menu was open before, the next Trigger opens its menu too.",
          ],
          ["Escape", "that disabled Trigger", "The next arrow key then only moves the focus."],
          [
            "ArrowDown / Enter / Space",
            "Trigger",
            "Opens its menu with the first item focused (as in Menu).",
          ],
          ["ArrowUp", "Trigger", "Opens its menu with the last item focused."],
          [
            "Any of these with Alt, Ctrl or Meta, or already default-prevented",
            "anywhere",
            "Not handled: the key is the browser's.",
          ],
          [
            "ArrowRight",
            "an item that opens no submenu, at any depth",
            "Opens the next menu of the bar and focuses its first item. On a SubmenuTrigger, opens the submenu. Swapped under `direction: rtl`.",
          ],
          [
            "ArrowLeft",
            "an item of a top-level menu",
            "Opens the previous menu of the bar and focuses its first item. In a submenu, closes the submenu. Swapped under `direction: rtl`.",
          ],
          ["Escape", "item", "Closes the innermost menu; focus returns to its Trigger."],
          [
            "Tab / Shift+Tab",
            "item",
            "Closes the menus. Tab moves past the bar, and Shift+Tab goes to the menu's Trigger.",
          ],
          ["Tab / Shift+Tab", "Trigger", "Leaves the bar, and closes a menu that is still open."],
        ]}
      />
      <p>
        While every menu is closed, the arrow keys only move the focus, and hovering a Trigger does
        nothing. A click or a key opens the first menu. Once one is open, moving the mouse or the
        pen onto another Trigger switches to it, without a delay. A click on the Trigger of the open
        menu closes it.
      </p>
      <p>There is no typeahead between the Triggers.</p>
      <p>
        Under <code>direction: rtl</code>, ArrowLeft goes to the next menu and ArrowRight to the
        previous one. ArrowLeft also opens a submenu. You can set the direction on the page, on the
        bar or on an element around it (
        <a href="/concepts/direction-and-locales#what-mirrors">What mirrors</a>).
      </p>
      <Table
        head={["Element", "Attributes"]}
        rows={[
          ["`Menubar`", '`role="menubar"`; your `aria-label` / `aria-labelledby`'],
          [
            "`Menu.Trigger` in a bar",
            '`role="menuitem"`, `aria-haspopup="menu"`, `popovertarget`, `tabindex`. The browser exposes the expanded state, so there is no `aria-expanded`. A disabled Trigger has `aria-disabled="true"` and `aria-expanded="false"`, and no `popovertarget`.',
          ],
          ["Popups and items", "As [Menu](/components/menu#keyboard-and-aria)."],
        ]}
      />
      <p>
        The popups are inside the <code>menubar</code> element, each right after its Trigger, as in
        the example of the APG.
      </p>

      <Callout title="Label the bar">
        <p>
          A menubar needs a name. Pass <code>aria-label</code> or <code>aria-labelledby</code>.
        </p>
      </Callout>

      <BehaviourSection
        id="transition-types"
        summary={
          "The bar has none of its own. Each menu has those of Menu: `fsui-menu` with `fsui-menu-open` or `fsui-menu-close`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The bar has no state. When the user switches, the new Trigger gets `data-open` at once, and `data-pending` while its menu's `openChangeAction` runs or its items load. The old menu closes at once."
        }
      >
        <p>
          An item's action that still runs when the user switches keeps running. Whether the new
          menu waits for it depends on the new menu's Root. An uncontrolled Root without an{" "}
          <code>openChangeAction</code> opens at once. A controlled Root, or one with an{" "}
          <code>openChangeAction</code>, opens when the action has settled, and its Trigger has{" "}
          <code>data-pending</code> until then.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "As for a Menu, items that suspend hold the open. After a switch, no menu is shown until the items are ready, and the focus stays on the new Trigger. If the user switches again before that, the pending menu never appears."
        }
      ></BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The browser shows one menu at a time, and handles Escape and light dismiss. A switch is a dismissal of the old menu, which its `onOpenChange` reports. A controlled `Menu.Root` in a bar therefore needs `onOpenChange`. If you keep `open={true}` after a switch, the old menu is shown again, and the new one is hidden."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'Every Trigger is a Tab stop, and a click opens its menu, but the menu is empty. At hydration, the items appear, `openChangeAction(true)` is called with `reason: "platform"`, and the bar becomes one Tab stop. There is no JS-free mode.'
        }
      />

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.menubar { display: flex; gap: 2px; }
.menubar > [role="menuitem"] { padding: 4px 10px; border: 0; background: none; }
.menubar > [role="menuitem"]:focus-visible,
.menubar > [role="menuitem"][data-open] { background: var(--accent-weak); outline: none; }
.menubar > [role="menuitem"][data-pending] { cursor: progress; }
.menubar > [role="menuitem"][aria-disabled="true"] { opacity: .4; }`}</CodeBlock>
      <p>
        Style the popups like any menu (<a href="/components/menu#styling">Menu styling</a>). A{" "}
        <code>transition</code> on a <code>Menu.Popup</code> works, but is usually not a good choice
        in a bar. The page receives no pointer events during a view transition, and a user who moves
        across the bar switches menus quickly.
      </p>

      <h3 id="not-included">Not included</h3>
      <ul>
        <li>
          A vertical menubar (<code>orientation</code>).
        </li>
        <li>
          <code>experimental_focusGroup</code> (<code>focusgroup="menubar"</code>).
        </li>
        <li>Typeahead between the Triggers.</li>
        <li>Items directly in the bar (a command or a link with no menu).</li>
        <li>Press, drag and release from a Trigger onto an item.</li>
        <li>A bar-level value naming the open menu: control each Root instead.</li>
        <li>Opening on hover while every menu is closed.</li>
      </ul>
    </DocPage>
  );
}
