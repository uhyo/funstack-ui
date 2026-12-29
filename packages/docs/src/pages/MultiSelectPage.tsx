import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { MultiSelectForm } from "../examples/MultiSelectForm.js";
import { MultiSelectToppings } from "../examples/MultiSelectToppings.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function MultiSelectPage() {
  return (
    <DocPage
      title="MultiSelect"
      description="A select-only combobox with a multi-select listbox: a button that shows the selection, options that load on open inside Suspense, an optimistic selection with pending options, forms and required."
    >
      <p className="page-intro">
        A MultiSelect is a button that shows what is selected, and opens a listbox in which the user
        can pick several options. It follows the WAI-ARIA "select-only combobox" pattern. The focus
        stays on the button while the arrow keys move through the list.
      </p>

      <Example file="MultiSelectToppings.tsx" css="multi-select.css">
        <MultiSelectToppings />
      </Example>

      <Callout title="Select or MultiSelect">
        <p>There are four similar components:</p>
        <ul>
          <li>
            <strong>
              <a href="/components/select">Select</a>
            </strong>{" "}
            is for one value. It is a native <code>{"<select>"}</code> that works without
            JavaScript.
          </li>
          <li>
            <strong>MultiSelect</strong> is for several values. No browser has a drop-down for this
            that you can style, so it needs JavaScript.
          </li>
          <li>
            <strong>
              <a href="/components/checkbox-group">CheckboxGroup</a>
            </strong>{" "}
            is for a short list that is always visible.
          </li>
          <li>
            <strong>
              <a href="/components/combobox#multiple">Combobox</a>
            </strong>{" "}
            with <code>{'selectionMode="multiple"'}</code> has a text field to search and chips that
            the user can remove.
          </li>
        </ul>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { MultiSelect } from "@funstack/ui/multi-select";

<MultiSelect.Root name="toppings" defaultValue={["ham"]} required valueChangeAction={saveToppings}>
  <MultiSelect.Label>Toppings</MultiSelect.Label>                 {/* label[for] */}
  <MultiSelect.Trigger className="select">                         {/* button[role=combobox] */}
    <MultiSelect.Value placeholder="Choose toppings">              {/* span */}
      {({ value }) => value.map((v) => toppingNames[v]).join(", ")}
    </MultiSelect.Value>
  </MultiSelect.Trigger>
  <MultiSelect.Popup className="listbox">                          {/* div[popover=auto] */}
    <MultiSelect.List>                                             {/* div[role=listbox][aria-multiselectable] */}
      <Suspense fallback={<MultiSelect.Status>Loading…</MultiSelect.Status>}>
        <ToppingOptions />                                         {/* MultiSelect.Option… */}
      </Suspense>
    </MultiSelect.List>
    <MultiSelect.Empty>No toppings today.</MultiSelect.Empty>
  </MultiSelect.Popup>
</MultiSelect.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Trigger is the button.</strong> Its content is the value, not the name, so it
          needs a Label or an <code>aria-label</code>. Without one, a warning is logged in
          development. It must not contain other buttons, so there are no chips here.
        </li>
        <li>
          <p>
            <strong>Value shows the selection.</strong> Give it a function with your own names, as
            above, and a <code>placeholder</code> for an empty selection. The function is not called
            while the selection is empty.
          </p>
          <p>
            Without a function, it shows the labels of the options, joined with commas. It knows a
            label only when the option has been rendered once, so a preselected value first shows as
            the raw value. After a change of the language, give the Root a{" "}
            <code>{"key={locale}"}</code>, or use your own names.
          </p>
        </li>
        <li>
          <strong>Popup and List are separate</strong>, because a listbox may contain only options
          and groups. Put <code>Empty</code> and a hint in a <code>Status</code> in the Popup,
          outside the List. A <code>Status</code> inside the List is the Suspense fallback. While it
          shows, the List is <code>aria-busy</code> and <code>Empty</code> stays hidden.
        </li>
        <li>
          <strong>There is no portal and no positioner.</strong> The Trigger is the anchor of the
          Popup.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>A pick toggles</h4>
      <p>
        Enter, Space or a click toggles an option. The option and the Value change at once, and the
        option has <code>data-pending</code> until its change is saved. The listbox{" "}
        <strong>stays open</strong> for the next pick. If the action rejects, only that change is
        undone.
      </p>
      <p>
        The value is an array, in the order in which the user picked the options. Each dispatch is
        one change, with <code>details.added</code> and <code>details.removed</code>. The user can
        pick while an earlier save runs, and only the changes whose action resolved are kept.
      </p>
      <p>
        Save the difference, not <code>next</code>, which may contain a change that fails later. If
        you update your state after an <code>await</code>, apply the difference with a functional
        update:
      </p>
      <CodeBlock>{`<MultiSelect.Root value={toppings} valueChangeAction={async (_next, { added, removed }) => {
  await saveToppings({ added, removed });
  startTransition(() =>
    setToppings((prev) => [...prev.filter((t) => !removed.includes(t)), ...added.filter((t) => !prev.includes(t))]),
  );
}}>`}</CodeBlock>
      <p>
        <code>formData.getAll(name)</code> has the values in the same order. A native{" "}
        <code>{"<select multiple>"}</code> submits them in the order of the list. To show them in
        that order, sort them in Value's function.
      </p>

      <h4>Opening and closing</h4>
      <p>
        An open is a request, which calls <code>openChangeAction(true)</code>. The Trigger has{" "}
        <code>data-pending</code> while it runs. A click on the Trigger and Alt+ArrowUp close the
        listbox in the same way. A pick never closes it.
      </p>
      <p>
        Escape, a click outside, leaving the Trigger and another popup are facts, which{" "}
        <code>onOpenChange(false)</code> reports with <code>{'reason: "dismiss"'}</code>.
      </p>

      <h4 id="prior-art">If you come from another library</h4>
      <p>
        In Headless UI, the similar component is a <code>Listbox</code> with <code>multiple</code>.
        Mantine, PrimeReact and Carbon have a component with the name <code>MultiSelect</code>.
        Mantine's has a search and pills, like a{" "}
        <a href="/components/combobox#multiple">Combobox</a> with{" "}
        <code>{'selectionMode="multiple"'}</code> here. Radix has no such component.
      </p>

      <h4 id="surroundings-hide">When what is around it hides</h4>
      <p>
        An open listbox closes when something around it hides, because the focus on the Trigger
        holds it open. Examples are a Dialog that closes, an Accordion panel, a tab, and a{" "}
        <code>{"<Suspense>"}</code> that shows its fallback again.
      </p>
      <p>
        The Root calls <code>{'onOpenChange(false, { reason: "dismiss" })'}</code> once, and the
        listbox is still closed when its surroundings come back. If you keep the <code>open</code>{" "}
        of a controlled Root, it is shown again with them, without moving the focus. See{" "}
        <a href="/components/popover#which-come-back">Which popups come back</a>.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>MultiSelect.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "readonly V[]",
            description:
              "Controlled selection. `[]` selects nothing, and `undefined` means uncontrolled. Duplicates are ignored. For the order, see [Several values](/concepts/action-props#multiple-values). `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values).",
          },
          {
            name: "defaultValue",
            type: "readonly V[]",
            default: "[]",
            description:
              "Initial selection in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V[], MultiSelectValueChangeDetails<V>>",
            description:
              "Called when the user toggles an option, and for a form reset. Runs in the Root's transition. `next` is the whole selection. `details.added` and `details.removed` say what this change did. If the action rejects, only this change is undone. After an `await`, set your state inside `startTransition`. May be a Server Function. " +
              ACTION_WAITS,
          },
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Pass `openChangeAction={setOpen}` or `onOpenChange={setOpen}` with it. One of them is enough to hear every open and close. Without both, a warning is logged in development, because the browser closes the listbox without asking.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "false",
            description: "Initial open state. The listbox opens after hydration.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, MultiSelectOpenChangeDetails>",
            description:
              'Called with `true` when the listbox is asked to open, and with `false` for the Trigger or Alt+ArrowUp. Runs in the Root\'s transition. Without an `onOpenChange`, it is also told about a dismissal, when the listbox has already closed. Nothing is pending for that call. In controlled mode, `details.reject()` in it shows the popup again ([one callback](/concepts/browser-owned-state#controlled-open)). `details.reason` is `"activate"`, or `"platform"` for a listbox that a script opens with `showPopover()`, before or after hydration. ' +
              ACTION_WAITS,
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, MultiSelectOpenChangeDetails>",
            description:
              'Called with `false` when the listbox has closed without a request. `details.reason` is `"dismiss"` for Escape, a click outside, leaving the Trigger, another popup or a script. It is `"activate"` for your own button that closes it ([foreign invoker](/concepts/browser-owned-state#foreign-invoker)). Called synchronously and not awaited. In controlled mode, set your state in it (`onOpenChange={setOpen}`), without `flushSync`. If it returns a promise, the listbox stays closed until the promise settles. A rejection goes to `reportError`. On a controlled Root without an `openChangeAction`, it also hears the opens and closes by the Trigger, with `"activate"` ([nothing waits](/concepts/action-props#urgent-open)).',
          },
          {
            name: "loop",
            type: "boolean",
            default: "false",
            description:
              "ArrowDown on the last option moves to the first, and ArrowUp on the first option to the last.",
          },
          {
            name: "name",
            type: "string",
            description:
              "Submits the selection: one hidden input for each value, and nothing for an empty selection. Read them with `formData.getAll(name)`.",
          },
          {
            name: "form",
            type: "string",
            description: "The `id` of the form that the hidden inputs belong to.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "At least one value must be selected before the form can be submitted. The browser shows no message, so show yours with a `Field.Error` ([Forms](#forms)). Renders `aria-required` on the Trigger.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled` on the Trigger. The selection is not submitted. A form reset still works. The `disabled` of the enclosing `Field.Root` has the same effect.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              'The user cannot change the selection, but can focus the Trigger, and the selection is submitted. The listbox never opens. The `readOnly` of the enclosing `Field.Root` has the same effect. Renders `aria-readonly="true"` and `data-readonly`. `required` has no effect. If you turn it on while the listbox is open, the listbox closes. If you control `open`, your code decides whether it closes.',
          },
          {
            name: "children",
            type: "ReactNode | ((state: MultiSelectRootState) => ReactNode)",
            description: "The parts, or a function of the Root's state.",
          },
        ]}
      />
      <PartFacts
        state={
          "`MultiSelectRootState` is `{ value, activeValue, open, pending, disabled, readOnly, required }`. `value` and `open` are optimistic. `pending` is `true` while either is pending. `required` is the prop or the Field's."
        }
        owned={
          "none: the Root renders no element (no `ref`, `className` or `style`), only the hidden inputs."
        }
      />
      <p>
        <code>MultiSelectValueChangeDetails</code> is{" "}
        <code>{"{ reason, added, removed, valid, event }"}</code>. <code>reason</code> is{" "}
        <code>{'"activate"'}</code> for a pick and <code>{'"platform"'}</code> for a form reset,
        which can add and remove at once. <code>valid</code> checks <code>required</code> and the
        Field's <code>validate</code> for the next selection (
        <a href="/components/field#details-valid">details.valid</a>).
      </p>

      <h4>
        <code>MultiSelect.Label</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("MultiSelectLabelState"),
          renderProp("label", "MultiSelectLabelState"),
        ]}
      />
      <PartFacts
        state={"`MultiSelectLabelState` is `{ disabled, readOnly, pending }`, the Root's."}
        owned={"`id`, `htmlFor`, `onClick`."}
        note={
          "A `<label>` for the Trigger, which also names the List. A click on it focuses the Trigger, but does not open the listbox. Inside a `Field.Root`, use `Field.Label` instead."
        }
      />

      <h4>
        <code>MultiSelect.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`. The Root's `disabled` applies too. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps(
            "MultiSelectTriggerState",
            "Content without controls, usually a `MultiSelect.Value` and an icon with `aria-hidden`. Rendered from optimistic state. Must not suspend.",
          ),
          renderProp("button", "MultiSelectTriggerState"),
        ]}
      />
      <PartFacts
        state={
          "`MultiSelectTriggerState` is `{ value, open, pending, disabled, readOnly, invalid, required }`. `value` and `open` are optimistic. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field."
        }
        owned={
          "`id`, `type`, `role`, `disabled`, `aria-expanded`, `aria-controls` and `aria-describedby` (both merged with yours), `aria-activedescendant`, `aria-required`, `aria-readonly`, `form`, `popoverTarget`, `popoverTargetAction`, `commandfor`, `command`, `onClick`, `onKeyDown`, `onFocus`, `onBlur`, and the data attributes below. Inside a Field also `aria-invalid`."
        }
        note={
          "A `render` element must be a `<button>`. Otherwise, a warning is logged in development. With `required`, there is also a hidden `<select>` after the button, which blocks the submit."
        }
      />

      <h4>
        <code>MultiSelect.Value</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "placeholder",
            type: "ReactNode",
            description:
              "Shown instead of `children` while nothing is selected. `null` counts as not given.",
          },
          ...stylingProps("MultiSelectValueState"),
          {
            name: "children",
            type: "ReactNode | ((state: MultiSelectValueState) => ReactNode)",
            default: 'the labels joined with ", "',
            description:
              "The content, usually a function of `{ value }` with your own names. `labels[i]` is the text of the option for `value[i]`, or `undefined` if that option has never been rendered. The default shows the raw value for it, and always in the server HTML. Must not suspend.",
          },
          renderProp("span", "MultiSelectValueState"),
        ]}
      />
      <PartFacts
        state={
          "`MultiSelectValueState` is `{ value, labels, empty, disabled, readOnly }`. `value` is optimistic. `empty` means that nothing is selected."
        }
        owned={"`data-empty`, `data-disabled`, `data-readonly`."}
        note={
          "Optional. The Trigger can render any content from its own state. A Server Component cannot pass a function here, so render this part from a Client Component, or use the default content."
        }
      />

      <h4>
        <code>MultiSelect.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              "With `false`, the children are mounted only while the listbox is open. With `true`, they stay mounted in a hidden `<Activity>`.",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the popup. A string animates this MultiSelect's own opens and closes and its own [mount and unmount](/concepts/transitions#mount-unmount). A pick starts no view transition. Dismissals animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-multi-select-open` and `fsui-multi-select-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps("MultiSelectPopupState"),
          renderProp("div", "MultiSelectPopupState"),
        ]}
      />
      <PartFacts
        state={"`MultiSelectPopupState` is `{ open }`, the committed state."}
        owned={"`id`, `popover`, `tabIndex`, `onPointerDown`, `onMouseDown`."}
        note={
          "The library places it below the Trigger, or above if it does not fit, and at least as wide as the Trigger. Your `style` wins. A `render` element must be a `<div>`. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups))."
        }
      />

      <h4>
        <code>MultiSelect.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "MultiSelectListState",
            "The Options and Groups, under your own `<Suspense>` if they load when the listbox opens.",
          ),
          renderProp("div", "MultiSelectListState"),
        ]}
      />
      <PartFacts
        state={"`MultiSelectListState` is `{ empty }`."}
        owned={
          "`id`, `role`, `tabIndex`, `aria-multiselectable`, `aria-labelledby` (the Label's id, merged with yours), `aria-busy`, `data-empty`."
        }
        note={
          "Without a Label, give the List an `aria-label`. Otherwise, a warning is logged in development."
        }
      />

      <h4>
        <code>MultiSelect.Option</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. Unique within the MultiSelect. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "label",
            type: "string",
            description:
              "The text for typeahead and for Value's `labels`. Never rendered. The default is the text of the option.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The option is shown, but the keys skip it, and it cannot be picked. Renders `aria-disabled`. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps(
            "MultiSelectOptionState",
            "Content, or a function of the option's state; must not suspend.",
          ),
          renderProp("div", "MultiSelectOptionState"),
        ]}
      />
      <PartFacts
        state={
          "`MultiSelectOptionState` is `{ value, selected, active, pending, disabled }`. `selected` is optimistic. `active` is `true` for the option that the arrow keys or the pointer have reached. `pending` is `true` while this option is being added or removed."
        }
        owned={
          "`id`, `role`, `aria-selected`, `aria-disabled`, `onClick`, `onPointerDown`, `onMouseDown`, `onPointerMove`, `data-selected`, `data-active`, `data-pending`, `data-disabled`."
        }
        note={
          "An option never takes the focus, which stays on the Trigger. The pointer makes it active."
        }
      />

      <h4>
        <code>MultiSelect.Group</code>, <code>MultiSelect.GroupLabel</code>,{" "}
        <code>MultiSelect.Empty</code>, <code>MultiSelect.Status</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "{} (Empty: MultiSelectListState)",
            "Content. Empty renders only when there is no option and none are loading.",
          ),
          {
            name: "render",
            type: "ReactElement | ((props, state) => ReactNode)",
            description:
              "Replaces the default <div> (element form), or takes over the rendering (function form).",
          },
        ]}
      />
      <PartFacts
        state={"none (Empty: `MultiSelectListState`)."}
        owned={"Group: `role`, `aria-labelledby`. GroupLabel: `id`. Status: `role`."}
        note={
          "The `GroupLabel` names its `Group`. A `Status` inside the List is the Suspense fallback, and marks the List as loading. In the Popup, it is only a hint."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-open`", "Trigger", "The optimistic open state."],
          ["`data-pending`", "Trigger", "A change of the value or of the open state is pending."],
          ["`data-pending`", "Option", "This option is being added or removed."],
          ["`data-selected`", "Option", "In the optimistic selection."],
          ["`data-active`", "Option", "`aria-activedescendant` points here (keyboard or hover)."],
          ["`data-empty`", "Value", "Nothing is selected (`:not([data-empty])`: something is)."],
          ["`data-empty`", "List", "No options and not loading."],
          ["`data-disabled`", "Label, Trigger, Value, Option", "Disabled."],
          ["`data-readonly`", "Label, Trigger, Value", "The Root's `readOnly` (or the Field's)."],
          ["`data-pending`", "Label", "The Root's `pending`."],
          ["`data-required`", "Trigger", "`required` (the Root's or the Field's)."],
          ["`data-invalid`", "Trigger", "Inside a `Field.Root`, while its error is shown."],
          ["`:popover-open`", "Popup", "The listbox is shown (browser-owned, no attribute)."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "Enter / Space / ArrowDown / Alt+ArrowDown",
            "listbox closed",
            "Opens the listbox. The first selected option is active, or else the first enabled one.",
          ],
          [
            "ArrowUp",
            "listbox closed",
            "Opens the listbox. The first selected option is active, or else the last enabled one.",
          ],
          ["Home / End", "listbox closed", "Opens with the first / last enabled option active."],
          [
            "A printable character",
            "listbox closed",
            "Opens with the first option starting with it active.",
          ],
          [
            "ArrowDown / ArrowUp",
            "listbox open",
            "Next or previous enabled option. Wraps with `loop`.",
          ],
          ["Home / End", "listbox open", "First / last enabled option."],
          ["PageDown / PageUp", "listbox open", "Ten options forward / back."],
          ["Enter / Space", "listbox open", "Toggles the active option; the listbox stays open."],
          [
            "A printable character",
            "listbox open",
            "Typeahead: the next option that starts with the typed text becomes active. Characters typed within 500 ms belong together, and a Space among them is part of the text. The same letter again goes to the next match.",
          ],
          ["Alt+ArrowUp", "listbox open", "Closes; nothing is toggled."],
          [
            "Escape",
            "listbox open",
            "Closes the listbox. A second Escape closes the Dialog or Popover around it.",
          ],
          [
            "Tab / Shift+Tab",
            "listbox open",
            "Moves on and closes the listbox. Tab never toggles the active option.",
          ],
          [
            "Every key but Tab, Escape and Alt+ArrowUp",
            "read-only",
            "Nothing: the listbox does not open.",
          ],
        ]}
      />
      <p>
        The keys skip disabled options. Combinations with Ctrl or Meta are left alone. There is no
        selection of a range with Shift, and no Ctrl+A.
      </p>
      <ul>
        <li>
          The Trigger is a <code>{'role="combobox"'}</code>, and points to the active option with{" "}
          <code>aria-activedescendant</code>. Its text is the value that assistive technology reads,
          so give icons <code>aria-hidden</code>.
        </li>
        <li>
          A screen reader hears a pick through the <code>aria-selected</code> of the active option.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "A change of the value has `fsui-multi-select` with `fsui-multi-select-select` if something was added, and `fsui-multi-select-deselect` if something was removed. An open or a close has `fsui-multi-select` with `fsui-multi-select-open` or `fsui-multi-select-close`. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled)."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The selection and the open state are optimistic. The option, the Value and the hidden inputs change at once, and change back if the save fails. The Trigger has `data-pending` while either is pending, and an option until its change is saved."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "If the options load, put a `<Suspense>` inside the List, with a `MultiSelect.Status` as its fallback. The listbox then opens at once. With the boundary outside the Popup, the listbox opens when the options are ready, and the Trigger has `data-pending` until then. The content of an Option and of the Value must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'Escape, a click outside, another popup and leaving the Trigger close the listbox at once. Each is a fact, which `onOpenChange` reports with `reason: "dismiss"`. A form reset is a change of the value with `reason: "platform"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has the Trigger with its Value, and the hidden inputs, so a form submits the default selection, and `required` works. The listbox does not open."
        }
      />

      <h3 id="forms">Forms</h3>
      <Example file="MultiSelectForm.tsx" css="multi-select.css">
        <MultiSelectForm />
      </Example>
      <ul>
        <li>
          <strong>
            <code>name</code> on the Root
          </strong>{" "}
          submits one entry for each value, in the order of the picks, and nothing for an empty
          selection. Read them with <code>formData.getAll(name)</code>.
        </li>
        <li>
          <strong>
            <code>required</code>
          </strong>{" "}
          means at least one value. If nothing is selected, the submit is blocked and the focus
          moves to the Trigger. For this, the Trigger renders a visually hidden{" "}
          <code>{"<select>"}</code> after itself.
        </li>
        <li>
          <strong>The browser shows no message</strong>, so show it with a <code>Field.Error</code>.
          Put the MultiSelect in a <a href="/components/field">Field.Root</a>, as in the example
          above. The <code>Field.Label</code> then names it. Outside a Field, a blocked submit only
          moves the focus.
        </li>
        <li>
          <strong>A form reset</strong> calls <code>valueChangeAction</code> with{" "}
          <code>{'reason: "platform"'}</code>. An uncontrolled MultiSelect returns to the latest{" "}
          <code>defaultValue</code>. For a controlled one, the action receives the{" "}
          <code>value</code> that it had when it mounted.
        </li>
        <li>
          <strong>
            Inside a <code>Field.Root</code>
          </strong>
          , <code>validate</code> receives the first value. Read the others with{" "}
          <code>formData.getAll(name)</code>. <code>name</code>, <code>disabled</code> and{" "}
          <code>required</code> can come from the Field.
        </li>
        <li>
          <strong>A disabled MultiSelect</strong> is not submitted, like a disabled native select.
        </li>
      </ul>

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.select[data-open] { outline: 2px solid Highlight; }
.select[data-pending] { cursor: progress; }
.select [data-empty] { color: GrayText; }                 /* MultiSelect.Value: nothing chosen */
.select[data-invalid] { border-color: var(--danger); }   /* inside a Field */

.listbox { margin: 0; inset: auto; }                            /* the Popup */
.listbox [role="listbox"] { max-block-size: 20rem; overflow: auto; }  /* the List scrolls */
.listbox [role="option"][data-active] { background: var(--accent-weak); }
.listbox [role="option"][data-selected]::before { content: "✓" / ""; }
.listbox [role="option"][data-pending] { cursor: progress; }
.listbox [role="option"][aria-disabled="true"] { color: GrayText; }

/* Enter / exit for dismissals too (Escape, a click outside). */
.listbox { opacity: 0; transition: opacity 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete; }
.listbox:popover-open { opacity: 1; }
@starting-style { .listbox:popover-open { opacity: 0; } }`}</CodeBlock>
      <p>
        Make the List (<code>{'[role="listbox"]'}</code>) or the Popup scroll. Tab from the Trigger
        then still moves on to the next field. If you put a scroll container of your own inside the
        Popup, give it <code>{"tabIndex={-1}"}</code>. Otherwise it becomes a Tab stop in Chromium
        and Firefox. The active option is scrolled into view in every case.
      </p>
      <p>
        A <code>transition</code> on the Popup animates the opens and closes by the library with a
        view transition. The CSS above animates the dismissals. The two do not collide (
        <a href="/concepts/transitions#css-exit">A popup with a CSS exit and a view transition</a>).
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <strong>Inside other popups.</strong> A MultiSelect works inside a Dialog or a Popover.
          The first Escape closes the listbox, and the next one closes the outer popup. A
          MultiSelect inside a <code>Menu.Popup</code> is not supported.
        </li>
        <li>
          <strong>Safari.</strong> A WebKit bug (302008) can hang a page that opens a popover with
          position fallbacks inside another popover. If a MultiSelect inside a Popover or a Dialog
          has this problem, pass <code>{'style={{ positionTryFallbacks: "none" }}'}</code> to{" "}
          <code>MultiSelect.Popup</code>.
        </li>
      </ul>
    </DocPage>
  );
}
