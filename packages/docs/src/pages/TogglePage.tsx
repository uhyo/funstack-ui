import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
import { ToggleErrors } from "../examples/ToggleErrors.js";
import { ToggleFavorite } from "../examples/ToggleFavorite.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function TogglePage() {
  return (
    <DocPage
      title="Toggle"
      description="A two-state button with an async pressedChangeAction, optimistic aria-pressed and data-pending."
    >
      <p className="page-intro">
        A Toggle is a two-state button. It follows the toggle variant of the WAI-ARIA Button
        pattern. The pressed state changes at once when the user clicks, and the button carries{" "}
        <code>data-pending</code> while <code>pressedChangeAction</code> runs.
      </p>

      <Example file="ToggleFavorite.tsx" css="toggle.css">
        <ToggleFavorite />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Toggle } from "@funstack/ui/toggle";

<Toggle pressedChangeAction={setFavorite}>Favorite</Toggle>`}</CodeBlock>
      <p>
        One plain component, no parts. It renders{" "}
        <code>&lt;button type="button" aria-pressed&gt;</code>.
      </p>

      <h3 id="props">Props</h3>
      <PropsTable
        rows={[
          {
            name: "pressed",
            type: "boolean",
            description: "Controlled pressed state. undefined means uncontrolled.",
          },
          {
            name: "defaultPressed",
            type: "boolean",
            default: "false",
            description: "Initial pressed state in uncontrolled mode.",
          },
          {
            name: "pressedChangeAction",
            type: "ChangeAction<boolean, TogglePressedChangeDetails>",
            description: (
              <>
                Called with the next pressed state on every user-initiated change. Runs inside the
                Toggle's transition; may be sync or async. Rejections reach the nearest Error
                Boundary. <code>details</code> carries <code>reason</code>, always{" "}
                <code>"activate"</code> (a button has no platform path; every change details type
                has the field), and <code>event</code> (the native click event; keyboard activation
                also arrives as a click). {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Never dispatches, and a click runs no `onClick`. A `<button>` gets native `disabled`. A link or a component `render`, and any Toggle inside a Toolbar, gets `aria-disabled="true"` instead and stays focusable. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps("ToggleState", "Rendered from optimistic state; must not suspend."),
          renderProp("button", "ToggleState"),
        ]}
      />
      <PartFacts
        state={"`ToggleState` is `{ pressed, pending, disabled }`; `pressed` is optimistic."}
        owned={
          "`aria-pressed`, `disabled`, `aria-disabled` (inside a Toolbar, or a link or component `render`), `onClick`, `data-pressed`, `data-pending`, `data-disabled`."
        }
        note={
          'Every other `<button>` prop passes through. `type` defaults to `"button"`, and the `type` of a `render` element wins. There is no `transition` prop, because everything that a Toggle renders is optimistic. There is no `readOnly` either, because a button has no read-only state. Use `disabled` for a toggle that the user may not change.'
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-pressed`", "Toggle", "Optimistically pressed."],
          ["`aria-pressed`", "Toggle", '`"true"` or `"false"`, optimistic.'],
          ["`data-pending`", "Toggle", "`pressedChangeAction` is in flight."],
          [
            "`data-disabled`",
            "Toggle",
            "The `disabled` prop (also matches `:disabled`, except inside a Toolbar, where the button is `aria-disabled`).",
          ],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          ["Enter / Space / Click", "Toggles (native button activation)."],
          [
            "Tab",
            "Focusable unless disabled (inside a Toolbar a disabled Toggle stays focusable).",
          ],
        ]}
      />
      <ul>
        <li>
          <code>aria-pressed</code> is always <code>"true"</code> or <code>"false"</code>, never{" "}
          <code>"mixed"</code>, and follows the optimistic state.
        </li>
        <li>
          Keep the accessible name the same in both states. For example, change an icon and not the
          text.
        </li>
        <li>
          The button is not disabled while pending. A second click while pending reverses the first,
          and the latest click wins.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={"`fsui-toggle` plus `fsui-toggle-press` or `fsui-toggle-release`."}
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "`aria-pressed` and `data-pressed` follow the optimistic state. `data-pending` is on the Toggle while `pressedChangeAction` runs. Animate the pressed state with a CSS transition on `[data-pressed]`.\n\nThe Toggle has no `transition` prop. To animate what changes when the action ends, such as a spinner that turns back into an icon, wrap the content in your own `<ViewTransition>` with a map on the `fsui-toggle` types."
        }
      >
        <h4>What happens on a click</h4>
        <ol>
          <li>
            The user clicks. <code>aria-pressed</code> and <code>data-pressed</code> change at once,{" "}
            <code>data-pending</code> appears, and <code>pressedChangeAction(true, details)</code>{" "}
            runs.
          </li>
          <li>
            If the action resolves, <code>data-pending</code> goes away. An uncontrolled Toggle
            commits the value. A controlled one shows your <code>pressed</code>.
          </li>
          <li>
            If it rejects, the pressed state rolls back and the error reaches the nearest Error
            Boundary.
          </li>
          <li>
            If the user clicks again while the action is pending, the second click undoes the first,
            because the next value is the opposite of the <em>optimistic</em> one. Only the latest
            value is committed.
          </li>
        </ol>
        <Example file="ToggleErrors.tsx">
          <ToggleErrors />
        </Example>
        <p>
          The first Toggle catches its errors and shows them inline. The second lets them reach a
          boundary.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "No content region. The `children` function renders optimistic state and must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={"None: the pressed state is library-owned."}
      />

      <BehaviourSection
        id="before-hydration"
        summary={"Markup and ARIA. Pressing needs JavaScript."}
      />

      <h3 id="recipes">Recipes</h3>
      <p>
        Use a <a href="/components/toggle-group">ToggleGroup</a> for several toggles that share one
        value, such as text styles or an alignment choice. It has one Tab stop, and arrow keys move
        between the items.
      </p>
      <h4>Controlled, local state</h4>
      <CodeBlock>{`const [muted, setMuted] = useState(false);

<Toggle pressed={muted} pressedChangeAction={(next) => { setMuted(next); }}>
  Mute
</Toggle>`}</CodeBlock>
      <h4>A Server Function, from a Server Component</h4>
      <CodeBlock>{`<Toggle defaultPressed={post.favorited} pressedChangeAction={setFavorite.bind(null, post.id)}>
  Favorite
</Toggle>`}</CodeBlock>
      <Callout title="Disabling while pending">
        <p>
          The library does not disable a pending Toggle, because native <code>disabled</code> would
          drop the keyboard focus. To block clicks yourself, use{" "}
          <code>{".toggle[data-pending] { pointer-events: none }"}</code>.
        </p>
      </Callout>
    </DocPage>
  );
}
