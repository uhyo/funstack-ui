# Proposal (#288): `EventLogProvider`, an app-level channel for observing the library

> **Status: PROPOSAL, not a rule.** Nothing here is binding and nothing is implemented. No
> other document has changed. If the user approves, the rules move into `design/conventions.md`
> with a `design/CHANGELOG.md` entry, and this file is deleted.

Replaces the withdrawn `onOpenChangeRequest` (#282). Source: dogfood run 10, F5
(`memo/product-owner/dogfood-10-friction.md`). Working notes: `memo/architect/288-notes.md`.

## 1. Purpose

Logging a request needs an action prop today, and an action prop, even a synchronous one, makes
the part wait for every pending action in the app (F5: 1082 ms against 273 ms to open a menu).
#282 answered with a third callback kind on every Root. That was withdrawn: a component prop
should either decide (an action) or be told (an `on*` fact), and the third kind reported one
close twice.

This proposal leaves component props alone. **Observation is a separate channel, above the
components**: one provider, one callback, called for each event the two existing channels carry.
It adds no kind of event; it lists the ones that exist. React does the same for rendering
(`<Profiler onRender>`) and errors (`onCaughtError` on the root): the component API stays about
behaviour, and the app observes from outside.

`docs/vision.md` needs one sentence at the end of principle 3, so that nobody reads the log as a
third kind of prop. Proposed:

> Observing is neither: an app that logs or measures what the components do listens on one
> app-level channel (`<EventLogProvider onEvent>`), which never decides and never delays a
> component.

## 2. API

```tsx
import { EventLogProvider } from "@funstack/ui/event-log";

<EventLogProvider onEvent={(entry) => analytics.track(entry)}>
  <App />
</EventLogProvider>
```

```ts
interface EventLogProviderProps {
  /** Called for every entry from a library part below this provider. */
  onEvent?: (entry: EventLogEntry) => void;
  /** A label for the entries from below; they carry it in `entry.scope`. */
  id?: string;
  children?: ReactNode;
}
```

- Entry `@funstack/ui/event-log` (and the root entry), a client module, next to
  `@funstack/ui/csp`. The name follows `CSPProvider`.
- `onEvent` is an `on*` handler and follows the one handler rule (conventions 2.1): called
  synchronously, outside any transition, not awaited. What it reports is a fact about the
  library (it is making this call now), whatever the entry's `kind`. It goes on the handler
  allow-list.
- No prop is added to any component, and no component behaves differently under a provider.

## 3. The entry

```ts
interface EventLogEntry {
  /** Which channel carried it: asked of the app (an action's), or told (a fact handler's). */
  readonly kind: "request" | "fact";
  /** The component as imported: "Menu", "Dialog", "NavigationMenu". */
  readonly component: string;
  /** The part that owns the state: "Root", "Item". */
  readonly part: string;
  /** The prop that hears this event on that part, passed or not: "openChangeAction", "onOpenChange". */
  readonly prop: string;
  /** The state: "open". */
  readonly state: string;
  /** The value asked for or reported. */
  readonly next: unknown;
  /** What the prop receives as `details`, without `reject`: `event`, `reason` (on every change), component fields. */
  readonly details: ActionDetails & { readonly reason?: ChangeReason };
  /** The `id`s of the providers above the part, outermost first. */
  readonly scope: readonly string[];
}
```

- **One entry per call the library makes or would make.** An entry is emitted exactly where
  `prop` is called, or would be called if it were passed. The two cases with nobody to ask are
  filed where the rules already file them: an uncontrolled owner's urgent write is a
  `"request"` (the action's dispatch), and a part's close on a controlled Root without
  `openChangeAction` is a `"fact"` (conventions 3.9.14). **No change is reported twice**; the
  log has the double report of #282 nowhere.
- **`next` and `details` are the callback's own arguments**, so the docs of each prop are the
  docs of its entries, and `details.reason`, `details.event` and Dialog's `details.returnValue`
  need no second definition. The log cannot refuse: there is no `reject`.
- **Strings, not unions**, for `component`, `part`, `prop` and `state`: a new component is not
  a type change for consumers. `kind` is a union that may grow; the docs say to ignore an
  unknown kind.
- **Instance identity is `scope`**, set by the app, as `<Profiler id>` is:

  ```tsx
  <EventLogProvider id="orders">
    {rows.map((row) => (
      <EventLogProvider key={row.id} id={`row:${row.id}`}>
        <RowMenu row={row} />   {/* entries: scope ["orders", "row:42"] */}
      </EventLogProvider>
    ))}
  </EventLogProvider>
  ```

  No element is in the entry: most owners render none (`Popover.Root`), and `details.event`
  already has the target of the gesture. No id prop is added to the parts.

## 4. Timing and errors

- **Synchronous, where the dispatch or the fact is**, immediately before the part's own prop
  would be called: a request before the transition starts or the urgent write is made, a fact
  before `onOpenChange`. Entries are therefore in causal order, also when a callback causes a
  further dispatch.
- **Outside any transition, not awaited, the return value ignored.** A `setState` in `onEvent`
  is an urgent update. A provider never puts an owner on the awaited path and never changes its
  mode: an uncontrolled Root with no action stays urgent, which is the zero-wait logging F5
  asked for.
- **A request entry is an attempt.** It is emitted before the action, so a request that is
  rejected, refused or superseded was still logged. Outcomes are not in v1 (question 4).
- **Request then fact** for one popup happens only when both really happened: a part's close is
  awaited, then the user presses Escape (conventions 3.9.5). Two entries, two events.
- "Where the dispatch is" is not always a DOM event: a hydration open is emitted from the mount
  effect, a HoverCard open from its timer, a Close part's close after its own `action` settles.
- **A throw or a rejected promise from `onEvent` goes to `reportError`**; the part continues.

## 5. Scope

- **Outside a provider**: no entries. There is no global fallback.
- **Nested providers bubble**: every provider above the part with an `onEvent` is called,
  innermost first, with the same entry. A provider without `onEvent` only labels. No way to
  stop the bubbling: a feature's logger must not be able to silence the app's analytics (nested
  Profilers behave the same).
- **Portals and popups** follow React context, so a popup's content is in its Root's scope.
- **Server rendering**: nothing is emitted (no events happen). The provider is a client
  component and `onEvent` a client function; an entry holds a native `Event` and is not
  serialisable, so a Server Function is not accepted. Wrap the provider in a client component.
- **Hydration**: a popup found open at hydration emits its request (`reason: "platform"`,
  `event: undefined`) at mount, as the action is called.
- **JS-free mode** (a Popover, Dialog or `NavigationMenu.Item` without state props): no
  entries. The browser owns the state and the library calls nothing there. A provider cannot
  switch the mode. See question 5.

## 6. Coverage

v1 is the nine owners of an overlay's `open`; then every action and handler, family by family.
What the kinds mean:

| Family | `"request"` | `"fact"` |
| --- | --- | --- |
| Overlays (the nine owners), `state: "open"` | Opens, and the closes a part asks for: Trigger, item, Close, Form, a key (`openChangeAction`) | Dismissals: Escape, light dismiss, focus leaving, a swipe; a part's close on a controlled Root without an action (`onOpenChange`; always `false`) |
| Discrete state: Tabs, Accordion, Collapsible, Toggle, ToggleGroup, Checkbox, Switch, RadioGroup, CheckboxGroup, Select, MultiSelect and Combobox values, Menu's checkable items | Every change, a form reset and hydration included (`<state>ChangeAction`) | none |
| Continuous: Slider, NumberField, TextField | Each step (`valueChangeAction`) and each commit (`valueCommitAction`), told apart by `prop` | none |
| Text: Combobox input, OTPField | none | each edit (`onInputValueChange`, `onValueChange`) |
| Pure triggers: Button, `Menu.Item`, OTPField's `completeAction`; Toast | the activation (`action`), no `next` | a toast that left (`onClose`) |

Text and form values are user data (an OTP code, a search text). Before the later phases ship,
the rule for `next` on those entries must be decided (question 6).

## 7. Cost

- Each state owner reads one context (`use(EventLogContext)`), `null` without a provider. No
  provider: one `null` check per dispatch, no entry object, no behaviour change.
- The provider keeps `onEvent` in a ref and its context value depends on `id` and the parent
  only, so a new handler function each render re-renders nothing below.
- Call points are the existing ones: the overlay Root's dispatch and fact report
  (`internal/overlay/use-overlay-root.ts`), later the shared dispatch
  (`internal/action/use-controllable-action.ts`) and `internal/action/call-urgent-handler.ts`.
  Nothing is added to a part's render output or its props.
- A Slider drag under a provider emits one entry per step; the consumer filters.

## 8. Alternatives rejected

| Alternative | Why not |
| --- | --- |
| A per-Root request handler (`onOpenChangeRequest`, #282, withdrawn) | A third kind of component prop next to "decides" and "is told"; one close reported on two props; a prop to add to every owner and to wire on every instance. |
| `onOpenChange` also hears requests | Two meanings for one name; it would be called with `true`, and `onOpenChange={setOpen}` would open urgently before the action is asked. |
| A global singleton (`subscribe(listener)` in a module) | No scope: two React roots, a micro-frontend, a test and a Storybook story share one listener list; nothing can label a subtree; module state that a duplicated copy of the package splits silently. Context gives all of that and is how `CSPProvider` already works. |
| DOM `CustomEvent`s dispatched from the parts | Most owners have no element; it makes a second public event surface on the DOM; ordering against the platform's own events would be another contract. |
| Nearest provider only | An inner logger would hide the entries from the app's analytics. |
| Outcome entries (`"settled"`) in v1 | They double the entry count and need rules for superseded and rolled-back requests. The committed state is already observable. Left open (question 4). |

## 9. Open questions for the user

1. **Names**: `EventLogProvider`, `onEvent`, `EventLogEntry`, `@funstack/ui/event-log`.
2. **Identity**: `scope` from provider `id`s (recommended), or an id prop on each owner, or an
   element in the entry.
3. **Nested providers**: bubble to all (recommended), or nearest only.
4. **Outcomes**: none in v1 (recommended); a `"settled"` kind with the outcome can be added
   later without changing the existing entries.
5. **JS-free mode**: no entries (recommended, documented on the mode's page), or facts emitted
   from the `toggle` event for both opens and closes.
6. **Values of text and form controls** in the later phases: recommended that text entries
   (Combobox input, OTPField, TextField) carry no `next`, and that this is decided before those
   phases, not in v1.
7. **`prop` and `state` both** in the entry (recommended: `prop` ties an entry to one documented
   prop and tells a commit from a step; `state` is what a filter reads), or `state` alone until
   commit actions are covered.
8. **The `docs/vision.md` sentence** in section 1.
