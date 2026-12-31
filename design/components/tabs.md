# Tabs

Status: **accepted**, implemented. History (reviews, decisions, implementation notes, the
test plan): `design/CHANGELOG.md`, parts "tabs.md". Follows `design/conventions.md` (accepted);
where this document and the conventions disagree, the conventions win.

Inputs: `docs/vision.md`, `design/conventions.md`, `docs/research/react-async-apis.md` (sections
2, 3, 5, 6, 7), `docs/research/modern-platform-survey.md` (Tabs, `focusgroup`,
`hidden="until-found"`, `focus({ focusVisible })`, React integration notes), the WAI-ARIA APG Tabs
pattern, and two jsdom probes on React 19.3.1 recorded in `memo/architect/tabs-notes.md`.

Tabs is the component where the library's Suspense story is most visible: selecting a tab whose
panel suspends must keep the current panel on screen, mark the tab and the root `data-pending`,
and swap when the data is ready. Everything below is arranged so that this falls out of the
conventions' state model rather than being special-cased.

## Decisions at a glance

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Anatomy | `Tabs.Root` (`div`), `Tabs.List` (`div[role=tablist]`), `Tabs.Tab` (`button[role=tab]`), `Tabs.Panel` (`div[role=tabpanel]`), `Tabs.Indicator` (`span`, optional). No `Portal`, no tab registry; Panels register their presence for `aria-controls` only (section 6). |
| 2 | State | One library-owned state, `value: string \| null`, as `value` / `defaultValue` / `valueChangeAction(next: string, details)`. `null` means no tab selected; `defaultValue` defaults to `null`; a dev-mode warning fires once when neither `value` nor `defaultValue` is given (product-owner decision). |
| 3 | Who renders what | `Tab` and `Indicator` render **optimistic** selection; `Panel` renders **committed** selection. `data-pending` on `Root` and on the Tab whose value is the optimistic one. |
| 4 | Activation | `activationMode="automatic"` by default (selection follows focus), `"manual"` on Enter/Space/click. Automatic is safe here because focus moves synchronously and the panel swap is a transition; choose manual when `valueChangeAction` is an awaited round trip. |
| 5 | Panel mounting | Default: a panel is rendered when it is first selected and **stays mounted** from then on, hidden in `<Activity mode="hidden">` while another tab is selected (state kept, effects stopped), so what the user typed is there when they come back. `keepMounted={false}` unmounts a deselected panel. `keepMounted` mounts every panel from the start (pre-rendered, absent from SSR HTML). A submission attempt selects the tab of an invalid control in a hidden panel (5.5). `keepMounted="until-found"` keeps it as `hidden="until-found"` (in SSR HTML, effects live, find-in-page selects the tab). |
| 6 | Keyboard | APG: orientation-aware arrows, Home/End, Tab into the panel. Roving `tabindex` derived from optimistic selection (no focus-tracking state). `experimental_focusGroup` on `List` hands arrows to the browser where supported. |
| 7 | Disabled tabs | Focusable (`aria-disabled`), reachable with arrows, never dispatch. |
| 8 | Transition types | `fsui-tabs`, plus `fsui-tabs-next` / `fsui-tabs-prev` by DOM order of the target tab relative to the committed tab, both looked up by id under the root (so platform dispatches from a panel get a direction too). |
| 9 | Indicator | Positioned by CSS Anchor Positioning (each Tab gets an `anchor-name`; the Indicator sets `position-anchor` to the optimistic tab). Slides via a plain CSS `transition` on the anchored insets, **not** `<ViewTransition>`: optimistic commits are sync and never start a view transition. No measurement code. |
| 10 | No-op rule | A dispatch is skipped when the target equals the **optimistic** value, so clicking back to the committed tab while another selection is pending is a real dispatch (it cancels the intent). |

---

## 1. Anatomy

```tsx
import { Tabs } from "@funstack/ui/tabs";

<Tabs.Root defaultValue="general">
  <Tabs.List aria-label="Settings">
    <Tabs.Tab value="general">General</Tabs.Tab>
    <Tabs.Tab value="billing">Billing</Tabs.Tab>
    <Tabs.Tab value="danger" disabled>Danger zone</Tabs.Tab>
    <Tabs.Indicator />
  </Tabs.List>
  <Tabs.Panel value="general"><GeneralSettings /></Tabs.Panel>
  <Tabs.Panel value="billing"><BillingSettings /></Tabs.Panel>
  <Tabs.Panel value="danger"><DangerZone /></Tabs.Panel>
</Tabs.Root>
```

Rendered DOM for the example (ids come from `useId` on the Root; see section 8):

```html
<div data-orientation="horizontal">
  <div role="tablist" aria-orientation="horizontal" aria-label="Settings" data-orientation="horizontal">
    <button type="button" role="tab" id="_r_1_-tab-general" aria-selected="true" aria-controls="_r_1_-panel-general"
            tabindex="0" data-selected="" data-orientation="horizontal" style="anchor-name: --fsui-tab-_r_1_-tab-general">General</button>
    <button type="button" role="tab" id="_r_1_-tab-billing" aria-selected="false"
            tabindex="-1" data-orientation="horizontal" style="anchor-name: --fsui-tab-_r_1_-tab-billing">Billing</button>
    <button type="button" role="tab" id="_r_1_-tab-danger" aria-selected="false"
            aria-disabled="true" tabindex="-1" data-disabled="" data-orientation="horizontal" style="anchor-name: …">Danger zone</button>
    <span aria-hidden="true" data-selected="" style="position-anchor: --fsui-tab-_r_1_-tab-general"></span>
  </div>
  <div role="tabpanel" id="_r_1_-panel-general" aria-labelledby="_r_1_-tab-general" tabindex="0" data-selected="">…</div>
  <!-- billing and danger panels are not rendered yet, so their tabs have no aria-controls (section 6) -->
</div>
```

| Part | Element | Role | Renders from | Notes |
| --- | --- | --- | --- | --- |
| `Root` | `div` | none | pending, orientation | Owns state, context, the transition, ids. |
| `List` | `div` | `tablist` | orientation | Owns arrow-key navigation. |
| `Tab` | `button` | `tab` | **optimistic** value | `aria-selected`, roving `tabindex`, `anchor-name`. |
| `Panel` | `div` | `tabpanel` | **committed** value | Mounted when first selected; kept, hidden, afterwards (section 5). |
| `Indicator` | `span` | none (`aria-hidden`) | **optimistic** value | Optional. Must come after the Tabs inside `List`. |

Every part renders exactly one element (or nothing), with `<ViewTransition>` as the outermost node
on `Panel` only. `Tab` and `Indicator` have none: they change only in optimistic (sync) commits, which do
not start view transitions (section 10.1), so they animate with CSS transitions instead.

## 2. States

| State | Owner | Kind | Library-owned or browser-owned | Transition? |
| --- | --- | --- | --- | --- |
| `value` | `Root` | `string \| null` | Library-owned | Yes, every change (click, arrow in automatic mode, Enter/Space, `beforematch`). |
| `pending` | `Root` | boolean | Library-owned (derived from `useTransition`) | n/a |
| focus position in the list | DOM | element | Browser-owned | Not tracked in React state. The roving `tabindex` is derived from optimistic `value`, and arrow keys call `element.focus()` directly. |
| `orientation`, `activationMode`, `loop`, `disabled` | `Root` | config | n/a | Plain props, not controllable state. |

There is no second library-owned state. In particular the library does **not** store "which tab is
focused": storing it as transition state would lag behind real focus while an async action holds
the transition lane (conventions section 2.3 item 5), and storing it as urgent state would be the
library's first urgent update, which the vision defers. Deriving `tabindex` from the optimistic
value is what the APG example implementations do and costs nothing.

## 3. Props and types

Shared types come from `packages/ui/src/internal/types.ts` (conventions section 2.2 and 9.4).
The `transition` prop is typed with React's own `ViewTransitionClass` (the type of `<ViewTransition default>`, imported from `react`), as on every animatable part.

### 3.1 `Tabs.Root`

```ts
export type TabsOrientation = "horizontal" | "vertical";
export type TabsActivationMode = "automatic" | "manual";

export interface TabsValueChangeDetails extends ActionDetails {
  /**
   * Library-wide vocabulary (conventions 2.2):
   * "activate": the user selected the tab (click, Enter/Space, or focus in automatic mode).
   * "platform": the browser selected it: a `keepMounted="until-found"` panel revealed through
   * find-in-page or a text fragment (`details.event` is the `beforematch` event), interaction
   * before hydration, or a submission attempt that found an invalid control in a hidden panel
   * (the `invalid` event; no event for a server error; section 5.5).
   */
  readonly reason: ChangeReason; // shared public type, conventions 2.2
}

export interface TabsRootState<V extends string = string> {
  /** Optimistic selected value, or null. Content rendered from it must not suspend. */
  readonly value: V | null;
  /** An action dispatched through this Tabs is in flight. */
  readonly pending: boolean;
  readonly orientation: TabsOrientation;
  readonly disabled: boolean;
}

// `V` is the item value type (conventions 9.4.1): inferred from `value`, `defaultValue` or the
// action's parameter, `string` otherwise. The function forms of `className`, `style`,
// `children` and `render` receive `TabsRootState<InferredValue<V>>`
// (a state setter as the only inference site would otherwise leave a function member in `V`).
// `next` is never `null`: a typed state setter is a valid action. `Tabs.Tab` and `Tabs.Panel`
// are generic the same way (`<Tabs.Tab<Section> value=…>`); `Tabs.Indicator`'s state stays `string`.
export interface TabsRootProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"div">, "className" | "style" | "children" | "defaultValue"> {
  /** Controlled selected value. `null` selects nothing; `undefined` means uncontrolled. */
  value?: V | null;
  /** Initial value in uncontrolled mode. Defaults to `null` (no panel shown). */
  defaultValue?: V | null;
  /** Runs inside the Root's transition whenever the user selects a tab. May be async. */
  valueChangeAction?: ChangeAction<V, TabsValueChangeDetails>;
  /** Layout and arrow-key axis. Default "horizontal". */
  orientation?: TabsOrientation;
  /** "automatic": selection follows focus. "manual": Enter, Space or click selects. Default "automatic". */
  activationMode?: TabsActivationMode;
  /** Whether arrow keys wrap from the last tab to the first. Default true. */
  loop?: boolean;
  /** Disables every Tab. */
  disabled?: boolean;
  className?: StateValue<string | undefined, TabsRootState>;
  style?: StateValue<CSSProperties | undefined, TabsRootState>;
  children?: StateValue<ReactNode, TabsRootState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, TabsRootState>;
}
```

`valueChangeAction` receives `next: string`, never `null`: the Tabs UI cannot deselect. A
controlled parent may still set `value={null}` programmatically.

### 3.2 `Tabs.List`

```ts
export interface TabsListState {
  readonly orientation: TabsOrientation;
  readonly disabled: boolean;
}

export interface TabsListProps
  extends Omit<ComponentPropsWithRef<"div">, "onKeyDown" | "onFocus" | "role" | "aria-orientation" | "tabIndex" | "focusgroup" | "className" | "style" | "children"> {
  /**
   * Render `focusgroup="tablist …"` and, where the browser implements it, let the browser handle
   * arrow keys, Home and End. Chromium 150+ only; elsewhere the JS path stays active. Default false.
   */
  experimental_focusGroup?: boolean;
  className?: StateValue<string | undefined, TabsListState>;
  style?: StateValue<CSSProperties | undefined, TabsListState>;
  children?: StateValue<ReactNode, TabsListState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, TabsListState>;
}
```

Consumers label the list themselves (`aria-label` or `aria-labelledby`); both pass through.

### 3.3 `Tabs.Tab`

```ts
export interface TabsTabState<V extends string = string> {
  readonly value: V;
  /** Optimistic: true as soon as the user selects this tab, before the action settles. */
  readonly selected: boolean;
  /** The Root is pending and this tab is the optimistic target. */
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly orientation: TabsOrientation;
}

export interface TabsTabProps<V extends string = string>
  extends Omit<
    ComponentPropsWithRef<"button">,
    | "onClick" | "onKeyDown" | "onFocus" | "id" | "value" | "role" | "type" | "tabIndex" | "focusgroupstart"
    | "aria-selected" | "aria-disabled" | "className" | "style" | "children"
  > {
  /** The value this tab selects. Must be unique within the Root. */
  value: V;
  /**
   * Focusable but inert: `aria-disabled="true"`, never dispatches. A click runs no `onClick`
   * (the `render` element's included) and is cancelled, so a disabled Tab that is a link does
   * not navigate (conventions 3.6.2).
   */
  disabled?: boolean;
  className?: StateValue<string | undefined, TabsTabState>;
  style?: StateValue<CSSProperties | undefined, TabsTabState>;
  children?: StateValue<ReactNode, TabsTabState>;
  render?: RenderProp<ComponentPropsWithRef<"button">, TabsTabState>;
}
```

`id` is omitted because the library owns the `id` / `aria-controls` / `aria-labelledby` wiring
(conventions section 1.2). `value` is omitted from the inherited button props because the Tab
redefines it.

### 3.4 `Tabs.Panel`

```ts
export interface TabsPanelState<V extends string = string> {
  readonly value: V;
  /** Committed: true only once the action has resolved and the render has committed. */
  readonly selected: boolean;
  /** The Root's `orientation` (`data-orientation`). */
  readonly orientation: TabsOrientation;
  /** The Root's `disabled` (`data-disabled`), as on an Accordion or Collapsible Panel. */
  readonly disabled: boolean;
}

export interface TabsPanelProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"div">, "id" | "hidden" | "role" | "className" | "style" | "children"> {
  /** The tab value this panel belongs to. */
  value: V;
  /**
   * What happens while this panel is not the committed selection.
   * - absent (default): not rendered until the panel is first selected; after that it stays
   *   mounted inside `<Activity mode="hidden">`: DOM and state are preserved, effects are stopped.
   * - `false`: the panel is not rendered, and its state is lost when it is deselected.
   * - `true`: as the default, and also rendered before its first selection: the content is
   *   pre-rendered at low priority. Not part of server-rendered HTML.
   * - `"until-found"`: rendered with `hidden="until-found"`: DOM, state and effects stay live,
   *   the content is in server-rendered HTML, and find-in-page or a text fragment selects the tab.
   */
  keepMounted?: boolean | "until-found";
  /** The class of the Panel's `<ViewTransition>`. A string animates commits that carry `fsui-tabs` and the Panel's own mount and unmount; a map is React's (conventions 5.1). No boundary without it. */
  transition?: ViewTransitionClass;
  className?: StateValue<string | undefined, TabsPanelState>;
  style?: StateValue<CSSProperties | undefined, TabsPanelState>;
  children?: StateValue<ReactNode, TabsPanelState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, TabsPanelState>;
}
```

`hidden` is omitted because the library controls it in `"until-found"` mode and `<Activity>`
controls visibility in `keepMounted` mode. `tabIndex` passes through; the default is `0` (section 8).

Owned keys are omitted from the props types (conventions 1.5): `role`, `aria-orientation`,
`tabIndex` and `focusgroup` on the List; `role`, `type`, `tabIndex`, `focusgroupstart`,
`aria-selected` and `aria-disabled` on a Tab; `role` on the Panel. `focusgroup` and
`focusgroupstart` are written with `experimental_focusGroup` on and owned as `undefined` with
it off: a consumer's `focusgroup` would put the browser's arrow keys beside the List's. `aria-controls` and `aria-labelledby` stay: they are token-merged.

### 3.5 `Tabs.Indicator`

```ts
export interface TabsIndicatorState {
  /** Optimistic selected value, or null (the indicator is then `hidden`). */
  readonly value: string | null;
  /** A tab is selected (`value !== null`): `data-selected`. */
  readonly selected: boolean;
  readonly pending: boolean;
  /** The Root's `orientation` (`data-orientation`). */
  readonly orientation: TabsOrientation;
}

export interface TabsIndicatorProps
  extends Omit<ComponentPropsWithRef<"span">, "hidden" | "className" | "style" | "children"> {
  className?: StateValue<string | undefined, TabsIndicatorState>;
  style?: StateValue<CSSProperties | undefined, TabsIndicatorState>;
  children?: StateValue<ReactNode, TabsIndicatorState>;
  render?: RenderProp<ComponentPropsWithRef<"span">, TabsIndicatorState>;
}
```

### 3.6 Namespace

```ts
export const Tabs = {
  Root: TabsRoot,
  List: TabsList,
  Tab: TabsTab,
  Panel: TabsPanel,
  Indicator: TabsIndicator,
} as const;
```

## 4. Activation mode

### 4.1 What each mode does

| | `"automatic"` (default) | `"manual"` |
| --- | --- | --- |
| Arrow / Home / End | Move focus **and** dispatch `valueChangeAction(next)` | Move focus only |
| Enter / Space on a focused tab | No-op (already the optimistic selection) | Dispatch |
| Click | Dispatch through the click handler (when mousedown moves focus from another tab in the list, the `focusin` dispatches first and the click is a no-op) | Dispatch |
| Tab key into the list | Lands on the optimistic selected tab; never dispatches. With `value` `null` (or a controlled `value` matching no tab) the List redirects to the first enabled tab **without dispatching**; arrow keys from there select as usual | Same focus targets, never dispatches |
| Focus entering from outside for any other reason (window re-activation, focus restore after a dialog, `autoFocus`, programmatic `tab.focus()` from elsewhere) | Never dispatches | Nothing |

Implementation (product-owner decision): automatic mode is "selection follows focus **within the
list**", implemented in the Tab's `focus` handler:
`if (activationMode === "automatic" && !disabled && optimistic !== value && list.contains(event.relatedTarget) && event.relatedTarget !== list) dispatch`.
Focus arriving from outside the List never dispatches, and neither does the List's own redirect
(its `relatedTarget` is the List itself); a focus change is a selection only when it is the user
moving between tabs. This also keeps Tabs-as-links (11.5) from navigating on Tab-key entry. Clicks dispatch through the click handler regardless of where
focus came from. The arrow-key code in `List` only moves focus; it does not know about
activation. This keeps the JS roving path and the `experimental_focusGroup` path identical: both
end in a focus event whose `relatedTarget` is another tab in the list.

The post-veto case is why the rule exists: after a controlled parent vetoes a change, focus stays
on the tab that is *not* selected. Without the `relatedTarget` check, re-activating the window or
returning focus from a dialog would fire `focusin` on that tab and dispatch the vetoed value
again (verified by the reviewer); with it, only an arrow key or click re-dispatches.

Consequence to document: in automatic mode `details.event` is a `FocusEvent` whose `type` is
`"focusin"` (React's `onFocus` listens to `focusin`, not `focus`) for keyboard selection and, in
Blink and Gecko, also for mouse selection (mousedown focuses the button before `click`). WebKit does not focus buttons on click, so there `details.event` is the `MouseEvent`.
Consumers must not branch on the event type to tell keyboard from mouse. Radix avoids this by
dispatching from `mousedown`; the library prefers one dispatch site over consistent event types.

### 4.2 Why automatic is the default, in Async React terms

APG recommends automatic activation "as long as their associated tab panels are displayed without
noticeable latency", and manual activation otherwise, because in a conventional implementation a
slow panel swap blocks the main thread or shows a spinner on every arrow press and "significantly
hampers users' ability to navigate efficiently across the tab list".

In this library the panel swap is a transition keyed off committed state, which changes the
calculation:

- **Focus never waits.** `element.focus()` runs synchronously in the keydown handler; the
  optimistic `aria-selected` / `tabindex` update renders at sync priority. Each arrow press gives
  immediate, announced feedback regardless of panel latency.
- **No fallback flashes.** The old panel stays until the new one is ready (section 10.1). Rapid
  arrow presses never show a skeleton per step.
- **Overlap is collapsed.** Five arrow presses in a row are five dispatches on the same state hook,
  which React entangles into one render (research doc section 2, case 3); the shared hook's
  latest-dispatch guard commits only the last. Intermediate panels may begin their `use()`
  fetches, which is cheap prefetching, not visible work.

So the APG concern about focus latency does not apply. What does cost is **the action itself**:
with automatic activation every arrow press calls `valueChangeAction`. If that action awaits a
network round trip, each press is a round trip, and while any of them is pending every transition
in the app is entangled with it (conventions section 2.3 item 5). That is the one case for manual
activation, and the rule is:

| `valueChangeAction` | Recommended mode |
| --- | --- |
| Absent, synchronous, or fire-and-forget (`void save(next)`) | `"automatic"` |
| Awaited server round trip that gates the switch | `"manual"` |

The docs state this rule next to the prop. The default stays `"automatic"` because it is the
APG recommendation, the prior-art default (Radix, Base UI, React Aria), and the mode where this
library's model is most visibly better than a conventional one.

Trade-off accepted: in automatic mode a disabled tab reached with arrows receives focus but does
not change selection, so focus and selection diverge until the next enabled tab. This follows from
"disabled tabs are focusable" (conventions section 3.6) and matches React Aria's
`disabledBehavior="selection"`.

## 5. Panel mounting

### 5.1 The strategies

| | `keepMounted={false}` | default, and `keepMounted` | `keepMounted="until-found"` |
| --- | --- | --- | --- |
| A panel that was never selected | Not rendered | Default: not rendered. `keepMounted`: rendered inside `<Activity mode="hidden">` | Rendered with `hidden="until-found"` |
| A panel that was selected before | Not rendered | Rendered inside `<Activity mode="hidden">` (`display: none`) | Rendered with `hidden="until-found"` (`content-visibility: hidden`) |
| React state of children | Lost on deselect | Preserved | Preserved |
| Effects while inactive | None | Stopped (`useLayoutEffect` cleanup runs; a `<video>` plays on unless that cleanup pauses it) | Running |
| `use()` data fetch | Starts when selected, inside the transition | Default: the same, once. `keepMounted`: starts at mount, at low priority; does not block the visible panel | Starts at mount, **blocks the initial render** of the whole Tabs until every such panel resolves |
| Server-rendered HTML | Selected panel only | Selected panel only (a hidden Activity emits nothing) | All panels, with `hidden=""` until hydration upgrades it |
| Find-in-page / text fragments | No | No | Yes, selects the tab via `beforematch` |
| `<ViewTransition>` trigger on switch | `exit` / `enter` | `exit` / `enter` (Activity mode change inside the library's transition) | `update` on both panels |
| Controls in a form around the Tabs | Only the selected panel's are in the form | Every mounted panel's (5.4) | Every panel's |
| A library popup open inside when the panel is deselected (conventions 3.9.16) | Unmounted with the panel | A Popover, Dialog, AlertDialog or Drawer steps out of the top layer, still open in state, no callback; shown again when the panel is selected again, without moving focus (a modal dialog takes focus). A Menu, a Combobox or MultiSelect listbox, a NavigationMenu panel or a HoverCard closes, `onOpenChange(false, { reason: "dismiss" })`, and stays closed (3.9.16.1). The Popup notices the `<Activity>`: `nested-popups.md` 3 | The same outcome; the Panel is a layer (`nested-popups.md` 4) |

A hidden panel stops rendering its content but takes nothing out of the top layer, so without
that last row a Popover or a Dialog open in a kept panel would stay there, invisible, taking
the next Escape or outside press (a modal Dialog keeping the page inert). A popup in JS-free
mode is hidden with the panel and stays closed. A toast is the Toaster's, not the panel's: it
stays.

"Selected before" is the panel's own state: it is set the first time the panel renders as the
committed selection and never cleared, so a panel that was the initial selection counts.

### 5.2 Why a visited panel is kept

- **Content the user can come back to with the same control is kept** (a popup that was closed
  is over; conventions 3.7). A tab is such a control: text typed in a panel, a draft a TextField
  kept after a refusal (`data-unsaved`), a scroll position and the panel's own state are there
  when the tab is selected again. Unmounting them silently lost the user's work.
- A panel's data is still requested when, and only when, the user first asks for it, inside
  the transition: the Suspense-native story is unchanged. Coming back to a visited panel
  suspends on nothing and requests nothing.
- The hiding is React's `<Activity>`, not a mechanism of the library: effects stop, the state stays, and a reveal is an `enter` for `<ViewTransition>`.
  `"until-found"` exists only because `<Activity>` cannot do find-in-page (it sets
  `display: none`).
- `keepMounted={false}` is for a panel whose content must start again each time (a player, a
  wizard step) or that is too heavy to keep.

### 5.3 `"until-found"` details

react-dom 19.3 serialises `hidden="until-found"` as `hidden=""` on both client and server, so the
Panel follows conventions section 7.4: it renders `hidden={!selected}`, and the internal hook
`use-until-found.ts` upgrades the attribute to `"until-found"` through the Panel's ref in a layout
effect, and re-asserts it after every render **while `!selected && optimistic !== value`**, i.e.
while the panel is neither committed nor the optimistic target. The second condition matters:
after a find-in-page reveal the panel is the optimistic target of the dispatched action, and it
must stay revealed while that action is pending (re-asserting on every render would re-hide it
under the user's cursor; verified by the reviewer in Chromium). The re-assert itself matters too:
when the browser reveals a panel it removes the attribute, and if the resulting action is rejected
React sees no prop change; because optimistic reverts on rejection, the condition becomes true
again and the hook re-hides the panel.

The hook also listens for `beforematch` on the panel and dispatches
`valueChangeAction(value, { event, reason: "platform" })` inside the Root's transition. Between the
browser's reveal and the commit the revealed panel and the committed panel are both visible; that
window is as long as the action takes, which for a sync action is one render.

Before hydration a server-rendered `"until-found"` panel is `display: none`, not
`content-visibility: hidden`, so find-in-page does not reach it until the page is interactive.

SSR note for `keepMounted`: because a hidden `<Activity>` emits no HTML, an inactive
`keepMounted` panel is client-rendered after hydration at low priority. Consumers who need
inactive panel content in the HTML (SEO, no-JS reading) use `"until-found"`.

### 5.4 A hidden panel in a form

A control hidden by `display: none` is still in its form: the platform validates it and
submits it. So with a `<form>` or `Form.Root` **around** the Tabs, every mounted panel's
controls take part, which is what a form split over tabs needs (with `keepMounted={false}` the
submission holds the selected panel's fields only, and a panel never visited contributes
nothing in the default mode: use `keepMounted` when every panel's defaults must be posted). A
form **inside** a panel is hidden with it and nothing here applies.

What a hidden panel's controls do, by duty (`<Activity>` stops their effects, so each line is a
rule of the part named):

| Duty | While hidden | When the panel shows again |
| --- | --- | --- |
| Value in `FormData` | what the panel's content last rendered; a submission waits until that is what the page shows (5.9) | unchanged |
| Native validity (`required`, `pattern`, ...) | blocks the submission | unchanged |
| A Field's `validate` | runs on the same form events as on screen, also in a `keepMounted` panel that was never shown, and blocks or lets through the submission; nothing is shown or spoken (`field-form.md` 2.6) | the message is shown |
| A server error shown before the hide | blocks until an edit in the form, as on screen | unchanged |
| A server error that arrives while hidden | none shown; a new error for a hidden Field does not block | shown, and blocks if it is to |
| First-error focus after a settle | a hidden control is revealed first (5.5) | focused |
| Form reset (also React's own after a successful action, and `autoReset`) | the hidden panels are dropped and start again (5.6): no control in them posts what it held | every control at its default |
| An action pending in the panel | goes on; a failure is reported as usual (conventions 2.4) | its result is on screen; the panel shows at once if the action started while it was visible, and one case waits (5.7) |
| A TextField left by the click on another tab | commits at the blur, as on any blur; a refusal that arrives after the panel was hidden keeps the draft (conventions 2.4.2 rule 5) | the draft, `data-unsaved`, and the Field's message |

### 5.5 A submission attempt shows the invalid control

The browser cannot focus an invalid control in a hidden panel: it fires `invalid` on it and
the submission silently does nothing. `Tabs.Root` therefore answers a **reveal request** for a
control inside one of its hidden panels:

1. **What asks.** An `invalid` event on a control that matches `:user-invalid` (a submission
   attempt, not a script's `checkValidity()`; the test of `field-form.md` 2.5) and is the first
   invalid control of its form in document order (after an earlier attempt the control matches
   already, so a later `checkValidity()` in a script can select a tab); and the Form, after a settle whose first
   server error in document order belongs to a control in a hidden panel (`field-form.md` 3.5).
   Native controls and library controls are the same case: the request is about the element.
2. **What the Root does.** It finds its own panel around the control (not the nearest panel:
   that may belong to a Tabs inside) and, if that panel is not selected, selects its tab
   through `valueChangeAction` with `reason: "platform"`, as `beforematch` does (5.3). One
   request at a time: a second `invalid` of the same attempt is ignored, so with several
   invalid panels the first control in document order decides.
3. **When the panel shows** (the committed selection is the panel's value), the Root passes
   the request on. With no hidden panel left around the control it is answered: an invalid
   control is reported again with `reportValidity()`, which focuses it and shows the browser's
   bubble or, in a Field with a `Field.Error`, the Field's message (`field-form.md` 2.5); a
   server error's control is focused by the Form.
4. **Nested Tabs.** A Root inside a hidden panel has no effects, so the outer Root acts
   alone; once its panel shows, the passed-on request reaches the inner Root, which selects in
   turn.
5. **A refusal.** A controlled `value` whose parent does not follow, an action that rejects or
   calls `details.reject()`: the request is dropped when the selection has settled on another
   value. For an `invalid` event nothing more happens. For a server error the Form focuses the
   first errored control on screen instead (`field-form.md` 3.5). The next attempt asks again.
6. **Visible errors first?** No: document order alone. A Field in the visible panel that is
   invalid too shows its message as always, and the focus ends on the revealed control.
7. `keepMounted="until-found"` panels are covered by the same rule. A panel that is not
   mounted has no control to find.

**The request** is internal: `requestReveal(control, done)` dispatches a bubbling internal event
on the control, whose detail a hider **claims**. `Tabs.Root` claims when the control is inside one
of its unselected panels, selects the tab, and calls `requestReveal(control, done)` again once the
panel is the committed selection, so a hider further in gets its turn. Unclaimed, `done(true)`
runs synchronously; a refusal (point 5) calls `done(false)`. Callers: `Tabs.Root` itself for the
`invalid` event (`done(true)` is `control.reportValidity()`) and `Form.Root` for a server error.
The Root listens from a layout effect, so a Root that is itself hidden does not claim.

For an `invalid` event the request is made in the attempt that follows the hold of 5.9 point 4,
when the form has one: the first attempt only brings the hidden panels up to date.

### 5.6 A reset of the form around the Tabs

A library control hears a reset through an effect, and a hidden panel has none: measured, a
Slider in a hidden panel posted the previous record's value after `autoReset`. So the Root
resets what its controls cannot:

1. **The Root listens for `reset` on the form around it** (its nearest `<form>` ancestor;
   `useFormReset`, so a cancelled reset does nothing). A form inside a panel is not that form.
2. **Every panel that is hidden then is dropped**, in a synchronous render in the microtask
   after the reset: from then on no task can post what it held. A default panel is as if it
   was never selected (not rendered until selected again, so it posts nothing, as before its
   first visit). A `keepMounted` panel is mounted again from nothing, at `<Activity>`'s low
   priority: its fields are missing for a moment (measured about 10 ms; a submission waits for
   them, 5.9) and then post their
   defaults, as after the first mount. A changed key alone would keep the old content, and
   its old values, until that low-priority render is done; missing fields were judged the
   smaller evil than a wrong value.
3. **What starts again**: every control, native or not, at its current default (a
   `defaultValue` that changed since the mount is the new one; a controlled value is the
   parent's); and everything else in the panel: local state, a kept draft, scroll position.
   A reset says "start again", and after a successful submission that is what the user
   expects of the other tabs. The visible panel is reset by its controls, as without Tabs,
   and keeps its other state.
4. **An action pending in a dropped panel** runs to its end; its result has no component to
   show it, and a failure is reported (conventions 2.4). A Field mounted again shows a server
   error the Form still holds, as a Field that mounts with errors does.
5. **Nested Tabs**: a Root in a visible panel resets its own hidden panels; a Root in a
   hidden panel goes with it. `"until-found"` panels have their effects and reset themselves.
6. **Not covered**: a control tied to a form by the `form` attribute from outside it, and
   content a consumer hides with their own `<Activity>`. There the control hears the reset
   when it is shown again (`internal-hooks.md` 3.8 rule 11) and posts its old value until then.

### 5.7 Coming back while an action in the panel is pending

React does not reveal a hidden `<Activity>` once the lane of a pending async action has been
rendered through it. A hidden Offscreen that is rendered in lanes L notes them and defers its
children; the reveal renders the children in its own lanes plus the noted ones; and a state
hook that then applies an update of the pending action's lane throws the action's thenable
(React 19.3, `updateOffscreenComponent` and `updateReducerImpl`). The reveal waits for the
action, whatever its priority (measured with `flushSync`).

The action's lane cannot pass the hidden panel while something visible holds an update of
that lane, because the render of the lane suspends there. Two rules give Tabs that:

1. **Every dispatch runs the Root's own transition**, on all three paths (conventions 2.3).
   While an async action is pending React puts every transition in that action's lane, so
   the switch that hides the panel leaves such an update on the Root. Measured for an action
   started in the visible panel (`useTransition`, `useOptimistic`, `useActionState`, a
   `<form action>`, the app's own `startTransition`, a library Button), default and
   `keepMounted`, Chromium and Firefox: back on the panel in one frame, after 300 ms away.
2. **A library action that starts while its owner is hidden** (a timer) calls the hold of the
   Tabs around it (`RevealHoldContext`, called when the owner's effects are disconnected). The
   Root makes a transition update of its own in the same task and calls the hold of the Root
   further out. The reveal is then immediate, also in nested Tabs. An act that waits for its
   turn (conventions 2.5) needs nothing: its transition began at the dispatch, and its action
   is called while the panel is hidden.

**What remains**: an action of the app's own that starts while its panel is hidden (a
debounced autosave whose timer fires after the switch). Coming back then waits on the other
panel, with the Tab selected and `data-pending` on the Root, until the action ends: what any
transition does while an async transition of the app's own is pending (conventions 2.3 item 5).
Nothing is blank and nothing is lost. `keepMounted={false}` on the panel avoids it.

A switch with a `valueChangeAction` or a controlled `value` made while an action the library
cannot see is pending (the app's own async transition, a plain `<form action>`) is held as
before, kept panel or not. While a library action is pending the switch takes the event path and
is not held (conventions 2.3).

### 5.8 What the parts in a hidden panel keep

Every library part comes back as it was left: value, text, draft, active item, roving tab stop,
open items. The exceptions are what cannot go on without effects:

| At the hide | What happens |
| --- | --- |
| Focus inside (a programmatic switch, a shortcut) | The platform blurs it: a TextField, NumberField or Combobox text is committed or kept as on any blur, and an OTPField shows no active slot |
| A Slider drag or held key, a held NumberField button | The gesture ends on its last value and is saved (`internal-hooks.md` 3.8 rule 12); the late release does nothing |
| A popup open inside | 5.1, last row |
| A `Toast.Viewport` inside | Its toasts wait, with their timers stopped; a pause by the pointer or the focus ends, so the time runs again when the panel is shown |

### 5.9 A submission waits for the hidden panels

**A submission**, here and on the Tabs page, is a `submit` event of the form that is the nearest
`<form>` ancestor of the `Tabs.Root`, and the attempt at one that the browser's validation
blocks. It starts from a submit button (`Form.Submit` is one), Enter in a field, or
`form.requestSubmit()`, and the form may be a native `<form>`, one with a React form action, or
a `Form.Root`. These are not submissions: a `Button` with an `action`, a control's own change
action, `form.submit()` (which fires no event), a script's `checkValidity()` or
`reportValidity()`, and code that reads `new FormData(form)` or `form.elements`.

React renders hidden content last and starts again at every update, and it stops the store
subscriptions of hidden content, so a hidden panel can be behind the page: measured, after a
record change with the state above the Tabs, Save posted the new id with the previous record's
value from the hidden panel, for as long as the user typed; a `keepMounted` panel's fields were
missing after the first load, a `key` change and a reset, so their `required` did not block; and
a value read with `useSyncExternalStore` stayed as it was at the hide.

**The rule: a submission never reads a kept panel that has not rendered what the page was
rendered from.**

1. **The gate** (`internal/form/submit-gate.ts`). One capturing `submit` listener on the window,
   or on the shadow root that the Tabs is in. For a form that is the nearest `<form>` ancestor of
   a `Tabs.Root` which hides a kept panel, the event is stopped (`preventDefault()`,
   `stopImmediatePropagation()`): no `onSubmit`, no React form action and no `Form.Root` sees it.
   The outermost Roots **in that form** (a form in a panel can have Tabs of its own) then bring
   their kept panels up to date (points 2 and 3), and when they are, the gate has the hidden
   Fields run `validate` (React changed their values with no event) and calls
   `form.requestSubmit(submitter)`. That second submission is the real one: it validates again,
   so 5.5 acts on what the panels now hold, and it passes the gate. Where nothing is hidden, the
   submission is not held and stays in the click. The second submission is made only after the stopped event has been fully
   dispatched (`afterDispatch`): `requestSubmit()` does nothing during the dispatch of the
   form's own `submit` event, and after a real click every panel can have caught up inside it
   (a revealed panel commits in the event's own render).
2. **Caught up** means: every kept panel of the Root, and of every Tabs inside it, has
   committed a render made after the submission started. The Root passes a number through
   context; a marker inside each `<Activity>` reports it from an insertion effect, which runs
   in hidden content too (`internal-hooks.md` 3.8). So the test does not depend on what
   changed: props, state above or inside the panel and context are all covered, and so is a
   panel that is not in the DOM yet or was dropped by a reset (5.6). The selected panel passes in the commit of the request.
3. **Panels with controls of the form are rendered as shown content, concealed, for the
   hold.** A hidden render does not start a store subscription again, so for the panels that
   matter the hold uses the reveal:
   - **Which panels.** Every kept, unselected panel whose element contains an element of
     `form.elements`, looked up when all panels have caught up hidden (point 2), so each has its
     element by then. When these have caught up in turn the test runs again; a panel that has
     gained a control is added and the hold goes one more round. What is behind inside a hidden
     panel cannot be seen from outside it, which is why point 2 stays for every panel.
     When none has, there is one round more: a store that is read again can make a panel suspend
     right after it answered, with its old value still in the DOM, and it answers again only when
     it is ready. The requests are in React's sync lane (`useSyncLaneState`), as the store's
     update is: a render in another lane would commit without that update.
   - **Not before point 2.** Shown content that suspends reaches the boundaries outside the
     Tabs: a panel revealed at once while it waits for data or for an action would put the app's
     fallback over the page, and with no boundary the Root would not even get `data-pending`.
     Hidden content keeps its waiting to itself.
   - **How.** Its `<Activity>` gets `mode="visible"` and the panel element is concealed: the
     `hidden` attribute in the same commit, and `display: none !important` inline from the
     Panel's layout effect, as `<Activity>` writes it, because author CSS such as
     `.panel { display: block }` overrides the attribute (measured: visible for one or two
     frames without the inline style, none with it). `data-selected`, `aria-*` and the Tab are
     unchanged. A revealed panel has caught up when its marker reports the number from a
     passive effect, and the gate checks in a microtask after it: a store whose value changed
     has re-rendered the content by then.
   - **When it ends.** In the commit after the second submission was made, or when the hold is
     given up (the form left the document): `mode="hidden"` again.
   - **What the app sees.** Each layout and passive effect in such a panel runs once and is
     cleaned up once per submission; insertion effects do not run again; state, typed text and
     uncontrolled values are kept; nothing is painted; `focus()` from an effect does nothing;
     no view transition runs (the Panel's `<ViewTransition>` is not told of a change).
   - **Library parts in a concealed panel act as in hidden content**, through one fact read at
     two shared places. The Panel provides `ConcealedContext` (internal, `true` there) and
     writes `data-fsui-concealed` (internal) on the panel element in the same commit.
     **Overlays**: `tryShowPopover` (every popover the library shows: the popover parts,
     Tooltip, `Toast.Viewport`) and the Dialog's open return "held, not shown" (conventions
     3.9.2.3) for an element under that attribute, with no retry: nothing enters the top layer,
     nothing else is closed for it, no focus moves, no event fires. What is open in state shows
     again when the tab is selected (`nested-popups.md` 3). **Field** reads the context
     (`field-form.md` 2.6). A concealed element cannot be focused, and `Toast.Viewport` and
     Field were measured to announce nothing and start no timer there; a part that would do
     either from a mount effect reads the context too. Measured without it: a Popover,
     a modal and a non-modal Dialog open in state inside the panel each closed an open popover
     of the visible page and moved the focus to its trigger, and a hidden Field's server error
     stopped blocking (3 rows); with it none of that, and the Tabs, Form and Field suites pass
     with every hidden panel revealed at every submission.
4. **Validation comes before `submit`.** The browser validates first, so a hidden control that
   is behind can block with a value that is already gone: measured, Save selected the tab of a
   field that was valid when it showed, posted nothing and said nothing. Therefore, at the
   `invalid` event of 5.5 point 1 from a control in an unselected kept panel, the Root does not
   select the tab: the attempt is held as in point 1, in a task (the attempt is still
   validating), and made again when the panels have caught up. In the held attempt the `invalid`
   events of controls in hidden panels are cancelled and stopped at the Root, so neither a Field
   nor the app hears a complaint about a value that may be gone, and Chromium does not log that
   the control "is not focusable". The second attempt is the real one: its
   `invalid` events are answered by 5.5.

   Only the activation of a submit button's click is held (a capturing `click` listener next to
   the `submit` one notes it; Enter in a field clicks the default button): the click's dispatch
   is over, it was not cancelled, and its button, which is the submitter, belongs to the form.
   Without such a click (`requestSubmit()`, or Enter in a form without a submit button) nothing
   is held and 5.5 answers at once, so an old invalid value can refuse the first attempt:
   nothing wrong is posted. The attempt cannot be told from a script's `checkValidity()` there,
   once a refused submission has left the controls matching `:user-invalid`, and a hold would
   submit a form that nobody submitted.
5. **One submission.** While one is held, another `submit` of the same form is stopped and
   dropped, whatever its submitter, and so is another blocked attempt. The held one keeps its
   submitter; if that has left the document, the form is submitted without one; if the form
   has left, nothing is submitted.
6. **Pending.** From the stopped event to the second submission the Root has `data-pending`
   and `state.pending`, and a `Form.Root` around it is pending as during a submission
   (`data-pending`, `state.pending`, `Form.Submit`, its Fields, a `Dialog.Form`'s `pending`),
   with no gap between the hold and the submission. A second press is point 5's, not
   `whilePending`'s. Nothing is announced and no focus moves.
7. **How long.** With nothing behind, one render: measured 20 to 65 ms, 12 to 82 ms with the
   reveal. Behind: the time React needs to render the hidden content, about 230 ms for a 200 ms
   panel. A blocked attempt (point 4) adds one task.
8. **Content that is loading.** A panel that suspends without a boundary of its own has no
   commit, so the submission waits, pending, and goes out when the data is there. Content
   behind its own `<Suspense>` boundary posts what it showed before, as on screen.
9. **An action pending in a panel.** Any action pending in a kept panel holds the submission
   until it settles, whether it started while the panel was visible or hidden (React, #344; from
   the commit of its pending state on): the panel has to catch up hidden first (point 3). There is no time limit that posts or cancels: posting earlier would post
   something unchecked, and cancelling would drop the user's Save. The hold ends when the action
   settles. With a React form action or `Form.Root` the result of the post waits for that action
   anyway (conventions 2.3), so the user sees pending until the same moment either way.
10. **A hold that lasts** 10 seconds logs one development warning naming the Root.
11. **The event log** has no entry for the hold; the submission is logged when it is made.

**Not covered**, and said on the Tabs and Form pages:

- **Code that reads the form outside a submission** (the list at the top). It reads the DOM as
  it is.
- **A value from an external store that is shown in a hidden panel without a control of the
  form**: such a panel is not revealed, so text there stays old until the tab is selected.
  Nothing of it is posted.
- **Content that suspends only when it is revealed**, because the value its store has now makes it
  load something. The submission waits and nothing wrong is posted, but it is shown content: the
  app's `<Suspense>` around the Tabs shows its fallback during that Save, and with no boundary
  the page stays as it is until the data is there. With a `<Suspense>` inside the panel neither
  happens, and the field is posted with the value it showed before (point 8).
- **`requestSubmit()`, and Enter in a form with no submit button**, can be refused once for an old
  invalid value in a hidden panel (point 4): its tab opens, and nothing wrong is posted.
- **A control tied to the form by the `form` attribute** in a Tabs outside the form, and a Tabs
  under a consumer's own hidden `<Activity>`: as in 5.6.
- **An app effect that opens something** (its own `showPopover()`, a toast from an effect) in a
  panel with controls runs at a submission, as it would when the tab is selected.
- A panel with `keepMounted={false}` or `"until-found"` has nothing hidden to wait for.

`key={record.id}` on the form is still the simple way to start every panel again for a new
record: default panels are then not rendered until visited, and the gate covers the
`keepMounted` ones while they mount.

## 6. ARIA and DOM output

Per APG Tabs pattern.

| Part | Attributes |
| --- | --- |
| `Root` | `data-pending`, `data-orientation`, `data-disabled` |
| `List` | `role="tablist"`, `aria-orientation` (always set), `data-orientation`, `data-disabled`, `tabindex="0"` only while the List is the tab stop: `value` is `null`, or a controlled `value` matches no `Tabs.Tab` (section 8); with `experimental_focusGroup`: `focusgroup="tablist inline wrap nomemory"` (`block` for vertical, `nowrap` when `loop={false}`; `nomemory` so that Tab re-enters on the selected tab, not the last focused one) |
| `Tab` | `type="button"` (only when the rendered element is a `<button>`; `render={<a />}` gets no `type`, conventions 1.2), `role="tab"`, `id`, `aria-selected` (optimistic), `aria-controls` (only while its Panel is mounted, see below), `aria-disabled="true"` when disabled, `tabindex` (`0` on the optimistic tab, else `-1`; on the native `focusgroup` path unselected tabs render **no** `tabindex`, because Chromium leaves `tabindex="-1"` elements out of the group), `focusgroupstart` on the selected tab with `experimental_focusGroup` (rendered with the flag in every engine, inert where unsupported), `data-selected`, `data-pending`, `data-disabled`, `data-orientation`, `style="anchor-name: …"` |
| `Panel` | `role="tabpanel"`, `id`, `aria-labelledby`, `tabindex="0"` (overridable), `data-selected` (committed), `data-orientation`, `data-disabled`; `hidden` in `"until-found"` mode |
| `Indicator` | `aria-hidden="true"`, `hidden` when no optimistic selection, `data-selected` when there is one, `data-pending`, `data-orientation`, `style="position-anchor: …"` |

- **Ids.** `rootId = useId()`; `tabId = \`${rootId}-tab-${slug(value)}\``;
  `panelId = \`${rootId}-panel-${slug(value)}\``. `slug` replaces every character outside
  `[A-Za-z0-9-]` with `_<hex>_`, **including `_` itself (`_5f_`)**, otherwise `"a b"` and
  `"a_20_b"` would collide; the result is both a valid HTML id and a valid CSS dashed-ident
  suffix (anchor names reuse it). The root id from `useId` is used as-is in element ids; the
  anchor name escapes it the same way, so with React 19.3 ids (`_r_1_`) an anchor name is exactly
  `--fsui-tab-<tab id>`. Both parts derive ids from context plus `value`, so
  the ids need no registration pass.
- **`aria-controls` only while the Panel is mounted** (conventions 1.1.1). A Tab carries
  `aria-controls` while a `Tabs.Panel` with its `value` is mounted, and omits the key otherwise
  (a consumer's own tokens stay, conventions 1.2). The rule does not read `aria-selected`:

  | Tab | Its Panel | `aria-selected` | `aria-controls` |
  | --- | --- | --- | --- |
  | Committed selection, settled | mounted | `true` | panel id |
  | Unselected and never selected (default), or `keepMounted={false}` | not rendered | `false` | none |
  | Unselected, `keepMounted="until-found"` | mounted, `hidden` | `false` | panel id |
  | Unselected and selected before (default), or `keepMounted` (hidden `<Activity>`) | hidden, effects stopped | `false` | none (conventions 1.1.1 "Hidden content") |
  | Optimistic target of a pending switch | not rendered yet (or one of the two rows above) | `true` | none (or as that row) |
  | Previous tab during a pending switch | still mounted and on screen | `false` | panel id |
  | Selected, Panel behind a Suspense boundary showing its fallback | not mounted | `true` | none |
  | Selected, no `Tabs.Panel` with that `value` | none | `true` | none |

  **Pending switch.** `aria-selected` is optimistic and the Panel is committed (section 2), so
  the optimistic tab is selected before its panel exists. It is announced as selected at once
  (that is the feedback, and `tabindex` and focus agree with it); it names its panel from the
  commit that mounts it. The previous tab keeps naming the previous panel for as long as that
  panel is on screen. The optimistic tab does not point at the previous panel in the meantime:
  that panel is `aria-labelledby` the other tab. A rejection or a veto (9.2, 9.5) never mounted
  the panel, so no reference changes.

  **Mechanism.** The Root holds a keyed presence (`useKeyedPartPresence`,
  `internal/use-part-presence.ts`); the Panel's element registers its `value` from a layout
  effect; the Tab reads it through a context of its own, so a presence change re-renders Tabs
  and no Panel. On a switch the unmount and the mount happen in one commit and settle in one
  synchronous render before paint (inside the view transition's update when a Panel has
  `transition`).

  **Server HTML and hydration.** Until the Root's first commit every Panel counts as mounted,
  so server HTML and the hydration render give every tab `aria-controls`; the settling render
  after the first commit drops the ones without a panel. In server HTML the selected tab's
  panel is present and the others' tabs are unselected.

  **Why not the alternatives.** Dropping the reference only on the optimistic tab, derived from
  `optimistic !== committed`, needs no registration but is wrong whenever the committed panel
  is not mounted (a boundary around the Panel showing its fallback, a missing Panel) and keeps
  Tabs outside 1.1.1. Making `aria-selected` follow the committed value silences the optimistic
  feedback for assistive technology only, and puts focus and the tab stop on a tab announced as
  not selected for as long as the action takes.
- **`aria-orientation` is always emitted** on the list, even for the default horizontal, so the
  attribute agrees with `data-orientation`.
- **Panel `tabindex="0"`.** APG wants the panel in the tab sequence when it contains no focusable
  content; the library cannot know that, so it defaults to `0` like Radix and Base UI, and a
  consumer with a focusable first child passes `tabIndex={-1}`.
- **Disabled.** `Root disabled` disables every Tab. A disabled Tab stays focusable
  (`aria-disabled`, not `disabled`) per conventions section 3.6.

## 7. State exposure

| Attribute | On | Source | Meaning |
| --- | --- | --- | --- |
| `data-pending` | `Root` | `useTransition` | A dispatch is in flight (including a suspending panel's wait). |
| `data-pending` | `Tab` | `pending && optimistic === value` | This tab is the one the user is waiting on. |
| `data-pending` | `Indicator` | `pending` | Convenience for a pulsing marker. |
| `data-selected` | `Tab`, `Indicator` | optimistic | Immediate. |
| `data-selected` | `Panel` | committed | Only present on the committed panel (relevant with `keepMounted`). |
| `data-disabled` | `Root`, `List`, `Tab`, `Panel` | prop | |
| `data-orientation` | every part | prop | Value-carrying enum. Every part whose state has `orientation` renders it (conventions 4.1 rule 2). |

Panels never carry `data-pending` (conventions section 4.3). Dimming the current panel while the
next one loads is `.root[data-pending] .panel { opacity: .6 }`.

```css
.tab[data-selected] { color: var(--accent); }
.tab[data-pending]::after { content: ""; /* spinner */ }
.tab[aria-disabled="true"] { opacity: .4; }
.root[data-pending] .panel { opacity: .6; transition: opacity 150ms 150ms; }
.list[data-orientation="vertical"] { flex-direction: column; }
```

## 8. Keyboard interaction

Per APG Tabs. All handling lives in `List`'s `onKeyDown` (navigation) and `Tab`'s `onKeyDown`
(activation) and `onFocus` (automatic activation).

| Key | Horizontal | Vertical | Effect |
| --- | --- | --- | --- |
| `ArrowRight` / `ArrowLeft` | next / previous tab (swapped under `direction: rtl`) | ignored | Move focus; wrap if `loop`. Automatic mode dispatches via the focus event. |
| `ArrowDown` / `ArrowUp` | ignored | next / previous tab | Same, wrap included. |
| `Home` / `End` | first / last tab | first / last tab | Same. A disabled tab is in the sequence and can be the first or last (conventions 3.10). |
| any of these with Alt, Ctrl or Meta, or already `defaultPrevented` | | | Not handled: the key is the browser's (`isPlainKey`, conventions 3.10). |
| `Enter` / `Space` on a tab | | | `preventDefault()`, dispatch unless already the optimistic selection or disabled. Handled on keydown so a `render`ed non-button element behaves the same. |
| `Tab` | | | Native. Leaves the list; the next stop is the selected panel (`tabindex="0"`) or its first focusable child. |
| `Shift+Tab` from the panel | | | Native. Lands on the tab with `tabindex="0"`, which is the optimistic selection. In manual mode this may differ from the last tab the user arrowed to; the APG reference implementation behaves the same way. |

Roving tabindex details:

- The tab with `tabindex="0"` is the optimistic selected tab. When `value` is `null`, no tab has
  `tabindex="0"`; instead the `List` itself gets `tabindex="0"` and, on receiving focus **from
  outside the list** (`relatedTarget` not inside it), moves it to the first non-disabled tab
  (first tab if all are disabled). Focus arriving from a tab inside the list is left alone;
  otherwise Shift+Tab from a tab would bounce back into the list, a trap in manual mode. The
  redirect never dispatches in either mode (its `relatedTarget` is the List itself, 4.1): Tab-key
  entry or a click on empty tablist space focuses the first enabled tab and leaves selection to
  the next arrow key or click. Shift+Tab from a tab stops once on the List and then leaves it
  (not a trap).
- **Controlled `value` that matches no Tab** (product-owner decision; e.g. Tabs-as-links on a
  sub-route, 11.4): no tab has `tabindex="0"`, so without help the Tab key would skip the whole
  tablist. `List` checks in a layout effect whether any registered tab's value equals the
  committed value (a DOM query, `[role="tab"][data-value]`, no registration state); if none does,
  the List takes `tabindex="0"` exactly as in the `null` case, redirecting to the first tab, and
  warns once in development that `value` matches no `Tabs.Tab`. The user sees the same thing
  (Tab key lands on the first tab) and every attribute stays React-owned.
- Navigation reads the DOM at keydown time: `list.querySelectorAll('[role="tab"]')` filtered to
  tabs whose closest `[role="tablist"]` is this list. Disabled tabs are included (focusable).
  Nothing is registered.
- Focus moves with `next.focus({ focusVisible: true })` (survey: adopt) so the ring is shown even
  if the engine's heuristic would not.
- `direction` is read with `getComputedStyle(list).direction` at keydown time; no `dir` prop.
- Handled keys call `preventDefault()` so an overflowing tab strip does not also scroll.
- Key events with `altKey`, `ctrlKey` or `metaKey` set are ignored by the arrow / Home / End
  navigation and by Enter / Space activation, so browser and OS shortcuts keep working.

`experimental_focusGroup`: when on, `List` renders
`focusgroup="tablist inline|block wrap|nowrap nomemory"` and the selected Tab renders
`focusgroupstart`, in every engine. The List detects the native path with
`"focusGroup" in HTMLElement.prototype` (the IDL attribute is camel-cased; `"focusgroup"` is
always false, issue #43) through `useSyncExternalStore` with a server snapshot of `false`, so the
answer is `false` on the server and during hydration and the client re-renders with the real one
afterwards. Where true, the arrow/Home/End branch of the JS handler is skipped and the browser
moves focus, and unselected Tabs render **no** `tabindex` (Chromium leaves `tabindex="-1"`
elements out of the focusgroup; with roving tabindex the browser moved nothing); `nomemory` plus
`focusgroupstart` make Tab enter on the selected tab, as the APG requires, rather than on the
last focused one, which differs under manual activation. The Tab's `focus` handler still
provides automatic activation. Where false, nothing changes: roving tabindex and the JS handler
(conventions section 8; findings in `memo/developer/cross-engine.md`).

## 9. Async walkthroughs

Notation: `C` = committed value, `O` = optimistic value, `P` = Root pending.

### 9.1 Selecting a tab whose panel suspends

Uncontrolled, `defaultValue="general"`, no action. The billing panel calls `use(billingPromise)`;
the nearest `<Suspense>` is above `Tabs.Root` and already revealed.

1. User clicks "Billing". Tab dispatches inside `useTransition`: `addTransitionType("fsui-tabs")`
   and `"fsui-tabs-next"`, `setOptimistic("billing")`, `await undefined`.
2. Sync render: `O="billing"`, `C="general"`, `P=true`. "Billing" Tab gets `aria-selected`,
   `data-selected`, `data-pending`, `tabindex="0"`; "General" loses them. Root gets `data-pending`.
   Indicator moves to "Billing". The **general panel is still rendered** (committed), and
   "General" still names it with `aria-controls`; "Billing" has no `aria-controls` yet (section 6).
3. The action resolves at once; the post-await `setInternal("billing")` is a transition update.
   React renders the billing panel in the transition lane; it suspends. Because the boundary above
   is already revealed and the update is a transition, React keeps the current DOM: the general
   panel stays, no fallback. `P` stays true. The Tab shows a spinner through `data-pending`, and
   `.root[data-pending] .panel` dims the general panel.
4. `billingPromise` resolves. The transition commits: `C="billing"`, `P=false`, `O` converges.
   General panel is hidden (unmounts with `keepMounted={false}`), billing panel mounts; with `transition="fade"` on both panels the
   commit runs an exit and an enter in one view transition. In the same commit "Billing" gains
   `aria-controls` and "General" loses it.

If the consumer wants a skeleton instead of a wait, they key a boundary inside the panel
(`<Suspense key="billing" fallback={<Skeleton />}>`); a newly mounted boundary shows its fallback
immediately (conventions section 6). Then step 3 commits at once with the skeleton and `P` drops.

### 9.2 Async action that rejects

Controlled, `value={tab}`, `valueChangeAction={async (next) => { await save(next); startTransition(() => setTab(next)); }}`.

1. Click "Billing": `O="billing"`, `P=true`, Tab and Root `data-pending`.
2. `save` rejects. The transition ends; the error is reported (conventions 2.4).
   The consumer's `setTab` never ran, so `C="general"`; `O` reverts to `"general"`.
3. Final render: "General" Tab selected again, Indicator slides back, no `data-pending`. The
   general panel was never replaced, so nothing in the content region changed.

Uncontrolled is identical: the post-await `setInternal` is skipped on rejection. A consumer who
catches inside the action instead gets a resolved action: in controlled mode `setTab` is their
choice; in uncontrolled mode the new value commits (conventions section 2.4).

### 9.3 Rapid arrow keys with automatic activation

`defaultValue="a"`, tabs a, b, c, d, every panel suspends for 300 ms, `valueChangeAction` absent.
The user presses ArrowRight three times in 100 ms.

1. Press 1: focus b, focus event dispatches b (id 1). `O="b"`, `P=true`.
2. Press 2: focus c, dispatches c (id 2). Reducer rebases: `O="c"`. Tab c is `data-pending`,
   b is not.
3. Press 3: focus d, dispatches d (id 3). `O="d"`.
4. Each action resolves immediately. Guard: only id 3 commits `setInternal("d")`; ids 1 and 2 are
   dropped. The three transition updates to the same hook are entangled, so React renders once
   with `C="d"`; panel d suspends; the panel for a stays.
5. Panel d resolves: `C="d"`, `P=false`. Panels b and c were never committed, though their
   `use()` promises may have been started by interrupted renders.

With an awaited server action instead, three requests go out; the guard still commits only the
latest, and `P` stays true until all three settle (React's pending state covers every action
started through the hook). This is the case where `activationMode="manual"` is recommended.

### 9.4 Clicking back to the committed tab while another is pending

`C="a"`, user clicks b (slow panel): `O="b"`, `P=true`. User clicks a. Because the no-op check
compares against `O`, this is a real dispatch (id 2): `O="a"`, Tab a `data-pending`. When b's
action resolves it is not the latest and does not commit; a's commits `setInternal("a")`, a
no-change update. Panel a was never replaced. The user has cancelled the switch, and the library
never needed an abort signal to do it.

### 9.5 Controlled parent that ignores the change

`value="a"`, `valueChangeAction={() => {}}` (parent never updates). Click b: `O="b"`, `P=true`
for one tick; action resolves; `O` reverts to `"a"`. Tab b flashes selected for a frame and
returns. Focus stays on b with `tabindex="-1"`. This is the documented behaviour of
`useOptimistic`; a parent that wants to veto does nothing, and the UI returns to the parent's
value.

### 9.6 `value` prop changes while pending

Controlled, parent switches `value` from `"a"` to `"c"` (router navigation) while a dispatch of
`"b"` is pending. The reducer re-runs against the new base, so `O` stays `"b"` until the action
settles, then converges to `"c"`. Panels follow `C`: a, then c. The pending Tab stays b. No
special code.

## 10. ViewTransition

### 10.1 What animates when

Verified on React 19.3.1 (team lead's probe `memo/architect/probes/toggle-viewtransition-optimistic.mjs`,
and `memo/architect/tabs-notes.md` probe 5): `useOptimistic` updates render on the sync lane, and
react-dom calls `startViewTransition` only when every lane in the commit is a transition, retry or
idle lane. So:

| Commit | Lane | `<ViewTransition>` fires? | What changes in Tabs |
| --- | --- | --- | --- |
| Optimistic click / arrow press | sync | **No** | Tab `aria-selected`, `data-selected`, `data-pending`, `tabindex`; Indicator `position-anchor`; Root `data-pending` |
| Action settles (success) | transition | Yes | Panel swap (exit + enter), `data-pending` removed; Indicator unchanged (already moved) |
| Action rejects or parent vetoes (snap-back) | transition | Yes | Tab attributes revert, Indicator `position-anchor` reverts |
| `value` prop changes from outside (controlled, in a transition) | transition | Yes | Everything |
| Suspense reveal inside a panel | retry | Yes | Panel content |

Consequences, stated so nobody is surprised:

- **Panels animate through `<ViewTransition>`.** They render committed state, which only changes
  in transition commits. The `transition` prop on `Panel` is the main consumer API.
- **The Indicator animates through CSS transitions, not `<ViewTransition>`.** Its move happens in
  the optimistic commit. A view transition would run only on snap-back, which would double-animate
  against the CSS transition, so `Indicator` takes no `transition` prop and renders no boundary.
- **`Tab` has no `transition` prop and renders no boundary**: everything it renders is
  optimistic (conventions 5.1, the rule for every such part). Styling that reacts to the click
  uses CSS transitions on `[data-selected]` / `[data-pending]`; a consumer who wants the settle
  commit to animate a tab's content (a spinner in `children` leaving) wraps it in their own
  `<ViewTransition>` keyed on `fsui-tabs`.
- `useDeferredValue(optimistic)` does not rescue the Indicator: probed, the deferred render also
  commits without a view transition while an action is pending.
- **No `transition`, no boundary** (conventions 5.1, #35). A `<ViewTransition>` that mounts or is
  revealed in a transition commit starts the browser's 250 ms root cross-fade even with
  `"none"`, and the next commit waits for it; measured on this very component at about 300 ms per
  tab switch with `keepMounted={false}` or `true`. So `Panel` and `Tab` render the boundary only
  when `transition` is set, and the prop is static (toggling it remounts the part). Consumers who
  set `transition` on a Panel accept the page cross-fade on every switch unless they add the
  page-policy CSS from conventions 5.1.

### 10.2 Wiring

- `Panel`: when rendered, `<div …/>` wrapped in a `<ViewTransition>` **only
  when `transition` is given** (conventions 5.1, #35). A string is keyed on the Tabs Root's instance type
  (conventions 5.1, "The string is a type map", #242; a Tabs nested inside this Panel does not name it; a Tabs beside this one never did, React does not reach it): a selected Panel at rest starts no view
  transition for an unrelated commit, and content that changes inside it in a commit of its own
  does not animate. A controlled `value` the parent changes in its own transition needs a map keyed on
  `fsui-tabs` and `addTransitionType("fsui-tabs")` in that transition (with `keepMounted` false
  or true the Panel also mounts or is revealed, and `enter` / `exit` carry a string without
  any type). This matters most here: a Panel with
  `keepMounted={false}` mounts on every switch and one with `keepMounted` is revealed by
  `<Activity>` on every switch; either would start the page cross-fade (measured about 300 ms per
  switch) if a boundary were present, so without the prop none is.
  With `keepMounted={false}` the whole boundary mounts and unmounts, so a switch is one
  `exit` and one `enter`. In the default and `keepMounted` modes the boundary sits inside `<Activity>`, and the
  mode flip inside the library's transition yields the same `exit` / `enter`. In `"until-found"`
  mode the boundary persists and the attribute flip is an `update` on both panels.
- `Indicator`: a bare `<span>`. The `position-anchor` inline style follows the optimistic tab;
  the consumer's CSS `transition` on `left` / `width` (or `top` / `height`) animates the move
  because the anchored inset's used value changes. Blink and WebKit interpolate `anchor()` /
  `anchor-size()` values (WPT `anchor-transition-default.html`); Gecko does not yet
  (`docs/research/popover-anchor-tooltip.md`), so in Firefox the indicator jumps. That is a
  missing animation, not a broken feature, and the library ships no JS measurement fallback.
  In development an absolutely positioned, empty Indicator with no width or height gets a
  `console.warn` naming the anchor sizing it lacks (conventions 9.5, #298).
- `Tab`: `<button …/>`, never wrapped.

Types added per dispatch: `fsui-tabs`, and `fsui-tabs-next` or `fsui-tabs-prev` when both the
committed tab and the target tab are in the DOM. Root's `transitionTypes(next, prev)` looks both
tabs up **by id** under `rootRef.current.getRootNode()` (works in shadow DOM) and compares them
with `compareDocumentPosition`; nothing is threaded through `select`, so a `"platform"` dispatch
from a panel's `beforematch` gets a direction too. The
base for direction is the **committed** value because the panel is what the direction animates;
overlapping dispatches in opposite directions collect both types, and the consumer's type map
should then list `"fsui-tabs-next"` first or map both to the same class.

### 10.3 Consumer usage

```tsx
<Tabs.Root defaultValue="general">
  <Tabs.List aria-label="Settings">
    <Tabs.Tab value="general">General</Tabs.Tab>
    <Tabs.Tab value="billing">Billing</Tabs.Tab>
    <Tabs.Indicator />
  </Tabs.List>
  <Tabs.Panel value="general" transition={{ "fsui-tabs-next": "slide-left", "fsui-tabs-prev": "slide-right", default: "fade" }}>…</Tabs.Panel>
  <Tabs.Panel value="billing" transition={{ "fsui-tabs-next": "slide-left", "fsui-tabs-prev": "slide-right", default: "fade" }}>…</Tabs.Panel>
</Tabs.Root>
```

```css
/* Indicator: anchor positioning places it, a CSS transition slides it (Blink, WebKit). */
.list { position: relative; }
.indicator {
  position: absolute;
  bottom: 0;
  left: anchor(left);
  width: anchor-size(width);
  height: 2px;
  background: var(--accent);
  transition: left 200ms ease-out, width 200ms ease-out;
}
.indicator[data-pending] { animation: fsui-pulse 1s infinite; }

/* Tab feedback on click is CSS too; the view transition only covers the settle commit. */
.tab { transition: color 120ms; }
.tab[data-selected] { color: var(--accent); }

/* Panels: cross-fade by default, directional slide when the type says so. */
::view-transition-old(.fade) { animation: 120ms ease-in both fsui-fade-out; }
::view-transition-new(.fade) { animation: 120ms ease-out both fsui-fade-in; }
::view-transition-old(.slide-left) { animation: 160ms ease-in both fsui-slide-out-left; }
::view-transition-new(.slide-left) { animation: 160ms ease-out both fsui-slide-in-right; }
/* …slide-right mirrored… */

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
  .indicator, .tab { transition: none; }
}
```

On click the Indicator and Tab styling move at once through CSS transitions; on rejection the
same CSS transitions carry them back. Panels never change optimistically (they render committed
state), so a rejected action produces no panel animation at all, and a successful one produces
exactly one exit/enter pair.

The release-post pattern `<ViewTransition update="auto" default="none"><Suspense>` is the
consumer's to use **inside** a panel when they key a boundary there: the fallback appears without
animation and the reveal animates. The library does not render Suspense, so it does not render
that pair.

## 11. Call-site examples

### 11.1 Panels that load with `use()`

```tsx
"use client";
import { Suspense, use } from "react";
import { Tabs } from "@funstack/ui/tabs";

function Orders({ promise }: { promise: Promise<Order[]> }) {
  const orders = use(promise);
  return <OrderTable orders={orders} />;
}

export function Account({ profile, ordersPromise }: Props) {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <Tabs.Root defaultValue="profile">
        <Tabs.List aria-label="Account">
          <Tabs.Tab value="profile">Profile</Tabs.Tab>
          <Tabs.Tab value="orders">{({ pending }) => <>Orders {pending && <Spinner />}</>}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="profile"><Profile data={profile} /></Tabs.Panel>
        <Tabs.Panel value="orders"><Orders promise={ordersPromise} /></Tabs.Panel>
      </Tabs.Root>
    </Suspense>
  );
}
```

Clicking "Orders" keeps the profile panel visible, shows the spinner in the tab, and swaps when
`ordersPromise` resolves. The boundary above is for first mount only.

### 11.2 Persisting the selection with a Server Function

```tsx
// actions.ts
"use server";
export async function saveActiveTab(tab: string) { await db.user.update({ activeTab: tab }); }
```

```tsx
// account-tabs.tsx
"use client";
import { Tabs } from "@funstack/ui/tabs";
import { saveActiveTab } from "./actions";

export function AccountTabs({ initialTab, children }) {
  return (
    // Switch immediately; persist in the background. Preferred for a preference.
    <Tabs.Root defaultValue={initialTab} valueChangeAction={(next) => { void saveActiveTab(next); }}>
      {children}
    </Tabs.Root>
  );
}
```

To make the switch wait for the save (the tab shows `data-pending` until the server responds, and
a failure rolls the selection back and is reported (conventions 2.4)), await it and prefer manual
activation so arrow keys do not each start a round trip:

```tsx
<Tabs.Root
  defaultValue={initialTab}
  activationMode="manual"
  valueChangeAction={async (next) => { await saveActiveTab(next); }}
>
```

A Server Component cannot pass `saveActiveTab` directly as `valueChangeAction`: the library calls
the action with `(next, details)`, and `details.event` is a DOM `Event`, which cannot be
serialised to a Server Function. The wrapper component above is required (see Conventions
feedback, item 1).

### 11.3 Controlled by the router

```tsx
"use client";
const tab = useSearchParam("tab") ?? "general";
const navigate = useNavigate();

<Tabs.Root value={tab} valueChangeAction={(next) => { navigate(`?tab=${next}`); }}>
```

The router update is in the sync prefix, so it is a transition update; if the route's loader
suspends, the Tabs stays on the old panel with `data-pending` until the navigation completes.

### 11.4 Preserved panels and find-in-page

```tsx
<Tabs.Root defaultValue="editor">
  <Tabs.List aria-label="Document">
    <Tabs.Tab value="editor">Editor</Tabs.Tab>
    <Tabs.Tab value="preview">Preview</Tabs.Tab>
    <Tabs.Tab value="changelog">Changelog</Tabs.Tab>
  </Tabs.List>
  <Tabs.Panel value="editor"><Editor /></Tabs.Panel>                      {/* keeps the draft once visited */}
  <Tabs.Panel value="preview" keepMounted><Preview /></Tabs.Panel>        {/* pre-rendered */}
  <Tabs.Panel value="changelog" keepMounted="until-found"><Changelog /></Tabs.Panel> {/* Ctrl+F finds it */}
</Tabs.Root>
```

### 11.5 Tabs as links

```tsx
<Tabs.Root value={pathname} valueChangeAction={(next) => { navigate(next); }}>
  <Tabs.List aria-label="Docs">
    <Tabs.Tab value="/docs/start" render={<Link href="/docs/start" />}>Start</Tabs.Tab>
    <Tabs.Tab value="/docs/api" render={<Link href="/docs/api" />}>API</Tabs.Tab>
  </Tabs.List>
</Tabs.Root>
```

With a `Link` element the Tab's keydown handler covers Space (an anchor does not click on Space).
`role="tab"` and `aria-selected` win over the link's own attributes. Enter on the link runs the
Link's handler first, then the library's (conventions section 1.2), and `preventDefault()` in
the library handler stops the native navigation; the route change comes from
`valueChangeAction`. Panels may be omitted when the route renders the content.

## 12. Test plan

Moved to `design/CHANGELOG.md` (part "tabs.md"). Not part of the contract: the code and the tests are the reference.

## 13. Implementation notes

Moved to `design/CHANGELOG.md` (part "tabs.md"). Not part of the contract: the code and the tests are the reference.
