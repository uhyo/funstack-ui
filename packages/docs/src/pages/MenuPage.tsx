import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { MenuRowActions } from "../examples/MenuRowActions.js";
import { MenuSlowOpen } from "../examples/MenuSlowOpen.js";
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
      "Renders `aria-disabled=\"true\"` and `data-disabled`, never the native attribute: a disabled item stays focusable (the APG) and is reached by the arrow keys and typeahead, but never activates. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
  },
  {
    name: "label",
    type: "string",
    description:
      "Text that typeahead matches when the item's text content is not representative (an icon). Rendered as `data-fsui-typeahead`, the library's internal marker: do not select on it.",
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
        The WAI-ARIA menu button. There is no native menu element, so the platform gives the popover
        half (<code>popover="auto"</code>: the top layer, light dismiss, Escape, nesting for
        submenus, placement next to the trigger, focus return) and the library gives the menu half:
        the current item, arrow keys, Home and End, typeahead, submenu keys and closing the menu
        when focus leaves it. And the asynchronous half: an item's <code>action</code> runs in a
        transition with <code>data-pending</code> on the item, and the menu closes in the commit
        that ends it, so a slow Server Function behind "Archive" shows its progress where the user
        clicked and the menu leaves with a view transition in every engine.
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
            Always <a href="/concepts/browser-owned-state#js-free-mode">library mode</a>.
          </strong>{" "}
          A menu cannot follow the APG without JavaScript, so there is no JS-free mode. The Trigger
          still renders <code>popovertarget</code>: a click before hydration opens the (still empty)
          menu natively and the items fill in on hydration (<code>reason: "platform"</code>).
        </li>
        <li>
          <strong>Items are buttons</strong> with explicit roles, <code>tabindex="-1"</code> and{" "}
          <code>type="button"</code>. <code>render</code> can substitute a link (
          <code>{'render={<a href="/new" />}'}</code>): Enter clicks it, so it navigates and runs
          the item's action.
        </li>
        <li>
          <strong>A submenu is a nested Root</strong> whose trigger is a{" "}
          <code>Menu.SubmenuTrigger</code>, an item of the parent menu. Submenus are DOM descendants
          of their parent popup: nothing is portalled. In the{" "}
          <a href="/concepts/event-log#scope">event log</a> a submenu&apos;s entries equal its
          parent&apos;s; wrap the submenu&apos;s Root in{" "}
          <code>&lt;EventLogProvider id=&quot;…&quot;&gt;</code> to tell them apart.
        </li>
        <li>
          No Portal, Positioner, Arrow or Close part. A "Cancel" item is an <code>Item</code> with
          no <code>action</code>: activating it only closes. The Trigger names the menu (
          <code>aria-labelledby</code>).
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Items, actions and closing</h4>
      <p>
        Click, Enter or Space on an <code>Item</code> runs its <code>action</code> in the item's own
        transition. The menu <strong>stays open while the action runs</strong>, with{" "}
        <code>data-pending</code> on the item, and closes once it settles, through the top-level
        Root (<code>openChangeAction(false, {'{ reason: "activate" }'})</code>, then{" "}
        <code>hidePopover()</code> in the commit, with a view transition if the Popup has{" "}
        <code>transition</code>). A synchronous action closes in the same tick. A rejection leaves
        the menu open and reaches the nearest Error Boundary above the item; an action that shows
        its own message and calls{" "}
        <a href="/concepts/action-props#reject">
          <code>details.reject()</code>
        </a>{" "}
        leaves it open with no boundary (a CheckboxItem or RadioItem also rolls its check back). A
        second click, Enter or Space while the action is pending is ignored (and cancelled), and the
        item is <code>aria-disabled="true"</code> meanwhile: the first activation already ends in
        the menu's close. A <code>{"closeOnActivate={false}"}</code> item is different: nothing of
        the library's follows its action, so it runs every activation (a "Zoom in" item counts each
        press), with <code>data-pending</code> until the last run settles and no{" "}
        <code>aria-disabled</code>. <code>whilePending</code> overrides either default. A pending
        item is an ordinary item for navigation; only the open focus skips items with the{" "}
        <code>disabled</code> prop (<code>data-disabled</code>). For "close now, work in the
        background" do not return the promise: <code>{"action={() => { void archive(id); }}"}</code>
        .
      </p>
      <ul>
        <li>
          <code>closeOnActivate={"{false}"}</code> keeps the menu open (a "Refresh" item).
        </li>
        <li>
          An item that opens a dialog sets its state from a click handler, not from{" "}
          <code>action</code>: see{" "}
          <a href="#open-from-item">Open a dialog or navigate from an item</a>.
        </li>
        <li>
          A <a href="/components/button">Button</a> inside a <code>Menu.Popup</code> is not a menu
          item: no <code>role="menuitem"</code>, not in the arrow-key set, and it does not close the
          menu. Use <code>Menu.Item</code> for actions in a menu.
        </li>
        <li>
          Activating an item in a submenu closes the whole stack: the top-level Root gets{" "}
          <code>"activate"</code>, each submenu Root <code>"dismiss"</code>. The submenu disappears
          at once (it is hidden as a nested popover); the top-level menu animates.
        </li>
        <li>
          <strong>A menu closes its submenus.</strong> Whatever closes a menu (an item, the Trigger,
          a controlled <code>open={"{false}"}</code>, Tab, a click or right-click outside), each
          open submenu Root gets exactly one{" "}
          <code>onOpenChange(false, {'{ reason: "dismiss" }'})</code>, also when{" "}
          <code>transition</code> on the Popup hid the content first (its <code>details.event</code>{" "}
          is then <code>undefined</code>). A menu reopens at its first level, focus on its first
          item. Any other popup open inside a <code>Menu.Popup</code> follows the Popover rule (
          <a href="/components/popover#nested-popups">Popups inside a popup</a>).
        </li>
        <li>
          <strong>When what is around it hides.</strong> Focus in the menu holds it open, so it does
          not come back with its surroundings. When the Dialog, Drawer or Popover it is in closes (
          <code>keepMounted</code> or not), an Accordion or Collapsible panel around it closes, a
          tab switches away, a <code>&lt;Suspense&gt;</code> fallback is shown again over it or an{" "}
          <code>&lt;Activity&gt;</code> hides it, an open menu closes: its Root gets{" "}
          <code>onOpenChange(false, {'{ reason: "dismiss" }'})</code> once, each open submenu one
          too, and the menu is still closed when they come back. A controlled Root whose parent
          keeps <code>open</code> refuses the close and is shown again with them, without moving
          focus. The same holds for a <a href="/components/context-menu">context menu</a>, a{" "}
          <a href="/components/menubar">Menubar</a>&apos;s menus and a submenu (a boundary around
          the submenu alone closes only the submenu). See{" "}
          <a href="/components/popover#which-come-back">Which popups come back</a>.
        </li>
        <li>
          If the menu was dismissed and opened again while an action ran, that action's close is
          dropped: it belonged to the previous opening. A Root with no <code>openChangeAction</code>{" "}
          re-opens at once. A controlled Root, or one with an <code>openChangeAction</code>, does
          not show the re-open until that action settles: React holds transitions started while an
          async action is pending, so meanwhile the Trigger shows <code>data-open</code> and{" "}
          <code>data-pending</code> without a menu (it stays exposed as collapsed: no menu is
          shown). A slow Server Function behind an item makes this visible (Popover's{" "}
          <code>Close</code> behaves the same).
        </li>
        <li>
          Keyboard activation goes through the item's <code>click()</code>, so{" "}
          <code>details.event</code> is a <code>click</code> event for pointer and keyboard alike,
          and an item composed with another trigger (
          <code>{"<Dialog.Trigger render={<Menu.Item closeOnActivate={false} />}>"}</code>) runs its
          command.
        </li>
      </ul>

      <h4>Checkbox and radio items</h4>
      <Example file="MenuViewOptions.tsx" css="menu.css">
        <MenuViewOptions />
      </Example>
      <p>
        <code>CheckboxItem</code> and <code>RadioGroup</code> are{" "}
        <a href="/concepts/pending-and-optimistic#state-owner">state owners</a> like{" "}
        <a href="/components/checkbox">Checkbox</a> and{" "}
        <a href="/components/radio-group">RadioGroup</a>: <code>aria-checked</code> and{" "}
        <code>data-checked</code> flip at once, <code>data-pending</code> shows while the change
        action runs (on the item and on the <code>RadioGroup</code>), and a rejection rolls the
        check back. They <strong>keep the menu open</strong> by default (the APG's Space rule, and
        toggling several options is the point); <code>closeOnActivate</code> closes the menu after
        the change settles. Re-activating the selected radio item dispatches nothing; with{" "}
        <code>closeOnActivate</code> it still closes the menu.
      </p>
      <Callout title="Coming from Radix">
        <p>
          Radix closes the menu when a checkbox or radio item is selected, unless its{" "}
          <code>onSelect</code> calls <code>preventDefault()</code>. Here the default is the
          reverse: <code>closeOnActivate</code> is <code>false</code> for <code>CheckboxItem</code>{" "}
          and <code>RadioItem</code>. Pass <code>closeOnActivate</code> to close the menu after the
          change.
        </p>
      </Callout>
      <Callout kind="warning" title="Uncontrolled state lives with the items">
        <p>
          By default the items unmount when the menu closes, and uncontrolled checkbox and radio
          state goes with them. Control them (as above), or give the Popup <code>keepMounted</code>.
        </p>
      </Callout>

      <h4>Context menus</h4>
      <p>
        A <code>Menu.ContextTrigger</code> in the Root opens the same Popup at the pointer from a
        right-click, Shift+F10 or a touch long-press, next to (or instead of) the Trigger: see{" "}
        <a href="/components/context-menu">Context menu</a>. Two behaviours apply to every menu,
        context-opened or not: a right- or middle-click outside closes it at once (
        <code>"dismiss"</code>), as native menus do; Chromium's light dismiss alone would leave it
        open under the browser's own menu. And a wheel over the menu never scrolls the page under
        it: the library prevents it unless the menu itself can scroll that way (Ctrl+wheel and a
        trackpad pinch still zoom).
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
              "Controlled open state. undefined means uncontrolled. Pass `onOpenChange` too: the browser closes the menu without asking (development warns). A parent that keeps `true` after a dismissal gets the menu shown again at once, with focus left where the dismissal put it (no initial focus).",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            description: "Initial open state when uncontrolled. Shown after hydration.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, MenuOpenChangeDetails>",
            description: (
              <>
                Requests only. Awaited for <code>true</code> (the menu opens when it resolves and
                the items have rendered) and for the closes a part asks for (the Trigger, an item's
                activation, ArrowLeft in a submenu, the pointer leaving a hover-opened submenu); the
                menu stays shown until the action settles, with <code>data-pending</code> on the
                Trigger meanwhile. Never called for a dismissal (<code>onOpenChange</code>). Runs in
                the Root's transition; may be a Server Function. <code>details.reason</code>:{" "}
                <code>"activate"</code>, <code>"dismiss"</code> (the hover close of a submenu) or{" "}
                <code>"platform"</code> (found open on hydration; <code>event</code> is{" "}
                <code>undefined</code>). {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, MenuOpenChangeDetails>",
            description: (
              <>
                Facts only: the menu was closed without the library closing it on request. Always{" "}
                <code>false</code>. <code>details.reason</code>: <code>"dismiss"</code> (Escape, a
                click outside, Tab or focus leaving the menu, a right- or middle-click outside,
                another popover or a dialog opening, the parent menu closing a submenu, what is
                around the menu hiding, a scroll or a release outside under a{" "}
                <a href="/components/context-menu">context menu</a>, script) or{" "}
                <code>"activate"</code> (a{" "}
                <a href="/concepts/browser-owned-state#foreign-invoker">foreign invoker</a>, whose
                press does not move focus out of the menu). A Trigger rendered as another element,
                pressed while open, is a light dismiss: <code>"dismiss"</code>.{" "}
                <code>details.event</code> is the event that caused the close when the library hid
                the menu (the <code>focusout</code> of Tab or focus leaving, the{" "}
                <code>contextmenu</code> or middle-button <code>pointerdown</code> outside, the{" "}
                <code>scroll</code> or <code>pointerup</code> of a context menu), else the browser's{" "}
                <code>ToggleEvent</code> (Escape, a press outside that moves no focus, script; a
                submenu closed with its parent). Called synchronously in the browser&apos;s closing{" "}
                <code>beforetoggle</code> event, while the menu is still shown, outside any
                transition, and not awaited: nothing is pending and no view transition runs. A
                submenu reports before its menu; do not call <code>flushSync</code> in it. In
                controlled mode set state directly here (<code>onOpenChange={"{setOpen}"}</code>),
                never in <code>startTransition</code> or after an <code>await</code>; a parent that
                keeps <code>open</code> gets the menu shown again at once. Each submenu's Root has
                its own. May return a promise (a Server Function); a rejection or a throw goes to{" "}
                <code>reportError</code>. On a controlled Root with no <code>openChangeAction</code>
                , also a part&apos;s close (an item, the Trigger while open): the library performs
                it at once and calls this with <code>"activate"</code> (
                <a href="/concepts/action-props#urgent-open">nothing waits</a>). Also when what is
                around it hides (
                <a href="/components/popover#which-come-back">Which popups come back</a>): for a
                container the library closes, that call runs inside React&apos;s commit, where a{" "}
                <code>flushSync</code> makes React warn.
              </>
            ),
          },
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description: "ArrowDown / ArrowUp wrap from the last item to the first and back.",
          },
          {
            name: "delay",
            type: "number",
            default: "100",
            description:
              "Submenu only: milliseconds from hovering the SubmenuTrigger to the open. A development warning on a top-level Root.",
          },
          {
            name: "closeDelay",
            type: "number",
            default: "150",
            description:
              "Submenu only: milliseconds from the pointer leaving the SubmenuTrigger and the submenu to the close.",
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
          "`MenuRootState` is `{ open, pending, submenu, context }`; `open` is optimistic; `submenu` is true for a Root rendered inside a `Menu.Popup`; `context` is true while the open came from a [`Menu.ContextTrigger`](/components/context-menu)."
        }
        owned={"none: the Root renders no element (no `ref`, `className` or `style`)."}
      />

      <h4>
        <code>Menu.Trigger</code>
      </h4>
      <p>
        A <code>&lt;button popovertarget&gt;</code>: see{" "}
        <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a> for what that
        gives it, and for a Trigger rendered as another element. One per Root: it is the menu's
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
              "Native `disabled`. Owned, so a `render` element cannot re-enable it. With a link or component `render`, and inside a `Menubar` or a [`Toolbar.Root`](/components/toolbar), `aria-disabled=\"true\"` instead (the element stays focusable and, in a Toolbar, in the arrow-key sequence); a click, Enter and the arrow keys do not open. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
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
          "Use it in a top-level Root only. A primary-button press on it while the menu is open keeps focus on the current item; the click then closes the menu."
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
              "Placement through inline `position-area`, with `position-try-fallbacks` flipping it (a submenu flips inline only). `inline-start` / `inline-end` follow the popup's direction: a submenu opens on the right of its item in LTR and on the left in RTL, the side the arrow keys point to. `left` / `right` stay physical. `null` emits no inline placement and no `data-side` / `data-align`. Ignored for an open from a [Menu.ContextTrigger](/components/context-menu), which is placed at the pointer; there `null` opts out of the inline point placement too.",
          },
          {
            name: "align",
            type: '"start" | "center" | "end"',
            default: '"start"',
            description:
              "Alignment along the side. On a top / bottom side `start` / `end` are inline-relative (`start` lines up the inline-start edges: the left in LTR, the right in RTL); on the other sides the top / bottom edges.",
          },
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              'false: the items render only while open (items that suspend hold the open, with `data-pending` on the Trigger). true: they stay mounted in `<Activity mode="hidden">`; an item action that rejects while the menu is closed goes to `reportError`, not to an Error Boundary.',
          },
          {
            name: "experimental_focusGroup",
            type: "boolean",
            default: "false",
            description:
              'Renders `focusgroup="menu wrap|nowrap"`. Where the engine implements it (Chromium 150+), the browser moves focus for ArrowUp / ArrowDown / Home / End and items render no `tabindex`; elsewhere nothing changes. Typeahead, activation, submenu keys and Tab stay in JS.',
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the popup element; without it no boundary is rendered. A string animates this menu's own open and its library-driven closes (an item's activation, the Trigger, ArrowLeft, a hover close) and its own mount and unmount ([only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)), in all engines; nothing else (not another menu, not an unrelated transition, not content that changes inside). A submenu is its own menu: its open does not animate the parent's string, while a map keyed on `fsui-menu-open` on the parent plays when a submenu opens, so use the string on menus with submenus. A controlled `open` you change in your own transition needs a map keyed on `fsui-menu-open` / `fsui-menu-close` plus `addTransitionType` ([recipe](/concepts/transitions#controlled)). A type map is React's: it names every menu that has it and that a commit with its types reaches, and each plays the class; end it with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Dismissals animate with CSS only.  Keep it static: changing it remounts the popup. Any value, `\"none\"` included, makes a mount of the Popup while it is open, or a second reveal of a mounted Popup by `<Suspense>` or `<Activity>`, inside a transition run the page cross-fade; a plain open does not, and neither does the mount of a closed Popup: it renders its element one commit after its mount, before paint, so its `ref` is still empty in the mount effects of the component that renders it ([two-step mount](/concepts/transitions#closed-popups)). While a view transition runs, the popup's CSS transitions are cut for the library's own show or hide (a `@keyframes` animation is not, and a dismissal keeps its CSS exit).",
          },
          ...functionProps("MenuPopupState"),
          renderProp("div", "MenuPopupState"),
        ]}
      />
      <PartFacts
        state={
          "`MenuPopupState` is `{ open, side, align, submenu, context }`; `open` is committed; `submenu` (`data-submenu`) is true on a submenu's popup; `context` is true and `side` is `null` for an open from a `Menu.ContextTrigger`. While the menu is shown, `side` / `align` are where the browser placed it (a physical side, after any flip: a submenu reads `right` in LTR and `left` in RTL); otherwise your props."
        }
        owned={
          '`id`, `popover`, `role` (`"menu"`), `aria-labelledby` (the Trigger or SubmenuTrigger while one is mounted, token-merged with yours), `tabIndex` (`-1`), `focusgroup` (the token list with the flag, removed otherwise), `onKeyDown`, `onBlur`, `onMouseDown` (a press outside the items keeps focus on the current item), `onContextMenu` (no browser menu over this one), `data-side` / `data-align` (unless `side` is `null`), `data-context`, `data-submenu`, and for a context open the inline `--menu-point-x` / `--menu-point-y` / `--menu-point-gap`, the inline `top` and `left` (`right` in RTL) and the hoisted `@position-try` stylesheet. Your `onPointerEnter` and `onPointerLeave` pass through: the hover intent of a submenu listens with `addEventListener`.'
        }
        note={
          "A menu shown on the physical side you asked for costs no render for the placement; a logical side (every submenu, by default `inline-end`) costs one render on show and one on hide, since `data-side` turns physical while shown. Style it with `:popover-open`; it emits no `data-open`. Render a `<div>`, not a `<dialog>`."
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
              'Runs in the item\'s own transition (`data-pending` on the item); the menu closes when it settles. A second activation while it is pending is ignored, and the item is `aria-disabled="true"` meanwhile, unless `whilePending` is `"run"` (the default with `closeOnActivate={false}`). May be a Server Function (`details.event` is virtual). A rejection keeps the menu open and reaches the nearest Error Boundary above the item; `details.reject()` keeps it open with no boundary (a handled failure).',
          },
          ...itemRows("MenuItemState", "true", "Close the whole menu once `action` settles."),
          {
            name: "whilePending",
            type: '"run" | "ignore"',
            default: '"ignore", or "run" with closeOnActivate={false}',
            description:
              'What a click, Enter or Space does while this item\'s `action` is pending. `"ignore"`: nothing (the event is cancelled, `aria-disabled="true"` meanwhile). `"run"`: the action runs again (`data-pending` until every run has settled, no `aria-disabled`); a closing item closes the menu once the last run has settled, and only if the latest run resolved: a rejection keeps the menu open in both modes. No effect without `action`: the item then shows `data-pending` while the menu\'s close waits, never `aria-disabled`. See [A second click while pending](/concepts/pending-and-optimistic#second-click).',
          },
        ]}
      />
      <PartFacts
        state={"`MenuItemState` is `{ pending, disabled }`."}
        owned={
          '`type` (on a `<button>`), `role`, `tabIndex`, `disabled` (always absent), `aria-disabled` (the `disabled` prop, or while pending with `whilePending="ignore"`), `onClick`, `onKeyDown`, `onPointerMove`, `data-pending`, `data-disabled`, `data-fsui-typeahead`.'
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
            description: "Controlled checked state. undefined means uncontrolled.",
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
              'Awaited in the item\'s transition; `aria-checked` flips at once and rolls back on rejection. `details.reason` is `"activate"`. May be a Server Function. ' +
              ACTION_WAITS,
          },
          ...itemRows(
            "MenuCheckboxItemState",
            "false",
            "Close the whole menu once the change settles.",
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
              "Controlled value; null selects nothing, undefined means uncontrolled. `V` is the item value type: a declared union you pass is kept, a literal is `string` ([Typed values](/concepts/action-props#typed-values)).",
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
              "Receives the chosen item's value, awaited in the group's transition. `details.reason` is `\"activate\"`. May be a Server Function. " +
              ACTION_WAITS,
          },
          ...functionProps("MenuRadioGroupState", "The RadioItems and a GroupLabel."),
          renderProp("div", "MenuRadioGroupState"),
        ]}
      />
      <PartFacts
        state={"`MenuRadioGroupState` is `{ value, pending }`."}
        owned={
          '`role` (`"group"`), `aria-labelledby` (token-merged: the `GroupLabel` inside it, while one is mounted), `data-pending`.'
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
              "Required. The value this item selects. `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
          },
          ...itemRows(
            "MenuRadioItemState",
            "false",
            "Close the whole menu once the change settles (also when the item was already selected).",
          ),
        ]}
      />
      <PartFacts
        state={
          "`MenuRadioItemState` is `{ value, checked, pending, disabled }`; `value` is the item's own `value` prop; `pending` is true on the item being selected."
        }
        owned={
          'those of `Menu.Item`, plus `role` (`"menuitemradio"`), `aria-checked`, `data-checked`, and `value` (not rendered: a menu item is not a form control).'
        }
        note={"A `RadioItem` outside a `RadioGroup` throws."}
      />

      <h4>
        <code>Menu.Group</code>, <code>Menu.GroupLabel</code>, <code>Menu.Separator</code>
      </h4>
      <p>
        <code>Group</code> is a <code>{'<div role="group">'}</code> labelled by its{" "}
        <code>GroupLabel</code> (a <code>&lt;div&gt;</code> with the owned <code>id</code>), which
        also names a <code>RadioGroup</code>. <code>Separator</code> is an{" "}
        <code>{'<hr role="separator">'}</code>: it owns <code>role</code>, so a <code>render</code>{" "}
        element of another tag is a separator too. All take <code>className</code>,{" "}
        <code>style</code>, <code>render</code> and (except <code>Separator</code>){" "}
        <code>children</code>; they have no state.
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
              "`aria-disabled`: focusable, never opens. Not the native attribute (it is an item). A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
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
          "the Trigger's (`type`, `id`, `popoverTarget` (only on an invoker: not while disabled), `aria-haspopup`, `aria-expanded` (only when it is no invoker, so also while disabled), `data-open`, `data-pending`; owned and never written: `popoverTargetAction`, `commandfor`, `command`) and the item's (`role`, `tabIndex`, `disabled` (absent), `aria-disabled`, `data-disabled`, `data-fsui-typeahead`, `onClick`, `onKeyDown`, `onPointerMove`). Your `onPointerEnter` and `onPointerLeave` pass through: the hover intent listens with `addEventListener`."
        }
        note={
          "Both an item of the parent menu (roving `tabindex`, typeahead) and the Trigger of its Root; `data-pending` while items that suspend load. A disabled SubmenuTrigger stays focusable (`aria-disabled`), so it is no invoker while disabled and renders `aria-expanded` from the shown submenu. Use it in a submenu Root only."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-open`", "Trigger, SubmenuTrigger", "Optimistic open state of the Root."],
          [
            "`aria-expanded`",
            "Trigger, SubmenuTrigger, only when it is no [invoker](/concepts/browser-owned-state#popup-triggers): a link or other non-button element, a disabled component `render`, or a disabled SubmenuTrigger",
            "Whether the menu is shown (mirrored from its `toggle` event, not optimistic). A `<button>` has none: the browser exposes the state.",
          ],
          [
            "`data-open`",
            "ContextTrigger",
            "Optimistic open state of the Root (no `aria-expanded`: the region has no role).",
          ],
          [
            "`data-pending`",
            "Trigger, SubmenuTrigger, ContextTrigger",
            "An open or close of the Root is in flight (items that suspend hold the open).",
          ],
          [
            "`data-pending`",
            "Item, CheckboxItem, RadioItem, RadioGroup",
            "The item's `action` or change action is in flight, then (a closing Item, with or without `action`) until the menu's close has committed; on the RadioGroup while a selection is.",
          ],
          [
            "`aria-disabled`",
            "Item, CheckboxItem, RadioItem, SubmenuTrigger",
            '`"true"` for the `disabled` prop (items are never natively disabled), and on an Item while its `action` is pending and it ignores a second activation (`whilePending="ignore"`, the default unless `closeOnActivate={false}`).',
          ],
          ["`data-disabled`", "Trigger, items, ContextTrigger", "The `disabled` prop."],
          [
            "`aria-checked`, `data-checked`",
            "CheckboxItem, RadioItem",
            "Optimistic checked state.",
          ],
          [
            "`data-fsui-typeahead`",
            "Item, CheckboxItem, RadioItem, SubmenuTrigger",
            "The `label` prop: the text typeahead matches. An internal marker (the `data-fsui-` prefix), not a styling hook.",
          ],
          ["`data-submenu`", "Popup", "The popup belongs to a submenu (`state.submenu`)."],
          [
            "`:popover-open`",
            "Popup",
            "The menu is shown. Browser-owned: the Popup emits no `data-open`.",
          ],
          [
            "`data-side`, `data-align`",
            "Popup",
            "While shown, where the browser placed the popup (after any flip); otherwise the requested placement. Absent for an open from a `Menu.ContextTrigger`.",
          ],
          [
            "`data-context`",
            "Popup",
            "The current open came from a `Menu.ContextTrigger` and is placed at a point (see [Context menu](/components/context-menu)).",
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
            "Opens with the first enabled item focused (ArrowDown on an open menu focuses it).",
          ],
          ["ArrowUp", "Trigger", "Opens with the last enabled item focused."],
          [
            "ArrowDown / ArrowUp",
            "item",
            "Next / previous item, disabled ones included; wraps if `loop`.",
          ],
          ["Home / End", "item", "First / last item."],
          [
            "A printable character",
            "item",
            "Typeahead: the next item starting with it; repeat to cycle; type a prefix within 500 ms.",
          ],
          [
            "Enter / Space",
            "item",
            "Activates it (Space is a character while typeahead is active).",
          ],
          [
            "ArrowRight",
            "SubmenuTrigger",
            "Opens the submenu with its first item focused (ArrowLeft under `direction: rtl`).",
          ],
          [
            "ArrowLeft",
            "item in a submenu",
            "Closes the submenu; focus returns to its SubmenuTrigger (ArrowRight under `direction: rtl`).",
          ],
          [
            "Escape",
            "anywhere",
            "Closes the innermost menu; focus returns to its Trigger or SubmenuTrigger (the library does it for a submenu).",
          ],
          [
            "Tab / Shift+Tab",
            "item",
            "Closes the whole menu at once and moves on (Shift+Tab lands on the Trigger).",
          ],
        ]}
      />
      <ul>
        <li>
          Under <code>direction: rtl</code> ArrowLeft opens and ArrowRight closes a submenu, and the
          submenu opens on the left of its item (the default <code>side="inline-end"</code>); the
          top-level menu's <code>align="start"</code> lines up the right edges. Both follow the
          popup's inherited direction through <code>self-*</code> <code>position-area</code>{" "}
          keywords, so an RTL container works as well as an RTL page. Firefox misplaces popups
          inside a direction island (<a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a>
          ; see <a href="/components/tooltip#browser-notes">Tooltip</a>).
        </li>
        <li>
          <strong>Focus is real DOM focus</strong> on items (no <code>aria-activedescendant</code>).
          Every open focuses the first item, pointer opens included (no focus ring then, through{" "}
          <code>{"focus({ focusVisible: false })"}</code>; Safari may still show a ring on the first
          item after a click); a submenu opened by hover keeps focus on its trigger.{" "}
          <strong>Moving the pointer over an item focuses it</strong>, so keyboard and pointer
          always agree on the current item: style <code>:focus</code> as the hover state. A press on
          the menu's own space (padding, a <code>Separator</code>, a <code>GroupLabel</code>) keeps
          focus on the current item, so the arrow keys keep working. So does a press on a{" "}
          <code>&lt;button&gt;</code> Trigger while the menu is open: the click then closes it like
          an item's activation, on every browser (a Trigger rendered as another element is
          light-dismissed first: see{" "}
          <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a>).
        </li>
        <li>
          <strong>Hover intent</strong> for submenus: the submenu opens <code>delay</code> ms (100)
          after the pointer enters its trigger and closes <code>closeDelay</code> ms (150) after the
          pointer leaves both, unless keyboard focus is inside it. Touch never opens on hover.{" "}
          <code>details.event</code> is the <code>pointerenter</code> on the trigger for the open (
          <code>"activate"</code>) and the <code>pointerleave</code> that started the close delay
          for the close (<code>"dismiss"</code>).
        </li>
        <li>
          <strong>Tab closes immediately</strong>, without asking <code>openChangeAction</code>: a
          menu must not linger once focus has moved on. It is a fact, reported to{" "}
          <code>onOpenChange</code> as <code>"dismiss"</code>, with the <code>focusout</code> as{" "}
          <code>details.event</code>.
        </li>
        <li>
          <strong>ARIA:</strong> the Trigger and SubmenuTrigger have{" "}
          <code>aria-haspopup="menu"</code>; as invokers, the browser exposes their expanded state (
          <a href="/concepts/browser-owned-state#popup-triggers">Triggers of a popup</a>); the Popup{" "}
          <code>role="menu"</code> and <code>aria-labelledby</code> pointing at its trigger; items
          their roles and <code>aria-checked</code> / <code>aria-disabled</code>.
        </li>
      </ul>

      <h4>Inside a Toolbar</h4>
      <p>
        A <code>Menu.Trigger</code> inside a <a href="/components/toolbar">Toolbar</a> opens on the
        arrow key perpendicular to the toolbar's, leaving the toolbar's own arrows to it. Enter and
        Space open it in every case. In a vertical toolbar, put the popup beside it on the
        inline-end side: <code>side="inline-end"</code> (the right in LTR, the left under{" "}
        <code>direction: rtl</code>).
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
          "Opens and closes: `fsui-menu` plus `fsui-menu-open` or `fsui-menu-close` (a submenu's too). A CheckboxItem: `fsui-menu` plus `fsui-menu-check` or `fsui-menu-uncheck`. A RadioGroup: `fsui-menu` plus `fsui-menu-select`. These types are public API: key a `transition` map on them, and add them with `addTransitionType` for a controlled change ([Transitions](/concepts/transitions#controlled)). A string `transition` is keyed on an internal per-instance type instead, which this component's own dispatch adds."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The Trigger's `data-open` and CheckboxItem and RadioItem `data-checked` are optimistic; the state the browser exposes on the Trigger follows the shown menu. Items render from the committed open state. An Item is a [pure trigger](/concepts/pending-and-optimistic#pure-trigger): `data-pending` while its action runs and until the menu's close it asked for has committed (also without `action`, then never `aria-disabled`); a second activation is ignored, or with `closeOnActivate={false}` runs again (`whilePending`)."
        }
      >
        <h4 id="slow-open-change-action">
          A slow <code>openChangeAction</code>
        </h4>
        <p>
          A submenu's <code>Menu.Root</code> has its own <code>openChangeAction</code> and{" "}
          <code>onOpenChange</code>. Here both actions take 2 seconds, like a server call, and the
          handlers log the dismissals. Each trigger is exposed as expanded exactly while its menu is
          shown:
        </p>
        <Example file="MenuSlowOpen.tsx" css="menu.css">
          <MenuSlowOpen />
        </Example>
        <ul>
          <li>
            Open the menu (click, Enter) or the "Sort by" submenu (hover, ArrowRight): the trigger
            gets <code>data-open</code> and <code>data-pending</code> at once and stays collapsed;
            the menu is shown, focus moves into it and the trigger is expanded when the action
            settles.
          </li>
          <li>
            Choose an item, or click the Trigger again: the menu stays shown and the Trigger
            expanded until the close's action settles.
          </li>
          <li>
            Escape or a click outside: a fact. The menu hides and the Trigger is collapsed at once;
            nothing is pending and the slow action is not called; <code>onOpenChange</code> is (each
            open submenu's too, when the whole stack closes).
          </li>
        </ul>
        <p>
          The readout under the example is plain text, not a live region, so it does not interrupt a
          screen reader.
        </p>
        <p>
          An open of a Root that is controlled or has an <code>openChangeAction</code>, as here,
          also waits for any other action pending in the app: the Trigger shows{" "}
          <code>data-open</code> and <code>data-pending</code>, and the menu is shown when that
          action settles. An uncontrolled Root with no <code>openChangeAction</code> opens at once.
          See{" "}
          <a href="/concepts/action-props#pending-actions-hold-transitions">
            Pending actions hold other transitions
          </a>
          .
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "Items that suspend hold the open: the menu (or submenu) stays closed with `data-pending` on its Trigger, then opens once, complete, with the first item focused."
        }
      >
        <p>
          The items render from committed state, so a submenu read with <code>use()</code>:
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
          'The popup is a `popover="auto"`: the top layer, light dismiss and Escape are the browser\'s. A dismissal closes the menu at once, a fact: `onOpenChange(false)` is called with `reason: "dismiss"`, nothing is pending, and it animates with CSS only.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The Trigger carries `popovertarget`: a click before hydration opens the (still empty) menu natively, and the items fill in on hydration (`reason: "platform"`).'
        }
      >
        <p>
          The empty popup still has your border, padding and shadow, so on a slow page it looks
          broken. Hide a menu popup that has no item yet:
        </p>
        <CodeBlock language="css">{`.menu:not(:has([role^="menuitem"])) { display: none; }`}</CodeBlock>
        <p>
          The menu is still open, only not drawn: it appears with its items when the page hydrates,
          and a click outside or Escape closes it before that. The rule cannot tell hydration apart:
          after hydration it also hides an open menu that renders no item (all of them filtered out,
          say), so give such a menu an empty-state element of its own or leave the rule out.{" "}
          <code>.menu</code> is your Popup&apos;s class; the same rule covers the menus of a{" "}
          <a href="/components/menubar">Menubar</a>.
        </p>
      </BehaviourSection>

      <h3 id="styling">Styling</h3>
      <p>
        Style the popup with <code>:popover-open</code> and the items with{" "}
        <code>[role^="menuitem"]</code>, <code>:focus</code>, <code>[aria-disabled="true"]</code>,{" "}
        <code>[data-pending]</code> and <code>[data-checked]</code>. Dismissals animate with CSS (
        <code>@starting-style</code> and <code>transition-behavior: allow-discrete</code>; Firefox
        hides a popover instantly). Library-driven opens and closes animate with{" "}
        <code>transition</code> on the Popup in every engine, transition types{" "}
        <code>fsui-menu</code> plus <code>fsui-menu-open</code> or <code>fsui-menu-close</code>.
        Keep them short: the page takes no pointer events during a view transition.
      </p>
      <CodeBlock>{`<Menu.Popup transition="menu-pop">`}</CodeBlock>
      <p>
        The string animates this menu&apos;s own opens and closes; a submenu is a menu of its own,
        so its open does not animate the parent. Tell the open from the close in CSS with{" "}
        <code>:active-view-transition-type(fsui-menu-open)</code>. A map keyed on{" "}
        <code>fsui-menu-open</code> instead names every menu that has it in every menu&apos;s open,
        a submenu&apos;s included, and the parent plays its class when a submenu opens.
      </p>
      <p>
        Keep the CSS exit next to <code>transition</code>: it animates the dismissals. The library
        turns the popup&apos;s CSS transitions off for the moment of its own show and hide while a
        view transition runs, so its show or hide never runs a CSS transition and you need no extra
        rule (
        <a href="/concepts/transitions#css-exit">A popup with a CSS exit and a view transition</a>).
      </p>
      <p>
        Text generated with <code>content</code> on <code>::before</code> or <code>::after</code> is
        part of the item&apos;s accessible name. A check mark drawn that way is read out by a screen
        reader, and a test that looks for the radio item named exactly &quot;Serif&quot; does not
        find it. Give a decorative mark empty alternative text after a slash;{" "}
        <code>aria-checked</code> already exposes the state:
      </p>
      <CodeBlock language="css">{`[role="menuitemradio"][data-checked]::before { content: "✓" / ""; }`}</CodeBlock>

      <h3 id="recipes">Recipes</h3>
      <h4 id="shortcuts">Keyboard shortcuts</h4>
      <p>
        The library does not bind shortcuts: an item runs its action only when it is activated.
        Showing a shortcut in an item is markup, and running it is your own <code>keydown</code>{" "}
        listener.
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
          <code>aria-hidden="true"</code> on the hint keeps it out of the item's accessible name, so
          a screen reader says &quot;Save&quot;, not &quot;Save Ctrl+S&quot;.
        </li>
        <li>
          <code>aria-keyshortcuts</code> passes through to the item's element and exposes the
          shortcut instead. Its value is{" "}
          <a href="https://w3c.github.io/aria/#aria-keyshortcuts">
            modifier and key names joined with <code>+</code>
          </a>
          , modifiers first (<code>Control</code>, <code>Alt</code>, <code>Shift</code>,{" "}
          <code>Meta</code>); several shortcuts are separated by spaces (
          <code>"Control+S Meta+S"</code>).
        </li>
        <li>
          Typeahead matches an item's text content, which includes the hint. It matches a prefix, so
          typing &quot;s&quot; still finds Save, but <code>label</code> makes the matched text
          exactly the label.
        </li>
        <li>
          The menu leaves keys pressed with Ctrl, Alt or Meta alone, so your listener also receives
          the shortcut while the menu is open.
        </li>
      </ul>

      <h4 id="background-save">Close now, save in the background</h4>
      <p>
        An item whose action returns a promise keeps its menu open until the promise settles, with{" "}
        <code>data-pending</code> on the item (
        <a href="#how-it-works">Items, actions and closing</a>). That is right when the user should
        see the outcome in the menu, such as a Delete that can fail with a message. For a save the
        user does not need to wait for (a "Move to" item), start the promise and return nothing (
        <a href="/concepts/action-props#await-only">
          Return the promise only when the UI must wait for it
        </a>
        ). The menu then closes at once, also while another action is pending, unless the Root is
        controlled or has an <code>openChangeAction</code> (
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          Pending actions hold other transitions
        </a>
        ):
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
          The library never sees the promise: the item shows no <code>data-pending</code>, nothing
          rolls back, and a rejection reaches no Error Boundary. Show progress on the content being
          saved (an attribute of your own) and report a failure yourself, as the <code>.catch</code>{" "}
          above does with a <a href="/components/toast">toast</a>.
        </li>
        <li>
          An item that moves or removes the element focus returns to when the menu closes (a Trigger
          inside the card it moves) leaves focus on <code>&lt;body&gt;</code>. Focus the content in
          its new place yourself once the change is committed, but only if focus is still on{" "}
          <code>&lt;body&gt;</code> or inside the moved content: the save can finish a second after
          the menu closed, when the user is typing somewhere else. The menu does not take focus back
          from an element outside it.
        </li>
        <li>
          If the save&apos;s result moves content while the user may be typing elsewhere, see{" "}
          <a href="/concepts/transitions#background-updates">
            Background updates while the user types
          </a>
          .
        </li>
      </ul>

      <h4 id="radio-command">A radio submenu that is a command</h4>
      <p>
        Radio items keep the menu open by default, which suits view options. When picking is the
        whole task, as in &quot;Move to&quot; a project, pass <code>closeOnActivate</code> on each{" "}
        <code>RadioItem</code>: the whole menu closes once the change settles. If the submenu shows
        no current choice, use plain <code>Menu.Item</code>s, which close by default.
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
        State you set in an item&apos;s <code>action</code> is a transition update, so it waits for
        every action pending in the app (
        <a href="/concepts/action-props#held-local-state">State that other UI reads at once</a>). An
        uncontrolled menu with no <code>openChangeAction</code> still closes at once, but a dialog
        opened from the action appears only when a save pending elsewhere has settled. For an item
        that opens something, set the state in a click handler on the item&apos;s{" "}
        <code>render</code> element instead, and give the item no <code>action</code>. For an item
        that navigates, render the router&apos;s link, with no <code>action</code> either:
      </p>
      <CodeBlock>{`// Urgent: the dialog opens while a save is pending elsewhere.
<Menu.Item render={<button onClick={() => setConfirming(true)} />}>Delete…</Menu.Item>

// A router's link: the link's own click navigates, outside any action.
<Menu.Item render={<Link to="/settings" />}>Settings</Menu.Item>`}</CodeBlock>
      <ul>
        <li>
          The element&apos;s handler runs before the item&apos;s own (
          <a href="/concepts/render">merge rules</a>). Keyboard activation is the element&apos;s
          click (<a href="#how-it-works">above</a>), so the handler runs for Enter and Space too.
          With no <code>action</code>, the item then closes the menu, and a Root that is
          uncontrolled with no <code>openChangeAction</code> closes in the same event.
        </li>
        <li>
          A <code>disabled</code> item runs no click handler: not the element&apos;s, not its own{" "}
          <code>action</code>, for a pointer, Enter and Space alike, and the click is cancelled (
          <a href="/concepts/render#unavailable">an unavailable part</a>). So{" "}
          <code>{"disabled={!canDelete}"}</code> is all a conditional item needs.
        </li>
        <li>
          The link takes the navigation out of the item&apos;s action, not out of the router&apos;s
          own transition. A router that renders the new route in a transition still waits for a
          pending save: React Router 8 does unless it has <code>{"useTransitions={false}"}</code> (
          <a href="/concepts/react-router#use-transitions">React Router</a>).
        </li>
        <li>
          Keep an <code>action</code> when the menu should stay open until the work is done, with{" "}
          <code>data-pending</code> on the item (
          <a href="#how-it-works">Items, actions and closing</a>).
        </li>
      </ul>
      <p>
        Measured with a 1.5 s save pending elsewhere: an AlertDialog opened from the item&apos;s{" "}
        <code>action</code> appeared after about 1.4 s, and from the click handler within 20 ms
        (Chromium and Firefox).
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <code>experimental_focusGroup</code> takes the native path in Chromium only; other engines
          keep the JS arrow keys (identical behaviour).
        </li>
        <li>
          Safari: a nested popover with <code>position-try-fallbacks</code> can hang (WebKit bug
          302008). If a submenu hits it, give its Popup <code>side={"{null}"}</code> and place it in
          CSS.
        </li>
        <li>
          A row of menus with arrow keys between them is a <a href="/components/menubar">Menubar</a>
          , around ordinary <code>Menu.Root</code>s.
        </li>
      </ul>
    </DocPage>
  );
}
