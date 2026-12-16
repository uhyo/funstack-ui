"use client";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { CSPContext } from "../internal/csp-context.js";
import type { CSPContextValue, InlineStylesMode } from "../internal/csp-context.js";
import { FSUI_INLINE_PRECEDENCE } from "../internal/shipped-styles.js";
import { useMountFixed } from "../internal/use-mount-fixed.js";
import { INLINE_STYLES_HREF, INLINE_STYLES_RULES } from "./inline-styles.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Props of `CSPProvider`.
 *
 * @see https://ui.funstack.work/concepts/content-security-policy
 */
export interface CSPProviderProps {
  /**
   * The per-response nonce of a nonce-based `style-src` policy. Pass the same value as React's
   * `nonce: { style }` render option: during server rendering React drops a hoisted
   * `<style precedence>` whose `nonce` differs from it (a missing provider included), and strips
   * the `nonce` when the option is absent or in its string form.
   */
  nonce?: string;
  /**
   * When library parts render their `style`. `"always"`: in every render, the server's
   * included (a `style` attribute in the HTML). `"after-hydration"`: never in server-rendered
   * HTML; React applies it through the CSSOM once the part has hydrated. Meanwhile a stylesheet
   * the provider renders stands in for the constant styles and, with a `nonce`, a rule per part
   * for its values. For a policy without `style-src-attr 'unsafe-inline'`.
   *
   * Fixed at mount: the provider keeps the value of its first render, and a later change is
   * ignored with a development error. Render a new provider (a different `key`) to switch.
   * @defaultValue "always"
   */
  inlineStyles?: "always" | "after-hydration";
  /** The tree whose library parts receive the nonce. */
  children?: ReactNode;
}

/**
 * Hands a Content Security Policy nonce to every library part that renders a hoisted `<style>`
 * (`Menu.Popup`'s point placement rules, `Tooltip.Trigger`'s skip-delay rule with
 * `experimental_interestFor`), which forward it as the element's `nonce` (design/conventions.md
 * 12). With `inlineStyles="after-hydration"`, no part renders a `style` attribute into server
 * HTML (design/placement.md 12.1). The library's only provider; its props are serialisable, so a
 * Server Component layout that knows the nonce renders it once. Hash-based policies need no
 * nonce: use `STYLE_SHA256`.
 *
 * @see https://ui.funstack.work/concepts/content-security-policy
 */
export function CSPProvider({ nonce, inlineStyles: given, children }: CSPProviderProps) {
  // Fixed at mount (placement.md 12.1): every part then calls the same hooks for its whole life.
  const inlineStyles = useMountFixed<InlineStylesMode>(
    given ?? "always",
    isDev &&
      "CSPProvider: `inlineStyles` changed after mount. It is read once; render a new " +
        "CSPProvider (a different `key`) to switch modes.",
  );
  const value = useMemo<CSPContextValue>(() => ({ nonce, inlineStyles }), [nonce, inlineStyles]);
  // `children` alone in the default mode: an array child would change the `useId` path of the
  // whole tree, and the default mode's HTML must stay byte-identical.
  if (inlineStyles !== "after-hydration") return <CSPContext value={value}>{children}</CSPContext>;
  return (
    <CSPContext value={value}>
      <style href={INLINE_STYLES_HREF} precedence={FSUI_INLINE_PRECEDENCE} nonce={nonce}>
        {INLINE_STYLES_RULES}
      </style>
      {children}
    </CSPContext>
  );
}

CSPProvider.displayName = "CSPProvider";
