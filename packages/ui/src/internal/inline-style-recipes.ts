// The constant library styles as named recipes, and the CSS text built from them
// (design/placement.md 12.1). No "use client" directive: constants and pure functions only
// (conventions 7.1). A part takes a recipe's inline entries from `style`; the stand-in stylesheet
// (`csp/inline-styles.ts`) takes its rule from the same constant, so the two cannot drift.
import type { CSSProperties } from "react";
import { adviseOnce } from "./dev-warn.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * A constant library style: the inline entries a part renders in the default mode, and the
 * `data-fsui-style` token that names them while the part withholds its `style`.
 */
export interface StyleRecipe {
  readonly token: string;
  readonly style: Readonly<CSSProperties>;
}

/** NumberField's hidden `<input type="number">`, `MultiSelect.Trigger`'s validity `<select>`. */
export const VISUALLY_HIDDEN: StyleRecipe = {
  token: "visually-hidden",
  style: {
    position: "absolute",
    width: "1px",
    height: "1px",
    margin: "-1px",
    padding: 0,
    border: 0,
    opacity: 0,
    overflow: "hidden",
    clipPath: "inset(50%)",
    pointerEvents: "none",
  },
};

const COVER_STYLE: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  margin: 0,
  opacity: 0,
  pointerEvents: "none",
};

/** The range input inside a horizontal `Slider.Thumb`: over the thumb, invisible. */
export const COVER: StyleRecipe = { token: "cover", style: COVER_STYLE };

/**
 * The range input inside a vertical `Slider.Thumb`. Chromium derives the accessibility
 * orientation from `writing-mode`; `rtl` puts `min` at the bottom.
 */
export const COVER_VERTICAL: StyleRecipe = {
  token: "cover-vertical",
  style: { ...COVER_STYLE, writingMode: "vertical-lr", direction: "rtl" },
};

/** `OTPField.Root`: the Input's containing block (otp-field.md 6). */
export const OTP_ROOT: StyleRecipe = { token: "otp-root", style: { position: "relative" } };

/**
 * `OTPField.Input`: covers the Root with transparent text and caret (otp-field.md 6). The
 * outline is left to the consumer.
 */
export const OTP_INPUT: StyleRecipe = {
  token: "otp-input",
  style: {
    position: "absolute",
    inset: 0,
    inlineSize: "100%",
    blockSize: "100%",
    margin: 0,
    padding: 0,
    border: 0,
    background: "transparent",
    color: "transparent",
    caretColor: "transparent",
    forcedColorAdjust: "none",
  },
};

/** `OTPField.Slot`: never the pointer's target (the Input lies over it). */
export const OTP_SLOT: StyleRecipe = { token: "otp-slot", style: { pointerEvents: "none" } };

/** `Menu.ContextTrigger`: no iOS link callout on a long press (context-menu.md 3.1). */
export const NO_CALLOUT: StyleRecipe = {
  token: "no-callout",
  style: { WebkitTouchCallout: "none" } as CSSProperties,
};

/** A vertical `Slider.Track` / `Slider.Thumb`: the page still scrolls sideways. */
export const PAN_X: StyleRecipe = { token: "pan-x", style: { touchAction: "pan-x" } };
/** A horizontal `Slider.Track` / `Slider.Thumb`: the page still scrolls vertically. */
export const PAN_Y: StyleRecipe = { token: "pan-y", style: { touchAction: "pan-y" } };
/** `Drawer.Popup swipeDismiss` on a top or bottom side. */
export const PAN_X_ZOOM: StyleRecipe = {
  token: "pan-x-zoom",
  style: { touchAction: "pan-x pinch-zoom" },
};
/** `Drawer.Popup swipeDismiss` on an inline side. */
export const PAN_Y_ZOOM: StyleRecipe = {
  token: "pan-y-zoom",
  style: { touchAction: "pan-y pinch-zoom" },
};

/** `Accordion.Root` / `Collapsible.Root` with `experimental_interpolateSize`. */
export const INTERPOLATE_SIZE: StyleRecipe = {
  token: "interpolate-size",
  style: { interpolateSize: "allow-keywords" } as CSSProperties,
};

/**
 * `Combobox.Popup`, `MultiSelect.Popup`: `self-*` keywords resolve against the popup's own
 * inherited direction, so a `dir="rtl"` container flips the listbox with no JS (placement 13.1);
 * as wide as the anchor at least.
 */
export const LISTBOX: StyleRecipe = {
  token: "listbox",
  style: {
    positionArea: "self-block-end span-self-inline-end",
    positionTryFallbacks: "flip-block",
    minWidth: "anchor-size(width)",
  } as CSSProperties,
};

/** Every constant recipe outside placement (`overlay/anchor-position.ts` has those). */
export const CONSTANT_RECIPES: readonly StyleRecipe[] = [
  VISUALLY_HIDDEN,
  COVER,
  COVER_VERTICAL,
  OTP_ROOT,
  OTP_INPUT,
  OTP_SLOT,
  NO_CALLOUT,
  PAN_X,
  PAN_Y,
  PAN_X_ZOOM,
  PAN_Y_ZOOM,
  INTERPOLATE_SIZE,
  LISTBOX,
];

/** The entries of `recipes`, later ones winning (they never share a property today). */
export function recipeStyle(recipes: readonly StyleRecipe[]): CSSProperties {
  const style: CSSProperties = {};
  for (const recipe of recipes) Object.assign(style, recipe.style);
  return style;
}

// --- CSS text -----------------------------------------------------------------------------------

/**
 * The CSS properties that take a bare number, of those the library renders. A subset of
 * react-dom's list: every recipe and value today is a string or `0`. A future numeric entry of
 * another unitless property would be serialised with `px` here and not by React; the
 * recipe-equals-inline rows (csp.test.tsx, the per-part strict-style rows) would then fail.
 */
const UNITLESS = new Set(["opacity", "zIndex", "order", "flexGrow", "flexShrink"]);

/** `WebkitTouchCallout` -> `-webkit-touch-callout`, `positionArea` -> `position-area`. */
export function cssPropertyName(name: string): string {
  if (name.startsWith("--")) return name;
  const hyphenated = name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
  return /^(webkit|moz|ms)-/.test(hyphenated) ? `-${hyphenated}` : hyphenated;
}

/** A value as react-dom writes it: a number gets `px` unless it is `0` or unitless. */
export function cssValue(name: string, value: string | number): string {
  if (typeof value === "string") return value.trim();
  return value === 0 || name.startsWith("--") || UNITLESS.has(name) ? String(value) : `${value}px`;
}

/** `prop:value!important;…`, in the object's order; `undefined` / `null` / `""` entries skipped. */
export function importantDeclarations(style: Readonly<CSSProperties>): string {
  const declarations: string[] = [];
  for (const [name, value] of Object.entries(style) as [string, unknown][]) {
    if (value === undefined || value === null || value === "" || typeof value === "boolean") {
      continue;
    }
    declarations.push(
      `${cssPropertyName(name)}:${cssValue(name, value as string | number)}!important`,
    );
  }
  return declarations.join(";");
}

/** `[data-fsui-style~="token"]{…}`: the rule that stands in for a withheld style. */
export function tokenRule(token: string, style: Readonly<CSSProperties>): string {
  return `[data-fsui-style~="${token}"]{${importantDeclarations(style)}}`;
}

/** The characters a value of a per-instance rule may contain (placement 12.1). */
const SAFE_VALUE = /^[\w\s.,%()+*/#-]*$/;
/** An id token: one whitespace-free token that cannot leave a quoted attribute selector. */
const SAFE_ID = /^[\w-]+$/;

/**
 * The per-instance rule of a part's values (placement 12.1): `[data-fsui-style~="<id>"]{…}`
 * with every entry `!important`, or `null` when there is nothing to write or when an entry is
 * refused by the character guard (a stylesheet does not confine a value to its declaration as an
 * attribute does). A refused rule waits for hydration, with a development warning. Only ever
 * given library-built entries, never a consumer's `style`.
 */
export function valueRule(id: string, entries: Readonly<CSSProperties>): string | null {
  if (!SAFE_ID.test(id)) {
    if (isDev) {
      adviseOnce(
        `value-rule-id:${id}`,
        `FUNSTACK UI: the inline-style value rule refused the id ${JSON.stringify(id)} (a ` +
          "custom `identifierPrefix`?); the part's values are applied at hydration instead " +
          "(placement.md 12.1).",
      );
    }
    return null;
  }
  const safe: Record<string, string | number> = {};
  let count = 0;
  for (const [name, value] of Object.entries(entries) as [string, unknown][]) {
    if (value === undefined || value === null || value === "") continue;
    const text = typeof value === "number" || typeof value === "string" ? String(value) : null;
    if (
      text === null ||
      !SAFE_VALUE.test(text) ||
      // A comment would swallow the rules of the following instances in the shared element.
      text.includes("/*") ||
      text.includes("*/") ||
      !/^(--)?[\w-]+$/.test(name)
    ) {
      if (isDev) {
        adviseOnce(
          `value-rule:${name}`,
          `FUNSTACK UI: the inline-style value rule refused \`${name}\` (${JSON.stringify(text)}); ` +
            "the part's values are applied at hydration instead (placement.md 12.1).",
        );
      }
      return null;
    }
    safe[name] = value as string | number;
    count++;
  }
  return count === 0 ? null : tokenRule(id, safe);
}
