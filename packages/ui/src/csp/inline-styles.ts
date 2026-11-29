// The inline-style stand-in stylesheet (design/placement.md 12.1): one rule per constant recipe,
// `[data-fsui-style~="<token>"]{…!important}`, built from the same constants the parts take their
// inline entries from. Rendered by `<CSPProvider inlineStyles="after-hydration">` only. No
// "use client" directive: constants only (conventions 7.1).
import { CONSTANT_RECIPES, tokenRule } from "../internal/inline-style-recipes.js";
import { placementRecipes } from "../internal/overlay/anchor-position.js";

export { INLINE_STYLES_HREF } from "../internal/shipped-styles.js";

/**
 * The stand-in stylesheet's text. Constant, so its SHA-256 is an entry of `STYLE_SHA256`.
 * Matches only elements the library marks with `data-fsui-style`, which a part renders exactly
 * while it withholds its `style` (before its hydration): it adds no declaration the default mode
 * does not render inline.
 */
export const INLINE_STYLES_RULES =
  "/* @funstack/ui: inline-style stand-in. Functional only: the library's constant inline " +
  "styles until each part hydrates. */\n" +
  [...CONSTANT_RECIPES, ...placementRecipes()]
    .map((recipe) => tokenRule(recipe.token, recipe.style))
    .join("\n") +
  "\n";
