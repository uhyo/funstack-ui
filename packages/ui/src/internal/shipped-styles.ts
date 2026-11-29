// Shared by the library's shipped functional stylesheets (conventions 12). No "use client"
// directive: constants only (conventions 7.1).

/**
 * The React stylesheet precedence bucket of the library's functional CSS. Fizz writes every
 * same-precedence `<style>` of one server flush as a single element with the texts concatenated,
 * which would match none of the per-href hashes in `STYLE_SHA256`: at most one shipped stylesheet
 * in this bucket may render during server rendering (today the tooltip skip-delay rule; the menu
 * point rules are client-only). A second one needs a precedence of its own (guard row in
 * `csp/csp.test.tsx`).
 */
export const FSUI_PRECEDENCE = "fsui";

/**
 * The bucket of the inline-style stand-in stylesheet that `<CSPProvider
 * inlineStyles="after-hydration">` renders (placement.md 12.1). It renders during server
 * rendering, so it may not share `FSUI_PRECEDENCE` with the tooltip rule (Fizz would write both
 * as one element, matching no hash): at most one server-rendered stylesheet per bucket, as above.
 */
export const FSUI_INLINE_PRECEDENCE = "fsui-inline";

/** The `href` (dedupe key) of the stand-in stylesheet. */
export const INLINE_STYLES_HREF = "@funstack/ui/inline-styles";

/**
 * The bucket of the per-instance value rules (placement.md 12.1): one `<style href="fsui-v-<id>">`
 * per part that withholds values under a nonce. Fizz writes them as one element per flush; the
 * text differs per page, so this bucket has no `STYLE_SHA256` entry and exists only under a nonce.
 */
export const FSUI_VALUES_PRECEDENCE = "fsui-values";
