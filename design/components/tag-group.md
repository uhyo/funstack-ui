# TagGroup

Status: **accepted** (#319; decided by the user on 2026-12-13); implemented in `packages/ui/src/tag-group/` (#319 step 3). The v1 shape was decided by the user on
2026-12-13: a plain list with a real remove button per tag, no arrow keys between tags.

Inputs: `docs/vision.md`, `design/conventions.md`, `design/collection.md` (17.2, 17.3, 17.5,
17.9), `docs/research/collection-base.md` (sections 5 and 9), `design/components/combobox.md`
15 (the chips of `multiple`), prior art (React Aria `TagGroup`, Ark UI `TagsInput`, Mantine
`Pill`, MUI `Chip`).

What it is: a list of tags (labels on an issue, recipients, applied filters) that the app owns,
some or all of which the user can remove. There is no native element for it, and none proposed.
The non-selectable shape needs no widget role: it is a list, and removing is a button.

A "section N" below is a section of this document; "17.x" is `design/collection.md`.

## 1. Anatomy

```tsx
import { TagGroup } from "@funstack/ui/tag-group";

<TagGroup.Root
  removeAction={async (id) => {
    await removeLabel(issueId, id);
    setLabels((labels) => labels.filter((label) => label.id !== id));
  }}
>
  <TagGroup.Label>Labels</TagGroup.Label>
  <TagGroup.List className="tags">
    {labels.map((label) => (
      <TagGroup.Tag key={label.id} value={label.id} className="tag">
        {label.name}
        <TagGroup.Remove aria-label={`Remove ${label.name}`}>×</TagGroup.Remove>
      </TagGroup.Tag>
    ))}
  </TagGroup.List>
  <TagGroup.Empty>No labels yet.</TagGroup.Empty>
</TagGroup.Root>
```

Rendered HTML:

```html
<div id="_r_1_-label">Labels</div>
<ul aria-labelledby="_r_1_-label" tabindex="-1" class="tags">
  <li class="tag">bug <button type="button" aria-label="Remove bug">×</button></li>
  <li class="tag">docs <button type="button" aria-label="Remove docs">×</button></li>
</ul>
```

| Part | Element | Renders from | Notes |
| --- | --- | --- | --- |
| `Root` | none | | Owns `useId`, the registry of mounted tags, the set of tags being removed, `removeAction`. No `ref`, `className`, `style`. |
| `Label` | `div` | Root pending and disabled | `id` → the List's `aria-labelledby` while mounted (conventions 1.1.1). Optional: `aria-label` on the List works, and a list needs no name at all. `data-pending`, `data-disabled`. |
| `List` | `ul` | registry count, Root state | `tabindex="-1"` (the focus fallback of section 5; never a Tab stop). `data-empty`, `data-pending`, `data-disabled`. Must stay a `<ul>` or `<ol>` (`render` dev check). May hold the consumer's own `<li>` items besides the Tags (an "Add label" button, a "+3 more" link): they are not tags, are never removed or focused by the library, and do not count for `Empty` (section 7). |
| `Tag` | `li` | the removing set | `value` required, unique in the Root. `label` optional (the text of the removal announcement; default the tag's own text, section 6). **Renders nothing while its removal is optimistic** (section 3). No `transition` (section 8). Must stay an `<li>`. |
| `Remove` | `button` | Root and Tag disabled | Inside a `Tag` (throws outside one, as `Combobox.ChipRemove`). `type="button"`; a press removes the tag. An ordinary Tab stop. Needs an accessible name (dev warning, as `Combobox.ChipRemove`). A Tag without one cannot be removed by the user. |
| `Empty` | `div` | registry count | A sibling after the List. Renders its children only when no Tag is mounted, and never before the registry has settled (17.9). `id` → the List's `aria-describedby` while it renders (section 6). |

Why this shape:

- **The consumer renders the tags; the library holds no list.** A tag is usually an object
  (name, colour, link), and the list usually comes from the server. A `value` /
  `valueChangeAction` pair would make the consumer keep an array of ids in step with that
  data only so that the library can hand it back. The library needs one thing: which tag to
  hide while its removal runs.
- **No composite, no roles.** Each remove button is a Tab stop, the platform's own model, and
  works in every screen reader's browse mode. The cost is one stop per tag; a long list of
  removable tags is slow to Tab through. The arrow-navigated, selectable shape is an ARIA grid
  and waits for Grid (section 9).
- **`Remove` is a part, not a prop**, so the consumer chooses its content and place, and a tag
  that cannot be removed is a Tag without it.
- **Tag content is the consumer's.** A tag that navigates contains a real `<a href>`; a tag
  with a menu contains a `Menu.Trigger`. The library adds no "clickable tag" part: a link or a
  `Button` inside the `<li>` is that, with its own Tab stop.

Every part renders exactly one element, except a Tag whose removal is optimistic (none).

## 2. Props and types

```ts
export interface TagGroupRemoveDetails extends ActionDetails {}

export interface TagGroupRootState {
  /** The values whose removal is in flight (hidden), in the order they were removed. */
  readonly removing: readonly string[];
  /** A `removeAction` dispatched through this Root is in flight. */
  readonly pending: boolean;
  readonly disabled: boolean;
}

// `V` as conventions 9.4.1, inferred from the action's parameter; `Tag` is generic the same way.
export interface TagGroupRootProps<V extends string = string> {
  /**
   * Runs inside the Root's transition when the user removes a tag. `value` is the Tag's `value`.
   * The tag is hidden at once and stays hidden while the action runs; update your data inside
   * the action. Awaited; a rejection shows the tag again. May be a Server Function.
   */
  removeAction?: Action<[value: InferredValue<V>, details: TagGroupRemoveDetails & Rejectable]>;
  /**
   * The screen-reader announcement of a removal. Default: `` `${labels.join(", ")} removed` ``.
   * `state` is the Root's state after this removal (conventions 11): `removing` lists it, `pending` is true.
   * `null` announces nothing (conventions 11).
   */
  announceRemoved?: (labels: readonly string[], state: TagGroupRootState) => string | null;
  /** Every Remove is disabled; nothing dispatches. */
  disabled?: boolean;
  children?: StateValue<ReactNode, TagGroupRootState>;
}

export interface TagGroupTagState {
  readonly value: string;
  readonly disabled: boolean;   // its own or the Root's
}
export interface TagGroupTagProps<V extends string = string>
  extends Omit<ComponentPropsWithRef<"li">, "className" | "style" | "children"> {
  value: V;
  /** The text announced when this tag is removed. Default: the tag's text (section 6). */
  label?: string;
  /** Its Remove is disabled. */
  disabled?: boolean;
  className?: StateValue<string | undefined, TagGroupTagState>;
  style?: StateValue<CSSProperties | undefined, TagGroupTagState>;
  children?: StateValue<ReactNode, TagGroupTagState>;
  render?: RenderProp<ComponentPropsWithRef<"li">, TagGroupTagState>;
}

export interface TagGroupRemoveState {
  readonly disabled: boolean;
}
// ComponentPropsWithRef<"button"> minus `type`, `onClick`, `disabled`, plus `disabled`,
// the function forms and `render`.

export interface TagGroupListState {
  readonly empty: boolean;      // no Tag is mounted, and the registry has settled
  readonly pending: boolean;
  readonly disabled: boolean;
}
```

- `removeAction` is the "value-carrying trigger" name of conventions 2.1, on the Root so that
  one Server Function serves every tag.
- There is no `value`, `defaultValue` or `valueChangeAction`, and no `on*` handler.
- Without `removeAction` a press on `Remove` does nothing (dev warning: a `Remove` under a
  Root with no `removeAction`).

## 3. Removing

A press on `Remove` (click, Enter, Space: the button's own activation; a held Enter removes one tag,
although the focus goes to the next `Remove`, conventions 3.9.20):

1. reads the tag's label and announces the removal (section 6);
2. dispatches in the Root's transition: the tag's value joins the **removing set**
   (`useOptimistic`), and `removeAction(value, details)` is called and awaited.

While a value is in the removing set its `Tag` renders nothing. So:

- **The tag disappears in the press's own commit.** Focus is repaired in that commit (section
  5). `Empty` appears in it if that was the last tag.
- **Pending.** The Root is `pending` until the action settles: `data-pending` on the List and
  the Label, `state.removing` for a consumer who wants to show what is on its way out. There is
  no pending tag to style: it is gone. Nothing is disabled while pending (conventions 3.6).
- **The action resolves.** The removing set drops the value when the transition ends. By then
  the consumer's data should no longer have the tag: update it inside the action (a state
  setter in the action's transition, a Server Function that revalidates). If the consumer still
  renders the Tag, it shows again: the library does not own the list, exactly as a controlled
  parent that does not adopt a value (conventions 3.1).
- **While another action is pending** React holds the end of the transition, and the tag stays hidden after a success: the app's own
  update may be held as well, and the tag must not flash before it. A `Tag` with the value that mounts after the press shows that the app
  has put the tag back (Undo): it shows as soon as the removal's action has settled.
- **The action rejects.** The tag shows again, in its place, with its content remounted. The
  error is routed as every action's (conventions 2.4): every removal's error goes to the
  app's `ActionErrorProvider`, and `details.reject()` routes nothing. Focus does not move back to it (17.5 rule 3).
- **Removals take turns** (conventions 2.5): each hides its own tag at once; `removeAction` is
  called for one at a time, in the user's order, none dropped, with the action of its
  press (2.5 rule 4). So the app updates its list with `setTags((tags) => tags.filter(…))`:
  `setTags(tags.filter(…))` of the second removal would bring the first tag back. One rejection
  brings back only its own tag, and the removals after it are still called. React holds the
  rolled-back tag until the last of them settles.
- **The consumer removes a tag itself** (its data changed): nothing is dispatched or announced;
  focus is still repaired.

Trade-off, stated: a hidden Tag unmounts its content, so state inside a tag is lost when a
removal is rejected. Keeping the element mounted but `hidden` would keep that state and cost a
second rule for everything that counts tags (`Empty`, `:nth-child` styling, the repair). Tags
are small; unmounting is the simpler truth.

## 4. Keyboard

Nothing beyond the platform: Tab and Shift+Tab move between the Remove buttons (and whatever
else the tags contain), Enter and Space press one. No arrow keys, no Delete or Backspace, no
typeahead.

## 5. Focus after a removal

Conventions 17.5, with the tag's Remove button as what takes focus:

- If the removed Tag contains focus (its Remove, a link inside it), focus moves, before paint,
  to the Remove of the **next** tag that has an enabled one, else of the **previous** such tag,
  else to the **List** (`tabindex="-1"`). The ring follows the removed element's
  `:focus-visible`: shown after Enter or Space, not after a pointer press.
- If focus is elsewhere (a pointer press in WebKit does not focus a button), nothing moves.
- From the List, Tab goes to the first focusable element inside it or after it, so a keyboard
  user who removed the last tag continues from the list's place in the page.
- A tag that comes back does not take focus.
- Chromium's `focusout` / `focusin` on a keyed reorder of a tag that holds focus changes
  nothing (17.4 rule 7): the library keeps no "focus is inside" state here.

## 6. Labelling and announcements

| Part | Attributes |
| --- | --- |
| List | `aria-labelledby` → the Label id while one is mounted; `aria-describedby` → the `Empty` id while it renders (both token-merged with the consumer's). No role: the `<ul>`'s own |
| Tag | none: the `<li>`'s own |
| Remove | `type="button"`, native `disabled`; the consumer's `aria-label` / `aria-labelledby` or text content |

- **The removal is announced** with `ariaNotify()` on the List, in the press's event, before
  the action settles: `announceRemoved(labels, state)`, default English `"bug removed"`. It is
  Combobox's string and rule (combobox.md 15.7, conventions 11). After the announcement the
  screen reader reads the newly focused Remove button, so the user hears what went and where
  they are.
- **The label** is the Tag's `label` prop, else the tag's text read before it unmounts: its
  text nodes, skipping `[aria-hidden="true"]` subtrees and the `Remove` (the reader of
  Combobox's chips).
- A rejected removal brings the tag back silently, as every rolled-back optimistic change.
- **The empty List is described by `Empty`** while it renders (as Listbox's), so a keyboard
  user whose focus waits on the List after removing the last tag hears the `Empty` text.
- The Remove's name is the consumer's: the library ships no "Remove" string, as for
  `Combobox.ChipRemove`. The docs show `` aria-label={`Remove ${name}`} `` in every example.

## 7. Loading, empty, forms, server rendering

- **Loading.** There is no `Status` part: a fallback inside a `<ul>` would have to be an
  `<li>`. Tags that load put the consumer's `<Suspense>` **around the List and `Empty`**, with
  the fallback outside the list; a later change of the data in a transition keeps the old tags
  until the new ones are ready (conventions 6).
- **Empty.** `Empty` and `data-empty` follow the count of mounted Tags, so they react to an
  optimistic removal at once. On the server and until the registry has settled (17.9, with a
  Tag's `<li>` as the item element) the List is not empty and `Empty` renders nothing. No
  `aria-busy`. The consumer's own `<li>` items in the List do not count: a List with only those
  is empty, and they never hold the settling back (17.9 counts unregistered server content only
  on a hydrating mount, inside a Suspense boundary that has not hydrated).
- **Forms.** The library renders no hidden inputs: it does not hold the values. A tag that
  belongs to a form renders its own `<input type="hidden" name value>` inside the Tag; it
  leaves the form with the tag, optimistically, and returns with it.
- **Server HTML** is complete: the list, the tags, the buttons. Before hydration a Remove does
  nothing. There is no JS-free mode.
- **Tags that hydrate late** (a `<Suspense>` inside the List, or inside a Tag) keep their server
  HTML through a removal elsewhere: Tags read the removing set from the Root's store (17.11).
  The tag is hidden at once; a rejected removal brings it back only once the late content has
  hydrated (the commit that ends the removal waits for it).
- **`disabled`** (Root or Tag): the Remove is natively disabled, `data-disabled` on it, the
  Tag, the List and the Label.

## 8. ViewTransition

No part has a `transition` prop, as no item of a collection has one (17.8). A consumer who wants
tags animated wraps its own keyed `<ViewTransition>` around each `Tag`:

- **A rolled-back removal** (the tag comes back in the transition that ends the action; while another action is pending or a
  removal waits, at once and without an animation, conventions 2.5 rule 7) and a
  **new tag** animate: the consumer's boundary stays mounted while the Tag renders nothing, and
  the returning `<li>` gets a new image in it.
- **The app dropping a tag in a transition** plays the boundary's exit.
- **The optimistic removal itself starts no view transition.** React 19.3 renders a
  `useOptimistic` update in the sync lane, and only transition, retry and idle commits start
  one; the press's commit hides the tag at once without animating. A boundary inside the Tag
  would not change that.

Transition types (conventions 5.3): `fsui-tag-group` and `fsui-tag-group-remove` on every
dispatch, for the consumer's boundaries.

## 9. Not in v1

- Selection, arrow keys between tags, Delete / Backspace on a tag: the ARIA grid shape, after
  Grid.
- Adding tags: that is Combobox in multiple mode (with `allowCustomValue` for free text).
- A library-held `value` and hidden inputs.
- Reordering (the drag and drop issue).
- A built-in name for `Remove`.

## 10. Combobox's chips

`Combobox.Chips` / `Chip` / `ChipRemove` stay their own parts and are **not** rebuilt on
TagGroup. They differ where it matters:

| | `TagGroup` | `Combobox.Chips` |
| --- | --- | --- |
| Who holds the list | the consumer | the Root's `value` |
| Tab stops | one per Remove | none: the Input is the only stop |
| Keys | the platform's | arrows, Home / End, Backspace / Delete, Escape, type-through to the Input |
| A press | focuses the button | never takes focus from the Input |
| Focus after removal | next Remove, previous, the List | next chip, previous, the Input |
| Element | `ul` / `li` | `div[role=list]` / `div[role=listitem]` |

What they share is internal: the reader of a tag's text, the `announceRemoved` default and
contract, and the rule "next, else previous, else a fallback" for focus. FileUpload's list (`file-upload.md`) is a third user of the same internals: its list is the
library's, so it has its own `Item` and `Remove`. When the selectable
TagGroup exists (one Tab stop, arrows between tags), the question of building the chips on it
is worth asking again.

## 11. Async walkthroughs

1. **Remove with a slow action.** Enter on "Remove bug": "bug removed" is announced, the tag is
   gone, focus is on "Remove docs", the List shows `data-pending`. The action awaits the server
   and sets the consumer's state; the transition ends; nothing visible changes.
2. **The action rejects.** "bug" is back in its place; focus stays on "Remove docs"; the error
   is reported (conventions 2.4), or the action showed its own message and called
   `details.reject()`.
3. **Two quick removals.** "bug" and "docs" are both hidden; "bug" is sent, and fails; "docs" is
   sent then. When it has settled, only "bug" returns.
4. **The last tag.** Focus moves to the List, `Empty` shows. On rejection the tag returns and
   `Empty` leaves; focus stays on the List.
5. **The action refetches and the list suspends.** The old tags (minus the hidden one) stay
   until the new data is ready; no fallback shows (a transition).

## 12. To verify in a browser at implementation

- The repair of section 5 runs before paint with no `focusout` towards `<body>`, and shows the
  ring after Enter and not after a click, in the three engines; nothing moves after a pointer
  press in WebKit.
- `ariaNotify()` on a `<ul>` that is not focused is spoken (VoiceOver, NVDA, JAWS). A human
  task; if a reader drops it, the target becomes the element that takes focus.
- axe: an empty `<ul>` with `aria-labelledby` and `tabindex="-1"` raises nothing.
