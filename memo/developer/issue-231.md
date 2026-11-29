# Issue #231: `<CSPProvider inlineStyles="after-hydration">`

Design: placement 12.1; CHANGELOG "2026-11-29, #231" (+ addendum, addendum 2). Branch `dev/231`.

## Plan / internal API decisions

- `internal/inline-style-recipes.ts` (flat, directive-free): `StyleRecipe { token, style }`,
  the constant recipes, the CSS serialiser and the value-rule builder (character guard).
- Placement recipes (`area-*`, `flip`, `flip-inline`) in `internal/overlay/anchor-position.ts`
  next to `positionArea` (a flat module cannot import overlay/).
- The stand-in stylesheet text is built in `csp/inline-styles.ts` (outside internal/, so it may
  import both layers); only the provider imports it.
- `useRender` options: `libraryStyle` (entries no recipe covers: values) and `styleRecipe`
  (the recipe **constants**, tokens derived from them) instead of a token string: the hook then
  knows which entries a recipe covers without a token lookup table. Inline style =
  recipes' entries, then `libraryStyle`, then consumer `style`, then render element's `style`.
- OTPField Input / Slot keep their style owned (in `libraryProps`, wins over the consumer's) as
  before; the withheld rule drops the whole merged style anyway.
