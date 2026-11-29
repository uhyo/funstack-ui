// The "Strict style attributes" row of design/testing.md 10.1, shared by every part that renders
// a library `style` (design/placement.md 12.1). A part's test file calls `describeStrictStyle`
// with the part's tree and a selector for its element.
import type { ReactNode } from "react";
import { act, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CSPProvider } from "../csp/index.js";
import { INLINE_STYLES_RULES } from "../csp/inline-styles.js";
import { hydrateFromServer } from "./helpers.js";

/** `name:value` pairs of a declaration list (`!important` dropped), in a stable order. */
export function declarations(text: string | null | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of (text ?? "").split(";")) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const name = part.slice(0, colon).trim().toLowerCase();
    const value = part
      .slice(colon + 1)
      .replace(/!important\s*$/, "")
      .trim();
    if (name !== "") result[name] = value;
  }
  return result;
}

/** Every `[data-fsui-style~="token"]{…}` rule of a stylesheet text, by token. */
export function tokenRules(css: string): Map<string, Record<string, string>> {
  const rules = new Map<string, Record<string, string>>();
  for (const match of css.matchAll(/\[data-fsui-style~="([^"]+)"\]\{([^}]*)\}/g)) {
    rules.set(match[1]!, declarations(match[2]));
  }
  return rules;
}

/** The stand-in stylesheet's rules (the constant recipes), by token. */
export const STAND_IN_RULES = tokenRules(INLINE_STYLES_RULES);

/** The text of every `fsui-values` `<style>` in server HTML. */
export function valueRulesText(html: string): string {
  return [...html.matchAll(/<style[^>]*data-precedence="fsui-values"[^>]*>([\s\S]*?)<\/style>/g)]
    .map((match) => match[1])
    .join("");
}

function parse(html: string): HTMLTemplateElement {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template;
}

/** Server HTML of `ui` (`renderToString`), with React's server nonce warnings silenced. */
function serverHtml(ui: ReactNode): string {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    return renderToString(ui);
  } finally {
    error.mockRestore();
  }
}

export interface StrictStyleCase {
  /** Names the row. */
  readonly name: string;
  /** The part's tree, rendered inside `<CSPProvider>` by the rows. */
  readonly ui: ReactNode;
  /** The part's element inside the rendered tree. */
  readonly select: (root: ParentNode) => Element | null;
  /** The recipe tokens the part names while withheld (`""`: none). */
  readonly tokens: string;
  /** Whether the part has values (a rule of its own under a nonce). */
  readonly values?: boolean;
}

const strict = (ui: ReactNode, nonce?: string) => (
  <CSPProvider nonce={nonce} inlineStyles="after-hydration">
    {ui}
  </CSPProvider>
);

function find(root: ParentNode, test: StrictStyleCase): Element {
  const element = test.select(root);
  if (element === null) throw new Error(`${test.name}: the part's element is not rendered`);
  return element;
}

/** A declaration map as text, independent of the declaration order. */
function sorted(map: Record<string, string>): string {
  return JSON.stringify(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * `useId` values (server `_R_…_`, client `_r_…_`) replaced: the renders compared below differ in
 * tree shape or renderer, and so in ids, not in what the ids name.
 */
function withoutIds(text: string): string {
  return text.replace(/_[rR]_[0-9a-zA-Z]+_/g, "_ID_");
}

/** The default mode's client-rendered `style` of the part (for the comparisons below). */
function defaultClientStyle(test: StrictStyleCase): string {
  const result = render(<>{test.ui}</>);
  const text = withoutIds(find(result.container, test).getAttribute("style") ?? "");
  result.unmount();
  result.container.remove();
  return text;
}

/**
 * Registers the rows of testing.md 10.1 "Strict style attributes" for each case: the server HTML
 * has no `style` attribute and the documented tokens (and, for a part with values, a value rule
 * with a nonce and none without); the recipe and value declarations together equal the default
 * mode's inline style; hydration logs nothing and leaves the default mode's style and no tokens;
 * a client mount never withholds.
 */
export function describeStrictStyle(cases: readonly StrictStyleCase[]): void {
  describe("strict style attributes (placement.md 12.1)", () => {
    for (const test of cases) {
      it(`${test.name}: no style attribute in the server HTML, the recipe tokens instead`, () => {
        for (const nonce of [undefined, "abc"]) {
          const html = serverHtml(strict(test.ui, nonce));
          const element = find(parse(html).content, test);
          expect(element.hasAttribute("style")).toBe(false);
          const tokens = (element.getAttribute("data-fsui-style") ?? "").split(" ").filter(Boolean);
          const recipes = tokens.filter((token) => STAND_IN_RULES.has(token));
          const ids = tokens.filter((token) => !STAND_IN_RULES.has(token));
          expect(recipes.join(" ")).toBe(test.tokens);
          const rules = tokenRules(valueRulesText(html));
          if (test.values === true && nonce !== undefined) {
            expect(ids).toHaveLength(1);
            expect(rules.has(ids[0]!)).toBe(true);
          } else {
            expect(ids).toEqual([]);
            if (nonce === undefined) expect(rules.size).toBe(0);
          }
        }
      });

      it(`${test.name}: the recipes and the value rule declare exactly the default mode's inline style`, () => {
        const inline = declarations(
          find(parse(serverHtml(<>{test.ui}</>)).content, test).getAttribute("style"),
        );
        const html = serverHtml(strict(test.ui, "abc"));
        const element = find(parse(html).content, test);
        const rules = tokenRules(valueRulesText(html));
        const declared: Record<string, string> = {};
        for (const token of (element.getAttribute("data-fsui-style") ?? "").split(" ")) {
          Object.assign(declared, STAND_IN_RULES.get(token) ?? rules.get(token));
        }
        expect(withoutIds(sorted(declared))).toBe(withoutIds(sorted(inline)));
      });

      it.each([undefined, "abc"])(
        `${test.name}: hydration (nonce %s) logs nothing, keeps the server's node, then the default mode's style and no tokens`,
        async (nonce) => {
          const expected = defaultClientStyle(test);
          const error = vi.spyOn(console, "error");
          let serverNode: Element | undefined;
          const result = await hydrateFromServer(strict(test.ui, nonce), {
            mutate: (container) => {
              serverNode = find(container, test);
              // The server render's nonce warnings are not the hydration's.
              error.mockClear();
            },
          });
          expect(error).not.toHaveBeenCalled();
          const element = find(result.container, test);
          // Applying the style is an update of the hydrated node, never a remount.
          expect(element).toBe(serverNode);
          expect(element.isConnected).toBe(true);
          expect(element.hasAttribute("data-fsui-style")).toBe(false);
          expect(withoutIds(element.getAttribute("style") ?? "")).toBe(expected);
        },
      );

      it(`${test.name}: a client mount has the style in its first commit and never the tokens`, () => {
        const expected = defaultClientStyle(test);
        const seen: string[] = [];
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            if (record.attributeName === "data-fsui-style") seen.push(record.type);
          }
        });
        const container = document.createElement("div");
        document.body.append(container);
        observer.observe(container, { attributes: true, subtree: true, childList: true });
        act(() => {
          render(strict(test.ui), { container });
        });
        observer.disconnect();
        const element = find(container, test);
        expect(element.hasAttribute("data-fsui-style")).toBe(false);
        expect(withoutIds(element.getAttribute("style") ?? "")).toBe(expected);
        expect(seen).toEqual([]);
      });
    }
  });
}
