# Combobox

Status: **accepted**, implemented, section 15 (multiple selection, #164) included. History (decisions,
review revisions, amendments,
implementation notes, the test plan): `design/CHANGELOG.md`, parts "combobox.md". Follows
`design/conventions.md`
(accepted); where this document and the conventions disagree, the conventions win. **Read
`design/components/popover.md` and `design/components/menu.md` first**: Combobox is built on
the same internal hooks (`usePopoverRoot`, `usePopoverPopup`, `useActionTrigger`), the same
ownership split (library-owned open and part-initiated closes, browser-owned dismissals), the
same apply effect, close intents and `<ViewTransition>` wiring around the top-layer element.
It does **not** take Menu's "stay open with `data-pending` on the item, close in the commit
that ends the action" rule: a pick closes the listbox at once and the Input shows the pending
save (5.2; conventions 2.3, "One state's action holds one state"). Then `design/components/select.md` for the boundary between the two components. This
document repeats only what differs and adds what a combobox is: a text input whose typing is
**urgent**, a listbox whose results render from a **deferred** query inside Suspense, virtual
focus through `aria-activedescendant`, and a selection that is a library-owned value with a
hidden form field.

Inputs: `docs/vision.md`, `design/conventions.md`, `docs/research/select-combobox.md` §6 and §7
(binding: the APG markup, the `showPopover({ source: input })` probe table, the urgent-input
rule, `useDeferredValue` for results, `ariaNotify`, no `<datalist>`, no Open UI combobox),
`docs/research/popover-menu.md` (stacking, `aria-activedescendant` set aside for Combobox),
`docs/research/react-async-apis.md` ("Transition updates can't be used to control text inputs";
`useDeferredValue` inside a Transition), `design/components/select.md` (accepted boundary),
`design/components/popover.md`, `design/components/menu.md`, the WAI-ARIA APG Combobox pattern
(editable combobox with list autocomplete), prior art (React Aria `ComboBox`, Base UI `Combobox`
and `Autocomplete`, Ark UI `Combobox`, Headless UI `Combobox`, Radix has none), and working
notes in `memo/architect/combobox-notes.md`.

Combobox is what Select cannot be: search, free text, custom and asynchronous filtering, loading
options on open, a controlled open state, and a listbox the library owns (`select-combobox.md`
§5). The platform gives the top layer, light dismiss, Escape, nesting under Dialog and Popover,
the implicit anchor from `showPopover({ source: input })` and the listbox width from
`anchor-size(width)`; the library owns the APG half (active option, keys, closing on focus loss)
and the Async React half: **typing is the library's first urgent update**, results come from
`useDeferredValue` so a slow search never blocks a keystroke and never flashes a fallback over
the previous results, and picking an option is a transition with `data-pending` on the option
and a hidden input that follows the optimistic value.

## Decisions at a glance

| # | Topic | Decision |
| --- | --- | --- |
| 1 | One component | **One `Combobox` with `allowCustomValue`**, not a separate Autocomplete (recommendation; question 1). Markup, keyboard, popover, async results and virtual focus are identical; the two differ only in what an unmatched text means on commit (reverted, or dispatched as the value). React Aria and Ark take this shape; Base UI splits. |
| 2 | Anatomy | `Combobox.Root` (no DOM, except one `<input type="hidden">` when `name` is given), `Combobox.Label` (`label[for]`), `Combobox.Input` (`input[role=combobox]`), `Combobox.Trigger` (`button`, optional), `Combobox.Clear` (`button`, optional), `Combobox.Popup` (`div[popover=auto]`), `Combobox.List` (`div[role=listbox]`), `Combobox.Option` (`div[role=option]`), `Combobox.Group` / `Combobox.GroupLabel`, `Combobox.Empty`, `Combobox.Status` (`div`: `role="status"` in the Popup; inside the List it is the loading fallback and has no role, 6.3). In multiple mode: `Combobox.Chips` (`div[role=list]`), `Combobox.Chip` (`div[role=listitem]`), `Combobox.ChipRemove` (`button`), and one hidden input per value (section 15). No Portal, Positioner, Arrow. |
| 3 | Two library-owned states, two lanes | `value` (`string \| null`): `value` / `defaultValue` / `valueChangeAction`, a transition with `useOptimistic`, as every other value. `inputValue` (`string`): `inputValue` / `defaultInputValue` / `onInputValueChange`, the **urgent** state the vision reserved for this component (section 4). Same `x` / `defaultX` pair, different lane, and a **handler** instead of an action: `onInputValueChange` is the library's one `on*` prop, named as a handler because it is called synchronously in the event and never wrapped in a transition (conventions 2.1, 2.6). `fooAction` keeps meaning "a transition" everywhere. |
| 4 | Results | The library filters nothing. `query` is the deferred text the results are for: `useDeferredValue` of the input's text, and `""` while that text is the selection's own label, which is not a search (6.2). `Combobox.List`'s function `children` (and Root's) receive `{ query }` and render the `Option`s for it, under a consumer-owned `<Suspense>` for async search. While the results shown are for an older text the Popup and List carry `data-stale`; the List is `aria-busy="true"` while stale **or loading** (a `Status` mounted inside it, 6.3); the previous results stay visible. No out-of-order results: React renders only the latest deferred value (section 6). |
| 5 | Active option | `aria-activedescendant` on the input, never DOM focus on options (research). The active option is **urgent library state** (it is focus; focus is never a transition anywhere in the library), exposed as `data-active` on the Option, revalidated whenever the mounted options change; ids are derived from the value so an option keeps its id across result sets. Typing, Home, End, Left and Right clear it (APG: visual focus returns to the textbox), so Enter never accepts an option the user has typed past; `autoHighlight` (on by default, except in single mode with `allowCustomValue`) activates the first option for a typed text only once results settle (not stale, not loading; 6.5). |
| 6 | Open | Always library mode (`usePopoverRoot({ mode: "library" })`, Menu's configuration): no JS-free mode. Open by typing, ArrowDown / ArrowUp, Alt+ArrowDown, the Trigger, optionally a click on the input (`openOnClick`); opened with `showPopover({ source: input })` in the apply effect. Closes: an accepted option (requested in the pick's own event, not after its action, 5.2) and a Trigger click while open (library-owned requests; the Trigger is an invoker of the popup after hydration, so its press is not a light dismiss), Escape, light dismiss and a Clear click while open (browser-owned, notified `"dismiss"`), focus leaving the input and popup (immediate `hidePopover()`, Menu's Tab rule, `"dismiss"`). Keys are judged against `:popover-open`, what the user sees (section 8). A press on the input while open is **not** a close: `source` is no light-dismiss exemption, so the Input captures the pointer to the Popup at `pointerdown` while the listbox is shown. A press on a **foreign invoker** of the popup (a consumer `<button>` whose `popovertarget`, or `commandfor` with a popover `command`, names it) is not focus leaving either: the Popup prevents its primary `mousedown` while shown, the input keeps focus and the click's native toggle closes the listbox as `"activate"`. |
| 7 | Accepting an option | Enter or click on an option: the input text becomes the option's label **at once** (urgent), the value is dispatched, and **the listbox is asked to close in the same event** (a request on `open`, on its own path: at once when `open` is uncontrolled with no `openChangeAction`). `valueChangeAction` is awaited inside the Root's transition with `data-pending` on the Input, which shows the optimistic text, and on the picked option if the listbox is opened again meanwhile. A rejection, or a controlled parent that does not adopt the value, rolls the text and `data-selected` back; the listbox is already closed (5.2, 5.5). With no `valueChangeAction` on an uncontrolled Root the value is written urgently (conventions 2.3). Tab does **not** accept (manual selection; question 5). |
| 8 | Free text | `allowCustomValue`: Enter with no active option, or focus leaving, commits the text as the value (`details.custom: true`). Without it the text is a search: it reverts on focus loss to the committed value's label (React Aria's rule), and while it is on screen the form is refused (11.1.1). An emptied input is no selection in both modes. |
| 9 | Form | `name` / `form` on Root render `<input type="hidden" name value={optimistic ?? ""}>`; `required` goes on `Combobox.Input` and is about the selection: empty text is the native `valueMissing`, and a search text is the Combobox's own constraint (11.1.1). The form posts what the field shows, or is refused (`field-form.md` 7.6). Form reset dispatches `"platform"` for both states, with reset targets computed in JS (a hidden input has no reset behaviour, 11.1); a pre-hydration typed text is reconciled at mount for `inputValue`. |
| 10 | Positioning | Inline `position-area: self-block-end span-self-inline-end; position-try-fallbacks: flip-block; min-width: anchor-size(width)` on Popup (`self-*` logical keywords: the listbox follows the popup's own inherited direction, so a `dir="rtl"` container flips it as a page-level `dir="rtl"` does, 7.2; v1 used the plain `block-end span-inline-end`, which resolves against the root). No `side` / `align`: a listbox goes below or above its input. No `data-side`. `style` overrides. |
| 11 | Announcements | `ariaNotify()` on the List when results settle (not while stale or loading; the counts are read through refs, 6.4); no live region. **A default English message ships** (`"No results"`, `"1 result"`, `"N results"`; user decision on question 6), overridable through `announce(count, state)` for localisation. The library's first built-in UI string; the convention it sets (built-in strings are English defaults, always overridable) is in conventions 11. |
| 12 | Pending and state exposure | `data-pending` on Input (value or open in flight), Trigger (open in flight), the optimistic target Option; `data-open` on Input and Trigger; `data-selected`, `data-active`, `data-disabled` on Option; `data-stale` on Popup, List and Input; `aria-busy` on the List while stale or loading; `data-empty` on the List (no options), on the Input (no selection) and on `Chips` (no chips): the one word for "empty" (conventions 4.1). `data-invalid` on the Input inside a Field. Every attribute has its state field. |
| 13 | ViewTransition | `transition` on `Combobox.Popup`, wrapping the `<div popover>` itself (conventions 5.1): library-driven opens and closes animate in every engine. A string is keyed on the Root's instance type, added by its open and close dispatches only (conventions 5.1), so a deferred results render, a value dispatch and a keystroke start no view transition; a map with a class on `default` does answer them. Types `fsui-combobox`, `fsui-combobox-open` / `-close`, `fsui-combobox-select`. |
| 14 | Not in v1 | Inline autocompletion (`aria-autocomplete="both"`), virtualization, a built-in filter, `Separator`, `Combobox.Input` inside the popup (searchable select), context-menu-style anchors. Section 13. |
| 15 | Files | Every part file is `"use client"`. Before hydration the Input is a plain text field (typing works and is adopted at mount); nothing opens. |
| 16 | Multiple selection | `Combobox.Root selectionMode="multiple"` (fixed at mount; single stays the default and is unchanged): `value` is `string[]` in pick order, `valueChangeAction(next, { added, removed, … })` under the set-valued rules (conventions 2.2, 2.5, 3.3: every resolved change is kept). A pick **toggles** the option, **clears the text** and **leaves the listbox open**; `aria-multiselectable` on the List. Chips render from the optimistic value (`Chips` / `Chip` / `ChipRemove`); Backspace in the empty input removes the last chip, the inline-start arrow at the caret's start moves focus into the chips. One hidden input per value; `required` on the Input means "at least one". Section 15. |

---

## 1. Anatomy

```tsx
import { Combobox } from "@funstack/ui/combobox";

<Combobox.Root name="country" defaultValue={null} valueChangeAction={saveCountry} announce={(n) => `${n} countries`}>
  <Combobox.Label>Country</Combobox.Label>
  <Combobox.Input placeholder="Type to search" required />
  <Combobox.Trigger aria-label="Show all countries" />
  <Combobox.Clear aria-label="Clear" />
  <Combobox.Popup className="listbox" transition={{ "fsui-combobox-open": "pop", "fsui-combobox-close": "pop", default: "none" }}>
    <Combobox.List>
      {({ query }) => (
        <Suspense fallback={<Combobox.Status>Searching…</Combobox.Status>}>
          <CountryOptions query={query} />   {/* use(searchCountries(query)) → <Combobox.Option> list */}
        </Suspense>
      )}
    </Combobox.List>
    <Combobox.Empty>No country matches.</Combobox.Empty>
  </Combobox.Popup>
</Combobox.Root>
```

Rendered HTML (closed, `value` is `"jp"`, text "Japan"; ids come from one `useId` in Root):

```html
<input type="hidden" name="country" value="jp">
<label for="_r_1_-input">Country</label>
<input id="_r_1_-input" type="text" role="combobox" autocomplete="off" required
       aria-autocomplete="list" aria-expanded="false"
       value="Japan">
<!-- no aria-controls while closed: the List is not rendered (conventions 1.1.1, #236) -->
<button type="button" tabindex="-1" aria-label="Show all countries"></button>
<button type="button" tabindex="-1" aria-label="Clear"></button>
<div id="_r_1_-popup" popover="auto"
     style="position-area: self-block-end span-self-inline-end; position-try-fallbacks: flip-block; min-width: anchor-size(width)">
  <!-- children render while open; shown as they will be, with "ja" typed -->
  <div id="_r_1_-list" role="listbox" aria-labelledby="_r_1_-label">
    <div id="_r_1_-option-jp" role="option" aria-selected="true" data-selected="" data-active="">Japan</div>
    <div id="_r_1_-option-jm" role="option" aria-selected="false">Jamaica</div>
  </div>
</div>
```

| Part | Element | Role | Renders from | Notes |
| --- | --- | --- | --- | --- |
| `Root` | none, or `input[type=hidden]` when `name` is given | | `state` in `children(state)` | Owns `useId`, both state hooks, the deferred query, the active option, the open state (`usePopoverRoot`), the Option and Status registries, the label cache, the form-reset listener. No `ref`, `className`, `style`. |
| `Label` | `label` | | Root disabled and pending | `htmlFor` → the Input's id (owned); `id` → the List's `aria-labelledby`. `data-disabled`, `data-pending` (the owner's, conventions 4.1 rule 4). |
| `Input` | `input` | `combobox` | **urgent** text, optimistic `value` for `data-empty`, optimistic open for `data-open`, shown open (the Root's `shown` mirror) for `aria-expanded` | `aria-autocomplete="list"`, `aria-controls`, `aria-activedescendant`, `autocomplete="off"`, `data-open`, `data-pending`, `data-empty` (nothing is selected), `data-stale`, `data-disabled`, `data-invalid` (inside a Field). The Root's `pending` lands here (the owner renders no element). |
| `Trigger` | `button` | button | optimistic open (`data-open`); no `aria-expanded` on a `<button>` (the browser exposes the listbox's state once `popovertarget` is written) | Optional. `tabindex="-1"` (APG: not in the Tab sequence), `aria-controls`; click toggles and focuses the input. `popovertarget` written through the ref after hydration, never server-rendered, every click cancelled (section 1, 3.3). |
| `Clear` | `button` | button | | Optional. `tabindex="-1"`; click empties the text (urgent) and dispatches `valueChangeAction(null)`. Rendered only while there is text or a value? No: always rendered; consumers hide it with `:has(input[data-empty])` or `state`. |
| `Popup` | `div` | none (a container) | committed open | `popover="auto"`, `id`, `tabindex="-1"` (7.1), inline placement, `data-stale`, `data-open` never (`:popover-open`). The content region; children render from committed open. Must be a DOM sibling of the Input where possible (section 7). |
| `List` | `div` | `listbox` | `query` (deferred) | `id`, `tabindex="-1"` (7.1), `aria-labelledby` → Label while one is mounted (token-merged), `data-stale` while stale, `aria-busy="true"` while stale or loading, `data-empty`. Function `children` receive `{ query }`. Its accessibility children are `Option`s and `Group`s only (ARIA content model): `Empty` lives in the Popup, outside it, and a `Status` rendered inside it (the Suspense fallback) is role-less and marks the List as loading (6.3). |
| `Option` | `div` | `option` | optimistic `value`, urgent active | `value` required; `label` optional (the text written into the input; default the element's `textContent` at the time of the pick; a new `label` on a mounted Option refreshes the label cache, 2.3); `disabled` → `aria-disabled`. `id` derived from `value`. `aria-selected`, `data-selected`, `data-active`, `data-pending`, `data-disabled`. `pointerdown` is `preventDefault()`ed so the input keeps focus. |
| `Group` / `GroupLabel` | `div[role=group]` / `div` | group | | `aria-labelledby` → the `GroupLabel` id while one is mounted (conventions 1.1.1), as Menu. |
| `Empty` | `div` | none | mounted-option count, stale, loading | Renders its children only when the List has **no mounted options and the results are neither stale nor loading** (section 6.3); nothing otherwise. |
| `Status` | `div` | `status` in the Popup; none inside the List | | In the Popup: a hint with `role="status"`. Inside the List: the Suspense fallback; it renders with `role="none"` (a listbox may own only options and groups) and its presence tells the Root the results are **loading** (6.3). Announcements are `ariaNotify` (6.4), never a live region. |

Why this shape:

- **`Root` renders no element, but may render the hidden input.** The owner of two states and a
  popover has no natural element (Popover's Root renders none), and the form value must live in
  a form-associated element that is not the visible input, whose text is a *label*, not the
  value. One `<input type="hidden">` is the smallest honest answer (research §6: "form
  participation needs a hidden input"), and conventions 1.1's "at most one DOM element" holds.
  A wrapper `<div>` was rejected: it is an element the consumer did not ask for, and it would
  make the Popup's anchoring depend on the wrapper's box rather than the input's.
- **`Popup` and `List` are separate.** The research's single `role="listbox" popover="auto"`
  element cannot hold a "No results" row: a listbox's accessibility children are options and
  groups only. Base UI draws the same line (Popup > Status, Empty, List). The popover is the
  Popup; the listbox is the List; `aria-controls` points at the List while it is mounted
  (conventions 1.1.1). The "Loading…" row is the
  one exception: a Suspense fallback must sit where the suspending options mount, inside the
  List, so that the popup opens at once and the results land later; a `Status` there is
  role-less, and the busy listbox (`aria-busy="true"`, which also exempts it from the
  required-children rule while it has no options) carries the meaning (6.3).
- **`Label` is a part** because the APG combobox is named by a visible label and the List
  should be named by the same text; the part wires `for` and `aria-labelledby` from one id.
  It is the conventions' `Label` ("names the owner"): here the owner's name belongs on the
  Input.
- **`Trigger` renders no invoker attribute, and becomes an invoker after hydration (`popovertarget`).** A
  declarative invoker in the server HTML would act before hydration: a click would open an
  empty popup anchored to the button, with the button's `anchor-size(width)`. So the server HTML
  has none. After hydration the Trigger writes `popovertarget` (the Popup's id)
  through its ref and cancels every click, so the activation never runs
  (the popup is always opened by the library with `source: input`) and, because the button names
  the shown popover, a press on it is **not a light dismiss** (HTML's "topmost clicked popover";
  conventions 3.5). Without the attributes the browser hid the listbox at `pointerup`, before
  the click's `openChangeAction(false)` could run (section 3.3).
- **`Clear` exists** because "clear the selection" has no keyboard-free spelling otherwise
  (Escape closes the listbox, then reverts edited text to the selection's; it never clears the
  selection, section 8), and prior art agrees (Base UI, Ark).
- **No `Separator`** in v1: `role="separator"` is not in a listbox's content model; a visual
  divider is a `Group` boundary styled in CSS, or the standalone `<Separator decorative />`
  (`role="none"`, which a listbox allows; `design/components/separator.md` 4).

Every part renders exactly one element; only `Popup` renders a `<ViewTransition>` (decision 13),
as the outermost node around the `<div popover>` and only when `transition` is given.

Element constraints for `render`: `Input` must stay an `<input>` whose `type` is text-like
(`text`, `search`; dev warning otherwise: `role="combobox"`, `aria-activedescendant` and the
caret keys depend on it); `Popup` a `<div>` (a `<dialog>` would run the dialog focusing steps and
pull focus out of the input); `Option` any element (it is never focused); `Trigger` / `Clear` a
`<button>`. The library's `role`, `aria-*` wiring, ids and `data-*` go on whichever element
renders (owned keys, conventions 1.2).

---

## 2. States and lanes

| State | Owner | Kind | Lane | Library-owned or browser-owned |
| --- | --- | --- | --- | --- |
| `value` | Root (`useControllableAction<string \| null>`) | the selection | **transition** (optimistic through `useOptimistic`) with a `valueChangeAction` or a controlled `value`; an urgent write when uncontrolled with no `valueChangeAction` (conventions 2.3: the Root's wrapper is not an action) | Library-owned; residual browser path: form reset (`"platform"`). `null` is a real empty state (conventions 3.1), unlike Select's `""`. |
| `inputValue` | Root (`useState`, plus an optional controlled prop) | the text in the input | **urgent** (section 4) | Library-owned through a controlled `<input value>`; residual browser paths: typing before hydration (mount reconciliation), form reset, Firefox form-state restoration, all `"platform"`. |
| `query` | Root, derived: `useDeferredValue(search)`, where `search` is `inputValue`, or `""` while the text is the selection's label (6.2) | what the results are for | deferred | Derived; never set. `stale = search !== query`. |
| `activeValue` | Root (`useState`) | the option `aria-activedescendant` points at, `null` for none | **urgent** | Library-owned virtual focus. Not controllable in v1. Cleared (`null`) when the active option unmounts and by typing, Home, End, Left and Right (6.5); with `autoHighlight`, set to the first option for a typed text when its results settle. |
| `open` | Root (`usePopoverRoot`, library mode) | the listbox is shown | transition | Library-owned for opens and for the close after an accepted option; browser-owned for Escape and light dismiss (facts, told to `openChangeAction`); library-performed immediate close on focus loss (Menu's Tab rule; a fact too). 5.6. |
| `pending` | Root | `value` transition or `open` transition in flight | | On the Input (owner surface), the Trigger (open only), the target Option (value only). |
| `loading` | Root, derived from the Status registry | a `Status` is mounted inside the List (the Suspense fallback) | n/a | Internal, not in `state` in v1: drives `aria-busy` on the List, hides `Empty`, gates the announcement (6.3, 6.4). Read through a ref in effects, never through render state (6.4). |
| mounted options, labels, Status parts | Root (refs) | registration from `Option` and `Status` layout effects | n/a | Internal: the active-option revalidation, `Empty`, `loading`, `ariaNotify`, and the value→label cache (2.3). |
| focus, caret, selection in the input | DOM | | | Browser-owned. The library never calls `focus()` except from the Trigger and Clear clicks (which focus the input), and never touches the caret. |

### 2.1 Why two lanes, and why the two states are separate props

"Transition updates can't be used to control text inputs" (React docs; `react-async-apis.md`
"Controlled text inputs"). A keystroke must land in the DOM in the same event, and a
transition-lane state is restored to the old prop at the end of the event, exactly as a
transition-only controlled `<select>` snaps back (Select 4.1). So the text is urgent, full stop.
Everything downstream of the text is not: the results render from `useDeferredValue`, the open
is a transition, the selection is a transition. That is the vision's "everything is transition"
with the one documented opt-out, placed where the docs put it.

`value` and `inputValue` are two props, not one, because they are two things: what is chosen and
what is typed. Headless UI's `displayValue` and Base UI's `itemToStringLabel` exist to derive
the second from the first; the library instead keeps both explicit and writes the text itself
only at well-defined moments (2.2). A consumer who wants the Autocomplete shape ("the text is
the value") sets `allowCustomValue` and reads `value`, which then equals the committed text.

### 2.2 When the library writes the input text

The library writes `inputValue` (as an urgent update, through `onInputValueChange` with the
reason given) in exactly these cases, and nowhere else:

| Moment | New text | `reason` | `details.event` |
| --- | --- | --- | --- |
| Typing, cut, paste, IME composition, browser autofill | the input's DOM value | `"activate"` | the `input` event |
| An option is accepted (Enter, click) | the option's `label` prop, else its `textContent` trimmed, read **at that moment** from the DOM | `"activate"` | the `keydown` / `click` |
| The accepted option's action rejects, or a controlled parent does not adopt the value, unless the parent set `inputValue` together with the value it committed instead (below) | the text of the committed value (the label cache, 2.3), `""` when the cache has none; nothing when the input already shows that text | `"dismiss"` | `undefined` |
| Focus leaves with text that is not the selection's label and not empty: unmatched text with `allowCustomValue` off, or, in either mode, the unedited text of a label an Option refreshed since (2.3). An emptied input is not reverted: it clears the selection (5.3) | the committed value's label (cache), or `""` when `value` is `null` | `"dismiss"` | the `focusout` |
| Escape while the listbox is closed (no open on its way) and the text differs from the committed value's text (section 8) | single: the optimistic selection's label (cache), the committed custom value with `allowCustomValue`, or `""` when `value` is `null`; multiple mode: `""` | `"dismiss"` | the `keydown` |
| `Clear` | `""` | `"activate"` | the `click` |
| Form reset | the Input's `defaultValue` (the mirror of `defaultInputValue` / the mount-time `inputValue`, written into the attribute in the `reset` event itself, 11.1) | `"platform"` | the `reset` event |
| Mount reconciliation (typed before hydration; Firefox restoration) | the DOM value | `"platform"` | `undefined` |

The rollback write (third row) runs in the layout effect of the commit that undoes the failed pick
(conventions 2.5 rule 7), before paint, and is urgent (conventions 2.6). The text is that of the value shown then,
which is not always the committed one: a pick before it may have succeeded while its commit is
still held by another pending action.

The library never writes the text because the **`value` prop changed** (a controlled parent
set a new value, `defaultValue` at mount). Then the text is what the consumer passes as
`defaultInputValue` / `inputValue`; development warns once when `value` / `defaultValue` is
non-null at mount and neither text prop is given, because the input would show nothing for a
selection. This keeps the Root free of an `itemToString` function (which a Server Component
could not pass anyway) at the cost of one extra prop at the call site for a preselected value:

```tsx
<Combobox.Root defaultValue={user.countryCode} defaultInputValue={user.countryName}>
```

**A pick answered with another value.** That rule holds while a pick is in flight too. A parent
that answers the pick with **another value and a text for it in the same update** (a "create
new" option, `new:Zed`, answered with the created record's id and `"Zed"`, urgently or in one
transition) has chosen the text: the rollback of the third row does not run over it, and the
text becomes the label of the value committed (2.3). A parent that commits another value
**alone** gets the rollback to the label cache's text for the value it committed, and `""` when
the cache has none (a record just created, or an existing one no Option has shown): the picked
text is never kept for it, since it may name another record. The Root sees the parent's text
only as a change of `inputValue`: a `setText` that repeats the text already shown is a value
set alone. So a create option's text must differ from the name it creates (`Create "Zed"`,
not `label="Zed"`), or the parent must set a text that differs from what the input shows.

### 2.3 The label cache

The Root keeps `value → label` in a ref map that is never cleared on unmount: the **last text
shown for the value**. Every read of "the committed value's label" (2.2) is a read of this map.
There is no `itemToString` / `getLabel` prop (2.1, 2.2); the two things that show a value's text
are its `Option` and the consumer's text props, and both write the map. The last writer wins.

| Writer | When | Entry |
| --- | --- | --- |
| An `Option` | it mounts, or re-renders with another `label`, `value` or `disabled` (its registration) | its `label` prop, else its trimmed `textContent` at that moment |
| An accepted option, a committed custom value | the pick (2.2) | the text written into the input |
| The consumer's text at mount | the Root mounts with a non-null `value` / `defaultValue` | `defaultInputValue` / `inputValue` |
| **The consumer's text afterwards** (single selection only) | a controlled `inputValue` changes in a commit that does not answer a library write, and it is not `""` | the new `inputValue`, for the optimistic selection |

**The consumer's text.** A controlled `inputValue` is the consumer's statement of what the
input shows. When it changes and the library did not ask for the change, the consumer has
renamed the selection, and the library must not undo that on the next blur:

```tsx
// A language switch: the value stays "dxb", the text is rewritten. No `key`, nothing else.
const [text, setText] = useState(cityName(value, locale));
if (shownLocale !== locale) {
  setShownLocale(locale);
  setText(value === null ? "" : cityName(value, locale));
}
<Combobox.Root value={value} valueChangeAction={setValue} inputValue={text} onInputValueChange={setText}>
```

- "Does not answer a library write": no write of 2.2 (a keystroke, an accept, a revert, Clear,
  a reset) happened since the previous commit. A handler that transforms what was typed
  (`onInputValueChange={(t) => setText(t.toUpperCase())}`) commits in answer to the write, so
  its text is still typed text and reverts on blur. A transform belongs in the handler, not in
  an effect: a later, separate commit is read as the consumer naming the selection. The Root
  counts writes and compares the count at each of its commits, so a write that causes no Root
  commit (a controlled parent that ignores it, nothing else re-rendering the Root) stays
  counted until the next one, and a rename in that commit is not learnt. Rare and harmless: such
  a parent never shows the write either.
- The entry is written for the **optimistic** selection (the value the text stands for). While
  a pick is pending this is the picked value, and the rollback of 2.2 (third row) compares
  against the new text, so a rejection still rolls back.
- A `value` the parent changes together with the text (`setValue("cai"); setText("Cairo")`)
  takes the text passed with it, also when the map already has an older entry for that value,
  and also when it answers a pending pick of another value (2.2: no rollback runs over it).
  A `value` changed alone keeps the map's entry; when it has none, the entry is the text in
  the input at that commit (the mount rule, applied later). "Together" means **in the same
  update** (one commit): a text committed before its value (`startTransition(() =>
  setValue("cai")); setText("Cairo")`, or two separate updates) is read as the old selection's
  new name, `dxb → "Cairo"`. The Root cannot see a parent's pending transition; the consumer
  sets both in the same update (both urgent, or both in one transition).
- `""` is never learnt: an empty text names no selection. With `value` null there is nothing to
  name. In multiple mode the text is a search, not a label (15.3), so this row does not apply.
- `defaultInputValue` is read at mount, as every `default*` prop (conventions 3.1). An
  uncontrolled Root that must show another language remounts: `key={locale}`.

**An Option's text.** An Option writes its entry each time it registers, so results that mount
again in another language, and an Option whose `label` prop changes while mounted, refresh the
map. An Option without `label` whose content changes while it stays mounted does not register
again: pass `label` when the text can change under a mounted Option. (An accept reads the DOM at
that moment, so the text written into the input is current either way.)

**A refreshed label is not an edit.** When an Option rewrites the entry of the selection while
the input still shows the old entry (uncontrolled text after a language switch, or a controlled
text the consumer did not rewrite), the text was not typed by the user. The Root remembers it
as the selection's shown text until the next write: with `allowCustomValue` it is not committed
as a custom value (5.3), and focus leaving writes the new label (2.2, fourth row), with or
without `allowCustomValue`. The library does not rewrite the text when the Option registers:
the user is in the input then, and 2.2 has no such moment.

When the committed value's option was never mounted (a preselected value whose popup never
opened), the entry is the last text the library or the consumer set for the value. So a revert
is always to a text the user has seen for the selection, never to the raw value.

The chips of multiple mode (15.1) and `MultiSelect.Value` (multi-select.md B.7) read the same map,
where only Options and picks write. `Select.Value` has no map: the browser clones the selected
`<option>`, which is always in the document (select.md 6.3).

---

## 3. Props and types

Shared types come from `packages/ui/src/internal/types.ts` (conventions 2.2, 9.4), plus one
new one for the urgent lane (section 4):

```ts
// packages/ui/src/internal/types.ts
/**
 * A change handler the library calls synchronously, outside any Transition, and does not await:
 * the urgent lane (conventions 2.6; first used by Combobox's `onInputValueChange`). Not an
 * action: nothing is pending or optimistic for it. The sync body is an urgent update, so
 * `(next) => setText(next)` controls a text input correctly.
 */
export type UrgentChangeHandler<T, Details extends ActionDetails = ActionDetails> =
  (next: T, details: Details) => void;
```

### 3.1 `Combobox.Root`

```ts
export interface ComboboxValueChangeDetails extends ActionDetails {
  /** The control would be valid holding this value (conventions 2.2, field-form.md 7.5). */
  readonly valid: boolean;
  /**
   * "activate": the user accepted an option (Enter, click; `details.event` is the `keydown` or
   * `click`), committed free text with `allowCustomValue` (Enter: the `keydown`; focus leaving:
   * the `focusout`), or pressed Clear (`click`).
   * "platform": a form reset (`details.event` is the `reset` event).
   */
  readonly reason: ChangeReason;
  /** `true` when `next` is free text committed under `allowCustomValue`, not an option's value. */
  readonly custom: boolean;
}

export interface ComboboxInputValueChangeDetails extends ActionDetails {
  /**
   * "activate": typing (the `input` event), an accepted option's label, Clear.
   * "dismiss": a revert: focus left with unmatched text, or the selection rolled back.
   * "platform": form reset (the `reset` event), or text found in the input at mount (`undefined`).
   */
  readonly reason: ChangeReason;
}

export interface ComboboxOpenChangeDetails extends ActionDetails {
  /**
   * "activate": typing, ArrowDown / ArrowUp / Alt+ArrowDown, the Trigger, a click on the input
   * with `openOnClick`, an accepted option (close), a foreign `showPopover()`.
   * "dismiss": Escape, light dismiss, focus leaving the combobox, another top-layer element.
   * "platform": the popup was found open on mount (never, unless script opened it before hydration).
   */
  readonly reason: ChangeReason;
}

export interface ComboboxRootState<V extends string = string> {
  /** Optimistic selection. Content rendered from it must not suspend. */
  readonly value: V | null;
  /** The text in the input (urgent). */
  readonly inputValue: string;
  /**
   * The deferred text the mounted results are for: the input's text, or `""` while that text
   * is the selection's own label and the user has not edited it (6.2).
   */
  readonly query: string;
  /** The results shown are for an older text than the one `query` is catching up with. */
  readonly stale: boolean;
  /** The value of the option `aria-activedescendant` points at, or `null`. */
  readonly activeValue: V | null;
  /** Optimistic open state. */
  readonly open: boolean;
  /** A `valueChangeAction` or `openChangeAction` dispatched through this Combobox is in flight. */
  readonly pending: boolean;
  readonly disabled: boolean;
}

// `V` is the item value type (conventions 9.4.1): inferred from `value`, `defaultValue` or the
// action's parameter, `string` otherwise. The function forms of `className`, `style`,
// `children` and `render` receive `ComboboxRootState<InferredValue<V>>`
// (a state setter as the only inference site would otherwise leave a function member in `V`).
// With `allowCustomValue` the committed text is not an option's value, so `V` must be `string`
// there: the prop next to a narrower `value` and action is a type error (conventions 9.4.1).
// The signatures and the multiple-mode variant are in 15.2. `Combobox.Option` and `Chip` are
// generic the same way.
export interface ComboboxRootProps<V extends string = string> {
  /** Controlled selection. `null`: nothing selected. `undefined`: uncontrolled. */
  value?: V | null;
  /** Initial selection in uncontrolled mode. Default `null`. */
  defaultValue?: V | null;
  /**
   * Runs inside the Root's transition when the user accepts an option, commits free text
   * (`allowCustomValue`), presses Clear, or the form resets. Awaited, with `data-pending` on
   * the Input; the listbox is asked to close in the pick's own event and does not wait for
   * this action (5.2). A rejection, or a controlled parent that does not adopt the value,
   * rolls the input text and `data-selected` back. May be a Server Function. A `setState`
   * after your own `await` needs `startTransition`.
   */
  valueChangeAction?: ChangeAction<V | null, ComboboxValueChangeDetails>;

  /** Controlled input text. `undefined`: uncontrolled. */
  inputValue?: string;
  /** Initial input text. Default `""`. Pass the selected value's label when `defaultValue` is set. */
  defaultInputValue?: string;
  /**
   * The urgent lane, a handler and not an action: called synchronously, outside any Transition,
   * on every change of the text (typing; and the library's own writes, section 2.2). Not
   * awaited; nothing is pending for it. A controlled parent updates its state in the body (an
   * urgent update, which is what a controlled text input needs). A returned promise is ignored
   * (development warns once: a fetch belongs in a transition, see 6.2).
   */
  onInputValueChange?: UrgentChangeHandler<string, ComboboxInputValueChangeDetails>;

  open?: boolean;
  defaultOpen?: boolean;
  /** As Popover, the one callback of `open`. Asked for a request: awaited for opens and for the closes a part asks for (an accepted option, the Trigger, Alt+ArrowUp; in multiple mode, the cancel when a chip takes focus during an open, 15.6). Told a fact (`details.kind: "fact"`): a dismissal (Escape, focus leaving, light dismiss, a foreign invoker); synchronous, not awaited (5.6, conventions 3.9.1). */
  openChangeAction?: ChangeAction<boolean, ComboboxOpenChangeDetails>;

  /**
   * Free text is a value: Enter with no active option, or focus leaving with text that is not
   * the selected option's label, dispatches the text with `details.custom: true`. Default
   * `false`: unmatched text reverts to the selection's label when focus leaves.
   */
  allowCustomValue?: boolean;
  /**
   * Make an option active by itself (6.5): the first enabled one for a typed text, when its results
   * settle; the selected one when the listbox opens. APG "automatic selection". Default
   * `true`; `false` in single mode with `allowCustomValue`.
   */
  autoHighlight?: boolean;
  /** Open the listbox on a pointer click in the input (not on focus). Default `false`. */
  openOnClick?: boolean;
  /** Wrap from the last option to the first and back with the arrow keys. Default `false` (APG default; Menu wraps). */
  loop?: boolean;
  /**
   * The message `ariaNotify()` announces on the List when the results settle, from the number
   * of mounted options. Default (English): `"No results"`, `"1 result"`, `"N results"`.
   * Override for localisation or a richer message; return `null` to announce nothing.
   * Nothing is announced while the results are stale or loading. Ignored where `ariaNotify` is
   * missing.
   */
  announce?: (count: number, state: ComboboxRootState) => string | null;

  /** Form participation through a hidden input with this name (value `""` for `null`). */
  name?: string;
  form?: string;
  /** Disables the Input, Trigger and Clear; nothing dispatches. */
  disabled?: boolean;
  /**
   * The selection is shown, focusable and submitted, and cannot be changed: native `readonly`
   * on the Input, the popup never opens, Trigger, Clear and every ChipRemove are disabled.
   */
  readOnly?: boolean;
  children?: StateValue<ReactNode, ComboboxRootState>;
}
```

No `ref`, `className`, `style` (no element of its own); no `required` (it is the Input's, native);
no `filter` / `items` (section 6.1). The props above are the single-selection variant of the
`ComboboxRootProps` union; `selectionMode="multiple"` selects the other one (15.2).

### 3.2 `Combobox.Input`

```ts
export interface ComboboxInputState {
  readonly value: string | null;     // optimistic selection
  readonly inputValue: string;
  readonly open: boolean;            // optimistic
  readonly pending: boolean;         // Root pending
  readonly stale: boolean;
  readonly empty: boolean;           // nothing is selected: `value === null`, or no values in multiple mode (`data-empty`)
  readonly disabled: boolean;
  readonly invalid: boolean;         // the Field shows an error (`data-invalid`); `false` outside a Field
  readonly required: boolean;        // own `required` or the Field's
}

export interface ComboboxInputProps
  extends Omit<
    ComponentPropsWithRef<"input">,
    | "value" | "defaultValue" | "onChange" | "onInput" | "onKeyDown" | "onFocus" | "onBlur" | "onClick"
    | "onPointerDown"
    | "role" | "aria-autocomplete" | "aria-expanded" | "aria-activedescendant"
    | "autoComplete" | "disabled" | "readOnly" | "className" | "style" | "children"
  > {
  /** Native `required`: empty text is `valueMissing`. Pass-through, documented here because it is where validation lives. */
  required?: boolean;
  className?: StateValue<string | undefined, ComboboxInputState>;
  style?: StateValue<CSSProperties | undefined, ComboboxInputState>;
  render?: RenderProp<ComponentPropsWithRef<"input">, ComboboxInputState>;
}
```

A void element: no `children`. Owned keys: `id`, `type` (`"text"` unless the `render` element
says `"search"`), `role`, `value` (the urgent text), `autoComplete` (`"off"`: the browser's own
suggestion list would sit over the listbox), `aria-autocomplete` (`"list"`), `aria-expanded`
(optimistic open), `aria-controls` (the List id while the List is mounted, token-merged, so the props type accepts it; conventions 1.1.1), `aria-activedescendant`,
`disabled`, the handlers listed in the `Omit` (`onPointerDown`: a primary-button
press while the listbox is shown captures the pointer to the Popup, so the release is not a light
dismiss, 5.4; `onFocus`: it starts the press watch that `onBlur` relies on, so the
pair is owned together, conventions 1.5), `data-open`, `data-pending`, `data-empty`
(the optimistic selection is empty: `value === null`, or no values in multiple mode; the same
attribute `Chips` and `MultiSelect.Value` carry, and "has a value" is `:not([data-empty])`),
`data-stale`, `data-disabled`, `data-invalid`. **`readOnly` is not in the Input's props type**: it is the Root's
(11.1), which renders the native attribute here; on the Input alone it would block typing
while the options, the Trigger and `Clear` still changed the value. `name` passes through (a second,
visible field for the raw text; the selection's `name` is the Root's). `placeholder`,
`aria-describedby`, `inputMode`, `onCompositionStart`, the capture-phase handlers
(`onFocusCapture`, `onBlurCapture`) and the rest pass through; a consumer who needs to react to
focus (select the text on focus, say) uses `onFocusCapture` or the function form of `render`.

### 3.3 `Combobox.Trigger`, `Combobox.Clear`

```ts
export interface ComboboxTriggerState { readonly open: boolean; readonly pending: boolean; readonly disabled: boolean; }
export interface ComboboxTriggerProps
  extends Omit<ComponentPropsWithRef<"button">, "onClick" | "onPointerDown" | "onMouseDown" | "commandfor" | "command" | "popoverTarget" | "popoverTargetAction" | "tabIndex" | "aria-expanded" | "disabled" | "className" | "style" | "children"> {
  disabled?: boolean;
  className?: StateValue<string | undefined, ComboboxTriggerState>;
  style?: StateValue<CSSProperties | undefined, ComboboxTriggerState>;
  children?: StateValue<ReactNode, ComboboxTriggerState>;
  render?: RenderProp<ComponentPropsWithRef<"button">, ComboboxTriggerState>;
}

export interface ComboboxClearState { readonly value: string | null; readonly inputValue: string; readonly disabled: boolean; }
export interface ComboboxClearProps
  extends Omit<ComponentPropsWithRef<"button">, "onClick" | "onPointerDown" | "onMouseDown" | "tabIndex" | "disabled" | "className" | "style" | "children"> { … }
```

Both: `type="button"`, `tabindex="-1"` (owned: the APG keeps the combobox's trigger out of the
Tab sequence; the input is the one stop), `pointerdown` **and** `mousedown` prevented so the
input is not blurred (engines differ in which of the two moves focus), `disabled` owned (own
prop or Root's). Both buttons sit outside the popup. A press on **Clear** while the listbox is
open is a **light dismiss** that the browser runs before the `click`; a press on the **Trigger**
is not, because after hydration the Trigger is an invoker of the popup (next paragraph).

Trigger: `aria-controls` (the List id while the List is mounted, conventions 1.1.1), `data-open`, `data-pending`, and **no `aria-expanded` on a `<button>`**
(once `popovertarget` is written every engine exposes the listbox's shown state from the
popover itself; before hydration the button has no state, and the Input, the widget's primary
control, keeps its explicit `aria-expanded`; a non-button `render` renders `aria-expanded` from
`popover.shown`); click toggles the
listbox and focuses the input. After hydration the Trigger writes `popovertarget` (the Popup's id)
through its ref callback (`setAttribute("popovertarget", id)`, lowercase), onto a `<button>` only (HTML defines
the invoker exemption below for buttons; a `render` that produces another element gets a dev
warning and keeps a browser-shaped close) **and only while it is an invoker under the shared rule**
(not while it is disabled and focusable, that is `aria-disabled` on a component `render`,
`disabledButton(...).invoker` as `Popover.Trigger` and `Menu.Trigger`; a disabled Trigger is
inert, so a press on it while the listbox is shown is a press on the page, a light dismiss, for
both disabled flavours, and it renders `aria-expanded` from `popover.shown` like any
non-invoker), and **every click is cancelled** (`preventDefault()`),
so the activation never runs: the listbox is still opened by the library with `source: input` and
keeps the input's anchor and width. The attribute is never in the server HTML (a
pre-hydration activation would open an empty, button-anchored popup, 11.2); `popoverTarget` /
`popoverTargetAction` are owned keys and `commandfor` / `command` stay omitted as reserved. A press on a button that names the shown popover is **not a light
dismiss** (HTML "topmost clicked popover": the invoker's popover is the clicked popover;
Chromium, Firefox and WebKit all consult `commandfor` and `popovertarget` there), so the state
at `click` is the state the user saw and the toggle is judged against `intended()`, as Popover's
Trigger: open → `requestClose(click, "activate")`, awaited, `hidePopover()` in the apply effect
of the close commit (5.4), the `<ViewTransition>` exit when `transition` is set, and a refusing
controlled parent keeps the listbox shown with nothing to re-open (5.5); closed → `requestOpen`.
A click with no press (`event.detail === 0`: assistive technology, `element.click()`) takes the
same path. An icon-only Trigger needs an `aria-label` from the consumer (dev warning when it has no
accessible name, as Popover's Popup).

Clear: click writes `""` (urgent) and dispatches `valueChangeAction(null, { reason: "activate",
custom: false })` unless the optimistic value is already `null`. While the listbox is open the
press is a light dismiss: the listbox closes as a `"dismiss"` fact and is **not
re-opened** (re-opening would flash and run an open transition; the Trigger is one click away).

### 3.4 `Combobox.Popup`

```ts
export interface ComboboxPopupState { readonly open: boolean; /* committed */ readonly stale: boolean; readonly query: string; }

export interface ComboboxPopupProps
  extends Omit<ComponentPropsWithRef<"div">, "id" | "popover" | "onToggle" | "onBeforeToggle" | "onPointerDown" | "onMouseDown" | "className" | "style" | "children"> {
  /** As Popover: `false` (default) unmounts the children while closed; `true` keeps them in a hidden `<Activity>`. */
  keepMounted?: boolean;
  /**
   * Forwarded to the `<ViewTransition default>` around the popover element itself. Animates
   * library-driven opens and closes (typing-open, Trigger, accepted option) in every engine;
   * dismissals are the browser's (CSS only). A string animates this
   * Combobox's own opens and closes, so results that change inside the open popup, and keystrokes, start
   * no view transition. A type map is React's: end it with `default: "none"`, or every results
   * render cross-fades and typed characters can be lost. Static (conventions 5.1).
   */
  transition?: ViewTransitionClass;
  className?: StateValue<string | undefined, ComboboxPopupState>;
  style?: StateValue<CSSProperties | undefined, ComboboxPopupState>;
  children?: StateValue<ReactNode, ComboboxPopupState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, ComboboxPopupState>;
}
```

Owned keys: `id`, `popover` (`"auto"`), `data-stale`, `onPointerDown` and `onMouseDown` (both
prevented: the input's blur for a press anywhere in the popup, options, Empty, scrollbar;
section 7.1). Inline style
from the library (`position-area`, `position-try-fallbacks`, `min-width: anchor-size(width)`),
consumer `style` wins per property. No `role` (a container; the List has the role), no
`aria-modal`, no `side` / `align`, no `initialFocus` (focus never enters the popup).

### 3.5 `Combobox.List`, `Combobox.Option`, `Combobox.Group`, `Combobox.GroupLabel`, `Combobox.Empty`, `Combobox.Status`

```ts
export interface ComboboxListState {
  readonly query: string;
  readonly stale: boolean;
  /** No mounted options, not stale and not loading: the condition under which `Empty` renders. */
  readonly empty: boolean;
}
export interface ComboboxListProps
  extends Omit<ComponentPropsWithRef<"div">, "id" | "role" | "aria-busy" | "className" | "style" | "children"> {
  // `aria-labelledby` stays a consumer prop: token-merged with the Label id (section 9).
  className?: StateValue<string | undefined, ComboboxListState>;
  style?: StateValue<CSSProperties | undefined, ComboboxListState>;
  /** Usually a function of `{ query }` rendering the Options for it. */
  children?: StateValue<ReactNode, ComboboxListState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, ComboboxListState>;
}

export interface ComboboxOptionState<V extends string = string> {
  readonly value: V;
  /** Optimistic: this option's value is the (optimistic) selection. */
  readonly selected: boolean;
  /** `aria-activedescendant` points here (urgent). */
  readonly active: boolean;
  /** The Root is pending and this option is the optimistic target. */
  readonly pending: boolean;
  readonly disabled: boolean;
}
export interface ComboboxOptionProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"div">, "id" | "role" | "aria-selected" | "aria-disabled" | "onClick" | "onPointerDown" | "onMouseDown" | "onPointerMove" | "className" | "style" | "children"> {
  value: V;
  /** The text written into the input when this option is accepted. Default: the element's trimmed `textContent` at that moment. Not used for matching: the library filters nothing. */
  label?: string;
  /** `aria-disabled`: shown, skippable by arrows, never accepted. */
  disabled?: boolean;
  className?: StateValue<string | undefined, ComboboxOptionState>;
  style?: StateValue<CSSProperties | undefined, ComboboxOptionState>;
  children?: StateValue<ReactNode, ComboboxOptionState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, ComboboxOptionState>;
}

export interface ComboboxGroupProps extends Omit<ComponentPropsWithRef<"div">, "role" | …> { … } // `aria-labelledby` token-merged
export interface ComboboxGroupLabelProps extends Omit<ComponentPropsWithRef<"div">, "id" | …> { … }
export interface ComboboxEmptyProps extends Omit<ComponentPropsWithRef<"div">, "className" | "style" | "children"> { children?: StateValue<ReactNode, ComboboxListState>; … }
export interface ComboboxStatusProps extends Omit<ComponentPropsWithRef<"div">, "role" | …> { … }
```

`Option` owned keys: `id` (`${rootId}-option-${encodeURIComponent(value)}`: stable across result
sets, valid without whitespace), `role`, `aria-selected` (optimistic), `aria-disabled`,
`data-selected`, `data-active`, `data-pending`, `data-disabled`, `onClick`, `onPointerDown` and
`onMouseDown` (both `preventDefault()`), `onPointerMove` (makes the option active, as Menu's pointer-follows rule,
so arrows continue from the hovered option). Never `tabindex`, never focused. `label` renders
nothing (it goes into the Root's cache). Two Options with the same `value` under one Root is a
dev warning (duplicate ids).

`Empty` renders `<div>` with its children only when `state.empty` (no mounted options, not
stale, not loading); otherwise `null`. `Status` renders `<div role="status">` in the Popup and
`<div role="none">` inside the List, where it is the loading fallback (6.3); `role` is owned.

### 3.6 Namespace

```ts
export const Combobox = {
  Root: ComboboxRoot, Label: ComboboxLabel, Input: ComboboxInput, Trigger: ComboboxTrigger, Clear: ComboboxClear,
  Popup: ComboboxPopup, List: ComboboxList, Option: ComboboxOption, Group: ComboboxGroup, GroupLabel: ComboboxGroupLabel,
  Empty: ComboboxEmpty, Status: ComboboxStatus,
} as const;
```

Exports: every `Combobox<Part>Props` / `State` above, `ComboboxValueChangeDetails`,
`ComboboxInputValueChangeDetails`, `ComboboxOpenChangeDetails`; `UrgentChangeHandler` from the
root entry.

---

## 4. The urgent lane: `inputValue`

The vision left the urgent opt-out "undesigned until a component genuinely needs it, e.g. text
input in a Combobox". This is that design, kept as small as possible:

1. **The name says it is a handler, not an action.** `inputValue` / `defaultInputValue` /
   `onInputValueChange`: the `x` / `defaultX` pair as for every other state, and the ordinary
   React handler form for the callback, typed `UrgentChangeHandler<T, Details>` (returns
   `void`, documented as synchronous and not awaited). It is a **fact** (conventions 2.1): the
   browser has written the keystroke before the library hears of it. `fooAction` always means
   "the component runs this in a transition", so a callback that the component must *not* run
   in a transition cannot carry the suffix. Not chosen: `inputValueAction` (reads as a pure
   trigger); and `onInputChange` without `Value` (the state name must be exactly the controlled
   prop's name, conventions 2.1).
2. **The library calls it synchronously, outside any transition**, from the `input` event
   handler and from its own writes (2.2), after it has set its own `useState` for the text.
   The consumer's body runs in the event, so a controlled parent's `setInputValue(next)` is an
   urgent update, which is what React requires for the value prop of a text input.
3. **Not awaited, no pending, no optimistic.** The text is already in the DOM when the action
   runs; there is nothing to wait for and nothing to roll back. A returned promise is allowed
   and not awaited: its rejection, and a synchronous throw, go to `reportError` (the handler
   rule, conventions 2.1). Development does not warn for a returned promise.
4. **Controlled `inputValue` follows the DOM, it does not gate it.** If the parent does not
   adopt a keystroke, React restores the old prop at the end of the event (the usual controlled
   input behaviour); the library's own `useState` is bypassed in controlled mode, so there is
   no disagreement between the two.
5. **What the text drives is not urgent.** The deferred `query` (section 6), the open dispatch
   (a transition, 5.1) and the selection (a transition) all leave the urgent lane immediately.
   This is the whole point: the keystroke commits now, everything it causes is interruptible.

While any async action is pending in the app (a slow `valueChangeAction` of this combobox
included), React holds transitions (conventions 2.3 item 5). Typing is urgent and unaffected, and a **deferred render is not a transition**:
React still re-renders the results for the new `query` while a save is pending. **Verified**
during implementation (jsdom, Chromium 156, Firefox 157, browser row "typing while a save is
pending"; React 19.3.1's `requestDeferredLane` claims a deferred lane directly, not through
`requestTransitionLane`, which is where async-action entanglement happens). The listbox
*opening* while a save is pending does not wait for it either when `open` is uncontrolled and
has no `openChangeAction` (the urgent path of conventions
2.3), nor with a controlled `open` or an `openChangeAction` (the event path); only a promise that
`openChangeAction` itself returns holds the open. Walkthrough 10.6.

---

## 5. Open, accept, close

### 5.1 Opening

`usePopoverRoot({ component: "combobox", mode: "library", details: popoverDetails })`: always
library mode. The popup is
shown by the apply effect with `showPopover({ source: inputRef.current })`, which (research §6
probe table) keeps focus in the input, lets typing continue, nests the popup under the input's
popover ancestor, and creates the implicit anchor the inline `position-area` and
`anchor-size(width)` use. It does **not** exempt a press on the input from light dismiss: `source`
plays no part in HTML's "topmost clicked popover", and the research's claim that it did came from
a synthesised click. The Input keeps the listbox open across its own presses with pointer
capture (5.4).

| Open cause | What happens | `reason` |
| --- | --- | --- |
| Typing (the `input` event, any change including to `""`) | urgent text write; `requestOpen(event, "activate")` (a no-op while already intended open) | `"activate"` |
| ArrowDown / ArrowUp while closed | `requestOpen`; after the open commit the first / last enabled option becomes active (with `autoHighlight`, in single mode: the selected option while the text is its unedited label, 6.5) | `"activate"` |
| Alt+ArrowDown while closed | `requestOpen`; the active option of 6.5 only | `"activate"` |
| Trigger click | toggle against `intended()` (3.3: the press is not a light dismiss, so nothing changed since the user looked); the input is focused | `"activate"` |
| Pointer click in the input with `openOnClick` | `requestOpen`. Not for the click of a press that light dismissed the listbox (a click on the input's `<label>` while open: the press is outside the popup, the listbox closes as a `"dismiss"` fact, and the click the browser forwards to the input opens nothing; conventions 3.9.2.2). A label click while closed opens. Nor for a click in the listbox of a Combobox that is inside the `<label>` as a whole, which the browser forwards to the input too (conventions 3.9.2.5) | `"activate"` |
| Focus arriving in the input | nothing (APG; `openOnClick` is the pointer-only variant) | |
| A foreign invoker button; a script's `showPopover()` | cancelled at `beforetoggle`, routed through `requestOpen` (Popover 2.2, conventions 3.9.18) | `"activate"` for the invoker, `"platform"` for the script |
| Mount with the popup already open | `"platform"` (Popover 2.4; only script can cause it here) | `"platform"` |

The Popup's children mount in the open commit. If they suspend (an async search with the
boundary *outside* the List), React holds the open with `data-pending` on the Input and
Trigger until the results are ready; with the boundary inside the List (the anatomy example),
the popup opens at once showing `Status`, the List is `aria-busy` and `Empty` stays hidden
until the results land in a later deferred render (6.3). Both are the consumer's layout choice
(conventions 6).

Open with **no options** (the first keystroke matched nothing, or `Empty` is the only child):
the popup still opens and shows `Empty`. An empty listbox is `aria-expanded="true"` with no
`aria-activedescendant`; the APG allows it and it is the only way "No results" can be seen.

### 5.2 Accepting an option

Enter with an active option, or a click on an option:

```ts
// inside the Root, called by Option's onClick and the Input's Enter handler
function accept(option: { value: string; label: string }, event: Event): void {
  setInputText(option.label, { reason: "activate", event });          // urgent, section 2.2
  if (option.value !== optimisticValue) {                             // conventions 2.3 item 8
    dispatch(option.value, createActionDetails(event, { reason: "activate", custom: false }));
  }
  requestClose(event, "activate");                                    // in the event, on `open`'s own path
}
```

Three things happen in the event, each on its own state (conventions 2.3, "One state's action
holds one state"):

1. **The text** becomes the label (urgent).
2. **The value** is dispatched. With a `valueChangeAction`, or a controlled `value`: the
   awaited path. The option gets `data-selected` (optimistic `aria-selected="true"`), the
   previous selection loses it, the hidden input's `value` follows the optimistic value in the
   same sync render, and the Input carries `data-pending` until the action settled and its
   commit landed. Uncontrolled with no `valueChangeAction`: the urgent path, the value is
   written in the event and nothing is pending (the Root passes no wrapper to the hook then).
3. **The listbox** is asked to close: `openChangeAction(false, { reason: "activate" })`.
   Uncontrolled `open` with no `openChangeAction` (the usual Combobox): the urgent path, the
   popup hides in the deferred commit of the same event, with the `<ViewTransition>` exit if
   `transition` is set. A controlled `open` or an `openChangeAction`: a request like every other. While the value's
   action is pending it is on the event path (conventions 2.3), so a synchronous
   `openChangeAction` closes the listbox at once; one that returns a promise closes it when the
   promise and the save have settled.

   So an `openChangeAction` is the wrong place to load the options: its promise would hold every
   pick's close. Loading belongs to the List, which suspends on its data
   under the consumer's `<Suspense>` (6.1) and needs no action on `open`.

```tsx
// Autosave on pick: the listbox closes with the click, the input shows "Grace Hopper" and
// data-pending while the save runs, and goes back to the previous author if it fails.
<Combobox.Root
  defaultValue={article.authorId}
  defaultInputValue={article.authorName}
  valueChangeAction={async (id, details) => {
    try { await saveAuthor(article.id, id); }
    catch { toast({ title: "Could not change the author" }); details.reject(); }
  }}
>
```

```css
.author-input[data-pending] { background-image: var(--spinner); }
```

Why the listbox does not wait for the action: the Input
is the value's owner surface and sits outside the popup. It shows
the optimistic text and `data-pending`, so the pending save has a place to show, and an open
listbox next to an input that already says "Grace Hopper" reads as a click that did not work.
A menu closes at the choice too, and its Trigger shows the pending action (menu.md 2.3). A native
Select behaves the same way: its picker closes with the pick and the Root is pending.

| | With a `valueChangeAction` that takes 1.5 s | With none (uncontrolled) |
| --- | --- | --- |
| Text | at once | at once |
| Listbox closed | at once (10 to 25 ms measured) | at once |
| Input `data-pending` | for the 1.5 s | never, also while another save is pending elsewhere |
| A rejection | text and `data-selected` back; listbox closed | cannot happen |

(Chromium and Firefox, `memo/architect/probes-251/combobox.output.txt`.)

A synchronous `openChangeAction`, `open` controlled through it included, changes nothing in this
table: the listbox closes, opens again and rolls back at the same moments, also when the save fails.

**A rejection** (a throw, or `details.reject()`) rolls the text and `data-selected` back (2.2;
the rollback write leaves the transition first) and takes its route of conventions 2.4. The
listbox stays closed: the user sees the previous value in the input and whatever the consumer
shows for the failure (a toast). It is not re-opened: the results it had may be gone, and a
popup that opens by itself over a page the user has moved on from is worse than a value that
went back.

**To keep the listbox open until the save has settled**, control `open` and pass an
`openChangeAction`: the parent is asked at the pick and adopts `false` when it wants.

Re-accepting the already-selected option dispatches nothing (conventions 2.3 item 8) and
closes. The close is one request per pick, made in the event: it needs no open-generation
guard and no "the user typed meanwhile" check (those belong to a close that comes after an
`await`). Typing after a pick opens the listbox again, as typing
always does (5.1).

A **disabled** option is never accepted: Enter on it does nothing, a click does nothing (it
is still `preventDefault()`ed on `pointerdown` so focus stays).

### 5.3 Free text (`allowCustomValue`)

With `allowCustomValue`:

- **Enter with no active option** and text different from the committed value's label (or from
  `""` when `value` is `null`; not the unedited text of a label an Option refreshed, 2.3:
  that text is the selection's, and nothing is dispatched) dispatches `valueChangeAction(text, { reason: "activate", custom:
  true, event })`, then closes as 5.2. The `keydown` is **not** `preventDefault()`ed when the
  listbox is closed, so a single-field search form still submits. The hidden input must hold
  the optimistic text before the implicit submission, and engines differ (Chromium flushes
  React's scheduled render first, Firefox submits before it), so this one commit runs in
  `flushSync` (browser row "Enter submits with the new value"). A plain `flushSync`, the
  library's one (conventions 5.5): the submission reads the DOM in the key's task, so it is not
  skipped while a view transition runs (one that started in the frame before the key is then
  skipped, the lesser harm; the multiple-mode clear of 15.8 is the same). While the listbox is open
  (`:popover-open`, section 8), Enter is prevented (an open listbox means the user is choosing).
  By default typing makes no option active (6.5), so Enter commits the typed text at once, whatever the
  results are, as Tab and leaving the field do. With `autoHighlight={true}`, Enter picks the first match and
  commits the text only when nothing matches it, or after End, Home, Left or Right, as in multiple mode (15.9);
  while the results are stale or loading, it waits for them (6.6). A stale option is never accepted.
- **Focus leaving** with such text dispatches the same with the `focusout` event, after the
  immediate close (5.4). Empty text with a non-null value dispatches `null`.
- `Clear` is unchanged.

Without `allowCustomValue`, Enter with no active option does nothing while the listbox is open
(prevented) and is not handled while closed: the key's default runs, and a form is refused for a
text that is not the selection's (11.1.1). Focus leaving reverts such a text (2.2).

**An emptied input is no selection, with and without `allowCustomValue`.** Focus leaving, or a
form's submission (11.1.1), with empty text and a non-null value dispatches `null`
(`reason: "activate"`, `custom: false`), so the keyboard can clear a Combobox that has no
`Combobox.Clear`. Enter in an open listbox with empty text still does nothing: the user is
choosing. Escape in a closed one still puts the selection's text back (section 8). Multiple mode
has no such rule: its text is empty most of the time.

### 5.4 Closing

| Close | Owner | What happens | `reason` |
| --- | --- | --- | --- |
| Accepted option (in the pick's event, 5.2), Trigger click while open, controlled `open={false}` | library | `requestClose`; `hidePopover()` in the apply effect of the close commit; `<ViewTransition>` if set. The Trigger's press does not light-dismiss first (it is an invoker of the popup after hydration, 3.3): with an `openChangeAction` or a controlled `open` the listbox stays shown, input focused, Trigger `data-pending`, until `openChangeAction(false)` settles, and a refusing controlled parent keeps it shown (5.5); on the urgent path it hides in the event's deferred commit | `"activate"` (controlled: no dispatch) |
| Escape while open | browser (the auto popover's close watcher) | the closing `beforetoggle` → the fact (conventions 3.9.2.1); hidden at once; focus stays in the input (research). The library does **not** intercept this Escape: a second Escape reverts edited text (section 8), and the one after it, or the second with no edit, reaches an enclosing Dialog or Popover, which is the nesting behaviour a user expects | `"dismiss"` |
| Light dismiss, another `auto` popover or modal dialog opening outside | browser | a fact; focus wherever the platform left it; text reverted on the `focusout` that preceded it, if any | `"dismiss"` |
| Focus leaving the input to anything outside the popup (Tab, Shift+Tab, a click elsewhere, script), or leaving something inside the Popup (focusable content of the consumer's, a scroller of theirs that the engine made a Tab stop, 7.1) for anything outside the input and the popup | library-performed, browser-shaped | the Input's `focusout`, or the Popup's (native `focusin` / `focusout` listeners on the popup element, `usePopupFocusLeave`, #296), with `relatedTarget` outside the input and the popup → `popup.hidePopover()` at once (Menu 2.2: a listbox must not linger over a page whose focus moved on), then the text revert or the custom-value commit of 5.3; `toggle` → the fact. `relatedTarget === null` closes nothing synchronously. If a pointer is down (the blur came from a `mousedown`), the check runs one task after that press is released (`pointerup` or `pointercancel`); a `<label for>` (Combobox.Label, Field.Label) refocuses the input in the release's click, so a label press of any length keeps the text. Without a press (script blur) it runs a task later. In both cases, if the active element (of the input's document or shadow root; `internal/focus-leave.ts`) is outside the input and the popup, the listbox closes and the revert or custom commit runs; the light dismiss has already closed the listbox (a label press closes it too, the label being outside the popup); a window blur stays a no-op, since a window or tab that loses the focus keeps its active element. `document.hasFocus()` does not decide: it is also `false` after a Tab past the last element of the page or of a modal layer, which goes to the browser's UI (Chromium and Firefox; #338), and that is leaving. Focus going to the page around a frame is leaving too (the field is not the active element any more). Nothing runs while `disabled` | `"dismiss"` |
| Clear click while open | browser (light dismiss: the button is outside the popup) | a fact; the listbox is not re-opened; the text is emptied and `null` dispatched as 3.3 | `"dismiss"` |
| Foreign invoker click while open (a consumer `<button>` whose `popovertarget`, or `commandfor` with a popover `command`, names the popup) | browser | the Popup prevents the button's primary `mousedown` while shown, so the input keeps focus and the focus-leaving row above cannot pre-empt the click; the press is light-dismiss exempt (conventions 3.5); the click's native toggle (or `hide-popover`) hides the listbox; the text is untouched; notified from the closing `beforetoggle` with the `ToggleEvent` (the `CommandEvent` for `commandfor`) whose `source` is the button | `"activate"` |
| Alt+ArrowUp while open | library | the active option, if any, is accepted (APG optional behaviour); else `requestClose` | `"activate"` |
| What is around it hides: the library hides a layer it is in (a Dialog, Drawer or Popover closing), a panel closes (Accordion, Collapsible, until-found Tabs), a boundary hides it (an `<Activity>`, a `keepMounted` Tabs panel switched away, a Suspense fallback shown again) | library (a fact) | the listbox never steps out: focus in the input holds it open (the focus-leaving row above), and the hide takes focus away (conventions 3.9.16.1, 3.9.16.5). Hidden and reported at once, committed `false`, not shown when what is around it comes back; a controlled parent that keeps `open={true}` refuses it and it is shown again with its surroundings, without moving focus. Only the open state: the text is reverted or committed by the `focusout` the browser delivers, if any | `"dismiss"` |

**An open still on its way when focus leaves** (the keystroke's own open not rendered yet, a slow `openChangeAction`) is
cancelled by a close request: `openChangeAction(false)`, `"activate"`, the `focusout`. Nothing was shown, so it
is no dismissal and no fact is told, as when a chip takes focus (15.6). Otherwise the listbox would appear behind a user who typed and pressed Tab at once.

A click on an option or anywhere in the popup is not focus loss: `pointerdown` and `mousedown`
are prevented on the Popup (3.4), so the input never blurs and `focusout` never fires. A
`focusout` whose `relatedTarget` is the Trigger or Clear cannot happen for the same reason, nor
one whose `relatedTarget` is a foreign invoker of the popup pressed with a pointer (the
Popup's document capture `mousedown` listener, alive while shown, prevents the default for the
primary button when the target's closest `<button>` is outside the popup and
`popoverTargetElement === popup`, or `commandForElement === popup` with a `*-popover` command).
A Tab onto such a button is still focus leaving, and a plain foreign button's press too.

A press on the **input** is not a close either, although the input is outside the popup and can
name no popover. Light dismiss compares the popover under the press with the popover under
the release (the `pointerup` target; in Chromium's click-based variant the `pointerup` target
recorded for the `click`), and pointer capture retargets the release: the Input's `pointerdown`
(primary button, listbox shown) calls `popup.setPointerCapture(pointerId)`, so the `pointerup`,
`mouseup` and `click` land on the Popup and nothing hides, with a mouse, a pen or a finger, nested
in a Popover or not, and whether the release happens on the input or elsewhere. One engine hole
(#124, upstream): in Chromium, a **touch tap** on the field inside a **same-origin iframe** still
light-dismisses (the click-time comparison misses the captured `pointerup` there); top-level
documents, mouse presses in a frame, and Firefox are fine. Until Chromium changes, a Combobox in
an iframe (a Storybook or sandbox preview) closes its listbox on a tap of the field in Chromium. The compat
`mousedown` is not retargeted, so the caret still lands where the user pressed and a double click
still selects a word. Right- and middle-button presses are not captured (the engine's own context
menu and paste; in Firefox and WebKit such a press light-dismisses as before, in Chromium it never
did). Firefox routes the mouse drag to the capturing element, so a drag-to-select in the field does
not extend while the listbox is open there (Chromium's selection drag ignores capture; WebKit is
decided by CI); Shift+click, Shift+arrows and the double click still select.

### 5.5 Controlled `open`, overlap, errors

As Popover 2.5 / 4.3 with the combobox's words: a controlled parent that refuses an open gets a
snap-back of `aria-expanded`; one that refuses the close after an accepted option keeps the
listbox open (a real veto); one that refuses a dismissal gets it re-opened, with the
input still focused (not a veto; conventions 3.9.4). Overlapping
value dispatches (a pick, the listbox opened again, another pick before the first save
settled) follow latest intent; `data-pending` and `data-selected` move to the latest
option. A rejected `openChangeAction(true)` leaves the listbox
closed with the typed text intact.

A controlled **`value`** parent that does not adopt an accepted option (an "update on success"
parent whose save failed and was caught) gets the rollback of 2.2: text and `data-selected`
revert with no error. The listbox was closed by the pick and stays closed, as after a
rejection (5.2). One that commits a different value **with** a changed text in the same update
(a created record's id for a "create new" option labelled `Create "Zed"`) is not refusing the
text: the text it set stays (2.2). A different value with no text, or with the text already
shown, gets that value's known text, or `""`.

A controlled **`open`** without `openChangeAction` is read-only (conventions 3.9.13, development
warning): neither a pick nor typing changes it.

### 5.6 Requests and facts: which cause goes where

The Root has three states in three shapes, each for a stated reason: `value` (requests only,
`valueChangeAction`: nothing but the library changes it), `inputValue` (facts only,
`onInputValueChange`: the browser writes every keystroke), `open` (both: parts ask, the browser
dismisses; conventions 3.9).

| Cause | `details.kind` | `next` | `reason` |
| --- | --- | --- | --- |
| Typing; ArrowDown / ArrowUp / Alt+ArrowDown while closed; Trigger click while closed; a pointer click in the input with `openOnClick`; a foreign open by an invoker button | `"request"` | `true` | `"activate"` |
| A script's `showPopover()` (conventions 3.9.18); found open at mount (only script can cause it here) | `"request"` | `true` | `"platform"` |
| The close of an accepted option (requested in the pick's event; it does not wait for `valueChangeAction`); re-accepting the selected option; Trigger click while open; Alt+ArrowUp; in multiple mode, a chip taking focus while an open is requested but not shown (the cancel of 15.6) | `"request"` | `false` | `"activate"` |
| Escape while open | **`"fact"`** | `false` | `"dismiss"` |
| Focus leaving the input to outside the popup (the library's immediate `hidePopover()`) | **`"fact"`** | `false` | `"dismiss"` |
| Light dismiss; another `auto` popover or modal dialog opening outside; a `Clear` click while open (the button is outside the popup) | **`"fact"`** | `false` | `"dismiss"` |
| A foreign invoker button closing the listbox | **`"fact"`** | `false` | `"activate"` |
| Script `hidePopover()` | **`"fact"`** | `false` | `"dismiss"` |

- What a close *also does* stays on its own channel: the text revert or the custom-value commit
  after focus leaves (`valueChangeAction`, 5.3), the `Clear` dispatch of `null`.
- **An accepted option's `valueChangeAction` is pending and the listbox is open** (the pick's
  close awaits a promise of `openChangeAction`; or the user opened the listbox again). Escape is a fact and closes it at once. The value action is a different
  state: it is not superseded, keeps `data-pending` and commits or rolls back. Nothing of the
  value's ever closes or opens the listbox afterwards.
- `aria-expanded` on the Input is the `shown` mirror; `data-open` on Input and Trigger is
  optimistic (conventions 3.9.7).
- Controlled `open` with a refusing parent: the listbox re-opens after Escape, with the
  input still focused. Controlled `open` on a Combobox is rare; it needs
  `openChangeAction={setOpen}` (development warns without it).
- `onInputValueChange` follows the handler rule (conventions 2.1): it may return a promise,
  which is not awaited and not warned about; a rejection and a synchronous throw go to
  `reportError`, and the text write and everything after it still happen.

---

## 6. Results: deferred query, Suspense, Empty, announcements

### 6.1 The library filters nothing

`Combobox.List`'s children are the results. The consumer decides what they are for a given
`query`: a synchronous filter over a static array, a cached `use(search(query))`, a router
loader, anything. There is no `items`, `filter`, `itemToString` or built-in matching, for three
reasons: a built-in filter needs the option labels before the options render (an `items` array
plus a string function, which a Server Component cannot pass and which duplicates what the
Options already say); the Suspense-native case (results that load) has nothing to filter
client-side; and the headless rule is that the library renders what it is given. A small
`matches(text, query)` helper (diacritics-insensitive prefix / substring) is a possible later
export, not a Root prop.

```tsx
// Static list, synchronous filter: the common case.
<Combobox.List>
  {({ query }) => countries
    .filter((c) => c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
    .map((c) => <Combobox.Option key={c.code} value={c.code} label={c.name}>{c.name}</Combobox.Option>)}
</Combobox.List>

// Async search: a cache keyed by query, read with use() inside a Suspense boundary.
function CountryOptions({ query }: { query: string }) {
  const results = use(searchCountries(query));   // cached per query; earlier promises are harmless
  return results.map((c) => <Combobox.Option key={c.code} value={c.code} label={c.name}>{c.name}</Combobox.Option>);
}
```

### 6.2 `query`, `stale`, and why nothing arrives out of order

`query = useDeferredValue(search)` in Root, where `search` is the input's text, except that
**the selection's own label is not a search** (below): then `search` is `""`. React renders
the List's children for the new query at deferred priority; if that render suspends, the
previous results stay on screen (no fallback for an already-visible boundary under a deferred
update), and `search !== query` stays true until the new results commit, which the Popup and List expose as `data-stale` and
the List as `aria-busy="true"`. Only the latest deferred value is ever rendered, so a slow
response for "ja" can never overwrite the results for "jap": React skipped the "ja" render or
threw it away, and a cache keyed by query makes the earlier promise harmless (research §6). The
docs say explicitly what not to do: `await fetch(...)` then `setResults(...)` inside
`onInputValueChange` (completion order, no stale marker, an urgent handler that is not awaited
and should not be async anyway; the name without `Action` is the hint).

`stale` also covers the first keystrokes after a selection: the user types over "Japan", the
results for `""` (the full list) are shown as stale until the results for the new text land.

**A closed listbox's content keeps the results it showed.** While the listbox is closed (the
deferred open state is `false`), the content parts (`Popup`, `List`, `Empty`) get the `query`
and `stale` of the last render in which it was open; the Root's own `state.query` stays the
live one. A closed Popup renders no children, so this matters only for the content held
through a close (popover.md 4.4: the hiding commit, a CSS exit) and for a Popup with
`keepMounted`, whose hidden content keeps the old query while closed: nothing renders it in the
background for the live query, and the next open renders it for the live `query` (the
boundary's fallback if that suspends; the open is not held). It is what keeps a pick's close
free of the search: the pick sets the search to `""` (the label rule below) in the event that
closes the listbox, and the held List rendered for `""` would suspend under its already shown
boundary, which makes React hold that commit, the hide and the value transition with it, until
the results for `""` load (#287). Opened again, the List mounts for the live `query`.

**The selection's label is not a search.** After a pick the input holds "Japan" because Japan
is selected, not because the user is looking for it. A listbox opened then (the Trigger,
ArrowDown, Alt+ArrowDown, a click with `openOnClick`) must offer the other choices, and a
consumer filter given `query="Japan"` shows one option. So `search` is `""` while both hold:

1. the text is a **label the library or the consumer put there for the current selection**:
   the label written by an accept, a rollback, the focus-leaving revert or the Escape revert
   (2.2), the committed free text of `allowCustomValue`, or the text given with a non-null
   value (`defaultInputValue` / `inputValue` at mount, after a form reset, or changed by a
   controlled parent together with `value`, 2.3);
2. **the user has not edited it since.** Any `input` event ends it (typing, deleting, paste,
   IME), also one that produces the same text again: retyping "Japan" over "Japan" is a search
   for "Japan".

```tsx
// No special case in the filter: with Japan selected and the Trigger pressed, query is "".
<Combobox.List>
  {({ query }) => countries
    .filter((c) => c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
    .map((c) => <Combobox.Option key={c.code} value={c.code} label={c.name}>{c.name}</Combobox.Option>)}
</Combobox.List>
```

- It is a state of the text, not of how the listbox was opened: the Trigger, the arrow keys
  and `openOnClick` all show the same list, and the list does not change when the listbox
  closes and opens again. (The alternative, `query=""` only for a Trigger open, leaves
  ArrowDown on a selected field showing one option.)
- `inputValue` is unchanged (it is the text); `state.inputValue` is there for a consumer who
  wants the raw text. `state.query` and the List's `query` are the search.
- In multiple mode the text is never a label (a pick clears it, 15.3), so `search` is always
  the text.
- An async search keyed by `query` loads its default results (`search("")`) for a selected
  field, as for an empty one.
- Implementation: one urgent `useState` in the Root (`labelText: string | null`, the text the
  rule holds for), written in the same batch as the text by the writes of rule 1 and cleared
  by the Input's `input` handler; `search = labelText !== null && labelText === inputValue ?
  "" : inputValue`. A controlled parent that changes `inputValue` alone therefore ends it too.
- Two consequences for a controlled text, both as designed and both stated in the docs. A
  parent whose `onInputValueChange` **changes the text it is given** (trims it, changes its
  case) ends the rule at the pick: the text it renders is not the label the library wrote,
  so `query` is that text. And "together with `value`" means in one render: a parent that
  sets `value` in a transition and `inputValue` urgently from the same handler renders the
  text first, alone, which ends the rule.

### 6.3 `Empty`

"No results" is a fact about the List's **mounted** options, which the library knows from the
Option registry, and about staleness, which the library also knows. So `Combobox.Empty` renders
its children exactly when the List has zero mounted options, the results are not stale and
nothing is loading, and nothing otherwise. The consumer's Suspense fallback (`Status`) covers
the first load; `Empty` covers settled emptiness; stale old results cover everything in between.
No condition at the call site, and no "No results" flashing while a search is in flight.

The List carries `data-empty` under the same condition.

**Loading** is a fact the library learns from a `Combobox.Status` mounted inside the List. The
anatomy's `<Suspense fallback={<Combobox.Status>…</Combobox.Status>}>` sits inside the List
because the options it guards mount there, and React cannot tell the library a boundary is
showing its fallback; the Status can. A Status registers with the Root from a layout effect
(as Options do). While one is registered inside the List the results are *loading*: `Empty` and
`data-empty` stay off, the List is `aria-busy="true"`, nothing is announced (6.4), and the Status
renders with `role="none"`: a listbox may own only options and groups, so a `role="status"` live
region there fails the required-children rule, while a busy listbox is exempt from it and
carries the meaning itself (the count is announced on settle). A Status in the Popup, outside
the List, is a plain hint with `role="status"` and means nothing to the library. A fallback
that is not a Status (a plain `<div>Searching…</div>`) is invisible to the library and `Empty`
would show under it; the docs say to use `Status` for the fallback.

### 6.4 Announcements: `ariaNotify`

When the results settle (a commit in which `stale` went from `true` to `false`, or the mounted
option count changed while not stale), the Root calls `list.ariaNotify(announce(count, state))`
if `announce` is given and the method exists (Chrome 141, Firefox 150, Safari 27; Baseline
since September 2026). No live region: `ariaNotify` is what the platform now offers for exactly
this, and a live region inside a popover is unreliable when the popover mounts and unmounts.
Debounced by construction: a deferred render settles once per query. Nothing is announced while
stale, while loading, or for an unchanged count. The active option itself is announced by the
screen reader through `aria-activedescendant`.

Implementation rule: the announcement effect reads the option count **and the
loading count through refs** written by the registration layout effects, never through render
state. The Status and the Options register in the open commit's layout phase; the synchronous
re-render that registration causes flushes the open commit's passive effects first, so an effect
reading `loading` from state sees `false` with zero options and announces "No results" on every
open of an async combobox, the one thing this section promises away.

`announce` has a **default English message** (`"No results"`, `"1 result"`, `"N results"`;
user decision on question 6, overriding the recommendation of no default): accessibility works
out of the box, and a localised app passes its own function (`null` to announce nothing). This
is the library's first built-in UI string; conventions 11 records the rule it sets: built-in
strings are English defaults and are always overridable through a prop.

### 6.5 Active-option revalidation

After every commit the Root checks the active option against the registry: if `activeValue`
names an option that is no longer mounted, it becomes `null`. **Typing, Home, End, Left and
Right clear it as well** (APG, listbox-popup keys: printable characters, Home, End, Left and
Right "move visual focus to the textbox"): `aria-activedescendant` leaves the option
the moment the user edits, so a screen reader is not held on an option the text no longer
matches, and Enter never accepts an option the user has typed past. This is an urgent write
in a layout effect (it is virtual focus; see 2) and it never dispatches anything.
`aria-activedescendant` is never left pointing at a missing id.

**The default.** On, except in single mode with `allowCustomValue`:

| | Without `allowCustomValue` | With `allowCustomValue` |
| --- | --- | --- |
| Single | on: only an option can be the value | **off**: the typed text is the value ("ja" stays "ja"), so Enter, Tab and leaving the field agree |
| Multiple | on | on: a tag picker mostly picks known tags |

An explicit `autoHighlight` wins in every case. The default is computed on each render, so it follows `allowCustomValue`.
When the highlight turns off while the listbox is open, an option that typing (or the open) made active is no
longer active, and an Enter that waits (6.6) uses the text; an option the user went to stays active. When it turns
on, the option for the current text becomes active.

**What `autoHighlight` makes active.** Once per open and once per edit, when
the results are settled (not stale, not loading) and nothing is active:

| The text | Active |
| --- | --- |
| not blank (more than white space), and the last write to it was the user's edit | the first enabled option |
| the selection's own unedited label (6.2 rule 1; single mode) | the selected option, if it is mounted and enabled, scrolled into view. ArrowDown and ArrowUp from closed go to it too |
| anything else: blank (also after deleting everything, or a pick in multiple mode), or put there by the app (`defaultInputValue`, a controlled text that answers no write of the library, a write of the library) | none |

"Loading" is a `Status` mounted in the List (6.3). A List that keeps the options of an earlier text on screen
without one cannot be told from a settled one, and Enter would pick from the old options: such an app uses
`use(search(query))`, renders a `Status`, or sets `autoHighlight={false}`. When the app replaces a typed text,
the option highlighted for the typed one is no longer active. That includes an app that corrects the typed text in a
later render ("RU" to "ru" after 50 ms): a correction belongs in `onInputValueChange` (2.3). Known limit: after a
typed text that a controlled parent ignored without any re-render of the Root, the next text the app sets still counts as
typed (the write count of 2.3). An option made active by ArrowDown or ArrowUp from
closed does not wait: the user asked for it.

The principle: Enter picks only what the user searched for, or what is selected already. Opening
the listbox (a click, the Trigger, Alt+ArrowDown) with no value and no typed text makes nothing active, so Enter
chooses nothing. The selected option costs nothing: accepting it dispatches nothing (5.2). In multiple mode Enter
on a selected option would remove it, so an open makes none active there. With a deleted text, the selected
option stays inactive so that Enter with `allowCustomValue` commits `null`.

The library cannot see what "first" means: a disabled option is skipped, a "Create …" option rendered first wins
over the matches (render it last; it is then active when nothing matches), and a List that ignores the
query offers its first option for any text (such a tag picker with `allowCustomValue` needs `autoHighlight={false}`).

Leaving the field never picks the active option: Tab, a click elsewhere and a blur revert the text or
commit it (5.4), whatever is active.

With a screen reader, each keystroke clears `aria-activedescendant` and the settled results set it: the
first match is read after the typed character, beside the count of 6.4. This is what the APG's
automatic selection does.

**Accepted side effect.** The auto-highlight is armed once per open and once
per edit (typing re-arms it; Home, End, Left and Right clear the active option *without*
re-arming, and disarm one whose results are still on their way, so the caret keys really return visual
focus to the input), and it fires once when
the results for that edit settle. If the active option later unmounts for a reason other than an
input edit (the results change from outside: a live data source re-renders the list, a
`<Suspense>` boundary swaps content), the active option is cleared (never a dangling id) but
nothing is re-highlighted until the next open or edit. Re-arming on every unmount would make the
caret keys' clearing undone by any unrelated re-render, and auto-highlighting a list the user
did not ask for moves virtual focus under them; a list that changes on its own while the user
reads it is the rarer case. Accepted for v1; revisit if real result sources turn out to churn
while settled.

### 6.6 Enter waits for the results of the text

With `autoHighlight`, Enter means "the first match, else what Enter does with the text", so it is decided by
the options for the text it was pressed for, in both modes, with and without `allowCustomValue`.
Pressed on a typed text while the listbox is to be shown and the open, or the results, are still on their way
(6.2, with the highlight still armed, 6.5), it is prevented and kept. The commit that has the results picks the
first match; with none, `allowCustomValue` commits (5.3) or adds (15.9) the text, and without it nothing happens.
The `keydown` is `details.event`. Otherwise the speed of a render or a request would decide between "inter" and
"interpreter". What ends the wait before that:

| Event | With `allowCustomValue` | Without |
| --- | --- | --- |
| Another key (the next word, a shortcut, an IME key; not a modifier alone or the Enter's own repeat) | the text is committed or added, in `flushSync`, then the key does its work | the Enter is dropped |
| Focus leaving, or the listbox closing (a rejected open too) | the text is committed or added | the Enter is dropped |
| Escape | the Enter is taken back; the text stays | the same |
| The text changes by other means (a pick, `Clear`, a reset, a controlled parent) | the Enter is void | the same |

**A further Enter waits as well**, with the first: the two are one pick, and no form is submitted. If it committed the
text, "java", Enter, Enter would add a tag "java" when typed fast and pick Java when typed slowly. **The pointer moving over an
option does nothing during the wait**: the options shown may be older ones, and the Enter was for the first match. A
click still picks, which voids the Enter.

**Without the highlight there is nothing to wait for.** Enter on an edited text while the open is on its
way does at once what it does in the shown listbox: `allowCustomValue` commits the text and the open is cancelled
(single), or adds it and the listbox still opens (multiple); without it, nothing. It is prevented, so a fast user does not submit the form where a slow one would not.

End, Home, Left or Right before Enter disarm the highlight, so the text is decided at once. A slow request holds the
Enter too: it cannot be told from a slow render. Results that fail are results: nothing matches.

---

## 7. Focus, positioning, nesting

### 7.1 Focus never leaves the input

The APG editable combobox keeps DOM focus in the textbox and moves virtual focus with
`aria-activedescendant`. The library keeps that in three places: options are never focusable
(no `tabindex`); `pointerdown` on the Popup is `preventDefault()`ed (research: without it a
click on an option moves focus to `<body>` in every engine); the Trigger and Clear are
`tabindex="-1"`, prevent `pointerdown`, and focus the input in their click handlers so a
pointer user ends up where the keyboard works. Focus arriving in the input does not open the
listbox; focus leaving closes it (5.4).

**The List and the Popup are `tabindex="-1"`** (owned keys; #296). A scrolling element with no
focusable content is a Tab stop in Chromium and Firefox (WebKit makes none), and the options
are `aria-activedescendant` targets, not focusable: without it, Tab from the input landed on a
scrolling List or Popup, inside the popup, so the listbox stayed open, and the next Tab left
from an element whose `focusout` nothing heard, so it stayed open over the page. `-1` keeps both
out of the Tab order and makes them focusable by script, which is what axe's
`scrollable-region-focusable` asks of a scrollable region: the scroll may be on either. A
scroller of the consumer's own inside the Popup (a wrapper around the List) is theirs and can
still be a Tab stop; focus that reaches it, or any focusable content of the consumer's in the
Popup, is inside the combobox, and leaving it is focus leaving (5.4, the Popup's `focusout`).

Nested popover focus return (Popover 6.2) does not apply: focus is in the input before, during
and after. The Popup hook's `renderContent` is still used (the hook requires it). Its probe
does nothing for the library's own parts, which never hold focus inside the popup; it fires only
when focus is on content of the consumer's inside the Popup (the paragraph above) as a close
commit unmounts it, and focus then goes to the Input, as Popover 6.2 describes.

### 7.2 Positioning

The Popup renders, inline:

```css
position-area: self-block-end span-self-inline-end;
position-try-fallbacks: flip-block;
min-width: anchor-size(width);
```

The implicit anchor is the input (`showPopover({ source: input })`). Logical keywords, not the
`side` / `align` matrix of Popover and Menu: a listbox is always below (or, flipped, above) its
input, aligned to the input's inline-start edge. **The `self-*` group.**
A plain logical keyword (`block-end span-inline-end`) resolves against the containing
block of the top-layer popup, which is the root, so it would follow a `dir="rtl"` document and
not a `dir="rtl"` *container* (verified: Chromium 156 keeps the left edges aligned).
The `self-*` keywords resolve against the popup's **own** direction, inherited from its DOM
parent, so the container case works with no JS and no stale value (conventions 13.1). v1's
note that "Firefox lacks `span-self-inline-end`" was a grammar trap, not an engine gap: `block-end
span-self-inline-end` mixes keyword groups and is invalid everywhere; the valid spelling is
`self-block-end span-self-inline-end`, supported in Chrome 129+, Firefox 147+, Safari 26+. The
alternative the follow-up issue proposed (read the input's computed `direction` at open and emit
`span-left` / `span-right`) is rejected: it needs JS, is wrong before hydration, goes stale
when `dir` changes, and gains nothing in Firefox, whose bug is independent of the keywords:
**Firefox** misplaces any `position-area` popup along the inline axis when the popup's parent
box has a direction different from the root's (Mozilla 2019601, conventions 13.3); the listbox
in an RTL island is misplaced there, physical keywords would be too, and no workaround ships. A
consumer `style={{ positionArea }}` still wins per property. `min-width: anchor-size(width)`
makes the listbox at least as wide as the input in every engine (research: verified in Chromium
and Firefox, width = input width + border). A consumer who wants the listbox under, and as wide as, an
input-plus-trigger group does it in their stylesheet: `anchor-name` on the group and
`position-anchor` with that name on the Popup. The group becomes the Popup's default anchor,
and the library's `position-area` and `min-width: anchor-size(width)` follow it; nothing is
overridden and no inline `style` is needed, so the recipe is the same under a strict CSP
(conventions 12.1). Each combobox needs its own anchor name (with a shared one every Popup
anchors to the last group). Consumer `style` still wins per property.
No `data-side` / `data-align`: the Popup does not use the resolved-placement hook of
conventions 13.2 (a listbox has no arrow and no `side`); a `data-side` of `top` / `bottom` for
styling a flipped listbox's corners is a possible follow-up if a consumer asks.

The Popup should be rendered as a sibling right after the Input (or after the Trigger / Clear).
It need not be; `showPopover({ source })` links them by reference. But Safari 27.0 inserts a far
popover into the sequential focus order only when DOM-adjacent (Popover section 1), and that
matters for nothing here (nothing inside is focusable), so adjacency is a recommendation for
readers of the DOM, not a requirement.

### 7.3 Inside Dialog, Popover, Menu

The popup is an auto popover nested under the input's popover ancestor (research §6 and §7:
verified inside a modal `<dialog>` and inside an auto popover). Opening it keeps the outer open;
Escape closes only the listbox and the next Escape the outer, because the library does not
intercept Escape (5.4); an outside click closes the stack; a combobox *outside* an open auto
popover closes that popover when its listbox opens (unrelated auto popovers). No portal, ever
(inside a modal Dialog a portalled listbox would be inert).

Inside a `Menu.Popup` the combobox's input would be a non-item in a menu; not a supported
composition (Menu's `focusout` would close the menu when the input is clicked, and its typeahead
would eat keystrokes). Documented as unsupported.

**WebKit 302008** (`position-try-fallbacks` on a nested popover hangs or spins): the Popup's
`flip-block` fallback inside a Popover or Dialog is the exposure. Menu's and Select's rows under
the same bug passed on WebKit CI, so the default keeps the fallback; the browser suite carries a
dedicated WebKit row (12.2), and the consumer escape hatch is `style={{ positionTryFallbacks:
"none" }}`.

---

## 8. Keyboard

Per APG "Editable Combobox With List Autocomplete", automatic selection (manual without
`autoHighlight`, 6.5), except that leaving the field does not accept the option. Handled in the Input's
`onKeyDown`; keys not listed are the input's own (Backspace, Delete, selection keys). Events
with `ctrlKey` / `metaKey` are ignored; `altKey` is read for the two Alt combinations only.

Whether the listbox is open is judged against the popup's **`:popover-open`**, what the user
sees, not against `intended()` or committed state: right after Escape the popup is already
hidden, and Enter then must reach the form instead of being prevented, whether or not the
commit of the fact has landed (an Escape-then-Enter race found in the docs smoke). The corollary runs the other way
and is accepted: Enter during an open that has not committed yet submits a form while
`aria-expanded="true"` is already shown, unless the user edited the text (6.6), and never in multiple mode (15.6).

| Key | Listbox | Behaviour | `preventDefault` |
| --- | --- | --- | --- |
| Printable, Backspace, paste, cut, IME commit | any | the text changes (urgent); the listbox opens if closed (5.1); the active option is cleared, and the first match becomes active once the results settle (6.5) | no (the input's own editing) |
| ArrowDown | closed | open; after the open commit the selected option (6.5), else the first enabled one, is active | yes |
| ArrowDown | open | next enabled option; from the last: stays (or the first with `loop`); from none: the first | yes |
| ArrowUp | closed | open; the selected option (6.5), else the last enabled one, active | yes |
| ArrowUp | open | previous enabled option; from the first: stays (or the last with `loop`); from none: the last | yes |
| Alt+ArrowDown | closed | open; only the selected option is active (6.5) | yes |
| Alt+ArrowUp | open | accept the active option if any (5.2), else close | yes |
| Home / End / ArrowLeft / ArrowRight | any | the input's caret (APG); the active option is cleared (6.5); **not** first / last option | no |
| PageUp / PageDown | open | not handled in v1 (no virtualization) | no |
| Enter, a key repeat | any, not read-only | nothing, in both modes: a key held down picks or commits once, and does not submit the form after that. A read-only field submits on each repeat, as a native input does | yes |
| Enter | open, active option | accept (5.2) | yes |
| Enter | open, no active option | `allowCustomValue`: commit the text (5.3) and close; else nothing | yes |
| Enter | on its way with its results, or shown with results on their way; a typed text | waits (6.6); without `autoHighlight`, as open with no active option | yes |
| Enter | closed | `allowCustomValue`: commit the text if it changed (in `flushSync`, 5.3); the form may submit. Without it nothing is handled: a form submits when the text is the selection's or empty (the empty one clears the selection at the `submit` event), and is refused for a search text (11.1.1) | no |
| Escape | open | **platform**: the auto popover's close watcher closes it; focus stays in the input; a `"dismiss"` fact. The active option is forgotten; the text is kept | no (the platform cancels the close request itself) |
| Escape | an open requested but not shown yet (intended open, committed closed: the keystroke's own open still rendering, a slow `openChangeAction`) | **the listbox's**, as if it were shown: the coming open is cancelled by a close request (`openChangeAction(false)`, `"activate"`, the `keydown`: nothing was shown, so no dismissal), the text is kept, the key is consumed (`consumeEscape`), so an enclosing Dialog or Popover stays open; the next Escape follows the closed rows below | yes |
| Escape | closed, the text differs from the committed value's text | **revert** (conventions 15), one rule for both modes: the text is written back to the committed value's text (single: the optimistic selection's label, the committed custom value with `allowCustomValue`, `""` with no selection; multiple mode: `""`, the search text is cleared and the chips stay), urgently, through `onInputValueChange` with `reason: "dismiss"`; no value is dispatched and the selection stays. With `allowCustomValue` this is not what a blur would do (a blur commits the text): Escape undoes the edit, as in TextField. The key is consumed (`consumeEscape`), so an enclosing Dialog or Popover stays open and the next Escape closes it | yes |
| Escape | closed, the text is already the committed value's text | nothing; reaches an enclosing Dialog / Popover | no |
| Tab / Shift+Tab | open | focus moves on; `focusout` closes the listbox (5.4); the text reverts or, with `allowCustomValue`, commits. **Tab does not accept the active option** (question 5) | no |
| Space | any | a character (the input's own) | no |

Disabled options are skipped by ArrowDown / ArrowUp (APG: "disabled options are not focusable"
in a listbox), unlike Menu's focusable disabled items; they remain visible and `pointermove`
does not activate them.

Typeahead does not exist (the input *is* the typeahead).

---

## 9. ARIA summary

| Part | Attributes |
| --- | --- |
| Input | `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded` (shown: the listbox is in the top layer), `aria-controls` → List id while the List is mounted, absent while closed (conventions 1.1.1, #236), `aria-activedescendant` → the active Option id or absent, `autocomplete="off"`, `id` (the Label's `for`), `required` / `aria-describedby` pass through |
| Label | `for` → Input id, `id` |
| Trigger | `tabindex="-1"`, `popovertarget` after hydration and **no `aria-expanded`** on a `<button>` (a non-button `render` renders it from `shown`), `aria-controls` → List id while the List is mounted, absent while closed (conventions 1.1.1, #236: a `button` gets no collapsed-combobox exemption), `aria-label` from the consumer (dev warning without a name) |
| Clear | `tabindex="-1"`, `aria-label` from the consumer |
| Popup | `popover="auto"`, `id`; no role |
| List | `role="listbox"`, `id`, `aria-labelledby` → Label id while a `Label` is mounted (the Label registers with the Root; token-merged with the consumer's; never a dangling IDREF), otherwise the consumer's `aria-label` on the List names it (pass-through; dev warning when it has neither), `aria-busy="true"` while stale or loading; `aria-multiselectable="true"` in multiple mode (15.7), absent otherwise |
| Option | `role="option"`, `id`, `aria-selected` (optimistic; `"true"` on the selected option only, not on the active one: the APG distinguishes selected from focused, and `aria-activedescendant` conveys focus), `aria-disabled` |
| Group / GroupLabel | `role="group"` + `aria-labelledby` while a GroupLabel is mounted (conventions 1.1.1); the label has the `id` |
| Status | `role="status"` in the Popup; `role="none"` inside the List, where the busy listbox carries the meaning (6.3) |

`Element.ariaActiveDescendantElement` is not used: the attribute form serialises, works with
ids across a popover, and Safari 27.0 fixed the one known forwarding bug for it (research).
Chromium's accessibility tree for this markup (research §6): `combobox autocomplete=list
hasPopup=listbox expanded activedescendant controls`; the active option is reported as
focused. Screen-reader pass (NVDA, JAWS, VoiceOver) in the example app before leaving
"proposed": option navigation announced from `aria-activedescendant`, result counts from
`ariaNotify`, the selected state, nested in a Dialog.

Development warnings: an Option outside a List; a List outside a Popup; a part outside a Root
(throws, as every component); two Options with one value; `value` / `defaultValue` set with no
text prop (2.2); `open` without `openChangeAction`, and an `onOpenChange` (conventions 3.9.13; a promise returned from `onInputValueChange`
does not warn, conventions 2.1); a Trigger with
no accessible name; a List with no `Label` and no `aria-label`; a `render` element of the wrong
kind (section 1); `transition` toggled between `undefined` and a value (conventions 5.1).

---

## 10. Async walkthroughs

Notation: `T` = input text (urgent), `Q` = deferred query, `V` = committed value, `O` =
optimistic value, `A` = active value, `P` = Root pending. Uncontrolled, `defaultValue={null}`,
`defaultInputValue=""`, async search under a Suspense boundary inside the List.

1. **Type "j", results load.** `input` event → `T="j"` (urgent), `onInputValueChange("j",
   { reason: "activate" })`, `requestOpen` (transition). Sync flush: the input shows "j",
   `data-open`, `data-pending` (`aria-expanded` flips to `"true"` with the `toggle` of `showPopover()`). Open commit: children mount, the
   boundary mounts and shows `Status` ("Searching…") at once (a new boundary shows its
   fallback); the Status registers in the layout phase: the List is `aria-busy`, `Empty` is
   hidden, and the announcement effect of this commit stays silent because it reads the loading
   count through the ref (6.4); apply effect `showPopover({ source: input })`; focus still in
   the input; `P=false`. The open commit already rendered `Q="j"` (the deferred value catches up in the
   same render when there is nothing on screen to keep).
   Results resolve → options mount; `Empty` stays hidden (count > 0); `ariaNotify("3
   countries")`.
2. **Type "a" while "j" results are shown.** `T="ja"` at once; `Q="j"` → `data-stale` and
   `aria-busy` on the List, old options stay; the deferred render suspends on `search("ja")`;
   when it resolves, the new options commit, `Q="ja"`, stale off, `ariaNotify("2 countries")`;
   `A` was `"jp"`, is `null` from the keystroke (6.5), and is `"jp"` again with the new results.
3. **ArrowDown, Enter with a slow `valueChangeAction`.** `A="jp"` (the highlight) then `A="jm"`
   (urgent; `aria-activedescendant`, `data-active`). Enter → `T="Jamaica"` (urgent, from the
   option's `label`; the text is now the selection's label, so the search is `""`), dispatch
   `"jm"`: `O="jm"`, `data-selected` and `aria-selected` on Jamaica, `data-pending` on the
   Input, hidden input `value="jm"`; `requestClose` in the same event: `openChangeAction(false)`
   (none, uncontrolled) → the urgent path: the Input loses `data-open` in the event's commit,
   and the deferred commit hides the popup (with `transition`: its box is captured as `old`,
   types `fsui-combobox-close` and the instance type). `await save("jm")` goes on with the
   listbox closed and `P=true`. Resolves → `V="jm"`, `P=false`. Focus never moved.
4. **Same, the save rejects.** The error is reported (conventions 2.4), unless the action called
   `details.reject()`; `O` reverts to `null`; the library writes `T=""` (the previous committed
   value's text; `reason: "dismiss"`); the listbox is closed and stays closed. The rollback
   write ran after `await undefined`, outside the transition (2.2). A controlled "update on
   success" parent that does not adopt: the same revert without the error (5.5).
5. **Click an option with the mouse.** `pointerdown` on the Popup prevented → no blur;
   `pointermove` had made the option active; `click` → as 3 with the `click` event in
   `details`.
6. **Type while a save is pending.** As 3, before `save` resolves, type "x": `T="Jamaicax"`
   at once (urgent; an edit, so the search is the text again); `A=null`; the open dispatch is
   on the urgent path (conventions 2.3) and the listbox opens with the keystroke, showing the
   results for "Jamaicax" from a deferred render that the save does not hold. When `save`
   resolves the value commits and `data-selected` is on Jamaica; nothing closes. With a
   controlled `open` or an `openChangeAction` the open is on the event path and also shows at
   once, unless `openChangeAction` returns a promise, which it waits for.
7. **Escape, then Tab.** Escape → the close watcher hides the popup, and its closing
   `beforetoggle` → `openChangeAction(false, { kind: "fact", reason: "dismiss" })`; focus stays in the input; `A=null`; `T` unchanged
   ("Jamaicax"). Tab → `focusout` with `relatedTarget` the next field → the popup is already
   hidden; without `allowCustomValue` the text reverts to the committed value's label
   ("Jamaica"); with it, `valueChangeAction("Jamaicax", { custom: true })` is dispatched with
   the `focusout` event.
8. **Clear.** Click → `pointerdown` prevented, the input keeps focus; `T=""`;
   `valueChangeAction(null)`; the Input gains `data-empty`; hidden input `value=""`.
9. **Overlap: accept A, open the listbox again, accept B before A settles.** `O="a"` then
   `O="b"`; `data-pending` on the Input throughout, and on B while the listbox is open; each
   accept closed the listbox in its own event. `T` is B's label after the second accept. A's
   resolution is superseded. A superseded rejection (A's) is reported and changes nothing: B's
   outcome is unaffected (conventions 2.4).
10. **Form reset.** `<form>` with `name="country"`, `V="jm"`, `T="Jamaica"`. `form.reset()`:
    the `reset` event fires before the reset algorithm, and the library writes the text mirror
    (`defaultInputValue`, `""`) into the visible input's `defaultValue` attribute right there
    (11.1); the algorithm then restores the visible input to it and leaves the hidden input
    alone (a hidden input has no reset behaviour); the microtask listener dispatches
    `valueChangeAction(null, { reason: "platform", event })` with the reset target computed in
    JS (uncontrolled: the latest `defaultValue ?? null`; controlled: the mount-time `value`) and
    writes `T` from the DOM with `"platform"`; the hidden input follows the optimistic value as
    always. React's automatic reset after a successful `<form action>` arrives the same way.
11. **Typed before hydration.** Server HTML: the plain input. The user types "jap" and nothing
    opens. Hydration: react-dom keeps the DOM value of a text input it hydrates and fires no
    `onChange`; the Root's mount layout effect reads `input.value !== defaultInputValue` → `T
    ="jap"`, `onInputValueChange("jap", { reason: "platform", event: undefined })`. The
    listbox does not open by itself (no user gesture after hydration); the next keystroke or
    ArrowDown opens it with results for "jap". `Q` catches up on the first render after mount.
12. **Controlled `value` changes from outside (a "Use my location" button).** The parent sets
    `value="fr"` and `inputValue="France"` together (both props); the library writes nothing
    itself (2.2); `data-selected` follows `O` once the transition commits. A parent that sets
    only `value` gets the dev warning of 2.2 at mount only; later it is the parent's
    responsibility, documented.
13. **`autoHighlight` with a fast local filter.** Each keystroke: `A=null` (typing clears the
    highlight, 6.5), `T` and `Q` update (a synchronous filter never suspends, so `Q` catches up
    in the deferred render of the same frame); the layout effect of the settled commit activates
    the first option; Enter accepts it. With a slow search, Enter between the keystroke and the
    settled commit waits for it (6.6): the first option of the stale list is never active. Typing a letter that matches nothing:
    `A=null`, `Empty` shows.
14. **Clear while open.** The listbox is open; the user clicks Clear. `pointerdown` prevented
    (focus stays); the press is outside the popup, so the browser light-dismisses the listbox
    (its closing `beforetoggle` → `openChangeAction(false, { kind: "fact", reason: "dismiss" })`); `click` → `T=""`,
    `valueChangeAction(null)`; the listbox is not re-opened (3.3). The Trigger, by contrast, is
    never light-dismissed by its own press (it is an invoker of the popup, 3.3): its click closes
    through `requestClose` and the listbox stays shown until the action settles (walkthrough 17).
15. **Escape, then Enter at once (single-field search form, `allowCustomValue`).** Escape → the
    close watcher hides the popup and the fact is told; its `toggle` is queued. Enter before
    it runs: the key handler sees `:popover-open` false (section 8), commits the text in
    `flushSync` and lets the form submit with it.
16. **A synchronously throwing `valueChangeAction`.** A plain function validates and throws. The
    wrapper's `catch` runs inside the `startTransition` callback; it yields (`await undefined`),
    then writes the rollback text (urgent, outside the transition: a controlled
    `onInputValueChange` parent's `setText` stays an urgent update) and rethrows to the hook,
    which reports the error (2.2).

17. **Trigger click while open, slow close.** The listbox is open, `openChangeAction(false)`
    takes 300 ms. `pointerdown` / `mousedown` prevented (focus stays in the input); the Trigger
    carries `popovertarget` → the press is not a light dismiss, nothing hides at `pointerup`;
    `click` → `preventDefault()` (no command), `requestClose(click, "activate")`,
    `data-pending` and no `data-open` on the Trigger (exposed as expanded while shown), the
    listbox still shown with its options. 300 ms later the close commits: `hidePopover()` in the apply effect, the
    `<ViewTransition>` exit if set. A controlled parent that leaves `open={true}` instead: the
    optimistic `false` snaps back, the apply effect finds the popup shown and does nothing, no
    flicker.

---

## 11. Form, server rendering, styling

### 11.1 Form participation

- `name` on Root → `<input type="hidden" name value={optimistic ?? ""}>` as the Root's single
  element, rendered before the children. `form` passes through to it. **No `defaultValue`
  mirror**: a hidden input is in the value mode "default" (its `.value` *is* the `value`
  attribute, which React keeps equal to the optimistic value) and the reset algorithm does not
  touch it, so the reset target is **computed in JS** (uncontrolled: the latest `defaultValue ??
  null`; controlled: the mount-time `value`, conventions 3.8 rule 6) and dispatched by the
  `reset` listener; the hidden input then follows the settled value as always.
- The visible input's `defaultValue` attribute is mirrored from `defaultInputValue`
  (uncontrolled) or the mount-time `inputValue` (controlled) **synchronously in the `reset`
  event**, before the reset algorithm runs (`useFormReset`'s third argument, `onResetEvent`):
  react-dom syncs a text input's `defaultValue` attribute to its value after every keystroke, so
  a mirror written in a layout effect does not survive. The algorithm then restores the text
  the browser way. `onReset` dispatches the **computed** text target, never the input's
  `.value` (conventions 3.8 rule 6: a controlled value input's dispatch is never a DOM read).
- `required` is the Input's native attribute, and it is about the selection: empty text is
  `valueMissing`, with the browser's localised message on submit and `:user-invalid` after
  interaction; a text that is not a selection never satisfies it (11.1.1).
- `useFormStatus` is not folded into `pending` (conventions 2.7).
- `disabled` on Root (its own prop or the Field's) disables the Input **and the hidden
  input**: a disabled Combobox is not submitted, the HTML rule for every control (conventions
  3.6). A disabled hidden input is still form-associated, so the reset listener and the Field
  registration are unaffected. Never disabled while pending.
- **`readOnly`** on Root (its own prop or the Field's) (conventions 3.6.1): the Input renders native
  `readonly` (no `aria-readonly` next to it), so it stays in the Tab order with its text
  selectable, and the platform bars it from constraint validation. **The popup never opens**:
  ArrowDown / ArrowUp, Alt+ArrowDown, a click on the Input and the Trigger request nothing,
  and `aria-expanded` stays `"false"`. **When the prop turns on** (or the Root mounts
  read-only and open) the Root makes a close request with `"dismiss"`: an uncontrolled popup
  closes, a controlled `open` parent decides; and text the user edited goes back to the
  committed value's text (single: the selection's label, with `allowCustomValue` a committed
  custom value's own text; multiple mode: the search is cleared) through `onInputValueChange`
  with `"dismiss"`, as TextField and NumberField drop their draft. Focus leaving while
  read-only reverts it again (a controlled parent may have refused). `Trigger`, `Clear` and
  every `ChipRemove` are natively disabled (`data-disabled`). **Keys while read-only**: the
  Input handles only ArrowLeft, ArrowRight, Home and End (the caret, and in multiple mode the
  move into the chips) and the closing keys: Escape takes its usual path (a shown listbox is
  the platform's close watcher, an open on its way is cancelled, conventions 15), and
  Alt+ArrowUp with the listbox shown makes a close request and accepts nothing. Every other
  key is the platform's, unhandled and not prevented: Enter submits a form, a printable key
  does nothing (native `readonly`). On a chip the arrows, Home and End still move focus;
  Backspace and Delete do nothing at all. Neither `valueChangeAction` nor
  `onInputValueChange` is called for user interaction, and `allowCustomValue` commits
  nothing. The hidden inputs are **not** disabled: the selection is submitted. `readOnly` is
  in the state of the Root and of every part that has `disabled`, as `data-readonly`.

### 11.1.1 What the form posts while the user types

**The form posts what the field shows, or is refused** (`field-form.md` 7.6). The Input's text is
where a single Combobox shows its value, so while the user types it is one of four things:

| The text | Hidden input | The form |
| --- | --- | --- |
| the selection's (its label; the unedited text of a refreshed label, 2.3) | the selection | posts it |
| empty | `""` | posts `""`; refused by `required`, natively |
| anything else, with `allowCustomValue` | the text | posts the text: it is the value (the Autocomplete shape) |
| anything else, without it: **a search** | the selection, unchanged | **refused** |

- **The hidden input follows the text at every `input` event**, written in a listener on the
  Input itself, before any listener of the form, so a `requestSubmit()` in that event finds it
  right. Nothing is requested by it: `valueChangeAction` runs at the commit, as before. After
  every commit of React it is written again, for a pick, a revert, a rollback, a controlled change.
  A `submit` or `invalid` in that same event comes before React's `onChange`: the Root takes the
  typed text there, or the commit it causes would write the old text over the keystroke.
- **A submission is a commit** (7.6): at the form's `submit` event, free text (`allowCustomValue`)
  is committed as at Enter, and an emptied input dispatches `null` (5.3). The text is left as
  typed. A search text has no commit: its submission was refused.
- **A search is refused by a constraint of the Combobox's own**: no native constraint says "this
  text is not an option". Inside a Field it is `ownMessage` with `isUnfinished` (`field-form.md`
  7.1): the form is blocked and **no error shows while the user searches**; after a refused
  submission (the Input's `invalid` event) the error shows, until the next edit, a pick, or a
  revert (Escape, focus leaving). A revert by the blur of a press takes it away after the release
  (`field-form.md` 2.4.1), so a press on a submit button below the Field is not lost. `validate` is
  not run for it, and in the `validity` that the Field hands out it is `badInput` alone. Outside a Field the Combobox writes the message into the
  Input's custom validity, so the browser reports it in its bubble at the attempt, on the Input,
  where the focus is.
- **The message is the browser's**, in its language: the one it gives an empty required
  `<select>`, read from an element the library creates for it (`"Please select an item in the
  list."` in Chromium and Firefox; WebKit has one too). Where a browser gives none, the text is `"Select an option
  from the list."`. A Field replaces it through the function form of `Field.Error`'s `children`
  (`validity.badInput`).
- **Not refused**: a read-only or disabled Combobox (the platform bars both from validation), and
  a press on a submit button: the blur reverts the text first (2.2), so the screen shows the
  selection that is posted.
- **With no selection, only the empty text is the selection's.** A controlled parent can set `value` to `null` and leave the
  label in an uncontrolled text; that text is then free text or a search, as if it had been typed.
- **Without a `name`** nothing is posted, so a search refuses nothing, unless the Input is `required` or the Combobox is in
  a Field: then somebody asks for its value. **The limit**: an app that gives no `name` and saves its own `value` state at
  `onSubmit` is not protected from a search; the library cannot tell it from a filter inside a form. A `name`, a Field or
  `required` turns the refusal on.
- **With `noValidate` or `formnovalidate`** the browser checks nothing, so a submission during a search posts the selection
  that is not on screen. The app has asked for it; the page says so.
- **A script's `checkValidity()` is no refused submission** (`field-form.md` 2.5): no error shows for it.
- **Outside a Field, a message that the app wrote** with `setCustomValidity` on the Input stays, and refuses the form in place
  of the Combobox's.
- **Enter in a closed listbox** needs no rule of its own: the key's default runs and meets the
  same constraint.

**Multiple mode** (15.8): the chips show the value, and the text is visibly not one. Without
`allowCustomValue` the chips are posted and the search is posted nowhere. With it, the text would
be a value when focus leaves (15.9), so it is posted as one more value (a hidden input of its own,
after the others, following every `input` event, while the text is not empty and not a value
already); it becomes a chip at the blur or Enter, **not at a submission**: an autosave at every key
would add `z`, `zz` and `zzy`. `required` with no value is not met by a search: that text is
refused as in single mode.

**A form that saves itself on every `input` event** (`onInput` calling `requestSubmit()`) gets a
refused submission, and then the error, at every key of a search. Save from `valueChangeAction`
(the pick is the change), or from the form's `change` event. The docs say so on the Combobox page.

**A `name` on the Input** still posts the raw text next to the Root's value (11.2): the way to
receive the search text itself.

### 11.2 Server rendering and before hydration

Every part file is `"use client"` (context, hooks, DOM listeners); Server Components may render
every part and pass Server Functions to `valueChangeAction` and `openChangeAction`
(`onInputValueChange` too, but an urgent handler that is a network call makes no sense and
is documented against). What the server HTML contains: the hidden input with the default value,
the Label, the Input with `defaultInputValue` as its `value`, the Trigger and Clear (inert until
hydration: the Trigger's `popovertarget` is written after hydration, 3.3, so a
pre-hydration click on it opens nothing), the empty `<div popover>`. Before hydration the user can type, and the text is
adopted at mount (walkthrough 11); nothing opens, nothing is selectable. A form submitted before
hydration posts the default selection (and, with a `name` on the Input, the raw text), whatever
was typed: nothing can refuse it yet, also with `allowCustomValue`. From the mount on, the adopted
text is under 11.1.1: the hidden input follows it, and a search blocks the form without an error. This is
progressive enhancement, not a JS-free mode, as Menu (conventions 7.3).

### 11.3 Styling

```css
.listbox { margin: 0; inset: auto; max-block-size: 20rem; overflow: auto; padding: 4px; border: 0; border-radius: 8px; box-shadow: 0 8px 32px rgb(0 0 0 / .2); }
.listbox[data-stale] [role="listbox"] { opacity: .6; }           /* old results while a search runs */
.listbox [role="option"] { padding: 6px 10px; border-radius: 4px; }
.listbox [role="option"][data-active] { background: var(--accent-weak); }   /* virtual focus */
.listbox [role="option"][data-selected]::after { content: "✓"; margin-inline-start: auto; }
.listbox [role="option"][data-pending] { cursor: progress; }
.listbox [role="option"][aria-disabled="true"] { opacity: .4; }
.combobox-input[data-pending] { background-image: var(--spinner); }
.combobox-input:user-invalid { border-color: var(--danger); }
/* Hide Clear while there is nothing to clear: */
.combobox:has(input:placeholder-shown) .combobox-clear { display: none; }

/* Enter / exit (CSS, both for library opens and dismissals): as Popover 10.1. */
.listbox { opacity: 0; translate: 0 -4px; transition: opacity 120ms, translate 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete; }
.listbox:popover-open { opacity: 1; translate: 0 0; }
@starting-style { .listbox:popover-open { opacity: 0; translate: 0 -4px; } }
/* With `transition` on the Popup no extra rule: the library cuts this transition around its own show / hide during a view transition (11.4). */
@media (prefers-reduced-motion: reduce) { .listbox { transition: none; } }
```

Hover styling of options is `:hover`, but since `pointermove` makes the hovered option active,
styling `[data-active]` alone keeps keyboard and pointer in one visual state (Menu 9).

### 11.4 ViewTransition

`transition` on `Combobox.Popup` wraps the `<div popover>` itself (conventions 5.1 top-layer
rule). Library-driven opens (typing, arrows, Trigger) and closes (accepted option, Trigger,
controlled) animate in every engine (the Trigger's close included: it is an invoker of the
popup, so its press is not a light dismiss, 3.3). Three things specific to this component:

- **Deferred results renders and the string.** React makes an update from `useDeferredValue`
  eligible for a view transition. `transition="pop"` is keyed on the Root's instance type,
  which only its open and close dispatches add (conventions 5.1, "The string is a type map",
  #242), so it animates the open and the close and nothing
  while the user types. This matters most here: react-dom can lose a character typed in the
  frame in which a view transition starts (conventions 5.1, "Input during a view transition").
  A hand-written map must end with `default: "none"` for the same reason, and must not be
  keyed on `fsui-combobox`, which every value dispatch carries. A consumer who wants result
  changes to cross-fade wraps the list's content in their own `<ViewTransition>` and accepts
  the cost.
- The open commit is a mount of the popup's children under the always-mounted popover element
  (shielded, no page cross-fade) and `showPopover()` in its layout effect (the box as `new`).
- Types: every value dispatch adds `fsui-combobox` and `fsui-combobox-select`; the open and
  close dispatches add `fsui-combobox-open` / `fsui-combobox-close`. A pick makes two
  dispatches in one event (5.2), and React queues types per root, so both dispatches' types
  (`fsui-combobox-select`, `fsui-combobox-close`, the instance type) are on the first eligible
  commit, the close's. That is the one view transition of a pick with a string `transition`:
  the Popup's string is live only in the render that changes `open` (conventions 5.1, "The
  string is live for one commit"), so the commit that ends the value's action, which carries
  the same types again, starts none.
- **The CSS exit of 11.3 is cut by the library while a view transition runs** (Popover 10.2,
  Dialog 10.3, conventions 5.1). The library-driven closes (an accepted option, the
  Trigger, a controlled close) hide the listbox with `hidePopover()` in the layout effect of a
  transition commit, the same path as Popover's; with the `display` / `overlay` transition on the
  popup Chromium would keep the closing box rendered through its fade, so the close's view
  transition would capture it as a live `::view-transition-new(…)` next to the `old` image (a
  double image). `usePopoverPopup` cuts the popup's CSS
  transition around that call and around the open; no consumer rule is needed. The hide on focus leaving the
  input and the popup (5.4) is a dismissal and keeps its CSS fade.

---

## 12. Test plan

Moved to `design/CHANGELOG.md` (part "combobox.md"). Not part of the contract: the code and the tests are the reference.

## 13. Not in v1

- **More for multiple mode** (section 15): splitting typed or pasted text at a delimiter into
  several values, a maximum number of values, reordering chips (drag or keys), a `disabled`
  chip that cannot be removed, a "+3 more" overflow part. Later, each on a consumer case.
- **Inline autocompletion** (`aria-autocomplete="both"` / `"inline"`: the input completes the
  active option's text with the completion selected). Needs caret manipulation the library
  would own; Base UI's `mode: "both" | "inline"`. Later.
- **Virtualization** and PageUp / PageDown.
- **A built-in filter / `items`** (6.1); a `matches()` helper export is the most that fits.
- **`Combobox.Input` inside the Popup** (the "searchable select" where a button is the anchor
  and the input lives in the popup): a different focus model (focus moves into the popup).
  Could be a Select-like variant later.
- **`Separator`** (not in a listbox's content model).
- **Container-level `dir="rtl"` in Firefox** (7.2): the `self-*` keywords follow a direction
  island in Chromium and WebKit; Firefox misplaces the listbox there (Mozilla 2019601).
- **`loading` in `state` / `data-loading`**: the library knows the loading state (6.3) but
  exposes it only as `aria-busy` on the List (style with `[aria-busy="true"]`) until a consumer
  asks for more.
- **Controlled `activeValue`**, `onHighlightChange`-style exposure: the active option is
  observable through `data-active` and `state.activeValue`; a prop to set it is not needed
  until a consumer asks.
- **The Open UI customizable combobox** (`<input list>` + `<datalist>` with `appearance:
  base`, `beforefilter`): Chromium `experimental` only, no other-vendor signals. When it ships,
  it could become an `experimental_` rendering of the same parts; the vocabulary here (author
  filtering, active option) is compatible on purpose.

---

## 14. Implementation notes

Moved to `design/CHANGELOG.md` (part "combobox.md"). Not part of the contract: the code and the tests are the reference.
***

## 15. Multiple selection (`selectionMode="multiple"`)

Status: **decided** (#164; the user accepted the six recommendations on 2026-11-26, recorded in
`design/CHANGELOG.md`), implemented. `Combobox.Root selectionMode="multiple"` turns the selection into
a list of values shown as chips. Everything in sections 1 to 11 holds unless this section says
otherwise: the text stays one urgent string, results are still the consumer's render for the
deferred `query`, the active option is still virtual focus, the popup is the same popover.
What changes is what a pick means. In single mode the text *is* the selection's label and a
pick ends the interaction; in multiple mode the text is only a **search**, the selection lives
in the chips, and a pick is one change to a set, after which the user goes on picking.

Prior art: Base UI (`multiple`, `Chips` / `Chip` / `ChipRemove`; a pick clears the text;
Left Arrow from the start of the input focuses the chips, Backspace or Delete removes one),
React Aria (`selectionMode="multiple"`; the selection is rendered by the consumer as a
`TagGroup`, a grid with its own Tab stop), Ark UI (`multiple` forces `selectionBehavior:
"clear"`; chips are the consumer's, or a `TagsInput`), Headless UI (`multiple`, the popup stays
open). The WAI-ARIA APG has no multi-select combobox and no chip pattern; the pieces used here
are its listbox rules (`aria-multiselectable`, `aria-selected` on every option) and, for the
chips, what the token fields above agree on.

### 15.1 Anatomy

```tsx
<Combobox.Root selectionMode="multiple" name="countries" defaultValue={["jp"]} valueChangeAction={saveCountries}>
  <Combobox.Label>Countries</Combobox.Label>
  <div className="field">                       {/* the consumer's box around chips and input */}
    <Combobox.Chips className="chips">
      {({ value }) => value.map((code) => (
        <Combobox.Chip key={code} value={code} className="chip">
          {({ label }) => (
            <>
              {label ?? countryNames[code]}
              <Combobox.ChipRemove aria-label={`Remove ${label ?? countryNames[code]}`} />
            </>
          )}
        </Combobox.Chip>
      ))}
    </Combobox.Chips>
    <Combobox.Input placeholder="Add a country" required />
  </div>
  <Combobox.Popup>
    <Combobox.List>{({ query }) => /* Options, as in single mode */}</Combobox.List>
    <Combobox.Empty>No country matches.</Combobox.Empty>
  </Combobox.Popup>
</Combobox.Root>
```

Rendered HTML (closed, the value is `["jp", "fr"]`, no text):

```html
<input type="hidden" name="countries" value="jp" />
<input type="hidden" name="countries" value="fr" />
<label for="_r_1_-input" id="_r_1_-label">Countries</label>
<div class="field">
  <div role="list" aria-labelledby="_r_1_-label" class="chips">
    <div role="listitem" tabindex="-1" class="chip">
      Japan <button type="button" tabindex="-1" aria-label="Remove Japan"></button>
    </div>
    <div role="listitem" tabindex="-1" class="chip">
      France <button type="button" tabindex="-1" aria-label="Remove France"></button>
    </div>
  </div>
  <input
    id="_r_1_-input"
    type="text"
    role="combobox"
    autocomplete="off"
    aria-required="true"
    aria-autocomplete="list"
    aria-expanded="false"
    value=""
  />
</div>
<div id="_r_1_-popup" popover="auto" style="…">
  <!-- children render while open: then the List is
       <div id="_r_1_-list" role="listbox" aria-multiselectable="true" aria-labelledby="_r_1_-label">
       and the input gets aria-controls="_r_1_-list" (conventions 1.1.1) -->
</div>
```

| Part | Element | Role | Renders from | Notes |
| --- | --- | --- | --- | --- |
| `Chips` | `div` | `list` while there is at least one value, none while empty | optimistic value | The container of the chips, **not** of the Input (a list may own only list items). `aria-labelledby` → the Label while one is mounted and the list is not empty (token-merged, as the List; a role-less `div` may not be named), `onFocus` / `onBlur` owned (the leave rule of 15.6), `data-empty`, `data-pending`, `data-disabled`. Function `children` receive `{ value }`. Always rendered. |
| `Chip` | `div` | `listitem` | optimistic value, committed value (for `pending`) | `value` required; `label` optional. `tabindex="-1"`: focusable by the keys of 15.6, never a Tab stop. `data-pending`, `data-disabled`. |
| `ChipRemove` | `button` | button | | Inside a `Chip`. `type="button"`, `tabindex="-1"`, `pointerdown` and `mousedown` prevented (the input keeps focus, as `Clear`); click removes the chip's value and focuses the input. Needs an accessible name from the consumer (dev warning without one). `data-pending`, `data-disabled`. |
| `Root` | one `input[type=hidden]` **per value** when `name` is given | | optimistic value | 15.8. The one place a part renders more than one element (conventions 1.1). |

Why this shape:

- **`Chips` does not wrap the Input.** Base UI's `Chips` is the whole field box. Here it is the
  list of selected items, so that a screen reader can say "Countries, list, 2 items", and a
  list cannot own a textbox. The box around both is the consumer's element. The listbox still
  anchors to the Input (`showPopover({ source: input })`); to make it as wide as the box, the
  consumer names the box as the anchor, the recipe of 7.2, in CSS:
  `.field { anchor-name: --field }` and `.field .popup { position-anchor: --field }`; the
  library's `min-width: anchor-size(width)` then measures the box.
- **A chip is rendered by the consumer, from the value.** The library filters nothing and
  derives no label from a value (2.2), so it cannot render the chips itself: `Chips` hands
  over the optimistic `value` and the consumer maps it. What the library does know is the text
  of every option it has seen: `Chip`'s state carries `label`, the label cache's entry for the
  value (2.3; written at the pick, before the render that shows the chip), or `undefined` for
  a value no Option was ever mounted for (a preselected value before the popup first opens).
  With no `children` a Chip renders `label ?? value`. This is what makes an async search
  usable without the consumer keeping its own map of picked items. `label` is the last text an
  Option showed for the value (2.3): after the names change (a language switch) it is the old
  name until an Option for the value mounts again, and a mounted Chip then re-renders with the
  new one. A consumer that has the names renders them (`countryNames[code] ?? label`); one
  that has only the search results remounts the Root with `key={locale}`.
- **`ChipRemove` is optional.** Every chip can be removed without it (15.6), and the selected
  option in the listbox can be toggled off.
- **No `Value` part.** A single-line summary ("3 countries") is `children(state)` on the Root.

### 15.2 Props and types

The Root's props are a union discriminated on `selectionMode` (conventions 3.1): `"single"`,
the default, or `"multiple"`. Single selection is the variant without the prop. The mode is
**fixed at mount** (the state hook is built with or without a reducer; a later change warns in
development and is ignored).

**`multiple`, deprecated** (conventions 3.1). The boolean this prop replaced stays through the
beta as an alias: the mode is `selectionMode ?? (multiple ? "multiple" : "single")`, read once at
mount. It stays in the types, marked `@deprecated`: the union has a third member, the multiple
variant with `multiple: true` required and `selectionMode?: "multiple"` optional (not exported
under a name of its own), so `<Combobox.Root multiple>` still compiles and narrows `value` to
an array. `multiple` together with `selectionMode="single"` is a type error, and at runtime
`selectionMode` wins. A Root that
receives `multiple` (any value, `false` included) logs one development warning:
`Combobox.Root: "multiple" is deprecated. Use selectionMode="multiple".`

```ts
/** Details of `valueChangeAction` in multiple mode. */
export interface ComboboxMultipleValueChangeDetails<V extends string = string> extends ActionDetails {
  /** The control would be valid holding this value (conventions 2.2, field-form.md 7.5). */
  readonly valid: boolean;
  /**
   * "activate": the user toggled an option (Enter, click), added free text (`allowCustomValue`),
   * removed a chip (Backspace or Delete: the `keydown`; `ChipRemove`: the `click`) or pressed Clear.
   * "platform": a form reset (`details.event` is the `reset` event).
   */
  readonly reason: ChangeReason;
  /** Values this dispatch added, in the order they join the value. */
  readonly added: readonly V[];
  /** Values this dispatch removed, in value order. */
  readonly removed: readonly V[];
  /** `true` when `added` is free text committed under `allowCustomValue`. */
  readonly custom: boolean;
}

/** As `ComboboxRootState`, with the selection as a list. */
export interface ComboboxMultipleRootState<V extends string = string> extends Omit<ComboboxRootState<V>, "value"> {
  /** Optimistic selection, in pick order. Content rendered from it must not suspend. */
  readonly value: readonly V[];
}

export interface ComboboxRootBaseProps { /* every prop of 3.1 except the five below */ }

export interface ComboboxRootSingleProps<V extends string = string> extends ComboboxRootBaseProps {
  /** One value. The default. */
  selectionMode?: "single";
  /** @deprecated Use `selectionMode`. */
  multiple?: false;
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V | null, ComboboxValueChangeDetails>;
  announce?: (count: number, state: ComboboxRootState) => string | null;
  children?: StateValue<ReactNode, ComboboxRootState>;
}

export interface ComboboxRootMultipleProps<V extends string = string> extends ComboboxRootBaseProps {
  /** The selection is a list of values, shown as chips. */
  selectionMode: "multiple";
  /** @deprecated Use `selectionMode="multiple"`. */
  multiple?: true;
  /** Controlled selection. `[]`: nothing selected. `undefined`: uncontrolled. The order is the chip order; duplicates are ignored. */
  value?: readonly V[];
  /** Initial selection in uncontrolled mode. Default `[]`. Also the form-reset target (latest value). */
  defaultValue?: readonly V[];
  /**
   * Runs inside the Root's transition for every change of the selection. `next` is the whole
   * intended selection as a fresh array; `details.added` / `details.removed` say what this
   * dispatch changed. Awaited; a rejection rolls this change back (the chip, `data-selected`)
   * and nothing else. May be a Server Function. Persist the diff, not `next` (15.4).
   */
  valueChangeAction?: ChangeAction<InferredValue<V>[], ComboboxMultipleValueChangeDetails<InferredValue<V>>>;
  /**
   * The message `ariaNotify()` announces on the Input when chips are removed outside the
   * listbox (Backspace, Delete, `ChipRemove`, Clear), from the removed chips' labels.
   * Default (English): the labels joined with `", "`, then `" removed"`. Return `null` to
   * announce nothing.
   */
  announceRemoved?: (labels: readonly string[], state: ComboboxMultipleRootState) => string | null;
  announce?: (count: number, state: ComboboxMultipleRootState) => string | null;
  children?: StateValue<ReactNode, ComboboxMultipleRootState>;
}

export type ComboboxRootProps<V extends string = string> = ComboboxRootSingleProps<V> | ComboboxRootMultipleProps<V>; // <Component><Part><Variant>Props, conventions 9.4

export interface ComboboxChipsState { readonly value: readonly string[]; readonly pending: boolean; readonly disabled: boolean; }
export interface ComboboxChipsProps
  extends Omit<ComponentPropsWithRef<"div">, "role" | "onKeyDown" | "onPointerDown" | "onMouseDown" | "onClick" | "onFocus" | "onBlur" | "className" | "style" | "children"> {
  className?: StateValue<string | undefined, ComboboxChipsState>;
  style?: StateValue<CSSProperties | undefined, ComboboxChipsState>;
  /** Usually a function of `{ value }` rendering one `Chip` per value, keyed by the value. */
  children?: StateValue<ReactNode, ComboboxChipsState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, ComboboxChipsState>;
}

export interface ComboboxChipState<V extends string = string> {
  readonly value: V;
  /** The text of the option with this value as the library last saw it; `undefined` if it never saw one. */
  readonly label: string | undefined;
  /** The Root's value action is pending and this value is not in the committed selection yet. */
  readonly pending: boolean;
  readonly disabled: boolean;
}
export interface ComboboxChipProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"div">, "role" | "tabIndex" | "className" | "style" | "children"> {
  value: V;
  /** The chip's text for the removal announcement. Default: `state.label`, else the element's trimmed `textContent`. */
  label?: string;
  className?: StateValue<string | undefined, ComboboxChipState>;
  style?: StateValue<CSSProperties | undefined, ComboboxChipState>;
  /** Default: `label ?? value`. */
  children?: StateValue<ReactNode, ComboboxChipState>;
  render?: RenderProp<ComponentPropsWithRef<"div">, ComboboxChipState>;
}

export interface ComboboxChipRemoveState { readonly value: string; readonly pending: boolean; readonly disabled: boolean; }
export interface ComboboxChipRemoveProps
  extends Omit<ComponentPropsWithRef<"button">, "onClick" | "onPointerDown" | "onMouseDown" | "tabIndex" | "disabled" | "className" | "style" | "children"> { … }
```

- `value` is `string[]`, as CheckboxGroup's and ToggleGroup's, so a `useState<string[]>` setter
  plugs into `valueChangeAction`. "Nothing selected" is `[]`.
- **The order is the value's own**: the order of `value` / `defaultValue`, then the order of
  the picks (a new value is appended). It is the chip order, the order of the hidden inputs
  and so of `formData.getAll(name)`, and "the last chip" of Backspace. CheckboxGroup's document
  order has no meaning here: most options are not mounted. Every comparison the library makes
  is still set equality.
- The states of the parts that are not generic keep their shape and gain one field:
  `ComboboxInputState` and `ComboboxClearState` get `values: readonly string[]` (the optimistic
  selection as a list; `[value]` or `[]` in single mode), and their `value: string | null`
  is always `null` in multiple mode. Trade-off: two fields for one thing on these two parts,
  instead of a `value` whose type no caller could narrow. `ComboboxOptionState` is unchanged.
  `ComboboxChipsState` has `empty` (`data-empty`), and `ComboboxInputState.empty` is
  `values.length === 0`.
- `Chips`, `Chip` and `ChipRemove` under a Root in single mode warn in development; `Chips`
  then renders its element with an empty value. A `Chip` whose `value` is not in the optimistic
  selection warns too.
- The namespace gains `Chips`, `Chip`, `ChipRemove`; the exports gain the types above.

### 15.3 What a pick does

Enter on the active option, or a click on an option:

```ts
function accept(option: { value: string; label: string }, event: Event): void {
  if (text !== "") setInputText("", { reason: "activate", event }); // urgent (2.2): the search is used up
  const patch = optimistic.has(option.value)
    ? { added: [], removed: [option.value] } // a pick toggles
    : { added: [option.value], removed: [] };
  dispatch(
    next(patch),
    createActionDetails(event, { reason: "activate", custom: false, ...patch }),
  );
  // no close: the listbox stays open
}
```

| | Single | Multiple |
| --- | --- | --- |
| The option | becomes the selection; re-accepting it dispatches nothing | **toggles**: a selected option is removed. There is no no-op pick |
| The text | becomes the option's label | **cleared** (`""`, `reason: "activate"`): it was a search, and the next pick starts a new one |
| The listbox | is asked to close in the pick's event (5.2) | **stays open**; it closes as it does otherwise (Escape, focus leaving, light dismiss, the Trigger, Alt+ArrowUp) |
| A rejection | text and `data-selected` roll back; the listbox is already closed | the chip and `data-selected` roll back; the text is **not** restored (the user may be typing the next search) |
| The active option | the accepted option | reached with the arrow keys or the pointer: stays on it while it is mounted in the new results (6.5), so ArrowDown continues from it. Made active by typing: nothing is active |
| Enter on an option made active by typing (6.5), also an Enter that waited (6.6) | as any pick | **only adds**: a selected option stays selected, and the text is cleared, as for a custom tag typed again (15.9) |

Typing a tag and Enter says "I want this tag", so neither a second Enter nor a tag that is already there may remove
one. Removing takes an option the user went to (the arrow keys, also when they stay on the only match; a click), or a chip.

Consequences:

- The library writes the text in fewer cases than 2.2: typing, the clear after a pick,
  `Clear`, focus leaving (always to `""`, `reason: "dismiss"`; there is no label to revert to),
  form reset and mount reconciliation. Nothing depends on a rollback of the text, so the
  per-dispatch text record of single mode does not exist. The development warning for a
  value without `defaultInputValue` does not apply.
- Clearing the text makes the results stale until those for `""` render (6.2): the old list
  stays, with the picked option now `data-selected`. With a synchronous filter this is one
  frame.
- **With an async search the value's commit waits for the results for `""`** (a React
  limitation, accepted; #287). React renders the deferred render of the List for `""` in the
  same batch as the pick's transition (all pending transition lanes render together), so while
  it suspends under the shown boundary the transition is held too: `data-pending` on the Input
  and a controlled `value` lag until `""` loads, also uncontrolled with no action. The chips and
  `data-selected` are optimistic and show the pick at once. Single mode is not affected: its
  listbox closes with the pick and the closed content keeps the results it showed (6.2). Not
  worked around: keeping the old search until the value commits would hold the list refresh
  behind a slow save instead. The docs suggest preloading the search for `""`.
- Selected options **stay in the list** (`aria-selected="true"`). The library filters nothing;
  a consumer who wants "selected items disappear from the results" filters by `state.value`.
- `Clear` empties the text and dispatches one change that removes every value
  (`removed`: the whole selection), unless it is already empty.

### 15.4 The value: a set under the shared rules

Multiple mode makes the Root a set-valued owner (conventions 2.2, 2.5, 3.3), with CheckboxGroup's
machinery and no new rule:

- The value is normalised to a set at the prop boundary (insertion-ordered, so the order above
  is kept) and `useControllableAction` gets the patch reducer: remove `details.removed`, then
  append the values of `details.added` that are missing.
- **Optimistic.** Stacked dispatches re-base: pick A then B while A's save runs shows both
  chips; if A rejects, B's chip stays.
- **Uncontrolled commit.** The calls run one at a time, in dispatch order (conventions 2.5), and
  every change that resolved is applied; a rejected one leaves no trace. Pick A (rejects), pick B
  (resolves): the value is `[B]`.
- **`next` is built at the turn**, without the changes that failed before it, so an action may
  persist it whole or `details.added` / `details.removed`; and a controlled "update on
  success" parent should apply them as a functional update:

  ```tsx
  <Combobox.Root selectionMode="multiple" value={tags} valueChangeAction={async (_next, { added, removed }) => {
    await saveTags({ added, removed });
    startTransition(() => setTags((tags) => [...tags.filter((t) => !removed.includes(t)), ...added.filter((t) => !tags.includes(t))]));
  }}>
  ```

- **Errors**: every dispatch's rejection is reported (conventions 2.4), and only that change is
  undone.
- **Form reset** is the one absolute dispatch (`{ whole: true }`, conventions 3.3): the reset
  target (15.8) replaces the value, with `reason: "platform"` and the diff against the intended
  value in `added` / `removed`. A reset equal to the intended value is still dispatched while a
  dispatch is in flight, as CheckboxGroup's (conventions 3.3, last rule).
- Transition types: `fsui-combobox` on every value dispatch, `fsui-combobox-select` when
  `added` is non-empty, `fsui-combobox-deselect` when `removed` is non-empty. Chips have no
  `transition` prop; a consumer who wants them to animate wraps each in its own
  `<ViewTransition>` and keys on these types.

### 15.5 Pending

| Where | `data-pending` |
| --- | --- |
| Input | the Root's `pending` (a value or open transition in flight), as in single mode |
| Option | the value action is pending and the option's optimistic selection differs from its committed one (CheckboxGroup 5.3): an option being added **and** one being removed |
| Chip, ChipRemove | the same test. Chips render from the optimistic value, so it is true exactly for a chip whose addition is not committed yet |
| Chips | the value action is pending |

**A removed chip disappears at once** and comes back if its action rejects: the chips are the
selection's trigger surface and render optimistic state (conventions 3.2), as an unchecked
box in a CheckboxGroup is unchecked at once. While its removal is pending the progress is on
the Input, on `Chips` and, when it is mounted, on the option in the listbox. The alternative,
keeping the chip with `data-pending` until the removal settles, would show the user a
selection they have already changed.

### 15.6 Keyboard and focus

In the Input, in addition to section 8 (and with its two changed rows):

| Key | Condition | Behaviour | `preventDefault` |
| --- | --- | --- | --- |
| Enter | open, active option | toggle it, or only add it when typing made it active (15.3); the listbox stays open | yes |
| Alt+ArrowUp | open | close; the active option is **not** accepted | yes |
| Backspace | the text is `""`, at least one chip, not a key repeat | remove the **last** chip (`removed: [last]`, the `keydown` as `details.event`); the removal is announced (15.7) | no |
| Inline-start arrow (ArrowLeft; ArrowRight when the input's computed `direction` is `rtl`) | caret at 0, no selection, at least one chip | DOM focus moves to the last chip | yes |
| Enter | an open requested but not committed yet (intended open, committed closed: a slow `openChangeAction`, the keystroke's own open still rendering) | waits (6.6); without `autoHighlight`, as open with no active option: `allowCustomValue` adds the text (15.9) and the listbox still opens, else nothing and the text is kept. With an empty text, nothing: the Enter before may just have added it. The form does **not** submit (the user typed a search and is about to pick). After Escape the commit of the fact may not have landed yet; Escape-then-Enter is judged by `:popover-open` and keeps the closed rows below (section 8) | yes |
| Enter | closed, `allowCustomValue`, text not empty | add the text as a value (15.9); the form does **not** submit | yes |
| Enter | closed, no `allowCustomValue`, text not empty | the text is cleared (`"dismiss"`, in `flushSync`), then the key's default runs: a form submits without the unmatched text (15.8) | no |

A held Backspace that has emptied the text does not go on to eat chips: `event.repeat` is
ignored, the user releases and presses again.

On a focused chip (handled by `Chips`; "previous" and "next" follow the inline direction):

| Key | Behaviour |
| --- | --- |
| Previous arrow | the previous chip; on the first chip: stays |
| Next arrow | the next chip; on the last chip: the Input |
| Home / End | the first / last chip |
| Backspace, Delete | remove this chip; focus moves, before the dispatch, to the next chip, else the previous one, else the Input |
| Escape | the Input; the key is prevented, so an enclosing Dialog or Popover does not close |
| A printable key | the Input is focused in the `keydown`, so the character is typed there. Printable: one code point (`[...key].length === 1`, so astral characters count) other than Space; Ctrl / Meta make it a shortcut and it is left alone, except with AltGr (`getModifierState("AltGraph")`, reported as Ctrl+Alt on Windows). An IME start (`key === "Process"`, `keyCode` 229) hands over the same way. Ctrl / Meta are checked for the navigation keys of this table only |
| Tab / Shift+Tab | the browser's: chips are `tabindex="-1"`, so Tab goes on from the chip's place in the document (the Input, in the usual layout) |
| Enter, Space | nothing: a chip has no action of its own |

Focus rules:

- **The combobox has one Tab stop, the Input.** Chips and `ChipRemove` buttons are
  `tabindex="-1"`. This is Base UI's model. React Aria's separate grid (its own Tab stop,
  cell navigation) is the APG's layout-grid answer and costs a second stop and two more roles
  for the same reach; Ark's `TagsInput` keeps focus in the input and "highlights" a tag, which
  a screen reader does not hear without an announcement for every move. Real focus on the chip
  is announced by the platform.
- **Focus on a chip is inside the combobox.** The leave rule of 5.4 treats the Input, the Popup
  and `Chips` as one region: moving to a chip does not clear the text and commits no custom
  value. It does **close the listbox** (the library's immediate `hidePopover()`, a `"dismiss"`
  fact): with focus on a chip the listbox has no `aria-activedescendant` and cannot be
  operated. An open still on its way when a chip takes focus (requested, not shown yet) is
  cancelled with a close request, so it never shows under the chip: a **request**, not a
  dismissal (nothing was shown), so `openChangeAction(false)` runs with `reason: "activate"`, as
  for Alt+ArrowUp, and no fact is told. Focus leaving a chip for
  anything outside the region is focus leaving the combobox.
- **A focused chip that unmounts for any other reason** (a rolled-back addition, a controlled
  parent dropping the value, a form reset) passes focus on as Backspace and Delete do: the next
  chip, else the previous one, else the Input, so focus is never dropped on the document.
- **A press in `Chips` does not take focus from the Input**: `pointerdown` and `mousedown` are
  prevented on `Chips` (chips and `ChipRemove` included), and a click there focuses the Input.
  Pointer users remove with `ChipRemove`; chips are focused by keys only.
- **A press on `ChipRemove` while the listbox is open is a light dismiss**, as `Clear`'s (5.4):
  the button is outside the popup. The listbox closes as a `"dismiss"` fact and is not
  re-opened; the chip is removed by the click.
- A chip that reappears after a rejected removal does not take focus back.

### 15.7 ARIA

| Part | Attributes |
| --- | --- |
| List | `aria-multiselectable="true"` |
| Option | `aria-selected` `"true"` / `"false"` on **every** option (already the case), optimistic |
| Input | unchanged (`role="combobox"`, `aria-activedescendant`, …); `aria-required="true"` when `required` (15.8) |
| Chips | `role="list"` while not empty (an empty `list` lacks its required children, so the role is dropped), `aria-labelledby` → the Label (or the consumer's `aria-label`); while empty no name at all, the consumer's `aria-label` / `aria-labelledby` removed too (a role-less `div` may not be named) |
| Chip | `role="listitem"`, `tabindex="-1"`; `aria-description` passes through (for "Press Backspace to remove", the consumer's string) |
| ChipRemove | `tabindex="-1"`, the consumer's `aria-label` |

ARIA allows a combobox's listbox popup to be multiselectable; the APG's multi-select listbox
toggles with Space, which is a character in a textbox, so Enter toggles here, as it accepts in
single mode. Toggling the active option needs no announcement from the library: its
`aria-selected` changes under `aria-activedescendant`. A chip removed **outside the listbox**
(Backspace, Delete, `ChipRemove`, Clear) has no such feedback, and with Backspace focus does not
even move, so the Root announces it with `ariaNotify()` on the Input: `announceRemoved`, default
English `"Japan removed"` (labels joined with `", "`), a built-in string under conventions 11.
Its `state` is the state after the removal: `value` no longer has the removed values.
The label is the Chip's `label` prop, else the label cache's entry, else the chip's text read
before it unmounts: its text nodes, skipping `[aria-hidden="true"]` subtrees and the
`ChipRemove` (so a "×" in the remove button, or in an `aria-hidden` element, is not read),
whitespace collapsed and trimmed. The removal is announced **optimistically**, in the event,
before its action settles; a rejection brings the chip back silently (no "restored"
announcement: the error is reported and the app shows its message, as for every optimistic
change).

### 15.8 Form, `required`, `disabled`

- **`name`** on the Root renders one `<input type="hidden" name value>` **per optimistic
  value**, in value order, before the children; `form` goes on each. The posted shape is that
  of same-named checkboxes or a `<select multiple>`: `formData.getAll(name)`, and nothing for
  an empty selection. While the selection is empty the Root renders one hidden input **without
  a `name`** instead: it posts nothing, and the reset listener and an enclosing Field always
  have a form-associated element with the Root's `form`.
- **Form reset**: the target is computed in JS as in 11.1 (uncontrolled: the latest
  `defaultValue ?? []`; controlled: the mount-time `value`) and dispatched whole (15.4); the
  text resets as in single mode.
- **`required`** stays where it is, on `Combobox.Input`, and in multiple mode it means **"at
  least one value"**. The text of a multiple combobox is empty most of the time, so the native
  attribute cannot simply be passed through: the Input renders native `required` **only while
  the optimistic value is empty** (a computed native validity attribute, conventions 3.6;
  CheckboxGroup section 7), and `aria-required="true"` whenever the prop is set. While nothing
  is selected the empty input is `valueMissing`, with the browser's localised message and
  `:user-invalid` on the visible field; once something is selected nothing is required. It
  follows optimistic state: removing the last chip marks the input required at once, a rollback
  un-marks it. Unmatched text never satisfies it at a submit: focus leaving clears the text
  (15.3), Enter in a closed combobox clears it before the implicit submission (15.6), and a
  submission made while a search is on screen is refused by the Combobox's own constraint
  (11.1.1). With `allowCustomValue` the text is posted as a value, and so satisfies it.
  Before hydration the attribute is what the server rendered (`required` exactly when the
  default selection is empty).
- **Inside a `Field.Root`**: as single mode (the Input is the control and the validity
  element). `validate`'s `value` is the first value; a rule over the selection reads
  `formData.getAll(name)`. Every value dispatch is an edit for the Field.
- **`disabled`** on the Root also disables every `ChipRemove` (native) and marks `Chips` and
  each `Chip` `data-disabled`; chips are then not focusable by the keys (the Input that owns
  them is disabled) and nothing dispatches. The hidden inputs are `disabled` too and post
  nothing, as in 11.1. Nothing is disabled while pending.
- **Before hydration** the chips of the default selection are in the server HTML and the
  hidden inputs post it; `ChipRemove` buttons do nothing yet.

### 15.9 Free text (`allowCustomValue`)

Enter with no active option and text that is not empty **adds the text as a value**
(`added: [text]`, `custom: true`) and clears the text, with the listbox open or closed; the key
is prevented in both cases (the user is adding an item, not submitting the form). Text that is
already a value adds nothing and is cleared. **Focus leaving the combobox** with such text adds
it the same way (the `focusout` as `details.event`), as single mode commits on leave: a typed
address followed by a click on Submit must not be lost. Without `allowCustomValue`, text is
never a value and is cleared when focus leaves.

With `autoHighlight` (the default) Enter adds the text only when nothing matches it, or after End,
Home, Left or Right, and waits for the results of the text (6.6).

The text is taken as typed (no trimming, no
splitting at commas: section 13).

### 15.10 Walkthroughs

Notation as section 10, with `V` and `O` as lists. Uncontrolled, `defaultValue={[]}`.

1. **Pick two, slow saves.** Type "ja", Enter: `T=""` (urgent),
   dispatch `added: ["jp"]`: `O=["jp"]`, a Japan chip with `data-pending`, the option
   `data-selected data-pending`, a hidden input `value="jp"`; the listbox stays open and shows
   the results for `""` once they render. Nothing is active; ArrowDown from the first option to France, Enter: `O=["jp","fr"]`, two
   pending chips. Japan's save resolves: France's action is called, with
   `["jp","fr"]`. It resolves: `V=["jp","fr"]`, `P=false`.
2. **The first save rejects.** As 1, but Japan's save rejects: the Japan chip and its hidden
   input are gone, the option loses `data-selected`, the error is reported (conventions 2.4), and
   France's action is called with `["fr"]`. It resolves: `V=["fr"]`. The text is untouched.
3. **Backspace.** `V=["jp","fr"]`, empty text. Backspace: dispatch `removed: ["fr"]`; the
   France chip disappears, `ariaNotify("France removed")`; `data-pending` on the Input. A
   rejection brings the chip back in its old place (`V` never changed).
4. **Into the chips and back.** ArrowLeft at the caret's start: the listbox, if open, closes
   (`openChangeAction(false, { kind: "fact", reason: "dismiss" })`); focus is on the France chip. ArrowLeft:
   Japan. Delete: focus moves to France, then dispatch `removed: ["jp"]`. Typing "g": the
   Input is focused in the `keydown`, `T="g"`, the listbox opens.
5. **Toggle off in the listbox.** Japan is selected; the user finds it and presses Enter:
   dispatch `removed: ["jp"]`, the chip disappears, the option shows `aria-selected="false"`
   and `data-pending` until the action settles.
6. **Required, last chip removed, submit.** One chip, `required`. `ChipRemove` click:
   `O=[]`, the Input gets native `required` in the same render. Submit while the removal is
   pending: blocked by `valueMissing` on the visible input. The removal rejects: the chip
   returns and `required` leaves.
7. **Form reset during a save.** `defaultValue={["jp"]}`, the user added France (pending).
   Reset: an absolute dispatch of `["jp"]` (`removed: ["fr"]`, `reason: "platform"`). It
   shows at once and its action is called after France's save has settled, so the value ends as
   `["jp"]`.

### 15.11 What `Select multiple` (#165) can reuse

Not a design of Select; the parts of this section that do not depend on a text input:

- The value contract: `string[]`, the `added` / `removed` details, the patch reducer, the
  absolute reset, "persist the diff".
- The props shape: a `selectionMode="multiple"` variant of the Root's props union, fixed at
  mount, with single selection as the default variant.
- The listbox rules: `aria-multiselectable`, a pick toggles and does not close, per-option
  `data-pending` from optimistic against committed.
- If Select shows chips: the `Chips` / `Chip` / `ChipRemove` vocabulary, the optimistic chip
  rule of 15.5, and the chip keys of 15.6, which would then move to a shared internal hook.

What is Combobox's own: the text rules (15.3, 15.9), Backspace and the arrow from the input,
the hidden inputs and the computed `required` (a native `<select multiple>` posts and
validates by itself).
