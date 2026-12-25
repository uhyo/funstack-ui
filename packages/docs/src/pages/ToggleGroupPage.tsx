import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ToggleGroupAlignment } from "../examples/ToggleGroupAlignment.js";
import { ToggleGroupStyles } from "../examples/ToggleGroupStyles.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function ToggleGroupPage() {
  return (
    <DocPage
      title="ToggleGroup"
      description="A set of aria-pressed toggle buttons sharing one value: several pressed, or at most one with exclusive. Optimistic, with pending state."
    >
      <p className="page-intro">
        A ToggleGroup is a set of toggle buttons that share one value. By default, any number of
        them can be pressed. With <code>exclusive</code>, at most one can. The group is one Tab
        stop, and arrow keys move between the Items. Each Item is a{" "}
        <code>{"<button aria-pressed>"}</code>, like a <a href="/components/toggle">Toggle</a>.
      </p>

      <Example file="ToggleGroupStyles.tsx" css="toggle-group.css">
        <ToggleGroupStyles />
      </Example>
      <p>
        Each Item changes at once when the user clicks it. The Item and the group carry{" "}
        <code>data-pending</code> until the save has settled. If the save fails, the Item changes
        back, and the error reaches the Error Boundary around the group.
      </p>
      <p>
        Name the group with <code>aria-label</code> or <code>aria-labelledby</code>, so that screen
        reader users know that the buttons belong together.
      </p>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { ToggleGroup } from "@funstack/ui/toggle-group";

<ToggleGroup.Root aria-label="Text style" defaultValue={["bold"]} valueChangeAction={save}>
  <ToggleGroup.Item value="bold">Bold</ToggleGroup.Item>
  <ToggleGroup.Item value="italic">Italic</ToggleGroup.Item>
</ToggleGroup.Root>`}</CodeBlock>
      <Table
        head={["Part", "Element", "Role"]}
        rows={[
          [
            "`ToggleGroup.Root`",
            '`<div role="group">`',
            "Owns the value, the transition and the roving focus.",
          ],
          [
            "`ToggleGroup.Item`",
            '`<button type="button" aria-pressed>`',
            "One toggle; its pressed state is the Root's.",
          ],
        ]}
      />

      <h3 id="how-it-works">How it works</h3>
      <h4>Exclusive mode</h4>
      <Example file="ToggleGroupAlignment.tsx">
        <ToggleGroupAlignment />
      </Example>
      <p>
        With <code>exclusive</code>, <code>value</code> is <code>string | null</code>. A press on
        the pressed Item releases it, and <code>next</code> is <code>null</code>. If one value must
        always be chosen, as in a view switcher, pass <code>{"deselectable={false}"}</code>. The
        press then does nothing.
      </p>
      <Callout title="When to use RadioGroup instead">
        <p>
          Use a <a href="/components/radio-group">RadioGroup</a> if the choice is a form value, must
          always have a value, or should be announced as one choice among several. You can style it
          to look the same. In a ToggleGroup, a screen reader announces separate buttons in both
          modes, and not "1 of 3".
        </p>
      </Callout>

      <h3 id="props">Props</h3>
      <h4>ToggleGroup.Root</h4>
      <p>
        The type of the props depends on <code>exclusive</code>. Without it, the value is a{" "}
        <code>string[]</code>. With it, the value is <code>string | null</code>, and{" "}
        <code>deselectable</code> is available. The mode is fixed when the group mounts. The types
        are <code>ToggleGroupRootMultipleProps</code> and <code>ToggleGroupRootExclusiveProps</code>
        , which share <code>ToggleGroupRootBaseProps</code>.
      </p>
      <PropsTable
        rows={[
          {
            name: "exclusive",
            type: "boolean",
            default: "false",
            description: "At most one Item pressed; `value` becomes `V | null`.",
          },
          {
            name: "value",
            type: "readonly V[] | (exclusive) V | null",
            description:
              "Controlled pressed values. `[]` / `null` presses nothing; `undefined` means uncontrolled. Order is not significant. `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
          },
          {
            name: "defaultValue",
            type: "readonly V[] | (exclusive) V | null",
            default: "[] / null",
            description: "Initial pressed values in uncontrolled mode.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V[] | (exclusive) V | null, ToggleGroupValueChangeDetails<V>>",
            description:
              'Runs inside the Root\'s transition on every change. `next` is a fresh array in document order (exclusive: the value or `null`); `details` is `{ reason, added, removed }` plus the virtual `event`; `reason` is always `"activate"` (a ToggleGroup has no platform path), and an exclusive switch lists the released Item in `removed`. Rejections roll the change back and reach the nearest Error Boundary. ' +
              ACTION_WAITS,
          },
          {
            name: "deselectable",
            type: "boolean",
            default: "true",
            description:
              "Exclusive only. `false`: pressing the pressed Item does nothing, so the action never receives `null`.",
          },
          {
            name: "orientation",
            type: '"horizontal" | "vertical"',
            default: '"horizontal"',
            description:
              "Axis of the arrow keys and `data-orientation`. Ignored inside a Toolbar (development warning).",
          },
          {
            name: "loop",
            type: "boolean",
            default: "true",
            description: "Arrows wrap from the last Item to the first. Ignored inside a Toolbar.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Disables every Item. See the Item's `disabled`.",
          },
          {
            name: "experimental_focusGroup",
            type: "boolean",
            default: "false",
            description: (
              <>
                Renders <code>focusgroup="toolbar … nomemory"</code> and{" "}
                <code>focusgroupstart</code> on the first pressed Item; where the browser implements
                it (Chromium 150+) the browser moves focus, and Tab enters on the pressed Item.
                Ignored inside a Toolbar, with a development warning: a nested focusgroup would add
                Tab stops. See <a href="/concepts/experimental">Experimental features</a>.
              </>
            ),
          },
          ...functionProps("ToggleGroupRootState"),
          renderProp("div", "ToggleGroupRootState"),
        ]}
      />
      <PartFacts
        state={
          "`ToggleGroupRootState` is `{ value, pending, disabled, orientation }`. `value` is the optimistic set. It is always an array in document order, also with `exclusive`."
        }
        owned={
          '`role` (`"group"`), `data-orientation`, `data-pending`, `data-disabled`, `focusgroup` (the token list standalone with the flag, removed otherwise); standalone (outside a Toolbar) also the roving-focus handlers `onKeyDown`, `onFocus`, `onBlur`, `onPointerDown`.'
        }
        note={"Every other `<div>` prop passes through."}
      />

      <h4>ToggleGroup.Item</h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "The value this Item presses. Unique within the group. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Never dispatches. By default, a `<button>` gets native `disabled`, and the arrow keys skip it. A link or a component `render`, and any Item inside a Toolbar, gets `aria-disabled="true"` instead, and the arrow keys still reach it. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps(
            "ToggleGroupItemState",
            "Rendered from optimistic state; must not suspend.",
          ),
          renderProp("button", "ToggleGroupItemState"),
        ]}
      />
      <PartFacts
        state={
          "`ToggleGroupItemState` is `{ value, pressed, pending, disabled, orientation }`; `value` is the Item's own `value` prop."
        }
        owned={
          '`aria-pressed`, `disabled`, `aria-disabled` (inside a Toolbar, or a link or component `render`), `onClick`, `tabIndex` (the roving focus writes it), `data-pressed`, `data-pending`, `data-disabled`, `data-orientation`, and `focusgroupstart` (on the first pressed Item while the Root renders `focusgroup`, removed otherwise). `type` defaults to `"button"`; a `render` element\'s own wins.'
        }
        note={
          "There is no `transition` prop, because everything that an Item renders is optimistic. Animate the press with CSS on `[data-pressed]`. To animate what changes when the action ends, wrap the content in your own `<ViewTransition>` with a map on the `fsui-toggle-group` types."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-orientation`",
            "Root, Item",
            "The effective orientation (the Toolbar's inside one).",
          ],
          ["`data-pending`", "Root", "An action dispatched through the group is in flight."],
          [
            "`data-pending`",
            "Item",
            "An action is running, and this Item's optimistic state differs from its committed one.",
          ],
          ["`data-pressed`", "Item", "Optimistically pressed (agrees with `aria-pressed`)."],
          ["`data-disabled`", "Root, Item", "Disabled (the Item's own or the Root's)."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "ArrowRight / ArrowLeft",
            "Item, horizontal group",
            "Next / previous enabled Item (swapped under `direction: rtl`); wraps if `loop`. Moves focus only, never presses.",
          ],
          [
            "ArrowDown / ArrowUp",
            "Item, vertical group",
            "Next / previous enabled Item; wraps if `loop`. Moves focus only, never presses.",
          ],
          ["Home / End", "Item", "First / last enabled Item. Moves focus only, never presses."],
          [
            "Any of these with Alt, Ctrl or Meta, or already default-prevented",
            "Item",
            "Not handled: the key is the browser's.",
          ],
          ["Enter / Space", "Item", "Toggles the focused Item (native button activation)."],
          [
            "Tab / Shift+Tab",
            "anywhere",
            "Enters on the first pressed enabled Item, else the first enabled one; leaves with the next press.",
          ],
        ]}
      />
      <ul>
        <li>
          The Root is a <code>{'role="group"'}</code>. It has no <code>aria-orientation</code>,
          which ARIA does not allow on a group.
        </li>
        <li>
          <code>aria-pressed</code> is always <code>"true"</code> or <code>"false"</code> and
          follows the optimistic state. Focus never changes it.
        </li>
        <li>
          The arrow keys skip an Item that is natively disabled, and reach one that is{" "}
          <code>aria-disabled</code>. See the Item's <code>disabled</code> prop.
        </li>
        <li>Before hydration, every Item is a Tab stop.</li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-toggle-group`, plus `fsui-toggle-group-press` and / or `fsui-toggle-group-release`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The Items show the optimistic set, in `aria-pressed` and `data-pressed`. `data-pending` is on the Root while an action runs, and on each Item whose state is changing."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={"No content region. Item content renders optimistic state and must not suspend."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={"None: the pressed set is library-owned."}
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The markup and ARIA are there, and every Item is a Tab stop. Pressing needs JavaScript."
        }
      />

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.group[data-pending] { cursor: progress; }
.item[data-pressed] { background: var(--accent); color: white; }
.item[data-pending]::after { content: ""; /* spinner */ }

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}`}</CodeBlock>
      <p>
        Animate a press with a CSS transition on <code>[data-pressed]</code>, because a{" "}
        <code>{"<ViewTransition>"}</code> does not animate{" "}
        <a href="/concepts/transitions#what-animates-when">optimistic state</a>.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4>Controlled, saved on the server</h4>
      <p>
        <code>next</code> is the whole set, and <code>details.added</code> and{" "}
        <code>details.removed</code> say what changed. If you update your state after an{" "}
        <code>await</code>, apply the difference with a functional update. Otherwise two saves that
        finish out of order can lose a change.
      </p>
      <CodeBlock>{`const [styles, setStyles] = useState<string[]>(doc.styles);

<ToggleGroup.Root
  aria-label="Text style"
  value={styles}
  valueChangeAction={async (_next, { added, removed }) => {
    await api.patchStyles(doc.id, { added, removed });
    startTransition(() =>
      setStyles((prev) => [
        ...prev.filter((v) => !removed.includes(v)),
        ...added.filter((v) => !prev.includes(v)),
      ]),
    );
  }}
>
  …
</ToggleGroup.Root>`}</CodeBlock>
      <p>
        A <code>valueChangeAction</code> that awaits a slow save holds every other transition in the
        app. If the UI need not wait, call <code>void save(next)</code> and return nothing: see{" "}
        <a href="/concepts/action-props#await-only">
          Return the promise only when the UI must wait for it
        </a>
        .
      </p>
    </DocPage>
  );
}
