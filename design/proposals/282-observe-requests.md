# Proposal (#282): `on<State>ChangeRequest`, a handler that observes requests

> **Status: PROPOSAL, not a rule.** Nothing here is binding and nothing is implemented. No
> other document under `design/` has changed. If the user approves, the rules move into
> `design/conventions.md` 2.1 and `design/overlay-open-state.md` 3.9 with a
> `design/CHANGELOG.md` entry, and this file is deleted.

Source: dogfood run 10, F5 (`memo/product-owner/dogfood-10-friction.md`). Working notes:
`memo/architect/282-notes.md`.

## 1. The problem

A request (a Trigger click, an item activation, a Close part) can be heard in one place, the
action prop, and an action prop is never free: with it, even a synchronous one, the change runs
in a transition and waits for every pending action in the app (conventions 2.3 item 5). Measured
in F5: opening a menu while a row save was pending took 1082 ms with a logging-only
`openChangeAction` and 273 ms without. `onOpenChange` hears facts only, and a handler on the
`render` element hears the input, not the request (it runs for a click that changes nothing and
misses keys, hover and routed commands). So a consumer cannot log requests without changing the
behaviour that is logged.

## 2. The proposal

One new handler next to every state change action, named `on<State>ChangeRequest`:

```tsx
<Menu.Root
  onOpenChangeRequest={(open, { reason }) => track(open ? "menu open" : "menu close", reason)}
  onOpenChange={(open, { reason }) => track("menu dismissed", reason)}
>
```

This Root has no action prop, so it stays on the urgent path: the Trigger opens it in the click,
whatever is pending elsewhere.

```ts
onOpenChangeRequest?: UrgentChangeHandler<boolean, <C>OpenChangeDetails>;
```

- **Name.** `on<State>Change` + `Request`: it reads as a set with `openChangeAction` (asked) and
  `onOpenChange` (told), and the `on` prefix carries the handler rule. It reports a fact as
  conventions 2.1 defines one: the request had already been made when the handler hears of it,
  and the library cannot take a click back. The fact is "a part asked", not "the state changed".
- **Signature.** The existing `UrgentChangeHandler` type with the component's existing details
  type: `next`, then `reason`, the native `event`, Dialog's `returnValue`. The same arguments
  the action gets, **without `reject`** (handlers' details are not `Rejectable`). No new type and
  no new `reason` value. `details` is serialisable as it is for the other two props, so a Server
  Function may be passed; it is not awaited.
- **Contract.** The one handler rule (conventions 2.1), unchanged: synchronous, outside any
  transition, not awaited, no pending or optimistic state, may return a promise, a throw or a
  rejection goes to `reportError` and the request goes on.

### 2.1 When it is called

**Once for each request the owner takes up, synchronously where the request is made, before
anything else the library does with it** (before the transition starts and the action is
called, or before the urgent write). It is called whether or not there is an action prop. The
implementation is one call in the owner's dispatch (`internal/overlay/use-overlay-root.ts`,
`send` and the 3.9.14 close).

| Case | Calls, in order |
| --- | --- |
| Uncontrolled, no action: Trigger, item, Close, a key that opens | `onOpenChangeRequest`; the urgent write. Nothing waits. |
| An action prop (uncontrolled or controlled) | `onOpenChangeRequest` in the event; then the transition and `openChangeAction`. The handler never waits; the change waits as it does today. |
| Controlled, no action, a part's close (3.9.14) | `onOpenChangeRequest(false)`; the library hides; `onOpenChange(false, { reason: "activate" })`. Asked, then told, with the same `details.event`. |
| Controlled, no action, an open (3.9.14) | Nothing: the request is dropped (the existing development warning). |
| A fact: Escape, light dismiss, focus leaving, a swipe | `onOpenChange` only, as today. |
| A fact with `reason: "activate"` (a consumer's own invoker button, a non-button Trigger pressed while open; 3.9.2) | `onOpenChange` only. The browser performed it: no request was made. |
| A request with `reason: "dismiss"` (the pointer leaving a hover-opened submenu; 3.9.2) | `onOpenChangeRequest`, then the action if any. |
| A popup found open at hydration (3.9.12) | `onOpenChangeRequest(true, { reason: "platform", event: undefined })`, from the mount effect. |
| A request that changes nothing (the value is already intended), a disabled part | Nothing. |
| A Close part with its own `action` | When that action has settled and the close is asked, not in the click. Not at all if a fact closed the popup meanwhile (3.9.5). |

So the handler is called exactly where `openChangeAction` is called, plus the two cases where
the library performs the change with nobody to ask (uncontrolled without an action; the 3.9.14
close). `onOpenChange` does not change: its calls and its "only ever `false`" stay.

### 2.2 What it does not do

- **It is not told the outcome.** It is called before the action, so a request the action
  rejects, `details.reject()` refuses, a controlled parent does not adopt, or a later request or
  fact supersedes was still observed. It hears attempts. The outcome is in the action, or in
  the committed state.
- **It cannot refuse.** No `reject`, no return value read. A veto stays the action's.
- **It does not select a path.** Only the consumer's action prop decides between the urgent and
  the awaited path (conventions 2.3); this handler counts for neither.
- **It does not count for the 3.9.13 warning**: `open` without `onOpenChange` still warns.
- **It does select library mode** (3.9.11): a Popover, Dialog or `NavigationMenu.Item` with this
  prop alone is an uncontrolled library-mode Root, as with `onOpenChange` alone.
- **It is for observing.** A `setState` in it is an urgent update of the consumer's own, as in
  any handler. The docs do not present it as a way to drive the owner's `open`.

### 2.3 Should it generalise? Recommended: yes, as a rule; overlays first

The argument is the same for every state change action: the measured example of the #262
callout is a Tabs `valueChangeAction` that only logs. A state without a fact channel (every
state but an overlay's `open`) needs it more, because there the handler would hear every
change, form reset and hydration included (`reason: "platform"`).

- **Rule**: every `<state>ChangeAction` has an `on<State>ChangeRequest`, and every
  `<state>CommitAction` an `on<State>CommitRequest`, same details type without `reject`, called
  at the owner's dispatch (`internal/action/use-controllable-action.ts`). One derived name per
  action, no per-component decision.
- **Order of work**: the nine owners of an overlay's `open` first (this issue), the other
  owners in a follow-up, so the name is fixed once and no component gets a different shape
  later.
- **Not for pure triggers** (`action`, `completeAction`): there is no state change to observe
  and a pure trigger exists to run its action.

### 2.4 Documentation

- Action props page, "Logging without waiting" (#262): the new handler becomes the first
  answer, with the F5 numbers. "In an `on*` handler" narrows to dismissals, and "on the `render`
  element" stays for hearing the raw input.
- The shared `openChangeAction` prop text ("Don't add it only to log") names
  `onOpenChangeRequest` instead of only linking to the callout. One shared props row for the new
  prop on the nine owners.
- Agent skill rule 3: the same sentence.
- Rules: a row in the naming table and in the handler list of conventions 2.1 (and the type
  guard's allow-list), a third row in 3.9.1, the table of 2.1 above in 3.9, one line in 3.9.11
  and 3.9.13. `docs/vision.md` principle 3 says `onFoo` "reports a fact: a change that had
  already happened"; it needs half a sentence to cover "or a request that was made".

## 3. Alternatives rejected

| Alternative | Why not |
| --- | --- |
| `onOpenChange` also hears requests | Two meanings for one name; already rejected in 3.9.1. It would be called with `true`, and a controlled `onOpenChange={setOpen}` would open urgently before the action is asked. |
| A flag on the action (`openChangeAction` run outside a transition when it only logs) | Breaks the one promise of the `Action` suffix (2.1, 3.9.14 trade-off). The library cannot know that an action only logs. |
| `onOpenChangeComplete` (Base UI's name), called when the change has committed | It needs the outcome, so for a request with an action it can only be called after the wait: the delay F5 objects to. It also answers a different question (the committed state, which an effect on `open` or the action already answers). |
| One prop hearing both requests and facts (`onOpenChangeEvent`, with a `kind` field) | Requests are attempts and facts are changes; a logger would have to branch on `kind` at once. Two props keep the two channels of 3.9. |
| `onOpenRequest` / `onCloseRequest` | Two props where every other state has one with `next`; does not derive from the state name for `valueChangeAction`. |
| `onRequestOpenChange`, `onBeforeOpenChange` | The first breaks the `on<State>Change…` prefix that groups the props; `before` suggests a veto point. |
| Only document the trade-off (#262) | Shipped, and F5 shows it is not enough: no place hears a request without the wait. |

## 4. Open questions for the user

1. **The name**: `onOpenChangeRequest` (recommended), or another from section 3.
2. **The 3.9.14 close** (controlled, no action): the proposal calls both `onOpenChangeRequest`
   and `onOpenChange` for it, so a logger of both sees that close twice (same `details.event`).
   The other choice is to skip the request handler there; the rule is then "where the action is
   or would be asked, or the urgent write", less simple to state. Recommended: call both.
3. **The dropped open** (controlled, no action): not called in the proposal. Calling it would
   make `open` + `onOpenChangeRequest={setOpen}` + `onOpenChange={setOpen}` a controlled Root
   that opens urgently from its Trigger, a real need (today: a click handler on the `render`
   element), but the handler is then no longer observe-only. Recommended: not now; a separate
   issue if wanted.
4. **Scope**: the rule for every change and commit action with overlays implemented first
   (recommended), or overlays only.
5. **`docs/vision.md`**: the half sentence in principle 3 (section 2.4) is the user's to approve.
