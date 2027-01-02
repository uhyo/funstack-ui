# @funstack/ui API conventions

Status: **accepted**. Binding for every component design in `design/components/`.
`docs/vision.md` wins over this document; this document wins over any individual component
design.

This document states the current rules only. How each rule came to be (amendments, the resolved
and open questions, review corrections) is in `design/CHANGELOG.md`, which is append-only: a rule
is changed by editing it here and adding a changelog entry in the same commit.

Some parts of the conventions are documents of their own, with the same status. Their sections
keep their numbers, and this document keeps each heading as a stub that names the file:

| Sections | Document |
| --- | --- |
| 3.9, and the light-dismiss traps that 3.5 points to | `design/overlay-open-state.md` |
| 3.4, 3.8, and the index of `internal/` that 9.1 points to | `design/internal-hooks.md` |
| 10 | `design/testing.md` |
| 12, 13 | `design/placement.md` |
| 17 | `design/collection.md` |
| 18 | `design/dates.md` |

One part has section numbers of its own: `design/nested-popups.md`, the mechanism behind 3.9.16
(the layer gate: what a popup inside a popup, a panel or a boundary does when that shows and
hides). Cite it by name, as `nested-popups.md` 2.3.

Each component has a design document in `design/components/`, except two that are designed in
another's: Toolbar in `toggle-group.md` and Meter in `progress.md`.

Inputs: `docs/vision.md`, `docs/research/react-async-apis.md`, `docs/research/popover-anchor-tooltip.md`,
`docs/research/modern-platform-survey.md`, `docs/research/form-controls.md` prior art (Base UI, React Aria Components, Radix,
Ark UI, Headless UI), and a handful of React 19.3.1 behaviour probes recorded in
`memo/architect/conventions-notes.md`.

## Decisions

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Composition | Compound parts under a namespace (`Tabs.Root`, `Tabs.Tab`); single-element components are plain (`Toggle`). Element polymorphism via a `render` prop (element or `(props, state) => node`), never `asChild` or `as`. `ref` is a normal prop. `className`, `style`, `children` accept a value or a function of the part's state. |
| 2 | Action props | `<state>ChangeAction` for state changes (`pressedChangeAction`, `valueChangeAction`), bare `action` for pure triggers. Signature `(next, details)`; sync or async; the library `await`s it in the state owner's `useTransition`. An uncontrolled owner whose dispatch has nothing to await (no action prop) writes its value urgently, and its content regions follow in a deferred render (2.3, 3.3). While something the library awaits is pending, a dispatch with an action is called in the event instead, so that it does not wait for unrelated work (2.3, 2.3.1). A failed action never removes the app: it is rolled back, what is around it stays (the open menu or dialog, the typed text), and the error goes to the nearest `ActionErrorProvider`, or to `reportError` without one (2.4, 2.4.3); an action that handled its own failure calls `details.reject()`, which rolls back and reports nothing (2.4.1). What a pure trigger or a `Form.Root` does with an activation that arrives while a promise of its own action is unsettled is the prop `whilePending` (`"run"` | `"ignore"`), default `"ignore"`; an ignoring part renders `aria-disabled="true"` meanwhile (2.5.1). **`fooAction` always means a function the component awaits, in a transition unless one would be held**, and a **request**: a change the library can still roll back. A change the library cannot hold is reported to an `on*` handler instead (row 11): `on<State>Change` or `on<Event>`, never an action. A continuous control adds `<state>CommitAction` once per gesture (Slider). A component whose input is a command rather than an interaction (Toast) exports a function next to its namespace (`toast`), not an event prop. |
| 3 | State model | `x` / `defaultX` / `xChangeAction`. The state owner holds committed state, optimistic state (`useOptimistic`, reducer form) and the transition. **Trigger parts render optimistic state; content regions render the deferred committed state** (`useDeferredValue`, 3.2). Uncontrolled state is committed after the action resolves, or urgently in the dispatch when there is no action prop (3.3); the latest dispatched action wins, and set-valued state without `exclusive` commits the changes whose actions resolved (3.3). "Transition by default" applies to library-owned state; browser-owned state (top layer, `<details open>`) is observed, not driven. An overlay's `open` has both, on one prop: `openChangeAction` is asked for a request and told a fact (a dismissal, `details.kind: "fact"`), which is adopted urgently and supersedes every request in flight (3.4 `adoptFact`, 3.9). |
| 4 | Exposure | One vocabulary in three forms: `data-pending` / `state.pending` / docs. Every data attribute a part emits has a same-named member in that part's state (4.1). Booleans by attribute presence. Hover/focus/active come from CSS pseudo-classes, not attributes. |
| 5 | ViewTransition | An animatable part renders `<ViewTransition default={transition}>` as its outermost node **only when `transition` is given**; with the prop absent it renders no boundary, because react-dom starts a document view transition for any boundary that mounts or is revealed in a transition commit, whatever `"none"` says. `transition` forwards React's own `default` shape and is static. For a top-layer part the boundary wraps **the top-layer element itself**, so a library-driven `showPopover()` / `hidePopover()` in a layout effect animates enter and exit in every engine. Library adds `fsui-<component>[-<change>]` transition types. Reduced motion handled in CSS. |
| 6 | Suspense | Consumers own Suspense boundaries. Library content regions are keyed off the deferred committed state, in a transition or in a deferred render, so suspending children keep the old UI and show as `data-pending`. |
| 7 | RSC and platform attributes | `"use client"` per source file; unbundled build (`tsdown` `unbundle: true`, verified to keep the directive); "JS-free" means no behaviour JS runs for the interaction and the markup works before hydration (the `<details>` Accordion); whether a part file is directive-free is a per-component fact recorded in its design doc. **There is no second, directive-free anatomy; "JS-free" means no behaviour JS on the native path and works before and without hydration, never "no client bundle"** (7.3). Attributes react-dom cannot express use lowercase pass-through, one module augmentation file, and a ref-based upgrade for `hidden="until-found"`. **Overlay Triggers render `popoverTarget`** (typed by `@types/react`, serialised camelCase by react-dom and lowercased by the DOM), not `commandfor` / `command`, **and no `aria-expanded` on an invoker**; JS-free mode DOM-writes `data-open`. |
| 8 | Experimental | `experimental_<feature>` props on the part that uses the feature (first customers: `popover="hint"`, `interestfor`, `focusgroup`, `interpolate-size`, `closedby`), spelled camelCase after the prefix (`experimental_focusGroup`); whole components that cannot exist without a flagged feature ship from `@funstack/ui/experimental`. No provider. |
| 9 | Layout | `src/<component>/` folders, kebab-case files, `index.ts` per component without a directive. Root entry plus per-component subpaths (`@funstack/ui/tabs`). Flat public type names (`TabsTabProps`, `TabsTabState`). |
| 10 | Tests | Every component test file covers: ARIA/roles, keyboard, sync action, async action with `data-pending`, optimistic + rollback, overlapping actions, suspending content, controlled/uncontrolled parity, `render`/function props. Shared helpers in `src/__tests__/helpers.tsx`. |
| 11 | Handlers (facts) and strings | A change the library cannot hold (the browser performed it before the library heard: a keystroke in a controlled text input, a toast that left) is reported to a **handler**, `on<State>Change: UrgentChangeHandler` or `on<Event>: UrgentHandler`, named as a handler precisely because it is not an action. **One rule for every `on*` handler the library defines**: called synchronously, outside any transition, not awaited, no pending state; it may return a promise; a returned promise's rejection and a synchronous throw go to `reportError`; no dev warning for a returned promise. The handlers: `onInputValueChange` (Combobox), `onValueChange` (OTPField), `onClose` (a toast). A state has one callback: a handler only when none of its changes is a request; an overlay's `open` has both kinds and one action (3.9). A state that is urgent **by design** (the Toast queue) is written through an imperative command dispatched from a microtask (section 2.6); a **mirror of a browser-owned validity fact** (`:user-invalid`, `validity`, Field) is urgent as well, with no consumer-facing action. Built-in UI strings are English defaults, always overridable through a function prop (section 11). |
| 12 | Anchored placement | Top-layer popups are placed by CSS Anchor Positioning through one shared helper (`internal/overlay/anchor-position.ts`): `side` is physical (`top` / `bottom` / `left` / `right`) or inline-logical (`inline-start` / `inline-end`, through `self-x-*`), `align` `start` / `end` is **inline-relative** on a horizontal side (`span-self-x-*`) and physical on a vertical one; **never a plain logical keyword** (it resolves against the root, not the popup's container) and **never a JS direction read to pick keywords**. `data-side` / `data-align` / `state.side` / `state.align` are the **resolved** placement while the popup is shown, read from `getComputedStyle(popup).positionArea` by a shared observer (`internal/overlay/use-resolved-placement.ts`), and the requested values otherwise. A point-placed popup (no anchor) reads the popup's computed `direction` once per open to mirror its insets (section 13). |
| 13 | Shipped CSS and CSP | Shipped functional CSS (section 12) may, besides selector-less at-rules, carry a rule whose selector matches only elements the library marks (`[data-fsui-…]`) and that either sets only a `--fsui-` custom property (Tooltip's skip-delay) or stands in for the part's own withheld inline style (12.1): shipped CSS covers placement and interaction timing, never visuals. A client-inserted `<style>` is **not** covered by the directive that allows inline `style` attributes: the library exports the SHA-256 of every shipped stylesheet (`@funstack/ui/csp`, `STYLE_SHA256`) for hash-based policies and one provider, `<CSPProvider nonce>`, for nonce-based ones, read by every part that renders a hoisted `<style>`. **A policy without `style-src-attr 'unsafe-inline'` has one switch, `<CSPProvider inlineStyles="after-hydration">`**: no library part renders a `style` attribute into server HTML, every part applies its style through the CSSOM after its own hydration, and until then a stylesheet the provider renders stands in for the constant styles and, under a nonce, a rule per instance for the values (a slider's percentage). No per-part opt-out. |
| 14 | Direction and locale | **Direction is the computed CSS `direction` of an element, read at the event**: no direction provider, no library `dir` prop (the native `dir` attribute passes through), no default. Only ArrowLeft / ArrowRight of a horizontal orientation mirror. Keys the browser handles on a native control stay native, engine differences included (RadioGroup in WebKit); Slider is the recorded exception. **Locale is a `locale` prop on the Root** of a component that formats or parses, `string \| readonly string[]`, default the runtime's locale: no locale provider, no `lang` or `navigator.language` detection. Locale never sets direction. The first date or time component reopens the locale rule (section 14). |
| 15 | Event log | Observing the library is not a component prop. One provider, `<EventLogProvider onEvent id>` (`@funstack/ui/event-log`), is called with an entry of plain data, `{ kind, component, state, value, reason, scope }`, for each request and each fact of the state owners below it: exactly where the owner's action or handler is or would be called, synchronously, outside any transition, not awaited. It never puts an owner on the awaited path and never changes a mode. Identity is `scope`, the `id`s of the providers above the owner. Every entry belongs to a component, never to a part. Covered: every state a component owns and asks about, the list of 16.5 (an overlay's `open`, and the values of the other components). A continuous control logs its commit, once per gesture. Text the user typed is never in an entry unless a provider around that control asks for it (`typedValues`), and a password or a one-time code never (16.7). Pure triggers have no entry yet. |

---

## 1. Composition model

### 1.1 Compound parts under a namespace

Multi-part components are exported as one namespace object whose members are the parts. The
namespace itself is not a component.

```tsx
import { Tabs } from "@funstack/ui/tabs";

<Tabs.Root defaultValue="general">
  <Tabs.List aria-label="Settings">
    <Tabs.Tab value="general">General</Tabs.Tab>
    <Tabs.Tab value="billing">Billing</Tabs.Tab>
  </Tabs.List>
  <Tabs.Panel value="general"><GeneralSettings /></Tabs.Panel>
  <Tabs.Panel value="billing"><BillingSettings /></Tabs.Panel>
</Tabs.Root>
```

A component whose **input is a command rather than an interaction** exports a plain function
next to its namespace, from the same subpath: `toast()` and `createToastManager()` beside
`Toast.Viewport` / `Toast.Root` / … (Toast). The namespace object stays parts-only, and the
function is never a handler: it enqueues, and the parts render what was enqueued.

Single-element components are plain components, no `.Root`:

```tsx
import { Toggle } from "@funstack/ui/toggle";

<Toggle pressedChangeAction={setFavorite}>Favorite</Toggle>
```

Part vocabulary (reuse these names; invent a new one only when none fits). Each component's
anatomy section says what the part renders there; this table fixes what the name means.

| Part | Meaning | Default element |
| --- | --- | --- |
| `Root` | Owns state, context and the transition. May render no DOM (overlays), a wrapper, the `<form>` itself (Form), the `<details>` itself (Collapsible) or a `div[role=group]` (NumberField); a Root that owns a form value but no visible form element renders exactly one `<input type="hidden">` when `name` is given (Combobox; one per value for a set: Combobox in multiple mode, MultiSelect). | `div` / `form` or none |
| `List` | Groups triggers and owns keyboard navigation between them. In Combobox and MultiSelect it is the ARIA `listbox` inside the `Popup` (a listbox may contain only options and groups, so the Popup is the container; MultiSelect's is `aria-multiselectable`). | `div` |
| `Item` | One entry in a multi-item component: Accordion's `details`, Menu's `button[role=menuitem]` with an `action`, ToggleGroup's `button[aria-pressed]` whose pressed state is the Root's. | `div` / `details` / `button` |
| `Trigger` / `Tab` | The interactive element the user acts on. MultiSelect's is the combobox itself, `button[role=combobox]`: the one Tab stop, the owner surface for `data-pending`, DOM focus with `aria-activedescendant` while the listbox is open. FileUpload's is a `label` around the visually hidden native `<input type="file">`, which is the control (the Slider exception below), so that it opens the picker before hydration. | `button` / `label` |
| `ContextTrigger` | A region whose `contextmenu` (right-click, the keyboard's context-menu keys, a library long-press for touch) opens the owner's `Popup` at the pointer (Menu). A plain element with **no role and no ARIA**; may share a Root with a `Trigger`. | `div` |
| `Panel` | Content region whose visibility is driven by library state (Tabs, Accordion, Collapsible). | `div` |
| `Popup` | Content that lives in the top layer. An overlay's content region: its children render from committed state in library mode. | `div[popover]` (Tooltip, HoverCard, Menu, NavigationMenu, Combobox, MultiSelect), `dialog[popover]` (Popover) or `dialog` (Dialog, AlertDialog, Drawer) |
| `Title` | Names a popup through `aria-labelledby` while it is mounted (1.1.1): an `h2[id]` whose level `render` changes (Dialog, AlertDialog, Drawer, Popover). Toast's is a `div[id]`, not a heading: a transient notification stays out of heading navigation. | `h2` / `div` |
| `Close` | A button that asks its owner to close. In an overlay (Dialog, Drawer, Popover) it is a pure trigger: an optional `action` runs first, and the close is `"activate"` (2.5.1). Toast's has no `action`, and its close is `"dismiss"` (2.2). | `button` |
| `Viewport` | The owner of a queue that a command fills (Toast): the region the queued entries render into. It plays the Root's role for the component, whose `Root` is one entry. | `section[popover=manual]` |
| `Link` | A navigation link the component knows about (NavigationMenu): inside a `Popup`, following it closes the panel (`closeOnActivate`, 2.5.1); anywhere else it is a plain link. | `a` |
| `SubmenuTrigger` | An `Item` of one menu that is also the `Trigger` of a nested Root (Menu). | `button[role=menuitem]` |
| `CheckboxItem` / `RadioItem` / `RadioGroup` | Checkable entries of a menu: a `CheckboxItem` owns a `checked` state, a `RadioGroup` owns a `value` that its `RadioItem`s select (Menu). State owners, not pure triggers: no `whilePending` (2.5.1). | `button[role=menuitemcheckbox]` / `button[role=menuitemradio]` / `div[role=group]` |
| `Chips` / `Chip` / `ChipRemove` | The selected values of a set-valued text control shown as removable entries (Combobox in multiple mode): the list, one entry per value (`value` required), and the button inside an entry that removes it. | `div` / `div` / `button` |
| `Tag` / `Remove` | An entry of a list the consumer owns, and the button inside it that removes it (TagGroup). `Tag` renders nothing while its removal is optimistic. FileUpload's `Remove` is the same button inside an `Item` of the library's list: it removes the file and cancels its upload. | `li` / `button` |
| `DropZone` | The area that takes a drop of files, and a paste of files while the focus is inside it (FileUpload). No role, not focusable: the owner's `Trigger` is the equal way without dragging, and is required. | `div` |
| `Retry` | A button inside an `Item` that runs the item's failed action again, rendered only while it has failed (FileUpload). | `button` |
| `Row` | The focusable element of an item that also holds other parts (Tree: the `treeitem`, beside the item's `Group`). | `div` |
| `Indicator` | Purely visual element that tracks state: the active tab marker; the fill of a Slider, Progress or Meter, sized by the consumer's CSS from the Root's custom properties. In a Tree `Row` it is the branch's chevron and also the pointer's target for opening and closing the branch (hidden from assistive technology; `design/components/tree.md` 1). | `span` |
| `Label` | Names the owner, in the form the owner's element needs: `<legend>` as the first child of a `<fieldset>` Root (RadioGroup, CheckboxGroup); `label[for]` for an input surface (Combobox, NumberField, a one-thumb Slider, Field's control) or a button surface whose forwarded click it turns into focus (MultiSelect's Trigger, as a label on a `<select>` focuses it); `label[id]` or `span[id]` referenced through `aria-labelledby` where the owner is a group or is not labelable (a multi-thumb Slider, a Field's group control, Progress, Meter). | `label` / `legend` / `span` |
| `Input` | A text field that is the owner's surface for `data-pending` and holds an urgent state (2.6): Combobox's `input[role=combobox]` (`inputValue`), NumberField's visible `input[type=text][inputmode]` (the draft text), which renders the hidden native number input right after it; OTPField's one `input[type=text][autocomplete=one-time-code]` (the code's text), which is also the form control and covers its Root with transparent text. | `input` |
| `Parent` | A mixed-state checkbox that controls a subset of a CheckboxGroup (`values`): its state is derived from the group's optimistic set and its click dispatches for the whole subset. Never submitted (no `name`). | `input[type=checkbox]` |
| `Option` | One choice: in a native `<select>` (optimistic `data-selected`, equal to the platform's `:checked`) or in a listbox (Combobox, MultiSelect: `div[role=option]`, never focused, `data-active` for virtual focus). | `option` / `div` |
| `Clear` | A `tabindex="-1"` button that empties a text field and dispatches the empty selection (Combobox). | `button` |
| `Empty` | Content the **library** shows only when a list has no mounted options and its results are neither stale nor loading (Combobox, MultiSelect). | `div` |
| `Status` | A loading fallback or hint inside a popup (Combobox, MultiSelect). Outside the `List` it is `role="status"`; **inside** the `List` it is the Suspense fallback, renders `role="none"` and marks the list as loading (`aria-busy="true"`, `Empty` hidden, nothing announced). | `div` |
| `Value` | The element that shows the current value. Select: the `<selectedcontent>` the browser fills, with **no `children` prop** (7.4). MultiSelect: a `span` inside the Trigger that renders the selection from function `children` (the consumer's names; the library knows only the labels of options it has seen) or a `placeholder`. Slider, Progress, Meter: a `span` (Progress / Meter: `aria-hidden` by default, the same text is in `aria-valuetext`). | `selectedcontent` / `span` |
| `Track` | The rail of a Slider (owns pointer interaction and is the geometry reference for pointer math) or of a Progress / Meter bar (no interaction). | `div` |
| `Slot` | One character position of a code drawn from the owner's single input (OTPField, explicit `index`): `aria-hidden`, never focusable and never the pointer's target. Not a separate input. | `span` |
| `Thumb` | A draggable value handle (Slider, one per value, explicit `index`): a styled element **containing** a visually hidden native `<input type="range">`, which is the focusable, labelled, form-participating `slider`. | `span` + `input[type=range]` |
| `Increment` / `Decrement` | `button[type=button][tabindex=-1]` that steps a numeric value, with press-and-hold (NumberField); natively `disabled` when the next step would change nothing. | `button` |
| `Form` | A form whose successful submission completes the component's interaction (Dialog, AlertDialog). | `form` |
| `Cancel` | The safe answer of an AlertDialog: a close button that is the default initial focus target (`Dialog.Close` under another name). | `button` |
| `Action` | The confirm button of an AlertDialog: a close button whose `action` runs first in its own transition and that, with `action`, is no native close invoker. Not Toast's `Action`, which is a toast's own button. | `button` |
| `Control` | The native form control a Field labels and describes (`input`, or `textarea` / `select` through `render`), inside a Field or alone (outside a `Field.Root` it is the plain control, nothing added). Any FUNSTACK form control inside a `Field.Root` plays the same role through `useFieldControl` (3.8). | `input` |
| `Description` | Describes the owner through `aria-describedby`: a `p[id]` the owner (Dialog, AlertDialog, Drawer, Popover, Toast; a Field's control) references only while it is mounted (1.1.1; field-form.md 4.2). | `p` |
| `Error` | The message for a Field's current constraint violation: `div[id]`, rendered only while an error is shown and referenced through `aria-describedby` while it is; no live region, no `role`. | `div` |
| `Submit` | A form's submit button with the form's `data-pending` (2.7). | `button[type=submit]` |
| `GroupLabel` | Names a `Group` (or a `RadioGroup` in Menu) through `aria-labelledby`, while it is mounted (1.1.1). Not `Label`, which names the component's owner. | `div` |
| `Button` | A pure-trigger `button` with a bare `action` and its own `data-pending`. The general one is the single-element `Button` (`@funstack/ui/button`; `whilePending`, 2.5.1), which is also a Toolbar's command button: the Toolbar has no button part, and every library button-like part reads `ToolbarContext` so that a disabled one stays focusable there (3.6). | `button` |
| `Image` | A picture the owner shows while it is available, mirrored as a load `status` (Avatar): an `<img alt="">` rendered from the server render on, unmounted once its source failed; the owner carries the name. Never an `onLoad` prop of the library's (react-dom's commit wait, `design/components/avatar.md` 5). FileUpload's is the preview of an image file inside an `Item`, from an object URL the library makes and revokes. | `img` |
| `Fallback` | What the owner shows in an `Image`'s place: rendered until the image has loaded, **under** it (the consumer's CSS stacks them), so nothing is swapped while it loads (Avatar). | `span` |
| `Group`, `Separator`, `Arrow` | Structural or decorative. There is no `Header` part: a heading goes inside the `Trigger` (Accordion). `Separator` is an `<hr>` by default and renders `role="separator"` itself, so a `render` element of another tag is a separator too (`Select.Separator` is the exception: it must stay an `<hr>` and writes no role); inside a Toolbar it carries `aria-orientation` perpendicular to the toolbar's. The standalone single-element `Separator` (`@funstack/ui/separator`, directive-free) takes `orientation` and `decorative` (`role="none"`, no `aria-orientation`, `data-decorative`; the one spelling allowed inside a listbox). | as named |

There is deliberately **no `Portal` and no `Positioner` part**: the Popover API puts content in the
top layer and CSS Anchor Positioning places it, so the platform does both jobs (see
`docs/research/popover-anchor-tooltip.md`).

Each part renders at most one DOM element. Parts never render wrapper elements the consumer did
not ask for; this is also what keeps `<ViewTransition>` "before any DOM node" (section 5).
One exception (Slider): a part whose platform control cannot be its styled element renders
the control as a **visually hidden child** of its one styled element (`Slider.Thumb`): `ref`
goes to the styled element, a documented `inputRef` to the control, and the props the control
needs (`name`, `form`, the `aria-label` / `aria-labelledby` / `aria-describedby` trio) are
listed as forwarded to it rather than landing on the styled element.
`FileUpload.Trigger` uses the same exception: a `<label>` with the visually hidden file input inside it.
A second exception (NumberField, DateField): a part whose user surface is itself a native input and
whose form control must be a different element renders the control as a **visually hidden
sibling immediately after it** (`NumberField.Input`, `DateField.Input`): `ref` goes to the visible input, a
documented `hiddenInputRef` to the control, and the props the control needs (`name`, `form`,
`min`, `max`, `step`, `required`) are listed as forwarded to it.
MultiSelect uses the same exception for constraint validation only: `MultiSelect.Trigger`
renders a visually hidden one-option `<select>` immediately after its button while `required`
is set or its Field has a message of its own (`validate`, a server error) (the **validity element**, `design/components/multi-select.md` B.10), with no `name`,
no props and no `ref` of its own, because neither a button nor a hidden input can hold
validity.
A third exception (Combobox): a `Root` that has no element of its own renders the form
value as hidden inputs, one for a single selection and **one per value** in multiple mode
(`design/components/combobox.md` 15.8); they are form plumbing, take no `ref`, `className` or
`render`, and sit before the children, outside every `<ViewTransition>`. MultiSelect's Root
does the same, one per value (`design/components/multi-select.md` B.10), and so does FileUpload's
with `uploadAction`, one per uploaded file (`design/components/file-upload.md` 7).

#### 1.1.1 Referenced only while mounted

An owner references an optional part's id (`aria-labelledby`, `aria-describedby`,
`aria-controls`) **only while that part is mounted**, so no IDREF names a missing element
(#217, #218, #236). The rule covers: the Popup of Dialog, AlertDialog, Drawer and Popover and
the Toast Root → `Title` and `Description` (a Toast Description that renders nothing is not
mounted); `Menu.Group`, `Menu.RadioGroup`, `Combobox.Group`, `MultiSelect.Group` →
`GroupLabel`; a `Menu.Popup` → its `Menu.Trigger` or `Menu.SubmenuTrigger` (a menu opened only
from a `Menu.ContextTrigger` has none); a Field's control → `Field.Label`, `Field.Description`,
`Field.Error` (`design/components/field-form.md` 4.2); `Combobox.Input`, `Combobox.Trigger` and
`MultiSelect.Trigger` → the `List` through `aria-controls` (the List is not rendered while the
popup is closed, 3.7); a `Tabs.Tab` → the `Tabs.Panel` of the same `value` through
`aria-controls` (an unselected panel is not rendered by default, and the newly selected one is
not rendered while the switch is pending).

- **Combobox `aria-controls`.** Closed, the combobox elements carry no `aria-controls`; open,
  they name the List. The APG combobox pattern asks exactly this ("`aria-controls` only needs
  to be set when the popup is visible"), and the ARIA editor's draft lists `aria-controls` on
  `combobox` as supported, no longer required (w3c/aria#1335). ARIA 1.2's unconditional "MUST"
  cannot be met by a popup that is not rendered (a dangling id refers to nothing), and its
  fallback table maps a missing combobox `aria-controls` to "no mapping". axe accepts both
  shapes on a collapsed `role="combobox"` (`aria-expanded="false"` exempts it from
  `aria-required-attr` and from the idref check of `aria-valid-attr-value`), but has no such
  exemption for the Combobox Trigger, a `button` that renders no `aria-expanded` (a
  `popovertarget` invoker, 7): its dangling id was a critical `aria-valid-attr-value`. **On
  open** the List registers in the commit that mounts it, before the popup is shown, so the
  reference is in place before `aria-expanded` becomes `"true"`. Two states still expose an
  expanded combobox without it: the close commit of a `Combobox.Popup transition`, which
  unmounts the List inside the view transition while `aria-expanded` stays `"true"` until the
  `toggle` task (about one frame, the popup already hidden), and a List behind a Suspense
  boundary of the Popup's own content that shows its fallback (axe `aria-required-attr`). Render
  the List outside any Suspense boundary of the Popup's own (suspend inside the List, where
  `Status` goes) for the reference to exist whenever the listbox is shown.
- **Tabs `aria-controls`.** A Tab names its Panel while that Panel is mounted, whatever the
  Tab's `aria-selected` (#241). The state this exists for is a pending switch: `aria-selected`
  is optimistic and the Panel is committed (2.3), so the optimistic tab is selected before its
  panel exists. Selection is the feedback and is announced at once; the reference is a fact
  about the document and waits for the commit that mounts the panel, the same split as the
  combobox, whose `aria-expanded` and `aria-controls` both wait for the List. Meanwhile the
  previous tab, unselected, still names the previous panel, which is still on screen, and the
  optimistic tab names nothing: it never borrows the previous panel, which is labelled by the
  other tab. The reference arrives in the commit that mounts the panel, before paint. A
  rejected or vetoed switch never mounted the panel and changes no reference. `role="tab"`
  does not require `aria-controls` (ARIA 1.2), the APG tabs pattern sets it on a tab for a
  panel that is in the document (its examples never unmount one), and axe checks the id of a
  selected tab only (`aria-selected="false"` is exempt), which is exactly the pending state.
  Details: `design/components/tabs.md` 6.
- **Mechanism.** The part registers with its owner from a layout effect (`usePartPresence`,
  `internal/use-part-presence.ts`; `useKeyedPartPresence` where the owner has one part per key,
  the Tabs Panels by `value`); the owner emits the token while one is registered. A key
  with nothing to reference is **omitted** from the owned layer, never set to `undefined`
  (which would remove the consumer's own tokens, 1.2).
- **Server HTML and hydration.** Until the owner's first commit every part counts as mounted:
  the server cannot know whether a part rendered after the reader exists, and the hydration
  render must match the server HTML. The server HTML therefore references every part (a
  Title rendered with a JS-free Dialog keeps its token for no-JS pages); the owner's layout
  effect settles the real presence before the first paint, and the drop is a post-hydration
  render (no mismatch, no warning). A page without the part references a missing id until
  hydration. Tabs follows the general rule: its server HTML names every tab's panel, the
  selected one present and the others exempt as unselected. **Exception: the Combobox and
  MultiSelect List.** These components are
  library-mode only, so a closed Popup renders no children (nothing, or a hidden `<Activity>`
  that the server does not serialise), and the Root knows at render whether the List can
  exist. Their Roots seed the List presence with the committed open state
  (`usePartPresence(popover.committed)`): closed server HTML has no `aria-controls` (no
  dangling id before hydration or on a page never hydrated), `open` / `defaultOpen` server
  HTML renders the List and references it, and the hydration render reads the same state, so
  it matches. A closed client mount skips the settling render too.
- **Hidden content.** A part hidden by `<Activity mode="hidden">` or by a Suspense boundary
  that suspends again loses its token while hidden (its layout effects disconnect) and gets it
  back when shown. An owner that itself first mounts inside a hidden `<Activity>` (a group in a
  closed `keepMounted` popup) runs no effects there, so it keeps the server-HTML assumption until
  it is first shown; the content is hidden, so nothing is exposed meanwhile.
- **Cost.** An owner mounted on the client without one of its parts renders once more in the
  mount commit (the presence settling), synchronously and before paint.
- **Kept as they are**, each with its reason:
  - Progress and Meter Root → `${id}-label` (`design/components/progress.md` 8): Server
    Components, which cannot register without becoming client modules; the dangling token is
    skipped by accname and falls through to `aria-label`.
  - `aria-controls` of the NumberField step buttons names the Input, which is always rendered.

### 1.2 Element polymorphism: `render`

Every part that renders an element accepts `render`. Element form replaces the default element;
the library merges its props into it. Function form hands the props and the part's state to the
consumer, who spreads them.

```tsx
// Element form: a Tab that is a router link.
<Tabs.Tab value="docs" render={<Link href="/docs" />}>Docs</Tabs.Tab>

// Function form: full control over the element and its content.
<Toggle
  render={(props, state) => (
    <button {...props}>{state.pressed ? <StarFilled /> : <StarOutline />}</button>
  )}
/>
```

Rules for the element passed to `render` (same as Base UI):

- A custom component must accept `ref` as a prop (React 19; no `forwardRef`) and spread the
  received props onto its DOM node.
- **A lazy element is the element it resolves to.** A Server Component's element prop can
  reach a part as a lazy wrapper (`$$typeof` `react.lazy`: the dev Flight stream of `next dev`
  sends one for a chunk that was blocked), which `isValidElement` rejects. Every reader of
  `render` goes through `resolveRender` (`internal/render-element.ts`), which calls the lazy's
  initializer (`_init(_payload)`) through nested lazies and returns the value unflattened. This
  relies on **undocumented React behaviour**: the lazy object's shape, shared by the Flight
  client's wrapper and `React.lazy` and read the same way by React's reconciler and `Children`;
  `render-lazy.test.tsx` pins it with both a Flight-shaped wrapper and a real `React.lazy`, so a
  React change fails the suite. A pending outermost lazy suspends the part through `use()` on
  the thenable it throws; a nested lazy's thenable is thrown as is (a plain Suspense
  suspension); a rejected one throws its error. The parts that
  read `render.type` / `render.props` themselves (`Button`, `Combobox.Input`,
  `NumberField.Input`, `Avatar.Image`) resolve it first. `children` and other node props need
  nothing: React renders a lazy node itself.
- A `render` that is neither an element (after that resolution), a function nor `undefined`
  (`null`, a string, an array, a lazy that resolved to one, a component passed without JSX such as
  a `React.lazy` or `memo` component) renders the default element and **warns once in
  development** (`renderElement`; the call sits behind `isDev`, so the text is not in a
  production bundle).
- A part whose default element is a **native input** (`Checkbox`, `Switch`, `RadioGroup.Item`)
  must stay an `<input>` of the same `type`, and a group Root that is a `<fieldset>`
  (`RadioGroup.Root`) must stay a `<fieldset>` (legend naming, `disabled` inheritance and
  `.form` depend on it), and Select's parts must keep their native elements (`Root` a
  `<select>`, `Trigger` a `<button>`, `Value` a `<selectedcontent>`, `Option` an `<option>`,
  `Group` an `<optgroup>`; the parser, the picker and `<selectedcontent>` cloning key on the
  element): `render` may substitute a styled element or a wrapper component that
  renders one, never a `<button>` or `<div>`. The shared hook warns in development when the
  mounted node has the wrong tag or `type`. The input is a void element, so it
  has no children; visual indicators are **sibling parts** (`Indicator`) that receive the same
  state attributes. Replacing the element would lose form participation, validation, reset, label
  activation, native radio keyboard handling and RTL mirroring (`docs/research/form-controls.md`).
- Field and Form: `Field.Control` must stay a native form control (`input`, `textarea`,
  `select`), `Field.Label` a `<label>`, `Form.Root` a `<form>`, `Form.Submit` a submitter (a
  `<button>` or `<input type="submit">`). Inside a `Field.Root`, a control's `id` is **owned by
  the Field** (the Label's `for` must point at it; a consumer `id` on the control warns).
- `className`: the library's and the element's are concatenated. `style`: merged, element wins.
- Event handlers the library installs (for example `onClick` on a `Tab`): both run, the element's
  first, then the library's. v0 provides no way to cancel the library's handler from there.
  **One exception: the click of an unavailable part** (disabled, or ignoring while pending)
  runs no `onClick` at all, the element's included, and is cancelled (3.6.2).
- **`type`** is set only where it applies: `type="button"` is emitted for a `<button>` and
  omitted for `render={<a href />}` or any other **host** element. A **component** `render`
  element (`render={<MyButton />}`) receives `type` too: the part cannot see what it renders, a
  missing `type` on a component that renders a `<button>` inside a form is a silent submit, and
  an ignored `type` on one that renders a link is harmless. The predicate is
  `rendersButton(render)` (`internal/render-element.ts`): `true` for no `render`, the function
  form, a host `"button"` and any component element.
- **`disabled` on a button-like part** depends on who acts on the click. One helper decides it
  for every such part, `Button` and `Form.Submit` included: `disabledButton(render, disabled,
  { handlesClick?, alwaysFocusable? })` in `internal/render-element.ts`, which returns the
  owned `disabled` / `aria-disabled` keys of the branch it chose (`props`) and whether invoker
  attributes may render (`invoker`). When the element is unknown, each attribute takes the
  choice that is harmless if the guess is wrong. The rule
  (`design/components/button.md` 17 lists the parts):
  - **Native `disabled`** on a host `<button>` (no `render`, the function form), and wherever
    the click's effect is the **browser's own** (`handlesClick: false`: a submit, a reset, a
    JS-free invoker command) and the element **may be a button** (a host `<button>` /
    `<input>`, or a component). Only native `disabled` stops a submission or a command before
    hydration and blocks implicit submission. The browser-run parts are `Form.Submit`, a
    JS-free command Trigger / Close, and a `Button` whose `type` is `"submit"` / `"reset"` (by
    default with `formAction`) or that carries `commandfor` / `popoverTarget`, with or without
    `action`.
  - **`aria-disabled="true"` with a cancelled click** in three cases only: the element
    certainly cannot be natively disabled (a host `<a>`, `<div>`: native `disabled` means
    nothing there and would expose an enabled link to assistive technology); the part's **own
    click handler is the action** and the element is not certainly a host `<button>` (a link
    or component render of `Button` with `action`, Toggle, ToggleGroup.Item, Menu.Trigger,
    Combobox.Trigger / Clear, NumberField.Increment / Decrement, Toast.Action / Close, and the
    Close and Trigger parts of Dialog and Popover in the modes where they handle the click); or
    the pattern or the consumer asks for a focusable disabled control (`alwaysFocusable`:
    every library button-like part inside a Toolbar, 3.6; a `Button` with
    `focusableWhenDisabled`; a menu item; `SubmenuTrigger` through `usePopoverTrigger`'s
    `submenuItem`). The handler is what makes `aria-disabled` safe: it
    returns before dispatch and `preventDefault()`s.
  - A part with no click handler of its own (`Form.Submit`, a JS-free command Trigger / Close)
    that lands in the `aria-disabled` branch on a host link installs one while disabled that
    only cancels the click (`cancelClick`), so a disabled link never navigates after hydration;
    before hydration nothing stops a link.
  - In the `aria-disabled` branch a disabled **invoker also owns its invoker attributes
    (`popoverTarget`, `commandfor`, `command`) as `undefined`**: `aria-disabled` has no
    behaviour, and a disabled component render spreading onto a real `<button commandfor
    command>` would otherwise be a live invoker in the server HTML before hydration.
  - The part owns `aria-disabled` only where it computes it (that branch, or a pending pure
    trigger); on a host button outside it an `aria-disabled` in the part's own props passes
    through. Wherever it comes from, an `aria-disabled="true"` in the part's props makes the
    part unavailable: it refuses the click (3.6.2 rule 4).
  - When `disabled` and a pending pure trigger's `aria-disabled` (3.6) meet on a natively
    disabled element, native `disabled` wins and no `aria-disabled` is rendered
    (`pendingAriaDisabled` in the same module).
  - **A native `disabled` that turns on while the element has focus waits for the blur**: the
    part renders as in the `aria-disabled` branch until then (`useButtonRender`, 3.6).
- Library-controlled attributes (`role`, `aria-*` *state* the part computes such as
  `aria-pressed` / `aria-selected`, `id` wiring, `data-*` state) win over the element's, with one
  carve-out: ARIA id-reference lists (`aria-labelledby`, `aria-describedby`, `aria-controls`,
  `aria-owns`) are **merged as token lists**, the element's tokens first, so a trigger can be
  described by more than its tooltip. **Everything else, the element wins**, including `aria-*`
  and `data-*` props that merely pass through the part from its own props: a `render` element's
  `aria-label` beats `<Tabs.Tab aria-label>`; only attributes the part itself computes are
  library-controlled. Merge order is therefore: part pass-through props, then the `render`
  element's props, then library-controlled attributes on top.
- **Library-controlled keys are owned, not merely preferred**: a key the
  part computes always wins *even when its computed value is `undefined`*, in which case the
  attribute is removed rather than falling back to the element's value. A `render` element can
  therefore never re-introduce `name`, `data-open`, `aria-disabled`, `aria-pressed` and the like.
  **`disabled` is owned by every part that takes a `disabled` prop**: a `render` element cannot
  re-enable a part the consumer disabled (`disabled={false}` there does nothing). It can
  disable one: **a `render` element's `disabled` is read by the part and joins the part's own**
  (3.6.2), so `render={<Menu.Item disabled />}` and `render={<button disabled />}` disable the
  part. Either way the prop, the native attribute, `data-disabled`, `state.disabled` and the
  no-dispatch rule always agree.
  Rationale: a second writer for a state attribute would leave stale ARIA that keyboard and AT
  navigation read (an `aria-disabled="true"` from the element outliving the library's
  `undefined`), and `name` on `<details>` would silently change exclusive-group membership.
  The part's documentation lists its owned keys.

Rejected alternatives:

- `asChild` (Radix, Ark): relies on `cloneElement`, hides the prop merge, and the "single child"
  constraint fights `children`-as-function. `render` is explicit about which props land where.
- `as` (Headless UI): cannot carry props for the substituted element and makes the prop type a
  generic that every consumer pays for in inference time.

### 1.3 `className`, `style`, `children` as functions of state

Each part has a `State` object (section 4). `className`, `style` and `children` accept either a
plain value or a function of that state. A part that renders a **void element** (`<input>`) has
no `children` prop at all: it is omitted from the props type rather than accepted and ignored.

```tsx
<Toggle
  className={({ pressed, pending }) => clsx("fav", pressed && "fav-on", pending && "fav-busy")}
  style={({ pending }) => ({ opacity: pending ? 0.6 : 1 })}
>
  {({ pending }) => (pending ? <Spinner /> : "Favorite")}
</Toggle>
```

Data attributes (section 4) are the primary styling hook; function props exist for the cases CSS
cannot express (swapping content, computing a class from several states). Three function-capable
props is a wider surface than Base UI's `render`-only approach; the cost is accepted because
`{({ pending }) => ...}` is the shortest possible spelling of the library's defining feature.

Where a part has functional styles of its own, they sit under the `style` prop: the consumer's
entry wins per property. Under `<CSPProvider inlineStyles="after-hydration">` the merged `style`
is not in server-rendered HTML and is applied when the part has hydrated (12.1).

### 1.4 Refs

`ref` is an ordinary prop on every DOM-rendering part and is attached to the rendered element.
The library merges it with its own internal ref. Callback refs may return a cleanup function (React
19) and the library's own callback refs always do.

```tsx
const tabRef = useRef<HTMLButtonElement>(null);
<Tabs.Tab ref={tabRef} value="general">General</Tabs.Tab>
```

Parts that render no DOM (`Tooltip.Root`) do not accept `ref`.

**Merged refs.** The ref a part puts on its element (the library's own refs, the consumer's `ref`
and a `render` element's ref) is one callback built by `mergeRefs` (`internal/merge-props.ts`):
by `useRender`, `useMergedRefs` (`internal/use-merged-refs.ts`) or `mergeRenderRef`. It is
handed to the `render` element, and a component there may call it React-18-style: react-router's
`Link` merges refs with a new function on every render and returns no cleanup, so React calls
the part's ref with `null` and then with the same element on every re-render (#243). The merged
callback normalises that, so the inner refs (the library's cleanup-style callbacks, which never
take `null`) only see real attach and detach transitions:

- An attach of the element already attached does nothing.
- `null` is a pending detach. It completes in a microtask, or earlier, before the next real
  setup of any ref. An attach of the same element before then cancels it: a re-attach runs no
  cleanup and no setup, registers no second Trigger and adds no listener.
- **Every real setup runs after all pending detaches**, as in a React commit (every detach,
  then every setup). So a remounted part's old cleanup can never undo its successor's setup:
  a keyed Trigger under the same Root, a state setter used as a ref, or a new inner ref on the
  same element. The cost: a part that only re-attaches in the same commit as another part's
  mount, after it, gets one cleanup and one setup, as React 19 gives a changed ref. That cannot
  loop, because the follow-up render only re-attaches.
- An attach of another element first completes the old element's detach, at once.
- Each inner ref is called once per element, however many merged callbacks hold it there.
- The cleanup that React 19 calls still detaches at once.
- A throwing cleanup does not skip the others: all of them run, and the first error is
  rethrown. When a setup's flush meets one, the error is rethrown in a microtask and the setup
  still runs. A throwing inner ref leaves the refs before it detached.

So no internal callback ref reaches an element unmerged when that element may be a component:
`useMergedRefs` wraps even a single callback ref. Only object refs, the consumer's and render
element's own refs on a part that has no library ref (`mergeRenderRef`), and the one ref of a
`useRender` part with no `render` (its own host element, which React calls the React 19 way;
none gives no ref), pass through as they are. Calling a ref with `null` is still legal in React 19. Every part with `render` is swept with
such a component in `src/__tests__/render-sweep.test.tsx`; the real react-router `Link` rows are
in `src/__tests__/old-style-ref.test.tsx`.

### 1.5 Native prop pass-through

A part's props type is the rendered element's props (`ComponentPropsWithRef<"button">`) minus the
props the part owns. **An event the part listens to in prop form is the part's: its `on*` key is
omitted from the type.** One test decides it, with no judgement about what the handler does:
the part passes that `on*` key to its element in at least one mode. So the key is omitted

- **in every mode**, also where the handler is installed in one mode or context only (the
  roving handlers of a standalone `ToggleGroup.Root`, `Menu.Trigger`'s `onPointerMove` inside a
  Menubar, `Dialog.Trigger`'s `onPointerDown` in non-modal JS-free mode, a cancelled click that
  exists only while the part is disabled, as on `Form.Submit`);
- **whatever the handler does**: it dispatches the action, moves focus, cancels the default, or
  only records a fact for a later event. There is no "chained" kind of handler that stays.

The reason is the "no handlers" rule (2.6), not the merge: `mergeProps` runs every handler it
is given, so a consumer handler would not be lost. But the part's API for the event is its
action prop or its documented behaviour, what a consumer's handler may cancel or rely on
there is in no part's contract, and a key that is typed in one part and not in its neighbour
for a reason only the source shows is the inconsistency this rule removes. A consumer who
needs the raw event has two supported routes: a handler on the `render` **element**
(`render={<button onPointerDown={…} />}`; 1.2: both run, the element's first), or `ref` and
`addEventListener`.

A part that attaches its listeners through `addEventListener` on its ref instead (section 7.4;
Tooltip does this because its hover/focus handlers are feature-detected away when
`interestfor` is native) omits nothing, and the consumer's `on*` props for those events pass
through and run independently. That route is for the cases of 7.4, not a way to keep a key in
the type, with one exception: **a focus-leave listener on a container.** A part that only
contains the focusable elements (it is not one itself) and must see focus leaving them listens
to native `focusin` / `focusout` on its ref, so the consumer's `onFocus` / `onBlur` on that
container stay theirs and are not owned. The container has no focus behaviour of its own for a
consumer handler to cancel or rely on (the 2.6 concern above), and owning the keys would take
away the consumer's only prop-form way to watch focus within their own content. Parts that do
this: `NavigationMenu.Item` (navigation-menu.md 6) and the Popup of Combobox and MultiSelect
(`usePopupFocusLeave`, combobox.md 5.4 and 7.1). A part whose own element takes focus (an Input,
a Trigger, `Combobox.Chips`) installs prop-form handlers and owns the keys as usual.

```ts
// `onClick`, `onKeyDown` and `onFocus` are the Tab's: it passes them to its element.
export interface TabsTabProps
  extends Omit<ComponentPropsWithRef<"button">, "onClick" | "onKeyDown" | "onFocus" | "className" | "style" | "children"> {
  value: string;
  disabled?: boolean;
  className?: string | ((state: TabsTabState) => string | undefined);
  style?: CSSProperties | ((state: TabsTabState) => CSSProperties | undefined);
  children?: ReactNode | ((state: TabsTabState) => ReactNode);
  render?: RenderProp<ComponentPropsWithRef<"button">, TabsTabState>;
}
```

**Owned keys are omitted from the props type, in every part.** A key the part writes itself in
at least one mode (1.2: its `role`, the ARIA state it computes such as `aria-selected`,
`aria-pressed`, `aria-expanded`, `aria-orientation`, `aria-disabled` on a part that takes
`disabled`, `aria-readonly` on a part that carries the read-only mark (3.6.1 rule 9), `type`, a roving `tabIndex`, the invoker attributes `commandfor` / `command` /
`popoverTarget` / `popoverTargetAction` of a Trigger or Close part, `popover` and `open` on a
Popup, `name` and `open` on a `<details>`, `focusgroup` on a container that takes
`experimental_focusGroup` and `focusgroupstart` on its items) is removed from the type **in
every mode**, so passing it is a type error rather than a prop that is silently overwritten or
removed. One props type per part: a key owned in one mode only is still omitted, and the part
then owns it **in the other modes too, as `undefined`**, wherever a consumer's value would
work against the part (`focusgroup` with the flag off: it would put the browser's arrow-key
handling beside the JS engine's on one container). Three kinds of key stay in the type:

- an ARIA id-reference list the part **token-merges** (`aria-labelledby`, `aria-describedby`,
  `aria-controls`, `aria-owns`; 1.2), because the consumer's tokens take effect;
- a key the part only **removes** in one branch and otherwise passes through (`Button`'s
  `commandfor` / `popoverTarget`, which are the consumer's own and are dropped while disabled);
- a key owned only in a context the type cannot see (a control's `id` inside a `Field.Root`,
  which warns in development instead).

A part never omits a key it does not own (`Avatar.Root` owns `aria-labelledby`, always absent:
the name is `alt`). What a `render` **element** carries is not the part's props and follows
1.2. Each part's JSDoc has an "Owned keys" line, and the list equals the `Omit` of its props
type plus the `data-*` attributes and the three kinds above.

**What the type error covers.** TypeScript checks a JSX attribute against the props type only
when its name is an identifier. A **hyphenated** attribute (`aria-*`, `data-*`) that the props
type does not declare is accepted in JSX without an error, so:

| Where the key is written | Identifier key (`role`, `tabIndex`, `type`, `onClick`, `focusgroup`) | Hyphenated key (`aria-selected`, `aria-disabled`, `aria-orientation`) |
| --- | --- | --- |
| A JSX attribute (`<Tabs.Tab role="link">`) | type error | **compiles** |
| An object literal typed as the props (`const p: TabsTabProps = { … }`) | type error | type error |

The omission is therefore complete for identifier keys and, for hyphenated keys, reaches
typed objects but not inline JSX. No type-level trick closes the gap without
giving up `data-*` and `aria-*` pass-through, so the rule does not depend on it: **at runtime
the library's value wins** (1.2). An owned key that slipped through is overwritten, or removed
where the part computes `undefined`, in every mode in which the part writes it; in a mode in
which the part does not write the key it reaches the element, which is unsupported and not
warned about. The library's type rows follow from this (`testing.md`, "Types"): an identifier
key is pinned with `@ts-expect-error` on a JSX attribute, a hyphenated key with
`@ts-expect-error` on an **object literal typed as the props** (a JSX row for a hyphenated key
would be an unused directive). The runtime half is `mergeProps`'s own rows (an owned key beats
the pass-through props and the `render` element, an owned `undefined` included); parts need no
row each.

DOM event props the part does *not* use (say `onPointerEnter` on a `Tab`) pass through untouched.
They are the platform's API, not the library's; the library neither documents nor wraps them. See
section 2.6 for what this means for the "no handlers" rule.

---

## 2. Action props

### 2.1 Naming

| Kind | Name | Receives | Examples |
| --- | --- | --- | --- |
| State change | `<state>ChangeAction` | `(next, details)` | `pressedChangeAction`, `valueChangeAction`, `openChangeAction` |
| Pure trigger (nothing to change) | `action` | `(details)` | `<Button action>`, `<Menu.Item action>` |
| Pure trigger that carries a value, named after its event | `<event>Action` | `(value, details)` | `completeAction` (`OTPField.Root`): the code became complete. Nothing changes that could be rolled back (the value is already the state's, urgent); the action is a request about that value, run in the owner's transition, awaited, with `data-pending`. Used where a bare `action` would read as a form's `action` or where the trigger is not a part the user presses. No `whilePending` (2.5.1). |
| Removal of an item the consumer owns | `removeAction` | `(value, details)` | `TagGroup.Root`: the user removed a tag. The library holds no list, so there is no state to name: it hides the item optimistically while the action runs and shows it again on a rejection, or when the consumer still renders it after the action settled (`design/components/tag-group.md` 3). `FileUpload.Root` has the same prop for a file that is uploaded; its list is the library's, so the item is dropped when the action resolves. |
| A long request about something the user gave | `uploadAction` | `(file, details)` | `FileUpload.Root`: upload one file. Awaited, with pending state, refusable, with the errors of 2.4, but **never in a transition** (2.3, "An action that runs for long"). Its `details` also has `signal` and `reportProgress`. A string it returns is the file's form value (2.7). |
| Commit of a continuous state | `<state>CommitAction` | `(next, details)` | `valueCommitAction` (Slider): once per gesture (pointer release, key press, platform change), awaited in the owner's transition like a change action; the step action `<state>ChangeAction` runs per step. For a continuous control the commit action is the state owner's dispatch (section 3.3). **A text control has the commit alone** (`TextField`): one edit, from the first keystroke to the blur or the commit key (Enter in an `<input>`, Ctrl+Enter or Cmd+Enter in a `<textarea>`), is the gesture; its steps are keystrokes, which are facts and have no action, so there is no `valueChangeAction` there. |
| Fact about a state (the library cannot hold the change) | `on<State>Change` | `(next, details) => void` | `onInputValueChange` (Combobox), `onValueChange` (OTPField): a controlled text input's text, which React requires to be urgent. Only for a state **none** of whose changes is a request ("One state, one callback", below). **Not an action** (the handler rule below). Type `UrgentChangeHandler`. |
| Fact with no state | `on<Event>` | `(details) => void` | `onClose` (a toast, `toast({ onClose })`): the toast left. Same rule. Type `UrgentHandler`. A callback for something that already happened is never an action. |

The state name in `<state>ChangeAction` is exactly the controlled prop's name, so the three props
of a controllable state always read as a set: `pressed` / `defaultPressed` /
`pressedChangeAction`. This mirrors the `on<State>Change` convention consumers already know from
Radix and Base UI, with the React docs' `Action` suffix.

**The suffix is the contract**: a prop named `action` or
`<anything>Action` is **always** a handler the component runs in a transition, sync or async,
awaited, with pending state (one prop, `uploadAction`, is awaited outside a transition: 2.3); and it is always a **request**: called before the change is
committed, its outcome decides the state, and a rejection or a controlled parent that does not
adopt rolls the UI back. A reader who sees `Action` may rely on that without opening the type.

**The one exception: an overlay's `openChangeAction` is also told a dismissal.** The browser
closed the popup in front of the user, so that call is a fact: made in the event, with `false`,
not awaited, nothing pending, `details.kind: "fact"` (3.9.1). It is the same prop because a state
has one callback (below), and a second prop for the facts of `open` made two ways to write every
controlled overlay. Every other call of every action prop is a request.

The converse is the `on*` form. **An `on*` handler reports a fact**: a change that had already
happened when the library heard of it and that the library could not have held (the browser
performed it in front of the user). The test that separates the two: *if the callback rejects,
or the parent ignores it, can the library put the UI back without the user noticing?* If yes,
it is an action; that is why a form reset, a find-in-page reveal and input before hydration
stay actions with `reason: "platform"` (the DOM is the optimistic state there, and restoring it
is cheap and invisible; this includes a popup found open at hydration, which the library can
still hide). A popup the user dismissed, a keystroke and a toast that left fail the test.

**The handler rule** (one rule, for consistency and simplicity). Every `on*` handler the library defines:

1. is called **synchronously**, in the event that reports the fact, outside any transition (a
   `setState` in its body is an urgent update);
2. is **not awaited** and has **no pending or optimistic state**;
3. **may return a promise** (an `async` function, a Server Function): a returned promise's
   rejection is passed to `reportError`, and so is a synchronous throw (the library catches it
   so that its own bookkeeping after the call still runs). It is not an action's error and does
   not go to the `ActionErrorProvider` (2.4);
4. gets **no development warning for a returned promise**.

The complete list of such handlers (anything else named `on*` on a part is a DOM pass-through
prop, section 1.5):

| Handler | On | Reports |
| --- | --- | --- |
| `onInputValueChange` | `Combobox.Root` | the text of the input changed (2.6) |
| `onValueChange` | `OTPField.Root` | the text of its input changed (2.6): an edit, a reset, text adopted at hydration, a WebOTP fill. The state is called `value` because it is the field's only state and its form value |
| `onMonthChange` | `Calendar.Root` | the shown month changed: by a key, a month button, or a value that changed from outside. Urgent, so that a pending action does not hold it (`components/calendar.md` 2) |
| `onClose` | a toast (`ToastOptions`) | the toast left, with `details.reason` |
| `onEvent` | `EventLogProvider` | an entry for each request and each fact of the state owners below it (section 16). Not a part's prop; typed `(entry: EventLogEntry) => void` |
| `onError` | `ActionErrorProvider` | an action below it threw or rejected (2.4.3). Not a part's prop; typed `ActionErrorHandler`. The one handler whose own throw is rethrown from render (2.4.3 item 6) |

**One state, one callback.** A state's third prop is an action when at least one of its changes
is a request, and a handler when none is. For a state with a handler the triple reads
`inputValue` / `defaultInputValue` / `onInputValueChange`. No state has both props:

| Handler | Why it is a handler and not an action |
| --- | --- |
| `onInputValueChange` (Combobox) | Every change is a keystroke in a controlled input, which React requires to be written in the event: nothing can be asked first or awaited. |
| `onValueChange` (OTPField) | The same: the field's `value` is the text of its input. The request about that text has its own prop, `completeAction`. |
| `onMonthChange` (Calendar) | The one handler of a change that the library could hold: a controlled parent that keeps its `month` keeps the month on screen. It is a handler because the month is a place in the view that must follow the keys: as an action it would wait for every pending one (`components/calendar.md` 2). There is nothing to save, so nothing to await. |
| `onClose` (a toast) | A toast that left has left: by its timer, a swipe or a press, and no answer could keep it. There is no state to roll back and nothing to await. |

An overlay's `open` has requests (a Trigger, a Close part) and facts (Escape, a click outside),
so its callback is an action, `openChangeAction`, which is told the facts as well (3.9.1; the
exception above). There is no `onOpenChange`: a Root that is passed one from JavaScript logs a
development message (3.9.13). Tooltip has no `open` prop and no callback; Collapsible and
Accordion tell no fact, because a `<details>` toggle is a request the library can still roll
back (`reason: "platform"`).

A new `on*` prop needs the component's design doc to show who performs the change and why the
library cannot hold it, and a conventions amendment adding it to the list above. The type guard
(10.1, "Action naming") holds the allow-list.

### 2.2 Signature and shared types

```ts
// packages/ui/src/internal/types.ts (exported from @funstack/ui/types and the root entry, 9.2)

/** A callback the library runs inside a Transition. May be sync or async. */
export type Action<Args extends readonly unknown[] = []> = (...args: Args) => unknown;

export interface ActionDetails {
  /** The DOM event that caused the action, or undefined for programmatic changes. */
  readonly event: Event | undefined;
}

/** What an action's `details` has and a handler's does not: the action may refuse the request (2.4.1). */
export interface Rejectable {
  /** Call before the action returns or resolves: the request counts as rejected, and no error is thrown. */
  readonly reject: () => void;
}

export type ChangeAction<T, Details extends ActionDetails = ActionDetails> = Action<[next: T, details: Details & Rejectable]>;

/** What the commit action of a draft control (TextField, NumberField) has besides `reject` (2.4.2). */
export interface DraftKeepable {
  /** Call before the action returns or resolves: the request is refused, and what it asked for stays in the field as an unsaved draft. Inside a Field, `message` is shown as the field's error. */
  readonly keepDraft: (message?: string) => void;
}

/** Why a change action was dispatched; the full vocabulary (section 2.2, "reason" table). */
export type ChangeReason = "activate" | "platform" | "dismiss" | "timeout";
```

`ChangeReason` is **one public type**, exported from `@funstack/ui/types` and the root entry;
every change details type declares `readonly reason: ChangeReason` rather than a local union, so
the vocabulary cannot drift per component.

`details` is the native DOM event (not React's synthetic one) plus component-specific fields,
typed per component with a **named, exported type** (9.4 has the naming): no public action prop
is typed with the bare `ActionDetails`.

**Every change details type carries `reason`.** The details of a `<state>ChangeAction`, of a
`<state>CommitAction` and of an `on<State>Change` handler all have `reason`, including where
only one value can occur: Toggle, ToggleGroup, `Menu.CheckboxItem` and `Menu.RadioGroup` have no
platform path and always report `"activate"`. One consumer function
(`(next, { reason }) => …`) therefore types against every change action in the library. A pure
trigger's details (`action`, `completeAction`) carry `reason` only where the component defines
more than one cause (`OTPFieldCompleteDetails`).

**`details.reason` vocabulary is library-wide**: a component that
exposes `reason` uses exactly these values and no synonyms:

| `reason` | Meaning | `details.event` |
| --- | --- | --- |
| `"activate"` | The user acted on a trigger part: click, Enter/Space, or focus in an automatic-activation mode; or showed interest in it (hover or keyboard focus held for a delay: an interest-opened popover, a HoverCard). For an overlay, also an open or a close asked for by a consumer's own invoker button that names the popup (3.9.18). | The native `MouseEvent`, `KeyboardEvent` or `FocusEvent` (`type` is `"focusin"` for React's `onFocus`); for interest, the `pointerenter` / `focus` event or the `beforetoggle` of the platform's interest show. For native checkbox and radio inputs it is always the `click` `PointerEvent`, including Space and radio arrow keys, because React's `onChange` for them is click-driven. |
| `"platform"` | The state changed in the browser and the library saw no user event for it. That is a change the browser made (find-in-page or a text fragment through `beforematch` or a `<details>` `toggle`; a form reset; restored or autofilled form state; a link into a closed `<details>`) and also anything the user did before the page was hydrated: the library finds the result at mount (mount reconciliation, 3.5) and cannot tell which it was, so it says what it knows. Also a script's own call on the element: `details.open = true` on a disclosure, `form.reset()`, and an overlay asked to open with no invoker behind it (`showPopover()`, `showModal()`, `show()`; 3.9.18). The reason names what the library observed, not who caused the change. | The platform event (`reset`, `toggle`, `beforematch`; the cancelled `beforetoggle` of an overlay's open), or `undefined` for mount reconciliation. |
| `"dismiss"` | The user closed the component **without acting on one of its parts**: Escape, Android back, an assistive-technology dismiss gesture, light dismiss (outside click); also a close no user caused through this component: script calling `hidePopover()`, another top-layer element (an unrelated `auto` popover, a modal dialog) hiding the popover, focus leaving the component (Tab out of a menu), a right- or middle-click outside a menu, a popover or a navigation panel (the library's own immediate close, since click-based light dismiss ignores those buttons; 3.9.17), the pointer leaving a hover-opened submenu, lost interest (the pointer or focus leaving a HoverCard or an interest-opened popover), or a parent overlay closing (a submenu when its menu closes). A close through a part **that carries a decision** (`Dialog.Close`, a Form submit) is `"activate"`; `Toast.Close`, which only ever means "go away" (the same as Escape), is `"dismiss"`, so a toast's `onClose` can tell "acted on the content" (its Action part, `"activate"`) from everything else. | The platform's `close` or closing `beforetoggle` event (3.9.2.1); the click or keydown for Toast. |
| `"timeout"` | The library's own timer closed the component: no user gesture and no platform event. Toast's auto-dismiss is the only user; the Undo-window pattern (`design/components/toast.md` 9.3) relies on it being distinct from `"dismiss"`. | `undefined` |

**For an overlay's open, `reason` says whether an element asked for it.** In library mode
every open the library did not start itself is cancelled (at the popup's `beforetoggle`; a
dialog's `show-modal` command at the `command` event) and routed through the Root as a request
(3.9.18). It is `"activate"` when an element that names the popup was behind it: a part, a
consumer's own invoker button (`popovertarget`, `commandfor`, `interestfor`), interest. It is
`"platform"` when none was: a script's `showPopover()`, `togglePopover()`, `showModal()` or
`show()`, and a popup found open at mount. So `"activate"` on an overlay means what it means
everywhere, "a control was used", and code that counts it counts no script. Two limits, both
the platform's: a script that clicks an invoker, or passes one as `source`, is that invoker's
activation; and `"activate"` still does not promise a pointer or key event in `details.event`
(an invoker's open carries the cancelled `beforetoggle` or the `command` event). The close
side has no such split: a script's `hidePopover()` or `close()` fires the event Escape fires,
so it is `"dismiss"` with every other close no part asked for. Each direction has one "no
element asked" value, `"platform"` to open and `"dismiss"` to close.

**`kind` and `reason` are independent** (3.9.2).
On an overlay Root `details.kind` says whether the library held the change (`"request"`) or not
(`"fact"`); `reason` says what the user did. Most facts are
`"dismiss"` and most requests `"activate"`; `"platform"` is always a request on a Root in
library mode (in the event log, a JS-free popup found open at mount is a `"platform"` fact, 16.6).
The crossovers:

| `kind` | `reason` | Where |
| --- | --- | --- |
| `"fact"` | `"activate"` | A consumer's own invoker button (`popovertarget`, `commandfor` with a popover command) closes a popover, menu or listbox; a non-button Trigger pressed while open (light dismiss hid it at `pointerup`, the click names the cause). |
| `"request"` | `"dismiss"` | A close the library does hold although no part asked: the pointer leaving a hover-opened submenu; lost interest while an interest open is still pending (nothing is shown yet); a HoverCard's Escape or press while its open is still pending. |

Components whose close carries a platform result add it as a serialisable field next to
`reason`: Dialog's `details.returnValue` is `dialog.returnValue` (the `value` of the Close button
or form submitter, or the string passed to `requestClose()`), `undefined` on open.

Components with a **set-valued state** describe what changed as a diff, `added: readonly
V[]` and `removed: readonly V[]` (`V` is the item value type, `string` by default; 9.4.1), so that one shape covers a single item, a
multi-item trigger and a platform path, and a controlled "update on success" parent can apply
it as a functional update instead of writing the whole set (section 2.5). **Every set-valued
component uses it, with no other shape**: CheckboxGroup, ToggleGroup, Accordion, MultiSelect,
Combobox, Listbox, Tree (`value` and `open`) and Grid in multiple mode. A component with an `exclusive` mode (ToggleGroup, Accordion) reports
the diff in that mode too, and there it names the item the change **implicitly** closed or
released: a switch from A to B is `added: ["b"]`, `removed: ["a"]`. A platform dispatch that
carries several changes at once (mount reconciliation, a form reset) lists them all.

**`details.valid`: every value action of a form control says whether the requested value passes
constraint validation.** A *form control* is a component that registers with a Field
(field-form.md 7.2) and has a value action: Checkbox and Switch (`checkedChangeAction`),
RadioGroup, CheckboxGroup, Select, MultiSelect and Combobox (`valueChangeAction`), NumberField
and Slider (`valueChangeAction` and `valueCommitAction`), TextField (`valueCommitAction`), DateField
and DatePicker (`valueChangeAction`). Their details types all carry

```ts
/** The control would be valid holding this value: its native constraints and, inside a Field, `validate`. */
readonly valid: boolean;
```

- **What it covers**: the control's native constraints (`required`, `pattern`, `minLength`,
  `min` / `max` / `step`, a group's "at least one") evaluated for the value the action is
  called with, and inside a Field the Field's `validate` for that value. Outside a Field it is
  the native constraints alone. It is `true` for a control with no constraint.
- **`valid` always describes the `next` it is passed with.** A change of a set that waited for its
  turn gets a `next` without the changes that failed (2.5 rule 6); when that differs from the one
  of the act, `valid` is computed again for it, with the constraints, the `validate` and the form
  data of the act.
- **What it does not cover**: a server error (`Form.Root errors`). That is a statement about a
  value already submitted, and the change that is being dispatched is the edit that dismisses
  it.
- **It is information, not a gate, for a change the control has already made.** A checkbox the
  user unchecked is unchecked, `required` or not: the action is called (the control holds what
  the user entered; validity is a separate fact that a Field shows and a form submission
  enforces). An action that must not save such a value checks it: `if (!details.valid) return;`.
- **A commit action is never called with an invalid value the user entered** (3.3.1): the
  `valueCommitAction` of TextField, NumberField and Slider, the `valueChangeAction` of DateField
  and DatePicker, and OTPField's `completeAction`.
  These actions save what the user entered, so the control keeps the value on screen, marked
  `data-unsaved`, and calls nothing. **A form reset is the one exception** (3.3.1 rule 10): the
  reset target is the application's value, the control holds it after the reset like every other
  control, and the action is told, with `valid: false` when the target fails a constraint. So
  `valid` is `true` for every commit of the user's, and an action that saves needs the check only
  for a reset. OTPField's `completeAction` has no `valid`: it is called for a complete code only.
- **Every reason** of a change action: `"activate"`, `"platform"` (a form reset, a value
  adopted at mount) and NumberField's `"dismiss"` notice all carry it, computed the same way.
- **Serialisable** (a boolean own property), so a Server Function passed directly receives it.
- **Not on handlers and not on other actions**: `onValueChange` (OTPField),
  `onInputValueChange` (Combobox), `openChangeAction`, and the actions of
  components that are not form controls (Toggle, ToggleGroup, Tabs, Menu's checkable items)
  have no `valid`.
- A read-only or disabled control dispatches nothing (3.6, 3.6.1), so the field has no value to
  define there.

How each control computes it, and the one internal helper they share, is field-form.md 7.5.

Adding a value is a change to this document, not to one component. The first argument is always the next value, so the
common case stays short:

```tsx
<Toggle pressedChangeAction={(pressed) => save(pressed)}>Favorite</Toggle>
<Tabs.Root valueChangeAction={setTab}>...</Tabs.Root>
```

The return type is `unknown`, not `void | Promise<void>`: TypeScript's void-return leniency does
not apply to unions, so `(next) => save(next)` with `save` returning `Promise<Response>` would be
a type error, and Server Functions usually return data. The library `await`s whatever comes back
(a thenable is awaited; anything else is ignored). The one thing an action can tell the library
besides settling is `details.reject()` (2.4.1); the commit action of TextField and NumberField
has a second, `details.keepDraft()` (2.4.2).

**`details` is serialisable; `event` is virtual**
(`docs/research/server-function-action-props.md`): React's reply serialiser rejects a DOM `Event`
as an own property (throws without a temporary-reference set, opaque `$T` reference with one), a
non-enumerable `event` triggers a misleading dev warning on every call, and a Server Function
cannot be detected on the client. So:

1. `details` is always a **plain, extensible object of serialisable fields** (strings, numbers,
   booleans, `undefined`). Component-specific fields such as `reason` are ordinary own
   properties.
2. `event` is a **virtual, non-own property** served by a `Proxy` `get`/`has` trap. The internal
   helper `createActionDetails(event, fields)` (`internal/action/action-details.ts`, directive-free) is
   the only way the library builds `details`.
   `details.event` and `"event" in details` work; `Object.keys(details)`, `{ ...details }`,
   `JSON.stringify(details)` and React's serialiser see only the real fields. The
   `ActionDetails` type and the `(next, details)` signature are unchanged. `reject` (2.4.1) is
   the second virtual property, served the same way and only to actions; `keepDraft` (2.4.2)
   is the third, served only to the commit action of a draft control.
3. Therefore **a Server Function may be passed directly to any action prop**, from a Server
   Component or a Client Component, in every RSC framework surveyed, with no dev warning. It
   receives `(next, details)` with `details.event === undefined` and every other field intact.
   It has no `details.reject` either (a function does not cross the wire): a Server Function
   refuses by throwing, or through a client wrapper that calls `reject()` (2.4.1).
   A thin client wrapper is optional, useful only to drop or reshape arguments.

```tsx
// Server Component
import { Toggle } from "@funstack/ui/toggle";
import { setFavorite } from "./actions"; // "use server"; (id, next, details) => Promise<void>

<Toggle defaultPressed={post.favorited} pressedChangeAction={setFavorite.bind(null, post.id)}>
  Favorite
</Toggle>
```

Costs, documented wherever `details` is: devtools shows `Proxy(Object) { reason: "activate" }`
without `event`; `expect(details).toEqual({ event })` fails, so tests assert `details.event`
directly; `structuredClone(details)` throws `DataCloneError`; and the library must not rely on
Next.js's unused-argument omission, which is bundler-specific. The target should stay an
extensible plain object (readonly-ness comes from the type, not `Object.freeze`); this is a
recommendation, not an invariant: a frozen target still answers `"event" in details` with `true`
(verified), because the Proxy invariants only constrain `has` returning `false` for
non-configurable properties and the `getOwnPropertyDescriptor` / `ownKeys` traps. The helper also
installs `set` and `defineProperty` traps that reject `"event"`, so `details.event = x` cannot
create an own enumerable property that would then be serialised.

### 2.3 Execution contract

The library runs a dispatch on one of three paths (shared hook, section 3.4):

```ts
// 1. The transition path: there is an action to call (or the owner is controlled), and
//    nothing is pending (2.3.1).
startTransition(async () => {
  addTransitionType("fsui-toggle");   // section 5
  setOptimistic(next);                 // immediate feedback
  await pressedChangeAction?.(next, details);
  // commit uncontrolled state (section 3)
});

// 2. The event path: the same dispatch while something is pending (2.3.1).
const result = pressedChangeAction(next, details);  // in the event, outside any transition
if (isThenable(result)) {
  startTransition(async () => { setOptimistic(next); await result; /* commit */ });
} else {
  setInternal(next);                   // nothing to await: written now
}

// 3. The urgent path: uncontrolled with no action prop. Nothing to call, nothing to await.
setInternal(next);                     // an urgent write, outside any transition (3.3)
```

**Why not always a transition.** A transition keeps the old content on screen while the new
content loads, and that is what the state an action sets should get (vision principle 2). But
React holds every transition for as long as an async action is pending anywhere in the app
(item 5). So the library starts a transition for a dispatch only when it knows of nothing that
would hold it. When it knows of something, the action is called in the event and its state
updates are ordinary ones: applied at once, and content that loads from them may show its
Suspense fallback. A fallback is preferred to a stall of unknown length. The urgent path is the
same idea for a dispatch with no action: there is nothing to wait for, so nothing is started
that could be made to wait.

| Owner | Action prop | Nothing pending | Something pending (2.3.1) |
| --- | --- | --- | --- |
| uncontrolled | absent | urgent | urgent |
| uncontrolled or controlled | present | transition | event |
| controlled | absent | transition (nothing is called; the value is the parent's) | the same |

The path is decided per dispatch, in the event, from the props of the render the user acted
on: an owner whose action prop comes and goes changes path with it. A dispatch made synchronously inside another library dispatch's transition (an
action that clicks another component, or calls its action) takes the transition path even while
something is pending: every update it makes is a transition update there. `Form.Root` always
submits in its own transition, also a second submission (2.7). Where this document or another says **"the awaited path"**, it means the
transition path and the event path together: the dispatch has something to await. What such
a passage says about being held applies to the transition path only.

**An action that runs for long is never in a transition.** An upload can take minutes, and React would hold every
transition in the app for that time (item 5). So `uploadAction` (FileUpload) is always called in the event, outside any
transition, and React's action scope is not opened for it: its promise is awaited by the component alone. The state it
drives, the list of files, is urgent by design (2.6). `setState` in the action is an ordinary update, before and after an
`await`. It is an action in everything else: a request, awaited, pending, refusable (2.4.1, 2.4.2), reported (2.4). It is
the only such prop; a new one needs the same reason, work whose length is the user's data and not the server's answer.

**The write after the action.** What the library writes itself when a promise has settled, the value
or open state of an uncontrolled owner, follows the same test, made at that time. With nothing else pending it is a
transition update, in one commit with the end of `data-pending`. While another action is pending it is an ordinary
update, whichever path the dispatch took: the content regions follow in a deferred render, so the library's old content still stays
while new content loads. The exception is an owner with a newer act that waits for its turn (2.5): the
write stays a transition update and shows with the answer to that act, so a value the user has already left is
not shown in between. If that act then fails, the write is made again under the same test.
A Form's own result is an ordinary update in one more case: while an earlier success of the same form still waits for React's
commit (`design/components/field-form.md` 3.2). Its transition may be held by data it loads, with no action pending.

**What is the same on the transition path and the event path**, and is the contract of items 1
to 9: the action is called once, during the DOM event, with the same arguments; a promise it
returns is awaited, with the optimistic value and `pending` until it settles; the commit, the
rollback and the error route (2.4) are the same.

**What differs:**

| | Transition path | Event path |
| --- | --- | --- |
| `setState` in the action before its first `await` | a transition update: old content stays while new content loads, and it commits with the action (with its promise, if it returns one) | an ordinary update: applied at once; content that loads from it may show its fallback |
| The app's own `useOptimistic` set in the action | works | works: the library opens React's action scope before the call (3.4). Set it to a value, not with an updater: in a synchronous action the state is applied at once while React keeps the optimistic update until the other action ends, so `setCount((n) => n + 1)` next to the same `setState` shows one too many until then |
| `addTransitionType` in the action | applies to the action's commit | applies to the next commit with a view transition, usually the content's deferred one; React queues it again at the end of each later transition until the pending action settles (5.1, "The string is live for one commit"), so it can also be on that action's commit |
| `pending` of a synchronous action | until what it set has committed, a load included | never, except for a controlled owner's request that is not answered yet (below) |
| The library's own `<ViewTransition>` (5) | runs | runs: the content regions follow in a deferred render |
| The app's own `<ViewTransition>` around state the action sets | runs | does not run |

`setState` after an `await` is the same on both: an ordinary update (item 4). The library's own write after an
`await` is not: see "The write after the action" above.

**A request that is not answered yet.** A synchronous action on the event path need not have set
the state: a router, a `startTransition` in the action and a `useActionState` dispatch update it in
a transition of their own, which React holds. In the event the library cannot tell this from an
action that did nothing. So a **controlled** owner keeps the request, as its optimistic value with
`pending`, in a transition of its own, which React holds as long. The request ends:

- in the first commit that contains it, if the controlled value changed there. This is the
  ordinary `setState`: the request is never seen, and another value than the requested one wins.
  Of several requests made in one task, the change answers those it contains, or all if it
  contains none;
- later, when the controlled value changes (single-valued), or has the change (set-valued: the
  requests that are still open re-base onto the parent's new value);
- when that transition commits, which is when the parent's held update does.

The next request builds on the kept one. **A request the parent refuses** also shows until the
pending action settles, as it does on the transition path. An uncontrolled owner writes its own
value and keeps nothing. A pure trigger has no value to show or to build on: a synchronous `action`
on the event path is not pending, also when it started a navigation; the close that a Close part or
a `Menu.Item` asks for is a request of the Root and follows this rule.

**"Action prop" means the consumer's.** What the library wraps around it does not count. A
part that passes its own function to the shared hook, to add a follow-up or a rollback of
another state (Combobox's value: the text rollback; the commit of Slider and NumberField: the
`"dismiss"` step),
passes `undefined` when the owner is uncontrolled and the consumer passed no action for that
dispatch, and does what its wrapper did after the action directly in the event. With no
consumer action there is nothing to reject, so a wrapper has no rollback to run.

**One state's action holds one state.** When a dispatch on one state is followed by the
library's own request on another (a pick, then the close of its listbox), the second is a
separate request on its own owner, made in the event, on that owner's path. It is not chained
behind the first state's action. The one exception is a popup that contains the only surface
of the pending action and that is finished only when the work has succeeded: a Close part or
`AlertDialog.Action` with `action` keeps its dialog open until the action resolves, because
its `data-pending` has nowhere else to show (4.3). A menu is finished when the user has
chosen: its items close it at the activation and the Trigger shows the pending action
(`design/components/menu.md` 2.3). A value whose owner surface is outside the popup (Combobox's Input, a Select's Trigger)
shows the optimistic value and `data-pending` there, and the popup closes at once.

What a consumer can rely on:

1. **The action's promise is awaited in the component's own `useTransition`**, on both paths
   that call an action; on the transition path the call itself is inside it too.
2. **The action is awaited**, so it may be sync or async. Pending state lasts until the returned
   promise settles *and* the resulting render has committed (including any Suspense wait on
   already-visible content). On the urgent path there is no action to await: `pending` is true
   only while the content regions have not caught up with the value (4.3).
3. **The synchronous prefix runs during the DOM event dispatch**, on every path.
   `details.event.preventDefault()` works there. It is **not a veto**: the
   action still runs and still commits. On a checkable native input (`Checkbox`, `Switch`,
   `RadioGroup.Item`) it is **unsupported**: cancelling the `click` makes the browser restore the
   DOM `checked` *after* React has restored it to the optimistic value, and suppresses `input` and
   `change`, so the DOM shows the old value while `optimistic` and `data-checked` say the new one
   for as long as the action is pending (`docs/research/form-controls.md` §2). The library logs a
   dev warning when `details.event.defaultPrevented` is true after the sync prefix; the same check
   catches a `preventDefault()` in a pass-through `onClick`, which runs before the library's
   `onChange` for the same click. The complementary rule: a click that is **already cancelled**
   when the library's handler runs is not a change and does not dispatch, because the browser
   reverts the DOM after dispatch and React restores unchanged props. A part that itself cancels
   the event as part of its mechanism (Dialog's Trigger `preventDefault()`s the click to cancel the
   `command`) keys the warning on its own flag, not on `defaultPrevented`. A **pure trigger**
   (`Button`) does not read `defaultPrevented` at all: an outer part that renders it
   (`Dialog.Trigger render={<Button />}`) cancels the click as part of its own mechanism before the
   trigger's handler runs, there is no DOM state a cancelled click reverts, and the action must
   still run. Vetoing is done with
   controlled mode: the parent simply does not adopt the change (section 2.4).
4. **`setState` after the consumer's own `await` is not a Transition** (React limitation). Wrap it:
   ```tsx
   valueChangeAction={async (next) => {
     await saveSelection(next);
     startTransition(() => setTab(next)); // required after an await
   }}
   ```
   This rule is repeated in every component's docs. The library cannot paper over it.
5. **Await only what the UI must wait for.** Transition-lane updates inside an async action are
   held until the action settles, and (verified on React 19.3.1) *every* transition started
   anywhere in the app while an async action is pending is entangled with it. React documents
   this as a limitation ("If there are multiple ongoing Transitions, React currently batches
   them together"). The event path and the urgent path are the library's answer for its own
   dispatches, and they are written so that they can be removed without an API change when
   React lifts the limitation.

   **Not held:** every dispatch of the library while something the library knows of is pending
   (2.3.1 says what it knows of), the library's own write after an action while something it knows of is
   pending (above), every fact (3.9), every urgent state (2.6), every optimistic
   value and every deferred render (the content regions, Combobox's results). A controlled
   value written urgently by the parent is applied to the DOM at once even while a request of
   the same owner is still held (3.9.15).

   **Still held**, as every transition is: a dispatch made while something the library cannot
   see is pending (2.3.1: the app's own async transition, a plain `<form action>`); the state
   an action sets in its synchronous part on the transition path, which commits with that
   action; the app's own transitions (a router navigation); and the end of a transition of the library's, which changes nothing on screen.

   **When `pending` ends.** `pending` says that what the user asked of this owner is not done yet. It ends in the first
   commit in which all of these hold, whatever else is pending:
   - its action has settled, and no newer act of the owner runs or waits (2.5): there is no gap between two turns;
   - the owner shows its value: uncontrolled, the write after the action is committed; controlled, the parent has answered (the
     value equals the request, or a single value has changed to another one). Changes that cancel each other out need no answer;
   - content that renders from the new value is on screen: a content region that follows in a deferred render keeps the owner
     pending while it loads, and so does a transition write whose content suspends. A fallback that the new content brings
     with it counts as on screen: it is the content's own pending display.

   With nothing else pending this is the transition's own commit. While another action is pending it is earlier than the end of
   React's transition, which the owner does not show; state that the app sets in a transition of its own is then held and shows
   later. After a failure or `details.reject()` it ends in the commit that undoes the change, which nothing delays (2.5 rule 7). A pure
   trigger has no value: its `pending` ends with its promise. `state.pending`, `data-pending` on the owner and on its parts
   follow this one rule (4.3 says which part shows it).

   **Longer than its own work**: a controlled parent that does not change the value. The library cannot tell a refusal from an update that
   React holds, so the owner is pending until React ends the transition. And **a form**: `Form.Root` and `Form.Submit` follow React's form
   status, which React holds; the focus on the first error, the announcement and the reset come with its end. For the usual form there is
   nothing to do earlier: the result of a `useActionState` action is React's state, held as long, so its errors are not on screen
   either. Errors that the app sets with an ordinary update after its `await` show at once, and only the rest waits (#345).

   Background work that the UI need not wait for should not be awaited:
   ```tsx
   // Panel switches immediately; the save runs in the background.
   valueChangeAction={(next) => { void saveSelection(next); }}
   // Panel switches when the save succeeds; the tab shows pending meanwhile.
   valueChangeAction={async (next) => { await saveSelection(next); }}
   ```
   A continuous control (Slider) produces many steps per gesture, so its design says which of
   its actions may be slow (the commit, `valueCommitAction`) and which must stay cheap (the
   step, `valueChangeAction`: adopt the value, start a deferred render); a network call per
   step would start dozens of entangled actions.
6. **An action must never await user input.** A transition started while an async action is
   pending is entangled with it (item 5), including the one that would show the user the thing
   they must respond to when that is a controlled overlay or one with an awaited action. An action that opens a confirmation dialog in a transition and awaits
   the user's answer therefore deadlocks: the confirmation never commits, so the answer never
   comes, so the action never resolves. Rule: user input arrives through its own dispatch, not
   through a promise an action awaits. The confirm-before-close shape is "the Close part's
   action opens the confirmation (sync prefix, or urgently outside the action scope) and
   returns; the confirmation's own Close action does the work" (`design/components/dialog.md`
   12.5). The same applies to any "ask then continue" flow: split it into two actions.
7. **Disabled parts never dispatch for user interaction, and neither does a read-only control**
   (3.6.1). A disabled Tab does not call
   `valueChangeAction`. Platform dispatches that the *form owner* causes are not blocked by
   `disabled`: `form.reset()` resets a `<fieldset disabled>` group too, and the group follows it
   with `reason: "platform"` (section 3.8), because the form's author acted on the whole form,
   not the user on one disabled control. Accordion's find-in-page rule (a disabled item re-closes
   without dispatching) stays: there the browser acted on one user-targeted item.
8. **No-op interactions do not dispatch** unless the component says otherwise. "No-op" is judged
   against the **optimistic** value, not the committed one: clicking the Tab that is already
   optimistically selected calls nothing, but clicking back to the committed tab while another is
   pending is a real dispatch that replaces the in-flight intent (section 2.5).
9. **Parts are never natively disabled while pending.** A pure trigger whose `whilePending` is
   `"ignore"` (by default or by prop, section 2.5.1) ignores activation while a promise of its own
   action, or the close after it, is unsettled and says so with `aria-disabled="true"`; one whose `whilePending` is `"run"` runs
   every activation and renders `data-pending` only (sections 2.5.1 and 3.6).

#### 2.3.1 "Something is pending"

At each dispatch that has an action to call, the library asks: would a transition started now
be held? React has no way to ask, so the library counts what it awaits itself.

**What counts**: every promise that an action prop returned and the library awaits, from the
call until it settles.

- State owners: `<state>ChangeAction`, an overlay's `openChangeAction` request included.
- Commit actions and steps: `<state>CommitAction`, the `valueChangeAction` of Slider and
  NumberField.
- Pure triggers and event actions: `action` (`Button`, `Menu.Item`, a Close part,
  `AlertDialog.Action`, `Toast.Action`), `completeAction`.
- Removals: `removeAction`.
- A `Form.Root` submission (2.7): the promise its `action` returned. When the action returned
  none (a `useActionState` dispatch returns nothing), from the submit until the submission's
  transition has committed. A second submission counts for itself.

These are two places in the code: `callAction` (`internal/action/call-action.ts`), through
which every action prop is called, and `Form.Root`.

**What does not count**, because the library does not await it and it holds nothing: a promise
returned by an `on*` handler, or by an action that is told a fact (3.9.1); work an action
starts and does not return (`void save()`); the promise of an `uploadAction` (2.3: it is outside React's action
scope, so it holds no transition); a `Form.Root` submission while it waits for uploads, until its action is called
(`design/components/field-form.md` 3.6.2).

**What the library cannot see.** A dispatch made while one of these is pending takes the
transition path and waits, as it did before this rule:

- the app's own `startTransition(async …)` and a `useActionState` action dispatched outside the
  library;
- a plain `<form action>`, and a `Button` with a function `formAction` (React's form channel);
- the submission of a `Form.Root` that unmounted, if its action returned no promise (a
  `useActionState` dispatch whose hook lives above the form): nothing tells when it ends;
- a router's form action.

`navigation.transition` is not read. It is set during every intercepted navigation, also when
React holds nothing: measured in Chromium and Firefox, a transition started during a plain
intercepted navigation commits in 12 ms; and FUNSTACK Router awaits its loaders in the
intercept handler but starts an async transition only for a route's `action`.

**A library transition that is still loading does not count** (a synchronous action whose
content has not arrived). Counting it would put the second of two quick sorts on the event
path, with a fallback. The exception is a `Form.Root` whose action is synchronous and not a
`useActionState` dispatch (a search form that sets a query): the Form cannot tell the two apart,
so it counts until its content has loaded, and a dispatch meanwhile is on the event path. An
`async` action is counted by its promise and has no such time.

**The count** (3.4):

1. **One number per page**, not per copy of the library and not per React root. It is the
   `count` of an object stored on `globalThis` under
   `Symbol.for("@funstack/ui/pending-actions")`, created at the first increment. Two copies of
   the library on a page (a development server that loads the package twice), a module
   replaced by hot reloading, and two React roots all read and write the same number. React's
   own hold is per copy of react-dom, so with two copies of react-dom the count can be high
   where nothing would be held: the dispatch then takes the event path for no reason, which
   costs a fallback at most. The shape `{ count: number }` under that key never changes; a
   later need takes a new key.
2. **It follows the promise, not the component.** Incremented in the event, when the action
   has returned the promise. Decremented once, when the promise settles, fulfilled or rejected.
   Unmounting or hiding the owner and `details.reject()` change nothing. An act that waits
   for its turn (2.5) is counted from the act until its call has settled, or until it is
   replaced or dropped: React holds transitions for it all that time. A promise that never settles keeps the count up for the
   life of the page, which is right: React holds every transition for as long.
3. **It drops before anything else reacts to the settle.** The decrement is the first reaction
   registered on the promise, so it runs before the hook's continuation (the commit, the
   rollback, the close a trigger asks for) and before React's action scope ends, which is
   when the hook's own async callback returns, later in the same microtask checkpoint. A
   dispatch the continuation makes therefore does not see its own action as pending, and the
   transition it starts joins a scope that ends before any event or frame. No task runs
   between the drop and the end of the scope, so no user action can start a transition that
   the settled action still holds.
4. **Read only in an event or a promise reaction**, never during render: the path is not
   render state. No action is called during a server render, so a server never creates or
   writes the object and nothing can leak between requests.
5. The form case without a promise (above) decrements in the insertion effect of the commit that
   ends the submission, which also runs in a hidden `<Activity>`, and at unmount. A submission
   that React replays after hydration has no `submit` event and is counted until the form's
   status ends.

**Seeing it in development.** The overlap is hard to produce by hand. The first time on a page
that a dispatch takes the event path because the count is not zero, the library logs once with
`console.info`:

```
@funstack/ui: Grid.Root called sortChangeAction while another action or form submission was
pending, so the state it set was applied at once and not in a transition (a transition could
have waited for it). Content that loads from that state may have shown its Suspense fallback. To
see this again, start a slow save and use the page meanwhile.
```

It names the path, which the library knows exactly. It does not claim that a fallback was
shown: the library cannot see the app's Suspense boundaries. The docs have the recipe for the
slow save (a `Button` whose `action` awaits a five second timer).

**A `useActionState` dispatch passed directly** (`valueChangeAction={dispatch}`) must be called
inside a transition, and the event path does not do that: the action still runs and its result
arrives, but nothing is pending meanwhile. So that this is not found only under load, every
action prop except `Form.Root action` is checked at render in development: a function named
`bound dispatchActionState` (React's name for it in development builds) is a `console.error`
once per component, on either path:

```
Switch: `checkedChangeAction` was given the dispatch function of `useActionState`. React
requires it to be called inside a transition, which this prop does not always do (it is called
in the event while another action is pending). Pass an async function that awaits the work, or
give the dispatch to `Form.Root action`.
```

A wrapper (`(next) => dispatch(next)`) is not recognised; React's own development error then
appears on the event path only. The docs say so where `useActionState` is shown.

### 2.4 Errors

**An action that throws or rejects never removes the app.** The component rolls the change
back, keeps what is around it, and reports the error to the nearest `ActionErrorProvider`
(2.4.3). Nothing is thrown into render, so no Error Boundary is involved unless the app asks
for that. There is no `errorAction` prop.

"Rolled back" is one list, for every component:

- the optimistic value reverts, uncontrolled state is not written (3.3), and a controlled
  parent that updates on success never adopted the value;
- a pure trigger's continuation does not run: the menu, the dialog or the toast it would have
  closed stays open, with its content and focus as they were;
- a draft control keeps the text the user typed (2.4.2);
- a form keeps its values, is not reset, moves no focus, and a dialog around it stays open
  (2.7).

Contract (implemented per instance by `useControllableAction`, `useActionTrigger` and
`Form.Root`):

- **A synchronous throw is a rejection.**
- **Every rejection is reported, once, when it arrives**, also when a newer act of the same
  owner is waiting (2.5), when a fact superseded the request (3.9.5), and when the owner is
  unmounted or hidden by then. A failure undoes its own change; with a newer act waiting, or
  after a fact, that changes nothing on screen. The report does not wait for other pending
  actions.
- **`details.reject()` and `details.keepDraft()` report nothing** (2.4.1, 2.4.2): the action
  handled its failure. **A cancelled action, which is a rejection whose `name` is
  `"AbortError"`, is rolled back like any other (typed text is kept) and is not reported**,
  whether it is the latest, superseded or its owner is gone; a `"TimeoutError"` is reported.
- **A handler's errors are not action errors**: an `on*` handler's synchronous throw and
  its returned promise's rejection go to `reportError` (the handler rule of 2.1,
  `internal/action/call-urgent-handler.ts`), and the library's own bookkeeping around the
  call stands. An overlay's `openChangeAction` that is told a fact is an action all the same:
  its throw or rejection is reported as an action's (3.9.1).
- A component with two channels (Slider and NumberField: steps and commits) reports each
  channel's rejections by itself.
- A `Button` with a function `formAction` and a plain `<form action>` are React's form channel:
  their errors take React's route (an Error Boundary), and React drops the rejection of an
  older overlapping submission. `Form.Root` is the library's form (2.7).

A consumer who shows its own message catches inside the action **and calls `details.reject()`**
(2.4.1). Without that call a caught error makes the action *resolve*, which the library treats
as success: in uncontrolled mode the new value is committed.

**Text.** A switch or a select that returns to its saved state costs the user one gesture. A
text field that does costs them what they typed. So on TextField, NumberField and DateField a failed
commit keeps the text in the field, marked unsaved (2.4.2). `details.reject()` there is for
text that must not stay.

Consequence for tests: a test that makes an action reject renders an `ActionErrorProvider`
and asserts on its `onError`, or stubs the global (`vi.stubGlobal("reportError", vi.fn())`) for
the case without a provider (section 10.1). In a real browser `reportError` dispatches a window
`error` event, which vitest browser mode counts as an unhandled error; vitest's jsdom
environment has no `reportError` (the `console.error` fallback of `reportDropped` runs).

#### 2.4.1 `details.reject()`: a rejection the action handled

```tsx
<Checkbox
  defaultChecked={task.done}
  checkedChangeAction={async (next, details) => {
    try {
      await setTaskDone(task.id, next);
    } catch (e) {
      toast({ title: "Could not update the task", type: "error" });
      details.reject();          // roll back; nothing is reported
    }
  }}
/>

<AlertDialog.Action
  action={async (details) => {
    const result = await deleteProject(id);
    if (!result.ok) {
      setMessage(result.message);  // shown in the dialog
      details.reject();            // the dialog stays open
    }
  }}
>
  Delete
</AlertDialog.Action>
```

**One rule: an action that called `details.reject()` before it settled is treated as if it had
rejected, except that nothing is reported.** Everything this document and the component
documents say about "a rejection" applies, minus the report (2.4):

- the optimistic state reverts when the transition ends;
- uncontrolled state is not written (3.3); in a set-valued component that change alone is
  undone (2.5);
- a pure trigger's continuation does not run: `Toast.Action` does not close its toast
  (`closeOnActivate`), a Close part and `AlertDialog.Action` do not close the dialog (a
  `Menu.Item` closed its menu at the activation, and the menu stays closed);
- an overlay's `openChangeAction` leaves `open` as it was;
- the view-transition, Field-notification and focus consequences of a rollback are those of a
  rejection.

It exists on **every action's `details`** and nowhere else: state owners
(`<state>ChangeAction`, `<state>CommitAction`), pure triggers (`action`), event actions
(`completeAction`), and each action of a two-action part (Slider, NumberField) separately.
Where a rejection has nothing to undo (OTPField's `completeAction`: the code stays typed), the
call changes nothing.

The contract:

1. **When it is read.** Once, when the action settles: at its synchronous return, or when the
   thenable it returned resolves. A synchronous action calls it before returning; an async one
   at any point before its promise resolves. The request stays pending until then: `reject()`
   does not end `data-pending` early and does not interrupt the action.
2. **Called twice**: the same as once. There is no way to take it back.
3. **Called after the action settled** (from a promise the action did not await, a timer, a
   later event): no effect, and a development warning naming the mistake. The usual cause is
   `void save().catch(() => details.reject())`: return or await the promise.
4. **Called, and then the action throws or rejects anyway**: the throw wins. It is a real
   rejection and takes the route of 2.4.
5. **With an act waiting, or after a fact.** `reject()` belongs to its own dispatch and has
   exactly the standing a rejection of that dispatch would have (2.5 rule 7). Single-valued
   state: it rolls back, which shows nothing when a newer act waits or a fact came after (the
   waiting act is then called). Set-valued state: that one change is dropped, the others are
   kept. A pure trigger with `whilePending="run"`: the continuation runs once,
   when the last run settles, and only if the **latest** run resolved without `reject()`; an
   older run's `reject()` does not stop it (2.5.1).
6. **Owner gone** (unmounted or hidden when the action settles): no effect, and no report.
7. **Controlled mode.** The parent's prop is the truth, as always. `reject()` there equals
   "resolve without adopting" for the state, and it is still what keeps a trigger's container
   open. When `openChangeAction` is told a fact (3.9.1) the popup has closed already, and
   `reject()` shows it again now instead of when the parent's update would have committed (3.9.4). A parent that adopts the value and also calls `reject()` gets the value it adopted.
8. **Not on handlers.** An `on*` handler reports a fact (2.1) and its `details` has no
   `reject`: the type is `Details`, not `Details & Rejectable`, and the property is `undefined`
   at run time.
9. **Not on form actions.** `Form.Root action` and `Dialog.Form action` are React form actions:
   they receive `FormData` and no `details` (2.7). Their counterpart is the returned result:
   `Form.Root error` for a failed submission and `errors` for a wrong value keep the values
   and keep a dialog open (field-form.md 3.7), which is what `reject()` does for an action
   prop. The `openChangeAction(false)` that a settled `Dialog.Form` requests is an ordinary
   action and has `reject()`.
10. **Server Functions.** `reject` is a virtual, non-own property of `details`, like `event`
    (2.2): it is not serialised, so a Server Function passed directly receives no `reject`.
    It refuses by throwing (rolled back and reported, 2.4), or the consumer wraps it on the client:

    ```tsx
    checkedChangeAction={async (next, details) => {
      const result = await setTaskDoneOnServer(id, next);   // returns { ok, message }
      if (!result.ok) { toast({ title: result.message }); details.reject(); }
    }}
    ```

    A copy of `details` (`{ ...details }`) has no `reject`, as it has no `event`. The function
    does not depend on `this`: `({ reject }) => …` works.
11. **With `details.valid`** (2.2; for a change action, and for a commit action at a form reset,
    the one time it is called with an invalid value, 3.3.1 rule 10). The two compose into the two things a change action that saves can do
    with an invalid value: `if (!details.valid) return;` keeps what the user entered in the
    control and saves nothing (the Field shows why); `if (!details.valid) return
    details.reject();` puts the saved value back.
12. **No state for it.** There is no `data-rejected`, no `state.error` and no error object held
    by the library: the action that calls `reject()` is the one that shows the message.
13. **It always means "roll back"**, on the draft controls too: `reject()` on a TextField or a
    NumberField drops the text that was dispatched and shows the saved value. Keeping the text
    is the other call, `details.keepDraft()` (2.4.2).

Typing: every action prop's `details` parameter is `<Details> & Rejectable`. `ChangeAction`
adds it; the props of pure triggers and event actions are typed the same way. The named details
types (9.4) do not contain `reject`, because handlers share them. A consumer who writes the
function apart from the JSX annotates `details: SwitchCheckedChangeDetails & Rejectable`
(`Rejectable` is exported from `@funstack/ui/types` and the root entry).

Why a method on `details` and not the alternatives: a return value is never interpreted (2.2:
Server Functions return data); a thrown sentinel would look like an error to everything between
the action and the library; a per-part `onActionError` prop would add a prop to every part
(the app-level provider of 2.4.3 is where an unhandled failure goes; `reject()` is for the one
the action handled). Why `reject` and not `cancel` or `fail`: the
effect is defined as "a rejection", the word this document already uses for it everywhere, and
`cancel` suggests stopping work that has in fact already run.

#### 2.4.2 `details.keepDraft()`: a refusal that keeps the text

```tsx
<TextField
  render={<textarea rows={4} />}
  defaultValue={notes}
  valueCommitAction={async (next, details) => {
    try {
      await saveNotes(id, next);
    } catch {
      toast({ type: "error", title: "Could not save your note" });   // said once, now
      details.keepDraft("Not saved. Press Ctrl+Enter to try again.");  // the text stays, marked unsaved; in a Field, this is its error
    }
  }}
/>
```

| The action | The value | The field shows | Reported (2.4) |
| --- | --- | --- | --- |
| resolves | `next` | `next` | no |
| throws or rejects | unchanged | `next`, as an unsaved draft (`data-unsaved`) | yes |
| calls `details.keepDraft(message?)` | unchanged | the same, and `message` is the Field's error | no |
| calls `details.reject()` | unchanged | the saved value | no |

**One rule: an action that threw, rejected or called `details.keepDraft()` before it settled
has refused the request, and what it was asked to save is put back in the field as a kept
draft (3.3.1).** Nothing is written and the optimistic value reverts. A throw or a rejection is
reported (2.4); `keepDraft()` is the same refusal by an action that handled its failure, so it
reports nothing, and it can carry the message for the Field (below). "`keepDraft()`" in the
contract below covers all three unless it says otherwise. The saved value stays the saved value: it is what
`state.value` is, and what Escape and a later rollback return to.

The contract:

1. **Where it exists.** On the `details` of `valueCommitAction` of TextField and NumberField and of
   `valueChangeAction` of DateField and DatePicker (their one action, called at a commit), and of FileUpload's `uploadAction`, where the draft is the chosen file (`design/components/file-upload.md` 6: the item stays, `"failed"`, with the message as `item.message`; the items below about text do not apply), and nowhere else: the type is `Details & Rejectable & DraftKeepable` (2.2), and on every
   other action the property is `undefined`. Those are the controls with a draft stage
   (3.3.1); a Switch, a Select or a Slider has no place to hold "entered but not saved", and
   their values take one gesture to enter again. NumberField's step action
   (`valueChangeAction`) does not have it: a step writes no state.
2. **The mechanics are `reject()`'s** (2.4.1 items 1 to 4, 6 and 10): read once, when the action
   settles; calling it twice is calling it once, with the message of the last call; called after the action settled it has no
   effect and warns in development; a throw or a rejection after it is reported (2.4) and the
   text is kept either way, with the message of the call; no effect once the owner is gone; a virtual, non-own property, so a Server Function
   passed directly has none and keeps the text through a client wrapper.
3. **With `reject()` in the same action: `keepDraft()` wins**, in either order, with a
   development warning. Of two contradicting calls the library takes the one that loses
   nothing. A throw or a rejection after `reject()` alone is a rejection: the text is kept.
4. **What is put back** is what the user saw when the request was made: for TextField the text
   `next`; for NumberField the formatted value (`format(next)`), for typed text as for a step (a
   key, a button, the wheel): a typed commit already shows `format(next)` while it is pending
   (number-field.md 2.4), so `12.0` comes back as `12`. The number is kept; only its formatting
   is normalised.
   The characters on screen do not change at any point (the draft, then the optimistic value,
   then the draft again), so the caret stays, and the library writes no text the platform would
   stop counting as the user's edit (3.3.1 rule 3).
5. **Only the latest dispatch, and only when no draft is open.** `keepDraft()` has the standing
   a rejection of its dispatch would have (2.5): on a superseded dispatch it changes nothing.
   A field hidden by an `<Activity>` when the action settles keeps the draft all the same (a
   panel of Tabs the user left during the save): it is there, unsaved, when the field is shown.
   If the user has typed again by the time the action settles, their newer draft is the one on
   screen; it stays, as an ordinary draft, and commits at their next blur or commit key.
6. **The state afterwards**: `state.value` is the saved value, `state.text` the kept text,
   `state.pending` is `false`, `state.unsaved` is `true` and the element carries `data-unsaved`
   (3.3.1 rule 9). A form posts what the field shows: TextField's own text; for NumberField
   the hidden input holds the draft's number for as long as the draft is kept (until the
   user edits it, from when it posts the saved number, as during any typing).
7. **Trying again.**
   - The user changed the text: a blur or the commit key commits it, as any draft.
   - The text is unchanged and the user presses **the commit key**: the same text is
     dispatched again. This is the retry. (An unchanged *invalid* kept draft is not dispatched
     again, 3.3.1 rule 6: invalid text stays invalid, a failed save often does not stay
     failed.)
   - The text is unchanged and the field **loses focus**: nothing is dispatched and the draft
     stays. Tabbing through a form, or clicking into the field and out, must not run a failing
     save each time.
   - The library never tries again by itself: every dispatch is a key press or an edit of the
     user's, so there is no loop. The commit key followed by a blur is one dispatch (the
     commit cleared the draft). There is no part or method that commits from outside.
   - A blur between the refusal and the commit of its rollback leaves the draft too: the refused value is
     still the shown one then, which does not make the draft equal to the saved value.
8. **What ends it** is what ends any kept draft (3.3.1 rule 5); the `unsaved` mark stays
   through an edit (3.3.1 rule 9). Escape puts the saved value back and consumes the key
   (15). A form reset, and `disabled` or `readOnly` turning on, drop
   the draft: an application that makes a field read-only while it holds unsaved text discards
   that text. A controlled `value` that changes from outside ends it **when the user is not in
   the field** (3.3.1 rule 11): a Clear button, a pick elsewhere and fresh data with another value
   replace a text the user has left. While the user is in the field the draft wins, as every
   draft does, and the new value shows after Escape or the next commit.
9. **Controlled mode is the same**, and that is what the call adds over a recipe: the draft is
   the component's in both modes. The parent does not adopt the value. A parent that adopts it
   anyway holds a value equal to the draft: the field is then not `unsaved`, and the draft is
   cleared by its next commit as any draft equal to the shown value is.
10. **Every `reason`.** A `"platform"` commit can keep its text too: text typed before
    hydration whose save fails stays in the field instead of disappearing, and a refused form
    reset leaves the reset text as the draft.
11. **With validity.** A value that the field's own constraints refuse is kept without the
    action (3.3.1). `keepDraft(message)` is for what only the action can know: a check on the server,
    or a rule the app did not express as a constraint.
12. **Unmount** drops the draft, silently, as it drops any draft: a navigation is not a
    mistake. An application that wants to ask before leaving looks for
    `document.querySelector("[data-unsaved]")`.
13. **Nothing else follows.** No view-transition types (a rollback carries none), no
    `useFieldValueChange` notification (the text did not change; the message reaches the
    Field its own way, below), no entry in the event log (16.2 item 4: the log has
    no outcome entries; a retry is one more request where the component is covered).

**The message: `keepDraft(message)`.** The library adds no string (11) and holds no error
object. The optional `message` is the application's text for "this is not saved".

- **The failure is an event; the application says it as one.** A toast, or an element with
  `role="alert"`: it is announced once, when the save fails. The library announces nothing by
  itself: the save usually fails after the user has left the field, and `Field.Error` is no
  live region (field-form.md 4.2).
- **Inside a Field the message is the field's error for as long as the kept draft is
  untouched.** The control hands it to its Field as a **refusal message** (field-form.md 2.1,
  2.2): `invalid` is `true` and `messages` contains it, so `Field.Error` renders it, the
  control has `aria-invalid="true"` and names the error in `aria-describedby`, and the Field
  parts carry `data-invalid`. It is read when the user returns to the field.
- **Its lifetime is a server error's, bounded by the draft's**: shown from the settle until
  the user's next edit of the control, or until a commit is dispatched (a retry dismisses it
  at once, and a second refusal shows its own message), or until the draft is cleared (item
  8), whichever is first. `data-unsaved` can outlast it: text the user types on is still
  unsaved, with no message. It never outlasts `data-unsaved`: a `keepDraft(message)` that
  leaves nothing unsaved (the parent adopted the value, item 9) shows no message.
- **It is not a constraint.** It is not written to the custom-validity slot: the control stays
  valid for the platform, the retry is not an invalid commit because of it, and a
  form submission, which is a legitimate way to save the text, is not blocked. No focus moves.
- **Outside a Field the message is not used**, and there is no warning: one action can serve
  both. `state.unsaved` and `data-unsaved` are the same everywhere, and the lasting mark of a
  standalone field is CSS. A lasting *text* next to a standalone field cannot be kept in step
  by the application (Escape ends the unsaved state and calls nothing): a field that needs one
  is placed in a Field.
- **`keepDraft()` with no message** shows no error in a Field either: only the mark.
- Not in v1: the Field speaking the message itself with `ariaNotify()`.


Why a second call and not the alternatives: an option on `reject()` (`reject({ keepDraft:
true })`) would put a parameter on a function every action shares and that means "roll back";
making `reject()` itself keep the text on these two components would break the one rule of
2.4.1 and take away the documented way to discard a draft.

#### 2.4.3 `ActionErrorProvider`: where a failed action goes

```tsx
import { ActionErrorProvider } from "@funstack/ui/action-error";

<ActionErrorProvider onError={(error) => toast({ type: "error", title: messageOf(error) })}>
  <App />
</ActionErrorProvider>
```

```ts
export interface ActionErrorInfo {
  /** The component whose action failed, as the event log names it (16.2): "Menu", "Form". Never a part: a `Menu.Item` is "Menu", the form of a `Dialog.Form` is "Form". */
  readonly component: string;
  /** The `id`s of the `EventLogProvider`s above it (16.3); empty without one. */
  readonly scope: readonly string[];
}
export type ActionErrorHandler = (error: unknown, info: ActionErrorInfo) => void;
```

1. **Called once for every action that threw or rejected** (2.4), with what was thrown. Never
   for `details.reject()` or `details.keepDraft()`, never for a cancelled action (2.4) or a
   navigation of Next.js (item 12), never for an `on*` handler.
2. **When and where**: in the reaction to the rejection (for a synchronous throw, in the event,
   or a microtask later where the component wraps the action in an `async` function), outside
   render and outside any transition. `toast()` and a plain `setState` work there. The rollback
   is already scheduled; the report does not wait for its commit.
3. **The nearest provider above the component that owns the action**, as of that component's
   last committed render. Providers do not chain: an inner provider replaces the outer one for
   its subtree, which is how a region gets its own message, or its own Error Boundary (item 6).
4. **`info` is identity only.** It carries no value, no `details` and no text: what the user
   typed must not reach a reporting tool by default (16.7). An app that needs more catches in
   the action, where it has everything, and calls `details.reject()`.
5. **Superseded and gone owners are reported the same way**, to the provider the owner last
   rendered under.
6. **A handler that throws opts in to the Error Boundary.** A synchronous throw from `onError`
   is rethrown from the render of the owning component, so the nearest Error Boundary above
   that component shows its fallback: `onError={(error) => { throw error; }}` is the behaviour
   the library had before this rule. If the owner is unmounted or hidden by then, the throw
   goes to `reportError`. A promise returned by `onError` is not awaited; its rejection goes to
   `reportError`.
7. **No provider**: the error goes to the global `reportError` (a window `error` event, so the
   console, monitoring tools and test runners see it; `console.error` where it does not
   exist), through `reportDropped` (`internal/action/report-dropped.ts`). In development the
   library warns once per page that no `ActionErrorProvider` is rendered and that the user saw
   no message. The app stays either way.
8. **`onError` need not be stable**: the latest function is read when an error arrives.
9. **It is a client component with no markup.** `onError` is a function, so the provider is
   rendered from a client module.
10. **Separate from `EventLogProvider`** (16). One decides what the user sees and may throw;
    the other observes and may never change or delay a component. The log has no entry for an
    outcome (16.2 item 4), and this rule adds none.
11. **What the library cannot catch.** An action wrapped in `useActionState` never rejects: a
    throw inside it is React's, from the render of the component that called the hook, so it
    reaches an Error Boundary.
12. **A navigation of Next.js is not a failure.** `redirect()`, `notFound()`, `forbidden()` and
    `unauthorized()` throw, also through the promise of a Server Function, and an Error Boundary
    of Next handles the error. An error whose `digest` is a string that starts with `NEXT_`
    therefore never reaches `onError`, with or without a provider: it is rethrown from the
    render of the owning component, or goes to `reportError` if the owner is unmounted or
    hidden. The test is one function (`isNextControlFlow`, `internal/action/action-error.ts`),
    because the format is Next's own and may change. An error that another framework navigates
    with is a rejection like any other: `onError` rethrows it (item 6).

### 2.5 One action at a time

React neither cancels nor orders overlapping actions. Two saves of one control would be in
flight together: the server may apply them in either order, and a parent that sets its state
after the `await` ends on whichever finished last. So the library does not overlap them.

**While a promise that an action prop returned is unsettled, the library does not call that
prop again.** What happens to an act of the user in that time depends on what the prop is for:

| The prop | A new act meanwhile |
| --- | --- |
| The action of a pure trigger (`Button`, the Close parts, `Menu.Item`, `Toast.Action`) | **ignored** (`whilePending`, 2.5.1) |
| `Form.Root action` | the same data: **ignored** (`whilePending`); other data: waits its turn, every submission in order (2.7) |
| A single value (Toggle, Tabs, Select, RadioGroup, an overlay's `open`, Collapsible's `open`, Accordion and ToggleGroup with `exclusive`, a commit action), and the steps of Slider and NumberField (`valueChangeAction`) | shown at once; **the newest waits**, and a value it replaces is never passed to the action |
| `uploadAction` (FileUpload) | shown at once; each file is its own call, **three run at once** and the others wait in list order (`design/components/file-upload.md` 6). The rule of this section is about one value saved twice; two files are two values |
| A set (CheckboxGroup; ToggleGroup and Accordion without `exclusive`; Combobox in multiple mode; MultiSelect), and the `removeAction` of TagGroup and FileUpload | shown at once; **every change waits its turn**, in the user's order, none dropped |

```tsx
// Right as written: the saves reach the server in order, and the last `setOn` is the latest.
<Toggle pressed={on} pressedChangeAction={async (next) => { await save(next); setOn(next); }} />
```

1. **Only an unsettled promise makes anything wait**, and a call that has not returned yet (an
   action that changes its own owner: the inner change is called after the outer one). A synchronous action never does, and an
   act on an idle owner is never delayed: its action is called in the user's event (2.3).
2. **The unit is one action prop of one component instance.** Different props are independent:
   Combobox's value and its `open`, each `Menu.CheckboxItem`, and the steps and the commit of a
   Slider or NumberField (`valueChangeAction` and `valueCommitAction`). A commit is therefore
   not ordered after the calls of its steps; an application that saves, saves in one of the two.
3. **On screen nothing waits.** The optimistic value follows every act, and `data-pending`
   lasts from the first act until the last call has settled. A replaced value leaves no trace:
   no call, no report; its event-log entry was made at the act (16), like every other.
4. **The turn comes when the call before has settled, and the action called is the one of the
   user's act.** It is the function that the prop held when the user acted, never a later one, and
   this holds for values, steps, commits, removals, the requests and facts of an overlay, and
   submissions. With `(next) => save(item.id, next)` a later function could write a change of A to B.
   `useActionState` does the same: React keeps the action of the dispatch. A refused value that
   is committed late (3.3.1 rule 6) is acted on when it is committed: the action of that moment.

   **A control or form that switches to another record needs `key={record.id}`.** Without it,
   changes of A that wait can be lost or mixed with B's: the library cannot tell another record from a
   render of the same one, so an act on B replaces A's waiting value, a set of B is saved with A's
   pending items, B's close counts as A's, and B's submission with the same data is a duplicate.

   So the closure of a waiting call is as old as the act, and does not have what the call before
   it set. An action that derives its state from the state before uses the updater form:

   ```tsx
   removeAction={async (id) => {
     await api.remove(id);
     setTags((tags) => tags.filter((t) => t !== id)); // not tags.filter(…): two quick removals bring one back
   }}
   ```

   A turn waits for no commit of React. So a component that throws in an update that the call before
   made cannot stop it. React shows that error, like every update after it, when the calls
   that wait have settled too: it holds a render error while an async action is pending. For
   the owner's own failure that is rethrown in its render (an `onError` that throws, a Next.js
   `redirect()` or `notFound()`) the library ends the transitions of the waiting acts at once, so
   they delay neither the Error Boundary nor the navigation; they are still called, one at a
   time, outside a transition.
5. **A waiting act is called like an act made at that moment** (2.3): the path is chosen by
   what else is pending then. `details` is the object built at the user's act, with its
   `reason` and its own fields; only `valid` follows a rebuilt `next` (2.2). **`details.event` is the user's event, which is over**:
   `preventDefault()` does nothing, and the browser's user activation may have expired (a
   clipboard write, `window.open`, a file picker, fullscreen). An action must not rely on being
   called inside the user's event. That was already true after its first `await`.
6. **`next`.** A single value: as dispatched. A set: what the user saw when they made the change,
   without the changes in it that have failed since. So an
   action may save `next` whole or `details.added` / `details.removed`; both agree with the
   screen. Controlled, it is built from the parent's value at the act, never from a newer one,
   which may be another record's and cannot be told from it. So what the parent does to the value
   meanwhile ("Clear all", a list normalised by the server) is not in it; an app that does this
   disables its button while the control is pending, or saves the patch. A set's change made
   without an action prop while a call runs keeps its place in the order too; a single value is
   then written at once and supersedes the call (3.3).
7. **The next call is made whatever became of the one before**: resolved, thrown,
   `details.reject()`, an `AbortError`, a redirect that a framework threw. A failure undoes its
   own change alone and is reported as 2.4 says. The user made the later change; it is theirs. (An
   overlay is not asked for what it is already: 3.9.1.)
   **A failed change leaves the screen at that moment**, for every value, also while an unrelated action, or
   an async transition of the app that the library cannot see, is pending: the next change is built on what
   is shown, and a Toggle's next press asks for the opposite of it. Then shows what is left: a newer change that waits, else the
   last one that did not fail, else the value. The undo is rendered before the browser handles the next
   event, so no press is built on a refused value. It is made before the report but rendered after `onError` returns:
   what `onError` renders never shows before it, but an `alert()` opens over the refused value. **The exception is a text that is kept** (2.4.2: TextField and NumberField, a commit that threw,
   rejected or called `keepDraft()`): the field puts it back as its draft in the commit that ends the transition,
   and shows the same text until then. While another action is pending it does so at once.
8. **An owner that is gone still gets its calls.** Unmounting or hiding it drops nothing. A
   page that is closed does: a waiting call is never made, as a request in flight may never
   arrive.
9. **A fact ends the wait.** A fact (3.9) is adopted at once, and the acts that
   were waiting for a turn are dropped with what they asked for: they are older than what
   happened. The call that is running goes on; its outcome changes nothing on screen.
   A fact that is told to the action itself (an overlay with `openChangeAction` alone, 3.9.1)
   is told at the action's turn.
10. **A waiting act counts as pending** for the path of other dispatches (2.3.1), from the act:
    its transition is open.
11. **An action that never settles blocks its owner**: later acts show and are never saved.
    In development, an act that has waited 10 seconds logs one `console.warn` per owner, naming
    the component and the prop. It states a fact (something has waited that long), so a slow
    upload gets it too, rightly.
12. **Wanted overlap is asked for**: `whilePending="run"` on a pure trigger or a `Form.Root`
    (2.5.1). No value owner offers it. The library passes no abort signal.
- **Overlap never includes user input.** An action that awaits a promise another user action is
  supposed to resolve cannot overlap with it: the second action's commit can be held by the
  first (section 2.3 item 6). Design flows as independent dispatches.

#### 2.5.1 `whilePending` on pure triggers

```ts
/** What a pure trigger does with an activation that arrives while its own action is pending. */
export type WhilePending = "run" | "ignore";
```

```tsx
<Button action={save}>Save</Button>                                        // one save at a time
<Button action={() => setCount(count + 1)}>+1</Button>                     // synchronous: never pending, every click runs
<Button action={enqueueJob} whilePending="run">Add job</Button>            // async, and every click runs
<Dialog.Close action={deleteItem}>Delete</Dialog.Close>                    // one run, then the close
<Form.Root action={save}>…</Form.Root>                                     // a double click submits once
```

This section is the library-wide rule: the prop, the default of every part and what each value
guarantees. The mechanics (the click handler, the guard, the per-part behaviour) are in
`design/components/button.md` 5, 16 and 18, and in `internal/action/use-pure-trigger.ts` /
`use-action-trigger.ts` (3.4).

A string, not a boolean, so that a later mode can be added without a second prop; the two
values name what happens to the new activation. Every pure trigger **part** accepts both, so
the prop can be computed (`whilePending={saving ? "ignore" : "run"}`). A pure trigger that
carries a value and is not a part the user presses (`completeAction`, 2.1) has no
`whilePending` and always runs. **Not offered: `"queue"`**: value owners queue (2.5), and
ordered, result-threaded runs of a trigger are `useActionState`, passed as `formAction` or
called from the action.

**The default is `"ignore"` on every part that has the prop.** A second run of the same save,
delete or submission is almost never wanted, and nobody should have to know a prop to prevent
it. The cases that do want every activation are mostly synchronous (a counter, a zoom step),
and those are not affected: **a part ignores only while a promise its action returned, or the
close that follows the action, is unsettled** (below), and a synchronous action returns none. An async action that must run on
every activation (a queue) says so: `whilePending="run"`.

**One prop name for "activating this part closes its container": `closeOnActivate`.** It is the
prop of every button-like part whose activation the library follows with a close of the
container: `Menu.Item` and `Toast.Action` (default `true`), `Menu.CheckboxItem` and
`Menu.RadioItem` (default `false`), `NavigationMenu.Link` (default `true`; no action, the close
happens at the click). The menu's items close at the activation, without waiting for their
action; for `Toast.Action` the close waits for the `action` and happens only if the latest run
resolved (below). The name states which activation closes, not the moment.
**`closeOnSettle` is a different prop and exists on `Dialog.Form` (and its aliases) only**: a
form has no activation of a part, and "settled" there means more than "the action resolved"
(the submission did not throw **and** no `Form.Root` field error came back,
`design/components/dialog.md` 8.1). No other part takes `closeOnSettle`, and no part takes both.

| Part | What one activation does | `whilePending` |
| --- | --- | --- |
| `Button` with `action` | runs the consumer's `action` | `"ignore"` |
| `Button` with a function `formAction` | React submits the form with the consumer's function | `"ignore"` |
| `Button` with neither (plain, URL `formAction`, `command`, link) | the native default action | nothing is ever pending: the prop has no effect |
| `Dialog.Close`, `Popover.Close`, `Drawer.Close`, `AlertDialog.Cancel`, `AlertDialog.Action`, `Menu.Item` without `action` | the library closes the overlay | the prop has no effect: there is no run of the part's own to guard, and a repeated click is a no-op (2.3 item 8). The part still shows `data-pending` while the close it asked for waits (4.3), without `aria-disabled` |
| the same parts with `action`, and `Toast.Action` | the consumer's `action`, then the library's close (with `closeOnActivate`). `Menu.Item`: the close in the same event (`design/components/menu.md` 2.3) | `"ignore"` |
| `Form.Root`, and `Dialog.Form`, `Drawer.Form`, `AlertDialog.Form`, which render it (2.7) | a submission | `"ignore"`: a **duplicate** of the pending submission is cancelled; a submit with other data runs (2.7) |
| `Form.Submit` | submits its form | no prop: the form's. Never `aria-disabled` from pending: with changed data it submits (3.6) |
| `Menu.CheckboxItem`, `Menu.RadioItem` | a state change (`useControllableAction`) | no prop: the newest waits (2.5) |
| `Slider.Root`, `NumberField.Root` steps (`valueChangeAction`; `NumberField.Increment` / `Decrement` request them) | a state change, one step of a gesture | no prop: the newest step waits (2.5) |
| a toast's `onClose` | a handler, not an action (2.1): runs once when the toast leaves, by construction | no prop |
| `OTPField.Root` `completeAction` | a pure trigger that carries a value (2.1): each edit that leaves the code complete | no prop: every completion runs. A second completion while one is pending is a different code (or the same code entered again to retry); `"ignore"` would drop what the user typed |

`toast({ action: { label, action } })` (`ToastActionOptions`) carries no `whilePending`: the
behaviour props live on the part, so the consumer sets it on `<Toast.Action>`.

**The effective value** is `whilePending ?? "ignore"`, read when the activation
arrives (a change while a run is in flight applies to the next activation; the rendered
`aria-disabled` follows the current render). At runtime only the string `"ignore"` ignores; any
other value runs. No development warning for a part on which the prop has no effect. A closing
part without an `action` of its own has nothing of its own in flight to ignore, so it never
renders the pending `aria-disabled`.

**`"ignore"`.** While a promise the part's action returned is unsettled, and while the close that a
Close part requested after its action, or a `Menu.Item` with it, is pending, a click, Enter or Space:

- starts nothing: no second run, no continuation;
- is `preventDefault()`ed, which cancels the click's **default action**: a `render`ed link does
  not navigate again, a function-`formAction` Button does not submit the form again (the
  implicit-submission click on the default button included), a `command` / `popoverTarget`
  does not run again. It is not `stopPropagation()`ed, and other listeners (focus, hover, the
  consumer's pass-through handlers) are untouched;
- **leaves the focus where it is.** An action may move the focus ("Send again" moves it to the message
  field), and the second press of a double click would bring it back to a part that goes away when the
  action ends. So the `mousedown` of the primary button is `preventDefault()`ed too, after every
  `onMouseDown` ran. A part that has the focus keeps it. A press that runs moves the focus as the browser does;
- finds the part rendering **`aria-disabled="true"`** (3.6).

**Only an unsettled promise ignores.** A synchronous action is over when it returns, whatever
it started: on the transition path the part still renders `data-pending` while the content its
action changed is loading, and a click in that time runs (Next, Next, Next on a pager). So
`data-pending` and `aria-disabled` are two things: `data-pending` is the part's transition,
`aria-disabled` is "a promise of mine, or the close after it, is unsettled".

**The close after the action** is part of the run: the user pressed Delete once, and the dialog is
still there only because `openChangeAction(false)` is awaited. The part is released when the
Root's pending ends, however it ends: a refused close (the controlled parent keeps it open) and a
failed one let the next press run the action again.

The guard reads the synchronous counter of unsettled promises in `useActionTrigger` (so two
activations in one task are caught) and, for the close, the part's own request
(`useOwnerRequest`, written with the request), never the rendered pending. `aria-disabled` is an
urgent state written when a promise is seen and when the last one settles, so it does not wait
for a held commit. The one exception is `Button`'s function `formAction`, whose only source is
React's form status, a render value.

**`"run"`.** Every activation starts a run in the part's own transition:

- the guard cancels nothing: each click also performs its default action (a link navigates, a
  `formAction` Button submits again, a command runs again). A part that cancels the click as
  its own mechanism (a Close part in library mode) keeps doing so; that is not the guard;
- **`data-pending` / `state.pending` only, no `aria-disabled`** from pending: the part still
  acts, and telling assistive technology it is unavailable would be false. `pending` stays true
  until every run has settled and the result has committed;
- **the continuation (a Close part's close, an item's menu close, a toast's close)
  runs once, when the last run in flight settles, and only if the latest run resolved**, still
  under that run's open-generation guard (3.4). So "a rejection leaves the overlay / menu /
  toast open" holds in both modes, and the part stays (pending) until its last run is done. An
  older run that resolves runs nothing; an older run that rejects after the latest resolved is
  reported and the close still runs when it settles;
- errors follow 2.4 as for any owner: every run's rejection is reported, each once. An ignored
  activation is not a run and reports nothing;
- a `Button` with a function `formAction` is React's form channel, not the library's
  transition: overlapping submissions behave as React's own submitter does, which includes
  React **dropping** the rejection of an older overlapping submission. The library cannot
  observe that rejection and does not report it; the Button page says so and points to
  `useActionState`.

"Await nothing" (`action={() => { void inc(); }}`) stays valid for "the UI must not wait" (2.3
item 5), and such an action is never ignored.

#### 2.5.2 Triggers that must not run together: `ExclusiveActions`

The unit of 2.5 is one action prop of one part. Two buttons on one record (Approve and Reject,
"Mark arrived" and "Mark done") are two units, so both can run, and the record ends on whichever
answer comes last. `ExclusiveActions` makes the parts below it one unit:

```tsx
import { ExclusiveActions } from "@funstack/ui/exclusive-actions";

<ExclusiveActions>
  <Button action={() => approve(id)}>Approve</Button>
  <Button action={() => reject(id)}>Reject</Button>
</ExclusiveActions>
```

It renders no element (a context provider; a client component that a Server Component may
render). Its **members** are the pure triggers below it in the React tree that have a
`whilePending` prop (16.1 of `design/components/button.md`: `Button`, the Close parts,
`Menu.Item`, `Toast.Action`) and are given an `action`, each with its nearest `ExclusiveActions`.
A part without one has nothing to exclude: a Cancel still closes its dialog while a member runs.

**While a promise that the action of one member returned is unsettled, the other members are
disabled by the group.** It is `whilePending="ignore"` (2.5.1) with the group as the unit:

1. **The member that runs** is as it is alone: `data-pending`, `aria-disabled="true"`, a repeat
   ignored.
2. **The others are unavailable** (3.6.2, "an outer part says so"): a click runs nothing and is
   cancelled. They render as a disabled part that stays focusable (`focusableWhenDisabled`):
   `aria-disabled="true"`, `data-disabled`, `state.disabled: true`, no native `disabled`, so the
   focus and the tab order do not change for the length of a save. The app's style for a disabled
   button is what the user sees, and no new attribute is needed.
3. **It lasts as long as the member's own guard**: from the call until the promise has settled
   (for a part that closes something, until that close has settled: 2.5.1), and no longer. It is
   the urgent state that ends a Button's own `aria-disabled` (`awaiting`, internal-hooks.md 3.4),
   held by the provider: it does not wait for a commit that React holds for another action.
4. **The guard is synchronous**, a counter in a ref of the provider: two members activated in one
   task are one run.
   The hold belongs to the promise, so a member that unmounts while it runs still releases the
   group when the promise settles; a close that it then asked for holds no longer than the part
   is mounted and visible (a hidden `<Activity>` ends it). The hold is the provider's state: **a group
   that unmounts forgets what runs**. For buttons in an overlay it goes around the Root, not inside the
   Popup, whose content can unmount while the action runs (a dialog in library mode, a context menu).
5. **A synchronous action blocks nothing**, as it is never ignored itself. A member with
   `whilePending="run"` is outside the group in both directions: it is never blocked, and its runs
   block nobody.
6. **A failure ends it** like a success, and is reported as 2.4 says.
7. `children` may be a function of `{ pending: boolean }`, true while a member runs: for what is
   not a member (a Select, a form, the app's own element), `disabled={pending}`.

**An action that waits for a member of its own group** (a confirm dialog whose Action is below the
same provider) blocks the button it waits for. A Cancel without an action, or Escape, still answers.
A dialog that an action waits for gets an `ExclusiveActions` of its own (the nearest provider wins).
A dialog opened during a run is not exempt by itself: "Reject…" that asks for a reason in a dialog,
opened while Approve runs, is what the group must block, and the library cannot tell the two apart:
only the app knows what its action waits for. The inner group is the app's claim. It is safe because
the outer action waits for that dialog, so the two do not compete; around a dialog that no running
action waits for, it removes the protection.

In development, a blocked press in a `<dialog>` that was not open when the run began logs advice once
(`adviseOnce`), naming the inner group. It may be a false alarm in the "Reject…" case, on a button that
is visibly disabled. No message when a group unmounts during a run: leaving the page looks the same.

Not members, and the reason: a value control (its changes wait their turn, 2.5; being ignored
would lose the user's value); a `Form.Root` (its own rule, 2.7); a `Button` that submits with a
function `formAction` (React's form channel: the library sees no promise); the parts of a
FileUpload (`Remove` and `Retry` are not pure triggers, and an upload must not disable a page's
buttons for its length). A `Form.Root` that waits for uploads is no member either: its
`pending` is what an app disables other controls with.

**The recipe without it**, for triggers that no common parent can wrap, and why it is not the
default. State set in the action must be optimistic state to show at once (`useState` shows
nothing until the action has ended):

```tsx
const [busy, setBusy] = useOptimistic(false);
<Button action={async () => { setBusy(true); await approve(id); }} disabled={busy}>Approve</Button>
<Button action={async () => { setBusy(true); await reject(id); }} disabled={busy}>Reject</Button>
```

Measured (Chromium, `memo/architect/357-exclusive-buttons.md`): it excludes, and a failure ends
it. But React ends an optimistic value with the last pending action, so while another save is
pending the pair stays disabled until that save ends; the button that runs is disabled too; and
the same code with `useState` excludes only while something else is pending, so it passes a
quick try and fails in use.

### 2.6 The "no handlers" rule and urgent updates

The library offers **action props**, which run in a transition unless one would be held
(2.3). There is no `onClick`, no
`onPress`, no `onChange`; the only handler-shaped props are the handlers of 2.1
(`on<State>Change`, `on<Event>`), and they are handlers *because* they are not transitions.

What is still reachable, and why it is not a contradiction:

- Native DOM event props the part does not itself use pass through to the element (section 1.5).
  They are the platform's, not ours, and are typed as the element's props.
- `ref` gives the element for `addEventListener` when a component needs an event React does not
  synthesize (`command`, `beforematch`).

**The urgent lane** (the vision's documented opt-out). A state that React requires to be
urgent, which today means the text of a controlled text input ("Transition updates can't be
used to control text inputs"), keeps `x` / `defaultX` and takes a **handler** instead of an
action: `inputValue` / `defaultInputValue` / `onInputValueChange`. The name is the ordinary
React `on<State>Change` form because `Action` is the library's promise of a transition, an
await and pending state, and this prop is none of those. The type says the same:

```ts
/** Called synchronously, outside any Transition, and not awaited: the urgent lane. Not an action.
 *  May return a promise; a rejection or a synchronous throw is passed to reportError (2.1). */
export type UrgentChangeHandler<T, Details extends ActionDetails = ActionDetails> = (next: T, details: Details) => void;
/** The same for a fact that carries no state (a toast's `onClose`). */
export type UrgentHandler<Details extends ActionDetails = ActionDetails> = (details: Details) => void;
```

(`void` as the return type accepts a function that returns a promise.) The form has four
users (2.1): the text of a Combobox, the text of an OTPField, the dismissal of an overlay, a
toast that left. A new one
passes the gate of 2.1 and the type guard (10.1, "Action naming").

Rules for an urgent state:

- The library sets its own `useState` for the value and calls the handler synchronously from
  the DOM event (and from its own documented writes), never inside `startTransition`, so a
  controlled parent's `setState` in the body is an urgent update.
- Nothing is awaited, pending or optimistic for it (the DOM already holds the value); the
  handler rule of 2.1 covers a returned promise and a throw.
- A controlled urgent prop follows the DOM and does not gate it.
- Everything the urgent value drives (a deferred query through `useDeferredValue`, an open, a
  selection) leaves the urgent lane at once and is a transition or a deferred render.
- A library write to an urgent state that follows a **rejected transition action** (Combobox's
  text rollback) leaves the transition before writing: an action that throws *synchronously*
  makes the wrapper's `catch` run inside the `startTransition` callback, so the wrapper yields
  once (`await undefined`) before the write and the rethrow.
- The library uses the lane only where React requires it; "transition by default" is unchanged
  for every other state. Component docs name each urgent state. Consumers who need an urgent
  update from an interaction that has no urgent handler still use pass-through or `ref`,
  unsupported as before.

Other urgent states, none of which has an `UrgentChangeHandler` prop or an `x` / `defaultX`
pair, with one exception:

- **An uncontrolled owner's value when its dispatch has nothing to await** (the urgent path of
  2.3 and 3.3). It is the exception: it has `defaultX` and an action prop, and passing the
  action puts the dispatch back in a transition. Only the library's write without an action is
  urgent, and everything the value drives that may suspend reads it through `useDeferredValue`
  (3.2).

- **A state that is urgent by design: the Toast queue.** A toast reports on an action that is
  pending elsewhere; a transition push would be held by that very action (2.3 item 5), so every
  queue mutation (add, update, dismiss, drop after exit) is a normal update. Its input is not a
  prop at all: the imperative `toast()` builds a command and dispatches it from a
  `queueMicrotask` callback, so a call made inside a `startTransition` scope (an action's sync
  prefix) escapes the scope while order is preserved; the Viewport applies the command with
  `useState`. What the toast *drives* through a request (its Action part's action) is a
  transition as usual; the report that it left is a handler, `onClose` (2.1). Its commits never
  run a view transition (5.1).
- **The files of a FileUpload.** The list, each file's status and its progress report on uploads that
  are pending for long; a transition write would be held by any action in the app. Every change (an
  add, a removal, a status, progress at most once per frame) is an ordinary update, and
  `uploadAction` itself runs outside a transition (2.3). Only `removeAction` is a transition.
- **Consumer state that reports on a pending action** (a progress value, Progress) is written
  with a plain `setState`, which after an `await` inside the action is urgent anyway; wrapping
  it in `startTransition` holds it until the very action it reports on settles (2.3 item 5), so
  the bar would sit at 0% and jump to 100%. It is the one place the library's "wrap it in
  `startTransition`" advice inverts, and component docs that display such a value say so.
- **A mirror of a browser-owned validity fact.** `Field.Root` reads `:user-invalid`, `validity`
  and `validationMessage` from its control on `input`, `change`, `focusout`, `invalid` and
  after `reset`, and writes them with `useState` from the DOM event, never inside
  `startTransition`: the DOM already holds the fact, nothing is awaited or optimistic, and the
  error element and its `aria-describedby` token must be in the DOM when the library focuses
  the first invalid control a microtask later (a transition commit would land after the focus
  move, and later still while any async action is pending). No `transition` prop
  (`design/components/field-form.md` 2.4).
- **A mirror of an image's load state.** `Avatar.Root`'s `status` is written with `useState`
  from the image's native `load` / `error` events and from a layout effect that reads
  `img.complete` at mount and on a source change, never inside `startTransition`: the DOM
  already holds the fact, and a status held by an unrelated pending action would leave the
  fallback over a loaded picture. No `transition` prop (`design/components/avatar.md` 4, 7).
- **The draft text of a NumberField** is internal: written from the `input` event with
  `useState`, because the text is not a value until it is parsed at commit (blur, Enter, or
  before a step). The value under a held `Increment` / `Decrement` button follows Slider's
  `live` rule (3.2).
- **The draft text of a TextField** is the same state without the parse: the text being
  edited, written from the `input` event, shown instead of the saved value until a commit
  (blur, Enter), an Escape revert or a reset clears it (`design/components/text-field.md` 2).

### 2.7 Form-level actions are a separate channel

`<form action>`, `useFormStatus` and React's automatic form reset are React's form channel. A
control's `<state>ChangeAction` is per-control and runs in the control's own transition. The two
are independent and the library does not couple them:

- A control inside `<form action={serverFn}>` with no change action is an uncontrolled native
  input that posts `name=value` with the form; `useFormStatus().pending` covers the submit.
- A control **must not** fold `useFormStatus` into its own `pending`: that would mark every
  control in the form pending during a submit. A consumer who wants that reads `useFormStatus`
  in their own `className` function or styles `form:has(...)`. A part that **has no action of
  its own** may expose the form channel's pending as its `pending`: `Field.Root`, `Form.Root`
  and `Form.Submit` do, and a control inside a Field keeps its own `data-pending` for its
  own action, so the two meanings never share an element. A part with its **own** function
  `formAction` (`Button`) may expose the channel's pending **for its own submissions only**:
  `useFormStatus().action` is the latest submitter's function, so once `status.pending &&
  status.action === formAction` has been rendered the part latches it and stays pending until
  the channel is idle: pending from its own submission until the form's submissions have all
  finished, and never for another submitter's alone (`status.action` is overwritten by an
  overlapping submission, so a bare comparison would lose it). This is the third and last allowed
  reading of the channel; a plain `type="submit"` button with no `formAction` reads nothing.
- A part may **observe** the form channel to perform a platform side effect after a successful
  action (`Dialog.Form` closes the dialog once the action's transition settles); it never wraps
  the action (so a Server Function keeps progressive enhancement) and never reports form pending
  as its own `pending`. `Form.Root` goes one step further while keeping both properties:
  it renders a function `action` **unwrapped** on the element and, after hydration, runs it
  itself from `onSubmit` (`preventDefault()` + its own `useTransition`); react-dom then skips its
  own action run and its automatic reset but still starts the form's pending status, so the
  app's own `useFormStatus` readers work, and the reset becomes `autoReset` (a settle with no
  errors).
- **A `Form.Root` is pending for its own submission** (item 5 of 2.3 for forms;
  `design/components/field-form.md` 3.2). The Root, `Form.Submit`, `Form.Error` and the Fields
  inside read the Form's pending, not `useFormStatus`. A submission is over when the action's
  promise has settled if the action returned errors, or succeeded and the Form has nothing left to do
  (`autoReset={false}`, no `Dialog.Form`). It is over when React commits the submission's transition if the
  result is the parent's (`errors` / `error` props, `useActionState`), or if a reset or a close
  follows the success: both are about what that commit shows. The second waits for every
  pending action in the app, and so does the app's own `useFormStatus`: React holds both, and
  the library does not end a form whose answer React has not shown. A submitter with its own `formaction` and a string `action` stay on React's / the
  browser's path.
- **`Form.Root` ignores a duplicate submission by default** (`whilePending`, default `"ignore"`,
  2.5.1): a submit whose form data equals that of the newest submission, while that one is
  pending (a double click, Enter and a click), is cancelled before anything starts. **A submit
  with other data waits its turn**, as a change of a set does (2.5): its `FormData` is taken at
  the submit, and the action is called with it when the submissions before it have settled, in
  order, none dropped (two submitters are two intents, so a newer one does not replace an
  older one). Not for an action that returned no promise (a `useActionState` dispatch, which
  React queues itself). `whilePending="run"` runs everything at once, duplicates too. A
  submitter with its own `formaction` is React's path: the form neither ignores it nor compares
  with it. The comparison and its limits: `design/components/field-form.md` 3.6.
- **A submission that throws or rejects is rolled back and reported** (2.4): no reset, the
  values stay, no focus moves, nothing is announced, the errors shown before stay as they were,
  a dialog around the form stays open. With several submissions, the newest one decides whether
  the form resets and the dialog closes. An expected failure is still better returned than
  thrown (`error`, `errors`), because then the form can show it where it belongs.
- **`Dialog.Form`, `Drawer.Form` and `AlertDialog.Form` render a `Form.Root` when `action` is a
  function**, so the smallest dialog form has the guard, the error rule and `errors` without a
  `render` prop. With a string `action` or `method="dialog"` they render a plain `<form>`.
- Field errors an action returns reach fields through `Form.Root errors`, keyed by field `name`
  (`useActionState`'s result in the common case), or as the action's return value: a
  `FormActionResult`, `{ errors, error }`, which the Form then holds as its own state. A returned error that the Form cannot
  show (another shape) is reported like a thrown one (2.4). It is one of the
  two return values of an action prop that the library reads; a Form has no `details` to carry a
  `reject()` or a message. The other is the string an `uploadAction` returns, the form value of that file: a Server
  Function passed directly has no other way to give it.
- **A submission waits for the uploads of a FileUpload in the form**, and is sent when they have ended
  (`design/components/field-form.md` 3.6.2). The Form is pending meanwhile; nothing in React is held.
- "Autosave on change" is `checkedChangeAction={saveSetting}` (a Server Function may be passed
  directly, section 2.2); "submit on change" is
  `checkedChangeAction={() => formRef.current?.requestSubmit()}`.
- Entanglement (2.3 item 5) applies across the channels. A `Form.Root` submission counts as
  pending (2.3.1), so a control's dispatch during it takes the event path; a plain
  `<form action>` cannot be seen, and a control's transition waits for it.
- React's reset after a successful form action is a residual browser path for controlled native
  inputs (section 3.5).

---

## 3. State model

### 3.1 Controlled / uncontrolled

Every controllable state `x` of type `T` comes as a triple:

| Prop | Type | Meaning |
| --- | --- | --- |
| `x` | `T \| undefined` | Controlled value. `undefined` means uncontrolled. |
| `defaultX` | `T` | Initial value in uncontrolled mode. |
| `xChangeAction` | `ChangeAction<T, ...>` | Called on every user-initiated change (and automatic fallbacks, with `details.event === undefined`). |

"None selected" is `null`, never `undefined`, so that `undefined` always means uncontrolled.
Switching between modes after mount is unsupported (dev warning), and so is setting both `x`
and `defaultX`. **Every controllable state warns, the urgent ones included** (`OTPField.Root`'s
`value`, Combobox's `inputValue`): one helper in `internal/`, `useModeWarnings`, called by `useControllableAction`, `useStepCommit`
and the two urgent owners.

**A set-valued prop accepts a readonly array**: `value` / `defaultValue` (Accordion,
CheckboxGroup, ToggleGroup, MultiSelect, and Combobox, Listbox, Tree and Grid in multiple mode),
`Tree.Root`'s `open` / `defaultOpen` and `CheckboxGroup.Parent`'s `values` are typed
`readonly V[]`, so an `as const` list or a value read from a `State` type-checks. The action
still receives a fresh, mutable `V[]`. The shape is an array everywhere, in and out, never a
`Set`: the order is visible in some components (chips, the posted form entries), an array
survives `JSON.stringify`, and one shape serves every component.

**The order of a set-valued value is never part of its meaning to the library.** Every
comparison the library makes is a set comparison, duplicates are ignored, and a controlled
parent may pass the values in any order. The array the library **emits** (`next`,
`state.value`, `details.added`, `details.removed`) has a defined order, one of two:

| Family | Components | Emitted order |
| --- | --- | --- |
| A **group** of items the Root reads from the DOM | Accordion, ToggleGroup, CheckboxGroup | **Document order** of the Items, read when the dispatch is made; a value with no Item comes last. `state.value` uses the order as of the Root's last render, and the value's own order in the server render and the first client render. It is the order native checkboxes post in. |
| A **collection** (section 17) | Listbox, Combobox, MultiSelect, Tree (`value` and `open`), Grid | **The value's own order**: the order of `value` / `defaultValue`, then each new value appended (pick order; for `open`, the order the branches opened). A range, select-all or `*` appends its values in document order. `details.removed` is in value order. A form reset gives the reset target's order. It is the chip order and the order of the hidden inputs, so of `formData.getAll(name)`. |

**Not a set: a Slider with several thumbs.** Its `value` / `defaultValue` is also a
`readonly number[]`, but a tuple, not a set: one number per `Slider.Thumb`, the position is the
thumb's `index`, the values are in ascending order, and the action receives the whole array in
that order. None of this paragraph's rules apply to it (no set comparison, no `added` /
`removed`); `design/components/slider.md` has its rules.

A consumer who needs another order sorts the array. For membership tests over a large value
(a row asking "am I selected?" in a list of thousands), build `new Set(value)` once rather than
calling `value.includes` per item.

**One or many: a selection names its mode; independent items have `exclusive`.** A component
that holds either one value or a set says which with one Root prop, fixed at mount, and the
value type is a union discriminated on it. Which prop depends on what the state is:

| The state is | Components | Prop | Values (default first) | Value type |
| --- | --- | --- | --- | --- |
| a **selection**: the user picks items out of a collection (`aria-selected`; `value` is what is selected) | `Combobox.Root`, `Listbox.Root` | `selectionMode` | `"single"`, `"multiple"` | `V \| null` / `readonly V[]` |
| the same, where selecting is optional | `Tree.Root` (and Grid) | `selectionMode` | `"none"`, `"single"`, `"multiple"` | no `value` props / `V \| null` / `readonly V[]` |
| **independent on/off items**: each item is open or pressed, and the only question is whether turning one on turns the others off | `Accordion.Root`, `ToggleGroup.Root` | `exclusive` (boolean) | many (`readonly V[]`); `exclusive` → `V \| null` | |

- `selectionMode` has the same three words everywhere; a component lists only the modes it has,
  and keeps the default of its pattern (a listbox selects one, a tree selects nothing).
- `exclusive` is the platform's word (exclusive `<details name>` groups). An accordion's open
  items and a toggle group's pressed buttons are not a selection, so they have no
  `selectionMode`, and "none" has no meaning there.
- **A component whose two modes need a different anatomy is two components** (`Select` and
  `MultiSelect`; `RadioGroup` and `CheckboxGroup`), not a mode.
- The variants of such a union are named `<Component><Part><Mode>Props` (9.4).
- **`multiple`, deprecated.** `Combobox.Root` and `Listbox.Root` accept a boolean `multiple`
  as a deprecated alias through the beta, on those two Roots only: `multiple` (true) means
  `selectionMode="multiple"`. `selectionMode` wins when both are
  given. It stays in the types, marked `@deprecated`, so existing code compiles and editors
  strike it through; the pair `multiple` with `selectionMode="single"` is a type error. A Root
  that receives `multiple` (any value) warns once in development, naming the new prop (advice,
  `console.warn`: the Root works as asked, 9.5). No new
  component gets the alias, and it is removed before 1.0.

One accepted exception to the third name (TextField): its triple is `value` / `defaultValue` /
`valueCommitAction`. The saved text changes once per edit, at the commit, and
`valueChangeAction` on a text input would read as a per-keystroke prop, which does not exist
(2.1, the commit row; `design/components/text-field.md` 2.1).

One accepted exception (Select): `Select.Root`'s `value` is `string`, with `""` for the
placeholder option. A single `<select>` has no empty state other than an option (`select.value`
is always a string) and `""` is what `required` validates against, so `null` would be a second
spelling of the same DOM state. With neither `value` nor `defaultValue` the Select adopts the
browser's own default (the first enabled option) at mount without a dispatch and without a
warning (`design/components/select.md` 5).

`defaultX` is read once for the initial value. **Native form controls additionally use the latest
`defaultX` as the form-reset target** in uncontrolled mode (the library mirrors it into
`el.defaultChecked` after every commit, which is React's own rule for a plain uncontrolled
input); in controlled mode the reset target is React's mount-time value (section 3.8).

A component whose UI cannot deselect may still receive `null` from a **platform path**: a form
reset can empty a radio group, so `RadioGroup`'s `valueChangeAction` is typed `string | null`
and receives `null` only with `reason: "platform"`. Tabs keeps `string` because it has no
platform path that empties it.

```tsx
// Uncontrolled
<Tabs.Root defaultValue="general" valueChangeAction={(v) => analytics.track(v)}>

// Controlled, local state: update in the sync prefix (a Transition update).
<Tabs.Root value={tab} valueChangeAction={(v) => { setTab(v); }}>

// Controlled, server-backed: update on success, re-wrapped after the await.
<Tabs.Root value={tab} valueChangeAction={async (v) => { await save(v); startTransition(() => setTab(v)); }}>
```

### 3.2 Three values, two audiences

The state owner (`Root` or the single component) holds:

| Value | Source | Lane | Shown by |
| --- | --- | --- | --- |
| `committed` | `x ?? internal` | transition on the awaited path, urgent on the urgent path (3.3); a controlled value has the lane its parent wrote it in | nothing directly: it is the base of the two rows below |
| `deferred` | `useDeferredValue(committed)` | the lane of `committed` when that is a transition (a transition render passes a deferred value through unchanged); a deferred render one step behind when `committed` was written urgently | content regions (`Panel`, `Popup`), everything that may suspend, and every DOM write that reveals them (`showPopover()`, `showModal()`, `<details open>`) |
| `optimistic` | `useOptimistic(committed, reducer)` | sync | trigger parts (`Tab`, `Trigger`, `Toggle`): `aria-pressed`, `aria-selected`, `data-selected`, state passed to their function props. ARIA state only where the optimistic value is what is displayed: a `<button>` overlay Trigger renders no `aria-expanded` at all (a `popovertarget` invoker: the browser exposes the popup's state), and where the attribute is still rendered (a non-button Trigger render, the Combobox Input) it follows the shown popup, the `shown` mirror below |
| `pending` | `useTransition()`, or `committed` and `deferred` differ | sync | `data-pending` on the owner and on the trigger that initiated the change (4.3) |
| urgent (`inputValue`, the active option of a listbox) | `useState`, written from the DOM event; reported through an `on<State>Change` handler, not an action (section 2.6) | sync, urgent | the controlled text input; `aria-activedescendant` and `data-active` |
| urgent, internal (the value a slider gesture has reached, `live`; NumberField's draft text and the value under its held button; TextField's draft text, shown by its input while one is open) | `useState`, written from the pointer or `input` event; no consumer-facing urgent action | sync, urgent | the thumbs, while a pointer is captured or a step or commit is in flight (`held`); otherwise they render `optimistic` (Slider 2.2) |
| urgent, internal (`shown`: the popup is in the top layer) | `useState` in `usePopoverRoot` (Popover, Menu, Combobox, MultiSelect; Dialog has none), written by the Popup from its `toggle` event (read from `:popover-open`, never `newState`), set at mount for a pre-hydration open, cleared when the Popup unmounts; never inside a transition, so neither a pending notification nor an action entangled with it can delay it | sync, urgent | `aria-expanded` on a non-button overlay Trigger render, on the Combobox Input and on MultiSelect's `button[role=combobox]` Trigger (library mode; any other `<button>` Trigger is a `popovertarget` invoker and renders none; MultiSelect's renders it because the `combobox` role requires the state and the button is no invoker before hydration, multi-select.md B.9); `false` on the server and at hydration |

**Virtual focus is urgent library state.** Where a pattern keeps DOM focus on one element and
moves focus virtually with `aria-activedescendant` (Combobox), the active item is a plain
`useState`, never a transition and never a dispatch: it is focus, which is immediate and
browser-owned everywhere else in the library, and a transition would freeze it while any async
action is pending (entanglement, section 2.3 item 5).

**A roving Tab stop over children the library did not render is urgent library state that lives
outside React** (Toolbar and a standalone ToggleGroup): which item carries `tabindex="0"` is a
focus fact, not a value, so it is a ref updated from `focusin` / `focusout` / `pointerdown` and
re-derived in layout effects, and the attribute is written through the DOM by the container's engine (section
7.4), never rendered by the items. No `useState`, no transition, no `data-*` attribute.

**The position under a captured pointer is urgent library state** (Slider), for the same
reason: `useOptimistic` holds a value only while a transition is pending, and a step whose
action is synchronous settles in a microtask, so between two pointer moves the thumb would
revert to the committed value. The component keeps the gesture's value in a plain `useState`
and renders it while a pointer is captured or any of its dispatches is in flight, else the
optimistic value; the consumer-facing actions stay transitions.

**Trigger parts render optimistic state; content regions render the deferred committed state.**
This is the load-bearing rule of the whole design and it follows from React, not taste:
optimistic and urgent updates render at sync priority (verified: `dispatchOptimisticSetState`
uses `SyncLane`), and a sync render that suspends shows the Suspense fallback. Keying a panel
off optimistic state, or off a value that can be written urgently, would flash the fallback
whenever the new panel loads data. Keying it off `deferred` keeps the old panel visible, marks
the tab `data-pending`, and swaps when the data is ready, on both paths of 2.3: in a transition
render `deferred` is the new value at once and the transition waits for the content; after an
urgent write React renders the new value in a background render that waits the same way
(verified in Chromium and Firefox with an action-less Tabs whose panel suspends: no fallback,
old panel kept, `data-pending`; `memo/architect/pending-entanglement-206.md`). That is the
Suspense-native behaviour the vision asks for.

Three consequences of the `deferred` row:

- **`optimistic` is `useOptimistic(committed)`, not of `deferred`**, so on the urgent path a
  trigger part shows the new value in the event's own commit with no optimistic update at all.
- **The content regions never read `committed`.** A part that reads it to show or mount
  something that may suspend brings the fallback back for every urgent write, the controlled
  parent's included. That second case is a gain: an app that opens a controlled overlay with a
  plain `setState` (2.3 item 5) gets the old UI and `data-pending`, not a fallback.
- **A fact is not deferred.** A dismissal the browser already performed (3.9) is read by the
  content regions in the fact's own urgent commit, as before: `deferred` equals `committed`
  in the commit that adopts a fact (3.4). Hiding content cannot suspend, and the apply effects
  of `design/overlay-open-state.md` compare the DOM with the value in that commit.
- **The deferred render is not a transition for React's async actions**, which is the point:
  it commits while an unrelated action is pending (React claims its lane without going through
  the action scope). It is a transition for Suspense and for `<ViewTransition>` (5.1).

For **controlled native inputs** (`<input type="checkbox">` in Checkbox and Switch,
`<input type="radio">` in RadioGroup) rendering optimistic state on the trigger is a correctness
requirement, not a visual nicety. At the end of every event react-dom restores a controlled
input's DOM `checked` to its current prop after flushing sync work; only the SyncLane optimistic
update is flushed before that restore. `checked={optimistic}` (radios:
`checked={optimistic === item.value}`) therefore keeps the DOM, the attributes and the
accessibility tree in sync, and a rejection rolls the DOM back when optimistic reverts. A native
input driven by transition-lane state alone snaps back on click and stays stale until the action
settles (verified in jsdom, Chromium and Firefox; `docs/research/form-controls.md` §2).

Two consequences to document on every trigger part: content rendered from a trigger's state (its
`children` function) must not suspend, or must have its own Suspense boundary; and the optimistic
flip never gets a view transition (section 5.1), so trigger visuals animate with CSS transitions
on the data attribute, not with the `transition` prop.

One rule bounds this: an ARIA state attribute describes what the user agent shows, so it carries
the optimistic value only where that value is what is displayed (a pressed toggle, a selected
tab, a checked menu item). Where the platform owns the ARIA state and forbids overriding it
(`<summary>` may not carry `aria-expanded`; its expanded state comes from `<details open>`), or
where the attribute describes an element whose visibility follows committed state (`aria-expanded`
on a Popover, Menu or Combobox Trigger and on the Combobox Input: the Popup is shown from
`deferred`, and every engine exposes a `popovertarget` invoker's shown state whatever an
attribute would say, `docs/research/invoker-aria-expanded.md`), optimistic state is **visual
only** (`data-open`, `state.open`) and assistive technology hears what is shown: `<details open>`
for the Accordion, the popover's own state for a `<button>` overlay Trigger (a `popovertarget`
invoker with no `aria-expanded`, ARIA in HTML #514), and the Root's `shown` mirror of the
popup's `toggle` (the urgent row above) where an attribute is
still rendered (a non-button Trigger render, the Combobox Input). The mirror, not `deferred`,
because a dispatch whose action returned a promise is held until it settles, and with it every
other pending action (an open, a part's close), and content that suspends holds `deferred`
on either path, while the attribute must equal `:popover-open` within a
task in every phase. (A dismissal is a fact and commits `false` urgently in its own
event, so the two agree there; they differ during a request and for a refused fact's
re-show.) The component doc says so explicitly.

### 3.3 When uncontrolled state is committed

**On the urgent path** (2.3: uncontrolled, no action prop of the consumer's): in the dispatch
itself, with an urgent `setState`, outside any transition.

- Single-valued state: `next`.
- Set-valued state: the change, applied with the reducer.

The urgent path has no action, so nothing of this owner can be pending when it writes (an owner
whose action prop is removed while a call is pending is the one exception: the write then
supersedes that call as a fact does). The event path writes the same way after an action that
returned no promise, and so does an act that waited (2.5) when its action returns none.

  Controlled, a synchronous change that the parent refuses shows over an older pending change of the
  same set until the pending actions settle (2.3, "A request that is not answered yet").

  Controlled, the order is the parent's: one that adopts an awaited change when it arrives gets it
  after the change that was adopted at once. Until then the triggers show the later change.

- Nothing is rolled back: there is no action to reject.
- **The write must not be made inside a transition scope**, or React makes it a transition
  update and a pending action holds it. A part that makes a request from inside its own
  transition (a Close part with an `action`) makes it after
  that action's `await`, where React's scope has ended; a part with no `action` of its own
  opens no transition for the request (4.3).
- Until a commit contains the write, `latestInFlight()` reports it as the in-flight intent
  (`internal-hooks.md` 3.4), so a second dispatch in the same task (StrictMode's re-run of a
  mount reconciliation) builds on it as it builds on an awaited dispatch in flight.

**With an action**: when the action resolves, in a transition.

- **Single-valued state**: the dispatch's `next`, unless a fact has superseded it.
- **Set-valued state** (a reducer: CheckboxGroup, and ToggleGroup and Accordion without
  `exclusive`): the dispatch's change, applied with the reducer to the committed value.

Calls of one owner never overlap (2.5), so each write is made alone, in the user's order. This
gives:

- Rollback on rejection for free (nothing was written for the rejected dispatch).
- Identical observable timing to writing before the `await`: transition-lane writes inside an
  async action are held until it settles anyway (verified).
- Controlled/uncontrolled parity when the controlled parent follows the "update on success"
  pattern.

Details:

- **The reducer is the optimistic reducer.** One function does three jobs: it re-bases stacked
  optimistic patches onto a changed committed value (section 3.4), it applies a resolved change
  at commit, and it builds the `next` of a change that waited (2.5 rule 6). It must therefore
  read the change from `details` (the patch or the item), not from `next`.
- **Absolute dispatches.** A dispatch that is not a change by the user but the whole value the
  browser left behind is made with the internal option `dispatch(next, details, { whole: true })`:
  its `next` bypasses the reducer everywhere. The reducer itself
  never decides it. Two exist: CheckboxGroup's
  **form reset** (a reset replaces the value, so a change rejected after it cannot survive it),
  recognised from the path `useNativeGroupReconciliation` names in `onPlatformChange`'s third
  argument (`NativeGroupPath`: `"reset"` from its `reset` listener, `"mount"` from the mount and
  late-mount reconciliations, which stay patches); and Accordion's **mount reconciliation** in
  multiple mode (all pre-hydration clicks as one `next`), dispatched whole from the Root's mount
  layout effect. The option is internal and appears in no public details type.
- **Exclusive modes pass no reducer.** `exclusive` ToggleGroup and Accordion are single-valued:
  the optimistic value is `next`, exactly like Tabs.
- **Controlled mode writes nothing**, with or without a reducer.
- **An absolute reset is dispatched even with an empty diff** while a dispatch of the owner is
  pending or waiting, uncontrolled: a CheckboxGroup form reset whose target equals the
  intended value still takes its turn (with empty `added` / `removed`), or an earlier change
  that fails later would roll the group back past the reset. With nothing pending, or
  controlled, an equal reset dispatches nothing (`useNativeGroupReconciliation`'s
  `dispatchEqualReset` option).

For a continuous control (Slider) "the action" is the gesture's **commit** action: steps
(`valueChangeAction`) write no uncontrolled state, the commit's resolution does, so a rejected
save rolls the whole gesture back, and a controlled parent gets the same by adopting on commit
success. The step channel is told of the revert with one `"dismiss"` dispatch in uncontrolled
mode (Slider 2.4).

Matches implication #4 of `docs/research/react-async-apis.md` (probes in
`memo/architect/conventions-notes.md`).

#### 3.3.1 An invalid draft is not committed (TextField, NumberField, DateField)

The commit controls have a stage the others lack: the **draft**, the text the user is typing,
which is not yet the value. A **kept draft** is a draft that a commit left in the field: it is
on screen, also after a blur, and it is not the value. There are two ways into it. This section
is the first: the text was invalid. The second is the action's own `details.keepDraft()`
(2.4.2). Both show **`data-unsaved`** (rule 9).

A value the user entered that is invalid when it is committed is **not committed, and no commit
action is called**, in both modes. (A form reset is not the user's entry: rule 10.) Invalid means: a native constraint of the element
fails (`required`, `pattern`, `minLength`, `maxLength`, `type`; NumberField: `required`, `min`,
`max`, `step`; DateField: `required`, `min`, `max`, and a text that is not a date), or, inside a Field, `validate` returns a message. The control goes on showing
what the user (or the browser) entered, as a kept draft.

```tsx
<TextField
  defaultValue={doc.title}            // saved: "Untitled draft"
  required
  minLength={3}
  valueCommitAction={(next) => rename(doc.id, next)}   // never called with "" or "ab"
/>
```

1. **Nothing is dispatched.** No commit action, no transition, no `data-pending`, no event-log
   entry. A controlled parent is not asked.
2. **Nothing is written.** The control's value (`state.value`, the saved one) is unchanged.
3. **What was entered stays on screen as a kept draft**, also after a blur. For typed text the
   library does not write it back, so the browser still counts it as the user's edit:
   `tooShort` and `tooLong`, which the platform flags only for text the user typed, keep
   flagging it. It is what a form submission posts (and what the form's validation blocks).
4. **The user is told why.** `:user-invalid` matches after a blur. Inside a Field a commit of
   an invalid value is a commit attempt: the Field shows its error as after a submission
   attempt, also for the commit key, where there was no blur, and with a `Field.Error` mounted
   it speaks the message on the control (`ariaNotify`), since focus is already there. A blur
   shows the error and speaks nothing, as before (field-form.md 4.2).
   A step or a Slider gesture speaks it when the error appears, not again at each step from
   there, and leaves focus where it is. In development, the first refusal that nobody can see logs one
   piece of advice per control (`console.warn`, 9.5): no Field, or a Field without a mounted
   `Field.Error`. Not where the consumer may show it: a function `children` or `render` of the
   Field or of the control, `aria-errormessage`, or an `aria-describedby` that names more than the
   Field's own parts. Text adopted at mount is no attempt, and a form reset leaves no draft and no error (rule 10). Outside a Field the
   marks are `data-unsaved` and the browser's pseudo-classes.
5. **What ends a kept draft**: the user edits it (it is an ordinary draft again, which stays
   marked unsaved, rule 9); Escape (reverts to the saved value, as for any draft); a later
   commit that is dispatched; a step (NumberField: the draft is its base, as always); a form
   reset (rule 10); another saved value while the user is not in the field (rule 11);
   `disabled` or `readOnly` turning on; a controlled parent that adopts
   the number of a step or a Slider gesture (the value is the parent's then, and nothing is
   unsaved).
6. **A commit of a kept draft that has not changed and is still invalid does nothing more.**
   **A refused value that becomes valid without another edit is committed by the library**, once:
   another field changed, a constraint prop changed, or `validate` did. (The user committed it
   already; the error would go away and the page would look saved.)
   - `reason` (and `source`, `thumb`) are those of the refused attempt; `event` is `undefined`.
     Nothing is spoken for it.
   - Not while the user has edited since the attempt or a gesture is open, and not after rule 5
     ended the draft.
   - **It waits while the user is in the middle of something**, anywhere in the document, with or
     without a form: `1` on the way to `12`, or a slider passing through, may accept this value for
     one moment. In the middle means: typing in another field (an `input` with no `change` or blur
     since, and focus still there), a pointer held down (the primary button or a finger), a key held
     down outside the control. It is checked when that ends, and after each commit of the control. The
     other control's own commit comes first; a release is checked before its `click`, which may
     unmount the control.
   - Nothing waits forever: a press also ends with `pointercancel` or a move with no button, a held
     key (its `keyup` may be lost, or have another `code` with an IME) with the next key, a press, or
     its target losing focus (an arrow key that moves the focus between the items of a control is
     still held), all of it with the window's blur, and typing when the field is removed or loses focus without an event.
     `internal/user-activity.ts` has one set of listeners per document, only while a control has a
     draft or a refused value.
   - A control that is unmounted in the same instant as the correction may lose the late commit: there
     is no control any more to commit it.
   - A check that finds the value invalid writes nothing, and a commit ends the kept value, so a
     `validate` that is a new function at every render causes neither a loop nor a second call.
     The check also refreshes the Field, so the message of a changed constraint is the new one.
   - Also Slider and OTPField (`completeAction` runs; `submitOnComplete` submits nothing then).
   - `internal/form/use-late-commit.ts`.
   (A draft kept by `keepDraft()` has its own rule for unchanged text: the commit key tries
   again, a blur does not, 2.4.2.)
7. **Every reason, every way to commit.**
   - Typed text (TextField, NumberField, DateField): the draft is kept as typed.
   - Text adopted at mount (typed before hydration, a `"platform"` commit): the user's text,
     kept as a draft. A form reset is not in this list: rule 10.
   - A NumberField gesture of steps (keys, buttons, wheel) that ends on a number a Field's
     `validate` refuses: the number stays in the input as a kept draft.
   - A Slider gesture that ends on a value `validate` refuses: the thumbs stay where the user
     left them (the Root keeps `live`), with `data-unsaved` on the Root; the next gesture
     starts from there, and Escape on a thumb returns to the saved value.
   - OTPField's `completeAction` for a code `validate` refuses: not called; the code stays
     typed, as it always does.
8. **The change channel is not a commit.** `valueChangeAction` of NumberField and Slider is
   called for every step and every `"platform"` change as before, with `details.valid`. It is
   not called for invalid typed text, which was never a step. When a kept draft whose number
   the change channel heard (a step, a reset) ends without a step of its own, it hears one
   `"dismiss"` step with the shown number; a typed one sends none.
9. **`unsaved`.** A commit that keeps a draft marks the field: `state.unsaved` is `true` and
   the element carries `data-unsaved` (TextField: the element; NumberField and DateField: Root and Input;
   Slider: Root), from that commit for an invalid value, and from the settle for one an action
   kept (2.4.2).
   It **outlasts the kept draft by the user's edit**: text they type
   on from a kept draft is an ordinary draft for every other rule and still unsaved. It ends
   when that draft is cleared: Escape, a commit that is dispatched (so it is off while a
   retry or a new commit is pending, and returns if that commit keeps the draft again), a
   step, a reset, `disabled` or `readOnly`. It is also `false`
   whenever the draft's text equals the shown value's. A draft no commit has left behind is
   never `unsaved`: it is being typed, and `:focus` says so.
   The name is not `data-dirty`: in form libraries "dirty" is "differs from the initial
   value", which is true of any text being typed.

10. **A form reset leaves no draft.** The reset target is a value the application gave the
    control (the latest `defaultX`, or the value it was mounted with: 3.8 rule 6), not text the
    user entered. After a reset the control holds the target as its value, valid or not, as a
    newly mounted control does, and the action is offered it as for any `"platform"` change.

    ```tsx
    const [stay, setStay] = useState<DateRange | null>(null);
    <Form.Root action={book}>
      <Field.Root required>
        <DatePicker.Root selectionMode="range" value={stay} valueChangeAction={setStay}>…</DatePicker.Root>
      </Field.Root>
      <RoomSelect stay={stay} />   {/* after a reset: stay is null again */}
    </Form.Root>
    ```

    - **Every control is the same.** Checkbox, Switch, RadioGroup, CheckboxGroup, Select,
      MultiSelect, Combobox and the change channel of NumberField and Slider have always been
      called for a reset with `details.valid`. The commit controls (TextField, NumberField,
      Slider, DateField, DatePicker) now are too: `details.reason` is `"platform"`,
      `details.event` the `reset` event, and `details.valid` is `false` when the target fails a
      constraint or the Field's `validate` (2.2).
    - **The form looks new.** Any draft ends, kept or open, with `data-unsaved`, a refusal
      message and the Field's error. No error is shown for the target: the user has attempted
      nothing (field-form.md 4.2), and the browser clears `:user-invalid`.
    - **The action decides what an invalid target means**, with the tools of every commit:
      - it returns (a parent's `setState`, a mirror): the target is the value;
      - `if (!details.valid) return details.reject();` (2.4.1): the field shows the saved value
        again. This is the line for an action that saves and must not save an empty `required`
        value;
      - `if (!details.valid) return details.keepDraft();` (2.4.2): the target stays on screen,
        unsaved;
      - it saves and the server refuses: the throw is reported and the target stays as an
        unsaved draft, as after any failed save.
    - Without an action the target is simply the value. A target equal to the value dispatches
      nothing (2.3 item 8) and still ends a draft. A cancelled reset does nothing.
    - Rule 6 has nothing to commit late after a reset. Text adopted at mount is the user's text
      and stays under rule 7.
    - OTPField: `onValueChange` hears the reset as before; `completeAction` is for a complete
      code.
11. **A kept draft belongs to the saved value it was left on.** When the control's value is
    another one and the user is not in the field, the draft ends and the field shows the value.
    While the user is in the field, every draft wins, as before.

    ```tsx
    <DateField.Root selectionMode="range" value={fromUrl} valueChangeAction={toUrl}>…</DateField.Root>
    <Button action={() => navigate("/bookings")}>Clear</Button>   {/* replaces a half range the user left */}
    ```

    - **Another value** is judged by the control's own equality (2.3 item 8): the same text,
      number, day or range is no change, also as a new object. A refetch that brings the value
      the field already had changes nothing, whatever else it brought.
    - **In the field** means that the focus is in the control (TextField: the element;
      NumberField, DateField: the Root; DatePicker: the Root or its popup; Slider: a gesture is
      open). Fresh data never replaces text under the caret; Escape shows the new value.
    - **Leaving the field.** Text the user edited is theirs and is committed as always; if that
      commit keeps it, it is left on the value of that moment. A kept draft they did not touch
      ends at the blur, when the value changed while they were in the field.
    - **Left on** is the value once the commit that kept the draft has settled, so a value the
      control's own action brings is not "another one": an earlier save of the same field that
      resolves, or a parent that adopts at once and undoes on failure. Nothing is compared while
      the control's own action is pending.
    - What ends with it: `data-unsaved`, the refusal message, the Field's error for the draft.
      No action is called and nothing is spoken: the application set the value. NumberField's
      change channel hears no `"dismiss"` step for it.
    - Uncontrolled, the value changes only through the control's own commits, steps and a reset,
      which have their own rules above, so this rule is about a controlled `value`.
    - **The cost**: a text that could not be saved, left in the field, is lost when the same
      field's value is changed from elsewhere (another user's save that a refetch brings). The
      field then shows what is saved. Telling a Clear button from such a refetch needs to know
      who set the value, which the library cannot.

**No opt-in.** An application that wants the action for a value the field would refuse removes
the constraint and checks in the action, where `details.keepDraft(message)` shows its message
(2.4.2). A check on the server is unchanged: the action runs for a value the browser accepts.

**Why not the change actions.** Checkbox, Switch, RadioGroup, Select, Combobox, MultiSelect
and CheckboxGroup have no commit and no draft: what the user entered is already the control's
native or shown state. An invalid value that resolves is written as before and **stays** (a
`required` checkbox can be unchecked, a `required` select can return to its placeholder, as on
the platform; the error shows; a form does not submit). The rollback of the *next* request then
returns to that state, which is the right one: after "uncheck" (invalid, kept) a failed
"check" must show unchecked, not the saved "checked", and in a set-valued control a rejected
change has always been undone alone (2.5). The problem this rule fixes does not arise there:
their constraints (`required`, a range) do not depend on who wrote the value.

### 3.4 The shared hook

Moved to `design/internal-hooks.md`, same number. In one line: every state owner runs on
`useControllableAction` (committed, deferred, optimistic and pending state, `dispatch`, `adoptFact`) and
every pure trigger on `useActionTrigger`, so that all components behave identically.

### 3.5 Library-owned vs. browser-owned state

"Transition by default" is a statement about **library-owned state**: state that lives in React
and that the library changes in response to the user. Some state is **browser-owned** instead: a
popover's open state (top layer), `<details open>`, `<dialog open>`, a `<select>`'s value picked
through the native picker. The browser changes it before React hears about it, and no transition
can delay or roll it back. The boundary:

| | Library-owned | Browser-owned |
| --- | --- | --- |
| Examples | Toggle `pressed`, Tabs `value`, Accordion `value` in the JS variant, Collapsible `open` in library mode | Tooltip/Popover `open`, `<details open>` in the static (JS-free) mode of Accordion and Collapsible, `<dialog open>`; the Toast region (`popover="manual"`), which the library shows and hides in both directions, driven by the urgent queue, and never notifies: it has no `openChangeAction` because nothing a consumer could do with "the region opened" exists |
| Who changes it | The library, inside its transition | The browser (top layer, light dismiss, `interestfor`, find-in-page) |
| Optimistic source | `useOptimistic` | The DOM itself. An ARIA attribute on another element that must report it to assistive technology (`aria-expanded` on a non-button overlay Trigger render or the Combobox Input; a `<button>` Trigger renders none, its `popovertarget` exposes the state) renders an urgent `useState` mirror written from the platform event (`toggle`, reading `:popover-open`), never transition state |
| `xChangeAction` | Can be awaited; the UI waits for it | Requests (an overlay's opens and the closes its parts ask for). A change the browser performed is a **fact**, told to the same `openChangeAction` with `details.kind: "fact"` (3.9.1), synchronously in the platform event (a popover's closing `beforetoggle`, a dialog's `close`; 3.9.2.1), outside any transition, not awaited |
| Controlled mode | React value is the source of truth | React value is re-applied to the DOM after every commit once nothing is in flight (`showPopover()` / `hidePopover()`, `showModal()` / `close()`); a parent that keeps `open={true}` after a fact gets the popup re-shown in the fact's own commit. It follows the browser, it does not gate it |
| Pending | `data-pending` while the action runs | `data-pending` while a request runs; a fact never pends (the open/close itself is already done) |
| Server Components | Only through Server Functions as actions | Uncontrolled form needs no behaviour JS; the part may still be a client module (section 7.3) |

**Residual browser paths.** A library-owned state the browser can also change is reconciled by
dispatching the change with `details.reason: "platform"` (2.2; user dispatches use
`"activate"`) and `event` set to the platform event, or `undefined` at mount, then re-applying
committed state to the DOM after the action settles. The paths (the hooks are in 3.8):

**The library's own write is recognised by its source, never by comparing state.** Where a
platform event also fires for a write the library made (`toggle` on a `<details>`, as on a
popover or dialog, 3.9.2), the library records the write and the listener consumes the record;
"the DOM equals committed" or "equals what is intended" is not the test, because the browser
can bring the DOM back to either value by itself while a request is in flight. For
`<details>` the record is the last `open` value the library wrote to or read from the element
(`design/components/accordion.md` 2.3).

- **Find-in-page** revealing `<details>` or `hidden="until-found"`.
- **Mount reconciliation**, one dispatch per component or group: pre-hydration clicks on
  `<summary>` or a native input, and Firefox's form-state restoration of `checked` across
  reloads (react-dom keeps the DOM value when hydrating and fires no `onChange`). Likewise for
  values: text typed into a controlled text input before hydration (Combobox) is adopted at
  mount through the urgent handler with `reason: "platform"`; a value stepped into a native
  range (Slider) through its step + commit dispatch; text typed into a NumberField's visible
  input is parsed and dispatched as a `"platform"` step + commit, or adopted as the draft when
  the input is still focused; text typed into a TextField is dispatched as a `"platform"`
  commit, or adopted as the draft when the input is still focused.
- **Form reset**, both an external `form.reset()` and React's automatic reset after a successful
  `<form action>` (`requestFormReset`), which restores controlled inputs to their mount-time
  default without telling React. Each native-input component listens to `reset` on `input.form`
  through its ref and, after the reset (3.8 rule 5), dispatches the new value with `event` set
  to the `reset` event, whether the target is valid or not (3.3.1 rule 10). What the reset target is, and how it reaches each kind of input (a
  checkable input, a controlled value input, a hidden input, a hidden native input that is not
  the user's surface), is 3.8 rule 6. A component that owns a form value with no visible form
  element of its own **mirrors the optimistic value into a hidden input** and listens to
  `reset` on it (Combobox).
- A form `reset` also **clears the user-validity flag (`:user-invalid`) but not custom
  validity**, so `Field.Root` re-reads its validity mirror and recomputes its custom-validity
  slot after the reset, through the same hook (3.8 rule 5).
- **Late-mounting options in a `<select>`** are never selected by React (`updateOptions` runs
  only in the select's own commit), so the Root re-applies the intended option when an Option
  reports its mount: an option that **hydrated** is reconciled first (a user may have picked it
  before hydration), one React **created** is only re-applied (the browser's automatic
  first-option selection on insertion is not an intent); the two are told apart by
  `useSyncExternalStore`'s server snapshot. A platform dispatch on a `<select>` requires the
  **intended option to exist in the DOM**, so a value whose option is still loading is never
  "reconciled" to the fallback.
- **The settle of a form submission** on React's path (the `useFormStatus` `true → false` edge:
  a plain form, a `formAction` submitter) is a
  form-channel event the library observes without owning; a `Form.Root`'s own settle is the end of
  its pending (2.7): `Dialog.Form` closes on it;
  `Form.Root` advances its settle generation, focuses the first errored field and applies
  `autoReset` on it.

Rules:

- A component prefers browser-owned state when the platform offers it (Popover API over a React
  `open` boolean, `<details>` over a JS disclosure). That is principle 5 of the vision, and it is
  the only way a primitive can be JS-free.
- A component never mirrors browser-owned state into React state as the source of truth. It reads
  the DOM (`matches(":popover-open")`, `details.open`) when it needs the value for attributes.
- Per-component designs list every state and label it library-owned or browser-owned.
- `<ViewTransition>` does not apply to browser-owned open/close (the browser performs it outside
  a React transition): those parts animate with `@starting-style` and
  `transition-behavior: allow-discrete`, and the component docs show the CSS. It **does** apply
  to a **library-driven** open or close of a top-layer element: when the part calls
  `showPopover()` / `hidePopover()` (or `showModal()` / `close()`) in a layout effect of a
  transition commit and the boundary wraps the top-layer element itself (5.1), enter and exit
  are captured, in Firefox too, where CSS cannot animate a popover's exit. Popover uses this
  for its part-initiated closes (`design/components/popover.md` 2.3, 10.2), Dialog for its
  Close part, Form and controlled close (`design/components/dialog.md` 2.3, 10.3).
- A library-driven **move** of a shown top-layer element (Menu's context menu re-opened at a
  new point) is not a state change: no dispatch, the part re-shows the popover under its
  own "opening" flag so the coalesced `toggle` (`open` → `open`) notifies nothing, and the
  component doc says what else the move does (focus, pointer capture).
- **Resolved placement is browser-owned geometry, observed** (13.2): which
  `position-try-fallbacks` option the browser applied is read from the shown popup's computed
  `position-area` and mirrored into a plain `useState` in the part, written **urgently** from
  platform events and only when the value changed. It is exposed as `data-side` / `data-align`
  / `state.side` / `state.align` (4.1) and is never the source of anything. Urgent for the
  reason the context menu's placement is: a transition write would wait for an unrelated
  pending action and the arrow would point the wrong way meanwhile.
- A **module-level registry** is an allowed shape for a cross-component fact the DOM does not
  expose: `src/internal/overlay/modal-registry.ts` (directive-free) holds the stack of open modal
  `<dialog>` elements; `Dialog.Popup` pushes after `showModal()` and removes on `close` and
  unmount, and a reader (Toast's Viewport, which portals its region into the topmost modal so
  it is not inert) subscribes through `useSyncExternalStore` with a server snapshot of `null`.
  Writes happen in layout effects or platform event listeners, never during render; the
  registry is never the source of truth for a component's own state.
- **Relocating a portal without a remount**: `createPortal` remounts its subtree when the
  container changes, so a region that must follow something (Toast's region, into and out of
  the topmost modal) portals once into a **library-owned `display: contents` host element** and
  the library moves that host with a DOM `append` (between an inline anchor rendered where the
  component is and the current target); React never sees the move and in-flight state
  (`useActionTrigger`, timers) survives it. The hydration render stays inline to match the server
  HTML and switches to the portal on the first client render (Toast 4.3).
- A fourth kind of state, **consumer-owned, mirrored**: a controlled-only prop that the library
  writes to a DOM property it does not own (`Checkbox`'s `indeterminate`, Dialog's
  `returnValue`; not Progress's `value`, which is rendered as attributes and is simply a prop).
  It has no `defaultX` and no action; the library re-applies it after every commit and may
  suspend it while an action is pending (4.1).
- A state may be **library-owned for some causes of a change and browser-owned for others**
  (an overlay's `open`: opening and the closes a part asks for are transitions the library
  drives and awaits; a dismissal is performed by the browser and is a fact). Such a state has
  one callback, `xChangeAction`, asked for requests and told facts (2.1, 3.9), and the
  component doc lists which cause is which.
- **Which closes a component may own.** Where the platform step a part's close goes through is
  **cancelable without an anti-abuse rule**, a component owns the closes its parts initiate and
  leaves dismissals to the browser. Cancelable: the invoker's `command` event (popovers and
  dialogs alike), a form's `submit` event, and the part's own `click` (cancelling it cancels
  the command). Not cancelable: a dialog's close request (`cancel` is honoured once per user
  activation) and the `close()` a `method="dialog"` form performs once its `submit` was
  allowed; that is why a dialog's **Escape** is never library-owned while its **Close part**
  is. Popover: Trigger toggle, `Close` and a controlled `open={false}` are awaited and hidden
  in the apply effect; Escape and light dismiss are facts. Dialog: `Close`, `Form` (a
  `method="dialog"` submit, or the settle after a function action), a foreign close command and
  a controlled `open={false}` are awaited and closed in the apply effect; Escape, Android back,
  AT dismiss and light dismiss are facts.

**A part's library-owned close is the single source of that close.** Whatever the press does on
the way to the `click` must not trip one of the component's immediate, browser-shaped closes
first. The three traps (the focus move of a `mousedown`, light dismiss, a non-button part that
must survive its own press) and the rule for each are in `design/overlay-open-state.md`, "The
light-dismiss traps".

### 3.6 `disabled`

`disabled` is a boolean prop on the owner and on individual triggers. Native `disabled` is used
where the APG pattern allows it; where the pattern wants a focusable disabled control (Tabs,
Accordion, a menu, a Toolbar), the part sets `aria-disabled` instead.

**Inside a Toolbar every library button-like part stays focusable when disabled.** The APG
Toolbar keeps disabled commands in the arrow sequence so that screen-reader users still find
them, and that holds for whatever library part the control is: `Button`, `Toggle`,
`ToggleGroup.Item` (its own `disabled` or the group's), and the overlay Triggers (`Menu.Trigger`,
`Popover.Trigger`, `Dialog.Trigger`, `AlertDialog.Trigger`, `Drawer.Trigger`). Each reads
`ToolbarContext` and passes `alwaysFocusable` to `disabledButton` (1.2): inside a
`Toolbar.Root` a disabled one renders `aria-disabled="true"`, never native `disabled`, with its
click cancelled and its invoker attributes removed. Outside a Toolbar nothing changes: a
standalone `Toggle` or `ToggleGroup.Item` is natively disabled. A consumer's own natively
disabled element inside a Toolbar is the consumer's choice and is not an item (3.10).

**A button-like part that is disabled while it has focus keeps the focus.** Where the branch of
1.2 is native `disabled` and the element is focused when it turns on (the part's own `disabled`,
its owner's, NumberField's bound), the part renders `aria-disabled="true"`, `data-disabled`, no
native `disabled` and no invoker attributes until focus leaves the element or `disabled` ends;
the click is cancelled meanwhile (3.6.2), so Enter, Space and a submission by it do nothing.
Then native `disabled`. A blur of the window, which leaves the element active, changes nothing. A server render
and the hydration render are not affected. Every part that spreads `disabledButton`'s props renders with
`useButtonRender` (`internal/use-render.tsx`), which does this. Of parts composed on one element
the innermost does it. Consequence: `:disabled` does not match for that time; style
`[data-disabled]`. Native form controls (Checkbox, TextField, ...) are the platform's. So is a
part in a native `<fieldset disabled>`: the fieldset disables the element itself, the part does not
know, and focus is lost.

The same part **takes the focus return of an overlay**. When an overlay closes and its focus return
(popover.md 6.2, dialog.md 6.2) finds the element that was focused at the show, or else the Trigger,
natively disabled by such a part (it was disabled while the overlay was open, or by the close
commit), the part renders `aria-disabled` as above, is focused in that commit, and is natively
disabled after the blur (`internal/kept-focus.ts`). Not when focus has gone somewhere else
meanwhile. While the overlay is open the Trigger is natively disabled as usual.

**Disabled is not submitted.** A disabled form control contributes nothing to `FormData`, the
HTML rule, whatever element carries its value: a component that submits through hidden inputs
(Combobox, one per value in multiple mode; MultiSelect) renders them `disabled` while the owner
is disabled, by its own prop or by `Field.Root disabled`, as a hidden native input does
(NumberField). A disabled hidden input is still form-associated: it still receives `reset`
and still registers with the Field.

**`readOnly` is the other way to lock a value**: the control stays focusable and is still
submitted. It has its own section, 3.6.1.

However a part is disabled, natively or through `aria-disabled`, it emits `data-disabled` and
never dispatches for user interaction (platform dispatches from the form owner are the
exception, section 2.3 item 7). Nor does a click on it run anyone else's `onClick`: 3.6.2.

**Inherited `disabled`** (an ancestor `<fieldset disabled>`) is a platform
fact that `data-disabled` and `state.disabled` do not see; where a part handles a pointer itself
(a Slider's Track and Thumb, NumberField's Increment / Decrement), the handler also bails when
the part's native control matches `:disabled`, read at the press: pointer events still reach a
styled `span` inside the fieldset and, in Chromium and Firefox, a natively disabled `<button>`
(only `click` is withheld). #180; `design/components/field-form.md` 7.4.

**A part is never natively disabled while pending** (library-wide). The library does not set `disabled` or `inert` on a trigger because its
action is in flight: native `disabled` drops keyboard focus to `<body>` in Chromium and Firefox
and leaves it on a dead element in WebKit (`docs/research/button.md` 1.2), so the user's place is
lost either way. A **pure trigger** whose `whilePending` is `"ignore"` (by default or by prop,
section 2.5.1) renders
`aria-disabled="true"` while a promise of its own action, or the close after it, is unsettled, the honest state of a control that will
not act (React Aria does the same): focus stays, every listener keeps working (a Tooltip still
opens), and a user who presses again or returns hears "unavailable" rather than nothing. A pure
trigger whose `whilePending` is `"run"` renders **no** `aria-disabled` because of pending: it
still acts on the next press, so "unavailable" would be false, and `data-pending` is its only
pending mark. So is it for `Form.Submit` and a `Button type="submit"`: their form ignores only a
duplicate (2.7), and a press after an edit submits. The rule in one line: `aria-disabled` from
pending if and only if the part ignores every activation now; `data-pending` / `state.pending` always. A consumer who styles "pending and inert"
selects `[data-pending][aria-disabled="true"]`; no extra attribute or state field is added.
`data-disabled` and `state.disabled` stay the consumer's `disabled` only, so `[data-pending]` and
`[data-disabled]` never need to look alike. A state owner (Toggle, Tabs, …) sets nothing: the
latest-intent rule covers it. No `aria-busy` (its meaning is "my content is being modified",
NVDA and VoiceOver ignore it and JAWS may hide the element's content; pass-through for consumers
who want it) and no built-in announcement of pending (the outcome is the consumer's).
`focusableWhenDisabled` (`Button`) joins the composites of 3.10 and the Toolbar as a source of
`aria-disabled` for a consumer-disabled control, as does a `render` element that cannot be natively disabled or whose
part handles the click itself (section 1.2). A natively disabled part that is also pending
renders no `aria-disabled`: native `disabled` wins (section 1.2).

**Computed native validity attributes.** A part may render a native constraint attribute from
library state when the platform has no constraint for the component's semantic: CheckboxGroup
renders `required` on every Item only while the group's **optimistic** set is empty ("at least
one"), so validation, `:user-invalid` and the localised browser message stay native. Such an
attribute is owned by the part, follows optimistic state (it appears during a pending uncheck of
the last box and leaves on rollback), and is static before hydration (the server-rendered value),
which the component doc records as its pre-hydration behaviour. The **custom-validity slot**
(`setCustomValidity`) of a control inside a `Field.Root` is **owned by the Field**: it
holds the Field's `validate` result or the server error for the field, recomputed on the
control's next `input`; a control never calls `setCustomValidity` itself, and attribute-based
constraints such as CheckboxGroup's `required` are unaffected. A control whose **user surface**
and **validity element** differ (NumberField, DateField: the visible text input and the hidden number
or date input) keeps the Field's slot on the validity element, and both the Field (after each slot write)
and the control (after each value write) mirror `validityElement.validationMessage` into the
surface's own slot (`setCustomValidity`), so the surface is invalid exactly when the control is,
with the platform's message, and the platform's report UI, `:user-invalid` and the Field's focus
land on the surface. The surface carries no native constraint of its own. A surface that
cannot hold validity at all (MultiSelect's `button[role=combobox]`) has no mirror: its validity
element is a hidden one-option `<select>` with a computed `required`, whose `invalid` is
cancelled; a submission attempt focuses the surface through the Field's first-invalid
collector, and the message is `Field.Error`'s (`design/components/multi-select.md` B.10).

#### 3.6.1 `readOnly`

**Every form value control takes `readOnly`, and nothing else does.** A form value control is
a component that joins a Field (`design/components/field-form.md` 7.2): TextField,
NumberField, OTPField, Checkbox, Switch, RadioGroup, CheckboxGroup, Select, Combobox,
MultiSelect, Slider and FileUpload. The prop has one meaning everywhere: **the user can reach, read and
submit the value, and cannot change it.**

| | `disabled` | `readOnly` |
| --- | --- | --- |
| Focusable, in the Tab order | no (or `aria-disabled` in a composite) | **yes** |
| Submitted with the form | no | **yes** |
| The user can change the value | no | no |
| Dispatches for user interaction | never | never |
| Constraint validation | barred | barred |
| Follows a form reset | yes | yes |
| Announced as | unavailable | read-only, where the role has the state |

The rules:

1. **The prop is on the value owner**: the Root, or the single element (`TextField`,
   `Checkbox`, `Switch`), and on `Field.Root`, which hands it to its control as it hands
   `disabled` and `required` (the control's `readOnly` is its own or the Field's). **Never on
   an item or an inner part**: `RadioGroup.Item`, `CheckboxGroup.Item` and `Parent`,
   `Select.Option`, `Slider.Thumb`, `Combobox.Input`, `NumberField.Input` and `OTPField.Input`
   keep `readOnly` out of their props types. Read-only is a fact about the value, and the
   owner holds the value; a single choice that cannot be picked is `disabled`. There is no
   inherited `readOnly`: `<fieldset>` has no such attribute, so a group of read-only Fields is
   the prop on each.
2. **Nothing is dispatched for user interaction**: no action, no urgent handler
   (`onInputValueChange`), no optimistic update, no pending state. `readOnly` is read at the
   event, as `disabled` is. What still changes the value is what changes a native read-only
   input: the parent's controlled prop, and a platform dispatch the form owner causes (a form
   reset, 2.3 item 7).
3. **The control stays in the Tab order and keeps every key that does not change the value**:
   Tab, the arrows that move focus between the radios of a group or the chips of a Combobox,
   the caret, selection and copy in a text input. `readOnly` never renders native `disabled`
   or `aria-disabled` on the control itself.
4. **It is submitted.** Native inputs keep their `name` and value; the hidden inputs of
   Combobox and MultiSelect are not `disabled`.
5. **It is barred from constraint validation**, as HTML bars a read-only text input: a value
   the user cannot change must not block a submission. On the text controls the platform does
   it. On the others the library does: the part does not render its native `required`
   (computed ones included: CheckboxGroup's and MultiSelect's "at least one") while read-only,
   and inside a Field the custom-validity slot stays empty, so `validate` and a server error
   never block. `aria-required`, `data-required` and `state.required` stay the prop's, and a
   server error is still **shown** (`data-invalid`, `Field.Error`): the server said it.
6. **A change is refused at its source, by the platform's own means where it has one.** No
   `input` or `change` event fires for a change that did not happen:

   | Control | How the change is refused |
   | --- | --- |
   | TextField, `NumberField.Input`, `OTPField.Input`, `Combobox.Input` | native `readonly` |
   | Checkbox, Switch, `CheckboxGroup.Item` / `Parent`, `RadioGroup.Item` | the part's `onChange`, which React runs inside the native `click`, cancels that click (`preventDefault()`) and dispatches nothing: the browser's cancelled-activation steps put `checked` back and fire neither `input` nor `change`. One path for the mouse, Space, a label and a radio group's arrows, which move focus and check nothing. No new `on*` key is owned (1.5) |
   | Select | every `Select.Option` other than the selected one renders native `disabled`: the picker opens and shows the list, and no pick, arrow or typeahead can leave the current option, in every engine and before hydration. `change` is not cancelable, so there is nothing to cancel |
   | Slider | the pointer handlers of Track and Thumb do nothing, as when disabled; the Thumb's `keydown` cancels the keys that move a range (the arrows, Home, End, Page Up, Page Down) |
   | Combobox, MultiSelect | the popup does not open (rule 8), and the parts of rule 7 are disabled |

   **The fallback** for a native change that arrives with no cancelable event before it (an
   assistive technology's increment action on a range, autofill): the part's change handler
   steps and dispatches nothing, and the controlled value is written back to the element
   before the event ends. The `input` / `change` this leaves behind is not an edit for an
   enclosing Field.
7. **A part whose only job is to change the value is disabled while its owner is read-only**,
   natively, with `data-disabled` and `state.disabled`: NumberField's `Increment` and
   `Decrement`, `Combobox.Trigger`, `Combobox.Clear`, `Combobox.ChipRemove`, and the
   unselected `Select.Option`s of rule 6. These are not the control: focus and the value stay
   where they were.
8. **A popup the library opens does not open while read-only** (Combobox, MultiSelect): the
   control already shows the value, and a list in which nothing can be picked is noise. The
   requests are not made: the Input's and the Trigger's keys and presses do nothing, and
   `aria-expanded` stays `"false"`. When `readOnly` turns on (or the control mounts read-only
   with its popup open), the owner makes a close request (`"dismiss"`), so an uncontrolled popup
   closes and a controlled `open` parent decides through `openChangeAction(false)` as for any
   other request; and a Combobox's edited text goes back to the committed value's text (the
   selection's label, a committed custom value's own text; in multiple mode the search is
   cleared), reported with `"dismiss"`, as TextField and NumberField drop their draft, and again
   when focus leaves while read-only. The closing keys stay live so that a popup a parent keeps
   open can still be closed: Escape is the platform's close watcher (15), and Alt+ArrowUp makes
   a close request without accepting anything. Select's picker is the browser's and has no
   open event (4.1): it opens, and rule 6 makes it inert.
9. **The mark for assistive technology** is the platform's where there is one, else
   `aria-readonly="true"` on the element whose role has the state (ARIA 1.2: `checkbox` and
   `switch`, `combobox`, `listbox`, `radiogroup`, `slider`, `spinbutton`, `textbox`; not
   `radio`, `option`, `button` or `group`):

   | Element | Mark |
   | --- | --- |
   | A text input or textarea (TextField, `NumberField.Input`, `OTPField.Input`, `Combobox.Input`) | native `readonly` only (ARIA in HTML: no `aria-readonly` next to it) |
   | `input[type=checkbox]` (Checkbox, Switch, `CheckboxGroup.Item` and `Parent`) | `aria-readonly="true"`; never the HTML attribute, which does not apply to the type |
   | RadioGroup | `aria-readonly="true"` on the Root (`radiogroup`); nothing on the radios |
   | CheckboxGroup | on each Item and Parent (the Root is a `group`, which has no such state) |
   | `<select>` (`Select.Root`) | `aria-readonly="true"` |
   | `input[type=range]` (each `Slider.Thumb`) | `aria-readonly="true"` |
   | `button[role=combobox]` (`MultiSelect.Trigger`) | `aria-readonly="true"` |

   `aria-readonly` is an owned key of those parts (1.5): absent while not read-only.
10. **Exposure**: `state.readOnly` and `data-readonly` (4.1), on the owner's element and on
    every part that carries the owner's `data-disabled`, `Label` parts included, and on every
    Field part under `Field.Root readOnly`. The attribute is the hook on every control, the
    text controls too: `:read-only` matches every element that is not editable (a checkbox, a
    `<select>`, a `div`), so it tells nothing outside a text input.
11. **`disabled` wins.** A control that is both is disabled: not focusable, not submitted.
    `state.readOnly` and `data-readonly` stay the prop's.
12. **Pending is untouched.** Turning `readOnly` on while an action is in flight cancels
    nothing: the action settles, the optimistic value stays or rolls back, `data-pending`
    leaves as usual; only new interaction is refused. A Slider gesture under way takes no
    further step and commits where it stopped (`design/components/slider.md` 4.1).
13. **Before hydration** the platform's means already hold (native `readonly`, the disabled
    options of a Select). A checkable input or a range can still be changed there, so **mount
    reconciliation of a read-only control writes the rendered value back to the DOM and
    dispatches nothing** (`design/internal-hooks.md` 3.8 rule 10), for every control.
14. **Not form controls, so no `readOnly`**: Toggle, ToggleGroup, Tabs, Accordion, the menu
    items. They submit nothing, and the `button` role has no read-only state: "shown,
    reachable, not changeable" is `disabled` there, which a composite keeps focusable (3.6,
    3.10). `Field.Control` renders native `readonly`: inside a Field the attribute is owned and
    is its own `readOnly` or the Field's (an explicit `false` does not override the Field, as for
    `disabled` and `required`); outside a Field it is ordinary pass-through. The platform
    honours it on text-like inputs and a textarea only, and the part warns in development on any
    other element (a `<select>`, a checkbox: use the library's component).

#### 3.6.2 An unavailable part runs no click handler

A part is **unavailable** while it will not act on a click:

- it is **disabled**: its own `disabled` prop, its owner's (a Root, a `Field.Root`), or its
  `render` element's `disabled` (rule 3);
- it is a pure trigger that **ignores the click** (`whilePending: "ignore"`, 2.5.1): its own
  run is in flight **at the click**. This is the in-flight guard, not the rendered pending
  (rule 7);
- an outer part of a composition says so (rule 4).

A disabled part renders native `disabled` or `aria-disabled="true"`, by the branches of 1.2
and 3.6, and an ignoring one `aria-disabled="true"` (3.6). The rules below hold in both.

1. **The click does nothing, for anyone.** While a part is unavailable, a click on its element

   - runs **no `onClick`**: not the `render` element's, not a pass-through one, not the handler
     another library part merged onto the same element, not the part's own action;
   - is **cancelled** (`preventDefault()`), so a link does not navigate, a submitter does not
     submit, a `commandfor` or `popovertarget` does not run and a `<summary>` does not toggle;
   - dispatches nothing (3.6).

   This is what a native disabled button does, as far as a focusable element can do it: the
   browser dispatches no `click` on a disabled button, and React calls no `onClick` for one.
   What a focusable element cannot copy: the `click` event still exists. It reaches
   `onClickCapture`, a native listener, and the `onClick` of an ancestor, already cancelled.
   The part does not stop propagation: an ancestor (an outside-press check, a list that
   delegates) must still see where the user clicked.

   ```tsx
   // `open` is not called while the item is disabled, for a pointer, Enter and Space alike.
   <Menu.Item disabled={!canExport} render={<button onClick={open} />}>Export…</Menu.Item>

   // The dialog does not open and `track` does not run while the Button is disabled.
   <Dialog.Trigger render={<Button disabled focusableWhenDisabled render={<a onClick={track} />} />}>
     Edit
   </Dialog.Trigger>
   ```

2. **Only the click.** Every other handler of the element and of the pass-through props runs
   as it does on an available part: `onPointerDown`, `onMouseDown`, `onKeyDown`, `onFocus`,
   hover. A focusable disabled control exists to be reached (3.10, the Toolbar rule above), so
   it must take focus, arrow keys and a Tooltip's listeners; and Chromium and Firefox deliver
   pointer events to a natively disabled button too (3.6, "Inherited `disabled`"). The part's
   **own** handlers for those events still refuse (3.6: `Tabs.Tab`'s Enter, Space and
   focus-activation, a menu item's Enter and Space, `Menu.Trigger`'s keys, a Slider's pointer
   handlers). Enter and Space on a native `<button aria-disabled="true">` produce a `click`,
   which rule 1 covers. A consumer who needs the click of an unavailable part (analytics, a
   "why is this disabled" hint) uses `onClickCapture` on the `render` element, or `ref` and
   `addEventListener` (1.5).

3. **A `render` element's `disabled` joins the part's.** The part is disabled when its prop
   is set, or its owner's, or the `render` element's `disabled` prop is `true`, read after
   `resolveRender` (1.2), for a host element and a component alike. Before, the part's owned `disabled: undefined` overwrote it,
   so `<Dialog.Trigger render={<Menu.Item disabled />}>` rendered an enabled item. The function
   form has no element to read.

4. **In a composition the element is unavailable when either part is.** When one library part
   renders another (`<Dialog.Trigger render={<Button />}>`), both write the same element, the
   inner part last. Three rules make the result the union of the two:

   - **Outer to inner, through the props the outer part already writes.** The inner part is
     unavailable when its props carry `disabled={true}` (the outer part's native branch) or
     `aria-disabled` `true` / `"true"` (its focusable branch, or its pending `"ignore"`). The
     first is the inner part's own prop. The second is omitted from the props type of every
     part that takes `disabled` (1.5), so in practice only a library part writes it; a
     consumer's hyphenated `aria-disabled="true"` in JSX, which compiles (1.5), does what it
     says: the part refuses the click.
   - **The inner part does not erase the outer part's marks.** `aria-disabled` and
     `data-disabled` in the part's own props stay when the part itself computes none; a
     `render` element's values are still removed (1.2). So the element carries
     `aria-disabled="true"` when either part is unavailable, and `data-disabled` when either
     is disabled.
   - **Inner to outer** is rule 3 for a `disabled` prop on the element. A disablement the
     inner part takes from its own context (a `ToggleGroup.Item` in a disabled group, a
     `Tabs.Tab` under a disabled Root) is not visible to the outer part: the element is
     disabled and refuses the outer part's click all the same (rule 1 drops the outer
     handler, which is a pass-through prop of the inner part), and only the outer part's
     `state.disabled` stays `false`.

   `state.disabled` and the part's own `data-disabled` are the part's disablement only: an
   incoming `aria-disabled` that comes from an outer part's pending makes the inner part
   refuse the click, and does not make it `disabled` (3.6: pending and disabled never look
   alike).

5. **A part that is unavailable in the render and not natively disabled owns the invoker
   attributes as `undefined`** (`popoverTarget`, `commandfor`, `command`), whether or not it
   is an invoker itself (1.2 has the rule for invokers), and whether or not it goes through
   `disabledButton` (`Tabs.Tab`, the menu items, the options). "In the render" is disabled, or
   an outer part's mark (rule 4); **not** a pure trigger's pending, which is decided at the
   click (rule 7): the attributes stay while it ignores. Pending cannot be in server HTML,
   and after hydration the cancelled click stops the command. A disabled `Menu.Item` composed under a
   `Dialog.Trigger` receives the Trigger's `commandfor`; without this it would be a live
   invoker in the server HTML until hydration.

6. **One mechanism, in the merge.** No part writes its own guard. `renderElement` (and so
   `useRender`) takes `unavailable`:

   ```ts
   useRender({
     …,
     // `true`: the element's only `onClick` is `cancelClick`.
     // A function: that function is the only `onClick` (the two `<summary>` Triggers, whose
     // cancel leaves a click on a nested control alone; a collection's items, whose
     // `cancelItemClick` leaves a click in a popup inside them alone, collection.md 17.12).
     unavailable: availability.unavailable,
   });
   ```

   With it set, `mergeProps` drops `onClick` from the pass-through props and from the `render`
   element, and the library layer's `onClick` is replaced. `availability(props, render, {
   disabled })` in `internal/render-element.ts` computes rules 3 and 4 for every part with a
   `disabled` prop and returns `{ disabled, unavailable }`; `disabledButton` takes its result,
   or a plain boolean where a part has only that. The two `<summary>` Triggers have no
   `disabled` prop and no element that can carry one: their `unavailable` is their Item's or
   Root's `disabled`, without `availability`.
   `src/__tests__/render-sweep.test.tsx` has the row that keeps it true for every part: each
   part with `disabled`, in each of its `render` forms, clicked while disabled.

7. **A pure trigger's "ignore" is read at the click.** `renderElement` also takes
   `ignoresNow: (click?) => boolean`, the trigger's in-flight guard (`useActionTrigger`'s counter;
   for a `Button` with a function `formAction`, the form status). It is called in the click:
   while it returns `true` the click runs no `onClick` and is cancelled, exactly as rule 1;
   otherwise every merged handler runs. It cannot be the rendered `pending` /
   `aria-disabled`: after the action has settled React may still hold the commit (an
   unrelated action is pending), the element still shows `data-pending` and
   `aria-disabled="true"`, and 2.5.1 says the trigger **runs again** in that window ("+1
   clicked three times counts 3"). The guard is the counter, so the swallowing is too.
   It is called at a `mousedown` of the primary button as well, to leave the focus alone (2.5.1).

   One consequence in a composition. The inner part of rule 4 reads the outer part's rendered
   `aria-disabled`, which is static. So `<Button whilePending="ignore" render={<Dialog.Trigger
   />}>` (the reverse of the documented direction) refuses the whole click in that held
   window, where the Button alone would run again: the Trigger sees `aria-disabled="true"`
   and drops every `onClick`, the Button's included. Accepted: the element says unavailable
   and does nothing, and the window ends with the commit. The documented direction
   (`<Dialog.Trigger render={<Button whilePending="ignore" />}>`) has the Button innermost
   and follows the guard exactly.

**Not parts of this rule**, because their `disabled` turns an overlay off and leaves the
element the consumer's: `Tooltip.Trigger` and `HoverCard.Trigger` (the Root's `disabled`), and
`Menu.ContextTrigger` (the browser's own context menu shows). Their element's handlers run, a
click included. Native inputs (`Checkbox`, `Switch`, the radio and checkbox items, `TextField`,
`Select` and its options) are always natively disabled: the platform's rule, nothing to add.

### 3.7 `keepMounted` on content regions

Content regions whose visibility is driven by library state share one prop: `Tabs.Panel` with
the full shape below, and every overlay `Popup` with a library mode (Dialog, AlertDialog,
Drawer, Popover, Menu, HoverCard, `NavigationMenu.Popup`) with `boolean` only.

```ts
keepMounted?: boolean | "until-found";
```

| Value | Hidden panel is | Notes |
| --- | --- | --- |
| `false` (default of a Popup) | not rendered | A popup that was closed is over. |
| absent on `Tabs.Panel` (its default) | not rendered until first selected, then as `true` | Content the user can come back to with the same control is kept (`design/components/tabs.md` 5.2). |
| `true` | rendered inside `<Activity mode="hidden">` | DOM and state preserved, effects torn down, pre-rendered at low priority. The mode change happens inside the library's transition so nested `<ViewTransition>` boundaries get enter/exit. |
| `"until-found"` | rendered with `hidden="until-found"` | Find-in-page and text fragments reveal it; the `beforematch` event dispatches the matching change action. Uses the ref-based upgrade from section 7.4 because react-dom serialises `hidden` as a boolean. Incompatible with `<Activity>` on the same element, hence a separate value rather than a second boolean. |

`Tree.Group` takes `boolean` only: the children of a closed branch, not rendered or kept in a
hidden `<Activity>` (`design/components/tree.md` 3).

Tabs defines the semantics. Accordion and Collapsible have no `keepMounted`: their Panel is
always mounted because `<details>` keeps its content in the DOM and reveals it on find-in-page
natively (`design/components/accordion.md` 4.4, `design/components/collapsible.md` 4.3). Future content regions that hide content via library
state reuse the prop, narrowing the type where a value has no meaning: Dialog accepts `boolean`
only, because `"until-found"` cannot apply inside a closed `display: none` dialog.

### 3.8 Native checkable inputs: the shared machinery

Moved to `design/internal-hooks.md`, same number, with its numbered rules ("3.8 rule 1" to
"rule 10"). In one line: the residual browser paths of 3.5 (mount reconciliation, form reset)
dispatch once per state owner with `reason: "platform"`, through shared hooks, and a form
control joins a Field through `useFieldControl`.

### 3.9 Overlay open state: requests and facts

Moved to `design/overlay-open-state.md`, same numbers (3.9.1 to 3.9.21). In one line: an
overlay Root's `open` has two kinds of change and one callback: `openChangeAction` is asked for a
request (a transition, awaited, can be refused) and told a fact (a dismissal the browser performed:
adopted urgently, never pending, superseding every request in flight; `details.kind: "fact"`).

### 3.10 Arrow keys between items

One set of rules for every component in which arrow keys move focus between items the library
knows (Tabs, Accordion, Toolbar, a standalone ToggleGroup, Menubar, a menu's items). The
roving engine (`internal/use-roving-focus.ts`) implements them for the components built on it;
Tabs and Accordion, which keep their own handler, follow the same rules through the same
helpers in `internal/arrow-keys.ts`.

1. **Which keys.** The arrows of the component's orientation, mirrored for a horizontal one
   under `rtl` (`resolveArrowKey`, 14.1), plus Home and End.
2. **A key with a modifier is the browser's.** The handler returns without acting when the
   event is `defaultPrevented` or has Alt, Ctrl or Meta held (`isPlainKey(event)`, next to
   `resolveArrowKey`): Ctrl+Home scrolls the page, Alt+ArrowLeft goes back, and a consumer's own
   `onKeyDown` on an item opts out with `preventDefault()`. Shift is not a modifier for this
   rule.
3. **An `aria-disabled` item is in the sequence.** Arrows, Home and End reach it like any
   other item, so a keyboard or screen-reader user finds it and hears "unavailable"; it never
   dispatches. Home goes to the first item and End to the last, disabled or not. A **natively
   disabled** element is not an item at all: it cannot hold focus.
4. **`loop`.** Every such component takes `loop?: boolean`, default `true`: at an end the
   arrow wraps to the other end; with `loop={false}` it stops. The prop is on the Root
   (`Tabs.Root`, `Accordion.Root`, `Toolbar.Root`, `ToggleGroup.Root`, `Menu.Root`; `Menubar`),
   as it is for a listbox's virtual focus (`Combobox.Root`, `MultiSelect.Root`). A collection
   (section 17) has the prop on its Root too, with default `false` (17.7).
5. **Focus moves with the focus ring.** The handler focuses through `focusWithRing`, so a
   keyboard move shows `:focus-visible` in every engine.
6. **`orientation`** is a prop only where the component has two (Tabs, Toolbar, ToggleGroup).
   A component with one orientation (Accordion: vertical; Menubar: horizontal) has no prop.
   Where the role has `aria-orientation` and the element is the keys' owner, the part renders
   it together with `data-orientation`, also for a fixed orientation (Menubar renders
   `aria-orientation="horizontal"`), so a stylesheet has one hook for every composite.

---

## 4. Pending and state exposure

### 4.1 One vocabulary, three forms

A state has one name. It appears as `data-<name>` on the element, as `state.<name>` in the
function props and `render`, and under that name in docs. No `is` prefix (`pressed`, not
`isPressed`), matching the prop names.

**The forms agree, part by part.**

1. **An attribute implies a state field.** Every `data-<name>` a part emits has a member of
   the same name in that part's `State`, with the same value: `data-invalid` and
   `state.invalid`, `data-empty` and `state.empty`, `data-side="top"` and
   `state.side === "top"`. Whatever a stylesheet can select, `className={(state) => …}` can
   read. The recorded exceptions are DOM writes with no React state behind them:
   `data-swiping` and `data-instant` (attribute only, in the table), and an overlay Trigger's
   `data-open` in JS-free mode (rule 3).
2. **A state field implies an attribute, where a stylesheet would select on it.** A boolean
   or enum member of a part's `State` is emitted as `data-<name>` on that part's element. Not
   required for: a member that is neither (`value`, `values`, `char`, `query`, `toast`); a part
   that renders no element (a Root without DOM shows its state through `children(state)` only);
   and a fact the component's **native control** already carries, which a stylesheet reaches
   with a pseudo-class on the control or `:has()` from a wrapper: `required` (`:required`) has
   no attribute on a component whose control is a native input or a group of them. A control
   with no such element emits `data-required` (`MultiSelect.Trigger`), as the Field parts do.
   `readOnly` is not such a fact: `:read-only` matches every element that is not editable, so
   every control emits `data-readonly`, the text controls included (3.6.1 rule 10).
3. **In JS-free mode `state.open` is `false`.** Where the browser owns an open state and React
   holds no value for it (Accordion and Collapsible without their state props; the JS-free
   mode of Popover, Dialog, AlertDialog, Drawer and `NavigationMenu.Item`, 3.9.11), every
   part's `state.open` is `false`, and the type is `boolean`, never `boolean | undefined`: the
   function props describe what React knows, which is the server-rendered closed state. The
   truth is the platform's (`:open`, `:popover-open`). An **overlay** Trigger's `data-open` is
   kept current there by a DOM write from the `toggle` event of its popup or `<dialog>` (7.4),
   in every overlay with a JS-free mode: that attribute is the one styling hook that works in
   both modes, the state field is not, and each such Trigger's docs row says so. A `<summary>`
   Trigger (Accordion, Collapsible) renders no `data-open` in JS-free mode and needs none: it
   is a child of the `<details>` the browser opens, so `details[open] > summary` selects it.
4. **A `Label` part carries its owner's `data-disabled` and `data-readonly`, and `data-pending`
   where the owner has one**, with the matching state fields, so a label can be dimmed or show progress without a
   wrapper selector. A `<legend>` Label (RadioGroup, CheckboxGroup) is the exception: it sits
   inside the `<fieldset>` that carries them, and CSS reaches it from there.
5. **`state.invalid` and `state.required` exist wherever the fact does.** Every control part
   that renders `data-invalid` inside a `Field.Root` has `state.invalid` (`false` outside a
   Field). Every part that takes or inherits `required` has `state.required` (its own prop or
   the Field's).

**This table fixes each name and its meaning.** It names a part only where the meaning is
specific to that part. Which parts emit an attribute is listed in each component's design doc
(the anatomy table) and on its docs page; a new emitter of an existing name needs no change
here, a new name or a new meaning does.

| Name | Kind | Meaning |
| --- | --- | --- |
| `pending` | boolean | An action dispatched through this part's owner is in flight, including the Suspense wait of the resulting render. Which parts carry it is 4.3. For a toast: the promise given to `toast.promise` is unsettled, or an action dispatched through its `Action` part runs; not set while the toast's content is merely suspended. For a form-channel part (every Field part, `Form.Root`, `Form.Submit`): the enclosing form's submission (`useFormStatus`, 2.7). |
| `disabled` | boolean | Disabled by prop or inherited from the owner; not by an ancestor `<fieldset disabled>` (3.6). Also a step button whose next step would change nothing (NumberField's `Increment` / `Decrement` at a bound), and a part whose only job is to change the value while its owner is read-only (3.6.1 rule 7: those two, `Combobox.Trigger`, `Clear` and `ChipRemove`, an unselected `Select.Option`). Emitted in **every mode** in which the part renders `disabled` or `aria-disabled` (the JS-free Triggers included), so the styling hook and the ARIA state never disagree. |
| `pressed` | boolean | Optimistic pressed state of a toggle button. |
| `selected` | boolean | This part is, or belongs to, the selected choice: optimistic on the element the user picks (a Tab; an option, with `aria-selected`; on a native `<option>` identical to `:checked`, since the `<select>` renders `value={optimistic}`) and on `Tabs.Indicator` (a tab is selected); committed on a content region (`Tabs.Panel`). Never "the owner has a value", which is `:not([data-empty])`. Radio-like and checkbox-like parts use `checked`. |
| `checked` | boolean | Optimistic checked state, the platform's word for a checkbox, a switch, a radio (not `selected`) and a menu's checkable items (there as `aria-checked` on a `button`). On a native input the DOM holds the optimistic value (3.2), so `:checked` matches it, with the caveats in 4.2. |
| `indeterminate` | boolean | Mixed state. On `Checkbox` it is a controlled-only prop ("consumer-owned, mirrored", 3.5; never Switch), emitted from render because the DOM property cannot be server-rendered and `aria-checked` is forbidden on native inputs: the attribute is what lets CSS draw the dash before hydration. The property is set through the ref and re-applied after every commit; it is **suspended while an action is pending** (`state.indeterminate = indeterminate && !pending`) so the attribute, the DOM property and `:indeterminate` agree in every phase. On `CheckboxGroup.Parent` the value is **library-derived** from the group's optimistic set (`some && !all`) and is not suspended. On Progress: `value` is `null` (derived, never suspended). |
| `open` | boolean | Disclosure and open state, in the platform's word (`<details open>`, `:open`, `ToggleEvent.newState`); `expanded` is not used. **Optimistic on the part the user acts on** (a Trigger, an Accordion `Item`, a Collapsible `Root`, `NavigationMenu.Item`, the Combobox `Input`), where it is the attribute to style. **Not emitted on the element the browser opens**: a Popup, a `<dialog>`, a `<details>` Panel are styled with `:popover-open` / `:open`, which are exact and written by the same commit (7.4); their `state.open` is the committed value. Tooltip, whose open state is purely browser-owned, and `Select.Root`, whose picker has no open event, emit none and have no `state.open`. In JS-free mode: rule 3. ARIA is separate: a `<button>` Trigger is a `popovertarget` invoker and renders **no `aria-expanded`**; a non-button `render` and the Combobox `Input` render it from the Root's urgent `shown` mirror (3.2). |
| `empty` | boolean | **The part's collection or value is empty**, the one word for it. A listbox (`Combobox.List`, `MultiSelect.List`): no mounted options, not stale and not loading, the condition under which `Empty` renders. A part that shows or holds the owner's value: nothing is selected (`MultiSelect.Value`, which shows its `placeholder` then; `Combobox.Input`: the optimistic value is `null`, or has no entries in multiple mode; `Combobox.Chips`: no chips). `Toast.Viewport`: no toasts in the queue, the `ending` ones kept mounted included (the region is hidden under it), so a layout can collapse the reserved space. There is no `data-placeholder` and no attribute for the inverse: "has a value" is `:not([data-empty])`. |
| `active` | boolean | Urgent (3.2), never a transition. Two recorded meanings: **virtual focus** in a listbox (`Combobox.Option`, `MultiSelect.Option`: `aria-activedescendant` points here), and **the caret is here** (`OTPField.Slot`: the input is focused and its caret, or part of its selection, is at this slot's position; the last slot for a caret at the end of a complete code). Not `:active` (4.2). |
| `filled` | boolean | A character is at this position of a code (`OTPField.Slot`, `state.char !== null`). |
| `complete` | boolean | The value reached its end: Progress, the clamped value reached `max`; OTPField, the text has `length` characters. |
| `stale` | boolean | The results shown are for an older text (`inputValue !== useDeferredValue(inputValue)`); the previous results stay visible meanwhile (Combobox `Popup`, `List`, `Input`). The listbox also has `aria-busy="true"` while stale **or loading** (a `Status` mounted inside the List); loading itself is not a data attribute. |
| `invalid` | boolean | An error is shown for the field: the control matches `:user-invalid`, or a server error for it is shown (Field 2.2). On every Field part and on every control part inside a `Field.Root` (rule 5); the control also carries an explicit `aria-invalid="true" \| "false"`. |
| `required` | boolean | `Field.Root required` or the control's own `required`. As an attribute: on every Field part, and on a control with no native element to carry `:required` (rule 2). |
| `readOnly` | boolean | The owner's `readOnly` prop or its Field's: the value is shown, focusable and submitted, and the user cannot change it (3.6.1). The attribute is **`data-readonly`**, in HTML's lower case, the one name whose two forms differ in case. On every form value control and its parts (3.6.1 rule 10) and on every Field part. A prop echo: also set while `disabled`. |
| `modal` | boolean | The Root's `modal` prop of a Dialog (default `true`), on its Popup: the dialog is opened with `showModal()` (library mode) or the invoker's `show-modal` command (JS-free). **A prop echo**, not a state: rendered in every mode, server HTML included, so a stylesheet can lay out a non-modal panel (`.dialog:not([data-modal])`) before hydration and while closed, where `:modal` is false either way. |
| `orientation` | `"horizontal" \| "vertical"` | The axis of a composite or a line, on the part that owns it and on each part laid out along it (3.10 rule 6). A `ToggleGroup` inside a Toolbar reports the Toolbar's; a `Toolbar.Separator` its own, perpendicular to the toolbar's. Enum attribute with value. |
| `decorative` | boolean | `Separator`'s `decorative` prop: a line with `role="none"`, not a thematic break. A prop echo. |
| `index` | number (stringified) | The part's `index` prop: which entry of the value array a `Slider.Thumb` edits (default `0`), which character position an `OTPField.Slot` shows (required). A consumer-chosen number, so a stylesheet can address a part by position (`[data-index="1"]`). |
| `dragging` | boolean | A pointer is captured on a thumb of this Slider (urgent state; keyboard never sets it), on every Slider part whose state has it and on the captured `Thumb`. Style motion off under it (`[data-dragging] { transition: none }`). |
| `dragging` | boolean | On a `FileUpload.DropZone`: a drag that carries files is over the page (urgent). |
| `dropTarget` | boolean | A drag that carries files is over this `FileUpload.DropZone` (urgent); the attribute is `data-droptarget`. |
| `swiping` | boolean | A pointer is dragging a Drawer toward its edge (from the drag's start to its release or abort), while `--drawer-swipe-x` / `-y` / `-progress` follow it. **Attribute only, no `state.swiping`**: a DOM write from the gesture's listeners in both modes (JS-free mode has no React state for it, and a render per gesture buys nothing), never server-rendered (`design/components/drawer.md` 4.3). Style motion off under it. |
| `instant` | boolean | A Tooltip shown by an open that began while another `[role="tooltip"]:popover-open` existed in the document (the skip-delay condition, `design/components/tooltip.md` 6), so a stylesheet can skip the entry animation of a warm open and keep a cold one's. **Attribute only, no `state.instant`**: browser-owned, like the open state it qualifies, written by a DOM write from the popup's synchronous `beforetoggle` on both paths and removed at the close's (7.4). Never server-rendered. |
| `context` | boolean | The current open of a `Menu.Popup` came from a `Menu.ContextTrigger` and the popup is placed at a point: `--menu-point-x` / `--menu-point-y` are set inline and `data-side` / `data-align` are absent. Written urgently with the placement (geometry, not a dispatch): present from the point open's request until the popup is hidden and its exit is over (`design/components/context-menu.md` 3.1). |
| `submenu` | boolean | This `Menu.Popup` belongs to a nested Root (a submenu), so a stylesheet can tell it from the top-level menu. |
| `side` | `"top" \| "bottom" \| "left" \| "right"` while shown; the requested `side` (which may be `"inline-start"` / `"inline-end"`) otherwise | On an anchored Popup (and `Tooltip.Arrow`): **the resolved side** (section 13). While the popup is shown, the side of the anchor the browser actually placed it on, read from the computed `position-area` after `position-try-fallbacks` chose an option, so it changes after a flip (on open, on scroll, on resize); on the server, while closed, and when the computed value cannot be read (a vertical writing mode, a consumer `position-area` the parser does not know), the value of the `side` prop. Absent with `side={null}` and on a point-placed menu (`context`). Written urgently (geometry, observed; 3.5). |
| `side` | `"top" \| "bottom" \| "left" \| "right" \| "inline-start" \| "inline-end"` | On `Drawer.Popup`: **a prop echo**, not a resolved side: the `side` prop (default `"bottom"`), the edge the drawer is attached to and swipes toward. Rendered in every mode, server HTML included; nothing flips a drawer and the library places nothing (`design/components/drawer.md` 2). |
| `align` | `"start" \| "center" \| "end"` | On an anchored Popup: the resolved alignment along that side, same rules. `start` / `end` are **inline-relative** on a top / bottom side (`start`: the popup's inline-start edge meets the anchor's; mirrored under `direction: rtl`) and block-relative on a left / right / inline side (`start`: top edges meet). |
| `region` | `"optimum" \| "suboptimum" \| "even-less-good"` | HTML's meter region for a Meter's value against `low` / `high` / `optimum`, the platform's words. |
| `status` | `"idle" \| "loading" \| "loaded" \| "error"` | The load state of an Avatar's image, an urgent mirror (2.6): `"idle"` until an image with a source reports (the server render and the hydration render too), `"loading"` while it is not complete, `"loaded"` once available, `"error"` when its current source failed (`design/components/avatar.md` 4). |
| `status` | `"selected" \| "waiting" \| "uploading" \| "uploaded" \| "failed"` | On a `FileUpload.Item`: where the file is on its way (urgent, 2.6). `"selected"` without `uploadAction`. `pending` on the Item is `"waiting"` or `"uploading"` (`design/components/file-upload.md` 2). |
| `type` | string | A toast's consumer-defined `type` (`"error"`, `"success"`, …), an enum whose vocabulary is the consumer's. |
| `priority` | `"normal" \| "high"` | A toast's `priority`, which also decides its role (`alertdialog` when `"high"`). |
| `ending` | boolean | A toast that is closed and kept mounted (and `inert`) until the animations the ending state started finish (`exitAnimations` filtered by a baseline of the animations already running before the close, Toast 10.2; a paused progress bar does not hold the exit); CSS animates on it. |
| `paused` | boolean | A viewport-wide timer pause holds on the Toast `Viewport` (pointer over the region, focus inside, hidden document, blurred window), so a visual progress indicator can pause with the real timer. |

Booleans are emitted by **presence**: `data-pending=""` when true, absent when false. Enums carry
their value. Negative pairs (`data-closed`, `data-unchecked`) are not emitted; use `:not([data-open])`.
React stringifies a boolean `true` on `data-*` attributes as `"true"`, so the value must be `""`
(never `pending || undefined`); the internal `dataAttr(flag)` helper is the only place this is
spelled out.

```tsx
<button data-pending={pending ? "" : undefined} data-selected={selected ? "" : undefined}>
```

```css
.tab[data-selected] { font-weight: 600; }
.tab[data-pending] { cursor: progress; }
.tab[data-pending]::after { content: ""; animation: spin 1s linear infinite; }
.panel:not([data-selected]) { display: none; }
```

Tailwind works unchanged: `data-selected:font-semibold data-pending:animate-pulse`.

### 4.2 What is *not* exposed

Hover, focus, focus-visible, active/pressed-down, and focus-within come from the platform:
`:hover`, `:focus-visible`, `:active`, `:focus-within`. React Aria's normalised `data-hovered`
exists to smooth over device differences; the library's browser policy (latest engines only) makes
that unnecessary, and leaving it out keeps every part free of pointer tracking code. Platform
pseudo-classes for state (`:open`, `:popover-open`, `:disabled`) are documented next to the
equivalent data attribute where both apply.

For native inputs the equivalence is exact, because the DOM holds the optimistic state:

| On the input | Data attribute | Note |
| --- | --- | --- |
| `:checked` | `data-checked` | Identical except under the unsupported `preventDefault()` misuse (2.3) and in one engine quirk: Chromium 156 does **not** match `:checked` on a checkbox that is both checked and indeterminate (Firefox does). Where `indeterminate` is in play, select on `[data-checked]`. |
| `:indeterminate` | `data-indeterminate` | Only the attribute works before hydration; `:indeterminate` also matches every radio in a group with no selection. |
| `:disabled` | `data-disabled` | Only the pseudo-class sees `<fieldset disabled>` inheritance. |
| `:user-invalid`, `:required` | `data-invalid` on the control and the Field parts inside a `Field.Root`; `data-required` on the Field parts | On a bare control: platform only (`state.invalid` is `false`). Inside a `Field.Root` the control and the Field parts emit `data-invalid` (which also covers server errors, where no pseudo-class exists) and the Field parts `data-required`; `:user-invalid` / `:user-valid` on the control and `:has(:user-invalid)` on the Root remain the zero-JS, pre-hydration styling hooks for the native half. |

The data attributes are still emitted, because sibling or wrapper parts (an `Indicator`, a label
Root) cannot use `:checked` on themselves; `:has(:checked)` on a wrapper is the zero-JS
alternative.

### 4.3 Where `data-pending` lands

- The **owner** (`Root`, or the single component): while its own work is pending (an awaited
  dispatch, 2.3 item 5), or while its content regions have not caught up with its value (`committed`
  and `deferred` differ, 3.2: the deferred render after an urgent write is still running, or
  the new content suspends). The second half is what keeps `.root[data-pending] .panel` working
  on the urgent path. An owner does **not** show `data-pending` for an unrelated action that
  is pending elsewhere, except on the transition path when something the library cannot see
  holds its commit (2.3.1). When the
  owner renders no element (Dialog's Root), `pending` is exposed through its `children` function
  and on the trigger part only. An owner that is not a Root follows the same rule:
  `NavigationMenu.Item` renders `data-open` (optimistic) and `data-pending` on its `li` in
  library mode, as `Accordion.Item` does.
- A **`Label`** part carries the owner's `data-pending` (4.1 rule 4).
- The **trigger the user acted on**: while the owner is pending and this trigger is the optimistic
  target (for Tabs: `optimistic === tab.value`; for Toggle: always the element).
- **A part that asks the owner for a change and is not its trigger** (an overlay's Close
  part: `Dialog.Close`, `Popover.Close`, `Drawer.Close`, `AlertDialog.Cancel`,
  `AlertDialog.Action`; a closing `Menu.Item`): from the activation until the close it asked
  for has committed, with or without an `action` of its own. The part is the element the user
  acted on, and the Trigger, which shows the owner's `data-pending`, may be out of sight
  (under a modal dialog's backdrop). Mechanism, with an `action`: the activation runs in the
  part's own transition (`useActionTrigger`, 3.4) and the Root's request is made after the
  action resolved, so the part's `pending` covers its `action`, and the Root's awaited `openChangeAction(false)`, without a gap between them. A Close part without `action`, and a
  closing `Menu.Item` without `action`, opens **no transition of its own**: it makes
  the request synchronously in the click, outside any transition scope, so
  `openChangeAction`'s synchronous prefix still runs during the event dispatch (2.3 item 3)
  and a Root on the urgent path closes in that event, whatever is pending elsewhere (3.3).
  Such a part shows the owner's `pending` from its activation until the owner's `pending`
  ends (it remembers that it made the latest request). A
  close that ends up not happening (a controlled parent that does not adopt it, a fact that
  superseded it, 3.9.5) ends the part's `pending` when the request settles. JS-free mode
  without `action` has no pending state: the browser closes at once.
- **A popup is kept open for an action only when the action's `data-pending` is inside it**
  (2.3, "One state's action holds one state") and the popup is finished only when the work
  has succeeded. A Close part with `action` has no other surface, so the dialog stays until
  its action resolved. A `Menu.Item` closes its menu at the activation: the Root is pending
  for the item's action, shown on the Trigger, and the item is kept with its
  `data-pending` (`design/components/menu.md` 2.3). A value control's owner surface is outside its popup (Combobox's Input, with the
  optimistic text; a Select's Trigger), so the popup closes with the pick and the surface
  outside shows `data-pending` for the save. The option the user picked still carries
  `data-pending` if the listbox is opened again while the save runs.
- **Panels** do not get `data-pending`; a panel is either committed-visible or not, and an
  overlay's Popup is a panel: a stylesheet that wants the whole popup to react selects on
  the part inside it (`.dialog:has([data-pending])`). Consumers who
  want to dim the old panel while the next one loads select on the root:
  `.root[data-pending] .panel { opacity: .6 }`.
- **A fact never produces `data-pending`**: an overlay's dismissal is adopted urgently and
  told to `openChangeAction` as a fact, which is not awaited. The Trigger shows `data-pending` after a
  dismissal only while a request the fact superseded is still running (it reports that request,
  3.9.5).

The state object given to function props on the owner includes `pending`; on triggers it includes
`pending` with the trigger-local meaning above.

---

## 5. ViewTransition integration

### 5.1 Default wiring

Every part whose mount, unmount or content is driven by the **deferred committed** library
state (3.2: a Panel, a library-driven Popup) renders a `<ViewTransition>` as the **outermost node of its output**,
before any DOM element, **only when `transition !== undefined`**. With the prop absent the part
renders no boundary at all (`internal/transition-boundary.tsx`). A type map is forwarded as
`default`; **a string is turned into a type map keyed on the instance's own dispatch** ("The
string is a type map", below). An overlay Popup that mounts closed renders its element and
the boundary one commit later ("A closed Popup mounts in two steps", below).

Why: react-dom starts a document view transition whenever a `<ViewTransition>` **mounts** in a
transition-lane commit or is **revealed by `<Activity>`**, whatever `default`, `enter` or a type
map resolves to; the browser then plays its root cross-fade and React holds every later
transition-lane commit until it finishes (265 to 280 ms per tab switch or dialog open).
Exits and updates of a `"none"` boundary are free, and a boundary that mounts under a *new* DOM
element is shielded. So the only free "no animation" is no boundary
(`docs/research/view-transition-mount-cost.md` has the source reading and the measurements).

```tsx
// inside Tabs.Panel (mount strategy per `keepMounted`, section 3.7: not rendered, <Activity>,
// or hidden="until-found"; when present, the boundary is the outermost node in every strategy)
const panel = <div role="tabpanel" ...>{children}</div>;
return useTransitionBoundary("Tabs.Panel", transition, ctx.instanceType, panel);
// transition="fade":
//   <ViewTransition default={{ [ctx.instanceType]: "fade", default: "none" }} enter="fade" exit="fade">{panel}</ViewTransition>
// transition={map}:
//   <ViewTransition default={map}>{panel}</ViewTransition>
```

**The string is a type map (#242).** react-dom decides to start a document view transition in
the before-mutation phase, when it writes `view-transition-name` on the elements of every
boundary whose `update` class is not `"none"` for the commit's types. It does this before it
knows whether anything in the boundary changed, for every boundary **it reaches** ("Which
boundaries a commit reaches", below) that has a DOM element, in every commit whose lanes are
all transition, retry or idle lanes (a `useDeferredValue` render and a Suspense retry
included). When nothing changed, React hides the transition after the fact but does not abort
it. So one mounted, reached boundary with a class as `default` turns that transition commit
into a view transition of 250 ms or more (the UA root animation, or the class's own duration
if longer), whether the boundary's element is visible, `display: none` or a closed top-layer
element. A Dialog, Popover, Menu, Combobox, MultiSelect, Collapsible or Button rendered next
to the app's content is reached by nearly every commit. Each one holds the next transition
commit until it finishes and costs input ("Input during a view transition", below).
`memo/architect/242-notes.md` has the source reading and the measurements.

A string `transition` therefore never reaches React as `default`. It is sugar for a type
map keyed on the **cause** of the change, which is what React's transition types are for, and
the cause is **this instance's own dispatch**:

| `transition` | `<ViewTransition>` props |
| --- | --- |
| a string `c` other than `"none"` (`"auto"` included) | in the render that changes what the part shows ("The string is live for one commit", below): `default={{ [the owner's instance type]: c, default: "none" }}`; in every other render: `default="none"`. Always `enter={c}`, `exit={c}` |
| `"none"` | `default="none"` |
| a type map | `default={map}`, nothing else: React's resolution, unchanged |

`enter` and `exit` carry the class because a part's mount, unmount, or reveal and hide by an
`<Activity>` can be caused by anything (a route change, a parent's transition), and those
triggers fire only for the boundary itself.

**The instance type.** Next to the public types of 5.3, every dispatch that changes what a
part with `transition` shows adds one more type that names the **owner of the state that
changed**: `fsui-i-<id>`, built from the owner's `useId`. It is internal: its text is not API,
it is listed in no docs table, and a consumer never writes it (it does appear in
`:active-view-transition-type()` and in the `types` of React's view transition events).

| Part | Owner whose instance type the string is keyed on | Added by the dispatch that |
| --- | --- | --- |
| `Dialog.Popup`, `AlertDialog.Popup`, `Drawer.Popup`, `Popover.Popup`, `HoverCard.Popup`, `Menu.Popup`, `Combobox.Popup`, `MultiSelect.Popup` | its Root (a submenu's Root is its own owner) | opens or closes that Root (never a value, check or select dispatch) |
| `NavigationMenu.Popup` | its Item | opens or closes that Item |
| `Tabs.Panel` | its Tabs Root | switches that Tabs (the leaving and the entering Panel share it) |
| `Accordion.Item`, `Accordion.Panel` | the item (Root id plus the item's `value`) | has that item in `details.added` or `details.removed` |
| `Collapsible.Root`, `Collapsible.Panel` | the Collapsible Root | opens or closes it |
| `Button` | the Button | ends a run of its `action` |

Why not the public kinds (`fsui-accordion-open`, `fsui-tabs`), which the first #242 design
used: a type belongs to the commit, so every part of the kind was named whenever one of them
changed, and react-dom does not drop the ones that did not change. Its root case restores
names and hides groups only when **no** boundary changed size or was otherwise marked as
affecting its parent; once one did (an item that opens, a popup that is shown), every other
named boundary keeps its name and its class, and the class's keyframes play on two identical
images. A fade hides that; a slide or a scale does not. Among the boundaries the commit reaches
(below), that is: an open item above the one that opens in the same Accordion; every other
Button with a string in the same toolbar or form row when one Button's action ends; a
Collapsible next to the one that opens; a non-modal Dialog or a Popover rendered next to the
one that opens; the parent `Menu.Popup` when its submenu opens; and the Panel or Item
**around** a nested Tabs or Accordion whenever the inner change alters its size. Each takes no
pointer input while it plays. With the instance type only the owner's parts are named.

**The string is live for one commit.** A type does not stay with the commit it was added
for. While an async action is pending, react-dom keeps every type added by a transition that
ends meanwhile and queues them again at the end of **each later transition**, until the last
action settles (`entangledTransitionTypes` in `onStartTransitionFinish`, react-dom 19.3.1).
On the awaited path that is invisible: everything started under a pending action commits once,
when it settles. The urgent path (2.3) and deferred renders commit **during** the action, so a
type they used comes back: an instance type that named a popup's close at the pick is in the
commit that ends the save 1.5 s later, and a boundary keyed on it that the commit reaches
starts a second view transition in which nothing of the part changes. Measured in Chromium and
Firefox (`memo/architect/probes-251b/`): a Combobox pick with a 1.5 s `valueChangeAction` ran
two view transitions with the same four types, at the close and at the settle; a Popover
opened while a save was pending, followed by any other `startTransition` in the app, ran a
second one when the save settled.

So the type alone does not say "this commit is this instance's change", and the part adds the
one thing it knows for certain, **whether the value its boundary shows changed in this
render**:

| Part | The value |
| --- | --- |
| the overlay Popups, `NavigationMenu.Popup`, `Collapsible.Root` and `Panel` | the owner's deferred `open` |
| `Tabs.Panel` | the Tabs Root's deferred `value` |
| `Accordion.Item`, `Accordion.Panel` | that item's deferred open state |
| `Button` | its `pending` (the commit that ends a run is the one where it turns `false`) |

`useTransitionBoundary(part, transition, instanceType, node, value)` keeps the value of the
last commit in a `useState` (`applied`). The string's type map is rendered only while `value`
differs from `applied`; a passive effect then sets `applied` to `value`, and that render passes
`default="none"`. The effect is passive, not a layout effect and not `flushSync`: nothing
synchronous runs inside the commit that starts the view transition (5.5), and the view
transition has read its class by then. Cost: one more render of the part after each change of
its value. A part that mounts with its value takes it as `applied`, so a mount is `enter`'s
business, as before.

What this gives, with the instance type kept as the key inside the live render:

- One view transition per change, on both paths, idle or under a pending action; none in a
  later commit that carries the types again (measured: the pick above ran one; picking and
  then typing during the save ran two, the close and the re-open, and none at the settle).
- Nothing else changes: an urgent controlled write still has no instance type and a string
  still does not answer it; a fact still commits urgently.
- **A type map is not gated.** It is the consumer's and may be keyed on another component's
  types on purpose (5.2). Its `fsui-` keys can therefore answer the commit that ends a
  pending action as well; the docs say so next to the type table (5.3), and a consumer's own
  `<ViewTransition>` keyed on a library type has the same caveat. Only React can lift it; it
  is recorded for the upstream report (#214).

**Which boundaries a commit reaches** (react-dom 19.3.1; `memo/architect/242-notes.md`,
probe `reach.browser.test.tsx`, Chromium and Firefox). Not "every boundary on the page":

1. **Every boundary that is an ancestor of something the commit changes**, at any depth.
2. **Every boundary under a fiber that hangs off the changed path** (a child of an ancestor of
   the change, with nothing of its own to commit), **as long as no DOM element lies between
   that fiber and the boundary**. The fiber itself may be a DOM element; components, fragments
   and context providers in between do not count. So next to a changed `<p>` in one `<div>`:
   `<ViewTransition>`, `<div><ViewTransition>` and `<Wrapper><ViewTransition>` are reached;
   `<div><div><ViewTransition>` and `<Wrapper><div><ViewTransition>` are not (a host element
   clears the "has a boundary below" bit that the walk follows).

For the library's parts:

| Part | Boundary sits | Reached by a commit that changes |
| --- | --- | --- |
| The overlay Popups, `Collapsible.Root`, `Button` | at the top of the component's output (the Root renders no element, or the boundary wraps it) | anything whose changed path passes the part's parent, or the parent's parent element: in practice almost any commit near it |
| `Tabs.Panel`, `Accordion.Item` and `Panel`, `NavigationMenu.Popup`, `Collapsible.Panel` | under the component's own root element | something **inside that root element** (another item, a badge in a Tab), or something inside the part itself; **not** a change elsewhere on the page, and not another instance next to it |

So a second Tabs or Accordion beside the first is never named by the first one's change,
with a string or with a map; nested ones are (rule 1). The instance type does not depend on
any of this: it is the rule that stays right when the layout or React's walk changes.

What follows for a consumer:

- **A string animates this instance's own library dispatches**, and the part's own mount and
  unmount. No other commit carries the type: an unrelated transition, another instance of the
  same component, a submenu of this menu. A closed, mounted Popup with `transition="fade"` is
  free.
- **Other parts are not named, so they do not move with the change.** The items below an
  opening `Accordion.Item` are part of the page: they cross-fade to their new place with
  React's root cross-fade (which runs when the changed part changed size), or jump if the page
  switched that off. To move them, name them with a map, which is React's sibling rule and
  the consumer's explicit choice; the usual split is a map on the outer part and the string on
  the inner one:

  ```tsx
  const move = { "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" };
  <Accordion.Item value="a" transition={move}>      {/* every item: its box moves and resizes */}
    <Accordion.Panel transition="fade">…</Accordion.Panel>  {/* this item's content only */}
  </Accordion.Item>
  ```

- **A change the library did not dispatch carries no instance type, so the string's `update`
  class does not apply to it**: a controlled parent that sets the state in its own transition,
  a snap-back, a `useDeferredValue` render, a Suspense reveal or any other content change
  inside a shown part (a Slider step inside an Accordion panel, Combobox results in an open
  popup). **`enter` and `exit` still do**: a part whose boundary mounts, unmounts, or is
  revealed or hidden by an `<Activity>` in that commit animates with the string, whoever
  caused it and with no type. That is a `Tabs.Panel` with `keepMounted` `false` or `true` on a
  controlled switch (only `"until-found"` keeps the boundary and is an `update`), and any part
  the consumer renders conditionally in the change. The parts whose own change is an `update`
  are the ones that need the type: every Popup (the element stays mounted), `Accordion.Item`
  and `Collapsible.Root` (the `<details>` stays), `Button`. A controlled
  parent uses a map keyed on the public kinds and names the cause, as React intends:

  ```tsx
  <Dialog.Popup transition={{ "fsui-dialog-open": "fade", "fsui-dialog-close": "fade", default: "none" }} />

  startTransition(() => {
    addTransitionType("fsui-dialog-open");
    setOpen(true);
  });
  ```

  The type names of 5.3 are public API for this, and each component page lists them; the map
  also matches the library's own dispatches (a Close part), which carry the same kinds. A
  consumer's own type name works as well. A change with no transition to put a type in
  (`useDeferredValue`) needs a map with a `default` entry.
- **A map names every part that has it and that the commit reaches** ("Which boundaries a
  commit reaches"), in every commit that carries the type, changed or not, and each named part
  plays the class (above). So a class with motion in a map is for a part with no other part of
  its kind in reach (the items of one Accordion always are), or for `"auto"`.
- **A map is React's, every entry of it.** A typed entry resolves in every commit that carries
  the type. A `default` entry resolves in every other eligible commit on the page, which is
  the cost described above: `{ default: "fade" }` on a mounted part is #242 by explicit choice,
  and the docs say what it costs wherever they show a map. A map without a `default` entry
  resolves React's `"auto"` (the browser's cross-fade) for commits that carry none of its
  types, so **a map ends with `default: "none"`** unless the page-wide cost is wanted.
- A consumer who wants content inside a part to animate puts their own `<ViewTransition>`
  around that content, with a map whose `default` is `"none"`.

Rules:

- `transition` is **static**: toggling it between `undefined` and a value changes the element
  type at the root of the part, so React remounts the part's subtree (DOM and state lost).
  Development warns once when that happens.
- An explicit `transition="none"` **keeps the boundary**, so a consumer who switches between
  `"none"` and a class at runtime does so without a remount, and accepts the mount cost.
- Server rendering is unaffected: whether a part has a boundary is a pure function of props on
  both sides, and a hydrated Popup is never mounted in two steps.
- Any `transition` value, including a type map whose types do not match the commit, makes
  **mounts and reveals** of that part run the page cross-fade (rollbacks and snap-backs that carry
  no `fsui-*` types included), except the client mount of a closed Popup ("Mounts that still
  start a view transition", below, is the list). The consumer docs for `transition` say so and
  show the opt-in page-policy CSS, which is the consumer's choice, never shipped by the library:

  ```css
  /* No page-wide cross-fade for any view transition on this page. */
  ::view-transition-old(root), ::view-transition-new(root) { animation: none; }
  /* or */ :root { view-transition-name: none; }
  /* Firefox: keep clicks on content that is not animating (see "Input during a view transition"). */
  ::view-transition { pointer-events: none; }
  ::view-transition-group(*) { pointer-events: auto; }
  ::view-transition-group(root) { pointer-events: none; }
  ```

**Input during a view transition.** Measured with react-dom 19.3.1 in Chromium 160, Firefox 162
and WebKit 27.2 (`memo/architect/242-notes.md`, `memo/developer/issue-333.md`); the consumer docs
state all four:

1. **An element that is animating takes no pointer input, in every engine, whatever the CSS.**
   An element with a `view-transition-name` is painted as a snapshot for the length of the
   transition and is not hit-tested, nor is anything inside it. A click there lands on the
   pseudo-element (target `<html>`). With a bare `::view-transition { pointer-events: none }` it
   lands on **whatever lies behind the element**, in every engine: a click on an animating popup
   activates a button under it. So that rule never goes without the two
   `::view-transition-group()` rules above, which keep the snapshot of a named element in the way.
   A press on an animating **popup** ends the transition and leaves the popup open (3.9.19). This holds for a boundary React animates and for **any
   element the consumer named in CSS** (`.main { view-transition-name: main }`): the browser
   captures a CSS-named element in every view transition on the page, React's included, so the
   whole region cross-fades and ignores clicks and drags each time.
2. **Content that is not animating** is clickable while the root is not captured: React shrinks
   `::view-transition` to 0 by 0 when nothing but named boundaries animates. The root is captured,
   and the overlay covers the viewport, when a boundary changes the layout around it (an
   accordion panel that grows in the page's flow) and in every transition that the app starts
   itself. Then a click anywhere is **lost, not delayed**. In Firefox the three `pointer-events`
   rules above restore it; Chromium and WebKit do not hit-test a captured root, so there they
   change nothing.
3. **Every event that arrives while a view transition is being prepared is dropped, clicks
   included.** react-dom switches its event system off in the before-mutation phase of the
   commit and switches it back on in the view transition's update callback (`_enabled` in
   react-dom 19.3.1), which the browser calls 2 to 15 ms after `startViewTransition()`,
   about one frame. A trusted event the browser delivers in that window reaches its target
   and bubbles through the document, but React calls no handler for it: no `onClick`, no
   `onChange`, no `onKeyDown`, and none of the library's handlers, which are React's. It is
   not replayed. Two cases:
   - a click is lost. Firefox delivers clicks in the window often (5 to 16% of the tries
     in the #245 probe, where a click followed a Suspense reveal that started a view
     transition); Chromium delivered none in 40 tries;
   - a keystroke is lost in a controlled text input, in Chromium and Firefox: the `input`
     event changes the DOM value, `onChange` is not called, and the commit writes the stale
     `value` back.

   Nothing in CSS or in the library prevents it, and it does not depend on what animates:
   a view transition in which nothing is visible has the same window. What helps is not
   starting one while the user acts.
4. While a view transition runs, every later transition commit waits for it.

So the only real mitigation is fewer and shorter view transitions: the string form above for
the library's parts, the two-step mount of a closed Popup (below), type maps with
`default: "none"` on the consumer's own boundaries, no CSS `view-transition-name` on a region
that holds controls, short animations. What should be reported to React is drafted in
`memo/architect/242-upstream-report.md` (#246; item 3 there gets the click case).

**A closed Popup mounts in two steps (#257).** A `<ViewTransition>` that is placed in a
transition or retry commit starts a view transition whatever its classes say (above), and a
closed popup is placed whenever the content around it is: a row's AlertDialog with the
table a Suspense boundary reveals, a Popover on a page a navigation mounts. Nothing visible
enters, the page still runs a view transition, and item 3 above applies to the click that
follows. So the Popup stays out of that commit:

| | |
| --- | --- |
| Parts | `Dialog.Popup`, `AlertDialog.Popup`, `Drawer.Popup`, `Popover.Popup`, `HoverCard.Popup`, `Menu.Popup` (a submenu's included), `Combobox.Popup`, `MultiSelect.Popup` |
| When | library mode, `transition !== undefined` (`"none"` included), the Root closed in the Popup's first render (deferred and optimistic `open` both `false`), and the mount is client-created (`useHydratedMount()` is `false`). `keepMounted` makes no difference |
| Step one: the mount commit | the Popup renders **nothing**: no element, no boundary, no children. Its hooks run |
| Step two | the Popup's mount layout effect sets a state of its own; React renders it in the sync lane right after the commit, before the browser paints (after the update callback, when the mount commit ran a view transition of its own). From that render on the Popup renders what it always does, the element inside its boundary (and the `keepMounted` content in its hidden `<Activity>`), and never goes back |

Why it costs nothing: react-dom starts a view transition only for a commit whose lanes are
all transition, retry or idle lanes. The second commit is a sync-lane commit, so the boundary
placed in it is not tracked. Measured in Chromium and Firefox
(`memo/architect/probes-257/`): the mount of a closed Dialog, Popover or Menu with
`transition="fade"` in a transition, in the first reveal of a Suspense boundary and in a
navigation transition that suspends called `document.startViewTransition` once before and
zero times with the two steps; the first open and close after it ran one view transition
each, with the same types and the same animating pseudo-elements as the second.

What it leaves as it was:

- **The element is created once.** There is no remount, at the first open or later: the
  boundary is there before anything can open the popup, so every open is an `update` of a
  mounted boundary, on every path of 3.9 (a Trigger, a key, a foreign invoker, an interest
  invoker, a controlled parent's urgent write or own transition). Nothing in this section,
  5.3 or 3.9 changes for a mounted Popup.
- **Open at mount** (`defaultOpen`, a controlled `open={true}`): one step, as before. The
  mount is the popup's `enter` and animates with the string.
- **Hydration**: one step. Hydration places nothing and starts no view transition, the
  server HTML has the element, and a click before hydration can have opened it (3.9.12).
- **JS-free mode**, and a Popup without `transition`: no boundary, one step.

What a consumer can observe, and the docs of `transition` on each of these Popups say it:

- **The Popup's `ref` is empty during the mount commit.** A layout effect or a mount effect
  (`useEffect(…, [])`) of the component that renders the Popup reads `ref.current === null`
  there; the element is attached in the commit that follows, before paint. A callback ref
  is called with the element then, once it exists (in development StrictMode React attaches,
  detaches and attaches it again, as for any mount). Code that needs the element reads the ref when it uses it (an
  event handler), or is a callback ref. The same holds for `document.getElementById` with
  the popup's id.
- A Popup that mounts inside a hidden `<Activity>` (a `keepMounted` panel, an outer popup's
  kept content) does step two when the `<Activity>` is revealed: layout effects do not run
  while hidden. Its ref is empty while hidden in any case.

For implementers: a part or a development check that looks for the Popup at mount (the
Trigger's "no Popup is rendered for this Root" check, `Menu.ContextTrigger`'s) must count a
Popup in step one as rendered; the Popup counts itself in the Root (`popupsInStepOne`) from
its first commit, in an insertion effect, which runs before every ref and layout effect of
that commit, not from its element's ref. Step one ends early when an open is asked for: the
Popup renders its element in the first render in which the Root's optimistic or deferred
`open` is `true`. That can only happen when the mount commit itself ran a view transition
(a consumer's boundary entering with the page): React holds the sync render until that
view transition's update callback has returned, about a frame (measured: 2 to 7 ms), and a
Trigger click can land in between; or under a hidden `<Activity>`, where step two waits for
the reveal and a controlled `open` can change meanwhile. Otherwise no event runs between the
two commits. Outside a hidden `<Activity>` the render-time switch is defensive: the click's
own flush renders the pending step-two update in the same batch as the open, so measured, step
one always ends through the state update (the hidden-`<Activity>` jsdom row is what needs the
switch). A right-click on a `Menu.ContextTrigger` in a step-one window (the frame above, or a
Popup under a hidden `<Activity>` until the reveal) finds no element to capture the pointer
on: the browser's menu shows, without the "no mounted Menu.Popup" warning.

An effect that reads the popup element (through `popupRef`, `getElementById`, or a ref the
Popup was given) must not have dependencies that stay equal from step one to step two: its run
in step one sees no element and it would never run again. Run it on every commit and follow the
element (`useShownDescriptionWarning`, `internal/use-name-warning.ts`), key it on the element
(Dialog.Popup's `dialog` state), or work in a callback ref.

Not in the rule, because the boundary is already shielded at mount by a DOM element of the
component that mounts with it (the Root's element, the Item's `<li>`):
`NavigationMenu.Popup`, `Tabs.Panel`, `Accordion.Item` and `Panel`, `Collapsible.Panel`.
Not in the rule, because the part is visible when it mounts and `enter` animates that mount
with the consumer's class: `Collapsible.Root`, `Button`.

Options not taken are in `design/CHANGELOG.md` (#257): leaving the boundary out until the
first open replaces the popup's element during the gesture that opens it.

**Mounts that still start a view transition.** With any `transition` value, in a commit
whose lanes are all transition, retry or idle lanes, when no DOM element that mounts or is
revealed with the part lies between it and the top of the inserted or revealed subtree:

| Mount or reveal | Why it is not avoided |
| --- | --- |
| A Popup that is open when it mounts | the mount is its `enter` |
| A mounted Popup, closed or open, that a `<Suspense>` boundary hides behind its fallback and reveals again, or that an `<Activity>` hides and reveals again | the boundary exists by then, and react-dom tracks a reveal like a placement. Avoided by a DOM element around the popup inside the boundary, or by not showing the fallback again (a transition keeps the old content) |
| A hydrated Popup in the same reveals | the same (its first reveal is hydration, which starts none) |
| `Tabs.Panel` with `keepMounted` `false` or `true` on a switch, `Accordion.Item` inserted into a mounted Accordion | the mount or reveal is the animation asked for |
| `Collapsible.Root`, `Button` placed by a transition or a reveal | the part is visible when it mounts; `enter` animates it |
| A mounted Popup whose `transition` changes from `undefined` to a value inside a transition | the boundary is new and the element remounts (the prop is static, development warns) |
| A consumer's own `<ViewTransition>` | React's rule |

Each of them has the event window of item 3.

**Parts without a `transition` prop.** "Every animatable part has `transition`" means every part
whose mount, unmount or **committed** library state changes what it shows. Four kinds of part
have none and animate in CSS instead:

1. **Browser-owned visibility** (3.5: Tooltip's `Popup`, the Accordion's `<details>` in static
   mode, which ignores the prop with a dev warning): the open/close happens outside any React
   transition; `@starting-style` and `transition-behavior: allow-discrete`.
2. **A part whose rendered state is all optimistic.** Nothing in it mounts from library
   state, and the flip lands in a sync render, so the settle commit shows nothing a boundary
   could animate. This is one rule, for value controls and triggers alike: the triggers of a
   content region (`Tabs.Tab`, `Accordion.Trigger`, `Collapsible.Trigger`; the Panel next to
   them, and the `<details>` of `Accordion.Item` and `Collapsible.Root`, render committed
   state and have the prop); the checkables (`Toggle`,
   `Checkbox`, `Switch`, `RadioGroup.Item`, `CheckboxGroup.Item` and `Parent`,
   `ToggleGroup.Item`); Menu's items (their `aria-checked` lands in a sync render); every Select
   part (the picker is a UA pseudo-element, `<selectedcontent>` is written by the browser);
   the options of a listbox (`Combobox.Option`, `MultiSelect.Option`); every Slider,
   NumberField, TextField and OTPField part (the value is urgent or optimistic; a Slider's
   rollback animates with a CSS transition on a registered custom property). Such a component
   still **emits its transition types** (5.3), so a consumer who wants the settle of one to
   animate something wraps that content in their own `<ViewTransition>` keyed on the type.
3. **Every commit on the urgent lane by design** (Toast, 2.6; Field and Form, whose state is an
   urgent mirror of browser-owned validity and whose own commits display nothing; Avatar, whose
   status is an urgent mirror of its image's load state): react-dom
   never starts a view transition for an urgent commit, so a boundary could animate nothing and
   would still pay the page cross-fade when the part mounted inside another component's
   transition commit. CSS: `@starting-style`, `data-ending`; `Field.Error` enters with
   `@starting-style`.
4. **A consumer-owned value with no library state or dispatch** (Progress, Meter): its changes
   arrive in the consumer's lane (usually urgent, 2.6) and animate through a CSS transition on
   a registered custom property.

`Button` keeps `transition`: it renders no optimistic state at all. Its only state is
`pending`, which is the transition's own, and content keyed on it changes in the commit that
ends the action. A part without the prop renders no boundary, so the prop costs nothing for
consumers who do not set it.

**Top-layer parts: the boundary wraps the top-layer element itself, never only its children**
(the `vt-popover` probe in `docs/research/popover-menu.md`). A boundary inside a `[popover]` or
`<dialog>` has no box while the element is `display: none`, so it gets no enter; wrapping the
element captures the popup's own box on a library-driven open and close, in all three engines
(`Dialog.Popup` wraps the `<dialog>`, `Popover.Popup` and `Menu.Popup` the `[popover]`
element). The rule matters only for opens and closes the library performs in a layout effect of
a transition commit. A dismissal (Escape, light dismiss) is a fact whose commit is **urgent**:
it starts no view transition, with or without `transition`, carries no `fsui-<component>-close`
type (3.9.8) and animates with CSS.

**The CSS transition cut.** A CSS transition on a popup next to `transition` needs no consumer
rule. When a Popup (Dialog, Popover, Menu, Combobox) has `transition` and
`html:active-view-transition` matches at the moment of the library's **own** `showPopover()` /
`hidePopover()` / `showModal()` / `show()` / `close()`, the library runs that call with the
popup's CSS transitions cut (`withCssTransitionCut` in `internal/overlay/css-transition-cut.ts`, whose
comment holds the steps), so only the view transition animates the show or hide. Without the
cut Chromium paints a double image on close and every engine runs the `@starting-style` enter
under the view transition's enter. What a consumer can rely on:

- **Dismissals (facts, 3.9) never go through it**: their CSS exit is the only thing that
  animates them, and an unrelated page view transition does not cut that fade.
- It is gated on the active view transition, not on the prop alone: a library close React
  batched into a non-transition commit keeps its CSS exit as the fallback.
- Every write goes through CSSOM, never the `style` attribute, so a CSP without
  `'unsafe-inline'` for styles does not block it; a `transition` a listener wrote during the
  call is kept.
- Only CSS transitions are cut: a `@keyframes` exit still runs during a library close and
  double-images in Chromium. The `::backdrop` is not cut (its enter fade runs on open).
- Trade-offs: an inline style on the consumer's element for the length of one synchronous call
  (a `MutationObserver` on `style` sees it; a functional write, not shipped CSS, section 12);
  one forced style recalculation per such call; no opt-out (a CSS transition and a view
  transition cannot run together on one popup's library show / hide).
- A nested popup that is **not** a DOM descendant of its parent keeps fading in Chromium when
  the parent's library close takes it down. No library composition produces that layout; a
  consumer rule `html:active-view-transition .popup { transition: none }` covers whoever
  builds one.

**The optimistic commit does not animate.** Library state changes are transitions, so the
commit that ends the action and any rollback animate through the boundary with no extra code.
The optimistic flip is a sync-lane render, and react-dom starts a view transition only when
every committed lane is a transition, retry or idle lane (`design/components/toggle.md` 7.2).
Per kind of part:

| Part renders | Animate with | Why |
| --- | --- | --- |
| Optimistic state (a checkable, `Tabs.Tab`, `Accordion.Trigger`, `Collapsible.Trigger`, `Tabs.Indicator`): no `transition` prop | CSS `transition` on the data attribute or on the anchored insets (`[data-pressed]`, `[data-selected]`, `position-anchor` following the optimistic tab) | The flip lands in a sync-lane commit; `<ViewTransition>` never fires for it, on click or on rollback. |
| Committed state (`Tabs.Panel`, `Accordion.Panel`, a library-driven `Popup`) | `transition` prop | The change lands in the transition-lane commit that settles the action, which carries the part's types. Mount-prone parts (a Panel with `keepMounted={false}` or `true`) pay the page cross-fade on every mount or reveal once `transition` is set; with `"until-found"` only updates happen. A boundary that mounts *under a new DOM element* is shielded: Dialog's children mount under the `<dialog>` element on a plain open, so a plain open starts no view transition even with `transition` set. A closed Popup that mounts with outer content, or with a Root a transition inserts, starts none either (5.1, "A closed Popup mounts in two steps"); one that is open at its mount pays. |
| `pending` leaving (Button), content the parent changes in the same commit as the library's dispatch | `transition` prop | Same commit as above. |
| A controlled change from the parent's own transition that is an `update` of the part (5.1: not one that mounts or reveals it), a snap-back, content that changes inside the part in a commit of its own | a map keyed on the public kind plus `addTransitionType` with it in the parent's transition; or a map with a `default` entry; or the consumer's own `<ViewTransition>` inside the part | The commit carries no `fsui-*` types (section 5.3), so a string resolves `"none"` and starts nothing. |
| Any part with `transition` absent | nothing (no boundary rendered) | Baseline timing; a switch or open calls no `startViewTransition`. |

`Tabs.Indicator` therefore follows optimistic selection, renders no `<ViewTransition>` and has no
`transition` prop: it is positioned by CSS Anchor Positioning on the optimistic tab and slides via
a plain CSS `transition` on the anchored insets (moves on click, snaps back on rejection). Any
part that keys a `<ViewTransition>` on optimistic state is a bug, not a style choice.

**Deferred renders.** An update from `useDeferredValue` is eligible for a view transition like
a transition is (React rule), and so is a Suspense retry. Of its own neither carries a type,
so a part with a string `transition` does not answer one: Combobox's results re-rendering
inside an open `Combobox.Popup` start nothing. A map with a class on `default`, and a
consumer's own boundary, do answer them.

**The urgent path animates through its deferred commit.** A dispatch on the urgent path (2.3)
makes two commits: the urgent one, which changes the trigger parts and never runs a view
transition (as the optimistic flip never does), and the deferred one, which changes the
content regions and is eligible. So that a string `transition` and the public kinds answer it
exactly as on the awaited path, the dispatch **puts its types on that deferred commit**: the
types of 5.3 and the instance type. The observable rule is the same on both paths: one view
transition per dispatch that changes what a part with `transition` shows, carrying the
dispatch's types, also while an unrelated action is pending; none for a part without
`transition`. Mechanism (`internal-hooks.md` 3.4): `addTransitionType` needs a transition, so
the dispatch starts a companion transition in the same event that adds the types and makes
one state update of no visible effect. It is started whenever there are types to add: it starts
no view transition of its own, idle or held, with a consumer's boundary nearby or not (CHANGELOG
#206 spike S2). Measured in Chromium and Firefox, idle and with an action pending: the deferred
commit ran one view transition with the types. The types are queued again for later commits
while the action is pending, the commit that ends it included; a string `transition` does not
answer them ("The string is live for one commit", above). Two dispatches less than a frame apart may share one commit and its types, on
the awaited path as on this one: React queues types per root.

### 5.2 Consumer API: the `transition` prop

One prop, `transition`, with exactly the type of React's `default` prop on `<ViewTransition>`:
`"auto"`, `"none"`, a View Transition Class string, or a map from transition type to class. A
map is forwarded as `default`, so React's documented resolution rules apply unchanged. A string
is the short form of a map keyed on the instance's own dispatch, plus the part's own enter and
exit (5.1, "The string is a type map"): it animates what the library dispatched for **that
instance**, not every update on the page and not every part of its kind. No map a consumer
can write is equal to it; the nearest one answers every Tabs switch whose commit reaches the
Panel (5.1: a Tabs nested inside this Panel, for one):

```tsx
<Tabs.Panel value="billing" transition="fade" />                                    // this Tabs
<Tabs.Panel value="billing" transition={{ "fsui-tabs": "fade", default: "none" }} /> // any Tabs switch that reaches it

<Tabs.Panel
  value="billing"
  transition={{ "fsui-tabs-next": "slide-left", "fsui-tabs-prev": "slide-right", default: "none" }}
/>
```

```css
::view-transition-old(.slide-left) { animation: 160ms ease-in both slide-out-left; }
::view-transition-new(.slide-left) { animation: 160ms ease-out both slide-in-right; }
```

Per-trigger props (`enter`, `exit`, `update`, `share`) and `name` are not exposed in v0; a single
class already distinguishes old/new in CSS. No initial component needs shared-element
transitions (the Indicator moves with CSS, above). A future `viewTransition` prop could pass the
full props object through; it is not designed now.

### 5.3 Library-emitted transition types

Each dispatch adds `fsui-<component>` and, when the change has a direction or kind,
`fsui-<component>-<change>`.

**A type can come back.** While an async action is pending, React queues the types added
meanwhile again for later commits, the one that ends the action included (5.1, "The string is
live for one commit"). A string `transition` is protected from that; a type map and a
consumer's own `<ViewTransition>` keyed on one of these types are not, and may answer that
later commit too when it reaches them. A map that must animate one instance's change only is
what the string form is for.

**One change name per meaning.** The kind is derived from the name of the state that changed,
never from a synonym:

| State or event | Kinds | Used by |
| --- | --- | --- |
| `open` | `open` / `close` | every open state: the overlays, Collapsible, and Accordion (per item: `open` when `details.added` is non-empty, `close` when `details.removed` is) |
| `checked` | `check` / `uncheck` | Checkbox, Switch, CheckboxGroup, `Menu.CheckboxItem` |
| `pressed` | `press` / `release` | Toggle, ToggleGroup |
| a selection among options (`value`) | `select` / `deselect` | where the component has another dispatch to tell it from, or the value is a set: `Menu.RadioGroup`, Combobox, MultiSelect. A component whose only dispatch is a single selection has no kind (RadioGroup, Select) |
| a position among siblings | `next` / `prev` | Tabs |
| the step and the commit of a continuous or text control | `change` / `commit` | Slider, NumberField; TextField (commit only) |
| a pure trigger named after its event | the event | `complete` (OTPField) |

A set-valued dispatch carries one kind per non-empty side of its diff (`details.added`,
`details.removed`), so a reset or an exclusive switch may carry both.

Every component has a row:

| Component | Types |
| --- | --- |
| Button | `fsui-button` (each run of `action`; a Button without `action` emits none). No kind: a pure trigger has no state to name |
| Toggle | `fsui-toggle`, `fsui-toggle-press`, `fsui-toggle-release` |
| ToggleGroup | `fsui-toggle-group`, `fsui-toggle-group-press` (when `details.added` is non-empty), `fsui-toggle-group-release` (when `details.removed` is non-empty; an exclusive switch carries both) |
| Toolbar | none (no state) |
| Separator | none (no state) |
| Tabs | `fsui-tabs`, `fsui-tabs-next`, `fsui-tabs-prev` (by DOM order of the target tab relative to the committed tab) |
| Accordion | `fsui-accordion`, `fsui-accordion-open` (when `details.added` is non-empty), `fsui-accordion-close` (when `details.removed` is non-empty; an exclusive switch carries both) |
| Collapsible | `fsui-collapsible`, `fsui-collapsible-open`, `fsui-collapsible-close` |
| Switch | `fsui-switch`, `fsui-switch-check`, `fsui-switch-uncheck` |
| Checkbox | `fsui-checkbox`, `fsui-checkbox-check`, `fsui-checkbox-uncheck` |
| CheckboxGroup | `fsui-checkbox-group`, `fsui-checkbox-group-check` (when `details.added` is non-empty), `fsui-checkbox-group-uncheck` (when `details.removed` is non-empty; a reset may carry both) |
| RadioGroup | `fsui-radio-group` (no kind) |
| Select | `fsui-select` (no kind) |
| Combobox | `fsui-combobox`, `fsui-combobox-open`, `fsui-combobox-close` (Root open state); `fsui-combobox-select` (every value dispatch; in multiple mode only when `details.added` is non-empty) and, in multiple mode, `fsui-combobox-deselect` (when `details.removed` is non-empty) |
| MultiSelect | `fsui-multi-select`, `fsui-multi-select-open`, `fsui-multi-select-close` (Root open state); `fsui-multi-select-select` (a value dispatch whose `details.added` is non-empty), `fsui-multi-select-deselect` (`details.removed` non-empty; a reset may carry both) |
| Listbox | `fsui-listbox`; `fsui-listbox-select` (a value dispatch that selects: every single-mode dispatch, and in multiple mode one whose `details.added` is non-empty), `fsui-listbox-deselect` (multiple mode: `details.removed` non-empty; a range or a reset may carry both) |
| TagGroup | `fsui-tag-group`, `fsui-tag-group-remove` (every `removeAction` dispatch) |
| Tree | `fsui-tree`; `fsui-tree-open` / `fsui-tree-close` (an open dispatch whose `details.added` / `details.removed` is non-empty; `*` and a rollback may carry several values); `fsui-tree-select` / `fsui-tree-deselect` (a value dispatch, as Listbox) |
| Grid | `fsui-grid`; `fsui-grid-sort` with `fsui-grid-sort-ascending` / `fsui-grid-sort-descending` (a sort dispatch); `fsui-grid-select` / `fsui-grid-deselect` (a value dispatch, as Listbox) |
| Calendar | `fsui-calendar` (a pick: no kind, the value is one day); `fsui-calendar-next` / `fsui-calendar-prev` (the shown month, by the direction of the change) |
| Slider | `fsui-slider`, `fsui-slider-change` (each step), `fsui-slider-commit` (each gesture's commit) |
| NumberField | `fsui-number-field`, `fsui-number-field-change` (each step), `fsui-number-field-commit` (each gesture's commit) |
| DateField | `fsui-date-field` (a typed day: no kind) |
| DatePicker | `fsui-date-picker` (a day, typed or picked: no kind), `fsui-date-picker-open`, `fsui-date-picker-close` (Root open state); the month of its Calendar: `fsui-calendar-next` / `-prev` |
| TextField | `fsui-text-field`, `fsui-text-field-commit` (each `valueCommitAction` run) |
| OTPField | `fsui-otp-field`, `fsui-otp-field-complete` (each `completeAction` run) |
| Field, Form | none (an urgent validity mirror and a form whose own commits display nothing, section 5.1) |
| Dialog | `fsui-dialog`, `fsui-dialog-open`, `fsui-dialog-close` |
| AlertDialog | Dialog's: `fsui-dialog`, `fsui-dialog-open`, `fsui-dialog-close` (no types of its own, so one stylesheet styles both; `alert-dialog.md` 8) |
| Drawer | `fsui-drawer`, `fsui-drawer-open`, `fsui-drawer-close` (its own, not Dialog's: a drawer slides where a dialog fades; a swipe is a fact and carries none; `drawer.md` decision 14) |
| Popover | `fsui-popover`, `fsui-popover-open`, `fsui-popover-close` |
| HoverCard | `fsui-hover-card`, `fsui-hover-card-open`, `fsui-hover-card-close` (the close is only the cancel of a pending open; every close of a shown card is a fact) |
| Tooltip | none (browser-owned open state, no dispatch, section 5.1) |
| Menu | `fsui-menu`, `fsui-menu-open`, `fsui-menu-close` (Root); `fsui-menu-check` / `fsui-menu-uncheck` (CheckboxItem); `fsui-menu-select` (RadioGroup) |
| Menubar | none of its own (each menu emits Menu's) |
| NavigationMenu | `fsui-navigation-menu`, `fsui-navigation-menu-open`, `fsui-navigation-menu-close` (per `Item`, library mode: the Trigger and a followed Link; dismissals, the focus-leave close of a shown panel included, are facts and carry none) |
| Toast | none (every commit is urgent, section 5.1) |
| Progress, Meter | none (a consumer-owned value in the consumer's lane, section 5.1) |
| Avatar | none (the status is an urgent mirror, 2.6; a consumer `<ViewTransition>` around it gets react-dom's commit wait for the image, `design/components/avatar.md` 5) |

A component that emits types and has no `transition` prop on any part (the all-optimistic
parts of 5.1) emits them for consumers' own boundaries.

Hyphens only: types are also exposed as `:active-view-transition-type(fsui-tabs-next)` and a
colon would need escaping there. Consumers' own `addTransitionType` calls in the action's sync
prefix are collected into the same transition.

Types are attached only to the commit that ends a dispatch: the transition commit of the
awaited path, the deferred commit of the urgent path (5.1). An overlay's dismissal is a fact, not a dispatch, and carries none. A controlled snap-back (the
parent did not adopt the value) and a boundary swap after a rejection carry **no** `fsui-*` types,
so neither animates with a string `transition` (5.1). A controlled parent that changes the
state in its own transition passes a map keyed on the kind and adds the type itself
(`addTransitionType("fsui-dialog-open")`); the type names in this section are public API. The
instance type of 5.1 is added by the same dispatches and is not. (A rejection or a veto leaves committed state as it
was, so a part that renders committed state has nothing to animate then.) Overlapping dispatches contribute all of their types to the single
commit that ends them.

### 5.4 Reduced motion

The library ships no animation by default, so there is nothing to disable. Any CSS preset the
library ships later (`@funstack/ui/transitions.css`) must include:

```css
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}
```

Every `transition` example in the docs carries this block. No JS-level `matchMedia` check in v0.

### 5.5 Rules for implementers

- Never call `document.startViewTransition`.
- **Never make React skip a view transition.** A `flushSync` while React's view transition is
  still preparing (from its `startViewTransition` call until `ready`) makes React skip it and warn,
  and that `flushSync` can come from any part of the page, not only from a part inside the
  boundary (#227). So:
  - A write that must land before the next paint from a native callback (an observer, a native
    listener, a task after an event) does not use `flushSync`. Either it is state read through
    `useSyncLaneState` (`internal/use-sync-lane-state.ts`): React renders it in the sync lane, in
    the microtask after the callback, and holds it while a view transition's commit is pending,
    or it goes through `flushSyncOutsideViewTransition` (`internal/flush-sync.ts`), which is a
    plain call while `document.activeViewTransition` is set. The users are the placement observer
    (`placement.md` 13.2, "Write") and the Field's deferred edit writes (`field-form.md` 2.4).
  - The one plain `flushSync` is a closed Combobox's Enter (`combobox.md` 5.3, 15.8): the form
    submission the key starts reads the DOM in the same task, so the committed value outranks an
    animation. It can only meet a preparing transition if one started in the frame before the
    key.
  - Any other `flushSync` needs a line here.
- Render the boundary conditionally on `transition !== undefined` (5.1); never render
  `<ViewTransition default="none">` as a fallback, and never wrap a part that mounts in a
  transition commit in a boundary the consumer did not ask for.
- **Never pass a consumer's string as `default` or `update`** (5.1, "The string is a type map",
  #242). Every boundary goes through `useTransitionBoundary` with the owner's instance type; a
  part that takes `transition` has a row in the 5.1 table. The instance type is added wherever
  the dispatch's public types are, by the same code path, and only by the dispatch the table
  names. The map built from a string is memoised.
- A type added only in the sync prefix of an action that schedules no transition update is
  lost (react-dom queues types on a root with a pending transition lane): a pure trigger that
  needs its type in the commit that ends the action adds it again after the action resolved,
  in a `startTransition` of its own (Button).
- A new part with `transition` gets the browser row of `testing.md` 10.1 that counts
  `startViewTransition` calls for an unrelated transition while the part is mounted.
- **A part whose boundary is the top of its output and which shows nothing when it mounts**
  (a closed overlay Popup) mounts in two steps (5.1, #257): nothing in the mount commit, the
  element and the boundary in the sync commit its mount layout effect schedules. Never
  insert or remove a boundary around a mounted element instead: that replaces the element.
  The two steps live in `internal/overlay/overlay-popup.tsx`, next to `renderOverlayContent`,
  not in `useTransitionBoundary`, whose callers always have an element.
- `<ViewTransition>` renders no DOM and is safe in server-rendered trees; hydration is not a
  transition, so there is no enter animation on first paint. Streamed Suspense reveals inside a
  boundary may animate; this is unverified and not documented as a feature until a demo confirms it.
- `<Activity>` (for `keepMounted` panels) must change mode inside the library's transition so that
  nested boundaries get enter/exit.
- **Kept content is shown again at once, also while an action inside is pending.** React does not
  do that by itself (`components/tabs.md` 5.7 has the mechanism): the reveal waits for the action. So every library action, when it
  starts, calls the hold of the parts around it that keep content (`RevealHoldContext`), and each makes a transition update
  outside its `<Activity>`. The overlays' Popups and `Tree.Group` do it in `KeptContent` (`internal/action/kept-content.tsx`), Tabs in
  its Root. A part without `keepMounted` does nothing; the cost is one render of the
  part that keeps content for each action, with no DOM change. **For an action of the app's own** (`useTransition`, a plain
  `<form action>`), and for the `formAction` of a Button or of a submit button in a `Form.Root`, which React runs itself, no hold is called; the update is made in the event of the library's close: the dispatch of a part
  runs the Root's transition anyway, and a fact (Escape, a light dismiss) calls the hold of the kept content (`holdKept`). Not in an effect at
  the hide: an effect that starts a transition can leave React stuck in a test that uses `act` without `await`.
  **The limit**: with an action of the app's own pending, the open waits for it after a close by a controlled parent, which
  the library hears only in the commit, and when that action started while the content was hidden.
  **A controlled overlay that a part opens or closes** waits for the app's pending action in any case: the parent sets
  `open` in the transition of the dispatch, and React commits that together with the pending action (2.3 item 5).
  The update is on the kept content so that a part without `keepMounted` does nothing; on the Root it works as well.

---

## 6. Suspense stance

- **Consumers own Suspense boundaries.** The library never wraps `children` in `<Suspense>` and
  has no `fallback` props, with the two exceptions in the last bullets. Boundary placement decides
  where fallbacks appear and whether first-mount state is discarded; that is a layout decision.
- **Suspending children are the normal case**, handled by sections 2 and 3: content regions
  key off the deferred committed state (3.2), and the render that brings new content is a
  transition (the awaited path) or a deferred render (the urgent path, and an urgent write by
  a controlled parent), never a sync render. So the previous content stays and the owner
  and trigger show `data-pending` until the new content is ready.
- **Newly mounted boundaries show their fallback immediately** (React rule). A panel that mounts
  its own `<Suspense>` shows that fallback right away; this is the consumer's choice and the way to
  opt into "show a skeleton instead of waiting".
- **Keying**: when the consumer wants a fresh fallback for a different item rather than a wait,
  they key their boundary (`<Suspense key={tab}>`). Component docs show this.
- **The library's own `use()` calls** (`use(browser())` for client-only sub-parts) require a
  Suspense boundary above the component during SSR; a component that does this says so in its
  design doc.
- **The first library-owned boundary: Toast's guard**. `Toast.Root` wraps its children in a
  `<Suspense>` whose fallback renders nothing visible. The reason is specific and not to be
  generalised: a toast is mounted in an **urgent** commit from outside the consumer's tree, so a
  suspending toast would reveal the fallback of the nearest boundary *above the Viewport* (the
  app shell in the common layout) instead of keeping old content as a transition would. The
  guard gates the toast's timer and announcement. **`fallback` exists only where the library
  owns the boundary** (`Toast.Root fallback`, and `Calendar.Month` below):
  the prop does not move a boundary, it lets the consumer style the one the library already
  has, so the skeleton the guard can see replaces a consumer `<Suspense>` inside the Root, which
  catches first and is invisible to the guard (its reveal is announced, but the timer runs
  under the skeleton). The precedent risk is named so it is not taken by analogy: Dialog,
  Popover, Tabs and every other content region are mounted in a transition or a deferred
  render and keep their old UI
  under `data-pending`, so they own no boundary and get no `fallback` prop; a request for one
  elsewhere is a request to own a boundary, which needs the urgent-mount reason above, or one
  as specific as the next bullet's.
- **The second library-owned boundary: `Calendar.Month`** (`design/components/calendar.md` 3).
  Its reason is also specific: a calendar's days are known without data and hold the focus, so
  the library can draw the right fallback itself (the same days, busy), and keeping the old
  month would leave the focus on a day the user has left. It has a `fallback` prop for the same
  reason Toast has one.

---

## 7. Server/client boundaries and packaging

### 7.1 Per-file directive

`"use client"` goes at the top of **each source file that uses a client-only API** (hooks other
than those React's `react-server` build exports, which are `use`, `useId`, `useCallback`, `useMemo`
and `useDebugValue`, plus `cache` and `cacheSignal` (React 19.3.1 `react.react-server.js`: the list is React's own, so a module whose only hook is `useMemo`, such as
`use-render.tsx`, may drop its directive); `createContext`, `useState`, `useRef`, effects,
`startTransition`, DOM access, event props) and nowhere
else. Files without the directive must not import from files with it, with two exceptions:
`index.ts` files, which only re-export, and the React 19.3 pattern of a directive-free file
*rendering* a context provider imported from a client module (`<TabsContext value={...}>`), which
is allowed because Server Components may render client-created contexts. No initial component
needed the second exception; `Progress.Root` and `Meter.Root` are its first users: a
directive-free Root renders `<ProgressContext value>` imported from its `"use client"` context
module and imports no other client module (the Server render row in 10.1 guards the import graph);
a component that does this says so in its design doc. The exception also covers the one shared
client component through which a directive-free Root with library styles renders its element
(12.1): it is the only way such a Root can follow the provider. The standalone `Separator`
(`separator/separator.tsx`) is the third directive-free component file and needs no exception:
it reads no context and imports no client module. `NavigationMenu.Root` and `NavigationMenu.List`
(`navigation-menu/navigation-menu-root.tsx`, `navigation-menu-list.tsx`) are directive-free the same
way. Pure modules are
directive-free: arithmetic and formatting (`slider/slider-arithmetic.ts`; NumberField's
`number-field-format.ts`, `number-field-arithmetic.ts` and `internal/decimal.ts`), pure
DOM reads, prop builders and listener installers (`internal/overlay/popover-open.ts`, `dom-order.ts`,
`arrow-keys.ts`, `render-element.ts`, `value-set.ts`, `shipped-styles.ts`; `menu/menu-dom.ts`,
`menu-hover.ts`, `menu-gestures.ts`, `menu-outside.ts`, `menu-point.ts`) and the Toast
Viewport's queue, hotkey and timer models (`toast/toast-queue.ts`, `toast-hotkey.ts`,
`toast-timers.ts`); `directives.test.ts` lists them. A context shared
by **several component folders** lives in `internal/` (`internal/form/field-context.ts`, read by the
Field parts, `Form.Root` and `useFieldControl` from every form control's folder; `internal/toolbar-context.ts`, read by
`ToggleGroup.Root`, `Toolbar.Separator` and `Menu.Trigger` to find an enclosing Toolbar;
`internal/menubar-context.ts`, provided by `Menubar` and read by `Menu.Trigger` and `Menu.Popup`); the one-way
rule above is unchanged, and `internal/` stays unexported.

```
src/tabs/
  index.ts          # no directive: assembles the namespace, re-exports types
  tabs-context.ts   # "use client" (createContext)
  tabs-root.tsx     # "use client"
  tabs-tab.tsx      # "use client"
  tabs-panel.tsx    # "use client"
src/accordion/
  index.ts
  accordion-context.ts   # "use client": Item/Trigger/Panel read Root's context
  accordion-root.tsx     # "use client": renders <details>/<summary>; no behaviour JS for the
  ...                    # uncontrolled toggle, but context makes every part a client module
```

A Server Component may render any part: the namespace object is a plain object of client
references. It may pass only serializable props, so **a Server Component cannot pass a plain
function as an action**; it passes a Server Function (`"use server"`) or renders the component
from its own client component. Because `details.event` is virtual (section 2.2), the Server
Function receives `(next, details)` with `event` absent and every serialisable field intact;
no wrapper is needed.

### 7.2 Build: unbundled, directive-preserving

`tsdown` with `unbundle: true` emits one output file per source file and keeps the directive at
the top of each (verified against tsdown 0.23.1; the default bundled build strips it with a
warning). `sideEffects: false` stays.

The configuration is `packages/ui/tsdown.config.ts`: `entry` lists the root `src/index.ts`,
every component's `src/<component>/index.ts`, `src/csp/index.ts`, `src/event-log/index.ts`, the types entry (9.2) and the skill-installer bin
(`src/bin/skill-installer.ts`); `format` is ESM only; `unbundle` and `dts` are on; and
`exports` generates the package's exports map from the entry list (9.2), with the bin excluded
from the map and declared as the package's `bin`.

**Development text never reaches a consumer's production bundle.** The build is unbundled, so
`dist` legitimately keeps every warning string; it is the consumer's bundler that folds them
away, and it can only do so when the text sits behind a `NODE_ENV` test it can evaluate. Every
module that warns declares its own `const isDev = process.env.NODE_ENV !== "production"` and
passes each message as `isDev && "..."` (or `isDev && ((element) => ...)`) to `useDevWarning`,
`useDevAdvice`, `useMountFixed`, `useElementCheck`, `useNameWarning` and `useShownNameWarning`,
which accept `false`; a direct `console.error` or `console.warn` sits inside `if (isDev)`. The hooks themselves are exported as `isDev ? hook :
noop`, so a production render runs no warning hook at all. A dev check fires **once per
instance** (`useDevWarning`: the first time its condition holds; the element and name checks:
the first failing check). `src/__tests__/production-bundle.test.ts` bundles `src/index.ts` as a
consumer would (`NODE_ENV` `"production"`, minified) and fails on any string from those call
sites that survives, naming the file and the text; it also reads the declarations those call sites
name in the same file (module-level functions and constants, and functions declared inside a
component), so a message-building helper is passed as `isDev ? helper : undefined`. A helper
imported from another module is not followed; keep message helpers in the file that warns. A message starts with the public name of
the part that warns and a colon (`Tooltip.Trigger: the trigger is not focusable; ...`), or the
name of the function that warns (`toast(): ...`, `toast.update: ...`).

### 7.3 JS-free primitives

"JS-free" is a statement about **behaviour**, not about module boundaries: no JavaScript runs for
the interaction, and the markup is complete and functional before and without hydration. It
never means "no client bundle", and the docs must not promise that either. Whether a part's
source file carries `"use client"` is a separate, per-component fact recorded in the
component's design doc; the Directive test row (10.1) asserts whatever that doc says.

The two are separate because of a Flight constraint: a Server Component cannot read context,
and the parts of a compound component need context to find their Root. So every part of
Accordion is a client module even though the uncontrolled accordion toggles with no behaviour
JS:

```tsx
// app/faq.tsx — a Server Component. Renders client parts; the toggle works before hydration.
import { Accordion } from "@funstack/ui/accordion";

export function Faq({ items }) {
  return (
    <Accordion.Root exclusive>
      {items.map((item) => (
        <Accordion.Item key={item.id} value={item.id}>
          <Accordion.Trigger>{item.question}</Accordion.Trigger>
          <Accordion.Panel>{item.answer}</Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
```

The consumer gets `<details>` / `<summary>` markup in the HTML, native open/close, find-in-page
reveal and exclusive groups via `name` with no hydration required; the part code is in the
client bundle and hydrates to add the action props, controlled mode and animation.

**There is no second, directive-free anatomy** (option A of `docs/research/zero-js-variants.md`
5; that note holds the bundle measurements, which are binding). Per component:

- **Form controls** (Switch, Checkbox, RadioGroup, Slider, NumberField, Select): the JS-free
  form control from a Server Component is the **native element** (`<input type="checkbox"
  role="switch">`, same-`name` radios in a `<fieldset>`, `<input type="range">`,
  `<input type="number">`, a real `<select>`), shown as a **recipe on each component's docs
  page**, not a part: a directive-free part would add nothing over the element and would lose
  Field integration, the action and the optimistic attributes.
- **Tooltip**: not viable natively (`interestfor` exists only in Chromium, so a directive-free
  Tooltip would show nothing in two of three engines). Every part is a client module; "zero-JS"
  in `design/components/tooltip.md` 2.4 and 14 means the native path runs no behaviour JS.
- **Popover**: viable in principle (the Trigger is a `popoverTarget` invoker with no
  `aria-expanded` to keep current, `docs/research/invoker-aria-expanded.md`), but the parts
  stay client modules for Accordion's reasons (context for ids and the mode; nested focus
  return and `initialFocus` after hydration). Not scheduled.
- **Accordion**: the one real candidate. **Option B, `@funstack/ui/accordion/native`** (Root
  `div`, Item `details` with a required `name`, Trigger `summary`, Panel `div`; usable from
  Server and Client Components, function props allowed) is a **ready plan, not scheduled**;
  revisit if an RSC host learns to skip the runtime for pages with no client references, or if
  users ask.
- **Collapsible**: as Accordion. All three parts are client modules (the Trigger and Panel read
  the Root's context); JS-free mode (none of `open`, `defaultOpen`, `openChangeAction`) runs no
  behaviour JS and works before and without hydration (`design/components/collapsible.md` 2.1).
- **Progress / Meter**: the Root is already directive-free (below); a variant is not worth a
  second surface.

Library-wide, from the same research:

- A `React.cache()`-scoped mutable "server context" is unsafe (an async child resumes after a
  sibling Root overwrote the value) and is rejected as a way for a Root to pass data to its
  parts.
- Passing an action prop to a part from a Server Component is a type error unless the action is
  a Server Function (2.2).
- **Host requirement for server `useId`.** A server `useId` restarts for each Flight render, so
  a host that renders more than one Flight payload into one document must give each payload its
  own `identifierPrefix`, or ids collide across payloads and `aria-labelledby` breaks (client
  `useId` is unaffected). `@funstack/static` does from 1.3.4 (required for a server-rendered
  Progress / Meter Root inside `defer()`); any other RSC host with multi-payload pages has the
  same requirement and the library cannot detect it. The library adds no id override for this
  (`id` stays an owned key of `Progress.Label` / `Meter.Label`; nothing in the library parses
  ids), and the one-line host note lives on the Server Components docs page, not on each
  component.

**A Root that is itself a Server Component** (Progress, Meter): `Progress.Root` / `Meter.Root`
are directive-free (only `useId`, arithmetic and `Intl`), render the client-created context
provider (7.1), and their parts are client modules that read it. "JS-free" and "a Server
Component" coincide at the Root, so function props (`getAriaValueText`, `children(state)`,
`render`) may be passed from a Server Component and run on the server.

**A closing part with an action is no native invoker** (#182). A part that runs a consumer
`action` and then closes its popup (`Dialog.Close`, `Popover.Close`, `Drawer.Close`,
`AlertDialog.Cancel` and `AlertDialog.Action` with `action`) renders no `commandfor` / `command` (and no
`popovertarget`): before hydration a native command would close the popup **without running
the action**, which reads as if the work had been done. Such a part is a plain
`<button type="button">` until hydration (a click does nothing) and its click handler is the
only thing that closes it, in both modes. The same part without `action` keeps the native
command, as there is nothing to skip. The JS-free way to run work and close is a form
(`Dialog.Form` / `AlertDialog.Form` with a Server Function). Parts that close with an action but
render no native command anyway (`Menu.Item`, `Toast.Action`) are not affected: they need
hydration in every case.

**A component whose baseline cannot be JS-free** (Menu: arrow keys, typeahead and focus
management) runs in library mode always, with no mode switch, and still renders the declarative
invoker on its Trigger (`popovertarget`) for the implicit anchor, the platform's implicit
expanded state (no `aria-expanded` rendered) and a pre-hydration open that mount reconciliation
fills. That open shows an empty popup until hydration, as Dialog's and Popover's library mode
do; it is progressive enhancement, not a supported JS-free mode, and the component doc says so.
Combobox is the second such component: its Trigger server-renders no invoker attribute (the
popup must be anchored to the input; `popovertarget` is written after hydration, 7.4), and its
progressive enhancement is that the text input works before hydration and the typed text is
adopted at mount (3.5).

---

### 7.4 Attributes and events React cannot express

The platform moves faster than react-dom and `@types/react`. Conventions for the gap, with the
cases known on 2026-10-15 (`docs/research/modern-platform-survey.md`, "React 19.3 integration
notes"):

| Gap | Convention |
| --- | --- |
| Attribute unknown to react-dom (`command`, `commandfor`, `interestfor`, `focusgroup`, `closedby`, `switch`, `name` on `<details>`) | Write it **lowercase** in JSX; react-dom passes unknown lowercase attributes through verbatim on client and server. Never camelCase (`interestFor` renders the wrong attribute and warns). `popovertarget` / `popovertargetaction` are **not** in this row: react-dom 19.3 knows them as `popoverTarget` / `popoverTargetAction` (the lowercase spelling warns "Invalid DOM property"), serialises them camelCase in server HTML (HTML parses attribute names case-insensitively) and lowercases them through `setAttribute` on the client; write the camelCase prop. |
| Attribute or element untyped in `@types/react` (`command`, `commandfor`, `interestfor`, `focusgroup`, `switch`; the `selectedcontent` element) | One module augmentation module, `src/internal/platform-attributes.ts` (`declare module "react" { ... }` plus `export {}` so it is a module), augmenting `React.HTMLAttributes` / `ButtonHTMLAttributes` / `AnchorHTMLAttributes` with the typed values from the research docs, and `JSX.IntrinsicElements` with `selectedcontent`. It is imported **for side effects** (`import "./internal/platform-attributes.js"`) from the package entry and from **every** component's subpath `index.ts` (a component that uses none of the attributes included, so the rule needs no judgement), so each public entry carries it. tsdown emits `dist/internal/platform-attributes.d.mts` and an `import` of it in each entry's `.d.mts`, with no runtime import in the JS. A `.d.ts` source would not work: it is typecheck-only and never reaches `dist`. Each entry carries a comment with the DefinitelyTyped issue so it can be deleted when upstream lands. `popoverTarget` / `popoverTargetAction` are typed upstream, so the overlay Triggers are not in this row; `command` / `commandfor` are in it for `Popover.Close`, the Dialog parts and consumers' `Button`s. |
| Attribute react-dom serialises wrongly (`hidden="until-found"` becomes `hidden=""` on both client and server) | Render the boolean form so SSR output is correct, then upgrade in a layout effect through the part's ref (`el.setAttribute("hidden", "until-found")`), and listen to the platform event that the browser uses to undo it (`beforematch`) to dispatch the matching change action. Encapsulate each such case in one internal hook (`use-until-found.ts`) so the workaround has exactly one home. |
| Attribute that must act on the client but must not be in the server HTML (Combobox Trigger's and MultiSelect Trigger's `popovertarget`: the invoker relationship exempts its press from light dismiss, but a pre-hydration activation would open an empty, button-anchored popup) | Not rendered; written with `setAttribute` from the part's ref callback once the element is known to be a `<button>` (removed in the cleanup), so hydration never sees it and the click handler that cancels the activation is installed before the attribute exists. The key is still owned (omitted from the props type). Named in the component design (section 3.5 lists the parts that use it). |
| Event React does not synthesize (`command`, `interest`, `loseinterest`, `beforematch`, `scrollsnapchange`) | `addEventListener` through the part's ref (or a Fragment ref for sibling groups), inside an effect that uses `useEffectEvent` for the handler body, dispatching into the component's transition like any other interaction. Never expose these as `on*` props (section 2.6: `on*` is reserved for the urgent lane, and these are interactions, not an urgent state). |
| Event React does synthesize, but the handler must be feature-detected away (Tooltip's `pointerenter` / `focus` when `interestfor` is native) | Same `addEventListener`-in-effect pattern: the effect subscribes only when the JS path is needed, so markup is identical on server and client. Because no prop-form handler is installed, none is omitted from the part's type and the consumer's `on*` props pass through (section 1.5). |
| Event React synthesizes **from a different native event**, where the event reaches an action as `details.event` (`onPointerEnter` / `onPointerLeave` are built from `pointerover` / `pointerout`, so their `nativeEvent` is an over / out event; `onMouseEnter` / `onMouseLeave` likewise; `onFocus` / `onBlur` are `focusin` / `focusout`, which the reason table of section 2.2 names as such, so `onFocus` / `onBlur` may stay) | Listen to the native event with `addEventListener` through the part's ref (a callback ref with cleanup, or an effect), touch filtered in the listener where the rule says so, so `details.event.type` is the event the design names (Menu's submenu hover intent, `menu-hover.ts`; HoverCard; Tooltip). As in the row above, no prop-form handler is installed, so the key is not owned and the consumer's `on*` prop passes through. A design that names an event in a reason table names the native event the listener receives. |
| Element whose children the **parser writes before hydration** (`<selectedcontent>`: Chromium and Safari clone the selected option's children into it at parse time, so a plain element fails hydration and client-renders the whole root) | Render it with `suppressHydrationWarning` and `dangerouslySetInnerHTML={{ __html: "" }}`, so React treats the children as opaque and the attribute mismatch is silenced (verified in `docs/research/select-combobox.md` §4: hydrates with no recoverable error, later browser writes keep working); the part has no `children` prop. One such element per component at most, named in its design doc (`Select.Value`). |
| Pseudo-class the platform already provides (`:open`, `:popover-open`, `:disabled`) | Document it next to the equivalent data attribute; do not emit a duplicate attribute when the pseudo-class carries the same meaning and the state is browser-owned. |
| Styling state for a browser-owned open that a static part cannot render (`data-open` on a Trigger in JS-free mode, where no React state exists: Popover, `NavigationMenu.Trigger`, and the Dialog, AlertDialog and Drawer Triggers) | Keep it current with a DOM write from the platform event through the ref (the popup's or the `<dialog>`'s `toggle`, reading `:popover-open` / `dialog.open`), never React state. **Every Trigger with a JS-free mode does this**, so `[data-open]` on a Trigger is the styling hook in both modes of every overlay; `state.open` stays `false` there (4.1 rule 3). The attribute is owned and React renders no value for it in that mode, so the DOM write is never overwritten. A page that never hydrates has `:has(+ :popover-open)` / `:has(+ :open)` instead, shown on the docs page. One attribute per component at most, named in its design doc. |
| Styling state for a browser-owned open that CSS must see **at the open's first style recalc** and no pseudo-class carries (Tooltip's `data-instant`, a warm open) | A DOM write from the platform's **synchronous** `beforetoggle` through the ref (`syncPresence`), on every path that can open the element (the native `interestfor` path included, as the interaction hook's only listener there; the placement observer's `toggle`, section 13.2, is separate), never from `toggle` (a task later: the entry transition has started and the write cancels it mid-flight, `design/components/tooltip.md` 6) and never React state (a render cannot be placed before that recalc short of `flushSync` inside the show algorithm). Classified from the DOM at that moment (`beforetoggle` precedes the `auto` / `hint` stacking that hides other popovers), cleared at the close's `beforetoggle`, never rendered by the part (so never in server markup), no `state.<name>` counterpart. One attribute per component at most, named in its design doc. |
| Roving `tabindex` over children the library did not render (`Toolbar.Root`; a standalone `ToggleGroup.Root`) | The container's engine (`internal/use-roving-focus.ts`) finds the focusable descendants in the DOM and writes `tabindex` (`0` on the current stop, `-1` elsewhere) from a layout effect after each of its commits, a `MutationObserver` on its subtree and its `focusin` / `pointerdown` handlers. Items render no `tabindex` (library item parts omit the prop from their types; a consumer's `tabIndex` on a toolbar item is unsupported), an element whose own `tabindex="-1"` the engine did not write is not an item, the engine records each element's original `tabindex` and restores it when it lets go (the native path after hydration, an element that left the container), and on the native `focusgroup` path nothing is written. Server HTML carries no `tabindex`, so before hydration every item is a Tab stop; after the first layout effect, one. |

Rules of thumb: platform attribute names in source are the HTML spelling; the augmentation file
is the only place any `declare module` appears, and that module is always `"react"`: HTML
attributes go on `React.HTMLAttributes` and friends, and CSS properties the installed `csstype`
lacks (`interest-delay`, `interest-delay-start`, `interest-delay-end`) go on
`React.CSSProperties`, which has the same effect for `style` props. Never `declare module
"csstype"`: `csstype` is not a dependency of this package, so under pnpm's strict layout the
augmentation fails with TS2664 and would not reach consumers even if it compiled here; and every workaround for a react-dom
limitation links the upstream issue (filed by us if none exists, as the survey recommends for
`hidden="until-found"`).

---

## 8. Experimental flag mechanism

Platform features that are not in the latest stable of all three engines may be used only behind
a flag (`docs/vision.md`). Mechanism:

1. **Feature inside an existing component: an `experimental_<feature>` prop** on the part that
   uses it, defaulting to off.

   ```tsx
   <Tooltip.Trigger experimental_interestFor>Save</Tooltip.Trigger>
   <Tabs.List experimental_focusGroup>...</Tabs.List>
   <Accordion.Root experimental_interpolateSize>...</Accordion.Root>
   ```

   The prefix follows React's own naming for unstable APIs. **After the prefix the name is
   camelCase, as React would spell the prop**, whatever the casing of the HTML attribute or CSS
   property behind it: `experimental_focusGroup` (`focusgroup`), `experimental_interestFor`
   (`interestfor`), `experimental_closedBy` (`closedby`), `experimental_interpolateSize`
   (`interpolate-size`), `experimental_webOTP`. It is greppable, visible at the call
   site where the browser-support decision is made, typed, and tree-shakeable. When the feature
   reaches all engines the prop is removed and the behaviour becomes default; the removal is a type
   error that tells every consumer exactly where to delete it.

   First customers, per the research docs:

   | Feature | Missing in | Likely prop | Effect when on |
   | --- | --- | --- | --- |
   | `popover="hint"` | Safari 27.0 (TP only) | `Tooltip.Popup experimental_hint`, `HoverCard.Popup experimental_hint` | Popup renders `popover="hint"` instead of the baseline type plus JS Escape/outside-click handling (HoverCard keeps its own Escape and outside-press listeners next to the native ones). |
   | `interestfor` | Gecko, WebKit | `Tooltip.Trigger experimental_interestFor`, `HoverCard.Trigger experimental_interestFor` (written through the ref after hydration; the browser supplies the interest signal, the library still owns the open, Escape and a press outside); the part `Popover.experimental_InterestTrigger` (rule 2 below; interest only, no JS path) | Trigger renders `interestfor`; JS hover/focus handlers are skipped where the browser supports it. The Popover part does nothing where `interestfor` is missing. |
   | `focusgroup` | Gecko, WebKit | `Tabs.List experimental_focusGroup`, `Menu.Popup experimental_focusGroup` (renders `focusgroup="menu wrap\|nowrap"`; items render no `tabindex` on the native path; typeahead, activation, submenu keys and Tab stay JS), `Toolbar.Root experimental_focusGroup` (`focusgroup="toolbar inline\|block wrap\|nowrap"`; the engine writes no `tabindex` and handles no navigation key where native), standalone `ToggleGroup.Root experimental_focusGroup` (the `toolbar` token under an explicit `role="group"`, plus `nomemory` and `focusgroupstart` on the first pressed Item; a ToggleGroup **inside** a Toolbar renders no `focusgroup` whatever its prop says, with a dev warning, because a nested focusgroup splits the Toolbar's single Tab stop) | The List renders `focusgroup="tablist inline\|block wrap\|nowrap nomemory"` and the selected Tab `focusgroupstart`; where `focusGroup` is implemented the JS arrow-key handling steps aside and unselected Tabs render no `tabindex`. |
   | `interpolate-size` / `calc-size()` | Gecko, WebKit (TP) | `Accordion.Root experimental_interpolateSize`, `Collapsible.Root experimental_interpolateSize` (the `<details>` itself) | Inherited property set on the root; `::details-content` height animates to `auto` natively. |
   | `<dialog closedby>` | WebKit (TP) | `Dialog.Popup experimental_closedBy` (the part that renders the attribute) | Native light dismiss instead of JS. |
   | Customizable `<select>` | Gecko (pref) | **none** (Select design) | The markup (`<button>` + `<selectedcontent>`, rich options, `<legend>` in `<optgroup>`) is parsed everywhere and degrades to the native select; the opt-in is the consumer's CSS (`appearance: base-select`), so no library flag exists. |
   | WebOTP (`navigator.credentials.get({ otp })`) | Gecko | `OTPField.Root experimental_webOTP` | The Input's mount effect requests the code of an origin-bound SMS; a resolved code of `length` characters fills the field (`"platform"`) and completes it. Where the API is missing the flag does nothing; `autocomplete="one-time-code"` is the baseline everywhere. |
   | `<input type="checkbox" switch>` | Blink (proposed), Gecko | `Switch experimental_switch` (future; not added while WebKit-only) | Native switch rendering and semantics; `role="switch"` already gives the semantics everywhere. |

   Two flags with the same graduation path go on the same part as separate props, not one
   object, so each can be removed independently.

   Adopted without a flag because every stable engine has it: `Element.ariaNotify()` (Chrome
   141, Firefox 150, Safari 27; Combobox announcements; NumberField's step announcements,
   through `internal/announce.ts`, which speaks through `ariaNotify()` only, with no
   `role="status"` fallback region (the no-fallbacks policy); a component announcing through
   it renders no live region. Nothing in hidden content speaks: `announce()` does nothing for an
   element that is not on screen (`isRendered()`), wherever the caller is; Toast speaks on the
   document, not on an element). Recorded as a future `experimental_`
   rendering candidate: the Open UI customizable combobox (`<input list>` + `<datalist>` with
   `appearance: base`), Chromium `experimental` only.

2. **Whole component that cannot exist without a flagged feature: the `@funstack/ui/experimental`
   subpath**, same namespace shape, documented as unstable. Nothing in the initial four needs this
   (each has a non-flagged baseline per the research docs). **A part that is nothing but the
   flagged feature, in a component that is not: the same prefix on its namespace key**,
   `Popover.experimental_InterestTrigger` (component `PopoverInterestTrigger`, types
   `PopoverInterestTriggerProps` / `State` without the prefix, as a flag prop's types have
   none). It ships with its component, the call site shows the browser-support decision as a
   flag prop does, and graduation renames the key, a type error at every use.

3. **No provider / global config in v0.** A global switch hides a per-site browser decision in a
   place far from the markup, and Server Components cannot create context anyway.

When the flagged path is a strict superset of the baseline (Chromium's `interestfor` tooltip
versus the JS fallback), the component may feature-detect at runtime *only when the flag is on*;
with the flag off it runs the baseline everywhere. Feature detection reads a prototype property
(`"interestForElement" in HTMLButtonElement.prototype`, `"focusGroup" in HTMLElement.prototype`;
IDL attributes are camel-cased, and `"focusgroup" in HTMLElement.prototype` is always false,
issue #43) inside an effect, through `useSyncExternalStore` with a server snapshot of `false`, or
`use(browser())`, never during a server render or hydration, so flags never change markup between
server and client renders. When the detected answer has to change markup (Tabs renders no
`tabindex` on unselected tabs on the native `focusgroup` path, because Chromium leaves
`tabindex="-1"` elements out of the group), `useSyncExternalStore` is the form to use: hydration
renders the server answer and React re-renders with the client answer afterwards. A flagged feature that silently does nothing in unsupported engines
(`interestfor`) must keep the baseline JS path active underneath unless the flag's docs say the
consumer has accepted Chromium-only behaviour.

---

## 9. Naming, file layout, and TypeScript

### 9.1 Layout

```
packages/ui/src/
  index.ts                  # root entry: re-exports every component namespace and shared types
  types/index.ts            # @funstack/ui/types: the shared types only (9.2)
  internal/                 # not exported; one line per file in design/internal-hooks.md
  __tests__/
    vitest.setup.ts
    helpers.tsx             # section 10
  toggle/
    index.ts
    toggle.tsx
    toggle.test.tsx
  button/
    index.ts
    button.tsx
    button.test.tsx
    button.browser.test.tsx
  tabs/
    index.ts
    tabs-context.ts
    tabs-root.tsx
    tabs-list.tsx
    tabs-tab.tsx
    tabs-panel.tsx
    tabs.test.tsx
```

- Folders and files: kebab-case. Components and types: PascalCase. Hooks: `use-*.ts`.
- One part per file. Parts that exist only together and share their helpers may share one
  file, named after the first (`combobox-chips.tsx`: `Chips`, `Chip`, `ChipRemove`; the
  `*-group.tsx` files of Combobox, MultiSelect and Menu: `Group`, `GroupLabel` and the parts
  beside them). Tests are colocated; a multi-part component has one test file per namespace
  (`tabs.test.tsx`), split only when it grows past a few hundred lines.
- Relative imports carry `.js` extensions (repo convention).
- Shared helpers live in `internal/`; a helper only one component's parts use lives in that
  component's folder (`menu/menu-point.ts`, `toast/toast-queue.ts`, `slider/slider-arithmetic.ts`,
  `number-field/use-step-button.ts`). A pure module (no hook, no DOM write) carries no directive
  and says so in its header comment (7.1); a model worth testing on its own gets a colocated
  unit test (`toast-queue.test.ts`, `slider-arithmetic.test.ts`).
- `internal/` is flat except for five subfolders, layered flat ← `action/` ← `form/`,
  `overlay/` and `collection/`, and flat ← `date/` (18.4; only components import it): a flat module imports from no subfolder, `action/` imports only
  flat modules, and `form/`, `overlay/` and `collection/` import `action/` and flat modules but
  not each other (a helper goes in a subfolder only if it is about that subject;
  `scripts/check-internal-layers.mjs` enforces the direction). `collection/` is section 17.10.

### 9.2 Exports

Both a root entry and per-component subpaths; the subpath is the documented form:

```tsx
import { Tabs } from "@funstack/ui/tabs";      // documented
import { Tabs, Toggle } from "@funstack/ui";   // also works
```

With an unbundled build both resolve to the same files, so there is no duplication. The exports
map is generated by tsdown from the entry list (section 7.2); adding a component means adding its
`index.ts` to `entry`. Three subpaths are not components: `@funstack/ui/csp` (`CSPProvider`,
`STYLE_SHA256`; section 12), `@funstack/ui/event-log` (`EventLogProvider`; section 16) and `@funstack/ui/types` (below). Single-element components have their own subpath like any other
(`@funstack/ui/button`, `@funstack/ui/toggle`, `@funstack/ui/separator`). A multi-part
component's subpath is its kebab-case name (`@funstack/ui/number-field`,
`@funstack/ui/otp-field`).

**The shared types have one subpath, `@funstack/ui/types`** (`src/types/index.ts`):

```tsx
import { Tabs, type TabsValueChangeDetails } from "@funstack/ui/tabs";
import type { ChangeReason, ActionDetails } from "@funstack/ui/types";   // documented
import type { ChangeReason } from "@funstack/ui";                        // also works
```

- **What it exports**: the shared types of 9.4 (`Action`, `ActionDetails`, `ChangeAction`,
  `ChangeReason`, `UrgentChangeHandler`, `UrgentHandler`, `WhilePending`, `RenderProp`,
  `StateValue`, `InferredValue`), and nothing else: every type in it is used by more than one component and
  belongs to none. A type that names one component stays on that component's subpath.
- **Types only.** The entry has `export type` lines and no value, no directive and no
  platform-typings import (7.4 is for entries that render elements); its JavaScript output is
  an empty module, so an import that a compiler does not erase costs nothing.
- **A component subpath does not re-export them.** One home per name: an editor's auto-import
  offers `@funstack/ui/types` and the root, not one subpath per component, and a new shared
  type is added in one file. This is the one exception to "everything a public type names is
  exported from the component's `index.ts`" (9.4): a shared type that a component's props
  name is exported from the types subpath and the root entry.
- The root entry keeps exporting them, as it re-exports everything.

### 9.3 Namespace object

```ts
// src/tabs/index.ts
import { TabsRoot } from "./tabs-root.js";
import { TabsList } from "./tabs-list.js";
import { TabsTab } from "./tabs-tab.js";
import { TabsPanel } from "./tabs-panel.js";

export const Tabs = { Root: TabsRoot, List: TabsList, Tab: TabsTab, Panel: TabsPanel } as const;

export type { TabsRootProps, TabsRootState, TabsValueChangeDetails } from "./tabs-root.js";
export type { TabsTabProps, TabsTabState } from "./tabs-tab.js";
// ...
```

The part components keep their long names (`TabsRoot`) as `displayName` and in stack traces.
A command-input component also exports its function(s) by name from the same `index.ts`
(`export { toast, createToastManager } from "./toast.js"`; section 1.1), and the root entry
re-exports them.

### 9.4 Public types

- `<Component><Part>Props`, `<Component><Part>State`; single-part components drop the part:
  `ToggleProps`, `ToggleState`.
- **Every part has an exported `<Component><Part>State`.** A part that reuses another part's
  state object exports an alias (`AccordionTriggerState = AccordionItemState`,
  `SelectTriggerState = SelectRootState`), so a consumer can always name the state of the part
  they are styling. A state object shared by the Root and some parts may keep a
  `<Component>State` name next to the per-part aliases (`NumberFieldState` with
  `NumberFieldRootState`, `NumberFieldInputState`, `NumberFieldLabelState`; `OTPFieldState`). A
  component whose parts **all** share one state object exports the single `<Component>State`
  and no aliases (`FieldState`; `ProgressState` / `MeterState`, with `MeterRegion` exported;
  `AvatarState`). A state with no members is `Record<string, never>`, never an empty
  `interface`.
- **A details type is named after its prop**: `<Component>[<Part>]` followed by the prop's
  name with the `Action` suffix (or the `on` prefix) replaced by `Details`. The part is named
  when the prop is not on the Root or the single element.

  | Prop | Details type | Examples |
  | --- | --- | --- |
  | `<state>ChangeAction`, `on<State>Change` | `<Component>[<Part>]<State>ChangeDetails` | `TabsValueChangeDetails`, `TogglePressedChangeDetails`, `MenuCheckboxItemCheckedChangeDetails`, `MenuRadioGroupValueChangeDetails`, `ComboboxInputValueChangeDetails` (the urgent handler's type keeps the name: it describes the change, not the lane) |
  | `<state>CommitAction` | `<Component><State>CommitDetails` | `SliderValueCommitDetails`, `NumberFieldValueCommitDetails`, `TextFieldValueCommitDetails`. A commit action is never typed with the change details type; a component with the commit alone (TextField) has no `…ChangeDetails` |
  | `<event>Action`, `on<Event>` | `<Component><Event>Details` | `OTPFieldCompleteDetails`, `ToastCloseDetails` |
  | `action` (a pure trigger) | `<Component>[<Part>]ActionDetails` | `ButtonActionDetails`, `MenuItemActionDetails`, `DialogCloseActionDetails`, `PopoverCloseActionDetails`, `DrawerCloseActionDetails`, `AlertDialogCancelActionDetails`. A part that is itself named `Action` does not repeat the word: `AlertDialogActionDetails`, `ToastActionDetails` |

  Every one extends `ActionDetails` and is exported, also when it adds no field. A change or
  commit details type has `readonly reason: ChangeReason` (2.2; never a local union). A
  component that reuses another's parts re-exports the types under its own name
  (`DrawerCloseActionDetails = DialogCloseActionDetails`).
- **The variants of a props union** are `<Component><Part><Variant>Props`
  (`AccordionRootMultipleProps` / `AccordionRootExclusiveProps`,
  `ToggleGroupRootMultipleProps` / `ToggleGroupRootExclusiveProps`,
  `ComboboxRootSingleProps` / `ComboboxRootMultipleProps`,
  `ListboxRootSingleProps` / `ListboxRootMultipleProps`,
  `TreeRootNoneProps` / `TreeRootSingleProps` / `TreeRootMultipleProps`), with the shared base
  as `<Component><Part>BaseProps`. A variant chosen by `selectionMode` is named after its value
  (3.1).
- Shared: `Action`, `ActionDetails`, `ChangeAction`, `UrgentChangeHandler` and `UrgentHandler`
  (section 2.6), `ChangeReason`, `RenderProp<Props, State>`,
  `StateValue<T, State> = T | ((state: State) => T)`,
  `WhilePending` (`"run" | "ignore"`, the pure triggers' `whilePending` prop, section 2.5.1,
  one shared union, never a per-part one, so a later mode is added in one place),
  `InferredValue<V>` (9.4.1). They are
  exported from `@funstack/ui/types` and the root entry (9.2), not from the component
  subpaths. The `transition` prop's type is React's own
  `ViewTransitionClass` (section 5.2), which the library does not re-export.
- Props interfaces are `interface`s extending the element props (section 1.5); state objects are
  `interface`s with readonly members. A set-valued prop is a `readonly V[]` (3.1; `V` is
  `string` unless the consumer's types say more, 9.4.1).
- A component whose value has two shapes may be **generic** with a default
  (`SliderRootProps<T extends SliderValue = number>`, inferred from `value` / `defaultValue`);
  the shape is fixed at mount (a switch warns in development, like a mode switch).
- A component whose value is **picked from its items** is generic over the item value type
  (`RadioGroupRootProps<V extends string = string>`): 9.4.1.
- **Everything a public type names is exported**, with `export type`, from the component's
  `index.ts` and the root entry: the base and variant interfaces of a props union, and the type
  of every member (`NumberFieldSource`). A shared type is exported from the types subpath
  instead of the component's `index.ts` (9.2). Nothing else from `internal/` is public.

#### 9.4.1 Value types: generic over the item value

A value that is one of the component's item values is a `string` at runtime and may be a
narrower type for the compiler. Every Root that owns such a value is generic over it, as
`Slider.Root` is over its shape, so that an action receives the consumer's own type and needs
no cast:

```tsx
type Visibility = "public" | "team" | "private";
const [visibility, setVisibility] = useState<Visibility>("team");

// V is inferred from `value`. `next` is `Visibility | null`: the `null` is real (see the table).
<RadioGroup.Root
  value={visibility}
  valueChangeAction={async (next) => {
    if (next === null) return;
    await saveVisibility(next);
    startTransition(() => setVisibility(next));
  }}
>

// Tabs never dispatches `null`, so a typed state setter is the action.
<Tabs.Root value={tab} valueChangeAction={setTab}>
```

**The generic Roots, and where `null` is.** `V extends string`, default `string`. `null` is in
`next` exactly where the component can dispatch "nothing selected"; the generic neither adds
nor removes it.

| Root | `value` / `defaultValue` | `next` | Other places `V` appears |
| --- | --- | --- | --- |
| `RadioGroup.Root` | `V \| null` | `V \| null` (a form reset to no default) | `state.value` |
| `Menu.RadioGroup` | `V \| null` | `V` | `state.value` |
| `Tabs.Root` | `V \| null` | `V` | `state.value` |
| `Select.Root` | `V` | `V` | `state.value` |
| `ToggleGroup.Root`, `Accordion.Root` | `readonly V[]` | `V[]` | `details.added` / `removed`, `state.value` |
| the same with `exclusive` | `V \| null` | `V \| null` (the item released or closed) | the same |
| `CheckboxGroup.Root`, `MultiSelect.Root` | `readonly V[]` | `V[]` | `details.added` / `removed`, `state.value`, MultiSelect's `state.activeValue` |
| `Combobox.Root` | `V \| null` | `V \| null` (Clear) | `state.value`, `state.activeValue` |
| `Combobox.Root selectionMode="multiple"` | `readonly V[]` | `V[]` | `details.added` / `removed`, `state.value` |
| `Listbox.Root` | `V \| null` | `V \| null` (a form reset to no default) | `state.value` |
| `Listbox.Root selectionMode="multiple"` | `readonly V[]` | `V[]` | `details.added` / `removed`, `state.value` |
| `Tree.Root` | `open`: `readonly V[]`; `value`: none, `V \| null` or `readonly V[]` by `selectionMode` | `V[]` (open); `V \| null` or `V[]` (value) | `details.added` / `removed`, `state.open`, `state.value` |
| `Grid.Root` | `sort`: `GridSort \| null`; `value`: none, `V \| null` or `readonly V[]` by `selectionMode` | `GridSort \| null` (sort); `V \| null` or `V[]` (value) | `details.column` / `previous` (sort), `details.added` / `removed` (value), `state.sort`, `state.value` |

A `null` in the consumer's own type is not part of `V`: `value={state}` with `state: Visibility
| null` infers `V = Visibility`. Not generic: `Slider` (generic over its shape already),
`NumberField`, `TextField` and `OTPField` (free values), the boolean owners, the overlay Roots,
and `NavigationMenu` (each Item owns an `open`; there is no value).

**`V` is a subtype of `string`, never another type.** Base UI and Headless UI let a value be
any object. Here a value is the `value` attribute of an `<input>` or `<option>`, a `FormData`
entry, the content of a hidden input, a member of a `details` diff that a Server Function
receives, and what an Item in a Server Component and its Root in a Client Component are
matched by. All of that is string equality. The generic is erased at build time: it changes no
attribute, no serialised byte and no runtime check.

**Inference.**

| Written | `V` |
| --- | --- |
| `value={visibility}` or `defaultValue={visibility}`, a variable of a declared type | that type, without `null` / `undefined` |
| a literal: `defaultValue="team"`, `value={cond ? "a" : "b"}`, `defaultValue={["a"]}`, `defaultValue={null}`, `defaultValue={[]}` | `string` |
| nothing but an annotated action: `valueChangeAction={(next: Visibility \| null) => …}`, a Server Function with a typed parameter, a state setter | the parameter's type |
| `<RadioGroup.Root<Visibility> defaultValue="team">` | `Visibility`; `defaultValue="teem"` is then an error |

The second row is the reason for the signature below. With the obvious `<V extends string>`,
TypeScript keeps a literal: `defaultValue="team"` would make `next` a `"team" | null`, and
`if (next === "private")` in the action would be a type error in the most common uncontrolled
usage. So the type parameter of the **function** has no primitive constraint, which makes
TypeScript widen a literal to `string` while keeping a declared union, and the props are
applied to `V & string`:

```ts
// One public signature over the unchanged implementation.
export function RadioGroupRoot<V extends {} = string>(props: RadioGroupRootProps<V & string>): ReactNode;
export function RadioGroupRoot(props: RadioGroupRootProps): ReactNode { … }

export interface RadioGroupRootProps<V extends string = string> extends … {
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V | null, RadioGroupValueChangeDetails>;
  children?: StateValue<ReactNode, RadioGroupRootState<V>>;
  …
}
```

- `extends {}` keeps a literal `null` or `undefined` from becoming `V` (it falls back to the
  constraint, and `{} & string` is `string`). A non-string (`value={1}`) is an error on
  `value`.
- **Two things `V` can be inferred as that are not a value**, both repaired by
  `InferredValue<V>` (`[V] extends [never] ? string : Exclude<V, (...args: never[]) =>
  unknown>`, exported from `@funstack/ui/types`) in **output positions only**:
  - an empty array literal infers `never`, which becomes `string`;
  - a state setter as the only inference site infers its parameter, `SetStateAction<T>`, whose
    updater-function member survives `V & string` as `((prev: T) => T) & string`; it is
    removed.

  So **the function-form state of every Root is `State<InferredValue<V>>`**, single-valued and
  set-valued, in every variant of a union; and a set-valued Root also names it in `next` and
  the details (`ChangeAction<InferredValue<V>[],
  CheckboxGroupValueChangeDetails<InferredValue<V>>>`). A single-valued Root's `next` stays a
  plain `V`: it is the site the setter is inferred from, and an action that is a setter has
  no `next` for the consumer to read. Input positions (`value`, `defaultValue`) stay plain
  too: a conditional type there stops the widening. With `<Tabs.Root
  valueChangeAction={setTab}>` the state is then `T`, though an editor's hover on the Root
  still shows the raw `V`.
- **`value={["a"]}` with `defaultValue={[]}` infers `"a"`**: the empty array contributes
  nothing, so the literal array is the only candidate and is not widened. Accepted: a
  controlled value plus a default is not a meaningful pair, and each alone, or either as a
  conditional (`value={cond ? ["a"] : []}`), gives `string`.
- **What a non-null setter on a nullable Root reports.** `<RadioGroup.Root value={tab}
  valueChangeAction={setTab}>` with `tab: Visibility` is an error (the `null` is real), as on
  `exclusive` ToggleGroup and Accordion and on Combobox. TypeScript reports it on `value`
  first, with a `V` it picked from the union, and the true message second (`Type 'null' is
  not assignable to type 'SetStateAction<Visibility>'`). The docs show both fixes next to
  the rule: `valueChangeAction={(next) => { if (next !== null) setTab(next); }}`, or a
  nullable state (`useState<Visibility | null>`), and say that the error can appear on
  `value`.
- **A Root whose props are a union** (`ToggleGroup`, `Accordion`, `Combobox`) has one
  signature per variant, then the union for a consumer who spreads typed props:

  ```ts
  export function ToggleGroupRoot<V extends {} = string>(props: ToggleGroupRootExclusiveProps<V & string>): ReactNode;
  export function ToggleGroupRoot<V extends {} = string>(props: ToggleGroupRootMultipleProps<V & string>): ReactNode;
  export function ToggleGroupRoot<V extends string = string>(props: ToggleGroupRootProps<V>): ReactNode;
  ```

  With the union alone, `value={many}` without `exclusive` infers `V` from the exclusive
  variant too and fails. A type error on such a Root is reported against the last signature,
  which is the message it has today.
- **`Combobox` with `allowCustomValue` requires `V = string`**: the committed text is not an
  option's value. Each of its signatures intersects the props with `string extends
  InferredValue<V> ? unknown : { allowCustomValue?: false }`, so `allowCustomValue` next to a
  `value` and an action of a narrower type is a type error.
- The props types keep `string` as the default, so `RadioGroupRootProps` without an argument,
  `ComponentProps<typeof RadioGroup.Root>` and a wrapper that spreads them mean what they
  meant. A details type is generic only where it names values
  (`ToggleGroupValueChangeDetails<V extends string = string>`: `added`, `removed`).

**Items: checked on request, never from the Root.** A part cannot know its Root's `V`: JSX
children are `ReactNode`, no type flows from a parent element to a child or back, and the
context that joins them is one module-level object. So an Item's `value` cannot constrain the
Root, and the Root cannot check its Items. Every part that takes an item `value` is generic in
the same way (`RadioGroup.Item`, `Menu.RadioItem`, `Select.Option`, `ToggleGroup.Item`,
`Tabs.Tab`, `Tabs.Panel`, `Accordion.Item`, `Combobox.Option`, `Combobox.Chip`,
`MultiSelect.Option`, `CheckboxGroup.Item`, and `CheckboxGroup.Parent`'s `values`), which
checks nothing by default (`value="anything"` is a `string`) and checks the value when the
consumer names the type:

```tsx
<RadioGroup.Item<Visibility> value="team" />
<RadioGroup.Item<Visibility> value="teem" />   // error

// Or once per file, at no runtime cost: an instantiation expression is the same function.
const VisibilityItem = RadioGroup.Item<Visibility>;
```

| Checked by the compiler | Where |
| --- | --- |
| `value`, `defaultValue`, the action's `next`, `details.added` / `removed`, `state.value` agree with each other | the Root |
| an Item's `value` is a `V` | the Item, only with an explicit type argument |
| every Item of a Root has a value of the Root's `V`; the Items cover `V` | nowhere |
| the value a Server Function receives is a `V` | nowhere: the parameter type is a claim about a request body, and the function validates it as it validates any input |

The internal contexts, hooks and the option registry stay typed with `string`. There is no
runtime check and no development warning: a value outside `V` is a value like any other.

**Server Components.** A type argument and an instantiation expression are erased, so
`<RadioGroup.Root<Visibility> defaultValue={v} valueChangeAction={setVisibility}>` in a Server
Component passes the same props across the boundary as before, and the Server Function gets
`(next, details)` with string values (2.2).

**Prior art** (declarations read 2026-11-30). Radix: `string` and `string[]`, no generics.
React Aria Components: `RadioGroup`'s value is a `string`, the collection components use `Key`
(`string | number`), not generic. Headless UI 2.2: `RadioGroup` and `Listbox` are generic over
an unconstrained `TType = string` (any object, compared with `by`); `Radio` and the options
are generic separately. Base UI 1.9: `RadioGroup`, `Radio`, `Accordion.Root` and `Select.Root`
are generic over an unconstrained `Value` (default `any`), `ToggleGroup` over `Value extends
string`; `Tabs` (`any`) and `CheckboxGroup` (`string[]`) are not generic, and `Select.Item`'s
`value` is `any`. None of them checks an item against its Root. This library takes the generic
Root from Base UI and Headless UI, keeps the `string` constraint of Radix for the reasons above,
and applies it to every value-bearing Root rather than some.

### 9.5 Errors and development warnings

- **Two levels: `console.error` for misuse, `console.warn` for advice.** A development message
  is a `console.error` when the part cannot do what was asked or the result is broken or
  inaccessible: a missing accessible name or description, a `render` element of the wrong kind,
  a part in the wrong place or a required part missing, an invalid or contradictory prop value
  (`NaN`, `min > max`, `value` together with `defaultValue`), a mode switched after mount, an API
  called where it cannot work (`toast()` on the server, `details.reject()` after the action
  settled), and a hydration hazard. It is a `console.warn` when the part still works for its
  users as rendered and the message is advice: a prop that has no effect where it is given
  (`transition` or `keepMounted={false}` in JS-free mode, `orientation` on a ToggleGroup in a
  Toolbar, `Select.Root multiple`, `id` on a control in a Field), a deprecated alias that still
  works (`multiple` on `Combobox.Root` and `Listbox.Root`, 3.1), a value the library applies
  later instead (a refused inline-style value), a call that found nothing left to change
  (`toast.update` of an unknown id), a duplicate that is simply not rendered (a second
  `Toast.Viewport`), or a better pattern for an interaction that degrades without breaking (the
  Drawer's swipe hint for a vertical list). In doubt, ask whether a user of the shipped page
  meets a problem: if so, error. Errors go through `useDevWarning`, `useMountFixed`,
  `useElementCheck`, the name checks and `warnOnce`; advice through `useDevAdvice`
  (`use-dev-warning.ts`) and `adviseOnce` (`dev-warn.ts`), or a direct `console.warn`. A prop
  that is read once and then changes (`useMountFixed`) is always an error, whatever the prop:
  the part no longer does what its props say. React's own line is narrower: it logs nearly
  every development message with `console.error`, advice included (a controlled input switching
  mode, a missing `key`, an unknown DOM prop), and keeps `console.warn` for a deprecated name
  that still works (the renamed `componentWill*` lifecycles). The library agrees with React on
  misuse and on deprecations, and is deliberately wider with `console.warn` for the rest of its
  advice, so that a test suite that fails on `console.error` fails only on misuse. The
  messages of 2.3.1 and 2.4.3 follow it: a `useActionState` dispatch passed as an action prop
  is an error, a failed action without an `ActionErrorProvider` and a `details.reject()` on a
  fact are advice, and the note that a dispatch took the event path is a `console.info`, the
  only one in the library, because nothing is wrong.
  A test spies on the matching method (`silenceErrors` / `silenceWarnings`, testing.md 10.2).
- **A missing owner throws; a misplaced part warns.** A part rendered outside its Root throws,
  in every build, one sentence: `` `<Component>.<Part> must be rendered inside a
  <Component>.Root.` `` (the owner's name where it is not a Root). A part inside its Root but in
  the wrong container (`MultiSelect.Option` outside the `List`, `Menu.Trigger` in a submenu)
  still renders and warns in development.
- **A warning names the part**: the prefix is `<Component>.<Part>: ` (the component alone for a
  single-element one), never the bare component name for a multi-part component.
- **A part the consumer must name warns when it has no accessible name** (`use-name-warning.ts`,
  resolving `aria-label`, `aria-labelledby`, a `<label for>` and a wrapping `<label>`): every
  form control and every group that has no `Label` part to do it (TextField, `NumberField.Input`
  without a `NumberField.Label`, Select, Checkbox, Switch, a RadioGroup or CheckboxGroup without
  a `Label` or `aria-label`, `ToggleGroup.Root`, an OTPField input, a Slider thumb, the
  Combobox and MultiSelect parts that need one).
- **Two copies of the library warn once per page** (`use-copy-check.ts`, called by `useRender`,
  development only): when parts of two copies are mounted at the same time, `console.error`
  names the Vite + React Server Components cause and its `optimizeDeps.exclude` workaround
  (#219). The copies meet in a registry on `globalThis` under
  `Symbol.for("@funstack/ui/mounted-copies")` (a `Map` of copy token to mounted-part count and
  a `warned` flag; its shape is shared across versions, so it only grows compatibly). Nothing
  but the warning reads it. Mounted parts are counted, not loaded copies, so a server render,
  modules loaded again by a test and an HMR update that swaps the parts in one commit do not
  warn; directive-free parts do not register. Its message is the one exception to "a warning
  names the part": no single part warns, so the prefix is the package, `@funstack/ui: `. It
  says "if parts of the two copies are nested or share a page": two separately bundled apps on
  one page (an embedded widget, micro-frontends) warn too, and there is no opt-out (development
  only, once per page).
- **A Popup inside a `<p>` warns** (`paragraph-break.ts`, from the element checks of
  `usePopoverPopup`, `useDialogPopup` and `Tooltip.Popup`: every Popup), once per instance, in
  development (#221). The check is the HTML parser's rule, not the content model: the Popup's
  element is one whose start tag closes a paragraph (`<div>`, `<dialog>`, ...) and a `<p>` is an
  ancestor in button scope (a `<button>`, `<td>`, `<object>`, ... or an SVG / MathML element
  ends the search). That is exactly the server HTML that parses into another tree and fails
  hydration (React #418). A `<div>` in a `<span>`, an `<h2>` or a `<button>` is invalid HTML
  too, but parses as written and hydrates, so it does not warn; a Tooltip or HoverCard Popup
  rendered as a `<span>` never warns. The message names the fix: `render={<span />}` where the
  part allows it, otherwise a `<div>` for the text or the Popup after the `<p>`.
- **A closed popup that an author `display` shows warns**
  (`internal/overlay/closed-display-check.ts`, from `usePopoverPopup`, `useDialogPopup`,
  `Tooltip.Popup` and `Toast.Viewport`: every element the library hides with the UA
  `display: none` of a popover that is not `:popover-open` or a `<dialog>` that is not open), in
  development, as an error: the user sees a popup that is closed (#284). Once per part and cause
  (the `style` prop or a stylesheet; `warnOnce`), not per element: the rows of a list repeat one
  mistake, and a hydrated Toast region is replaced by its portalled one (#298). The check reads
  `getComputedStyle(element).display` when the element attaches (after the commit when it
  attaches outside the document, as Toast's region in its portal host) and after each close (the
  popover's `toggle` to `closed`, the `close` of a `<dialog>` that is not a popover), only while
  the element is still closed. A close waits first for the element's own running finite
  animations (a paused or infinite one is no exit; a `transition-behavior: allow-discrete` exit
  keeps `display` until it ends; a view transition does not touch the element's `display`), then
  reads. Not checked: an engine without the Popover API (nothing hides the popover there), an
  element whose document has no window, a `display` of `none` or `""`. The message names the
  source (the `style` prop, or a stylesheet rule) and the fix, `:popover-open` (`:open` for a
  `<dialog>`).
- **A `Tabs.Indicator` with no width or no height hints** (`tabs/use-indicator-check.ts`, #298):
  advice (`console.warn`, `adviseOnce`, once per page), since the Tabs work and only the
  decoration is missing. A layout effect on whether the Indicator is shown reads it at mount and
  when a selection appears, through a stable callback ref (a consumer's callback ref is attached
  as in production), after its own running finite animations (an entry from `@starting-style`;
  an infinite `[data-pending]` pulse is not waited on). It hints when the engine has CSS anchor
  positioning, the Indicator computes a `display` other than `none` and a `position` of
  `absolute` or `fixed`, its parent has a box (not in a hidden subtree), nothing else can draw
  the marker (no child nodes, no `::before` / `::after` content, no `box-shadow`, no visible
  `outline`), and its border box has zero width or height: the usual `position: absolute;
  bottom: 0; height: 2px` without `left: anchor(left); width: anchor-size(width)`. The message
  names the missing dimension and both orientations' fix.

---

## 10. Testing conventions

Moved to `design/testing.md`, same numbers (10.1 required coverage per component, 10.2 shared
helpers). In one line: every component test file has one row per area of the coverage table,
in jsdom unless only a browser can observe it.

---

## 11. Built-in strings

The library ships no CSS and, until Combobox, shipped no text. It now ships **one kind of
text**: strings assistive technology needs that a consumer could forget to supply (Combobox's
result-count announcement through `ariaNotify`). Rules:

- A built-in string exists only where its absence is an accessibility gap, never for visible
  UI (no "Loading…" labels, no placeholder text, no button captions).
- The default is **English**, written in the component's design doc and its props table, so a
  consumer can see what will be announced.
- It is **always overridable** through a prop that takes a **function** of the relevant state
  (`announce(count, state)`), never a plain string, so a localised message can depend on
  pluralisation and state; returning `null` announces nothing.
- **`state` is the state after the event**, in every such function: what the parts render once the change the
  message is about has been applied, the optimistic value included. A removal's state no longer has the removed
  entry (`removing` lists it, a Combobox's `value` lacks it); a stepped number's state has the new number. What
  changed is the first argument, so the state before can be derived, and a message about what is left ("2 labels
  left") needs no arithmetic. The functions: `announce` (Combobox, NumberField, DateField, DatePicker, Calendar,
  FileUpload), `announceRemoved` (Combobox, TagGroup), `announceSort` (Grid). Toast's `announce(toast)` has no state.
- The library ships **no locale mechanism** (no provider, no `lang` detection): localisation is
  the consumer passing the function, and the docs show the one-liner next to every example.
- Toast adds two: the announcement default (the `textContent` of `Toast.Title` and
  `Toast.Description`, a function of the toast, overridable through `announce(toast)` per toast
  or per Viewport, `null` for silence) and the region's accessible name `"Notifications (F8)"`
  (following `hotkey`). The name is **static**, so its override is the ordinary `aria-label`
  pass-through rather than a function prop: the function form exists for strings that depend on
  state, and a label with no state would only add a prop.
- Combobox in multiple mode adds one: the removal announcement (`"Japan removed"`, the removed
  chips' labels joined with `", "`), overridable through `announceRemoved(labels, state)`,
  `null` for silence (`design/components/combobox.md` 15.7).
- TagGroup uses the same removal announcement (`"bug removed"`), overridable through
  `announceRemoved(labels, state)` on `TagGroup.Root` (`design/components/tag-group.md` 6).
- Field adds **no** string: `Field.Error`'s default text is the browser's own localised
  `validationMessage` (a platform string, not a library one), and the override is the function
  form of `children` (`({ validity, messages }) => …`), per `ValidityState` key.
- Progress and Meter add **no** string either: the default `aria-valuetext` is
  `Intl.NumberFormat`'s localised output (a platform string, like Field's `validationMessage`),
  there is no default text while indeterminate, and the override is `getAriaValueText(value,
  state)` (function of state), with `format` / `locale` as the serialisable path.
- Calendar adds two **static** strings, `"Previous month"` and `"Next month"` (the default
  `aria-label`s of `Calendar.Previous` and `Calendar.Next`), overridden through `aria-label` /
  `aria-labelledby`. Every other text of a Calendar is `Intl`'s (`design/dates.md` 18.5), except one in
  range mode: `"Start: Sunday, January 10, 2027. Choose the end date."`, announced after the first pick, overridden through
  `announce({ start, end }, state)`, `null` for silence (`design/components/calendar.md` 6).
- DatePicker adds one **static** string, `"Choose date"` (the default `aria-label` of
  `DatePicker.Trigger`), overridden through `aria-label` / `aria-labelledby`. DateField adds
  none: its format message is the browser's and its announcement is `Intl`'s
  (`design/components/date-field.md` 5, 6).
- Combobox adds one **fallback**: `"Select an option from the list."`, the message of a search
  text that refuses a form (`design/components/combobox.md` 11.1.1). The message is the
  browser's own for an empty required `<select>`, in its language; the fallback is only for a
  browser that gives none, and has no prop. A Field replaces either through `Field.Error`.
- NumberField adds two **static** strings, `"Increase"` and `"Decrease"` (the buttons'
  default `aria-label`s), overridden through the ordinary `aria-label` / `aria-labelledby`
  pass-through (Toast's region-name rule); the announced stepped value is the formatted text,
  not a library string, overridable through `announce(value, state)`; no `aria-roledescription`
  and no string for it.
- FileUpload adds four announcements (files added, refused, removed, uploads ended), overridable through one
  `announce(event, state)`, `null` for silence. The one for refused files is also the Field's error, as a refusal
  message: the one built-in string that is visible, because a refused file leaves nothing else on screen. It adds two
  **fallbacks** with no prop, as Combobox's: `"Remove the files that were not uploaded, or try again."` and
  `"Wait until the files are uploaded."`, the messages of a form it refuses; a Field replaces them through
  `Field.Error` (`design/components/file-upload.md` 7, 11).

---

## 12. Shipped functional CSS

Moved to `design/placement.md`, same number (and 12.1, inline styles under a strict
`style-src-attr`). In one line: the library ships no visual CSS; a part may render a hoisted
`<style>` of selector-less at-rules for placement and interaction timing, `@funstack/ui/csp`
exports the hashes and the nonce provider for it, and the provider's
`inlineStyles="after-hydration"` keeps every library `style` out of server-rendered HTML.

---

## 13. Anchored placement

Moved to `design/placement.md`, same numbers (13.1 keyword policy, 13.2 resolved placement,
13.3 the Firefox parent-direction bug, 13.4 placement at a point, 13.5). In one line: top-layer
popups are placed by CSS Anchor Positioning with physical and `self-*` keywords only, and
`data-side` / `data-align` report the resolved placement while the popup is shown.

## 14. Direction and locale

The audit, the options that were rejected and the prior art are in `design/direction-locale.md`.

### 14.1 Direction

1. **One source.** Direction is the computed CSS `direction` of an element. The library has no
   direction provider, no `dir` prop of its own and no default. A consumer sets direction the
   way the platform does: `dir` on `<html>`, on a container, or on a part through the native
   pass-through (1.5), and the library follows. A subtree with another direction (an RTL island
   in an LTR page) needs nothing more.
2. **Read at the event.** `getComputedStyle(element).direction` is read in the handler of the
   event it affects: each `keydown`, each press of a gesture (once per gesture), each open of a
   point-placed popup. Never during render and never stored between events: the direction may
   come from any ancestor and change at any time. Nothing in rendered markup depends on it.
3. **Which element.** The element whose inline axis orders what the key moves: the container
   for a move between items (the Tabs List, the ToggleGroup or Toolbar Root, a menu popup), the
   control for a move of a value (the Slider input), the surface for a gesture (the Slider
   Track, the Drawer dialog).
4. **Only the inline axis mirrors.** ArrowLeft / ArrowRight swap under `rtl` for a horizontal
   orientation. ArrowUp / ArrowDown, Home / End and vertical orientations do not.
   `internal/arrow-keys.ts` is the one mapping for navigation between items. `writing-mode` is
   not read.
5. **Placement is CSS.** Direction-following placement uses `self-*` keywords and logical
   properties, never a JS read that picks a physical side (13.1). The point-placed menu of 13.4
   is the one exception, because it has no anchor.
6. **Side names.** A prop that names a side or a swipe direction offers `inline-start` /
   `inline-end` next to the physical values (Popover and Drawer `side`), so a consumer writes
   RTL-safe code without knowing the direction.
7. **Native keys stay native.** Where the browser handles the keys of a native control and
   engines disagree under RTL, the component's design records the difference, the docs state
   it, and the tests assert it per engine; the library installs no handler to even it out.
   RadioGroup's arrows in WebKit, which neither mirror nor wrap, are the case
   (`design/components/radio-group.md` 8). Slider is the recorded exception
   (`design/components/slider.md` 7): there the value moved against the drawn track, and the
   component already handled those keys for the vertical orientation.
8. **A component whose content has a direction of its own sets it.** `OTPField.Root` renders
   `dir="ltr"` unless the consumer passes `dir`: a code is read left to right in every locale
   (`design/components/otp-field.md` 4.4). This is an attribute on the library's own element,
   so rules 1 and 2 hold: everything inside reads the direction the attribute produces.

### 14.2 Locale

1. **`locale` is a prop of the Root** of a component that formats or parses (NumberField,
   Progress, Meter): `locale?: string | readonly string[]`, what the `Intl` constructors take.
   Plain data, so a Server Component passes it and a directive-free Root (7.1) uses it. Parts
   get the formatter from the component's own context.
2. **The default is the runtime's locale** (`undefined` to `Intl`), on the server and on the
   client. It suits client-only rendering; the docs of every such component say to pass
   `locale` when the page is server-rendered, because the server's and the browser's locales
   can differ and the text would mismatch at hydration. A client Root warns in development when
   `<html lang>` names another language than the resolved locale and no `locale` was given
   (`design/components/number-field.md` 5.1); a directive-free Root has no effect to warn from.
3. **No locale provider, no `lang` detection, no `navigator.language`.** A context could not be
   read by a directive-free Root rendered by a Server Component, and an app that localises
   already has a locale source to pass. Section 11 states the same for built-in strings.
4. **Locale does not set direction.** They are independent: direction is CSS (14.1).
5. **The date components keep rules 1 and 3** (`design/dates.md` 18.5): `Calendar.Root`,
   `DateField.Root` and `DatePicker.Root` take `locale`, and a DatePicker passes its own to its
   field and its calendar. Their Roots are client components, so a provider would be possible;
   nothing in them needs one.

## 15. Escape handled in JS

Where the platform gives no close watcher (a non-modal dialog, a `manual` popover, the Toast
region, a held Menubar Trigger), the library's `keydown` listener acts on an Escape only when it
is a close request:

1. **`key === "Escape"`, not part of an IME composition**: `isComposing` is false **and**
   `keyCode !== 229` (WebKit fires `compositionend` before the key that ends a composition, so
   that keydown has `isComposing === false`; NumberField's and Combobox's guard). Escape during a
   composition cancels the composition only.
2. **Not already consumed**: not `defaultPrevented`, and not taken by another layer of the
   library (rule 3). Innermost first: a handler or layer inside that consumed the Escape (a
   Combobox chip, a Tooltip that closed on it, an input that clears itself, a TextField,
   NumberField or Combobox input that reverted its edited text) prevented it, and
   nothing outside acts on it. A prevented `keydown` is also no close request for a modal
   dialog's or an `auto` popover's close watcher.
3. **A listener that closes something shown on it, or consumes it, prevents it**
   (`consumeEscape(event)`: `preventDefault()` while the event is still being dispatched,
   plus a mark the other layers read; after the dispatch only the mark is set, and
   `defaultPrevented` stays as the page left it), so an enclosing layer stays open and a second
   Escape reaches it (a Combobox chip consumes its Escape: it moves focus to the Input). One
   that closes nothing shown (a Trigger cancelling a coming open, a HoverCard open nobody
   sees yet, the Menubar ending menu mode) leaves it alone.
4. **The signal is `preventDefault()`, never `stopPropagation()`**, as for a close watcher.
   So a layer does not act in the listener that hears the Escape. It **records** the event
   there, in the capture phase, and **decides last**:
   `decideEscapeLast(event, decide, options?)`.
   - *Record.* A layer the Escape must come from (the non-modal Dialog, a toast, a Trigger
     with a coming open) listens on its own element, in capture. A layer that closes on
     Escape wherever focus is (a shown or coming HoverCard, a shown Tooltip) listens on the
     window, in capture, while it is intended open, and records with `{ global: true }`.
     The record step runs `isEscapeRequest` and takes the **snapshot of what the layer
     stands down for**: a layer inside it with a close watcher (an `auto` / `hint` popover, a
     modal dialog), which closes after the dispatch and would look closed later
     (`internal/overlay/open-layer.ts` `containsOpenLayer`; Dialog's own check in
     `dialog.md` 2.6).
   - *Decide.* Once per event, for all its recorded layers together: in a bubble `keydown`
     listener added to the window for this event only (after every element, document and
     earlier window listener), or, when a `stopPropagation()` kept the event from the
     window, after the dispatch has ended (`afterDispatch`, 3.8 rule 5). Each layer's
     `decide` is called only while the Escape is still a request (rule 2), so one Escape
     closes one layer. A listener keeps its pending decisions in a holder
     (`createEscapeRecord()`: `record(event, decide, options?)` and `cancel()`): the same
     event recorded twice by one listener is one record, a new Escape does not cancel a
     record that is still pending, and the listener's cleanup cancels them all. When every
     layer of an event has cancelled, the window listener and the late path are removed at
     once.
   - *Earlier Escapes first.* On the late path a second Escape can be dispatched before the
     first one's task has decided. The first `isEscapeRequest` call on the new Escape (a
     layer's record step, or a part that acts on itself: TextField, NumberField, the
     Menubar) then decides the earlier pending Escapes whose dispatch is over, in the order they were recorded,
     each in the order below, as their tasks would have. So each Escape closes one layer,
     and the second one's record step (a layer's open state, its stand-down snapshot) reads
     the layers the first one closed: two quick Escapes close two layers, innermost first.
     An Escape dispatched from inside another's dispatch leaves that one pending.
   - *Order.* Three groups. First the **cancels**: a decider that closes nothing shown and
     never consumes (a Trigger cancelling its coming open), recorded with `{ cancel: true }`.
     Then the global layers, in the order they were recorded (the order they opened). Then
     the layers the Escape came from, **innermost first** (the reverse of the capture
     order). A cancel goes first because rule 3 leaves the event alone for it and so must
     the other layers leave it alone: a Tooltip that closes on the same Escape and consumes
     it must not keep the card on the focused Trigger coming. A page's `preventDefault()`
     still stops a cancel (rule 2 is checked before every decider). A hint that is showing
     goes before the surface under it, wherever it is; among surfaces the DOM decides. A global layer that contains the layer the Escape
     belongs to stands down by its snapshot (a HoverCard with a Tooltip, a popover or a
     dialog inside, `design/components/hover-card.md` 2.6).

   A part that handles a key **on itself** (the Combobox chip that has focus, the Menubar's
   held Trigger, a disabled button with nothing inside to stop the event, a TextField, the
   NumberField Input or the Combobox Input with edited text) acts in its own handler: it is the innermost by
   construction. So a draft is reverted before any recorded layer decides, a hint that is
   showing included: the Tooltip stays for that Escape and closes on the next.

**Edited text reverted on Escape** (TextField, NumberField, Combobox). An input whose text is
the user's unsaved edit of a value reverts it on an Escape request (rules 1 and 2) when the
text differs from the text of the shown value, and consumes the key (rule 3). With no edit, or
one that shows the same text, the Escape is not the input's: nothing is consumed and the
enclosing layer closes. The revert cancels nothing in flight.

- **TextField, NumberField**: the text is a library draft. The revert drops the draft and
  dispatches nothing.
- **Combobox**: the text is the urgent `inputValue`, and "the text of the shown value" is
  the committed value's text, in both modes. Single selection: the label of the optimistic
  selection, the committed custom value with `allowCustomValue`, or `""` with no selection.
  In multiple mode: `""`, since the values are the chips and the text is a search, so Escape
  clears leftover search text. It is not "what a blur would leave": with `allowCustomValue` a
  blur commits the typed text, while Escape goes back to the committed value, as a TextField's
  revert does. The rule applies **while the listbox is closed and no open is on its way**.
  While the listbox is open, Escape is the listbox's (its close watcher closes it and the text
  stays). **An open that is requested but not shown yet** (intended open, committed closed:
  the keystroke's own open still rendering, a slow `openChangeAction`) **counts as shown**:
  the Escape is the listbox's there too, it cancels the coming open with a close request
  (`openChangeAction(false)`, `reason: "activate"`, since nothing was shown and so nothing was
  dismissed), the text stays and the key is consumed (rule 3). Otherwise the text would
  revert and the listbox would then appear over it. So the sequence is the same either way:
  the first Escape closes the listbox or cancels its open, the second reverts the text, the
  next reaches the enclosing layer. The revert is an urgent write reported to
  `onInputValueChange` with `reason: "dismiss"`, the reason the blur revert uses, and no value
  is dispatched. It never clears the selection (`design/components/combobox.md` 8).

`internal/escape-key.ts` holds all of it: `isEscapeRequest` (rules 1 and 2),
`consumeEscape` (rule 3), `decideEscapeLast` and `createEscapeRecord` (rule 4), and
`isComposingKey` for rule 1
alone: the **one** IME guard of every key handler in the library (the listbox, chip, TextField
and NumberField keys). It covers `isComposing`, `keyCode === 229` and `key === "Process"`; no
handler spells the test itself.

Two limits, which a page cannot do better on without a close watcher. On the late path
(propagation was stopped) the event can no longer be prevented, so a layer **with a close
watcher** that encloses the one that closed (a modal dialog, an `auto` popover) closes on the
same Escape; the library's own layers still see the mark. And a **capture-phase**
`stopPropagation()` above a layer's element hides the event from its record step, as it hides
it from everything inside; the window listeners of the global layers run before any such
listener except another one on the window.

**Against the native close watchers** (a modal `<dialog>`, `auto` and `hint` popovers,
`closedby`), which are the engine's and which the library does not second-guess: rules 2 and
3 are theirs (a canceled `keydown` is no close request). So is their grouping: close watchers
established before the user's first interaction share one group, and one Escape closes all the
layers of that group (3.9.16, the Escape row; the library does not cancel Escapes to undo it). Rule 1 is theirs for the Escape an
IME takes: Chromium, driven through CDP, delivers it as `keyCode` 229 with `isComposing` and
runs no close request (a modal dialog and an `auto` popover stay open). It is **deliberately
stricter** in one case: an Escape the IME did not take while a composition is active
(`keyCode` 27, `isComposing` true) ends the composition and, in Chromium, also closes the
modal dialog or popover; the library's listeners skip it, so text being composed is not lost
to a close, and the next Escape closes. Firefox and WebKit could not be driven with an IME
and are not recorded.

## 16. Event log

Logging and analytics observe the library through one app-level channel. A component prop
either decides (an action) or is told (an `on*` handler, an action told a fact), and no prop exists only to
observe: an action prop added to log would make the part wait for every pending action in the
app (2.3 item 5). React has the same split for
rendering (`<Profiler onRender>`) and errors (the root's `onCaughtError`).

```tsx
import { EventLogProvider } from "@funstack/ui/event-log";

<EventLogProvider onEvent={(entry) => analytics.track(entry)}>
  <App />
</EventLogProvider>
```

### 16.1 The provider

```ts
interface EventLogProviderProps {
  /** Called with every entry from a state owner below this provider. */
  onEvent?: (entry: EventLogEntry) => void;
  /** A label: the entries from below carry it in `scope`. */
  id?: string;
  /**
   * The entries of the owners below carry the text the user typed (16.7). Default: inherited
   * from the provider above; `false` at the top.
   */
  typedValues?: boolean;
  children?: ReactNode;
}
```

A client module with its own subpath, `@funstack/ui/event-log`, also exported from the root
entry, as `CSPProvider` is (9.2). Every prop is optional: a provider with only `id` labels, one
with only `onEvent` listens, one with only `typedValues` marks the controls whose text may be
logged. No part has a prop for the log, and no part behaves differently under a provider.

`onEvent` follows the handler rule of 2.1: synchronous, outside any transition (a `setState` in
it is urgent), not awaited, the return value not read; a throw or a rejected promise goes to
`reportError` and the part goes on.

### 16.2 The entry

```ts
interface EventLogEntry {
  /** Asked (where the owner's action is called as a request) or told (where it is told a fact). */
  readonly kind: "request" | "fact";
  /** The component as imported: "Menu", "AlertDialog", "NavigationMenu", "Checkbox". */
  readonly component: string;
  /** The state, named as its controlled prop: "open", "value", "checked", "pressed", "sort". */
  readonly state: string;
  /**
   * The value asked for or reported, as the state's action receives it: `true` / `false`, an
   * item's value or `null`, an array of them, a number. Absent when it is withheld (16.7).
   */
  readonly value?: unknown;
  /** A set-valued state only: the items this change added (2.2). Absent when withheld (16.7). */
  readonly added?: readonly string[];
  /** A set-valued state only: the items this change removed (2.2). Absent when withheld (16.7). */
  readonly removed?: readonly string[];
  /** Why (2.2). */
  readonly reason: ChangeReason;
  /** The `id`s of the providers above the owner, outermost first. */
  readonly scope: readonly string[];
}
```

1. **Plain data.** Strings, numbers, booleans, `null`, arrays of them and, for Grid's `sort`,
   one object of two strings: no DOM event, no element, no function, no `details`. An entry can
   be stored, posted and passed to a Server Function as it is. Its arrays and Grid's sort
   object are copies, made only when a provider listens: an `onEvent` that edits an entry (to
   redact it in place) cannot change the state, the action's arguments or the `details`. The
   type is `readonly` all the same, because every `onEvent` above receives the same entry.
2. **One entry per call the library makes or would make.** A `"request"` entry is emitted
   exactly where the owner's `<state>ChangeAction` is called, or would be if it were passed; a
   `"fact"` entry where an overlay's `openChangeAction` is told a fact, or would be, with the
   same `kind` as that call's `details` (3.9.1). With nobody to ask, an entry is filed where the
   rules already file the change: an uncontrolled owner's urgent write (2.3) is a
   request. A Root in JS-free mode has no callback and the library makes no call: what the
   browser did there is a fact, an open included (16.6, 16.8). **No change is reported twice.**
   A request the owner drops (the value is already intended, a disabled or read-only control)
   has no entry.
3. **`kind` + `component` + `state` name one prop of one part**, so the entry needs neither:
   `{ kind: "request", component: "Menu", state: "open" }` is `Menu.Root`'s `openChangeAction`,
   `{ kind: "request", component: "Menu", state: "checked" }` is `Menu.CheckboxItem`'s
   `checkedChangeAction`, and the docs of that prop say when the entry occurs and with which
   `reason`. For a control with a commit action (Slider, NumberField, TextField) the request of
   `value` is `valueCommitAction`: the steps have no entry (16.5). A component is covered only
   while this holds for it.
4. **A request entry is an attempt.** It is emitted before the action is called, so a request
   that the action rejects or refuses (`details.reject()`, `details.keepDraft()`), that a
   controlled parent does not adopt or that a later request or a fact supersedes was still
   logged. The log has no outcome entries: an outcome exists only where an action or a
   controlled parent decides it, and that is the app's own code, already on the awaited path,
   which can log there at no cost. So the revert of a rejected request is not logged either
   (the `"dismiss"` step a Slider or a NumberField sends after a rejected commit is a step).
5. **It may grow.** Fields and values of `kind` may be added. A consumer checks `kind` first,
   ignores an entry whose `kind` it does not know, and ignores fields it does not know; the
   docs say so next to the type. `component` and `state` are typed `string` so that covering a
   component is not a type change. `component` and `scope` are the fields every kind will
   have: a kind added later (16.5, pure triggers) need not have `state` or `value`, and is
   added to the type as a member of a union on `kind`, so code that checked `kind` first keeps
   compiling.
6. **Not in the entry**, by decision: the part and prop names (item 3), the DOM event, the
   component's `details` fields other than `reason`, `added` and `removed` (`valid`,
   `returnValue`, `source`, `custom`: a dialog whose result matters has an action that receives
   it), and whether the request succeeded (item 4). `value` is absent where 16.7 withholds it.

### 16.3 Identity: `scope`

An entry says which instance it came from through `scope` alone, and the app sets it, as it
sets `<Profiler id>`:

```tsx
<EventLogProvider onEvent={track}>
  <EventLogProvider id="orders">
    {rows.map((row) => (
      <EventLogProvider key={row.id} id={`row:${row.id}`}>
        <RowMenu row={row} />
      </EventLogProvider>
    ))}
  </EventLogProvider>
</EventLogProvider>
// A row's menu: { kind: "request", component: "Menu", state: "open", value: true,
//                 reason: "activate", scope: ["orders", "row:42"] }
```

- **An `id`-only provider is the label**, and it is meant to be used per instance: per row,
  per card, around one Dialog. Its props are serialisable, so a Server Component can render it.
- **What it costs**: one component and one context provider, no DOM. Its context value is
  memoised on `id` and the parent's value, and `onEvent` is read through a ref, so a provider
  re-renders nothing below it when it re-renders, also with a new `onEvent` function each time.
  Only a changed `id` re-renders the state owners below (they read the context); key the
  provider with the instance so the `id` never changes.
- **`scope` is one frozen array per provider**, shared by every entry from below it; no array
  is built per entry. A provider without `id` passes its parent's on.
- **A popup's content is in its Root's scope**: context follows the React tree through the top
  layer and portals. Two menus in one scope are told apart by one more provider, not by a field.
- **A submenu is the common case of that.** A submenu is a `Menu.Root` in its parent's scope,
  so its entries equal the parent's (`component: "Menu"`, the same `scope`). An `id`-only
  provider around the submenu's Root labels it and every submenu inside it; the parent menu's
  entries do not carry the label. The provider renders no element, so the submenu is still an
  item of its parent menu. There is no `submenu` or depth field: every entry belongs to a
  component root, and the instance is the app's to name.
- **Items.** Where the Root owns the state, the entry names the item in its value: an
  Accordion's, a ToggleGroup's or a CheckboxGroup's item is the string in `value`, `added` and
  `removed`, a tab or a radio is `value`, a Tree's branch is in the `open` entry's `added` or
  `removed`. No provider is needed to tell such items apart. Where an item owns its state
  (`NavigationMenu.Item`'s `open`, `Menu.CheckboxItem`'s `checked`), its entries equal its
  siblings', as two menus' do, and an `id`-only provider around the item labels it (it renders
  no element, so the item keeps its place in the list or the menu).
- No `id` prop on parts, and no element in the entry (most owners render none).

```tsx
<Menu.Popup>
  <Menu.Item action={rename}>Rename</Menu.Item>
  <EventLogProvider id="report">
    <Menu.Root>
      <Menu.SubmenuTrigger>Report an issue</Menu.SubmenuTrigger>
      <Menu.Popup>…</Menu.Popup>
    </Menu.Root>
  </EventLogProvider>
</Menu.Popup>
// The row's menu: scope ["orders", "row:42"]; its submenu: ["orders", "row:42", "report"]
```

### 16.4 Timing and delivery

- **Emitted synchronously where the request is dispatched or the fact is reported**,
  immediately before the owner's own callback would be called: a request before the transition
  is started or the urgent write made, a fact before the action is told. Entries are in causal
  order.
- **Never a path, never a mode.** A provider is not an action prop (2.3): an uncontrolled owner
  with no action stays on the urgent path under it, and a JS-free Root stays JS-free (3.9.11).
- **Not always in a DOM event**: a popup found open at hydration is emitted from the mount
  effect (`reason: "platform"`), and so is a value found changed there (a box checked, an
  option picked or text typed before hydration, restored form state: the `"platform"` dispatch
  of mount reconciliation, 3.5); a HoverCard open from its timer, a Close part's close after
  its own `action` settled. A form reset is emitted in the form's `reset` event, one entry per
  control whose value it changes.
- **Nested providers bubble.** Every provider above the owner with an `onEvent` is called with
  the same entry object, innermost first. Nothing stops it: a feature's logger cannot hide
  entries from the app's.
- **Outside every provider**: nothing is emitted and nothing is built. The owner reads one
  context that is `null`; a dispatch costs one check. There is no global listener.
- **Per owner, never per item.** The context is read by the part that owns the state (a Root;
  `Menu.CheckboxItem`, `Menu.RadioGroup` and `NavigationMenu.Item` for theirs) and by no
  Option, Row, Cell, Tab or Thumb, so a collection of 3,000 items pays one read. Under a
  provider that listens, an entry is built per dispatch, not per item: `value`, `added` and
  `removed` are one copy each of the arrays the action receives (16.2 item 1). Under a
  provider nobody listens to (`id` only), no entry and no array is built.
- **On the server** nothing is emitted, and nothing for what happens in the page before the
  owner hydrates. **JS-free mode** emits facts from the element's platform events once it has
  hydrated, and no request (16.6, 16.8).
- **A Server Function as `onEvent`** works, since an entry is plain data, and is not awaited.
  It costs one network call per entry, and a framework may run such calls one at a time; an
  app with more than a few entries batches them in a client function instead.

### 16.5 Coverage

**Every entry belongs to a component, not to a part**: it says that a state of the component
was asked to change (`"request"`) or has changed (`"fact"`), and `reason` says how. The entry
has no `part` field. The log covers every state a component owns and asks about: each
`<state>ChangeAction` and `<state>CommitAction` of the library, and the facts of an overlay's
`open`. The table below is the complete list; a state that is not in it has no entry.

#### The overlays' `open`

The ten owners of an overlay's `open` (the list of 2.1), with `state: "open"`:

| `kind` | Emitted | `value` |
| --- | --- | --- |
| `"request"` | Every dispatch of the Root (3.9): an open, and a close a part asks for (Trigger, item, Close, Form, a key), a popup found open at hydration (3.9.12), a close the library holds (`reason: "dismiss"`, 3.9.2). With or without `openChangeAction`. | `true` or `false` |
| `"fact"` | Every fact (3.9.2): Escape, light dismiss, focus leaving, a swipe, a consumer's own invoker. With or without `openChangeAction`. | `false` |
| `"fact"` | A Root in JS-free mode (3.9.11), after hydration: every open and every close the browser performed (16.6). | `true` or `false` |

`component` is the namespace the consumer imported: an `AlertDialog` and a `Drawer` report their
own name, a context menu and a submenu report `"Menu"` (each is a `Menu.Root`), and
`NavigationMenu`'s entries are its `Item`'s. A part's close that a dismissal overtakes (3.9.5)
is two entries, a request and then a fact: two calls were made.

#### The other states

Each row is one `"request"` entry per dispatch of the owner, with or without the action prop,
controlled or not: a user's change, a form reset and a value found at mount (`reason:
"platform"`). `reason` is the `details.reason` of that dispatch. None of these states is
told a fact, so in library mode none has a `"fact"` entry.

| `component` | `state` | The request is | `value` | `added` / `removed` |
| --- | --- | --- | --- | --- |
| `Collapsible` | `open` | `Collapsible.Root` `openChangeAction` | `boolean` | |
| `Accordion` | `value` | `Accordion.Root` `valueChangeAction` | `string[]`; with `exclusive`, `string \| null` | yes, both modes |
| `Tabs` | `value` | `Tabs.Root` `valueChangeAction` | `string` | |
| `Toggle` | `pressed` | `pressedChangeAction` | `boolean` | |
| `ToggleGroup` | `value` | `ToggleGroup.Root` `valueChangeAction` | `string[]`; with `exclusive`, `string \| null` | yes, both modes |
| `Checkbox` | `checked` | `checkedChangeAction` | `boolean` | |
| `Switch` | `checked` | `checkedChangeAction` | `boolean` | |
| `CheckboxGroup` | `value` | `CheckboxGroup.Root` `valueChangeAction` (an Item, the Parent, a reset: one entry each) | `string[]` | yes |
| `RadioGroup` | `value` | `RadioGroup.Root` `valueChangeAction` | `string \| null` | |
| `Select` | `value` | `Select.Root` `valueChangeAction` | `string` | |
| `MultiSelect` | `value` | `MultiSelect.Root` `valueChangeAction` | `string[]` | yes |
| `Combobox` | `value` | `Combobox.Root` `valueChangeAction` | `string \| null`; `"multiple"`: `string[]`. With `allowCustomValue`: typed (16.7), all three fields only when asked for | `"multiple"` only |
| `Listbox` | `value` | `Listbox.Root` `valueChangeAction` | `string \| null`; `"multiple"`: `string[]` | `"multiple"` only |
| `Tree` | `value` | `Tree.Root` `valueChangeAction` | `string \| null`; `"multiple"`: `string[]` | `"multiple"` only |
| `Tree` | `open` | `Tree.Root` `openChangeAction` | `string[]` (the open branches) | yes |
| `Grid` | `value` | `Grid.Root` `valueChangeAction` | `string \| null`; `"multiple"`: `string[]` | `"multiple"` only |
| `Grid` | `sort` | `Grid.Root` `sortChangeAction` | `{ column, direction } \| null` | |
| `Calendar` | `value` | `Calendar.Root` `valueChangeAction` | `string \| null`, the ISO string of the day (the action receives a `Temporal.PlainDate`) | |
| `DateField` | `value` | `DateField.Root` `valueChangeAction` | typed (16.7): `string \| null`, the ISO string, when asked for | |
| `DatePicker` | `value` | `DatePicker.Root` `valueChangeAction` (typed or picked) | typed (16.7), a picked day too: as `DateField` | |
| `Menu` | `checked` | `Menu.CheckboxItem` `checkedChangeAction` | `boolean` | |
| `Menu` | `value` | `Menu.RadioGroup` `valueChangeAction` | `string` | |
| `Slider` | `value` | `Slider.Root` `valueCommitAction` | `number`; several thumbs: `number[]` | |
| `NumberField` | `value` | `NumberField.Root` `valueCommitAction` | typed (16.7): `number \| null` when asked for | |
| `TextField` | `value` | `valueCommitAction` | typed (16.7): `string` when asked for | |

- **A continuous control logs its commit, one entry per gesture**: a Slider's drag or key
  press, a NumberField's edit or held step button, a TextField's edit from the first keystroke
  to the blur or the commit key. The steps (`valueChangeAction` of Slider and NumberField) have
  no entry, and neither has the `"dismiss"` step that reverts a rejected commit.
- **A commit of an invalid value has no entry** (3.3.1): nothing is dispatched, with or without a
  commit action.
- **Two states, two entries.** A pick in a Combobox that closes its popup is a `value` request
  and an `open` request; a `Menu.CheckboxItem` that closes its menu is a `checked` request and
  the menu's `open` request. A Tree row logs `open` and `value` apart.
- **`open` is not always a boolean**: `Tree`'s is the list of open branches. A consumer that
  counts overlay opens tests `state === "open"`, `value === true` (a list never is; a checked
  `Checkbox` is `true` too, hence `state`) and `component !== "Collapsible"`.
- **Not a dispatch, not logged**: the value a Select adopts from the browser at mount with
  neither `value` nor `defaultValue` (3.1); a controlled parent changing its prop; a script
  writing `input.checked` or `input.value`, which fires no event.
- **JS-free Collapsible and Accordion** log facts (16.8). The native elements the docs show as
  JS-free form-control recipes (7.3) are not library parts and log nothing.

#### What has no entry

| Not logged | Why |
| --- | --- |
| Pure triggers: `action` (`Button`, `Menu.Item`, the Close parts, `AlertDialog.Action`, `Toast.Action`), `completeAction` (`OTPField.Root`), `removeAction` (`TagGroup.Root`, `FileUpload.Root`), `uploadAction` (`FileUpload.Root`), `Form.Root`'s `action` | **Not in this phase; a later entry kind may cover them.** They have no state to name, several parts of one component have an `action`, and each already has an action of the app's where it is logged at no cost (the trigger is on the awaited path whenever it does anything). The open question for that kind is how a trigger is named without a part field: a name the app gives, or one trigger name per component. Item 5 of 16.2 keeps the entry open for it. |
| `OTPField`'s `value` (`onValueChange`), `Combobox`'s `inputValue` (`onInputValueChange`) | Each call is one keystroke: a step, and steps are not logged. Neither state has a commit: an OTPField's is `completeAction` (a pure trigger, the row above), a Combobox's text ends in a `value` request or in nothing. So no entry ever carries a one-time code or a search text. |
| `Calendar`'s `month` (`onMonthChange`) | Which month is shown is a place in the view, as scroll and the active item are. Nothing is requested: the handler is not awaited and has no `reject`. |
| A toast: `toast()`, `onClose` | A toast is created by a command of the app's and has no controlled state; its `onClose` is a fact with no state (2.1). With the pure triggers, for the later kind. |
| `Tooltip` | No state prop, no action and no handler (2.1). |
| `Field`, `Form` validity; `Avatar`'s image status; `Progress`, `Meter` | Mirrors of a browser fact or of props, with no request and no consumer callback. |
| `Button`, `Toolbar`, `Menubar`, `Separator`, `NavigationMenu.Root` | No state of their own (a Menubar's menus and a NavigationMenu's panels are their Roots' and Items'). |
| The active item, focus, hover, typeahead, a pointer drag in progress, scroll, placement | Not a state with a controlled prop. |

Covering another state is an amendment of this section. The rules any extension keeps:

1. **Item 3 of 16.2 must hold**: one `component` and `state` pair names one prop of one part.
2. **The commit, not the steps**, for a state that changes many times in one gesture.
3. **The value follows 16.7**: a state whose value the user types is withheld by default.

### 16.6 JS-free mode

`Popover.Root`, `Dialog.Root`, `AlertDialog.Root`, `Drawer.Root` and `NavigationMenu.Item` with
none of the four open-state props are in JS-free mode (3.9.11). Under a provider such a Root
logs what the browser did to its popup. Nothing else about it changes: the mode, the server
HTML (the content is in it), the markup, `state.open` (`false`), the props types.

```tsx
<EventLogProvider onEvent={track}>
  <AlertDialog.Root>…</AlertDialog.Root> {/* no open-state prop: JS-free, and logged */}
</EventLogProvider>
// Trigger:           { kind: "fact", component: "AlertDialog", state: "open", value: true,  reason: "activate", scope: [] }
// Cancel or Action:  { kind: "fact", component: "AlertDialog", state: "open", value: false, reason: "activate", scope: [] }
// Escape instead:    { kind: "fact", component: "AlertDialog", state: "open", value: false, reason: "dismiss",  scope: [] }
```

1. **Facts only, opens included.** `kind` says whether the library held the change (3.9.2). In
   library mode it holds every open (a transition, the action may refuse it), so an open is a
   request and an attempt (16.2 item 4). In JS-free mode the invokers are the browser's and the
   library holds nothing, so there is no request entry, and the open is logged when it has
   happened: `kind: "fact"`, `value: true`. It is the one fact with `true` (no action is
   ever told a fact with `true`: this Root has no callback). A consumer that counts opens
   ignores `kind` and tests the rest as 16.5 says.
2. **`reason` is library mode's reason for the same gesture.** In JS-free mode every invoker,
   the library's parts included, is what library mode calls a consumer's own invoker, and the
   close is classified as that row of the component's table is (`popover.md` 2.8, `dialog.md`
   2.7, `navigation-menu.md` 3.3):

   | Change | `reason` |
   | --- | --- |
   | An open by an element that names the popup: the Trigger (an invoker button here), another invoker, interest; the non-modal Dialog Trigger's own `show()` | `"activate"` (library mode routes or dispatches each of these as an `"activate"` request) |
   | An open with no such element: a script's `showPopover()`, `showModal()` or `show()` (3.9.18 item 3) | `"platform"` (library mode routes it as a `"platform"` request) |
   | The popup found open when the Popup mounts (opened before hydration) | `"platform"` |
   | A close by an invoker button (the Trigger of a popover pressed again, a Close part, a `popovertarget` / `commandfor` button of the consumer's), by a `method="dialog"` form, or by a Close part after its own `action` settled | `"activate"` |
   | Every other close: Escape, light dismiss, lost interest, focus leaving a navigation panel, another popover or a modal dialog hiding it, a script, the layer or boundary around it hiding (3.9.16.6) | `"dismiss"` |

   Known from what the Popup already records for its own bookkeeping: the `command` event and
   the `submit` of a `method="dialog"` form (both recorded in JS-free mode for Dialog), and the
   closing `ToggleEvent.source` of a popover (a `popovertarget` button; an `interestfor` source
   is a lost-interest hide, a dismissal). Escape, light dismiss and a script are not told
   apart: all are `"dismiss"`, as in library mode. An open's reason is read at its opening
   `beforetoggle`, as in library mode (the event's `source`, with the `command` record of 3.9.18
   item 4), and kept for the entry at its `toggle`; the non-modal Dialog Trigger sets that record
   before its own `show()`, whose event has no `source`.
3. **Logged once per change, at the event that tells it.** The entry is emitted in the Popup's
   listener of the platform event, and only when the state it tells differs from the state
   last logged for this element (closed, for a new element), so no change is logged twice.

   | Change | Event | The state is read from |
   | --- | --- | --- |
   | A popover opens | `toggle` | `:popover-open` |
   | A popover closes | the closing `beforetoggle`, as library mode's fact (3.9.2.1); a `toggle` that finds it hidden when that event was not heard | the event's `newState` (the popup is still in the top layer); `:popover-open` at the `toggle` |
   | A dialog opens | `toggle` | `dialog.open` |
   | A dialog closes | `close` | `dialog.open` |

   An open is logged when it has happened: an opening `beforetoggle` can still be cancelled. A
   close is logged where it can no longer be stopped. So a show and a hide inside one task log
   nothing (the open was never logged, and the close finds the popup logged closed), while a
   hide and a show inside one task log both, the close and then the open.
4. **Nothing but the entry.** No `details` object is built, no callback is called, no React
   state is written, nothing re-renders. The event, its `source` and a dialog's `returnValue`
   are read to classify and are not in the entry (16.2 item 6).
5. **Hydration.** What happens before the Popup hydrates is not logged: no listener exists. A
   popup that is open when its Popup mounts is logged once, in the commit that attaches the
   Popup's ref, with `reason: "platform"` (the reason of 2.2 for interaction before hydration;
   library mode's entry for the same case is a `"platform"` request, 3.9.12). Its later close
   then has an open before it in the log. The `toggle` of that open, still queued when the
   listener attaches, logs nothing (item 3). An open and a close that both ended before
   hydration leave no entry.
6. **Nested popups.** Each Root logs its own popup's events only (the listeners ignore an event
   whose target is another element, as they do for `data-open`). Entries are in the order the
   browser delivers the events, and the library reorders nothing. The order of the closes of
   one gesture is library mode's (3.9.16.2.1), in every engine: the popovers innermost first,
   then the dialogs, so a popover in a dialog logs its close before the dialog's. An open is
   logged at its `toggle`, a task after the show. A JS-free popup that
   the library hides with what is around it (3.9.16.6) is closed by that, so it logs a
   `"dismiss"` fact; a library-mode popup stepped out the same way logs nothing (3.9.2). A
   library-mode popup inside a JS-free one logs as it does anywhere.
7. **Listeners.** The entries come from listeners the Popup attaches to its own element in its
   callback ref and removes in the ref's cleanup. Nothing is attached to the document for the
   log, nothing depends on the provider (the node is read when the event arrives, so a provider
   that changes re-attaches nothing), and outside every provider the cost is the one check of
   16.4. An element that leaves the document while open logs no close (removal is no fact,
   3.9.2), and an event that arrives after the cleanup is not heard. The Trigger's `data-open`
   is still written from the `toggle` (7.4): it reads the DOM, which changes after the closing
   `beforetoggle`.

Not offered: a request entry in JS-free mode (nothing was asked), an entry before hydration
(replaying is guessing: the DOM keeps the state, not its history), and a callback on a
JS-free Root (3.9.11: a Root with `openChangeAction` is in library mode).

### 16.7 Values: what an entry carries and what it withholds

An entry usually goes to an analytics service: it leaves the page. So what `value` may hold is
part of the contract, and the default is what a developer can check by reading their own JSX.

```tsx
<EventLogProvider onEvent={(entry) => analytics.track(entry)}>
  <Checkbox name="news" />                {/* value: true */}
  <TextField name="email" />              {/* no value */}
  <EventLogProvider id="search" typedValues>
    <TextField name="q" />                {/* value: "blue shoes", scope: ["search"] */}
  </EventLogProvider>
  <TextField name="pw" type="password" /> {/* never a value */}
</EventLogProvider>
```

1. **Three classes of state.**

   | Class | States | `value` |
   | --- | --- | --- |
   | **Chosen**: the value is one the app's code wrote, or a number in a range it set | Every state of 16.5 but those below: `open`, `checked`, `pressed`, `sort`, every `value` that can only be an item's `value` prop, a Slider's number | Carried |
   | **Typed**: the user typed the value, or may have | `TextField`'s `value`, `NumberField`'s `value`, `DateField`'s and `DatePicker`'s `value` (a date of birth; of a DatePicker also a picked one: the class follows the control, not the gesture), the `value` of a `Combobox.Root` with `allowCustomValue` | Withheld, with `added` and `removed`; carried under a provider with `typedValues` |
   | **Secret** | A typed state whose input is a password, a one-time code or a payment-card field (item 4) | Never carried |

   The line is who wrote the value. A chosen value is a string from the app's own source, so
   the developer knows every value the log can carry without knowing what a user will do. Text
   is whatever the user types: a name, an address, a password in the wrong field. A NumberField
   is typed too (a card number, a phone number, a salary), though its value is a number; a
   Slider is not, because its range and steps are the app's.

   **A Combobox with `allowCustomValue` is typed as a whole**: its `value` can be text the
   user typed (`details.custom`), in single and in multiple mode, so every `value` entry of
   that Root withholds `value`, `added` and `removed`, also for a pick of an option, a removed
   chip, a reset and a value found at mount. The class follows the prop and not the single
   value, and it stays for the life of the Root once the prop was set (a custom value can still
   be selected after the prop is turned off, and nothing marks it): whether a Root's values are
   logged is then visible in its JSX, a
   removed chip may be custom text that no option matches any more, and "this one was an
   option" would itself tell what the others were. Its `open` entries are unchanged. No other
   state of 16.5 can hold typed text: a Select the browser autofills, a group restored at
   mount and a form reset can only arrive at a value one of the control's own items has, and
   a TagGroup holds no value and has no entry.
2. **A withheld value is an absent `value` key.** The entry still says that the control was
   committed, with `reason` and `scope`. Nothing derived from the text is in it either: no
   length, no "empty" flag, no `valid`. No state of 16.5 has `undefined` as a value (none
   selected is `null`), so an absent key always means withheld (or, in 16.8, a set React does
   not hold).
3. **`typedValues` is the opt-in, and it is a property of the place, not of the listener.** A
   provider with `typedValues` makes every typed state below it carry its value; a provider
   without the prop inherits, and `typedValues={false}` turns it off again for a subtree. The
   prop is meant for an `id` provider around the one control whose text the app has decided to
   log (a search box), not for the provider at the root. It is read when the entry is built,
   so every `onEvent` above receives the same entry. No part has a prop for it (16.1). The
   alternative, an `onEvent` that asks for typed values, would deliver every text below the
   listener, which at the root is every text in the app.
4. **Secrets are not opted in.** Under `typedValues` a TextField, a NumberField, a DateField, a DatePicker or a Combobox
   with `allowCustomValue` still withholds its value when, at the commit, its input has `type="password"`, or its
   `autocomplete` attribute has one of the tokens `current-password`, `new-password`,
   `one-time-code`, or any token that starts with `cc-` (expiry and holder included). There is
   no prop that overrides this: an app that
   wants such a value reads it in its own `valueCommitAction`. A password field with a "show"
   button is `type="text"` while shown, so the docs tell consumers to give it its
   `autocomplete` token (which they should for password managers anyway) and not to put
   `typedValues` around it. `OTPField` has no entry at all (16.5).
   The attributes are read from the rendered element. What cannot be checked is secret: no
   element, or one that is not an `<input>` or a `<textarea>` (a wrapper a `render` put the ref
   on). `Combobox.Input` sets its own `type` and
   `autocomplete`, over those of its props and of a `render` element, so the rule does
   not protect a Combobox in practice (only a `render` function can make its input a secret
   one); the docs say never to put `typedValues` around a Combobox that takes a secret.
5. **Chosen values can be personal data too** (a diagnosis in a RadioGroup, the user id of an
   assignee in a Combobox, the selected rows of a Grid), and an item's `value` prop is the
   app's to choose: a list whose items are keyed by a name or by text a user wrote earlier
   logs that text when an item is picked, and so does a "create new" option whose value is
   built from the query (`` value={`new:${query}`} ``, combobox.md; the docs warn at that
   recipe). A constant value there is no way out: a second create during the first's save is
   an already intended value and is dropped, and with multiple selection it removes the first. The library cannot tell; the app can,
   and it removes what it must in `onEvent`, where every entry carries the `scope` to decide
   by: `if (entry.scope.includes("medical")) return;`. The docs page says this in its first
   section. There is no prop that withholds chosen values: a filter in `onEvent` does the
   same, and a log that carried no value by default would not say which tab or which option.
6. **A large set.** A set-valued entry carries the whole next `value` and the change
   (`added`, `removed`). A consumer that posts entries of a large collection (select-all in a
   3,000-row Grid) sends the change and drops `value`; the docs say so.

### 16.8 JS-free Collapsible and Accordion

`Collapsible.Root` with none of `open`, `defaultOpen`, `openChangeAction` and `Accordion.Root`
with none of `value`, `defaultValue`, `valueChangeAction` are in JS-free mode: the browser owns
each `<details>`. Under a provider they log what the browser did, as the JS-free overlays do
(16.6), and nothing else about the mode changes (the markup, `state.open` and `state.value`,
no `data-open`).

```tsx
<EventLogProvider onEvent={track}>
  <Accordion.Root exclusive>…</Accordion.Root> {/* JS-free, and logged */}
</EventLogProvider>
// A press on "b" while "a" is open: two entries, in the order the browser fires the toggles.
// { kind: "fact", component: "Accordion", state: "value", added: ["b"], removed: [], reason: "activate", scope: [] }
// { kind: "fact", component: "Accordion", state: "value", added: [], removed: ["a"], reason: "platform", scope: [] }
```

1. **Facts only**, one per `<details>` that toggled, as 16.6 item 1: the library holds
   nothing here. A Collapsible's entry is `state: "open"` with `value: true` or `false`. An
   Accordion's is `state: "value"` with the item in `added` (it opened) or `removed` (it
   closed), the other array empty, and **no `value`**: React holds no set in this mode
   (`state.value` is `[]`), and the entry does not read one from the DOM. A consumer that
   handles both modes of an Accordion reads `added` and `removed`, which both have.
2. **`reason`**: `"activate"` when the toggle follows a press or key on that item's own
   Trigger, `"platform"` for every other toggle: find-in-page, a link into the panel, a
   script, and the item the browser closed because another one of its `name` group opened.
   These are the reasons library mode gives the same gestures, except that library mode
   reports an exclusive switch as one request with both arrays. The press is known from a
   `click` listener on the same `<details>`, attached with the `toggle` listener (item 5): it
   records a click inside the element's own `<summary>` that the browser will act on (not on
   interactive content nested in the summary: the test `internal/details-summary.ts` has), and
   the next `toggle` of that element uses the record up. Whether the click was cancelled, as a
   disabled Trigger's is, is read at that `toggle`: React's handlers run after this listener. The Trigger gets no handler for it, so a `render` element keeps its own
   `onClick`.
3. **Logged once per change, at `toggle`**, and only when `details.open` differs from the
   state last logged for the element (the server-rendered state at first: closed, or the
   Item's `defaultOpen`). `toggle` is coalesced and arrives a task later, so an open and a
   close inside one task log nothing.
4. **Hydration.** A `<details>` whose `open` differs from what was rendered when its part
   mounts (toggled before hydration, a fragment link) is logged once when its ref attaches,
   `reason: "platform"`; its queued `toggle` then logs nothing (item 3).
5. **The listener exists only under a provider.** The part that renders the `<details>`
   (`Collapsible.Root`, `Accordion.Item`) reads the log's context and attaches `toggle` and
   `click` only when it is not `null`. Outside every provider the mode runs exactly what it ran before:
   nothing on toggle. Under a provider no React state is written and nothing re-renders.
6. An `Accordion.Item` outside any Root is a JS-free disclosure with no Root to belong to and
   logs nothing.

## 17. Collections

Moved to `design/collection.md`, same numbers (17.1 what a collection is, 17.2 items, 17.3 the
registry, 17.4 the active item, 17.5 a focused item that goes away, 17.6 selection, 17.7 keys,
17.8 async and large collections, 17.9 server rendering, 17.10 layering, 17.11 state by
subscription). In one line: a
collection's items are JSX parts that register with their Root; an inline collection moves real
DOM focus between them (one Tab stop, the container), a collection in a popup keeps
`aria-activedescendant`; a selection change is a `valueChangeAction` request, and with
multiple selection a pick toggles and Shift and Ctrl+A extend. The base is internal; there is no public
Collection API.

## 18. Dates

Moved to `design/dates.md`, same numbers (18.1 Temporal, 18.2 values in, 18.3 values out, 18.4
the calendar system, 18.5 formatting, 18.6 today, 18.7 types, 18.8 what the three components
share). In one line: a date is a `Temporal.PlainDate`, accepted also as its ISO string and held
as that string inside; the library reads `Temporal` only when a date component is used, formats
through a UTC instant, and never finds out "today" during render.

## Resolved questions (2026-10-15)

Moved to `design/CHANGELOG.md` (part "conventions.md: status, resolved questions, open questions"), numbers unchanged: "resolved question 44" in a design document or a source comment is entry 44 there. The rules they decided are stated in sections 1 to 13.

## Open questions

None. Questions are raised in GitHub issues; a decision is recorded in `design/CHANGELOG.md` when the rule it changes is edited.
