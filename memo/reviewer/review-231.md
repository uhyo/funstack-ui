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

## Round 2

Reviewed `git diff 6c8ee758 origin/dev/231` (head cd4cc61d) and the design amendments on
`origin/design/231b` (dafccd2e).

**Verdict: acceptable.** B1, S1, S2 and N1–N4 are fixed. There is nothing blocking. One should-fix
is in the design text, where the code and the amended merge order disagree. Two nits remain.

### What I ran

- `csp-strict.browser.test.tsx` on Chromium and Firefox: 6/6 pass. WebKit is not installed here;
  CI 46273648314 covers it.
- **Identity rows against the old shape.** I restored `internal/use-render.tsx` and
  `internal/inline-styled.tsx` from 6c8ee758 and ran the progress, meter, slider, tabs, tooltip
  and hover-card files. 14 rows fail, every one of them "hydration (nonce abc) ... keeps the
  server's node": Meter.Root, Progress.Root, HoverCard.Trigger, Tooltip.Trigger, Tabs.Tab,
  Tabs.Indicator, and Slider Root, Track, Thumb and range input in both orientations. The
  nonce-undefined rows pass, as they should. So the rows detect B1.
- **Snapshot provenance.** I made a worktree at 330c299b and copied in the head's
  `strict-style-sweep.tsx` (unchanged since 6c8ee758), `default-mode-html.test.tsx` and both
  `__snapshots__/*.txt`. With `CI=1`, so a mismatch fails instead of writing, both rows pass at
  the base and both pass at the head. The snapshots therefore are the base's output. They are not
  trivial: 38 `style="` attributes, and the provider snapshot keeps `_R_1_` and equals the bare
  one.

### Question 1: is B1's condition stable?

`mayRenderValueRule` checks three things: the mode is `"after-hydration"`, a nonce is set and
`styleId` is set.

- **Between the hydration render and the render after it:** stable. All three come from the
  client's context and props; `useId` is stable and the `styleId` sources are props-derived.
- **When a prop changes later** (Tooltip `disabled`, `experimental_interestFor` toggled): the
  condition flips, but this does not remount. Probed with client mounts under strict mode with a
  nonce. While no rule is rendered, `[null, element]` produces one fiber at index 1 with key
  `null`, and a bare `element` reconciles onto it. Only a *present* rule makes the two shapes
  differ, and a rule exists only while withheld, which is never after hydration.
- **Server has a nonce, the client does not** (a misconfiguration): no remount, the node is the
  same. But React logs "A tree hydrated but some attributes ... didn't match", because the
  client's tokens lack the value rule's id. See N6.

### Question 4: can the WebKit excusal hide a real violation?

No. Both rows compare exact counts:

- Default row: non-SELECT violations must equal `serverStyled - styledSelects`, and SELECT
  violations must equal `styledSelects + perSelect * selects`.
- Switched row: no non-SELECT violation (checked again at the end of the row), exactly
  `perSelect * selects` on SELECT targets, and separately `querySelector("[style]") === null`.

A library `style` on a `<select>` adds one violation and fails the count. The style check fails
it independently in the switched mode. WebKit's reports also do not coalesce: the default sweep
has a styled validity `<select>`, and the default row is green on WebKit in CI.

### Should-fix

- **S3. The amended merge order disagrees with the code.**
  - placement 12.1 "Implementers" (design/231b) says "recipe entries, then `libraryStyle`, then
    the consumer's `style`". The CHANGELOG "implemented" note item 1 says the same.
  - The code, after S2, does `{ ...libraryStyle, ...recipeStyle(styleRecipe), ...consumerStyle }`
    (`internal/render-element.ts`, the comment "Values first").
  - Behaviour is the same, because the two never share a property. But the design states the
    current rule.
  - Fix: the architect amends 12.1 to "values, then recipes (disjoint; this order keeps the
    default mode's HTML)" and adds a changelog entry. An existing entry is never edited.

### Nits

- **N5. The intermittent `style-src-elem` is unexplained.** `memo/developer/cross-engine.md`
  records one `style-src-elem` on `#document` (line 5, column 30) in an early WebKit diagnostic
  run, which did not recur. The switched row now fails on any non-SELECT violation and prints its
  source, which is the right guard. If it recurs, a nonce-less library `<style>` is the first
  suspect.
- **N6. The docs do not say the client needs the same nonce.** Under `"after-hydration"`, the
  client's `<CSPProvider>` must receive the server's nonce: the same value, not `undefined`.
  Otherwise every value part logs a hydration attribute mismatch in development. The CSP page says
  the nonce "must stay the document's for its whole life", but not that the hydrating render
  needs it. In an SSR app without RSC that is easy to miss. One sentence in the props table or the
  switch section would cover it.
- **WebKit `<select>` violation.** Worth a GitHub issue in this repo, so a human can decide
  whether to report it upstream (WebKit bugzilla). The memo and the docs paragraph record it, but
  no issue exists.

### Design amendments checked (design/231b)

Everything except S3's merge order matches the code:

- OTPField's owned style is unchanged.
- The stylesheet is 3.4 kB.
- Avatar calls the decision hook before its early return.
- The guard refuses `/*` and `*/`.
- The return shape is stable under the three conditions; the code's `mayRenderValueRule` is
  exactly that rule.
- Testing 10.1 asks for the identity clause for a value part under a nonce, and the `/*` and `*/`
  rows. Both are there.
