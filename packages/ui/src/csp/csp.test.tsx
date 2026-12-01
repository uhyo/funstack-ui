// `@funstack/ui/csp` (design/conventions.md 12, design/components/context-menu.md 13.1 "CSP"):
// the committed stylesheet hashes cannot drift from the CSS the parts render, and the provider's
// nonce reaches a hoisted `<style>` on the server. The client-side nonce rows live with the parts
// (menu-context-trigger.test.tsx, tooltip.test.tsx).
import { createHash } from "node:crypto";
import type { CSSProperties, ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TOOLTIP_WARM_HREF, TOOLTIP_WARM_RULES } from "../tooltip/tooltip-warm.js";
import { Menu } from "../menu/index.js";
import { MENU_POINT_HREF, MENU_POINT_RULES } from "../menu/menu-point.js";
import { Tooltip } from "../tooltip/index.js";
import * as root from "../index.js";
import { CSPProvider, STYLE_SHA256 } from "./index.js";
import { INLINE_STYLES_HREF, INLINE_STYLES_RULES } from "./inline-styles.js";
import { silenceErrors, silenceWarnings } from "../__tests__/helpers.js";
import { CONSTANT_RECIPES, valueRule } from "../internal/inline-style-recipes.js";
import { placementRecipes } from "../internal/overlay/anchor-position.js";
import { resetWarnOnce } from "../internal/dev-warn.js";
import { Progress } from "../progress/index.js";
import { SWEEP_NAMES, StrictStyleSweep } from "../__tests__/strict-style-sweep.js";
import {
  declarations,
  STAND_IN_RULES,
  tokenRules,
  valueRulesText,
} from "../__tests__/strict-style-suite.js";

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("base64");

describe("STYLE_SHA256", () => {
  it("is the base64 SHA-256 of every shipped stylesheet, keyed by its href", () => {
    expect(STYLE_SHA256).toEqual({
      [MENU_POINT_HREF]: sha256(MENU_POINT_RULES),
      [TOOLTIP_WARM_HREF]: sha256(TOOLTIP_WARM_RULES),
      [INLINE_STYLES_HREF]: sha256(INLINE_STYLES_RULES),
    });
  });

  it("is exported from the root entry too", () => {
    expect(root.STYLE_SHA256).toBe(STYLE_SHA256);
    expect(root.CSPProvider).toBe(CSPProvider);
  });

  it("the shipped CSS contains nothing React escapes when it server-renders a <style>", () => {
    // Fizz rewrites `<style` / `</style` inside style text, which would change the hash.
    for (const rules of [MENU_POINT_RULES, TOOLTIP_WARM_RULES, INLINE_STYLES_RULES]) {
      expect(rules).not.toMatch(/<\/?style/i);
    }
  });
});

describe("CSPProvider on the server", () => {
  // Kept in its own file: a streamed server render in a file that also renders on the client logs
  // React's "multiple renderers" warning in the client rows that follow.
  type NonceOption = string | { script?: string; style?: string } | undefined;
  async function headOf(ui: ReactNode, nonce: NonceOption) {
    const stream = await renderToReadableStream(
      <html>
        <head />
        <body>{ui}</body>
      </html>,
      nonce === undefined ? {} : { nonce },
    );
    const html = await new Response(stream).text();
    return html.slice(0, html.indexOf("</head>"));
  }
  const tooltip = (
    <Tooltip.Root>
      <Tooltip.Trigger experimental_interestFor>Bold</Tooltip.Trigger>
      <Tooltip.Popup experimental_hint>Bold text</Tooltip.Popup>
    </Tooltip.Root>
  );
  const serverHtml = (nonce: NonceOption, provider = true) =>
    headOf(provider ? <CSPProvider nonce="abc">{tooltip}</CSPProvider> : tooltip, nonce);
  const warmText = (head: string) =>
    /data-href="@funstack\/ui\/tooltip-warm"[^>]*>([\s\S]*?)<\/style>/.exec(head)?.[1];

  it("the skip-delay rule is hoisted into <head> with the render option's style nonce", async () => {
    const head = await serverHtml({ script: "abc", style: "abc" });
    expect(head).toMatch(/<style[^>]*nonce="abc"[^>]*data-href="@funstack\/ui\/tooltip-warm"/);
    // The text is the constant the hash was computed from.
    expect(warmText(head)).toBe(TOOLTIP_WARM_RULES);
  });

  it("a mismatched render nonce drops the rule (React 19.3), which is why the docs ask for the same value", async () => {
    const error = silenceErrors();
    const head = await serverHtml({ style: "other" });
    expect(head).not.toContain("@property --fsui-tooltip-warm");
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("nonce.style without a <CSPProvider> drops the rule too (the element carries no nonce)", async () => {
    const error = silenceErrors();
    const head = await serverHtml({ script: "abc", style: "abc" }, false);
    expect(head).not.toContain("@property --fsui-tooltip-warm");
    error.mockRestore();
  });

  it.each([
    ["no nonce option", undefined],
    ['the string form nonce: "abc"', "abc"],
  ])("%s with a <CSPProvider>: the rule is kept but its nonce is stripped", async (_, nonce) => {
    const head = await serverHtml(nonce);
    expect(warmText(head)).toBe(TOOLTIP_WARM_RULES);
    expect(head).not.toMatch(/<style[^>]*nonce=/);
  });

  // Fizz writes every same-precedence hoisted <style> of one flush as a single element whose
  // text is the concatenation, which no per-href hash in STYLE_SHA256 matches. So at most one
  // shipped stylesheet may render during server rendering in the "fsui" bucket (the menu point
  // rules are client-only); a second one needs a precedence of its own (review L2).
  it("Fizz merges same-precedence hoisted styles (why the guard below exists)", async () => {
    const head = await headOf(
      <>
        <style href="a" precedence="probe">
          {".a{}"}
        </style>
        <style href="b" precedence="probe">
          {".b{}"}
        </style>
      </>,
      undefined,
    );
    expect(head.match(/<style[^>]*data-precedence="probe"/g)).toHaveLength(1);
  });

  it("guard: a server render of every part that ships CSS emits one fsui <style>, matching its hash", async () => {
    const head = await headOf(
      <CSPProvider nonce="abc">
        {tooltip}
        <Menu.Root>
          <Menu.ContextTrigger>row</Menu.ContextTrigger>
          <Menu.Popup aria-label="Row" keepMounted>
            <Menu.Item>Open</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </CSPProvider>,
      { script: "abc", style: "abc" },
    );
    const styles = head.match(/<style[^>]*data-precedence="fsui"[^>]*>/g) ?? [];
    expect(styles).toHaveLength(1);
    expect(styles[0]).toContain(`data-href="${TOOLTIP_WARM_HREF}"`);
    expect(sha256(warmText(head)!)).toBe(STYLE_SHA256[TOOLTIP_WARM_HREF]);
  });
});

// design/placement.md 12.1, testing.md 10.1 "Strict style attributes": the library-wide rows.
describe('inlineStyles="after-hydration" on the server', () => {
  async function documentOf(ui: ReactNode, nonce: string | undefined) {
    const stream = await renderToReadableStream(
      <html>
        <head />
        <body>{ui}</body>
      </html>,
      nonce === undefined ? {} : { nonce: { script: nonce, style: nonce } },
    );
    return new Response(stream).text();
  }
  const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
  const strict = (ui: ReactNode, nonce?: string) => (
    <CSPProvider nonce={nonce} inlineStyles="after-hydration">
      {ui}
    </CSPProvider>
  );
  const bodyOf = (html: string) => html.slice(html.indexOf("<body"));
  const warmText = (head: string) =>
    /data-href="@funstack\/ui\/tooltip-warm"[^>]*>([\s\S]*?)<\/style>/.exec(head)?.[1];

  it("sweep: no part renders a style attribute, with every prop that adds one", async () => {
    const error = silenceErrors();
    // The default mode renders one on every swept part (the sweep covers what it claims).
    const loose = parse(await documentOf(<StrictStyleSweep />, undefined));
    for (const name of SWEEP_NAMES) {
      const marked = loose.querySelector(`[data-sweep="${name}"]`);
      expect(marked, name).not.toBeNull();
      const styled = marked!.hasAttribute("style") || marked!.querySelector("[style]") !== null;
      expect(styled, `${name} has a style in the default mode`).toBe(true);
    }
    for (const nonce of [undefined, "abc"]) {
      const html = await documentOf(strict(<StrictStyleSweep />, nonce), nonce);
      expect(bodyOf(html)).not.toMatch(/\sstyle=/);
      const doc = parse(html);
      // With a nonce every swept part names a recipe or its value rule (without one, a part with
      // only values has nothing to name).
      for (const name of nonce === undefined ? [] : SWEEP_NAMES) {
        const marked = doc.querySelector(`[data-sweep="${name}"]`)!;
        const tokened =
          marked.hasAttribute("data-fsui-style") ||
          marked.querySelector("[data-fsui-style]") !== null;
        expect(tokened, `${name} names its recipes`).toBe(true);
      }
    }
    expect(error).not.toHaveBeenCalled();
  });

  it("each part's tokens and value rule declare exactly what it renders inline in the default mode", async () => {
    // The default-mode provider, with the same nonce (the ids still differ, see below).
    const loose = parse(
      await documentOf(
        <CSPProvider nonce="abc">
          <StrictStyleSweep />
        </CSPProvider>,
        "abc",
      ),
    );
    const html = await documentOf(strict(<StrictStyleSweep />, "abc"), "abc");
    const doc = parse(html);
    const values = tokenRules(valueRulesText(html));
    const looseStyled = [...loose.body.querySelectorAll("[style]")];
    const strictTokened = [...doc.body.querySelectorAll("[data-fsui-style]")];
    // The same elements, in document order.
    expect(strictTokened).toHaveLength(looseStyled.length);
    looseStyled.forEach((element, i) => {
      const declared: Record<string, string> = {};
      for (const token of strictTokened[i]!.getAttribute("data-fsui-style")!.split(" ")) {
        const rule = STAND_IN_RULES.get(token) ?? values.get(token);
        expect(rule, `token ${token}`).toBeDefined();
        Object.assign(declared, rule);
      }
      // The ids differ: the strict provider renders its stylesheet beside the tree.
      const ids = (map: Record<string, string>) =>
        JSON.stringify(Object.entries(map).sort()).replace(/_R_[0-9a-zA-Z]+_/g, "_ID_");
      expect(ids(declared)).toBe(ids(declarations(element.getAttribute("style"))));
    });
  });

  it("every recipe has one rule in the stand-in stylesheet, with exactly its declarations", () => {
    const recipes = [...CONSTANT_RECIPES, ...placementRecipes()];
    expect([...STAND_IN_RULES.keys()]).toEqual(recipes.map((recipe) => recipe.token));
    for (const recipe of recipes) {
      expect(Object.keys(STAND_IN_RULES.get(recipe.token)!)).toHaveLength(
        Object.keys(recipe.style).length,
      );
    }
    // Every declaration of the stand-in is `!important` (it takes the place of an inline style).
    for (const match of INLINE_STYLES_RULES.matchAll(/\{([^}]*)\}/g)) {
      for (const declaration of match[1]!.split(";")) {
        expect(declaration).toMatch(/!important$/);
      }
    }
  });

  it("the stand-in is one <style> in its own bucket, hashing to its entry, next to the tooltip rule", async () => {
    const html = await documentOf(strict(<StrictStyleSweep />, "abc"), "abc");
    const head = html.slice(0, html.indexOf("</head>"));
    const doc = parse(html);
    const inline = doc.head.querySelectorAll('style[data-precedence="fsui-inline"]');
    expect(inline).toHaveLength(1);
    expect(inline[0]!.getAttribute("data-href")).toBe(INLINE_STYLES_HREF);
    expect(inline[0]!.getAttribute("nonce")).toBe("abc");
    expect(sha256(inline[0]!.textContent!)).toBe(STYLE_SHA256[INLINE_STYLES_HREF]);
    const fsui = doc.head.querySelectorAll('style[data-precedence="fsui"]');
    expect(fsui).toHaveLength(1);
    expect(sha256(warmText(head)!)).toBe(STYLE_SHA256[TOOLTIP_WARM_HREF]);
    // The value rules share one element of their own bucket, with the nonce.
    const valueStyles = doc.head.querySelectorAll('style[data-precedence="fsui-values"]');
    expect(valueStyles).toHaveLength(1);
    expect(valueStyles[0]!.getAttribute("nonce")).toBe("abc");
  });

  it("no nonce: the stand-in still renders (a hash allows it), no value rule and no id token", async () => {
    const html = await documentOf(strict(<StrictStyleSweep />), undefined);
    const doc = parse(html);
    expect(doc.head.querySelectorAll('style[data-precedence="fsui-inline"]')).toHaveLength(1);
    expect(doc.querySelector('style[data-precedence="fsui-values"]')).toBeNull();
    for (const element of doc.body.querySelectorAll("[data-fsui-style]")) {
      for (const token of element.getAttribute("data-fsui-style")!.split(" ")) {
        expect(STAND_IN_RULES.has(token), token).toBe(true);
      }
    }
  });

  it("the default mode renders neither the stand-in nor a token", async () => {
    const html = await documentOf(
      <CSPProvider nonce="abc">
        <StrictStyleSweep />
      </CSPProvider>,
      "abc",
    );
    expect(html).not.toContain("fsui-inline");
    expect(html).not.toContain("fsui-values");
    expect(html).not.toContain("data-fsui-style");
  });

  it("the consumer's style is never serialised into a value rule", async () => {
    const html = await documentOf(
      strict(
        <Progress.Root
          value={60}
          aria-label="Upload"
          style={{ color: "red", "--progress-value": "1%" } as CSSProperties}
        />,
        "abc",
      ),
      "abc",
    );
    const text = valueRulesText(html);
    expect(text).toContain("--progress-value:60%!important");
    expect(text).not.toContain("red");
    expect(text).not.toContain("1%");
  });
});

describe("the value serialiser (placement.md 12.1)", () => {
  it("hyphenates names, keeps custom properties, marks every entry !important", () => {
    expect(valueRule("_R_1_", { interestDelayEnd: "300ms", "--x": "30%" } as CSSProperties)).toBe(
      '[data-fsui-style~="_R_1_"]{interest-delay-end:300ms!important;--x:30%!important}',
    );
  });

  it.each(["}", ";", "<", '"', "\\"])(
    "refuses a value containing %s: no rule, a development warning",
    (char) => {
      resetWarnOnce();
      const warn = silenceWarnings();
      expect(valueRule("_R_1_", { "--x": `1${char}2` } as CSSProperties)).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain("--x");
    },
  );

  it.each(["/*", "*/"])(
    "refuses a value containing %s (a comment would swallow the next instances' rules)",
    (sequence) => {
      resetWarnOnce();
      const warn = silenceWarnings();
      expect(valueRule("_R_1_", { "--x": `1 ${sequence} 2` } as CSSProperties)).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  it("refuses an id that could leave the attribute selector, and the warning names the id", () => {
    resetWarnOnce();
    const warn = silenceWarnings();
    expect(valueRule('a"]{}', { "--x": "1" } as CSSProperties)).toBeNull();
    expect(valueRule("a b", { "--x": "1" } as CSSProperties)).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[0]![0])).toContain('"a\\"]{}"');
    expect(String(warn.mock.calls[1]![0])).toContain('"a b"');
  });

  it("writes nothing for no entries", () => {
    expect(valueRule("_R_1_", {})).toBeNull();
    expect(valueRule("_R_1_", { "--x": undefined } as CSSProperties)).toBeNull();
  });
});
