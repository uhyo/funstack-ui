# @funstack/ui conventions: shipped CSS and anchored placement

Part of the API conventions: sections 12 and 13 of `design/conventions.md`, which keeps their
headings as stubs. Same status and rank as that document (accepted and binding;
`docs/vision.md` wins over it, it wins over a component design), and the same rule for history
(`design/CHANGELOG.md`).

The sections keep their numbers, so "conventions 13.2" is section 13.2 here. A section number
in the text that is not a heading of this document (3.5, 4.1, 7.4, 11) is a section of
`design/conventions.md`.

## 12. Shipped functional CSS

The library ships no visual CSS: no reset, no theme, no colours, sizes or motion. A component
may ship a **minimal functional stylesheet, for placement and interaction timing only**, where
inline styles cannot express the rule; it must be documented and overridable. Rules:

- **Only at-rules with no selectors**: nothing cascades onto any element, and the inline
  `style` the part renders is what references the rules. The first case is `Menu.Popup`'s point
  placement (`@position-try` options, mirrored for a right-to-left menu and offset for a touch
  open; `design/components/context-menu.md` 4.2).
  **Two exceptions**, both rules whose selector matches only elements the library itself marks
  with a `data-fsui-…` attribute, so nothing lands on an element because of a consumer's markup:
  1. a declaration that sets only a `--fsui-` registered custom property that the part's own
     inline `style` consumes (`@property` plus
     `:root:has([role="tooltip"]:popover-open) [data-fsui-tooltip-trigger] { --fsui-tooltip-warm: 1 }`,
     Tooltip's skip-delay on the native `interestfor` path, `design/components/tooltip.md` 6).
     The selector exists because the inline value it feeds cannot see other elements;
  2. the **inline-style stand-in** of 12.1: declarations the part would otherwise render in its
     own `style` attribute, matched through `data-fsui-style` only while that attribute is
     withheld (the constant recipes in one stylesheet, a part's values in a rule of its own). It
     adds no declaration the default mode does not render inline.

  Still nothing visual in either.
- **Rendered by the part that needs them**, as a React 19 hoisted style, never as a stylesheet
  file the consumer imports: `<style href="@funstack/ui/<name>" precedence="fsui">`. React moves
  it into `<head>` in the commit (before layout effects) and deduplicates it by `href` across
  roots; nothing lands in place, so the part still renders one DOM element and a
  `<ViewTransition>` boundary around that element is unaffected. Rendered only while the part
  uses the rules (a point-placed menu), so a page that never does never gets them.
- **Names are prefixed** `--fsui-<component>-…` so they cannot clash with a consumer's.
- **Opt-out through the part's existing switch** for stylesheet-owned placement (`side={null}`
  on a Popup): the part then renders neither the inline reference nor the style, and hands the
  consumer the data (custom properties) their own rules need.
- **The CSS text lives in a directive-free module** of the component that ships it, as a string
  constant (`menu/menu-point.ts`, `tooltip/tooltip-warm.ts`; the precedence name
  `FSUI_PRECEDENCE` in `internal/shipped-styles.ts`), covered by a jsdom row (one `<style>` in
  `document.head` after use, none without) and a browser row (the computed property names the
  option).

**CSP** (`docs/research/interaction-wave11.md` 2.4 has the engine and Fizz behaviour). A hoisted
`<style>` is **not** covered by what allows an inline `style` attribute: under a nonce- or
hash-based `style-src` a client-set inline style is exempt (react-dom writes it through the
CSSOM), a script-inserted `<style>` is blocked unless its text matches a `'sha256-…'` source or
it carries the nonce, and a server-rendered `style` attribute needs
`style-src-attr 'unsafe-inline'` (12.1 is the mode for a policy without it). The library
therefore:

1. exports the **SHA-256 (base64) of every shipped stylesheet** as `STYLE_SHA256` from
   `@funstack/ui/csp`, a committed constant that a jsdom row recomputes from the exported CSS
   strings; the docs' "Content Security Policy" page prints the `style-src` sources. This
   serves hash-based policies and FUNSTACK Static's static output with no API;
2. ships **one provider**, `<CSPProvider nonce>` from `@funstack/ui/csp` (a client module with
   a serialisable prop, so a Server Component layout renders it once; the library's only
   provider, decision 8's "no provider" being about experimental flags; its second prop,
   `inlineStyles`, is 12.1). Every part that
   renders a hoisted `<style>` reads its context and forwards the value as the element's
   `nonce`. The docs say: "pass the same value as React's `nonce: { style }` render option",
   and "if you pass `nonce.style`, render `<CSPProvider>` with the same value" (with the object
   form and a different nonce, or no provider, Fizz drops the rules; with no `nonce` option or
   the string form it strips the provider's nonce and keeps them);
3. reads no `<meta property="csp-nonce">` implicitly.

**At most one shipped stylesheet may render during SSR per precedence bucket**: Fizz writes
every `<style href precedence="fsui">` of one flush as a single element, whose hash is in no
`STYLE_SHA256` entry. A second server-rendered stylesheet gets its own precedence; a guard row
in `csp.test.tsx` renders Tooltip and a context menu on the server and asserts exactly one
`fsui` `<style>` whose text hashes to its entry, and the constraint is commented on
`FSUI_PRECEDENCE`. Today only Tooltip's skip-delay (a Trigger with `experimental_interestFor`)
renders during SSR in that bucket; Menu's point rules render after a client interaction; the
stand-in stylesheet of 12.1 renders during SSR in a bucket of its own, `fsui-inline`. The
per-instance value rules of 12.1 share the bucket `fsui-values`, which has no hash: they exist
only under a nonce.

A blocked stylesheet degrades: the point menu opens at the point but never flips; the
skip-delay inline value carries an explicit `var(--fsui-tooltip-warm, 0)` fallback, so it
computes to the Root's `delay`. Human items (FUNSTACK Static's SSR entry passes a string
`nonce`; React could emit the render nonce instead of dropping the rules) are tracked in issue
#91.

### 12.1 Inline styles under a strict `style-src-attr`

The library's functional styles are inline (`position-area` on a popup, a hidden control's
`opacity: 0`, a slider's `--slider-value`). A policy without `style-src-attr 'unsafe-inline'`
blocks every one of them in server-rendered HTML, and each engine then leaves something worse
than a missing style (probed, `memo/architect/probes-231/`, Chromium 156 and Firefox 157):

- every engine reports one violation per attribute and applies no declaration;
- **Chromium keeps the attribute's text; Firefox empties it** (`getAttribute("style") === ""`).
  React compares the attribute at hydration, so in Firefox every such element is a hydration
  mismatch in development, and React patches nothing;
- React never writes the blocked properties afterwards: it writes a style property through the
  CSSOM only when its value changes between two renders, so a constant one (`position-area`, a
  hidden control's styles) stays unapplied for the life of the page.

One rule covers every part, and one switch turns it on:

```tsx
<CSPProvider nonce={nonce} inlineStyles="after-hydration">
  <App />
</CSPProvider>
```

```ts
interface CSPProviderProps {
  nonce?: string;
  /**
   * When library parts render their `style`. `"always"`: in every render, the server's
   * included (a `style` attribute in the HTML). `"after-hydration"`: never in server-rendered
   * HTML; React applies it through the CSSOM once the part has hydrated.
   * @defaultValue "always"
   */
  inlineStyles?: "always" | "after-hydration";
  children?: ReactNode;
}
```

`inlineStyles` is **fixed at mount**: the provider keeps the value of its first render, and a
later change is ignored with a development error. A part can then skip the hydration check
below for its whole life when the mode is `"always"` or there is no provider.

**The rule.** Under `inlineStyles="after-hydration"`, **the element a library part renders has
no `style` prop in a server render nor in the hydration render, and the same `style` as in the
default mode in every other render.** So the server HTML has no `style` attribute from the
library (nothing to block, nothing for Firefox to empty, nothing to mismatch), and from
hydration on the page is exactly the default mode's page, with no consumer CSS required.

- **"Hydration render" is per part**, not per page: a part inside a Suspense boundary that
  hydrates late withholds its style until its own hydration, and a part that first renders on the
  client (a popup's content, a toast, anything mounted after an interaction, a root made with
  `createRoot`) never withholds. This is `useSyncExternalStore`'s server snapshot, read by the
  part itself; a flag on the provider would be wrong for a late boundary (the provider has
  hydrated, the part has not, and a `style` the server HTML lacks is a mismatch React does not
  patch).
- **The whole resolved `style` is withheld, the consumer's entries included**: the library's
  entries under the consumer's `style` prop (function form resolved; a `render` element's own
  `style` merged). A consumer's `style` on a server-rendered element is blocked by the same
  policy, so nothing is lost before hydration, and after it the override order is the default
  mode's ("the consumer's entry wins"; `OTPField.Input` and `OTPField.Slot` are the exception in
  both modes: their style is owned and wins over the consumer's, as before). A function-form
  `render` receives `props.style`
  `undefined` while withheld; a style it adds itself is its own.
- **After hydration** the part renders again once (a sync-lane render, so no view transition
  starts) and React writes the style through the CSSOM. A consumer's CSS `transition` on a
  property a custom property drives (a Progress indicator's width) runs at that moment.
- **Elements the part renders besides its own** (the hidden controls) and the **directive-free
  Roots** follow the same rule: see "Implementers" below.
- **Exempt: a directive-free part with no library style** (`Separator`, `NavigationMenu.Root`,
  `NavigationMenu.List`). It reads no context, so a `style` passed to it is rendered as given,
  like a `style` on the consumer's own element.
- `side={null}` is unchanged and unrelated: it means the stylesheet owns placement in both
  modes. No part gains an opt-out prop for CSP; the switch is the only one.

**Before hydration: the stand-in stylesheet.** Withholding leaves the server HTML without the
functional styles until hydration, and three things happen in that window: a hidden control or
an OTPField's Input is painted, a JS-free popup (7.3) can be opened and must be placed, and a
panel can be toggled. So every **constant** library style is a named **recipe**, and while a
part withholds its `style` it names its recipes instead:

```html
<!-- default mode -->
<input type="number" aria-hidden="true" tabindex="-1" style="position:absolute;width:1px;…">
<dialog popover="auto" style="position-area:bottom;position-try-fallbacks:flip-block, …">

<!-- inlineStyles="after-hydration": server HTML -->
<input type="number" aria-hidden="true" tabindex="-1" data-fsui-style="visually-hidden">
<dialog popover="auto" data-fsui-style="area-bottom flip">
```

- `data-fsui-style` is a space-separated token list, **rendered exactly while the `style` is
  withheld** and removed in the render that applies it. A page in the default mode, and any
  part after hydration, never carries it, so the stand-in cannot compete with an inline style
  or outlive its purpose.
- `<CSPProvider inlineStyles="after-hydration">` renders the stylesheet itself:
  `<style href="@funstack/ui/inline-styles" precedence="fsui-inline" nonce={nonce}>`, one rule
  per recipe, `[data-fsui-style~="<token>"] { … }`. Constant text, so its SHA-256 is a third
  entry of `STYLE_SHA256` and a hash-based policy needs no nonce (a provider with
  `inlineStyles` alone). Its own precedence bucket keeps Fizz from merging it with the tooltip
  rule (the constraint above). The provider renders it whether or not the page uses a part with
  a recipe: 3.4 kB of text in `<head>` (one rule per recipe, every declaration with `!important`), the
  price of a hash that does not depend on the page.
- **Every declaration is `!important`.** The stand-in takes the place of an inline style, which
  beats the consumer's stylesheet; so does the stand-in. A consumer's `style` override of the
  same property therefore takes effect at hydration, not before.
- **One source for both forms**: a recipe is one constant, from which the part takes its inline
  entries and the stylesheet its rule, so the two cannot drift (a jsdom row compares them).
- A blocked or dropped stand-in (a nonce Fizz refuses, a policy without the hash) costs the
  window before hydration only.

| Recipe token | Declarations | Named by |
| --- | --- | --- |
| `visually-hidden` | `position: absolute`, 1 px box, `margin: -1px`, `opacity: 0`, `overflow: hidden`, `clip-path: inset(50%)`, `pointer-events: none`, no padding or border | NumberField's hidden `<input type="number">`, `MultiSelect.Trigger`'s validity `<select>` |
| `cover`, `cover-vertical` | absolutely positioned over its parent, `opacity: 0`, `pointer-events: none`; the vertical one adds `writing-mode: vertical-lr; direction: rtl` | the range input inside `Slider.Thumb` |
| `otp-root`, `otp-input`, `otp-slot` | `position: relative`; the Input over the Root with transparent text and caret; `pointer-events: none` | the OTPField parts |
| `no-callout` | `-webkit-touch-callout: none` | `Menu.ContextTrigger` |
| `pan-x`, `pan-y` | `touch-action` | `Slider.Track`, `Slider.Thumb` (by orientation) |
| `pan-x-zoom`, `pan-y-zoom` | `touch-action: pan-x pinch-zoom` / `pan-y pinch-zoom` | `Drawer.Popup` with `swipeDismiss` (by side) |
| `interpolate-size` | `interpolate-size: allow-keywords` | `Accordion.Root`, `Collapsible.Root` with `experimental_interpolateSize` |
| `area-<side>`, `area-<side>-start`, `area-<side>-end` (18) | the `position-area` of 13.1's table | every anchored Popup with a `side` (Popover, DatePicker, Tooltip, HoverCard, Menu, NavigationMenu) |
| `flip`, `flip-inline` | `position-try-fallbacks` (both axes; a submenu's) | the same Popups |
| `listbox` | `position-area: self-block-end span-self-inline-end`, `position-try-fallbacks: flip-block`, `min-width: anchor-size(width)` | `Combobox.Popup`, `MultiSelect.Popup` |

**Values: a rule per instance, when there is a nonce.** A value (a slider's percentage, a tab's
anchor name) is in no constant stylesheet, and HTML has no other way to give one element a
computed value without a `style` attribute (`attr()` with a type is Chromium-only). So while a
part withholds its `style` and the provider has a `nonce`, the part renders its values as one
rule of its own, in a hoisted `<style>`:

```html
<!-- inlineStyles="after-hydration" with a nonce: server HTML -->
<head>
  <style nonce="…" data-precedence="fsui-values" data-href="fsui-v-_R_6_ fsui-v-_R_a_">
    [data-fsui-style~="_R_6_"]{--slider-start:0%!important;--slider-end:30%!important;--slider-value-0:30%!important}
    [data-fsui-style~="_R_a_"]{--progress-value:60%!important}
  </style>
</head>
<div class="slider" data-fsui-style="_R_6_">…</div>
```

- The part renders `<style href="fsui-v-<id>" precedence="fsui-values" nonce={nonce}>` with the
  single rule `[data-fsui-style~="<id>"] { … }`, `<id>` being an id of its own (from `useId()`:
  the Root's, a Tab's), and adds `<id>` to its `data-fsui-style` tokens. Rendered exactly while the `style` is withheld, like the
  tokens.
- **It is in the first paint, also in a streamed boundary** (probed, Chromium 156 and Firefox
  157, `memo/architect/probes-231/run2.mjs`). Fizz writes the shell's rules into `<head>` (one
  element per precedence, so one for all instances) and a late boundary's rule next to its
  hidden segment as `media="not all"`, which the reveal script moves into `<head>` before it
  shows the segment. Nothing suspends: an inline `<style>` has nothing to load (React holds a
  reveal or a commit only for `<link rel="stylesheet" precedence>`). Hydration finds the
  element by `href` and inserts nothing; no violation, no warning.
- **A rule that stays is dead.** React never removes a hoisted style, so the rules outlive
  hydration. They match nothing from then on, because the part's token is gone: a value that
  later changes or disappears (a Progress that becomes indeterminate) is the inline style's
  alone (probed: the property is unset after the inline entry is removed). The cost is one
  unmatched rule per server-rendered instance for the life of the document; client navigation
  adds none, since a part mounted on the client never withholds.
- **Only what the library built goes into the text.** A `style` attribute confines a value to
  one declaration; a stylesheet does not (`}` ends the rule). So the rule carries the part's
  library entries that no recipe covers and nothing else: property names the library spells,
  values it formats from numbers and from identifiers it has already made safe (`useId`, the
  Tabs `slug`). The serialiser refuses a value outside
  `[\w\s.,%()+*/#-]`, and one that contains `/*` or `*/` (in a shared element an unclosed
  comment would swallow the rules of the instances after it); the entry then waits for
  hydration, with a development warning. This is a guard against a future entry, not a path any current one takes. **The consumer's `style`
  is never serialised**: it waits for hydration.
- **No nonce, no value rules.** The text differs per page, so there is no hash for
  `STYLE_SHA256`: under a hash-based policy (a statically generated site) the values arrive at
  hydration. The same holds when Fizz drops the element (a `nonce.style` that differs from the
  provider's).
- Two server renders that share `useId` values in one document would share a rule; that is the
  host requirement Progress already has (`identifierPrefix` per Flight payload,
  `design/components/progress.md` decision 8).

| Part | Values | Before hydration with a nonce | Without one |
| --- | --- | --- | --- |
| `Slider.Root`, `Slider.Thumb` | `--slider-start`, `--slider-end`, `--slider-value-<i>`, `--slider-value` | applied | the consumer's `var()` fallbacks |
| `Progress.Root`, `Meter.Root` | `--progress-value`; `--meter-value`, `--meter-low`, `--meter-high`, `--meter-optimum` | applied | the consumer's `var()` fallbacks |
| `Tabs.Tab`, `Tabs.Indicator` | `anchor-name`, `position-anchor` | applied | the Indicator is not anchored |
| `Tooltip.Trigger`, `HoverCard.Trigger` with `experimental_interestFor` | `interest-delay-start`, `interest-delay-end` | applied | the browser's delays |
| any part | the consumer's own `style` | not applied | not applied |

`Menu.Popup`'s point placement and Drawer's swipe properties are written after a client
interaction and are in neither table.

**Not `use(browser())`.** react-dom 19.3's `browser()` makes the server render the nearest
Suspense boundary's fallback and leaves the subtree to the browser, where it is rendered with
its inline style in its first commit (probed: never in the document without it, no
`onRecoverableError`). The library does not use it for this: it needs a Suspense boundary (the
server render fails without one), which the library would have to add around a part and which
would then catch what suspends inside; the part's markup leaves the server HTML (its label, its
form value, a JS-free interaction, conventions 7.3); and the boundary is client-rendered, not
hydrated, with a fallback-to-content swap in place of a first paint that is already right. A
consumer under a hash-based policy who prefers "absent until ready" over "`var()` fallback until
hydration" can wrap a part in their own `<Suspense>` and a component that calls
`use(browser())`; the docs show it.

**Why a switch, and why opt-in.** A policy with `style-src-attr 'unsafe-inline'` (what a nonce
for `<style>` elements usually sits next to) needs none of this, and under `"after-hydration"`
it would pay a second render per part and lose the consumer's own `style` before hydration, so
`nonce` alone does not turn it on. The library does
not detect a blocked attribute either: the read is a style read per part, and a probe write
would itself be reported as a violation.

**Implementers.**

- A part passes its library style to the shared render hook as two options beside the
  consumer's `style`: `styleRecipe`, the **recipe constants** that apply (each one carries its
  token and its entries, so the hook derives both the inline entries and the tokens from it and
  needs no token table), and `libraryStyle`, the entries **no recipe covers** (the values). The
  hook merges `libraryStyle` (the values), then the recipe entries, then the consumer's `style`,
  then a `render` element's own; a value and a recipe never set the same property, so the order
  of the first two decides nothing (which replaces the per-part
  `(s) => ({ ...library, ...resolveStateValue(style, s) })`). It reads the provider, decides
  "withheld" with
  `useSyncExternalStore(noop, () => false, () => mode === "after-hydration" && hasStyle)`
  (`hasStyle`: the part has library entries or a `style` prop or a `render` element, so a part
  with nothing to apply does not render twice), and renders either the `style` or the
  `data-fsui-style` tokens. The hook subscribes only under `"after-hydration"`: without a
  provider, or under `"always"`, it calls no `useSyncExternalStore` (the mode is fixed at
  mount, so the branch never changes for a mounted part).
- **Every client part takes the decision from that one hook.** A part that returns `null`
  before it renders (`Avatar.Image`, `Avatar.Fallback`: a function `render` must not run then)
  cannot go through the render hook; it calls the decision hook itself, before the early
  return, and hands the result to `renderElement`. No part decides any other way.
- An element a part renders itself (the hidden controls, the Slider's range input) takes its
  two props from the same decision through one shared hook.
- A directive-free Root with library entries (`Progress.Root`, `Meter.Root`) cannot read the
  provider when a Server Component renders it. It renders its element without the library
  entries and hands it to one shared client component that applies the rule to the finished
  element (it resolves a lazy element as `renderElement` does for `render`). Importing that
  component is covered by 7.1's second exception, as amended.
- The value rule comes from the same decision: the hook serialises the library entries that the
  part's recipes do not cover, under an id the part passes (only the value-bearing parts need
  one, and most have it already; the hook adds no `useId()` to the others), and renders the
  `<style>` beside the element as `Tooltip.Trigger` renders its skip-delay rule, never in its
  children. The shared client component of the directive-free Roots does the same.
- **What the hook returns keeps its shape across the hydration flip.** The rule exists only
  while withheld, but "rule beside the element" and "the element alone" are different trees: a
  switch between them makes React unmount the part's element and mount a new one (focus, a
  native input's state, an open popover lost). So whenever a rule could be rendered (the mode is
  `"after-hydration"`, there is a nonce and the part passed an id; none of the three changes at
  hydration) the hook returns the pair in the same positions, with `null` in the rule's place
  once the style is applied. Otherwise it returns the element alone, as in the default mode.
- A new library style is either a recipe or a value in the table above; the SSR sweep row
  (10.1 "Strict style attributes") fails on a `style` attribute that reaches the HTML.


## 13. Anchored placement

Applies to every part that places a top-layer element against an anchor: Tooltip, Popover and
Menu `Popup` (the `side` / `align` matrix), Combobox `Popup` (fixed keywords) and the Select
docs recipe for `::picker(select)`; and to the one part placed at a point (Menu's context
open). `docs/research/positioning-wave11.md` holds the binding verdicts.

### 13.1 Keyword policy

The browser places the popup (vision principle 5); the library emits `position-area` and
`position-try-fallbacks` inline and reads nothing to choose them. Three rules follow from how
the spec resolves keywords on a top-layer element (css-anchor-position-1 §3.1.2: a **plain**
logical keyword refers to the writing mode of the **containing block**, which for a popover in
the top layer is the initial containing block, so the root's direction; a **`self-*`** keyword
refers to the popup's **own** writing mode, which it inherits from its DOM parent):

1. **Never a plain logical keyword** (`block-end`, `span-inline-end`, `end`) on a top-layer
   popup. It ignores a `dir="rtl"` container and the CSSWG resolved this is intended
   (w3c/csswg-drafts#13734; #13738 moved the customizable-select picker to `self-*` for the
   same reason). The physical keywords (`top`, `span-right`) and the `self-*` group are the
   library's whole vocabulary.
2. **Direction-following placement uses `self-*` keywords, never a JS read of `direction` to
   pick physical ones.** The popup inherits `direction` from the DOM parent the consumer
   rendered it in, so `self-x-end` is "the popup's inline-end" with no script, no stale value
   when `dir` changes, and the right answer on the server. (The exception is a popup with no
   anchor, 13.4: insets have no `self-*` form.)
3. **Keyword groups cannot be mixed.** `block-end span-self-inline-end` and `bottom span-end`
   are invalid and dropped at parse time. Valid pairs are one group each: physical with
   `self-x-*` / `self-y-*` (`bottom span-self-x-end`, `self-x-end span-bottom`), or
   `self-block-*` with `span-self-inline-*` (`self-block-end span-self-inline-end`). The
   combobox note "Firefox lacks `span-self-inline-end`" was this trap, not an engine gap: BCD
   lists every `self-*` keyword in Chrome 129+, Firefox 147+, Safari 26+.

The matrix the shared helper (`internal/overlay/anchor-position.ts`, directive-free) emits, assuming
`horizontal-tb` (the library does not design for vertical writing modes; `block-start` /
`block-end` would add nothing over `top` / `bottom` there):

```ts
export type AnchorSide = "top" | "bottom" | "left" | "right" | "inline-start" | "inline-end";
export type PhysicalSide = "top" | "bottom" | "left" | "right";
export type AnchorAlign = "start" | "center" | "end";
export function positionArea(side: AnchorSide, align: AnchorAlign): string;
```

| `side` \ `align` | `start` | `center` | `end` |
| --- | --- | --- | --- |
| `top` | `top span-self-x-end` | `top` | `top span-self-x-start` |
| `bottom` | `bottom span-self-x-end` | `bottom` | `bottom span-self-x-start` |
| `left` | `left span-bottom` | `left` | `left span-top` |
| `right` | `right span-bottom` | `right` | `right span-top` |
| `inline-start` | `self-x-start span-bottom` | `self-x-start` | `self-x-start span-top` |
| `inline-end` | `self-x-end span-bottom` | `self-x-end` | `self-x-end span-top` |

- **`side`**: `top` / `bottom` / `left` / `right` are physical. `inline-start` /
  `inline-end` follow the popup's direction: `inline-end` is the right of the anchor in
  LTR and its left in RTL. Menu's submenu default is `inline-end`, so the submenu opens on the
  side the already-mirrored ArrowRight / ArrowLeft keys point to. Vertical logical sides are
  not offered (see above).
- **`align`** on a horizontal side (`top` / `bottom`) is **inline-relative**: `start` aligns
  the popup's inline-start edge with the anchor's (`span-self-x-end`: the popup spans toward
  the popup's inline-end), `end` the inline-end edges. On a vertical or inline side it is
  block-relative and physical: `start` aligns the top edges (`span-bottom`), `end` the bottom
  edges. In an LTR document this equals a physical matrix; under RTL, `start` / `end` are
  mirrored, as a reader of "start" expects and as React Aria and the direction-aware Floating
  UI libraries do.
- **`center`** is the single-keyword form (the span-all cell is `anchor-center` aligned).
- `position-try-fallbacks` is `flip-block, flip-inline, flip-block flip-inline` (
  `flip-inline` for a submenu). The `flip-*` tactics flip the containing block's axes, which in
  `horizontal-tb` are the x and y axes whatever the direction, so they apply to `self-x-*`
  tokens too (verified: `self-x-end span-bottom` flips to `self-x-start span-top`).
- **Combobox** uses the fixed `self-block-end span-self-inline-end` with `flip-block` (no
  `side` / `align`); **Select**'s docs recipe for `::picker(select)` uses the same spelling.

### 13.2 Resolved placement: `data-side` is where the popup is

`data-side` / `data-align` and `state.side` / `state.align` are the **resolved placement while
the popup is shown** and the requested values otherwise (on the server, while closed, and when
the computed value cannot be mapped). One vocabulary: there is no second attribute
(`data-resolved-side`). It is observation, not positioning: every engine reports the applied
`position-try-fallbacks` option in `getComputedStyle(popup).positionArea`
(`docs/research/positioning-wave11.md` 1), and the browser still places the popup.

**The parser**, `parsePositionArea(value, selfDirection, rootDirection, writingMode)` in
`internal/overlay/anchor-position.ts`, is pure and total (`null`, never a throw) and is only run on a
shown popup. In `horizontal-tb` it maps the full keyword grammar:

- The side token is the one that is neither `center`, `span-all` nor `span-*`. Physical tokens
  map directly; `self-x-*` / `self-inline-*` through the popup's computed `direction`;
  `x-*` / `inline-*` through the root's (`rootDirection` may be a function, called only when
  such a token appears: a consumer `style` override may use them); `y-*` / `block-*` /
  `self-block-*` and a bare `start` / `end` / `self-start` / `self-end` in first position are
  the block axis (`top` / `bottom`).
- The align token is the `span-*` token, mapped to a physical direction the same way, then to
  `start` / `end` relative to the side's cross axis (horizontal side: the popup's inline-end is
  `start`; vertical side: bottom is `start`). No span token, `center` or `span-all` is `center`.
- Engines serialise in grammar order and in short logical forms (`span-left top`,
  `self-end span-self-end`, `span-self-x-end bottom`; Firefox writes a flipped single keyword
  as `span-all bottom` where Chromium writes `bottom`). The jsdom row feeds the parser these
  strings.
- `none`, an empty value, a `writingMode` other than `horizontal-tb`, or an unknown token gives
  `null`: the part keeps the requested values.

**The observer**, `useResolvedPlacement({ side, align }) → { side, align, ref }`
(`internal/overlay/use-resolved-placement.ts`), is shared by Tooltip, Popover and Menu. The part merges
`ref` into its popup's ref and renders the returned values. The hook's comments hold the
mechanism; the rules are:

- **Sources.** A `ResizeObserver` on the popup from mount (hidden to shown is a resize,
  delivered before paint, so the first painted frame carries the resolved side; a content
  resize reads again; hidden again resets). `toggle` on the popup (open: read and install the
  two listeners below; closed: remove them and reset; it also drives the jsdom row, which has
  no `ResizeObserver`). While shown: `scroll` on the document (capture, passive) and `resize`
  on the window.
- **Each `scroll` / `resize` reads at once and again in the next two animation frames**
  (coalesced; a scroll during a pending pair re-runs it at the end). Engines apply
  scroll-dependent anchoring one frame after the `scroll` event and the timing is unspecified
  (css-anchor-position-1 §3.3), so the frame reads are the mechanism, not an engine special
  case.
- **`data-side` reports what is applied; the library never forces a re-choice.** Every engine
  re-chooses an option that a scroll made overflow (§6.5; Chromium before 159 kept it for a
  top-layer popover with a non-auto block inset, such as the UA's `inset: 0`, #92); should one
  keep it, the attribute still reports the applied side.
- **Write.** `useSyncLaneState` in the part (`internal/use-sync-lane-state.ts`), never
  `flushSync` (conventions 5.5, #227): React renders an external store's change in the sync
  lane, scheduled in a microtask, so a write from the observer or an event path commits right
  after the callback and the attribute lands before paint; while a view transition's commit is
  pending React holds it and runs it right after, instead of skipping the transition (the hide
  write of a submenu's logical side during an item's activation did that). The layout effect that
  re-reads when the request changes writes the same state. Before the store is subscribed (a
  popup mounted and shown in one transition commit, whose passive effects wait for a paint) a
  write from a native callback re-renders through `flushSyncOutsideViewTransition`: `flushSync`
  outside a view transition, a plain update inside one, where the new state is a live image and
  the attribute lands a task later. Written only when `side` or `align` changed (3.5); the state is
  `null` while not shown and when the parsed pair equals the request. A popup hidden but still
  rendered (exit animation) keeps the resolved value until its box goes.
- **Render cost.** A popup with a physical `side` that opens without flipping costs no render
  (Tooltip's "no React work per hover", tooltip.md 4.1); a flip costs one render on open and
  one on close. A logical `side` (`inline-start` / `inline-end`) always costs that pair,
  because the physical `data-side` never equals the logical request (Menu's submenus pay it by
  default; a jsdom render-count row pins it). "Only when changed" also ends the
  `ResizeObserver` loop a consumer's `[data-side]` padding rule could start.
- **Idle** with `side={null}` (the stylesheet owns placement) and for a point-placed menu: no
  reads, nothing emitted.
- The hook attaches native listeners through the ref (7.4) and is independent of the trigger
  mechanism: it runs on Tooltip's native `interestfor` path too, where the interaction effect
  attaches nothing.

**Gap recipes must be symmetric** (documented on the component pages). `flip-block` /
`flip-inline` swap the popup's own margins along the flipped axis, so a **one-sided margin
keyed on the resolved `data-side` is the one wrong form**: after a flip it lands on the far
edge and the gap against the trigger is 0. The two correct forms:

1. **A static margin on the requested edge, not keyed on `data-side`** (preferred when a class
   knows its `side`): `margin-block-start: 6px` for a popover below its trigger,
   `margin-inline-start: 2px` for a submenu. The flip swaps it, it is present at the first
   layout, and it never triggers a re-choice.
2. **A symmetric margin along the side's axis keyed on `data-side`**, when one class serves
   several sides: `margin-block: 6px` for `top` / `bottom`, `margin-inline: 2px` for `left` /
   `right` **and for the closed values `inline-start` / `inline-end`** (a logical side carries
   them until the observer writes; without those keys the write is a margin change that re-runs
   the choice, §6.5.1, and can trip a "ResizeObserver loop" error). This form flips a few
   pixels early (the far margin is part of the overflow test).

An **Arrow** is unaffected: the insets of a child are not part of the option.

Limits, documented:

- An anchor that moves through a layout shift with no scroll or resize is not observed; the
  next scroll corrects it.
- After a scroll-driven flip **one frame is painted with the old `data-side`** (the write
  follows the second-frame read). The show path has no such frame.
- `@starting-style` is computed before the observer's write, so an entry animation keyed on
  `data-side` starts from the **requested** side's values on a flipped open. Key entry
  animations on something direction-neutral (opacity, scale); the exit uses the resolved
  values.
- Chromium's anchored container queries (`@container anchored(fallback: …)`) are a documented
  consumer recipe for `side={null}`, not library code (Chromium-only).

### 13.3 The Firefox parent-direction bug (Mozilla 2019601)

When the popup's **parent box** has a different `direction` from the root (an RTL island in an
LTR page, or an LTR island in an RTL page; `display: contents` ancestors do not count), Firefox
applies the inline-axis alignment offset of any `position-area` cell mirrored, **physical
keywords included**: `bottom span-right` under a 300..500 px anchor lands at −80 instead of
300. Every anchored FUNSTACK popup rendered inside such an island is misplaced in Firefox
today, independently of the keyword change above; the block axis and `anchor()` insets (the
point-placed menu) are unaffected.

- **No workaround ships.** `anchor()` insets fix `start` / `end` but not `center`
  (`anchor-center` is broken too), and a wrapper box with the root's direction changes layout
  and cannot be chosen on the server. One engine's bug does not earn a fallback (vision, browser
  support policy).
- **Tests assert the degradation.** `src/__tests__/engine.ts` gains
  `anchorPositionHonoursParentDirection`, a synchronous runtime probe (an RTL `div` holding a
  physical-keyword popover shown against an anchor inside it; `true` when the inline edge lands
  where the keyword says). Container-RTL browser rows branch on it, assert the mirrored
  placement where it is `true` and the documented misplacement where it is `false`, with a
  comment naming the bug, so the day Firefox fixes it the row fails and the branch is deleted.
  `browserName === "firefox"` is not used: Playwright's Firefox may be ahead of the release.
- **Human task** (never filed from an agent): comment on Mozilla 2019601 with the reduction
  in `docs/research/positioning-wave11.md` ("Upstream reports"), and suggest duplicating
  2050071 into it. Tracked as this repository's issue **#89**; cite it from tests and docs.

### 13.4 Placement at a point and direction

A popup with **no anchor** (Menu's context open, `design/components/context-menu.md` 4) is
placed with insets, which have no `self-*` form, so this is the one place the library reads
`direction` in JS: `getComputedStyle(popup).direction` (`isRtl(popup)` in `menu-dom.ts`), read
**once per open and per move** by the region's `openAt` and stored in the placement record,
so the Popup's inline style stays a pure function of state and the server never reads anything.
The popup's direction, not the region's or the OS locale's: a native RTL context menu opens to
the left of the pointer because the **UI** is RTL (Chromium Views `base::i18n::IsRTL()`, Gecko's
chrome document, GTK's `default:RTL`, AppKit's layout direction; no platform reads the page's
`dir`), and for an in-page menu the content direction is the counterpart, since it governs how
the items read. In RTL the menu's **right** edge sits at the point (`right: calc(100% -
var(--menu-point-x)); left: auto`) and the shipped `@position-try` options are mirrored
(`--fsui-menu-right`, `--fsui-menu-up-right`, section 12: five options in all). The Firefox bug
of 13.3 does not apply to insets.

### 13.5 Migration (0.1.0-alpha.9)

Moved to `design/CHANGELOG.md` (part "conventions.md: 13.5 migration note"): a release note, not a rule.
