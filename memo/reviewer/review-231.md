# Review: dev/231, `<CSPProvider inlineStyles="after-hydration">`

Branch `origin/dev/231` at 6c8ee758 (4 commits on 330c299b). Design: placement 12.1, conventions
decision 13 / 1.3 / 7.1, testing 10.1 "Strict style attributes", CHANGELOG "2026-11-29, #231" plus
addendum and addendum 2. Developer notes: `memo/developer/issue-231.md`.

**Verdict: needs rework (one blocking issue, small fix), then acceptable.** The design is followed
row by row, the value guard holds, and the hash and the docs are right. With a nonce, though, every
part that has a value rule is remounted right after it hydrates.

## What I ran

- jsdom: 141 files, 6429 passed (after `pnpm --filter @funstack/ui build`; without a build the
  dist-dependent package test fails, which is unrelated). `typecheck`, `lint`, `format:check` pass.
- `csp-strict.browser.test.tsx` with `FUNSTACK_BROWSERS=chromium,firefox`: 6/6 pass.
- Scratch (not committed):
  - DOM node identity across hydration, `===` before and after `hydrateRoot`, for Progress,
    Slider Root / Track / Thumb, Tabs List / Tab / Indicator and Popover Popup. Modes: default,
    strict without a nonce, strict with a nonce.
  - Default-mode `renderToString` of `StrictStyleSweep` on the merge base vs the branch, bare and
    inside `<CSPProvider nonce>`.
  - SHA-256 of `INLINE_STYLES_RULES`: `8UCc6/fz…EXqg=`, which matches `STYLE_SHA256`. 3454 bytes.

## Blocking

### B1. With a nonce, a value part's element is remounted after its hydration

Where:
- `packages/ui/src/internal/use-render.tsx:73`
- `packages/ui/src/internal/inline-styled.tsx:42`
- also through `tooltip/tooltip-trigger.tsx:143`, which nests the hook's result in its own
  fragment

The hydration render returns `<>{rule}{element}</>`. The render after it (client snapshot,
`withheld === undefined`) returns `element` alone. React reconciles a single element against the
old array with `reconcileSingleElement`. The first old child (the hoistable `<style>`, key `null`)
matches the key but not the type, so React deletes every remaining child and mounts a new element.

Measured in the scratch test: under `inlineStyles="after-hydration"` with `nonce="abc"`, the
server DOM node is replaced after hydration for:
- `Progress.Root`;
- `Slider.Root`, and with it the Track and Thumb;
- `Tabs.Tab`;
- `Tabs.Indicator`.

Unaffected: `Popover.Popup`, `Tabs.List`, every part in the default mode, and every part in strict
mode without a nonce.

Why it matters:
- the hydrated DOM is thrown away and a client-rendered copy replaces it;
- state below the element is lost (Slider Thumbs, the consumer's components inside a Tab or a
  Slider Root);
- focus is lost if the user focused a Tab or a Thumb before hydration;
- effects and refs run twice;
- 12.1's promise "a consumer's CSS `transition` ... runs at that moment" does not hold, because a
  new element has no previous value to transition from.

No test can see it: the suite and the browser row query the element again after hydration
(`__tests__/strict-style-suite.tsx:152-161`, `csp-strict.browser.test.tsx` "after hydrateRoot"),
and a remount logs nothing.

Fix: keep the shape stable across the two renders. Return the fragment whenever the part *can*
have a rule, that is `inlineStyles === "after-hydration" && nonce !== undefined && styleId !==
undefined`, with `rule ?? null` in the first slot. The same in `InlineStyled`. That condition does
not change at hydration.

Do not make it unconditional: in the default mode an array child changes the `useId` path of
everything below (see S1). I checked this approach in scratch, and identity holds in all three
modes.

Add the identity assertion to `describeStrictStyle`'s hydration row (and ideally to the browser
row): keep `find(container)` from before `render(..., { hydrate: true })` and compare it after.

## Should-fix

### S1. `<CSPProvider>` in the default mode changes every `useId` below it

Where: `packages/ui/src/csp/csp-provider.tsx:50`

`<CSPContext>{cond ? <style/> : null}{children}</CSPContext>` makes `children` an array child even
under `"always"`, so Fizz and the client fork the tree id. Measured: inside `<CSPProvider
nonce="n">`, the default-mode sweep's ids all change against the base (`_R_1_` becomes `_R_6_`,
and so on).

This is harmless for hydration, because both sides agree. But it contradicts "Not breaking: the
default mode's HTML is unchanged" (CHANGELOG #231) and the task's byte-identical check. It also
changes ids that consumers may snapshot.

Fix: render `children` alone unless the mode is `"after-hydration"`.

### S2. Default-mode `Slider.Thumb` style order changed

Where: `packages/ui/src/slider/slider-thumb.tsx:292-295`

The thumb was `--slider-value:30%;touch-action:pan-y` and is now
`touch-action:pan-y;--slider-value:30%`, because recipes merge before `libraryStyle`. The result
is semantically identical, but it is the only other byte difference in the default mode (no
provider). Either accept it and say so in the memo or the changelog, or put `touch-action` back
after the value. Recording it is enough.

## Nits

- **N1. The serialiser allows `/` and `*`** (`internal/inline-style-recipes.ts:188`). `/*` in one
  value comments out the following instances' rules in the shared `fsui-values` element. It cannot
  form a declaration, because `:`, `;`, `{`, `}`, `<`, `"` and `\` are refused. No current value
  contains `/*`. The guard is exactly the design's character set, so a change would be a design
  amendment. Optional: refuse the sequences `/*` and `*/`.
- **N2. The refusal warning names the property even when the id is refused** (`:213`). Its key is
  `value-rule:${name}`. Mention the id when `SAFE_ID` fails.
- **N3. An extra render with nothing to apply** (`multi-select/multi-select-trigger.tsx:284`).
  `useInlineStyle(VALIDITY_RECIPE)` runs whether or not `required`, so a non-required
  MultiSelect.Trigger subscribes with `hasStyle` true and renders once more after hydration.
  The same happens in `Slider.Thumb` when `!inRange`. This is the cost the design's `hasStyle`
  meant to avoid. Pass `required` and `inRange` into the hook's decision, or accept it.
- **N4. `UNITLESS` is a subset of react-dom's list** (`internal/inline-style-recipes.ts:153`).
  Correct for every current recipe and value, all of which are strings or `0`. A comment saying
  that the recipe-equals-inline row catches a future numeric entry would help.

## Checked and fine

- **Inventory conformance:**
  - Every row of the CHANGELOG inventory is converted: placement Popups via
    `useAnchoredPlacement().styleRecipe`, the listbox, ContextTrigger, Drawer swipe, Slider
    Track / Thumb / input, the hidden controls, OTP, Accordion / Collapsible, the value parts.
  - Grepping `style` merges across `packages/ui/src` finds no remaining per-part
    `{ ...library, ...resolveStateValue(style) }`.
  - The only other library `style` is the Toast Viewport anchor (`display: contents`), rendered
    only when `host !== null`, which is client-only.
  - `renderElement` direct callers: Separator and NavigationMenu Root / List (exempt), Avatar
    (deviation, behaviour identical), and the directive-free Roots via `InlineStyled`.
- **The decision:** `useSyncExternalStore(noop, () => false, strict ? () => true : () => false)`
  per part.
  - A late boundary withholds until its own hydration (row in `use-inline-style.test.tsx`).
  - A client mount never withholds (per-part row).
  - StrictMode logs nothing.
  - A `render` element's `style` and a function-form `render` getting `props.style` `undefined`
    are both tested.
  - `data-fsui-style` is owned in both modes.
- **Value sources:**
  - Slider and Progress / Meter values are formatted percentages.
  - Tabs anchor names come from `useId` plus `slug()`, which is injective over `[A-Za-z0-9-]`.
  - Tooltip / HoverCard delays are numbers (`ms`, `calc(... var(--fsui-tooltip-warm, 0))`).
  - The consumer's `style` never reaches `valueRule`: `values` is always `libraryStyle` (tested).
- **Rule ids:**
  - All ids derive from `useId`: Root id, `tabId`, `${rootId}-indicator`, `${popupId}-trigger`,
    and the Thumb's new `useId`.
  - They start with `_`, so they cannot collide with a recipe token.
  - `SAFE_ID` guards a custom `identifierPrefix`.
- **Nonce:** the value rules exist only with a nonce, which is forwarded on every `<style>`.
  Without one the stand-in still renders (hash) and there are no ids (tested).
- **Hash and `!important`:**
  - The third `STYLE_SHA256` entry matches the shipped text, and the docs copy is checked against
    the hash (`csp-inline-styles.test.ts`).
  - The stand-in renders only under `"after-hydration"`.
  - Its selectors match only `data-fsui-style`, which is rendered only while withheld, so it cannot
    affect the default mode (tested: no `fsui-inline`, `fsui-values` or `data-fsui-style` in
    default HTML).
- **Tests would fail without the change:** the sweep, the per-part rows, the serialiser rows and
  the browser row all assert things only the new mode produces. What they miss is B1.
- **Docs:**
  - The CSP page has the probed engine table, the switch, both 12.1 tables, the stand-in text, the
    third hash and the example header, the `use(browser())` pattern, the Vite `csp-nonce` note and
    "the nonce must stay the document's".
  - The props table has `inlineStyles`.
  - The React Router page and the ContextMenu note are updated.
  - Skill item 22 is accurate.
  - The page says about 3.5 kB, correctly; the design's "about 1.5 kB" is stale, which is worth a
    one-word design fix.
- **Developer deviations** (memo): all reasonable. `styleRecipe` as constants avoids a lookup
  table across layers. Avatar's `useWithheld` before the early return is the same decision. The
  `Dialog.Trigger` `ownerDocument` fix is correct.
