"use client";
// The `inlineStyles="after-hydration"` decision of every part (design/placement.md 12.1): the
// element has no `style` in a server render nor in its own hydration render, names its recipes in
// `data-fsui-style` meanwhile and, under a nonce, renders its values as a rule of its own.
import { createElement, use, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import { CSPContext } from "./csp-context.js";
import type { CSPContextValue } from "./csp-context.js";
import { recipeStyle, valueRule } from "./inline-style-recipes.js";
import type { StyleRecipe } from "./inline-style-recipes.js";
import { FSUI_VALUES_PRECEDENCE } from "./shipped-styles.js";

/** The style hook's subscription (nothing changes on the client): exported for a test row. */
export const subscribeNever = () => () => {};
const clientSnapshot = () => false;
const withheldOnServer = () => true;
const shownOnServer = () => false;

/**
 * The provider when this render withholds the part's `style`, else `null`. Withheld exactly in a
 * server render and in this part's hydration render under `inlineStyles="after-hydration"`
 * (`useSyncExternalStore`'s server snapshot, read per part, so a Suspense boundary that hydrates
 * late withholds until its own hydration and a client mount never withholds). React renders the
 * part once more right after its hydration, with the client snapshot, in the sync lane.
 * `hasStyle: false` (nothing to apply) costs no second render.
 *
 * Without a provider or under `"always"` the hook calls `useSyncExternalStore` not at all: the
 * provider's mode is fixed at mount (placement.md 12.1), and a part cannot change providers
 * without remounting, so the hook order of a part is the same for its whole life.
 */
export function useStyleWithheld(hasStyle: boolean): CSPContextValue | null {
  const csp = use(CSPContext);
  if (csp === null || csp.inlineStyles !== "after-hydration") return null;
  // oxlint-disable-next-line react-hooks/rules-of-hooks -- constant per part (see above)
  const withheld = useSyncExternalStore(
    subscribeNever,
    clientSnapshot,
    hasStyle ? withheldOnServer : shownOnServer,
  );
  return withheld ? csp : null;
}

/**
 * Whether a part can render a value rule in some render: the switch is on, there is a nonce and
 * the part has an id. Constant across a part's hydration render and the render after it, so a
 * part that returns `<>{rule}{element}</>` under it keeps that shape (with `null` for the rule)
 * in every render and its element is never remounted. Outside it the part returns the element
 * alone: an array would change the `useId` path below it in the default mode.
 */
export function mayRenderValueRule(
  csp: CSPContextValue | null,
  styleId: string | undefined,
): boolean {
  return (
    csp !== null &&
    csp.inlineStyles === "after-hydration" &&
    csp.nonce !== undefined &&
    styleId !== undefined
  );
}

/** What a part renders in place of a withheld `style`. */
export interface WithheldStyle {
  /** The `data-fsui-style` tokens (recipes, then the value rule's id), `undefined` for none. */
  readonly tokens: string | undefined;
  /** The value rule, rendered beside the element (never in its children); `null` for none. */
  readonly rule: ReactNode;
}

/**
 * The tokens and the value rule of a withheld style. The rule exists only with a nonce (no hash
 * could allow its text), an id, and library entries outside the recipes; `values` are only ever
 * library-built entries, never the consumer's `style`.
 */
export function withheldStyle(
  csp: CSPContextValue,
  recipes: readonly StyleRecipe[] | undefined,
  values: Readonly<CSSProperties> | undefined,
  styleId: string | undefined,
): WithheldStyle {
  const tokens = recipes?.map((recipe) => recipe.token) ?? [];
  let rule: ReactNode = null;
  if (csp.nonce !== undefined && styleId !== undefined && values !== undefined) {
    const text = valueRule(styleId, values);
    if (text !== null) {
      tokens.push(styleId);
      rule = createElement(
        "style",
        { href: `fsui-v-${styleId}`, precedence: FSUI_VALUES_PRECEDENCE, nonce: csp.nonce },
        text,
      );
    }
  }
  return { tokens: tokens.length === 0 ? undefined : tokens.join(" "), rule };
}

/**
 * The `withheld` option of `renderElement` for a part with no library style (the Avatar parts,
 * which call `renderElement` after an early return that `useRender` cannot follow).
 */
export function useWithheld(hasStyle: boolean): { readonly tokens: undefined } | undefined {
  return useStyleWithheld(hasStyle) === null ? undefined : NO_TOKENS;
}

const NO_TOKENS = { tokens: undefined } as const;

/** Whether a style object has an entry with a value. */
export function hasEntries(style: Readonly<CSSProperties> | undefined): boolean {
  if (style === undefined) return false;
  return Object.values(style).some((value) => value !== undefined && value !== null);
}

/** The two props of an element a part renders outside `useRender`. */
export interface InlineStyleProps {
  readonly style: CSSProperties | undefined;
  readonly "data-fsui-style": string | undefined;
}

/**
 * The rule of 12.1 for an element a part renders itself (NumberField's hidden input,
 * MultiSelect's validity `<select>`, the Slider Thumb's range input): spread `props` onto the
 * element and render `rule` beside it. `rendered: false` (the element is not rendered in this
 * render: a MultiSelect without `required`, a Thumb out of range) has nothing to withhold, so it
 * costs no render after hydration.
 */
export function useInlineStyle(
  recipes: readonly StyleRecipe[],
  rendered = true,
  values?: Readonly<CSSProperties>,
  styleId?: string,
): { readonly props: InlineStyleProps; readonly rule: ReactNode } {
  const csp = useStyleWithheld(rendered && (recipes.length > 0 || hasEntries(values)));
  if (csp === null) {
    return {
      props: { style: { ...recipeStyle(recipes), ...values }, "data-fsui-style": undefined },
      rule: null,
    };
  }
  const { tokens, rule } = withheldStyle(csp, recipes, values, styleId);
  return { props: { style: undefined, "data-fsui-style": tokens }, rule };
}
