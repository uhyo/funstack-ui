import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ToolbarEditor } from "../examples/ToolbarEditor.js";
import { ToolbarVertical } from "../examples/ToolbarVertical.js";
import { functionProps, renderProp, stylingProps } from "./shared-props.js";

export function ToolbarPage() {
  return (
    <DocPage
      title="Toolbar"
      description="A WAI-ARIA toolbar with one Tab stop and arrow keys over any focusable children: toggles, menu buttons, links, inputs. No wrapper parts."
    >
      <p className="page-intro">
        A Toolbar groups controls into one Tab stop, with arrow keys between them. It follows the
        WAI-ARIA Toolbar pattern.
      </p>
      <p>
        You need no wrappers for the controls. The Toolbar finds every focusable element inside it:
        a <a href="/components/button">Button</a>, a <a href="/components/toggle">Toggle</a>, a{" "}
        <a href="/components/toggle-group">ToggleGroup</a>, a{" "}
        <a href="/components/menu">Menu.Trigger</a>, a plain <code>{"<button>"}</code>, a link or an
        input. A disabled button of the library stays focusable inside a Toolbar.
      </p>

      <Example file="ToolbarEditor.tsx" css="toolbar.css">
        <ToolbarEditor />
      </Example>
      <p>
        Press Tab to enter on the control that you used last, or on Bold the first time. ArrowLeft
        and ArrowRight move through every control. ArrowDown on Insert opens the menu. Copy is
        disabled, but you can still focus it. In the input, the arrow keys move the caret, and Tab
        leaves the toolbar.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Button } from "@funstack/ui/button";
import { Toolbar } from "@funstack/ui/toolbar";

<Toolbar.Root aria-label="Formatting">
  <Button action={cut}>Cut</Button>
  <Toolbar.Separator />
  <ToggleGroup.Root aria-label="Text style">…</ToggleGroup.Root>
  <Menu.Root>…</Menu.Root>
</Toolbar.Root>`}</CodeBlock>
      <Table
        head={["Part", "Element", "Role"]}
        rows={[
          [
            "`Toolbar.Root`",
            '`<div role="toolbar" aria-orientation>`',
            "Finds its items in the DOM and moves focus between them.",
          ],
          [
            "`Toolbar.Separator`",
            '`<hr role="separator" aria-orientation>`',
            "A divider, perpendicular to the toolbar. Not focusable.",
          ],
        ]}
      />
      <p>
        There are no <code>Toolbar.Link</code>, <code>Toolbar.Group</code> or{" "}
        <code>Toolbar.ToggleGroup</code> parts. Put the element itself in the toolbar.
      </p>
      <p>
        Do not pass a <code>tabIndex</code> to an item, because the toolbar sets it. The exception
        is <code>{"tabIndex={-1}"}</code>, which keeps an element out of the sequence.
      </p>

      <h3 id="props">Props</h3>
      <h4>Toolbar.Root</h4>
      <PropsTable
        rows={[
          {
            name: "orientation",
            type: '"horizontal" | "vertical"',
            default: '"horizontal"',
            description: "Which arrow keys move the focus. Also rendered as `aria-orientation`.",
          },
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description: "The arrow keys wrap from the last item to the first, and back.",
          },
          {
            name: "experimental_focusGroup",
            type: "boolean",
            default: "false",
            description: (
              <>
                Renders <code>focusgroup="toolbar inline|block wrap|nowrap"</code>; where the
                browser implements it (Chromium 150+), the browser owns the single Tab stop (with
                memory of the last focused item), the arrows, Home and End, and the library writes
                no <code>tabindex</code>. See{" "}
                <a href="/concepts/experimental">Experimental features</a>.
              </>
            ),
          },
          ...functionProps("ToolbarRootState"),
          renderProp("div", "ToolbarRootState"),
        ]}
      />
      <PartFacts
        state={"`ToolbarRootState` is `{ orientation }`."}
        owned={
          "`role`, `aria-orientation`, `data-orientation`, `onKeyDown`, `onFocus`, `onBlur`, `onPointerDown`, `focusgroup`, and the `tabindex` of its items."
        }
        note={
          "There is no `disabled`. Disable the items, or wrap the toolbar in a `<fieldset disabled>`."
        }
      />

      <h4>Toolbar.Separator</h4>
      <PropsTable
        rows={[...stylingProps("ToolbarSeparatorState"), renderProp("hr", "ToolbarSeparatorState")]}
      />
      <PartFacts
        state={
          '`ToolbarSeparatorState` is `{ orientation }`, the orientation of the line. It is `"vertical"` in a horizontal toolbar.'
        }
        owned={"`role`, `aria-orientation`, `data-orientation`."}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-orientation`", "Root", "The toolbar's orientation."],
          ["`data-orientation`", "Separator", "The separator's own (perpendicular) orientation."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "ArrowRight / ArrowLeft",
            "item, horizontal toolbar",
            "Next or previous item. Swapped under `direction: rtl`, and wraps with `loop`.",
          ],
          [
            "ArrowDown / ArrowUp",
            "item, vertical toolbar",
            "Next / previous item; wraps if `loop`.",
          ],
          ["Home / End", "item", "First / last item."],
          [
            "Any of these with Alt, Ctrl or Meta, or already default-prevented",
            "item",
            "Not handled: the key is the browser's.",
          ],
          [
            "Any arrow key / Home / End",
            "a native radio",
            "Checks the next or previous radio of its group. The focus does not leave the group.",
          ],
          [
            "Tab / Shift+Tab",
            "a native radio",
            "Moves to the checked radio of the group, or else to the next or previous item of the toolbar.",
          ],
          [
            "Any arrow key / Home / End",
            "a text-entry item",
            "Not handled: the item keeps its caret.",
          ],
          [
            "Tab / Shift+Tab",
            "a text-entry item",
            "Moves to the next or previous item of the toolbar. After the last one, leaves the toolbar.",
          ],
          [
            "Tab / Shift+Tab",
            "any other item",
            "Leaves the toolbar; re-entry lands on the last focused item.",
          ],
          [
            "Enter / Space",
            "`Button`",
            'Runs the `action`, unless the button is disabled, or pending with `whilePending="ignore"`.',
          ],
          [
            "A key the item handled itself",
            "item",
            "Not handled by the toolbar. For example, ArrowDown on a `Menu.Trigger` opens its menu.",
          ],
        ]}
      />
      <p>
        The keys reach an <code>aria-disabled</code> control, but skip a natively{" "}
        <code>disabled</code> one. The items of a menu inside the toolbar are not items of the
        toolbar.
      </p>

      <h4 id="disabled-items">Disabled controls</h4>
      <p>
        Inside a toolbar, a disabled button of the library stays focusable, so that a screen reader
        user can still find it. It has <code>{'aria-disabled="true"'}</code> instead of the native{" "}
        <code>disabled</code>, and a click, Enter and Space do nothing.
      </p>
      <Table
        head={["Part", "Disabled inside a Toolbar", "Disabled outside one"]}
        rows={[
          ["`Button`", '`aria-disabled="true"`, in the sequence', "native `disabled`"],
          ["`Toggle`", '`aria-disabled="true"`, in the sequence', "native `disabled`"],
          [
            "`ToggleGroup.Item` (own `disabled` or the group's)",
            '`aria-disabled="true"`, in the sequence',
            "native `disabled`, skipped by the group's arrows",
          ],
          [
            "`Menu.Trigger`, `Popover.Trigger`, `Dialog.Trigger`, `AlertDialog.Trigger`, `Drawer.Trigger`",
            '`aria-disabled="true"`, in the sequence',
            "native `disabled`",
          ],
          [
            "Your own `<button disabled>`",
            "native `disabled`, skipped (your choice)",
            "native `disabled`",
          ],
        ]}
      />
      <p>
        Style a disabled control inside a toolbar with <code>[data-disabled]</code>, not{" "}
        <code>:disabled</code>.
      </p>

      <h4>A ToggleGroup inside a Toolbar</h4>
      <p>
        The Items of the group join the sequence of the toolbar. The group's own{" "}
        <code>orientation</code>, <code>loop</code> and <code>experimental_focusGroup</code> are
        then ignored, and log a warning in development. The group keeps its role, its name and its
        pending state.
      </p>

      <h4>A Menu.Trigger inside a Toolbar</h4>
      <Table
        head={[
          "Context",
          "Opens with the first item",
          "Opens with the last item",
          "Left to the Toolbar",
        ]}
        rows={[
          ["Horizontal Toolbar", "ArrowDown", "ArrowUp", "ArrowLeft / ArrowRight"],
          [
            "Vertical Toolbar",
            "ArrowRight (ArrowLeft under `direction: rtl`)",
            "–",
            "ArrowDown / ArrowUp",
          ],
        ]}
      />

      <Callout title="Label the toolbar">
        <p>
          A toolbar must have a name. Pass <code>aria-label</code> or <code>aria-labelledby</code>.
          Name each ToggleGroup inside it too.
        </p>
      </Callout>
      <Callout title="One text-entry control, last">
        <p>
          A text field, a <code>{"<select>"}</code> or a slider keeps its arrow keys, Home and End.
          The user leaves it with Tab or Shift+Tab, which move to the next or previous item of the
          toolbar. The APG recommends at most one such control in a toolbar, in the last place.
        </p>
      </Callout>
      <Callout title="Radios inside a toolbar trap the arrow keys">
        <p>
          Native radios with the same <code>name</code>, and therefore also a{" "}
          <a href="/components/radio-group">RadioGroup</a>, are one item of the toolbar. When the
          focus is on a radio, the arrow keys check the next radio and never leave the group. The
          user leaves it with Tab or Shift+Tab.
        </p>
        <p>
          For one choice among several, such as the alignment of text, use a{" "}
          <a href="/components/toggle-group">ToggleGroup</a> with <code>exclusive</code> instead.
          The arrow keys then move through it like through the other items.
        </p>
      </Callout>

      <BehaviourSection
        id="transition-types"
        summary={"None. The Toolbar has no state of its own."}
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={"None of its own. The controls inside keep theirs."}
      />

      <BehaviourSection id="suspense" summary={"Nothing special. A Toolbar does not suspend."} />

      <BehaviourSection id="browser-owned-state" summary={"None."} />

      <BehaviourSection
        id="before-hydration"
        summary={
          "Every control is a Tab stop of its own and works as usual. After hydration, the toolbar is one Tab stop."
        }
      />

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.toolbar { display: flex; gap: .25rem; }
.toolbar[data-orientation="vertical"] { flex-direction: column; }
/* <hr> is a block; in a horizontal toolbar it is a vertical rule. */
.toolbar-separator { margin: 0; border: 0; background: var(--line); }
.toolbar-separator[data-orientation="vertical"] { inline-size: 1px; align-self: stretch; }
.toolbar-separator[data-orientation="horizontal"] { block-size: 1px; }
.toolbar-button[data-disabled] { opacity: .5; }
.toolbar-button[data-pending] { cursor: progress; }

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}`}</CodeBlock>
      <p>
        The <code>transition</code> of a <code>Button</code> runs a view transition when its action
        ends. Keep the block for reduced motion above in your stylesheet. The Toolbar has no
        transition types of its own.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4>Vertical toolbar</h4>
      <Example file="ToolbarVertical.tsx">
        <ToolbarVertical />
      </Example>
      <p>
        ArrowUp and ArrowDown move between the tools. A <code>Menu.Trigger</code> opens on
        ArrowRight, or on ArrowLeft under <code>direction: rtl</code>. Put its popup on that side
        with <code>{'side="inline-end"'}</code>.
      </p>
    </DocPage>
  );
}
