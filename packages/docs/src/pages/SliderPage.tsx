import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { SliderField } from "../examples/SliderField.js";
import { SliderPrice } from "../examples/SliderPrice.js";
import { SliderVolume } from "../examples/SliderVolume.js";
import { ACTION_WAITS, functionProps, renderProp } from "./shared-props.js";

export function SliderPage() {
  return (
    <DocPage
      title="Slider"
      description="A slider on a visually hidden native <input type=range> per thumb: every step a transition, each gesture saved once with rollback, multi-thumb, vertical and RTL."
    >
      <p className="page-intro">
        A Slider lets the user choose a number, or a range with several thumbs. It follows the
        WAI-ARIA Slider patterns. Each thumb contains a visually hidden{" "}
        <code>{'<input type="range">'}</code>, so the browser provides the role, the keys, labels
        and forms.
      </p>
      <p>
        The library adds a thumb and a track that you can style, dragging, and several thumbs that
        cannot cross. It also separates the many <strong>steps</strong> of a drag from its one{" "}
        <strong>commit</strong>, so that a drag saves once.
      </p>

      <Example file="SliderVolume.tsx" css="slider.css">
        <SliderVolume />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Slider } from "@funstack/ui/slider";

<Slider.Root name="volume" defaultValue={40} valueCommitAction={saveVolume}>  {/* div */}
  <Slider.Label>Volume</Slider.Label>      {/* label: for= the input (one thumb), id (several) */}
  <Slider.Value />                         {/* span: the shown value */}
  <Slider.Track>                           {/* div: owns the pointer */}
    <Slider.Indicator />                   {/* span: the fill */}
    <Slider.Thumb />                       {/* span + visually hidden input type=range */}
  </Slider.Track>
</Slider.Root>`}</CodeBlock>
      <p>
        The parts ship no styles, so nothing is visible until your CSS sizes and places them. The
        library publishes the positions as custom properties. This is the least CSS for a horizontal
        slider, with class names of your own. For an RTL page, the Thumb's <code>translate</code> is{" "}
        <code>50% -50%</code>.
      </p>
      <CodeBlock language="css">{`.track { position: relative; block-size: 6px; background: #ddd; }
.fill  { position: absolute; inset-block: 0; background: royalblue;
         inset-inline-start: var(--slider-start); inset-inline-end: calc(100% - var(--slider-end)); }
.thumb { position: absolute; inset-block-start: 50%; inset-inline-start: var(--slider-value);
         translate: -50% -50%; inline-size: 16px; block-size: 16px; border-radius: 50%; background: royalblue; }`}</CodeBlock>
      <ul>
        <li>
          <strong>One Thumb per value.</strong> Its <code>index</code> says which value it edits,
          and defaults to <code>0</code>. For one thumb, <code>value</code> is a number. For
          several, it is an array in ascending order. This cannot change after mount.
        </li>
        <li>
          <strong>A Thumb renders two elements</strong>: a styled <code>span</code> and, inside it,
          the native input. <code>ref</code>, <code>className</code> and <code>render</code> apply
          to the <code>span</code>, and <code>inputRef</code> to the input. The input takes the
          focus, and it receives <code>aria-label</code>, <code>aria-labelledby</code>,{" "}
          <code>aria-describedby</code>, <code>name</code>, <code>form</code> and{" "}
          <code>autoFocus</code>.
        </li>
        <li>
          <strong>Several thumbs need several names.</strong> The Root is then a{" "}
          <code>{'role="group"'}</code> that the Label names, and each thumb needs its own name,
          such as <code>{'aria-label="Minimum price"'}</code>. Thumbs cannot cross: the bounds of
          each thumb are the values of its neighbours, moved in by{" "}
          <code>minStepsBetweenThumbs</code>.
        </li>
        <li>
          <strong>Your CSS places the thumbs and the fill.</strong> Use <code>--slider-value</code>{" "}
          on each Thumb, and <code>--slider-start</code>, <code>--slider-end</code> and{" "}
          <code>{"--slider-value-<i>"}</code> on the Root. See <code>slider.css</code> above.
        </li>
        <li>
          <strong>The default value is the midpoint</strong>, snapped to <code>step</code>, as for a
          native range input.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Two actions: steps and commits</h4>
      <p>
        A drag consists of many steps and one commit, and each has its own action. A{" "}
        <strong>step</strong> is one change of the value. The <strong>commit</strong> is the save at
        the end of the gesture. It is not React's{" "}
        <a href="/concepts/transitions#commit">render commit</a>.
      </p>
      <Table
        head={["", "valueChangeAction", "valueCommitAction"]}
        rows={[
          [
            "Called",
            'On every step: the press, each pointer move and each key press. Also for a form reset and for a change made before hydration. If a save of an uncontrolled slider fails, it is called once more with the old value and `reason: "dismiss"`.',
            "Once at the end: the release of the pointer, or each key press. Also for a form reset and for a change made before hydration.",
          ],
          [
            "Runs in",
            "A transition of its own. If you set your state in it, React can interrupt that render for the next step.",
            "The Root's commit transition, with `useOptimistic`.",
          ],
          [
            "Pending",
            "`data-pending` while a step's action runs, including a Suspense wait. Without a `valueChangeAction`, a step is never pending.",
            "`data-pending` on the Root and the moved thumb until the save settles.",
          ],
          [
            "Uncontrolled state",
            "Not written.",
            "Written when the action resolves. If it rejects, the slider returns to the value before the gesture.",
          ],
          [
            "Meant for",
            "Setting your state in controlled mode, a live preview, and cheap synchronous work.",
            "Saving: a Server Function, a fetch, `requestSubmit()`.",
          ],
        ]}
      />
      <Callout title="The save goes in valueCommitAction">
        <p>
          Keep <code>valueChangeAction</code> cheap, and put the network call in{" "}
          <code>valueCommitAction</code>. A drag has dozens of steps, but the commit runs once per
          gesture.
        </p>
      </Callout>
      <p>
        The thumb moves in the same event as the pointer, whatever your actions do. It never jumps
        back between two moves. It slides back only when a save fails, or when you do not adopt the
        value of a controlled slider.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Slider.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "number | readonly number[]",
            description:
              "Controlled value: one number, or one per thumb in ascending order. `undefined` means uncontrolled.",
          },
          {
            name: "defaultValue",
            type: "number | readonly number[]",
            default: "midpoint",
            description:
              "Initial value in uncontrolled mode. The default is `min + (max - min) / 2`, snapped to `step`. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<SliderActionValue<T>, SliderValueChangeDetails>",
            description:
              "Called on every step while the user moves a thumb. Runs in a transition of its own. In controlled mode, set your state here. Do not save here, but in `valueCommitAction`. `next` is a `number`, or a new `number[]` with several thumbs (`SliderActionValue<T>`). If it returns a promise, it is not called again until that settles, and then with the newest step only. " +
              ACTION_WAITS,
          },
          {
            name: "valueCommitAction",
            type: "ChangeAction<SliderActionValue<T>, SliderValueCommitDetails>",
            description:
              "Called once when the user has finished, for example at the release of a thumb. Saves the value. Runs in the Root's transition, and the thumb keeps its new position with `data-pending` until the action has settled. An uncontrolled Slider then keeps the value, or returns to the old one if the action rejected. Never called with a value that the `validate` of a Field rejects ([Inside a Field](#inside-a-field)). May be a Server Function. `next` is a `number`, or a new `number[]` with several thumbs. " +
              ACTION_WAITS,
          },
          { name: "min", type: "number", default: "0", description: "Lower bound." },
          {
            name: "max",
            type: "number",
            default: "100",
            description:
              "Upper bound. If the steps from `min` do not reach `max`, the user cannot select it, as in a native range. A warning is then logged in development.",
          },
          {
            name: "step",
            type: "number",
            default: "1",
            description: "Positive. Values snap to `min + n × step`.",
          },
          {
            name: "minStepsBetweenThumbs",
            type: "number",
            default: "0",
            description: "Minimum number of steps between two adjacent thumbs.",
          },
          {
            name: "orientation",
            type: '"horizontal" | "vertical"',
            default: '"horizontal"',
            description:
              "Vertical sliders have `min` at the bottom (the hidden inputs get `writing-mode: vertical-lr; direction: rtl`).",
          },
          {
            name: "getAriaValueText",
            type: "(value: number, index: number) => string",
            description:
              "Returns the `aria-valuetext` of each thumb from its value. Use it when the number alone does not say enough.",
          },
          {
            name: "name",
            type: "string",
            description:
              "Form field name for every thumb's input (a Thumb's own `name` wins). Several thumbs post several entries: read them with `FormData.getAll()`.",
          },
          {
            name: "form",
            type: "string",
            description: "The `form` attribute for every thumb's input.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Disables every input and the pointer. The values are not submitted. An ancestor `<fieldset disabled>` does the same, but does not set `data-disabled` and `state.disabled`.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              'The user cannot change the slider, but every input stays focusable and is submitted. The pointer and the keys do nothing. The `readOnly` of the enclosing `Field.Root` has the same effect. Renders `aria-readonly="true"` on every input and `data-readonly` on every part. If you turn it on during a drag, the drag ends and commits its current value. A change made before hydration is undone at mount.',
          },
          ...functionProps(
            "SliderRootState<T>",
            "The parts. The function form receives the shown value; must not suspend.",
          ),
          renderProp("div", "SliderRootState<T>"),
        ]}
      />
      <PartFacts
        state={
          "`SliderRootState<T>` is `{ value, values, unsaved, pending, dragging, orientation, disabled, readOnly, invalid, min, max, step }`. `value` is the value that the slider shows, a number or an array like the prop, and `values` is always an array. `unsaved` is `true` while the thumbs show a value that was not saved, because the `validate` of a Field rejected it. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field."
        }
        owned={
          '`role` (`"group"` with several thumbs), `aria-labelledby` (the Label\'s id while a Label is mounted and there are several thumbs; merged with yours), `data-pending`, `data-unsaved`, `data-dragging`, `data-orientation`, `data-disabled`, `data-readonly`, and the `--slider-*` custom properties in `style` (your entries win).'
        }
        note={
          'Details are `{ reason, thumb, valid, event }`. `reason` is `"activate"`, `"platform"` for a form reset or a change made before hydration, or `"dismiss"` when the slider goes back to the saved value. `thumb` is the index of the thumb that moved, or `null` if the user did not move one. `valid` is `false` if the Field\'s `validate` rejects the value ([details.valid](/components/field#details-valid)). For `valueCommitAction`, that is only after a form reset. No part has a `transition` prop.'
        }
      />

      <h4>
        <code>Slider.Thumb</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "index",
            type: "number",
            default: "0",
            description: "Which value this thumb edits.",
          },
          {
            name: "name",
            type: "string",
            default: "the Root's",
            description: "This thumb input's form field name.",
          },
          {
            name: "form",
            type: "string",
            default: "the Root's",
            description: "This thumb input's `form` attribute.",
          },
          {
            name: "aria-label, aria-labelledby, aria-describedby",
            type: "string",
            description:
              "Forwarded to the input. Every thumb needs a name. A single thumb can also get it from a `Slider.Label` or a `Field.Label`. In development, a missing name logs a warning.",
          },
          {
            name: "inputRef",
            type: "Ref<HTMLInputElement>",
            description: 'The native `<input type="range">` inside the thumb.',
          },
          {
            name: "autoFocus",
            type: "boolean",
            description: "Forwarded to the input.",
          },
          ...functionProps(
            "SliderThumbState",
            "Rendered inside the styled element, next to the input. For example, an icon or a bubble with the value.",
          ),
          renderProp("span", "SliderThumbState"),
        ]}
      />
      <PartFacts
        state={
          "`SliderThumbState` is `{ index, value, pending, dragging, orientation, disabled, readOnly, invalid }`."
        }
        owned={
          "on the styled element: `onPointerDown`, `data-index`, `data-orientation`, `data-dragging`, `data-pending`, `data-disabled`, `data-readonly`, and `--slider-value` / `touch-action` in `style` (your entries win). On the input: every attribute (`type`, `min`, `max`, `step`, `value`, `aria-valuetext`, `aria-readonly`, …) except `aria-label`, `aria-labelledby`, `aria-describedby`, `name`, `form` and `autoFocus`, which are yours."
        }
        note={"A `render` element replaces the styled `span`, never the input."}
      />

      <h4>
        <code>Slider.Track</code>, <code>Slider.Indicator</code>
      </h4>
      <PropsTable
        rows={[...functionProps("SliderTrackState"), renderProp("div / span", "SliderTrackState")]}
      />
      <PartFacts
        state={
          "`SliderTrackState` and `SliderIndicatorState` are `{ orientation, dragging, disabled, readOnly }`."
        }
        owned={
          "Track: `onPointerDown`, `data-orientation`, `data-dragging`, `data-disabled`, `data-readonly`, and `touch-action` in `style` (your entry wins); Indicator: `data-orientation`, `data-dragging`, `data-disabled`, `data-readonly`."
        }
        note={
          "A press on the Track moves the nearest thumb, focuses its input and starts a drag. If two thumbs have the same value, the one that can follow the pointer moves. Place the Indicator with `--slider-start` and `--slider-end`."
        }
      />

      <h4>
        <code>Slider.Label</code>
      </h4>
      <PropsTable
        rows={[...functionProps("SliderLabelState"), renderProp("label", "SliderLabelState")]}
      />
      <PartFacts
        state={"`SliderLabelState`, an alias of `SliderRootState`."}
        owned={
          "`id`, `htmlFor`, `data-disabled`, `data-readonly`, `data-pending`, `data-dragging`, `data-orientation`, `data-invalid` (the Root's)."
        }
        note={
          "With one thumb, the Label must stay a `<label>`, because it names the input through `for`. With several, it names the Root. The type of its state's `value` is `number | readonly number[]`. To narrow it, write `<Slider.Label<number>>`, or read `values`."
        }
      />

      <h4>
        <code>Slider.Value</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "index",
            type: "number",
            description:
              "Show one thumb's value. Without it a single-thumb slider shows its value; several thumbs need `children`.",
          },
          ...functionProps("SliderValueState"),
          renderProp("span", "SliderValueState"),
        ]}
      />
      <PartFacts
        state={"`SliderValueState` is the Root's state plus `index`."}
        owned={"none."}
        note={
          "The Value is a plain `span` and not an `<output>`, because a live region would announce every step. The slider already exposes its value. To narrow the type of `value`, write `<Slider.Value<number>>`, or read `values`."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "Root",
            "The action of a step or of a commit is running. Even a synchronous step action makes it flash on each pointer move, so for a spinner use `[data-pending]:not([data-dragging])`.",
          ],
          [
            "`data-unsaved`",
            "Root",
            "The thumbs show a value that was not saved, because the `validate` of a Field rejected it.",
          ],
          ["`data-pending`", "Thumb", "The Root is pending and this is the thumb that moved."],
          ["`data-pending`", "Label", "The Root's `pending`."],
          [
            "`data-dragging`",
            "Root, Label, Track, Indicator, Thumb",
            "A pointer is captured (on the Thumb: on this thumb).",
          ],
          ["`data-orientation`", "every part", "`horizontal` or `vertical`."],
          ["`data-disabled`", "every part", "The Root's `disabled`."],
          ["`data-readonly`", "every part", "The Root's `readOnly` (or the Field's)."],
          ["`data-index`", "Thumb", "`0`, `1`, …"],
          ["`:focus-visible`", "the input", "Style the thumb with `.thumb:has(:focus-visible)`."],
        ]}
      />
      <CodeBlock language="css">{`.thumb { inset-inline-start: var(--slider-value); translate: -50% -50%; }
.thumb:has(:focus-visible) { outline: 2px solid var(--focus); }
/* Animate keyboard steps and rollbacks, never the pointer: */
@property --slider-value { syntax: "<percentage>"; inherits: false; initial-value: 0%; }
.thumb { transition: --slider-value 120ms ease-out; }
[data-dragging] .thumb { transition: none; }`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>
        The browser handles the keys. The exception is ArrowLeft and ArrowRight on vertical sliders
        and in RTL pages, where the browsers differ and the library handles them.
      </p>
      <Table
        head={["Key", "Horizontal", "Vertical"]}
        rows={[
          [
            "ArrowRight / ArrowUp",
            "+ step (− step for ArrowRight under `direction: rtl`).",
            "+ step (ArrowRight by the library).",
          ],
          [
            "ArrowLeft / ArrowDown",
            "− step (+ step for ArrowLeft under `direction: rtl`).",
            "− step (ArrowLeft by the library).",
          ],
          [
            "PageUp / PageDown",
            "± 10 % of the thumb's range, snapped to `step`. With several thumbs, the range ends at the neighbours.",
            "Same.",
          ],
          ["Home / End", "The thumb's min / max (its neighbour with several thumbs).", "Same."],
          ["Tab / Shift+Tab", "Moves between thumbs.", "Same."],
          [
            "Read-only",
            "Every key above but Tab is cancelled: nothing steps, focus stays.",
            "Same.",
          ],
        ]}
      />
      <ul>
        <li>
          Each key press is one step and one commit. In every browser, ArrowRight increases the
          value of a vertical slider, and in an RTL page it decreases a horizontal one. Set the
          direction with <code>dir</code>: see{" "}
          <a href="/concepts/direction-and-locales">Direction and locales</a>.
        </li>
        <li>
          The library sets no <code>aria-valuemin</code>, <code>aria-valuemax</code>,{" "}
          <code>aria-valuenow</code> or <code>aria-orientation</code>, because the native input
          already provides them.
        </li>
        <li>
          A press focuses the input without a focus ring, as on a native range. On a touch screen,
          the page still scrolls along the other axis.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "A step has `fsui-slider` and `fsui-slider-change`. A commit has `fsui-slider` and `fsui-slider-commit`. No part has a `transition` prop. Use the types in a map on your own `<ViewTransition>`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The thumb moves with the pointer at once, and then shows the optimistic value until the save has settled. `data-pending` is on the Root while the action of a step or of a commit runs, and on the thumb that moved."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={"A step's pending state includes the Suspense wait of what it renders."}
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The browser changes a native range input for a key or a form reset. A reset is dispatched as one step and one commit, with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The inputs are focusable and the keys change them. The visible thumb catches up at hydration, with one step and one commit. The pointer does nothing until then. For a slider that needs no JavaScript, see [Plain HTML](#plain-html)."
        }
      >
        <h4 id="plain-html">Plain HTML</h4>
        <p>
          A native range input is the JS-free slider. A Server Component can render it with no
          library code, and it works before hydration and without it, pointer included:
        </p>
        <CodeBlock>{`// A Server Component: no import from @funstack/ui.
<label>
  Volume
  <input type="range" name="volume" min={0} max={100} step={1} defaultValue={settings.volume} />
</label>`}</CodeBlock>
        <p>
          Compared with <code>Slider</code>, the native input lacks the following:
        </p>
        <ul>
          <li>
            Several thumbs, and parts to style. You style its track and thumb through
            pseudo-elements that differ between browsers.
          </li>
          <li>
            The two actions, so there is no transition, no save per gesture, no{" "}
            <code>data-pending</code> and no rollback.
          </li>
          <li>
            <code>data-dragging</code>, the other data attributes and <code>--slider-value</code>.
          </li>
          <li>Arrow keys that work the same in every browser for vertical and RTL sliders.</li>
          <li>
            The integration with <a href="#inside-a-field">Field</a>.
          </li>
        </ul>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <ul>
        <li>
          Each thumb posts its value, such as <code>volume=73</code>. With one <code>name</code> on
          the Root, several thumbs post <code>{"price=100&price=300"}</code>. A range input is never
          invalid by itself, but a Field's <code>validate</code> can reject its value: see{" "}
          <a href="#inside-a-field">Inside a Field</a>.
        </li>
        <li>
          <strong>A form reset</strong> dispatches one step and one commit, with{" "}
          <code>{'reason: "platform"'}</code>. An uncontrolled slider returns to the latest{" "}
          <code>defaultValue</code>. For a controlled slider, the actions receive the value that it
          had when it mounted, and you decide whether to adopt it.
        </li>
        <li>
          <strong>Before hydration</strong>, only the keys work: see{" "}
          <a href="#before-hydration">Before hydration</a>.
        </li>
        <li>
          <strong>
            A drag fires no native <code>input</code> or <code>change</code> events.
          </strong>{" "}
          A <code>{"<form onChange>"}</code> listener hears only the keys that the browser handles,
          so use the actions instead.
        </li>
      </ul>
      <CodeBlock>{`// Submit on release:
<Slider.Root name="brightness" valueCommitAction={() => formRef.current?.requestSubmit()}>…</Slider.Root>

// A Server Function as the save, straight from a Server Component:
<Slider.Root defaultValue={settings.volume} valueCommitAction={saveVolume}>…</Slider.Root>`}</CodeBlock>

      <h3 id="recipes">Recipes</h3>
      <h4>A live filter</h4>
      <Example file="SliderPrice.tsx" css="slider.css">
        <SliderPrice />
      </Example>

      <h4 id="inside-a-field">Inside a Field</h4>
      <Example file="SliderField.tsx" css="slider.css">
        <SliderField />
      </Example>
      <ul>
        <li>
          A Slider inside a <code>Field.Root</code> connects to the Field by itself. With{" "}
          <strong>one thumb</strong>, <code>Field.Label</code> names its input, and the Field's
          description and error describe it. With <strong>several thumbs</strong>, they name and
          describe the Root, and each thumb still needs its own <code>aria-label</code>.
        </li>
        <li>
          <code>name</code> and <code>disabled</code> come from the Field unless you set them.{" "}
          <code>validate</code> receives the first thumb's value. Read all thumbs with{" "}
          <code>formData.getAll(name)</code>. The Field's <code>required</code> has no effect,
          because a range is never empty, and logs a warning in development.
        </li>
        <li>
          An error sets <code>{'aria-invalid="true"'}</code> on every thumb's input, and{" "}
          <code>data-invalid</code> on the Root and every Thumb. A blocked submission focuses the
          first thumb.
        </li>
        <li>
          <strong>
            A value that the Field's <code>validate</code> rejects is not saved.
          </strong>{" "}
          The thumb stays where the user left it, with the error, and the Root has{" "}
          <code>data-unsaved</code>. The next drag or key press starts from there. Escape on a thumb
          shows the saved value again. <code>valueChangeAction</code> is then called with it, with{" "}
          <code>{'reason: "dismiss"'}</code>. If the value becomes valid without another drag or key
          press, it is saved.
        </li>
        <li>
          <strong>A new controlled value</strong> replaces a value that was not saved, unless the
          user is moving a thumb. No action is called.
        </li>
        <li>
          <strong>After a form reset</strong>, the slider has the reset value, also if{" "}
          <code>validate</code> rejects it. Both actions are then called with{" "}
          <code>details.valid</code> <code>false</code>.
        </li>
        <li>
          The Field validates at each <strong>commit</strong>, not at each step. A commit also
          removes a server error that the Field shows. A rollback or a form reset validates again,
          but keeps the server error.
        </li>
        <li>
          The Slider's save and the{" "}
          <a href="/concepts/action-props#form-channel">form's submission</a> are separate. The
          Slider's <code>data-pending</code> shows the first, and the Field's shows the second.
        </li>
      </ul>
    </DocPage>
  );
}
