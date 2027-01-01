import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { MenuRowActions } from "../examples/MenuRowActions.js";
import { MenuViewOptions } from "../examples/MenuViewOptions.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

const itemRows = (state: string, closeDefault: string, closeNote: string) => [
  {
    name: "closeOnActivate",
    type: "boolean",
    default: closeDefault,
    description: closeNote,
  },
  {
    name: "disabled",
    type: "boolean",
    default: "false",
    description:
      'Renders `aria-disabled="true"` and `data-disabled`, never the native attribute. The item stays focusable, and the arrow keys and typeahead reach it, but it never activates. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
  },
  {
    name: "label",
    type: "string",
    description:
      "The text that typeahead matches, if the text of the item does not fit, as for an icon.",
  },
  ...functionProps(state),
  renderProp("button", state),
];

export function MenuPage() {
  return (
    <DocPage
      title="Menu"
      description="A menu button on the Popover API: items whose actions run in their own transition with pending state, optimistic checkbox and radio items, the APG keyboard model with typeahead, and submenus with hover intent."
    >
      <p className="page-intro">
        A Menu is a button that opens a list of actions, and follows the WAI-ARIA menu button
        pattern. HTML has no menu element. The browser supplies the popup, and the library adds the
        menu behaviour: arrow keys, Home and End, typeahead, submenus and closing.
      </p>
      <p>
        An item can run an async <code>action</code>. The menu closes when the user chooses the
        item, and the action runs on. The Trigger shows <code>data-pending</code> until it has
        settled.
      </p>

      <Example file="MenuRowActions.tsx" css="menu.css">
        <MenuRowActions />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Menu } from "@funstack/ui/menu";

<Menu.Root>                                                {/* no DOM: ids, open state */}
  <Menu.Trigger>Actions</Menu.Trigger>                     {/* button[popovertarget][aria-haspopup=menu] */}
  <Menu.Popup>                                             {/* div[popover=auto][role=menu] */}
    <Menu.Item action={rename}>Rename</Menu.Item>          {/* button[role=menuitem] */}
    <Menu.Separator />                                     {/* hr role="separator" */}
    <Menu.Group>                                           {/* div[role=group] */}
      <Menu.GroupLabel>View</Menu.GroupLabel>
      <Menu.CheckboxItem checked={dense} checkedChangeAction={saveDense}>Dense</Menu.CheckboxItem>
      <Menu.RadioGroup value={sort} valueChangeAction={saveSort}>
        <Menu.RadioItem value="name">By name</Menu.RadioItem>
        <Menu.RadioItem value="date">By date</Menu.RadioItem>
      </Menu.RadioGroup>
    </Menu.Group>
    <Menu.Root>                                            {/* a Root inside a Popup: a submenu */}
      <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>   {/* button[role=menuitem][aria-haspopup=menu] */}
      <Menu.Popup>…</Menu.Popup>                           {/* opens to the right */}
    </Menu.Root>
  </Menu.Popup>
</Menu.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>
            A Menu is always in{" "}
            <a href="/concepts/browser-owned-state#js-free-mode">library mode</a>
          </strong>
          , because its keyboard behaviour needs JavaScript. A click before hydration still opens
          the menu, but its items appear at hydration.
        </li>
        <li>
          <strong>Items are buttons.</strong> To make an item a link, use{" "}
          <code>{'render={<a href="/new" />}'}</code>. Enter then navigates and also runs the item's
          action.
        </li>
        <li>
          <strong>A submenu is a nested Root</strong> with a <code>Menu.SubmenuTrigger</code>, which
          is an item of the outer menu. The <a href="/concepts/event-log#scope">event log</a> gives
          a submenu the same name as its outer menu. To tell them apart, wrap the submenu's Root in
          an <code>{'<EventLogProvider id="…">'}</code>.
        </li>
        <li>
          <strong>There is no Portal, Positioner, Arrow or Close part.</strong> For a "Cancel", use
          an <code>Item</code> without an <code>action</code>, which only closes the menu. The
          Trigger names the menu.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Items, actions and closing</h4>
      <p>
        A click, Enter or Space on an <code>Item</code> runs its <code>action</code> and{" "}
        <strong>closes the menu at once</strong>. The menu does not wait for the action. The focus
        returns to the Trigger, and the user can go on with the page.
      </p>
      <p>
        While the promise of the action has not settled, the Trigger has <code>data-pending</code>.
        In a context menu, the <code>Menu.ContextTrigger</code> has it too. Style it, because it is
        the only sign that the work is running:
      </p>
      <CodeBlock language="css">{`.row-menu-button[data-pending] { background-image: var(--spinner); }`}</CodeBlock>
      <p>
        If the action rejects, the menu stays closed, and the error goes to the{" "}
        <a href="/concepts/action-errors">ActionErrorProvider</a>. To show your own message instead,
        call{" "}
        <a href="/concepts/action-errors#reject">
          <code>details.reject()</code>
        </a>{" "}
        in the action. In both cases, a CheckboxItem or RadioItem returns to its old state.
      </p>
      <p>
        <strong>The action does not run twice.</strong> The user can open the menu again while the
        action runs. The item then has <code>data-pending</code> and ignores a click, and the other
        items work. A synchronous action runs on every click, so a "Zoom in" item with{" "}
        <code>{"closeOnActivate={false}"}</code> counts each one. To run an async action on every
        click too, set <code>{'whilePending="run"'}</code>.
      </p>
      <p>
        <strong>
          If the items act on a selection, give each item a <code>key</code> per target.
        </strong>{" "}
        The library does not know what an item acts on. While "Archive" is pending for one message,
        it ignores a click for another one too. With a <code>key</code>, it is a new item. The same
        is true of an "Archive" that becomes "Unarchive":
      </p>
      <CodeBlock>{`<Menu.Item
  key={\`\${message.id}-\${message.archived}\`}
  action={() => setArchived(message.id, !message.archived)}
>
  {message.archived ? "Unarchive" : "Archive"}
</Menu.Item>`}</CodeBlock>
      <p>
        Do this only for items that close the menu. With <code>{"closeOnActivate={false}"}</code>, a{" "}
        <code>key</code> that changes with the action replaces the item that has the focus, and the
        focus is lost.
      </p>
      <ul>
        <li>
          <strong>To keep the menu open</strong>, for example for a "Refresh" item, use{" "}
          <code>{"closeOnActivate={false}"}</code>. The item then shows the pending state in the
          open menu. To <a href="#close-after-work">close the menu when the work has succeeded</a>,
          control <code>open</code>.
        </li>
        <li>
          <strong>
            A <a href="/components/button">Button</a> inside a <code>Menu.Popup</code> is not a menu
            item.
          </strong>{" "}
          The arrow keys do not reach it, and it does not close the menu. Use <code>Menu.Item</code>
          .
        </li>
        <li>
          <strong>An item in a submenu closes the whole menu.</strong> The top-level Root gets{" "}
          <code>{'"activate"'}</code>, and each submenu Root gets <code>{'"dismiss"'}</code>. The
          submenu disappears at once, and the top-level menu can animate.
        </li>
        <li>
          <strong>A menu closes its submenus with it.</strong> Each open submenu Root calls{" "}
          <code>{'onOpenChange(false, { reason: "dismiss" })'}</code> once. The menu opens again at
          its first level. Any other popup inside a <code>Menu.Popup</code> follows{" "}
          <a href="/components/popover#nested-popups">Popups inside a popup</a>.
        </li>
        <li>
          <strong>An open menu closes when something around it hides</strong>, such as a Dialog that
          closes. See <a href="/components/popover#which-come-back">Which popups come back</a>.
        </li>
        <li>
          <strong>The items stay mounted while an action runs</strong>, also when the menu is
          closed. They unmount when the last action has settled.
        </li>
        <li>
          <strong>
            Set your <code>open</code> state directly
          </strong>
          , as <code>{"openChangeAction={setOpen}"}</code> does. If you set it in{" "}
          <code>startTransition</code>, React holds the update until the item's action has settled,
          and the menu stays open that long.
        </li>
        <li>
          <strong>The keyboard activates an item through a click</strong>, so{" "}
          <code>details.event</code> is always a <code>click</code> event. This also means that you
          can combine an item with another trigger:{" "}
          <code>{"<Dialog.Trigger render={<Menu.Item closeOnActivate={false} />}>"}</code>.
        </li>
      </ul>

      <h4>Checkbox and radio items</h4>
      <Example file="MenuViewOptions.tsx" css="menu.css">
        <MenuViewOptions />
      </Example>
      <p>
        <code>CheckboxItem</code> and <code>RadioGroup</code> own a state, like{" "}
        <a href="/components/checkbox">Checkbox</a> and{" "}
        <a href="/components/radio-group">RadioGroup</a>. The check changes at once,{" "}
        <code>data-pending</code> shows while the change action runs, and a rejection changes the
        check back.
      </p>
      <p>
        They <strong>keep the menu open</strong> by default, so that the user can change several
        options. With <code>closeOnActivate</code>, the menu closes at once, as with an{" "}
        <code>Item</code>, and the change runs on. A click on the selected radio item changes
        nothing.
      </p>
      <Callout title="Coming from Radix">
        <p>
          Radix closes the menu when the user selects a checkbox or radio item. Here, the menu stays
          open. Pass <code>closeOnActivate</code> to close it.
        </p>
      </Callout>
      <Callout kind="warning" title="Uncontrolled state lives with the items">
        <p>
          By default, the items unmount when the menu closes, and the state of uncontrolled checkbox
          and radio items is lost. Control them, as above, or give the Popup{" "}
          <code>keepMounted</code>. In a <a href="/components/context-menu">context menu</a>,
          control them: it starts with new items each time.
        </p>
      </Callout>

      <h4>Context menus</h4>
      <p>
        A <code>Menu.ContextTrigger</code> opens the same Popup at the pointer, on a right-click,
        Shift+F10 or a long press: see <a href="/components/context-menu">Context menu</a>.
      </p>
      <p>
        Two behaviours apply to every menu. A right-click or middle-click outside closes it at once,
        as for a native menu. The wheel does not scroll the page while the pointer is over the menu,
        but zooming still works.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Menu.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Pass `openChangeAction={setOpen}` or `onOpenChange={setOpen}` with it. One of them is enough to hear every open and close. Without both, a warning is logged in development, because the browser closes the menu without asking. If you keep `true` after a dismissal, the menu is shown again, without moving the focus.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description: "Initial open state when uncontrolled. Shown after hydration.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, MenuOpenChangeDetails>",
            description:
              'Called with `true` when the menu is asked to open, and with `false` when a part closes it: the Trigger, an item, or ArrowLeft in a submenu. Runs in the Root\'s transition. The menu opens when the action has resolved and the items are ready, and a close waits for it too. The Trigger has `data-pending` meanwhile. Without an `onOpenChange`, it also hears each dismissal ([one callback](/concepts/browser-owned-state#controlled-open)). `details.reason` is `"activate"`. It is `"dismiss"` when the pointer leaves a submenu, and `"platform"` for a menu that a script opens or that was already open at hydration. May be a Server Function. ' +
              ACTION_WAITS,
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, MenuOpenChangeDetails>",
            description:
              'Called with `false` when the menu has closed without a request. `details.reason` is `"dismiss"` for Escape, a click outside, Tab, another popover or dialog, and a script. It is `"activate"` for your own button that closes it ([foreign invoker](/concepts/browser-owned-state#foreign-invoker)). Called synchronously and not awaited. If you keep `open`, the popup is shown again. Each submenu has its own, which is called before the one of its menu. On a controlled Root without an `openChangeAction`, it [hears every open and close](/concepts/browser-owned-state#on-open-change).',
          },
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description:
              "ArrowDown on the last item moves to the first, and ArrowUp on the first item to the last.",
          },
          {
            name: "delay",
            type: "number",
            default: "100",
            description:
              "For a submenu, milliseconds from hovering the SubmenuTrigger to the open. On a top-level Root, it logs a warning in development.",
          },
          {
            name: "closeDelay",
            type: "number",
            default: "150",
            description:
              "For a submenu, milliseconds from the moment when the pointer leaves the SubmenuTrigger and the submenu to the close.",
          },
          {
            name: "children",
            type: "ReactNode | ((state: MenuRootState) => ReactNode)",
            description:
              "The parts. The function form receives the optimistic state and must not suspend.",
          },
        ]}
      />
      <PartFacts
        state={
          "`MenuRootState` is `{ open, pending, submenu, context }`. `open` is optimistic. `pending` is `true` as long as the Trigger has `data-pending`. `submenu` is `true` for a Root inside a `Menu.Popup`. `context` is `true` while the menu is open from a [`Menu.ContextTrigger`](/components/context-menu)."
        }
        owned={"none: the Root renders no element (no `ref`, `className` or `style`)."}
      />

      <h4>
        <code>Menu.Trigger</code>
      </h4>
      <p>
        A <code>{"<button popovertarget>"}</code>.{" "}
        <a href="/components/popover#triggers">Triggers of a popup</a> explains what the browser
        does for it. A Root has one Trigger, which is the anchor of the menu and gets the focus
        back.
      </p>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`. A link, a component `render`, and any Trigger inside a `Menubar` or a [`Toolbar.Root`](/components/toolbar) get `aria-disabled="true"` instead, and stay focusable. No key opens the menu. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps("MenuTriggerState", "Rendered from optimistic state; must not suspend."),
          renderProp("button", "MenuTriggerState"),
        ]}
      />
      <PartFacts
        state={"`MenuTriggerState` is `{ open, pending, disabled }`."}
        owned={
          "`type` (only on a `<button>`), `id`, `disabled`, `aria-disabled` (link or component `render`, in a Menubar or a Toolbar), `popoverTarget` (only on an invoker), `aria-haspopup`, `aria-expanded` (only on a Trigger that is no invoker), `role` (in a Menubar), `onClick`, `onKeyDown`, `onMouseDown`, `onPointerMove` (the hover switch, in a Menubar), `data-open`, `data-pending`, `data-disabled`. Owned and never written: `popoverTargetAction`, `commandfor`, `command`."
        }
        note={
          "Use it in a top-level Root only. A click on it while the menu is open closes the menu."
        }
      />

      <h4>
        <code>Menu.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "side",
            type: '"top" | "bottom" | "left" | "right" | "inline-start" | "inline-end" | null',
            default: '"bottom" ("inline-end" in a submenu)',
            description:
              "The side of the Trigger. The browser flips it when the menu does not fit. `inline-start` and `inline-end` follow the direction of the text, so a submenu opens on the right in LTR and on the left in RTL. `left` and `right` are physical. With `null`, the library places nothing and renders no `data-side` and no `data-align`, so your CSS places the menu. A menu that a [Menu.ContextTrigger](/components/context-menu) opened is at the pointer, unless `side` is `null`.",
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"start"',
            description:
              "The alignment along the side. On the top or the bottom, `start` lines up the inline-start edges: the left in LTR, the right in RTL. On the other sides, it lines up the top edges.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              'With `false`, the items are mounted when the menu opens, so items that suspend hold the open. With `true`, they stay mounted in an `<Activity mode="hidden">`.',
          },
          {
            name: "experimental_focusGroup",
            type: "boolean",
            default: "false",
            description:
              "Uses the browser's own arrow keys through the `focusgroup` attribute, where the browser has it (Chromium 150+). Nothing changes elsewhere. See [Experimental features](/concepts/experimental).",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the menu. A string animates this menu's own opens and the closes by an item or the Trigger, and its own [mount and unmount](/concepts/transitions#mount-unmount). Dismissals animate with CSS only. A submenu is a menu of its own, so its open does not animate the outer menu. To animate a controlled `open` that you change in your own transition, use a map with `fsui-menu-open` and `fsui-menu-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps("MenuPopupState"),
          renderProp("div", "MenuPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`MenuPopupState` is `{ open, side, align, submenu, context }`. `open` is the committed state. While the menu is shown, `side` and `align` say where the browser placed it, and `side` is physical. Otherwise they are your props. For an open from a `Menu.ContextTrigger`, `context` is `true` and `side` is `null`."
        }
        owned={
          "`id`, `popover`, `role`, `aria-labelledby` (the Trigger's id, merged with yours), `tabIndex`, `focusgroup`, `onKeyDown`, `onBlur`, `onMouseDown`, `onContextMenu`, `data-side`, `data-align`, `data-context`, `data-submenu`, and the inline placement at the pointer ([Context menu](/components/context-menu#data-attributes))."
        }
        note={
          "Render a `<div>`, not a `<dialog>`. There is no `data-open`: style with `:popover-open`. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups))."
        }
      />

      <h4>
        <code>Menu.Item</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "action",
            type: "Action<[details: MenuItemActionDetails & Rejectable]>",
            description:
              "Runs when the user activates the item. The menu closes at once and does not wait for it. While its promise has not settled, the Trigger has `data-pending`, and so has the item when the menu is opened again. May be a Server Function.",
          },
          ...itemRows(
            "MenuItemState",
            "true",
            "Close the whole menu when the user activates the item, without waiting for the `action`.",
          ),
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore"',
            description:
              'What a second activation does while the promise of this item\'s `action` has not settled. With `"ignore"`, nothing: the event is cancelled, and the item has `aria-disabled="true"`. This is also so when the Trigger opened the menu again. A [`Menu.ContextTrigger`](/components/context-menu#pending-item) opens it with new items. With `"run"`, the action runs again. No effect without an `action`. See [A second click while pending](/concepts/pending-and-optimistic#second-click).',
          },
        ]}
      />
      <PartFacts
        state={"`MenuItemState` is `{ pending, disabled }`."}
        owned={
          "`type`, `role`, `tabIndex`, `disabled` (never rendered), `aria-disabled`, `onClick`, `onKeyDown`, `onPointerMove`, `data-pending`, `data-disabled`, `data-fsui-typeahead`."
        }
      />

      <h4>
        <code>Menu.CheckboxItem</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "checked",
            type: "boolean",
            description: "Controlled checked state. `undefined` means uncontrolled.",
          },
          {
            name: "defaultChecked",
            type: "boolean",
            default: "false",
            description: "Initial checked state when uncontrolled.",
          },
          {
            name: "checkedChangeAction",
            type: "ChangeAction<boolean, MenuCheckboxItemCheckedChangeDetails>",
            description:
              'Called with the next checked state. Runs in the item\'s transition. `aria-checked` changes at once, and changes back if the action rejects. `details.reason` is `"activate"`. May be a Server Function. ' +
              ACTION_WAITS,
          },
          ...itemRows(
            "MenuCheckboxItemState",
            "false",
            "Close the whole menu when the user activates the item, without waiting for the change.",
          ),
        ]}
      />
      <PartFacts
        state={
          "`MenuCheckboxItemState` is `{ checked, pending, disabled }`; `checked` is optimistic."
        }
        owned={
          'those of `Menu.Item`, plus `role` (`"menuitemcheckbox"`), `aria-checked`, `data-checked`.'
        }
        note={"Transition types `fsui-menu` with `fsui-menu-check` or `fsui-menu-uncheck`."}
      />

      <h4>
        <code>Menu.RadioGroup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V | null",
            description:
              "Controlled value. `null` selects nothing, and `undefined` means uncontrolled. `V` is the type of the value: see [Typed values](/concepts/action-details#typed-values).",
          },
          {
            name: "defaultValue",
            type: "V | null",
            default: "null",
            description: "Initial value when uncontrolled.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V, MenuRadioGroupValueChangeDetails>",
            description:
              'Called with the `value` of the chosen item. Runs in the group\'s transition. `details.reason` is `"activate"`. May be a Server Function. ' +
              ACTION_WAITS,
          },
          ...functionProps("MenuRadioGroupState", "The RadioItems and a GroupLabel."),
          renderProp("div", "MenuRadioGroupState"),
        ]}
      />
      <PartFacts
        state={"`MenuRadioGroupState` is `{ value, pending }`."}
        owned={
          "`role`, `aria-labelledby` (the `GroupLabel` inside it, merged with yours), `data-pending`."
        }
        note={"Transition types `fsui-menu`, `fsui-menu-select`."}
      />

      <h4>
        <code>Menu.RadioItem</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. The value this item selects. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-details#typed-values)).",
          },
          ...itemRows(
            "MenuRadioItemState",
            "false",
            "Close the whole menu when the user activates the item, without waiting for the change. Also when the item was already selected.",
          ),
        ]}
      />
      <PartFacts
        state={
          "`MenuRadioItemState` is `{ value, checked, pending, disabled }`. `value` is the item's own `value` prop. `pending` is `true` on the item that is being selected."
        }
        owned={
          "those of `Menu.Item`, plus `role`, `aria-checked`, `data-checked` and `value` (not rendered)."
        }
        note={"A `RadioItem` outside a `RadioGroup` throws."}
      />

      <h4>
        <code>Menu.Group</code>, <code>Menu.GroupLabel</code>, <code>Menu.Separator</code>
      </h4>
      <p>
        A <code>Group</code> is a <code>{'<div role="group">'}</code> that its{" "}
        <code>GroupLabel</code> names. A <code>GroupLabel</code> can also name a{" "}
        <code>RadioGroup</code>. A <code>Separator</code> is an <code>{"<hr>"}</code>. All three
        take <code>className</code>, <code>style</code> and <code>render</code>, and the first two
        also <code>children</code>. They have no state.
      </p>

      <h4>
        <code>Menu.SubmenuTrigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Renders `aria-disabled="true"`, never the native attribute. The item stays focusable, but never opens the submenu. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          {
            name: "label",
            type: "string",
            description: "Typeahead text, as on `Menu.Item`.",
          },
          ...functionProps(
            "MenuSubmenuTriggerState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp("button", "MenuSubmenuTriggerState"),
        ]}
      />
      <PartFacts
        state={"`MenuSubmenuTriggerState` is `{ open, pending, disabled }`, as the Trigger."}
        owned={
          "the Trigger's and the item's. Your `onPointerEnter` and `onPointerLeave` pass through."
        }
        note={
          "Use it in a submenu Root only. It is both an item of the outer menu and the Trigger of its own Root. It has `data-pending` while items that suspend load."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-open`", "Trigger, SubmenuTrigger", "The optimistic open state of the Root."],
          [
            "`aria-expanded`",
            "Trigger, SubmenuTrigger, only when it is no [invoker](/components/popover#triggers), such as a link or a disabled SubmenuTrigger",
            "Whether the menu is shown. A `<button>` has no such attribute, because the browser exposes the state.",
          ],
          [
            "`data-open`",
            "ContextTrigger",
            "The optimistic open state of the Root. There is no `aria-expanded`.",
          ],
          [
            "`data-pending`",
            "Trigger, SubmenuTrigger, ContextTrigger",
            "An open or a close of the Root is pending, or the `action` or change action of an item in the menu or a submenu is running. Also while items that suspend hold the open.",
          ],
          [
            "`data-pending`",
            "Item, CheckboxItem, RadioItem, RadioGroup",
            "On an item, its `action` or change action is running. On an Item that closes the menu, it also shows while a slow `openChangeAction` holds the close. On the RadioGroup, a selection is pending.",
          ],
          [
            "`aria-disabled`",
            "Item, CheckboxItem, RadioItem, SubmenuTrigger",
            '`"true"` for the `disabled` prop. Also on an Item that ignores a second activation while its `action` is pending.',
          ],
          [
            "`data-disabled`",
            "Trigger, items, ContextTrigger",
            "The `disabled` prop. An Item is disabled too while another button of its [ExclusiveActions](/components/exclusive-actions) runs.",
          ],
          [
            "`aria-checked`, `data-checked`",
            "CheckboxItem, RadioItem",
            "Optimistic checked state.",
          ],
          [
            "`data-fsui-typeahead`",
            "Item, CheckboxItem, RadioItem, SubmenuTrigger",
            "Internal: the `label` prop. Do not style with it.",
          ],
          ["`data-submenu`", "Popup", "The popup belongs to a submenu."],
          ["`:popover-open`", "Popup", "The menu is shown. There is no `data-open`."],
          [
            "`data-side`, `data-align`",
            "Popup",
            "While shown, where the browser placed the menu, after any flip. Otherwise the placement that you asked for. Absent for an open from a `Menu.ContextTrigger`.",
          ],
          [
            "`data-context`",
            "Popup",
            "The menu was opened by a `Menu.ContextTrigger` (see [Context menu](/components/context-menu)).",
          ],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "Enter / Space / ArrowDown",
            "Trigger",
            "Opens the menu and focuses the first enabled item. ArrowDown on an open menu focuses it too.",
          ],
          ["ArrowUp", "Trigger", "Opens with the last enabled item focused."],
          [
            "ArrowDown / ArrowUp",
            "item",
            "Next or previous item, including disabled ones. Wraps with `loop`.",
          ],
          ["Home / End", "item", "First / last item."],
          [
            "A printable character",
            "item",
            "Typeahead: moves to the next item that starts with the character. Characters typed within 500 ms form a prefix.",
          ],
          [
            "Enter / Space",
            "item",
            "Activates the item, once for a held key. While the user is typing a prefix, Space is a character.",
          ],
          [
            "ArrowRight",
            "SubmenuTrigger",
            "Opens the submenu and focuses its first item. ArrowLeft under `direction: rtl`.",
          ],
          [
            "ArrowLeft",
            "item in a submenu",
            "Closes the submenu and returns the focus to its SubmenuTrigger. ArrowRight under `direction: rtl`.",
          ],
          [
            "Escape",
            "anywhere",
            "Closes the innermost menu and returns the focus to its Trigger or SubmenuTrigger.",
          ],
          [
            "Tab / Shift+Tab",
            "item",
            "Closes the whole menu at once and moves on. Shift+Tab goes to the Trigger.",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>Right-to-left.</strong> In an RTL page or container, a submenu opens on the left
          of its item, and ArrowLeft opens it. Firefox misplaces a popup in a container whose
          direction differs from the page (
          <a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a>; see{" "}
          <a href="/components/tooltip#browser-notes">Tooltip</a>).
        </li>
        <li>
          <p>
            <strong>Focus.</strong> An open menu has the focus on one of its items, and every open
            focuses the first item. A submenu that opened on hover is the exception: the focus stays
            on its trigger.
          </p>
          <p>
            <strong>Moving the pointer over an item focuses it</strong>, so the keyboard and the
            pointer always agree on the current item. Style <code>:focus</code> as the hover state.
            An open with the pointer shows no focus ring, except sometimes in Safari.
          </p>
        </li>
        <li>
          <strong>Hover.</strong> A submenu opens 100 ms after the pointer enters its trigger (
          <code>delay</code>). It closes 150 ms after the pointer has left both (
          <code>closeDelay</code>), unless the keyboard focus is inside it. Touch never opens a
          submenu on hover.
        </li>
        <li>
          <strong>Tab closes the menu at once</strong>, without a call to{" "}
          <code>openChangeAction</code> first. The reason is <code>{'"dismiss"'}</code>.
        </li>
        <li>
          <strong>ARIA.</strong> The Trigger and the SubmenuTrigger have{" "}
          <code>{'aria-haspopup="menu"'}</code>, and the browser exposes their expanded state (
          <a href="/components/popover#triggers">Triggers of a popup</a>). The Popup has{" "}
          <code>{'role="menu"'}</code>, and its trigger names it.
        </li>
      </ul>

      <h4>Inside a Toolbar</h4>
      <p>
        Inside a <a href="/components/toolbar">Toolbar</a>, the arrow keys that move along the
        toolbar do not open the menu. The other arrow keys do, and so do Enter and Space. In a
        vertical toolbar, put the menu beside it with <code>{'side="inline-end"'}</code>.
      </p>
      <Table
        head={[
          "Context",
          "Opens with the first item",
          "Opens with the last item",
          "Left to the Toolbar",
        ]}
        rows={[
          ["No toolbar", "ArrowDown", "ArrowUp", "–"],
          ["Horizontal Toolbar", "ArrowDown", "ArrowUp", "ArrowLeft / ArrowRight"],
          [
            "Vertical Toolbar",
            "ArrowRight (ArrowLeft under `direction: rtl`)",
            "–",
            "ArrowDown / ArrowUp",
          ],
        ]}
      />

      <BehaviourSection
        id="transition-types"
        summary={
          "An open or a close has `fsui-menu` with `fsui-menu-open` or `fsui-menu-close`, also for a submenu. A CheckboxItem has `fsui-menu` with `fsui-menu-check` or `fsui-menu-uncheck`. A RadioGroup has `fsui-menu` with `fsui-menu-select`. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The `data-open` of the Trigger and the `data-checked` of the items are optimistic. The items themselves follow the committed open state.\n\nAn Item is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger). It closes the menu at once. Until its action has settled, the Trigger and the item have `data-pending`, and the item ignores a second activation, also when the menu is opened again. The item of a submenu makes each `Menu.SubmenuTrigger` on its path pending too."
        }
      >
        <h4 id="slow-open-change-action">
          A slow <code>openChangeAction</code>
        </h4>
        <p>
          If the <code>openChangeAction</code> returns a promise, the menu opens when it has
          settled, and a close by an item or the Trigger waits for it too. Escape and a click
          outside close the menu at once. A submenu's <code>Menu.Root</code> has its own{" "}
          <code>openChangeAction</code>. The{" "}
          <a href="/components/popover#slow-open-change-action">Popover page</a> has a live example.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "If the items suspend, the menu or submenu stays closed with `data-pending` on its Trigger. It opens when all items are ready, with the focus on the first one."
        }
      >
        <p>
          A submenu can therefore read its items with <code>use()</code>:
        </p>
        <CodeBlock>{`<Menu.Root>
  <Menu.SubmenuTrigger>Open recent</Menu.SubmenuTrigger>
  <Menu.Popup>
    <RecentFiles />   {/* use(recentFiles): the submenu opens when ready */}
  </Menu.Popup>
</Menu.Root>`}</CodeBlock>
      </BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'Light dismiss and Escape belong to the browser. Such a dismissal is a fact: the menu closes at once, and `onOpenChange(false)` is called with `reason: "dismiss"`. It animates with CSS only.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'A click on the Trigger opens the menu, but it is empty. The items appear at hydration, and `openChangeAction(true)` is called with `reason: "platform"`.'
        }
      >
        <p>
          The empty popup has your border, padding and shadow, so it looks broken on a slow page.
          This rule hides a menu that has no item yet:
        </p>
        <CodeBlock language="css">{`.menu:not(:has([role^="menuitem"])) { display: none; }`}</CodeBlock>
        <p>
          The menu then appears with its items when the page hydrates. <code>.menu</code> is the
          class of your Popup. The rule also works for the menus of a{" "}
          <a href="/components/menubar">Menubar</a>.
        </p>
        <p>
          The rule also hides a menu that has no items after hydration, for example because all of
          them are filtered out. Give such a menu an element that says so, or leave the rule out.
        </p>
      </BehaviourSection>

      <h3 id="styling">Styling</h3>
      <p>
        Style the popup with <code>:popover-open</code>. Style the items with{" "}
        <code>{'[role^="menuitem"]'}</code>, <code>:focus</code>,{" "}
        <code>{'[aria-disabled="true"]'}</code>, <code>[data-pending]</code> and{" "}
        <code>[data-checked]</code>.
      </p>
      <p>
        Two kinds of animation work together. A <code>transition</code> on the Popup animates the
        opens and the closes by a part, in every browser. CSS animates the dismissals, except in
        Firefox, which hides a popover instantly. Keep view transitions short, because the page
        receives no pointer events while one runs.
      </p>
      <CodeBlock>{`<Menu.Popup transition="menu-pop">`}</CodeBlock>
      <p>
        The string animates the opens and closes of this menu only. In CSS,{" "}
        <code>:active-view-transition-type(fsui-menu-open)</code> tells an open from a close. A map
        with <code>fsui-menu-open</code> would also play on the outer menu when a submenu opens, so
        use a string for menus with submenus.
      </p>
      <p>
        Keep the CSS exit next to <code>transition</code>, because it animates the dismissals. The
        two do not collide (
        <a href="/concepts/transitions#css-exit">A popup with a CSS exit and a view transition</a>).
      </p>
      <p>
        A check mark that you draw with <code>content</code> on <code>::before</code> or{" "}
        <code>::after</code> becomes part of the item's accessible name. A screen reader reads it
        out, and a test does not find the item by its label. Give the mark an empty alternative text
        after a slash. <code>aria-checked</code> already exposes the state:
      </p>
      <CodeBlock language="css">{`[role="menuitemradio"][data-checked]::before { content: "✓" / ""; }`}</CodeBlock>

      <h3 id="recipes">Recipes</h3>
      <h4 id="shortcuts">Keyboard shortcuts</h4>
      <p>
        The library does not bind keyboard shortcuts. The hint in the item is your own markup, and
        your own <code>keydown</code> listener runs the command:
      </p>
      <CodeBlock>{`<Menu.Item action={() => save()} label="Save" aria-keyshortcuts="Control+S">
  Save <kbd aria-hidden="true">Ctrl+S</kbd>
</Menu.Item>

useEffect(() => {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "s" && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault(); // not the browser's "Save page"
      void save(); // the same function; the item is not involved
    }
  };
  document.addEventListener("keydown", onKeyDown);
  return () => document.removeEventListener("keydown", onKeyDown);
}, []);`}</CodeBlock>
      <ul>
        <li>
          <strong>
            <code>{'aria-hidden="true"'}</code> on the hint
          </strong>{" "}
          keeps it out of the item's name. A screen reader then says "Save", not "Save Ctrl+S".
        </li>
        <li>
          <strong>
            <code>aria-keyshortcuts</code> on the item
          </strong>{" "}
          tells assistive technology about the shortcut. Its value is{" "}
          <a href="https://w3c.github.io/aria/#aria-keyshortcuts">
            modifier and key names joined with <code>+</code>
          </a>
          , with the modifiers first. Separate several shortcuts with spaces, as in{" "}
          <code>{'"Control+S Meta+S"'}</code>.
        </li>
        <li>
          <strong>
            <code>label</code> on the item
          </strong>{" "}
          keeps the hint out of the text that typeahead matches.
        </li>
        <li>
          <strong>The shortcut also works while the menu is open</strong>, because the menu ignores
          keys pressed with Ctrl, Alt or Meta.
        </li>
      </ul>

      <h4 id="close-after-work">Close the menu when the work has succeeded</h4>
      <p>
        A menu closes when the user has chosen. To keep it open until the work has succeeded, so
        that the user sees the result in the menu, keep the item open and close the menu from its
        action:
      </p>
      <CodeBlock>{`const [open, setOpen] = useState(false);
const opens = useRef(0);

<Menu.Root
  open={open}
  openChangeAction={(next) => {
    if (next) opens.current++;
    setOpen(next);
  }}
>
  <Menu.Trigger>Actions</Menu.Trigger>
  <Menu.Popup>
    <Menu.Item
      closeOnActivate={false}
      action={async () => {
        const thisOpen = opens.current;
        await archive(id);   // rejected: the menu stays open
        // Not if the user has closed the menu and opened it again.
        if (opens.current === thisOpen) setOpen(false);
      }}
    >
      {({ pending }) => (pending ? "Archiving…" : "Archive")}
    </Menu.Item>
  </Menu.Popup>
</Menu.Root>`}</CodeBlock>

      <h4 id="background-save">Save in the background, without a pending state</h4>
      <p>
        For a save whose progress you show yourself, such as "Move to", start the promise and return
        nothing (
        <a href="/concepts/action-props#await-only">
          Return the promise only when the UI must wait for it
        </a>
        ). The Trigger is then not pending:
      </p>
      <CodeBlock>{`<Menu.Item
  action={() => {
    void moveIssue(issue.id, "done").catch(() => {
      toast({ title: \`Could not move \${issue.id}\`, priority: "high" });
    });
  }}
>
  Move to Done
</Menu.Item>`}</CodeBlock>
      <ul>
        <li>
          <strong>You show the progress and the failure.</strong> The library does not know about
          the promise, so there is no <code>data-pending</code>, no rollback and no error report.
          Mark the content that is being saved with your own attribute, and report a failure
          yourself, as the <code>.catch</code> above does with a{" "}
          <a href="/components/toast">toast</a>.
        </li>
        <li>
          <strong>You may have to move the focus.</strong> When the menu closes, the focus returns
          to the Trigger. If the item moves or removes the Trigger, the focus ends on{" "}
          <code>{"<body>"}</code>. Focus the content in its new place when the change has rendered,
          but only if the focus is on <code>{"<body>"}</code> or inside that content. The save may
          finish late, when the user is already typing somewhere else.
        </li>
        <li>
          <strong>The result may move other content</strong> while the user types: see{" "}
          <a href="/concepts/transitions#background-updates">
            Background updates while the user types
          </a>
          .
        </li>
      </ul>

      <h4 id="radio-command">A radio submenu that is a command</h4>
      <p>
        Radio items keep the menu open by default, which suits view options. When the choice is the
        whole task, as in "Move to" a project, pass <code>closeOnActivate</code> on each{" "}
        <code>RadioItem</code>. If the submenu shows no current choice, use plain{" "}
        <code>Menu.Item</code>s, which close the menu by default.
      </p>
      <CodeBlock>{`<Menu.Root>
  <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
  <Menu.Popup>
    {/* moveIssue: a Server Function that saves and refreshes issue.project */}
    <Menu.RadioGroup value={issue.project} valueChangeAction={(next) => moveIssue(issue.id, next)}>
      {projects.map((project) => (
        <Menu.RadioItem key={project.id} value={project.id} closeOnActivate>
          {project.name}
        </Menu.RadioItem>
      ))}
    </Menu.RadioGroup>
  </Menu.Popup>
</Menu.Root>`}</CodeBlock>

      <h4 id="open-from-item">Open a dialog or navigate from an item</h4>
      <p>
        To open a dialog, set its state in the <code>action</code> of the item. For an item that
        navigates, render the router's link, without an <code>action</code>:
      </p>
      <CodeBlock>{`<Menu.Item action={() => setConfirming(true)}>Delete…</Menu.Item>

// A router's link: the link's own click navigates.
<Menu.Item render={<Link to="/settings" />}>Settings</Menu.Item>`}</CodeBlock>
      <p>
        The focus returns to the Trigger when the menu closes, so it also returns there when the
        dialog closes. If the action also awaits work, the dialog opens when that work is done.
      </p>
      <p>
        A router that navigates in a transition waits for a pending save. React Router 8 does this
        unless it has <code>{"useTransitions={false}"}</code> (
        <a href="/concepts/react-router#use-transitions">React Router</a>).
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <code>experimental_focusGroup</code> has an effect in Chromium only. The behaviour is the
          same in every browser.
        </li>
        <li>
          In Safari, a nested popover with position fallbacks can hang (WebKit bug 302008). If a
          submenu does this, give its Popup <code>{"side={null}"}</code> and place it in CSS.
        </li>
        <li>
          For a row of menus with arrow keys between them, wrap the <code>Menu.Root</code>s in a{" "}
          <a href="/components/menubar">Menubar</a>.
        </li>
      </ul>
    </DocPage>
  );
}
